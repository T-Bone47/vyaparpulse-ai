import { billTotal, anonymous } from '../utils/money';
import { readDraft, saveDraft, forgetDraft, type DraftLine } from '../services/saleDraft';
import { native, vigil } from '../services/recognition';
import { ClientExtractor } from '../engine/clientExtractor';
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
import { PrototypeNote } from '../components/ui/PrototypeNote';
import { ChangeChips } from '../components/ui/ChangeChips';
import { sampleParsedSale } from '../data/mockData';
import { formatRupees, itemSummary } from '../utils/format';
import { useApp } from '../contexts/AppContext';
import { VoiceAgentClient, type VoiceAgentEvent } from '../services/voiceAgentClient';
import { OfflineVoiceAdapter } from '../services/offlineVoiceAdapter';
import { mapVoiceToCanonical } from '../services/canonicalTransaction';
import type { ChangeImpact, LineItem, PaymentMethod, Transaction } from '../types';

type Phase = 'idle' | 'listening' | 'parsing' | 'review' | 'manual' | 'saved';

const TRANSCRIPT = sampleParsedSale.transcript;
const DEFAULT_VOICE_URL = import.meta.env.VITE_VOICE_URL;

export function RecordSale() {
  const navigate = useNavigate();
  const { addSale, offline, transactions, impact, mode } = useApp();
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
  const activeModeRef = React.useRef<'remote' | 'offline'>('remote');
  const offlineVoiceAdapterRef = React.useRef(new OfflineVoiceAdapter());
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
      offlineVoiceAdapterRef.current.stopListening();
      timers.current.forEach((t) => window.clearTimeout(t));
      if (autoStopTimer.current) window.clearTimeout(autoStopTimer.current);
    },
    [],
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

  const finishListeningLiveRef = React.useRef<() => void>(() => {});

  // --- LIVE MODE: dual-mode voice (remote voice agent -> local on-device fallback) ---
  const startListeningLive = async () => {
    clearAutoTimers();
    setPhase('listening');
    setTranscript('');
    setVoiceError(null);

    // Safety timeout: auto-finalize after 5 seconds if merchant doesn't tap stop
    autoStopTimer.current = window.setTimeout(() => {
      finishListeningLiveRef.current();
    }, 5000);

    const handleEvent = (event: VoiceAgentEvent) => {
      if (event.type === 'partial' || event.type === 'wake' || event.type === 'heard') {
        setTranscript(event.text);
        if (event.text && event.text.trim()) {
          clearAutoTimers();
          autoStopTimer.current = window.setTimeout(() => {
            finishListeningLiveRef.current();
          }, 2000);
        }
      } else if (event.type === 'result') {
        clearAutoTimers();
        setTranscript(event.transcript);
        if (event.cancelled) {
          setPhase('idle');
          return;
        }
        const parts = event.transcript.split(
          /\s+and\s+(?=\d|one |two |three |four |five |six |seven |eight |nine |ten )|[,;]\s+(?=\d)/i,
        );
        if (parts.length > 1) {
          const lines = parts.map((part) => ClientExtractor.extract(part).transaction);
          if (lines.every((line) => line && line.item && line.item !== 'Unspecified item')) {
            setItems(lines.flatMap((line) => mapVoiceToCanonical(line!).items));
            setCustomerName(lines.find((line) => line?.customer)?.customer ?? 'Walk-in customer');
            setVoiceConfidence(null);
            setAmbiguous(false);
            setPhase('review');
          } else {
            setVoiceError('Could not read every item. Please enter the bill manually.');
            setPhase('idle');
          }
          return;
        }
        if (!event.accepted || !event.transaction) {
          setVoiceError("Didn't catch the sale details.");
          setPhase('idle');
          return;
        }
        const canonical = mapVoiceToCanonical(event.transaction);
        setItems(canonical.items.map((i) => ({ name: i.name, qty: i.qty, unitPrice: i.unitPrice })));
        setVoiceConfidence(event.transaction.confidence);
        setAmbiguous(false);
        setCustomerName(canonical.customerName);
        setPhase('review');
      } else if (event.type === 'error') {
        clearAutoTimers();
        setVoiceError("Didn't catch the sale details.");
        setPhase('idle');
      }
    };

    if (voiceClient) {
      try {
        activeModeRef.current = 'remote';
        await voiceClient.startListening(handleEvent);
        return;
      } catch (remoteErr) {
        console.log('Remote voice agent unreachable; attempting offline voice recognition.', remoteErr);
      }
    }

    if (native) {
      clearAutoTimers();
      try {
        const { text } = await vigil.dictate();
        const parsed = ClientExtractor.extract(text);
        handleEvent({
          type: 'result',
          accepted: parsed.ok,
          cancelled: !!parsed.cancel,
          reason: parsed.reason ?? '',
          transaction: parsed.transaction,
          transcript: text,
        });
      } catch {
        setPhase('idle');
        setVoiceError('Voice input unavailable. Enter the sale manually.');
      }
      return;
    }
    // Browser speech support depends on the platform.
    activeModeRef.current = 'offline';
    try {
      await offlineVoiceAdapterRef.current.startListening(handleEvent);
    } catch (offlineErr) {
      clearAutoTimers();
      setPhase('idle');
      setVoiceError("Didn't catch the sale details.");
    }
  };

  const finishListeningLive = React.useCallback(() => {
    clearAutoTimers();
    setPhase('parsing');
    // Safety timeout in case backend/socket never responds (never hang on 'Reading your sale...')
    autoStopTimer.current = window.setTimeout(() => {
      setPhase('idle');
      setVoiceError("Didn't catch the sale details.");
    }, 4000);
    if (activeModeRef.current === 'remote') {
      voiceClient?.stopListening();
    } else {
      offlineVoiceAdapterRef.current.stopListening();
    }
  }, [clearAutoTimers, voiceClient]);

  finishListeningLiveRef.current = finishListeningLive;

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
    setVoiceError(null);
  };

  return (
    <div className="pb-8">
      <AppBar
        title="Record sale"
        subtitle={phase === 'saved' ? 'Saved' : 'Speak or tap — whatever is quicker'}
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
              <PrototypeNote>
                {mode === 'live'
                  ? 'Tap the microphone to use your speech service, or enter the items manually.'
                  : 'In this demo, tap the mic to replay a sample sale.'}
              </PrototypeNote>
            ) : null}
            {voiceError ? (
              <div className="rounded-vp border border-red-200 bg-red-50 p-4 text-center">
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
