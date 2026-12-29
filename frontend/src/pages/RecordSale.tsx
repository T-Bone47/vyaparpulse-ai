import { billTotal, anonymous } from '../utils/money';
import { readDraft, saveDraft, forgetDraft, type DraftLine } from '../services/saleDraft';
import { parseVoiceBill } from '../engine/voiceBill';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, CloudOff } from 'lucide-react';
import { AppBar } from '../components/shell/AppBar';
import { VoiceCapture } from '../components/sell/VoiceCapture';
import { SaleReviewCard } from '../components/sell/SaleReviewCard';
import { ManualSaleForm } from '../components/sell/ManualSaleForm';
import { Surface } from '../components/ui/Surface';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ChangeChips } from '../components/ui/ChangeChips';
import { sampleParsedSale } from '../data/mockData';
import { formatRupees, itemSummary } from '../utils/format';
import { useApp } from '../contexts/AppContext';
import { VoiceAgentClient, type VoiceAgentEvent } from '../services/voiceAgentClient';
import { startDictation, type Dictation } from '../services/offlineVoiceAdapter';
import type { VoiceTransaction } from '../services/canonicalTransaction';
import type { ChangeImpact, LineItem, PaymentMethod, Transaction } from '../types';

type Phase = 'idle' | 'listening' | 'parsing' | 'review' | 'manual' | 'saved';

const TRANSCRIPT = sampleParsedSale.transcript;
const DEFAULT_VOICE_URL = import.meta.env.VITE_VOICE_URL;

