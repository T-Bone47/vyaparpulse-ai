import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ImagePlus, Bell, CircleCheck, TriangleAlert, ExternalLink } from 'lucide-react';
import { AppBar } from '../components/shell/AppBar';
import { Button } from '../components/ui/Button';
import { useApp } from '../contexts/AppContext';
import { native, vigil, recognizeImage } from '../services/recognition';
import { matchingCredit, readClaim, evidenceId, type Claim } from '../services/verification';
import { formatRupees } from '../utils/format';
type Props = { share?: { text?: string; error?: string }; clearShare: () => void };
const sampleReference = '612345674821';
const noMatch = 'No matching credit alert found. Check your bank app before handing over goods.';
export function Verify({ share, clearShare }: Props) {
  const { mode, transactions, settle, used, impact } = useApp();
  const demo = mode === 'demo';
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const pending = transactions.filter((t) => t.status === 'pending' && t.method !== 'cash');
  const [id, select] = useState(params.get('bill') ?? '');
  const bill = pending.find((t) => t.id === id);
  const [claim, setClaim] = useState<Claim | null>(null);
  const [access, setAccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);
  const [reference, setReference] = useState('');
  const [success, setSuccess] = useState<{
    title: string;
    detail: string;
    amount: number;
    token: string;
    billId: string;
  } | null>(null);
  const locked = useRef(false);
  const scanVersion = useRef(0);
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
    setClaim(null);
    setMessage('');
    setSuccess(null);
    setManual(false);
    setReference('');
  }
  function receive(text: string) {
    reset();
    const parsed = readClaim(text);
    setClaim(parsed);
    if (!parsed)
      setMessage(
        'Could not read a single amount, time and full UPI reference. Try a clearer screenshot or check your bank app.',
      );
  }
  useEffect(() => {
    if (!share) return;
    scanVersion.current++;
    setBusy(false);
    receive(share.text ?? '');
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
  async function check(isManual = false) {
    if (locked.current || busy || !bill || (!claim && !isManual)) return;
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      const token = await evidenceId(isManual ? reference : claim!.reference);
      if (used.includes(token)) {
        setMessage('Already used. This credit is linked to another bill.');
        return;
      }
      let time = Date.now(),
        source = 'Confirmed by you in the bank app';
      if (!isManual) {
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
            ? (await vigil.getCredits()).credits
            : [];
        const match = matchingCredit(claim!, credits, bill);
        if (!match) {
          setMessage(noMatch);
          return;
        }
        source = match.source + ' · ref ending ' + match.reference.slice(-4);
        time = match.time;
      }
      await settle(bill.id, token, isManual ? 'manual' : 'alert', time, bill.amount);
      document.querySelector('main')?.scrollTo(0, 0);
      setSuccess({
        token,
        billId: bill.id,
        title: isManual ? 'Manual confirmation' : 'Credit alert matched',
        amount: bill.amount,
        detail: bill.ref + ' · ' + source,
      });
      setClaim(null);
      setReference('');
      setManual(false);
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
        title="Check payment"
        back={false}
        action={
          <button className="v-link" onClick={() => navigate('/payments')}>
            History
          </button>
        }
      />
      <div className="space-y-4 px-4 pt-4">
        {success ? (
          <section className="v-panel space-y-3 text-vp-paid" role="status">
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
              For large payments, confirm the balance in your bank app.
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
            <section className="v-panel space-y-3">
              <h2 className="font-bold">Payment screenshot</h2>
              {claim ? (
                <div>
                  <strong className="text-3xl">{formatRupees(claim.paise / 100)}</strong>
                  <p className="mt-1 text-sm">
                    Ref ending · {claim.reference.slice(-4)} &nbsp;{' '}
                    {new Date(claim.time).toLocaleString('en-IN')}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-vp-ink-2">
                  Choose a screenshot or share it to Vigil on Android. We read the amount, time and UPI
                  reference on this device.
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
                variant="secondary"
                icon={<ImagePlus size={19} />}
                disabled={busy}
                onClick={() => file.current?.click()}
              >
                {claim ? 'Replace screenshot' : 'Choose screenshot'}
              </Button>
              {demo && (
                <div className="space-y-2">
                  <p className="text-sm">Sample credit · ₹2,500 · ref ending 4821</p>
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
            <section className="space-y-2">
              {pending.length ? (
                <label className="v-label">
                  Pending bill
                  <select
                    className="v-field"
                    value={bill?.id ?? ''}
                    disabled={busy}
                    onChange={(e) => {
                      select(e.target.value);
                      setMessage('');
                      setReference('');
                      setManual(false);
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
                <div className="v-panel">
                  <p>No bills are awaiting payment.</p>
                  <button className="v-link" onClick={() => navigate('/sell')}>
                    Record a sale
                  </button>
                </div>
              )}
              {bill && (
                <p className="text-sm text-vp-ink-2">
                  {bill.dayLabel} · {bill.time} ·{' '}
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
            {bill?.method !== 'credit' && (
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
            {!demo && (
              <section className="v-panel space-y-2">
                <h3 className="flex items-center gap-2 font-semibold">
                  <Bell size={18} />{' '}
                  {native
                    ? access
                      ? 'Notification access on'
                      : 'Notification access off'
                    : 'Android access required'}
                </h3>
                <p className="text-sm text-vp-ink-2">
                  {native
                    ? 'Vigil checks supported bank, payment and SMS app notifications. Other messages are ignored. Raw images and text are discarded.'
                    : 'The browser reads screenshots locally. Only the Android app can compare them to bank alerts.'}
                </p>
                {native && (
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
                )}
              </section>
            )}
            {bill &&
              (!manual ? (
                <Button
                  block
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setMessage('');
                    setManual(true);
                  }}
                >
                  I checked my bank app
                </Button>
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
                      maxLength={12}
                      value={reference}
                      onChange={(e) => {
                        setMessage('');
                        setReference(e.target.value.replace(/\D/g, ''));
                      }}
                    />
                  </label>
                  <Button block disabled={busy || reference.length !== 12} onClick={() => check(true)}>
                    Confirm manually · {formatRupees(bill.amount)}
                  </Button>
                  <Button
                    block
                    variant="ghost"
                    onClick={() => {
                      setManual(false);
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
