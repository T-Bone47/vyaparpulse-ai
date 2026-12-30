import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  ShieldQuestion,
  ScanLine,
  ArrowUpRight,
  Bell,
  RotateCcw,
  PhoneCall,
  Banknote,
  ArrowUp,
  LockKeyhole,
  ReceiptText,
  ChevronDown,
  Check,
  Phone,
  MessageSquareText,
} from 'lucide-react';
import { AppBar } from '../components/shell/AppBar';
import { Button } from '../components/ui/Button';
import {
  assess,
  assessSignals,
  extractSignals,
  type RequestSignals,
  type Context,
} from '../services/fraud';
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
        vigil. can warn you when a supported payment app posts a collect request. Android notification
        access is broad. vigil. checks supported alerts locally. It cannot block payments or listen to
        calls.
      </p>
      {status && !status.enabled && (
        <button className="v-link block" onClick={() => vigil.openSettings().catch(() => fail(true))}>
          Open notification access
        </button>
      )}
      {status?.enabled && status.alerts && !status.allowed && (
        <button className="v-link block" onClick={() => vigil.openAlerts().catch(() => fail(true))}>
          Allow vigil. notifications in Settings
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
  const scenario = import.meta.env.MODE === 'showcase'
    ? new URLSearchParams(window.location.search).get('sample')
    : null;
  const initial = scenario === 'refund' ? examples[0] : scenario === 'caller' ? examples[1] : null;
  const [text, setText] = useState(initial?.[1] ?? '');
  const [signals, setSignals] = useState<RequestSignals>();
  const [ctx, setCtx] = useState<Context>({});
  const [source, setSource] = useState(initial ? 'Sample · ' + initial[0] : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const details = useRef<HTMLDetailsElement>(null);
  const report = useRef<HTMLElement>(null);
  const anchor = useRef<{ node: HTMLElement; top: number } | null>(null);
  const [compact, setCompact] = useState(false);
  const showReport = () => {
    report.current?.scrollIntoView({ block: 'start' });
    report.current?.focus({ preventScroll: true });
  };
  // Keep the control under the same finger when reasons above it change height.
  function changeContext(control: HTMLElement, next: Context) {
    anchor.current = { node: control, top: control.getBoundingClientRect().top };
    setCtx(next);
  }
  useLayoutEffect(() => {
    if (!anchor.current) return;
    const { node, top } = anchor.current;
    anchor.current = null;
    document.querySelector('main')?.scrollBy(0, node.getBoundingClientRect().top - top);
  }, [ctx]);
  function reset() {
    document.querySelector('main')?.scrollTo(0, 0);
    version.current++;
    setText('');
    setSignals(undefined);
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
    setSignals(share.signals);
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
      setSignals(extractSignals(result));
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
  const risk = signals ? assessSignals(signals, ctx) : assess(text, ctx);
  const active = !!signals || !!text.trim() || Object.values(ctx).some(Boolean);
  const checklistOnly = !signals && !text.trim() && source !== 'Payment app warning';
  useLayoutEffect(() => {
    const main = document.querySelector('main');
    const heading = report.current?.querySelector('h2');
    if (!active || !main || !heading) {
      setCompact(false);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting), {
      root: main,
      rootMargin: '-65px 0px 0px 0px',
      threshold: 0.5,
    });
    observer.observe(heading);
    return () => observer.disconnect();
  }, [active, checklistOnly]);
  const stop = risk.level === 'stop';
  const title = stop
    ? 'Stop. Do not pay.'
    : risk.level === 'review'
      ? 'Pause and verify'
      : 'Cannot verify this request';
  const RiskIcon = stop ? ShieldAlert : ShieldQuestion;
  const refund = risk.reasons.some((r) => r.code === 'receive');
  const verdict = active && (
    <section
      ref={report}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      tabIndex={-1}
      className={'v-verdict ' + risk.level}
    >
      <h2>
        <RiskIcon size={25} className="shrink-0" />
        {title}
      </h2>
      {source && <p className="v-source">{source}</p>}
      {(risk.amount || risk.payee) && (
        <p className={refund && risk.amount ? 'v-request-value outgoing' : 'v-request-value'}>
          {refund && risk.amount && <span className="v-outgoing">Money at risk</span>}
          {[risk.amount && formatRupees(Number(risk.amount)), risk.payee].filter(Boolean).join(' · ')}
        </p>
      )}
      {risk.reasons.length ? (
        <ul>
          {risk.reasons
            .filter((r) => !refund || r.code !== 'request')
            .map((r) => (
              <li key={r.code}>{r.why}</li>
            ))}
        </ul>
      ) : (
        <p>
          There is too little evidence to judge. Check the recipient and amount independently before
          paying.
        </p>
      )}
      <p className="v-disclaimer">vigil. cannot confirm who sent this request.</p>
    </section>
  );
  return (
    <div className="v-check pb-8">
      <AppBar
        title={
          active && compact ? (
            <button className={'v-compact ' + risk.level} onClick={showReport}>
              <span>{title}</span>
              <small>
                View reasons <ArrowUp size={13} />
              </small>
            </button>
          ) : active || busy || error ? (
            'Payment check'
          ) : (
            'Check before paying'
          )
        }
        action={
          active || busy || error ? (
            <button className="v-link flex items-center gap-1" onClick={reset}>
              <RotateCcw size={15} />
              Clear check
            </button>
          ) : null
        }
      />
      <div className="px-4 pt-4 space-y-5">
        {!checklistOnly && verdict}
        {source !== 'Payment app warning' && (
          <section className="v-input">
            <label className="v-label">
              <span className="flex items-center gap-2">
                <MessageSquareText size={19} /> Payment request or message
              </span>
              <textarea
                rows={text ? 3 : 2}
                className="v-field font-normal"
                placeholder="Paste a message or UPI link for an instant check"
                aria-describedby="check-privacy"
                maxLength={16384}
                autoComplete="off"
                spellCheck={false}
                value={text}
                disabled={busy}
                onChange={(e) => {
                  setSignals(undefined);
                  setText(e.target.value);
                  if (
                    e.nativeEvent instanceof InputEvent &&
                    e.nativeEvent.inputType === 'insertFromPaste'
                  ) {
                    setSignals(extractSignals(e.target.value));
                    setText('');
                    e.currentTarget.blur();
                    document.querySelector('main')?.scrollTo(0, 0);
                  }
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
              block
              disabled={busy}
              icon={<ScanLine size={20} />}
              onClick={() => file.current?.click()}
            >
              {busy ? 'Reading…' : 'Read screenshot or QR'}
            </Button>
            <p className="v-privacy" id="check-privacy">
              <LockKeyhole size={14} />
              {signals
                ? 'Original input cleared. Enter new text to replace the check.'
                : 'Checks run as you type. Never enter a PIN or OTP.'}
            </p>
            {error && (
              <p role="alert" className="text-sm text-vp-danger">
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
                  className="v-secondary v-sample vp-press"
                  onClick={() => {
                    document.querySelector('main')?.scrollTo(0, 0);
                    setSource('Sample · ' + label);
                    setText(value);
                    setError('');
                  }}
                >
                  {label === 'Bank caller' ? <PhoneCall size={18} /> : <Banknote size={19} />}
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}
        {checklistOnly && verdict}
        <fieldset disabled={busy} className="v-questions">
          <legend className="font-bold text-lg tracking-tight mb-2">What’s happening?</legend>
          {questions.map(([key, label]) => (
            <label className={ctx[key] ? 'selected' : undefined} key={key}>
              <input
                type="checkbox"

                checked={!!ctx[key]}
                onChange={(e) => {
                  changeContext(e.currentTarget.parentElement!, { ...ctx, [key]: e.target.checked });
                }}
              />
              <span aria-hidden="true">{ctx[key] && <Check size={16} strokeWidth={3} />}</span>
              {label}
            </label>
          ))}
        </fieldset>
        <details ref={details} className="v-compare text-sm">
          <summary>
            <ReceiptText size={19} />
            Compare with your invoice
            <ChevronDown size={18} />
          </summary>
          <p>Use the details you independently obtained from your supplier.</p>
          <label className="v-label block mt-3">
            Expected UPI ID
            <input
              className="v-field"
              autoCapitalize="none"
              autoComplete="off"
              placeholder="supplier@bank"
              value={ctx.payee ?? ''}
              onChange={(e) => changeContext(e.currentTarget, { ...ctx, payee: e.target.value })}
            />
          </label>
          <label className="v-label block my-3">
            Expected amount (₹)
            <input
              className="v-field"
              inputMode="decimal"
              placeholder="0.00"
              value={ctx.amount ?? ''}
              onChange={(e) => changeContext(e.currentTarget, { ...ctx, amount: e.target.value })}
            />
          </label>
          {active && (
            <button className="v-link" onClick={showReport}>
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
          <a className="v-link mr-4 inline-flex items-center gap-2" href="tel:1930">
            <Phone size={16} />
            Call 1930
          </a>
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