export function RecordSale() {
  const navigate = useNavigate();
  const { addSale, offline, transactions, impact, mode, sakshamAnalyses } = useApp();
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [transcript, setTranscript] = React.useState('');
  const [items, setItems] = React.useState<LineItem[]>([]);
  const [customerName, setCustomerName] = React.useState<string | null>(null);
  const [ambiguous, setAmbiguous] = React.useState(true);
  const [method, setMethod] = React.useState<PaymentMethod>('upi');
  const [resume, setResume] = React.useState(() => (mode === 'live' ? readDraft() : null));
  const [pending, setPending] = React.useState<DraftLine[]>();
  const [draftError, setDraftError] = React.useState(false);
  const [billId, setBillId] = React.useState<string>(() => crypto.randomUUID());
  const remember = React.useCallback(
    (customer: string, lines: DraftLine[]) => {
      if (mode === 'live') setDraftError(!saveDraft({ id: billId, customer, lines, method }));
    },
    [billId, method, mode],
  );
  React.useEffect(() => {
    if (phase === 'review')
      remember(
        customerName ?? '',
        items.map((i) => ({ name: i.name, qty: String(i.qty), unitPrice: String(i.unitPrice) })),
      );
  }, [phase, customerName, items, remember]);
  React.useEffect(() => {
    if (resume && transactions.some((t) => t.id === resume.id)) {
      forgetDraft(resume.id);
      setResume(null);
    }
  }, [transactions, resume]);
  React.useEffect(() => {
    document.querySelector('main')?.scrollTo(0, 0);
  }, [phase]);
  const [saved, setSaved] = React.useState<Transaction | null>(null);
  const [voiceConfidence, setVoiceConfidence] = React.useState<number | null>(null);
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const timers = React.useRef<number[]>([]);
  const autoStopTimer = React.useRef<number | null>(null);
  const dictation = React.useRef<Dictation | null>(null);
  const request = React.useRef(0);
  const [units, setUnits] = React.useState<string[]>([]);
  const voiceClient = React.useMemo(
    () => (mode === 'live' && DEFAULT_VOICE_URL ? new VoiceAgentClient(DEFAULT_VOICE_URL) : null),
    [mode],
  );

  const clearAutoTimers = React.useCallback(() => {
    if (autoStopTimer.current) {
      window.clearTimeout(autoStopTimer.current);
      autoStopTimer.current = null;
    }
  }, []);

  React.useEffect(
    () => () => {
      voiceClient?.stopListening(false);
      request.current++;
      dictation.current?.abort();
      timers.current.forEach((t) => window.clearTimeout(t));
      if (autoStopTimer.current) window.clearTimeout(autoStopTimer.current);
    },
    [voiceClient],
  );

  const total = billTotal(items);

  // --- DEMO MODE: unchanged from before this integration ---
  const startListeningDemo = () => {
    setPhase('listening');
    setTranscript('');
    const words = TRANSCRIPT.split(' ');
    words.forEach((_, i) => {
      const t = window.setTimeout(() => setTranscript(words.slice(0, i + 1).join(' ')), 180 * (i + 1));
      timers.current.push(t);
    });
    const stop = window.setTimeout(() => finishListeningDemo(), 180 * words.length + 500);
    timers.current.push(stop);
  };

  const finishListeningDemo = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    setTranscript(TRANSCRIPT);
    setPhase('parsing');
    const t = window.setTimeout(() => {
      setItems(sampleParsedSale.items);
      setAmbiguous(true);
      setCustomerName(null);
      setPhase('review');
    }, 1100);
    timers.current.push(t);
  };

  const startListeningLive = async () => {
    const id = ++request.current;
    dictation.current?.abort();
    dictation.current = null;
    clearAutoTimers();
    setPhase('listening');
    setTranscript('');
    setVoiceError(null);
    setUnits([]);
    let stopping = false;

    const complete = (text: string, remote?: VoiceTransaction, error?: string) => {
      if (request.current !== id) return;
      request.current++;
      clearAutoTimers();
      voiceClient?.stopListening(false);
      setTranscript(text);
      const result = parseVoiceBill(
        text,
        sakshamAnalyses.map((a) => a.product),
        remote,
      );
      if (!result.ok || error) {
        setPhase('idle');
        if (!result.ok && result.cancelled) {
          setTranscript('');
          return;
        }
        setVoiceError(error || (!result.ok ? result.reason : null));
        return;
      }
      setItems(result.items);
      setUnits(result.units);
      setVoiceConfidence(remote?.confidence ?? null);
      setCustomerName(result.customer);
      setAmbiguous(false);
      setPhase('review');
    };
    const failed = () =>
      complete(
        '',
        undefined,
        'Could not hear a complete sale. Check speech access or enter it manually.',
      );
    const stopRemote = () => {
      if (request.current !== id || stopping) return;
      stopping = true;
      clearAutoTimers();
      setPhase('parsing');
      autoStopTimer.current = window.setTimeout(failed, 5000);
      voiceClient?.stopListening();
    };
    const handleEvent = (event: VoiceAgentEvent) => {
      if (request.current !== id) return;
      if (event.type === 'partial' || event.type === 'heard') {
        setTranscript(event.text);
        if (!stopping && event.text.trim()) {
          clearAutoTimers();
          autoStopTimer.current = window.setTimeout(stopRemote, 2500);
        }
      } else if (event.type === 'result') {
        if (event.cancelled) complete('cancel');
        else if (event.accepted && event.transaction) complete(event.transcript, event.transaction);
        else
          complete(
            event.transcript,
            undefined,
            'Could not read the full sale. Repeat it or enter it manually.',
          );
      } else if (event.type === 'error' || event.type === 'timeout') failed();
    };
    if (voiceClient) {
      dictation.current = { stop: stopRemote, abort: () => voiceClient.stopListening(false) };
      try {
        await voiceClient.startListening(handleEvent);
        if (request.current === id && !stopping && !autoStopTimer.current)
          autoStopTimer.current = window.setTimeout(stopRemote, 15000);
        return;
      } catch {
        if (request.current !== id || stopping) return;
        voiceClient.stopListening(false);
        clearAutoTimers();
      }
    }
    try {
      dictation.current = startDictation(complete, failed, setTranscript);
    } catch {
      failed();
    }
  };

  const finishListeningLive = () => {
    setPhase('parsing');
    dictation.current?.stop();
  };

  const startListening = mode === 'live' ? startListeningLive : startListeningDemo;
  const finishListening = mode === 'live' ? finishListeningLive : finishListeningDemo;

  const saving = React.useRef(false);
  const [saveError, setSaveError] = React.useState('');
  const confirm = async () => {
    if (saving.current || (method === 'credit' && anonymous(customerName))) return;
    saving.current = true;
    setSaveError('');
    try {
      const sale = await addSale({
        id: billId,
        customerName: customerName ?? 'Walk-in customer',
        items,
        method,
        source: transcript ? 'voice' : 'manual',
      });
      if (mode === 'live') forgetDraft(billId);
      setDraftError(false);
      setSaved(sale);
      setPhase('saved');
    } catch (err) {
      if (err instanceof Error && err.message === 'Bill already saved') {
        setSaveError('This bill was already saved. Check the ledger.');
        return;
      }
      setSaveError('Could not save the bill. Check storage and prices, then retry.');
    } finally {
      saving.current = false;
    }
  };

  const reset = () => {
    if (mode === 'live') forgetDraft(billId);
    setPending(undefined);
    setBillId(crypto.randomUUID());
    setDraftError(false);
    setSaveError('');
    setPhase('idle');
    setTranscript('');
    setCustomerName(null);
    setAmbiguous(true);
    setMethod('upi');
    setItems([]);
    setSaved(null);
    setVoiceConfidence(null);
    setUnits([]);
    setVoiceError(null);
  };

  return (
    <div className="pb-8">
      <AppBar
        title="Record sale"
        back={false}
        action={
          offline ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-vp-gold-soft px-2.5 py-1.5 text-vp-small font-bold text-vp-gold-ink">
              <CloudOff size={14} aria-hidden="true" /> Offline
            </span>
          ) : null
        }
      />

      <div className="px-4 pt-4">
        {draftError && (
          <p role="alert" className="mb-3 text-sm text-vp-pending">
            Could not update the draft. Check device storage or other open tabs before leaving this
            screen.
          </p>
        )}
        {resume ? (
          <section className="v-panel space-y-3">
            <h2 className="text-lg font-bold">Unfinished sale</h2>
            <p className="break-words">
              {resume.customer || 'Walk-in customer'} ·{' '}
              {resume.lines.map((l) => l.name || 'Unfinished item').join(', ')}
            </p>
            <p className="text-sm text-vp-ink-2">
              This draft is saved on this device. Review it before adding it to the ledger.
            </p>
            <Button
              block
              onClick={() => {
                setBillId(resume.id);
                setMethod(resume.method);
                setCustomerName(resume.customer);
                setPending(resume.lines);
                setResume(null);
                setPhase('manual');
              }}
            >
              Resume bill
            </Button>
            <Button
              variant="secondary"
              block
              onClick={() => {
                if (forgetDraft(resume.id)) {
                  setResume(null);
                  setDraftError(false);
                } else setDraftError(true);
              }}
            >
              Discard draft
            </Button>
          </section>
        ) : phase === 'idle' || phase === 'listening' || phase === 'parsing' ? (
          <div className="space-y-4">
            <VoiceCapture
              phase={phase}
              transcript={transcript}
              onStart={startListening}
              onStop={finishListening}
              onManual={() => {
                setItems([]);
                setCustomerName(null);
                setPhase('manual');
              }}
            />

            {phase === 'idle' ? (
              <p className="text-center text-sm text-vp-ink-2">
                {mode === 'live'
                  ? 'Voice entry uses your speech service. Review the bill before saving.'
                  : 'In this demo, tap the mic to replay a sample sale.'}
              </p>
            ) : null}
            {voiceError ? (
              <div role="alert" className="rounded-vp border border-red-200 bg-red-50 p-4 text-center">
                <p className="text-vp-body font-semibold text-red-700">{voiceError}</p>
                <div className="mt-3 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceError(null);
                      startListening();
                    }}
                    className="vp-focus rounded-vp bg-vp-brand px-4 py-2 text-vp-label font-bold text-vp-ink-inv shadow-sm transition hover:opacity-90 active:scale-95"
                  >
                    RETRY
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceError(null);
                      setTranscript('');
                      setPhase('idle');
                    }}
                    className="vp-focus rounded-vp border border-vp-line-strong bg-vp-surface px-4 py-2 text-vp-label font-bold text-vp-ink transition hover:bg-vp-surface-soft active:scale-95"
                  >
                    CANCEL
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {phase === 'manual' ? (
          <ManualSaleForm
            initial={items}
            pending={pending}
            onDraft={remember}
            name={customerName ?? ''}
            onCancel={reset}
            onReview={(name, picked) => {
              setPending(undefined);
              setItems(picked);
              setVoiceConfidence(null);
              setUnits([]);
              setCustomerName(name);
              setAmbiguous(false);
              setTranscript('');
              setPhase('review');
            }}
          />
        ) : null}

        {saveError && (
          <p role="alert" className="text-vp-danger">
            {saveError}
          </p>
        )}
        {phase === 'review' ? (
          <SaleReviewCard
            items={items}
            total={total}
            customerOptions={sampleParsedSale.customerOptions}
            customerName={customerName}
            ambiguous={ambiguous}
            method={method}
            voiceConfidence={voiceConfidence}
            transcript={mode === 'live' ? transcript : undefined}
            units={units}
            onPickCustomer={(name) => {
              setCustomerName(name);
              setAmbiguous(false);
            }}
            onMethodChange={setMethod}
            onConfirm={confirm}
            onEdit={() => setPhase('manual')}
            onRecordAgain={startListening}
          />
        ) : null}

        {phase === 'saved' && saved ? (
          <SavedSale
            sale={transactions.find((t) => t.id === saved.id) ?? saved}
            offline={offline}
            impact={impact}
            onAnother={reset}
            onLedger={() => navigate('/ledger')}
          />
        ) : null}
      </div>
    </div>
  );
}

