import { useEffect, useRef, useState } from 'react';
import { ShieldAlert, ShieldQuestion, ImagePlus, ArrowUpRight, Bell, Eraser } from 'lucide-react';
import { AppBar } from '../components/shell/AppBar';
import { Button } from '../components/ui/Button';
import { assess, type Context } from '../services/fraud';
import { native, readPaymentRequest, vigil, type SharedItem } from '../services/recognition';
import { formatRupees } from '../utils/format';

const examples = [
  [
    'Refund request',
    'Approve this collect request for ₹2,500 to receive your refund. Enter your UPI PIN.',
  ],
  [
    'Bank caller',
    'Bank officer calling. Your KYC expires now. Share your screen or your account will be blocked.',
  ],
];
const questions = [
  ['receiving', 'I am expecting to receive money'],
  ['caller', 'Someone is guiding me on a call'],
  ['pressure', 'I am being rushed or threatened'],
  ['secret', 'Someone wants my OTP or PIN'],
] as const;

function Alerts() {
  const [status, set] = useState<{ enabled: boolean; alerts: boolean; allowed: boolean }>();
  const [error, fail] = useState(false);
  useEffect(() => {
    const refresh = () =>
      void vigil
        .getStatus()
        .then((s) => {
          set(s);
          fail(false);
        })
        .catch(() => fail(true));
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const active = status?.enabled && status.alerts && status.allowed;
  return (
    <section className="v-panel space-y-2 text-sm">
      <h2 className="flex items-center gap-2 text-base font-bold">
        <Bell size={18} />
        Request warnings · {active ? 'On' : 'Off'}
      </h2>
      <p>
        Vigil can warn you when a supported payment app posts a collect request. Android notification
        access is broad. Vigil checks supported alerts locally. It cannot block payments or listen to
        calls.
      </p>
      {status && !status.enabled && (
        <button className="v-link block" onClick={() => vigil.openSettings().catch(() => fail(true))}>
          Open notification access
        </button>
      )}
      {status?.enabled && status.alerts && !status.allowed && (
        <button className="v-link block" onClick={() => vigil.openAlerts().catch(() => fail(true))}>
          Allow Vigil notifications in Settings
        </button>
      )}
      {status && (status.enabled || status.alerts) && (
        <Button
          variant="secondary"
          block
          onClick={() =>
            vigil
              .setAlerts({ enabled: !status.alerts })
              .then(set)
              .catch(() => fail(true))
          }
        >
          {status.alerts ? 'Turn off warnings' : 'Enable warnings'}
        </Button>
      )}
      {error && <p role="alert">Check notification permissions in Android settings.</p>}
    </section>
  );
}

export function BeforePay({ share, clearShare }: { share?: SharedItem; clearShare: () => void }) {
  const [text, setText] = useState('');
  const [ctx, setCtx] = useState<Context>({});
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const details = useRef<HTMLDetailsElement>(null);
  function reset() {
    version.current++;
    setText('');
    setSource('');
    setCtx({});
    setError('');
    setBusy(false);
    if (details.current) details.current.open = false;
  }
  useEffect(() => {
    if (!share) return;
    reset();
    setSource(share.alert ? 'Payment app warning' : 'Shared request');
    setText(share.text ?? '');
    setError(share.error ?? '');
    clearShare();
    document.querySelector('main')?.scrollTo(0, 0);
  }, [share]);
  async function read(image: File) {
    reset();
    const id = version.current;
    setBusy(true);
    try {
      const decoded = await readPaymentRequest(image);
      const result = decoded.text.trim();
      if (id !== version.current) return;
      if (!result) throw Error();
      setText(result);
      setSource(decoded.qr ? 'QR contents · link not opened' : 'Screenshot text');
    } catch {
      if (id === version.current)
        setError(
          'Could not read the screenshot. Paste the request or choose a clearer image under 10 MB.',
        );
    } finally {
      if (id === version.current) setBusy(false);
    }
  }
  const risk = assess(text, ctx);
  const active = !!text.trim() || Object.values(ctx).some(Boolean);
  const stop = risk.level === 'stop';
  const title = stop
    ? 'Stop. Do not pay.'
    : risk.level === 'review'
      ? 'Pause and verify'
      : 'Cannot verify this request';
  return (
    <div className="pb-8">
      <AppBar
        title={active || busy || error ? 'Payment check' : 'Check before paying'}
        action={
          active || busy || error ? (
            <button className="v-link flex items-center gap-1" onClick={reset}>
              <Eraser size={16} />
              Clear check
            </button>
          ) : null
        }
      />
      <div className="px-4 pt-3 space-y-4">
        {active && (
          <section
            role="status"
            aria-live="polite"
            className={
              'rounded-vp border p-4 space-y-2 ' +
              (stop ? 'bg-[#fff0eb] border-[#ecac9c]' : 'bg-vp-surface border-vp-line')
            }
          >
            <h2 className={'flex gap-2 items-center font-bold text-xl ' + (stop ? 'text-vp-brand' : '')}>
              {stop ? <ShieldAlert className="shrink-0" /> : <ShieldQuestion className="shrink-0" />}
              {title}
            </h2>
            {source && <p className="text-xs font-semibold text-vp-ink-2">{source}</p>}
            {(risk.amount || risk.payee) && (
              <div className="break-words text-lg font-bold">
                {[risk.amount && formatRupees(Number(risk.amount)), risk.payee]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
            {risk.reasons.length ? (
              <ul className="space-y-2 text-sm leading-5">
                {risk.reasons.map((r) => (
                  <li key={r.code}>{r.why}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">
                There is too little evidence to judge. Check the recipient and amount independently
                before paying.
              </p>
            )}
            <p className="text-xs font-semibold text-vp-ink-2">
              Vigil cannot confirm who sent this request.
            </p>
          </section>
        )}
        {!active && !busy && (
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Who’s asking you to pay?</h2>
            <p className="text-sm mt-1 text-vp-ink-2">
              Check a request or describe a call below. Checks run on this device. Never enter a PIN or
              OTP.
            </p>
          </div>
        )}
        {source !== 'Payment app warning' && (
          <section className="space-y-2">
            <label className="v-label">
              Payment request or message
              <textarea
                rows={3}
                className="v-field font-normal"
                placeholder="Paste a message or UPI payment link"
                maxLength={16384}
                autoComplete="off"
                spellCheck={false}
                value={text}
                disabled={busy}
                onChange={(e) => {
                  setText(e.target.value);
                  setSource('');
                  setError('');
                }}
              />
            </label>
            <input
              ref={file}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const img = e.target.files?.[0];
                e.target.value = '';
                if (img) void read(img);
              }}
            />
            <Button
              variant="secondary"
              block
              disabled={busy}
              icon={<ImagePlus size={18} />}
              onClick={() => file.current?.click()}
            >
              {busy ? 'Reading…' : 'Read screenshot or QR'}
            </Button>
            {error && (
              <p role="alert" className="text-sm text-vp-brand">
                {error}
              </p>
            )}
          </section>
        )}
        {!active && !busy && (
          <section>
            <h3 className="v-eyebrow mb-2">Try a sample</h3>
            <div className="grid grid-cols-2 gap-2">
              {examples.map(([label, value]) => (
                <button
                  key={label}
                  className="v-secondary"
                  onClick={() => {
                    setSource('Sample · ' + label);
                    setText(value);
                    setError('');
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}
        <fieldset disabled={busy}>
          <legend className="font-bold text-base mb-1">What’s happening?</legend>
          {questions.map(([key, label]) => (
            <label
              className="flex items-center gap-3 py-3 border-b border-vp-line text-sm font-medium"
              key={key}
            >
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-[#bd3624]"
                checked={!!ctx[key]}
                onChange={(e) => {
                  setCtx({ ...ctx, [key]: e.target.checked });
                  document.querySelector('main')?.scrollTo(0, 0);
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <details ref={details} className="text-sm">
          <summary className="font-semibold cursor-pointer py-2">Compare with your invoice</summary>
          <p>Use the details you independently obtained from your supplier.</p>
          <label className="v-label block mt-3">
            Expected UPI ID
            <input
              className="v-field"
              autoCapitalize="none"
              autoComplete="off"
              placeholder="supplier@bank"
              value={ctx.payee ?? ''}
              onChange={(e) => setCtx({ ...ctx, payee: e.target.value })}
            />
          </label>
          <label className="v-label block my-3">
            Expected amount (₹)
            <input
              className="v-field"
              inputMode="decimal"
              placeholder="0.00"
              value={ctx.amount ?? ''}
              onChange={(e) => setCtx({ ...ctx, amount: e.target.value })}
            />
          </label>
          {active && (
            <button className="v-link" onClick={() => document.querySelector('main')?.scrollTo(0, 0)}>
              View check · {title}
            </button>
          )}
        </details>
        {native && <Alerts />}
        <section className="border-t border-vp-line pt-4 text-sm">
          <h2 className="font-bold">Already sent money?</h2>
          <p className="my-1">
            Contact your bank immediately. In India, call 1930 to report financial cyber fraud.
          </p>
          <a
            className="v-link inline-flex items-center gap-1"
            href="https://cybercrime.gov.in/"
            rel="noopener noreferrer"
            target="_blank"
          >
            National Cyber Crime Reporting Portal <ArrowUpRight size={16} />
          </a>
        </section>
      </div>
    </div>
  );
}
