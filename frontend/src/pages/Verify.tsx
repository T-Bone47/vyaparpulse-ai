import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldQuestion, ScanLine, Bell, CircleCheck, TriangleAlert, ExternalLink } from 'lucide-react';
import { AppBar } from '../components/shell/AppBar';
import { Button } from '../components/ui/Button';
import { useApp } from '../contexts/AppContext';
import { native, vigil, recognizeImage, type SharedItem } from '../services/recognition';
import { matchingCredit, readClaim, evidenceId, windowMs, type Claim } from '../services/verification';
import { providers } from '../services/pilot';
import { looksLikeRequest } from '../services/fraud';
import { formatRupees } from '../utils/format';
type Props = {
  reviewRequest: (text: string) => void;
  share?: SharedItem;
  clearShare: () => void;
};
const sampleReference = '612345674821';
const noMatch =
  'No matching credit alert yet. SMS can arrive late, especially on dual-SIM phones. Check your bank app before handing over goods.';
export function Verify({ share, clearShare, reviewRequest }: Props) {
  const { mode, transactions, settle, used, impact, pilot, observe } = useApp();
  const demo = mode === 'demo';
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const pending = transactions.filter((t) => t.status === 'pending' && t.method !== 'cash');
  const walkthrough = demo && import.meta.env.MODE === 'showcase' && params.get('sample') === 'receipt';
  const [id, select] = useState(params.get('bill') ?? (walkthrough ? pending[0]?.id ?? '' : ''));
  const bill = pending.find((t) => t.id === id);
  const [claim, setClaim] = useState<Claim | null>(() =>
    walkthrough ? readClaim('Paid ₹2,500 at ' + new Date().toTimeString().slice(0, 5) + ' UPI Ref 612345679991') : null,
  );
  const [access, setAccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmation, setConfirmation] = useState<'cash' | 'manual' | null>(null);
  const [reference, setReference] = useState('');
  const manualRef = reference.trim().replace(/^(\d{4})[ -](\d{4})[ -](\d{4})$/, '$1$2$3');
  const validReference = /^(?!0{12}$)\d{12}$/.test(manualRef);
  const [success, setSuccess] = useState<{
    title: string;
    detail: string;
    amount: number;
    token: string;
    cash: boolean;
    billId: string;
  } | null>(null);
  const locked = useRef(false);
  const scanVersion = useRef(0);
  const [observation, setObservation] = useState<{
    matched: boolean;
    source: string;
    delay: number | null;
  } | null>(null);
  const [watching, setWatching] = useState(false);
  const started = useRef<number | null>(null);
  const [provider, setProvider] = useState('Other');
  function clearCheck() {
    setObservation(null);
    setWatching(false);
    started.current = null;
    setProvider('Other');
  }
  useEffect(
    () => () => {
      scanVersion.current++;
    },
    [],
  );
  // Listen for a delayed credit while the screen is open. A fresh explicit
  // check is still required before any bill can be changed.
  useEffect(() => {
    if (!watching || !native || demo || !claim || !bill || busy || confirmation) return;
    let active = true;
    let timer: number;
    const until = Date.now() + 30000;
    const refresh = async () => {
      if (!active) return;
      if (Date.now() >= until) {
        setWatching(false);
        return;
      }
      if (!document.hidden) {
        try {
          const { credits } = await vigil.getCredits({ reference: claim.reference });
          if (!active) return;
          if (matchingCredit(claim, credits, bill)) {
            setWatching(false);
            setObservation(null);
            setMessage('A matching alert arrived. Tap Check again to review it.');
            return;
          }
        } catch {
          if (active) setWatching(false);
          return;
        }
      }
      if (active) timer = window.setTimeout(refresh, 2000);
    };
    timer = window.setTimeout(refresh, 2000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [watching, claim, bill, confirmation, busy, demo]);
  async function recordOutcome(present: boolean) {
    if (!observation || busy) return;
    setBusy(true);
    try {
      const result = observation.matched
        ? present
          ? 'correct'
          : 'falseMatch'
        : present
          ? 'missed'
          : 'absent';
      await observe(observation.source || provider, result, observation.delay);
      setObservation(null);
      setWatching(false);
      setMessage(
        result === 'falseMatch'
          ? 'Incorrect match reported locally. Keep the bill pending and review the payment with your bank.'
          : 'Observation saved on this phone. The bill is still pending.',
      );
    } catch {
      setMessage('Could not save the observation. Check pilot settings.');
    } finally {
      setBusy(false);
    }
  }
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!native || demo) return;
    const refresh = () =>
      void vigil
        .getStatus()
        .then((s) => setAccess(s.enabled))
        .catch(() => setAccess(false));
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [demo]);
  useEffect(() => {
    if (
      success &&
      !transactions.some((t) => t.id === success.billId && t.evidenceId === success.token)
    ) {
      setSuccess(null);
      setMessage(
        'This confirmation conflicts with the synced ledger. Check your bank app and review the bill.',
      );
    }
  }, [transactions, success]);
  function reset() {
    clearCheck();
    setClaim(null);
    setMessage('');
    setSuccess(null);
    setConfirmation(null);
    setReference('');
  }
  function receive(text: string) {
    reset();
    if (looksLikeRequest(text)) {
      reviewRequest(text);
      return;
    }
    acceptClaim(readClaim(text));
  }
  function acceptClaim(parsed: Claim | null) {
    setClaim(parsed);
    if (!parsed)
      setMessage(
        'Could not confirm a completed UPI payment from this image. Choose a clear receipt showing the amount, time and full reference, or check your bank app.',
      );
  }
  useEffect(() => {
    if (!share) return;
    // A system share can be a different customer even if the amount matches.
    select('');
    scanVersion.current++;
    setBusy(false);
    reset();
    acceptClaim(share.claim ?? null);
    if (share.error) setMessage('Could not open the shared image. Try sharing it again.');
    clearShare();
  }, [share]);
  async function scan(image: File) {
    reset();
    setBusy(true);
    const version = ++scanVersion.current;
    try {
      const text = await recognizeImage(image);
      if (version === scanVersion.current) receive(text);
    } catch {
      if (version === scanVersion.current)
        setMessage('Cannot read this image. Choose a clear screenshot under 10 MB.');
    } finally {
      if (version === scanVersion.current) setBusy(false);
    }
  }
  async function check(kind: 'cash' | 'manual' | 'alert' = 'alert') {
    if (
      locked.current ||
      busy ||
      !bill ||
      (!claim && kind === 'alert') ||
      (kind === 'cash' && bill.method !== 'credit')
    )
      return;
    const version = scanVersion.current;
    setWatching(false);
    setObservation(null);
    if (kind === 'alert' && started.current === null) started.current = Date.now();
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      // Cash has a unique receipt ID for idempotent retries and no bank reference.
      const token =
        kind === 'cash'
          ? Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
              byte.toString(16).padStart(2, '0'),
            ).join('')
          : await evidenceId(kind === 'manual' ? manualRef : claim!.reference);
      if (version !== scanVersion.current) return;
      if (used.includes(token)) {
        if (pilot?.on) await observe('Other', 'duplicate').catch(() => {});
        setMessage('Already used. This credit is linked to another bill.');
        return;
      }
      let time = Date.now(),
        source =
          kind === 'cash' ? bill.name + ' · Udhaar paid in cash' : 'Confirmed by you in the bank app';
      if (kind === 'alert') {
        if (claim!.paise !== Math.round(bill.amount * 100)) {
          setMessage('The screenshot amount differs from this bill. Check the bill and your bank app.');
          return;
        }
        const now = Date.now();
        if (
          [claim!.time, Date.parse(bill.createdAt ?? '')].some(
            (t) => !Number.isFinite(t) || t > now || now - t >= windowMs,
          )
        ) {
          setMessage(
            'The bill or receipt is outside the 15-minute window. Check the credit in your bank app.',
          );
          return;
        }
        if (!demo && !native) {
          setMessage(
            'No matching credit can be checked in the browser. Use the Android app or confirm in your bank app.',
          );
          return;
        }
        if (!demo && !(await vigil.getStatus()).enabled) {
          setMessage('Notification access is off. Check your bank app before handing over goods.');
          return;
        }
        const credits = demo
          ? [
              {
                reference: sampleReference,
                paise: 250000,
                time: Date.now() - 30000,
                source: 'Sample bank',
              },
            ]
          : native
            ? (await vigil.getCredits({ reference: claim!.reference })).credits
            : [];
        if (version !== scanVersion.current) return;
        const match = matchingCredit(claim!, credits, bill);
        const sameRef = credits.find((c) => c.reference === claim!.reference);
        if (pilot?.on)
          setObservation({
            matched: !!match,
            source: sameRef?.source ?? '',
            delay: match && started.current !== null ? Date.now() - started.current : null,
          });
        if (!match) {
          setMessage(
            sameRef
              ? 'Payment details differ. Check the amount and reference in your bank app.'
              : noMatch,
          );
          setWatching(!demo && !sameRef);
          return;
        }
        if (pilot?.on) {
          setMessage(
            'A credit alert matches. The bill stays pending during observation. Compare it with your bank app.',
          );
          return;
        }
        source = match.source + ' · ref ending ' + match.reference.slice(-4);
        time = match.time;
      }
      if (version !== scanVersion.current) return;
      await settle(bill.id, token, kind, time, bill.amount);
      if (version !== scanVersion.current) return;
      document.querySelector('main')?.scrollTo(0, 0);
      setSuccess({
        token,
        billId: bill.id,
        cash: kind === 'cash',
        title:
          kind === 'cash'
            ? 'Cash repayment recorded'
            : kind === 'manual'
              ? 'Manual confirmation'
              : 'Credit alert matched',
        amount: bill.amount,
        detail: bill.ref + ' · ' + source,
      });
      setClaim(null);
      setReference('');
      setConfirmation(null);
      select('');
    } catch (e) {
      setMessage(
        e instanceof Error && /^(Already used|This bill|Enter the)/.test(e.message)
          ? e.message
          : 'Could not complete the check. Review your ledger and bank app.',
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="pb-6">
      <AppBar
        title="Verify incoming payment"
        back={false}
        action={
          <button className="v-link" onClick={() => navigate('/payments')}>
            History
          </button>
        }
      />
      <div className="space-y-4 px-4 pt-4">
        {success ? (
          <section className="v-panel v-match space-y-3 text-vp-paid" role="status">
            <CircleCheck size={32} />
            <h2 className="text-xl font-bold">{success.title}</h2>
            <p className="text-3xl font-bold text-vp-ink">{formatRupees(success.amount)}</p>
            <p className="text-sm text-vp-ink-2">{success.detail}</p>
            {impact?.rows.map((r) => (
              <p key={r.label}>
                {r.label} · {r.before} → {r.after}
              </p>
            ))}
            <p className="text-sm text-vp-ink-2">
              {success.cash
                ? 'The bill is closed. This repayment does not create a new sale.'
                : 'For large payments, confirm the balance in your bank app.'}
            </p>
            <Button block onClick={() => navigate('/ledger')}>
              View ledger
            </Button>
            <Button block variant="secondary" onClick={reset}>
              Check another bill
            </Button>
          </section>
        ) : (
          <>
            {pilot?.on && (
              <section className="rounded-xl bg-vp-gold-soft text-vp-gold-ink p-3 text-sm">
                <strong>Observation mode</strong> · Check your bank app before confirming any payment.
              </section>
            )}
            {bill?.method !== 'credit' && (
              <section className="v-panel space-y-3">
                <h2 className="flex items-center gap-2 font-bold text-lg tracking-tight">
                  <ScanLine size={21} className="text-vp-brand" />
                  Payment screenshot
                </h2>
                {claim ? (
                  <div>
                    <p className="mb-1 text-sm font-semibold text-vp-pending">Unverified amount</p>
                    <strong className="text-3xl">{formatRupees(claim.paise / 100)}</strong>
                    <p className="mt-1 text-sm">
                      Ref ending · {claim.reference.slice(-4)} &nbsp;{' '}
                      {new Date(claim.time).toLocaleString('en-IN')}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-vp-ink-2">
                    {demo
                      ? 'Try a matching or incorrect reference against the sample credit below.'
                      : native
                        ? 'Check the amount, time and UPI reference against a credit alert on your phone.'
                        : 'This browser can read a screenshot. Use the Android app to compare it with a bank alert.'}
                  </p>
                )}
                <input
                  hidden
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  ref={file}
                  onChange={(e) => {
                    const img = e.target.files?.[0];
                    if (img) void scan(img);
                    e.target.value = '';
                  }}
                />
                <Button
                  block
                  variant={claim ? 'secondary' : 'primary'}
                  icon={<ScanLine size={19} />}
                  disabled={busy}
                  onClick={() => file.current?.click()}
                >
                  {busy && !claim
                    ? 'Reading screenshot…'
                    : claim
                      ? 'Replace screenshot'
                      : 'Choose screenshot'}
                </Button>
                {demo && (
                  <div className="space-y-2">
                    <p className="text-sm">Sample credit · ₹2,500 · ref ending 4821</p>
                    {walkthrough && (
                      <p className="text-sm text-vp-ink-2">
                        Tap Check credit alert, then choose Same ref and check again. Reset demo for fresh bills.
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {[true, false].map((ok) => (
                        <button
                          className="v-secondary"
                          key={String(ok)}
                          disabled={busy}
                          onClick={() =>
                            receive(
                              'Paid ₹2,500 at ' +
                                new Date().toTimeString().slice(0, 5) +
                                ' UPI Ref ' +
                                (ok ? sampleReference : '612345679991'),
                            )
                          }
                        >
                          {ok ? 'Same ref' : 'Wrong ref'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}
            <section className="space-y-2">
              {pending.length ? (
                <label className="v-label">
                  Pending bill
                  <select
                    className="v-field"
                    value={bill?.id ?? ''}
                    disabled={busy}
                    onChange={(e) => {
                      clearCheck();
                      select(e.target.value);
                      setMessage('');
                      setReference('');
                      setConfirmation(null);
                    }}
                  >
                    <option value="">Select a bill</option>
                    {pending.map((b) => (
                      <option key={b.id} value={b.id}>
                        {formatRupees(b.amount)} · {b.name} · {b.ref}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="border-y border-vp-line py-3">
                  <p className="font-semibold">No bills are awaiting payment.</p>
                  <p className="mt-1 text-sm text-vp-ink-2">
                    Record a UPI sale to link a payment to a bill.
                  </p>
                  <button className="v-link" onClick={() => navigate('/sell')}>
                    Record a sale
                  </button>
                </div>
              )}
              {bill && (
                <p className="text-sm text-vp-ink-2">
                  {bill.ref} · {bill.dayLabel} · {bill.time} ·{' '}
                  {bill.items.map((i) => i.qty + ' × ' + i.name).join(', ')}
                </p>
              )}
            </section>
            {message && (
              <div
                role="alert"
                className="flex gap-2 rounded-vp bg-vp-pending-soft p-4 text-sm font-semibold text-vp-pending"
              >
                <TriangleAlert size={18} className="shrink-0" />
                {message}
              </div>
            )}
            {watching && !busy && (
              <p role="status" className="text-sm text-vp-ink-2">
                Watching for a delayed alert for up to 30 seconds…
              </p>
            )}
            {pilot?.on && observation && !confirmation && (
              <section className="v-panel space-y-3">
                <h3 className="font-bold">Does your bank show this exact credit?</h3>
                <p className="text-sm">
                  Compare the reference and amount. Your answer only updates local pilot counts.
                </p>
                {observation.source ? (
                  <p className="text-sm">Source · {observation.source}</p>
                ) : (
                  <label className="v-label">
                    Expected provider
                    <select
                      className="v-field"
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                    >
                      {providers.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => recordOutcome(true)}>
                    Credit present
                  </Button>
                  <Button variant="secondary" disabled={busy} onClick={() => recordOutcome(false)}>
                    Credit absent
                  </Button>
                </div>
              </section>
            )}
            {pending.length > 0 && bill?.method !== 'credit' && !confirmation && (
              <>
                <Button size="lg" block disabled={!claim || !bill || busy} onClick={() => check()}>
                  {busy ? 'Checking…' : message ? 'Check again' : 'Check credit alert'}
                </Button>
                <p className="text-sm text-vp-ink-2">
                  Only an unused credit with the full reference and exact amount in the last 15 minutes
                  can match. An alert alone cannot prove settlement.
                </p>
              </>
            )}
            {!claim && !bill && (
              <Link to="/protect" className="v-link flex gap-2 items-center">
                <ShieldQuestion size={20} />
                Asked to pay? Check the request
              </Link>
            )}
            {!demo && native && bill?.method !== 'credit' && (
              <section className="v-panel space-y-2">
                <h3 className="flex items-center gap-2 font-semibold">
                  <Bell size={18} /> {access ? 'Notification access on' : 'Notification access off'}
                </h3>
                <p className="text-sm text-vp-ink-2">
                  Android grants broad notification access. vigil. checks supported bank, payment and SMS
                  alerts locally. Other apps are ignored. Parsed credits stay in memory for up to 15
                  minutes. Used reference hashes stay with your bills. No SMS inbox access.
                </p>
                <button
                  className="v-link flex items-center gap-2"
                  onClick={() =>
                    vigil
                      .openSettings()
                      .catch(() => setMessage('Open Notification access in Android Settings.'))
                  }
                >
                  Notification settings <ExternalLink size={15} />
                </button>
              </section>
            )}
            {bill &&
              (confirmation === 'cash' ? (
                <div className="v-panel space-y-3">
                  <p>
                    Have you received {formatRupees(bill.amount)} in cash from{' '}
                    <strong>{bill.name}</strong> for {bill.ref}? Confirm only after counting the full
                    amount.
                  </p>
                  <Button block disabled={busy} onClick={() => check('cash')}>
                    Confirm cash · {formatRupees(bill.amount)}
                  </Button>
                  <Button block disabled={busy} variant="ghost" onClick={() => setConfirmation(null)}>
                    Keep pending
                  </Button>
                </div>
              ) : !confirmation ? (
                <>
                  {bill.method === 'credit' && (
                    <Button
                      block
                      disabled={busy}
                      onClick={() => {
                        setMessage('');
                        setConfirmation('cash');
                      }}
                    >
                      Record cash repayment
                    </Button>
                  )}
                  <Button
                    block
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setMessage('');
                      setWatching(false);
                      setObservation(null);
                      setConfirmation('manual');
                    }}
                  >
                    I checked my bank app
                  </Button>
                </>
              ) : (
                <div className="v-panel space-y-3">
                  <p className="text-sm">
                    Confirm only if your bank shows a credit of {formatRupees(bill.amount)} for{' '}
                    {bill.ref}. This will be recorded as a manual check.
                  </p>
                  <label className="v-label">
                    12-digit reference from your bank
                    <input
                      className="v-field"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      aria-invalid={!!reference && !validReference}
                      value={reference}
                      onChange={(e) => {
                        setMessage('');
                        setReference(e.target.value);
                      }}
                    />
                  </label>
                  {reference && !validReference && (
                    <p role="alert" className="text-sm text-vp-pending">
                      Use all 12 digits of the reference. Check the number in your bank app.
                    </p>
                  )}
                  <Button block disabled={busy || !validReference} onClick={() => check('manual')}>
                    Confirm manually · {formatRupees(bill.amount)}
                  </Button>
                  <Button
                    block
                    variant="ghost"
                    onClick={() => {
                      setConfirmation(null);
                      setReference('');
                    }}
                  >
                    Keep pending
                  </Button>
                </div>
              ))}
          </>
        )}
      </div>
    </div>
  );
}