interface SavedSaleProps {
  sale: Transaction;
  offline: boolean;
  impact: ChangeImpact | null;
  onAnother: () => void;
  onLedger: () => void;
}

function SavedSale({ sale, offline, impact, onAnother, onLedger }: SavedSaleProps) {
  const navigate = useNavigate();
  const awaiting = sale.status !== 'paid';
  return (
    <div className="space-y-3">
      <Surface className="text-center">
        <motion.span
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 20 }}
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-vp-paid-soft text-vp-paid"
        >
          <CheckCircle2 size={30} strokeWidth={2.6} aria-hidden="true" />
        </motion.span>
        <h2 className="mt-3 text-vp-h1 font-bold text-vp-ink">Sale recorded</h2>
        <p className="vp-num mt-1 text-vp-hero font-extrabold text-vp-ink">
          {formatRupees(sale.amount)}
        </p>
        <p className="text-vp-body text-vp-ink-2">
          {sale.name} · {itemSummary(sale.items)}
        </p>
        <p className="vp-num mt-2 text-vp-small font-semibold text-vp-ink-3">
          Sale {sale.ref} · {sale.time}
        </p>
        <div className="mt-3 flex justify-center">
          <StatusBadge
            status={sale.status}
            size="md"
            note={sale.status === 'paid' ? 'closed' : formatRupees(sale.amount)}
          />
        </div>
      </Surface>

      {awaiting && (
        <Button size="lg" block onClick={() => navigate('/verify?bill=' + sale.id)}>
          Check payment
        </Button>
      )}
      {!awaiting && sale.method !== 'cash' ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="rounded-vp border border-vp-paid-line bg-vp-paid-soft p-4"
        >
          <p className="flex items-center gap-2 text-vp-body font-bold text-vp-paid">
            <CheckCircle2 size={16} strokeWidth={2.6} aria-hidden="true" />
            Payment received and matched
          </p>
          <p className="mt-1 text-vp-body text-vp-ink-2">
            {formatRupees(sale.amount)} from {sale.name} was reconciled against {sale.ref}.
          </p>
          {impact && impact.rows.length ? (
            <div className="mt-3 border-t border-vp-paid-line pt-3">
              <ChangeChips impact={impact} />
            </div>
          ) : null}
        </motion.div>
      ) : null}

      {offline ? (
        <Surface tone="muted">
          <p className="flex items-center gap-2 text-vp-body font-bold text-vp-gold-ink">
            <CloudOff size={16} strokeWidth={2.5} aria-hidden="true" />
            Saved on this device
          </p>
          <p className="mt-1 text-vp-body text-vp-ink-2">Payment checks use credits on this device.</p>
        </Surface>
      ) : null}

      <Button size="lg" block onClick={onAnother}>
        Record another sale
      </Button>
      <Button variant="secondary" block onClick={onLedger}>
        View ledger
      </Button>
    </div>
  );
}
