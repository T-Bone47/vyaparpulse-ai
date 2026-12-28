import {native,vigil} from '../services/recognition'
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Mic, MicOff, ChevronRight, Zap, Package, TrendingUp, DollarSign, HelpCircle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
interface SpeechInput {
  lang: string;
  onend: () => void;
  onerror: () => void;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  start(): void;
  abort(): void;
}
type SpeechConstructor = new () => SpeechInput;

/**
 * Ask SAKSHAM Screen
 * ==================
 * Business intelligence interface — NOT a chatbot.
 * Voice or typed query → Intent → Economic Engine → Deterministic answer.
 *
 * The LLM never computes business numbers.
 * Every answer comes from the Economic Engine, narrated by the Local Reasoner.
 *
 * Route: /ask
 */

const QUICK_QUERIES = [
  { label: 'What changed this week?', icon: Zap, category: 'memory' },
  { label: 'What should I buy tomorrow?', icon: Package, category: 'inventory' },
  { label: 'Which product is selling fastest?', icon: TrendingUp, category: 'demand' },
  { label: 'What are today’s sales?', icon: Package, category: 'stockout' },
  { label: 'Which supplier increased prices?', icon: DollarSign, category: 'margin' },
  { label: 'How much money do I need for stock?', icon: DollarSign, category: 'capital' },
];

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  inventory: { bg: 'var(--sk-alert-soft)', text: 'var(--sk-alert)', border: 'var(--sk-alert-line)' },
  demand:    { bg: 'var(--sk-demand-up-soft)', text: 'var(--sk-demand-up)', border: 'var(--sk-demand-up-line)' },
  margin:    { bg: 'var(--sk-demand-down-soft)', text: 'var(--sk-demand-down)', border: 'var(--sk-demand-down-line)' },
  memory:    { bg: 'var(--sk-memory-soft)', text: 'var(--sk-memory)', border: 'var(--sk-memory-line)' },
  capital:   { bg: 'var(--sk-memory-soft)', text: 'var(--sk-memory)', border: 'var(--sk-memory-line)' },
  stockout:  { bg: 'var(--sk-alert-soft)', text: 'var(--sk-alert)', border: 'var(--sk-alert-line)' },
};

export function AskSaksham() {
  const navigate = useNavigate();
  const { askSaksham } = useApp();
  const [query, setQuery] = React.useState('');
  const [asked, setAsked] = React.useState('');
  const response = React.useMemo(() => asked ? askSaksham(asked) : null, [asked, askSaksham]);
  const [listening, setListening] = React.useState(false);
  const [voiceError, setVoiceError] = React.useState('');
  const recognitionRef = React.useRef<SpeechInput | null>(null);
  React.useEffect(() => () => recognitionRef.current?.abort(), []);

  function handleAsk(text: string) {
    if (!text.trim()) return;
    setVoiceError('');
    setAsked(text.trim());
  }

  function handleVoice() {
    if (listening) {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      setListening(false);
      return;
    }
    if(native){
      setListening(true)
      void vigil.dictate().then(({text})=>{setQuery(text);handleAsk(text)})
        .catch(()=>setVoiceError('Voice unavailable. Please type your question.'))
        .finally(()=>setListening(false))
      return
    }
    const browser = window as Window & { SpeechRecognition?: SpeechConstructor; webkitSpeechRecognition?: SpeechConstructor };
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Speech) return setVoiceError('Voice input is unavailable here. Please type your question.');
    const failed = () => {
      setListening(false);
      setVoiceError('Could not hear your question. Check microphone access or type below.');
    };
    try {
      const rec = new Speech();
      rec.lang = 'en-IN';
      rec.onend = () => setListening(false);
      rec.onresult = event => {
        const transcript = event.results[0][0].transcript;
        setQuery(transcript);
        handleAsk(transcript);
      };
      rec.onerror = () => { if (recognitionRef.current === rec) failed(); };
      recognitionRef.current = rec;
      setVoiceError('');
      setListening(true);
      rec.start();
    } catch {
      failed();
    }
  }

  return (
    <motion.div
      className="flex flex-col h-full bg-vp-bg"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      {/* Header */}
      <div className="sticky top-0 z-10 bg-vp-surface border-b border-vp-line px-4 pt-safe-top">
        <div className="flex items-center gap-3 h-14">
          <button aria-label="Back" onClick={() => navigate(-1)} className="p-1.5 -ml-1.5 rounded-lg text-vp-ink-2 active:scale-95">
            <ArrowLeft size={22} />
          </button>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-vp-ink-3">Ask about your business</p>
            <h1 className="text-base font-bold text-vp-ink leading-tight">ASK SAKSHAM</h1>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5 pb-4">

        {/* Input area */}
        <motion.div
          className="bg-vp-surface rounded-2xl border border-vp-line p-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
        >
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <textarea aria-label="Business question"
                className="w-full text-sm text-vp-ink placeholder-vp-ink-3 bg-transparent resize-none outline-none leading-relaxed"
                placeholder={'What should I buy tomorrow?\nnaalaiku stock vaanganum?\nkal kya kharidna chahiye?'}
                rows={3}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setAsked(''); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleAsk(query);
                  }
                }}
              />
            </div>

            {/* Voice button */}
            <motion.button
              onClick={handleVoice}
              className="p-3 rounded-2xl shrink-0 transition-all"
              style={{
                background: listening ? 'var(--sk-alert)' : 'var(--vp-brand-soft)',
                color: listening ? 'white' : 'var(--vp-brand)',
              }}
              animate={listening ? { scale: [1, 1.1, 1] } : {}}
              transition={{ repeat: Infinity, duration: 0.8 }}
              aria-label={listening ? 'Stop listening' : 'Start voice input'}
            >
              {listening ? <MicOff size={20} /> : <Mic size={20} />}
            </motion.button>
          </div>

          {voiceError && <p role="alert" className="text-xs text-vp-ink-2">{voiceError}</p>}
          {listening && (
            <motion.div
              className="flex items-center gap-2 mt-3 pt-3 border-t border-vp-line"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <div className="flex gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <motion.div
                    key={i}
                    className="w-1 rounded-full"
                    style={{ background: 'var(--sk-alert)', height: 16 }}
                    animate={{ scaleY: [0.4, 1, 0.4] }}
                    transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.1 }}
                  />
                ))}
              </div>
              <p className="text-sm font-medium" style={{ color: 'var(--sk-alert)' }}>Listening…</p>
            </motion.div>
          )}

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-vp-line">
            <p className="text-[10px] text-vp-ink-3">Voice input uses device speech services</p>
            <button
              onClick={() => handleAsk(query)}
              disabled={!query.trim()}
              className="px-4 py-1.5 rounded-xl text-sm font-bold disabled:opacity-40 transition-opacity"
              style={{ background: 'var(--vp-brand)', color: 'white' }}
            >
              Ask →
            </button>
          </div>
        </motion.div>

        {/* Quick queries */}
        {!response && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.1 }}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-vp-ink-3 mb-3">Quick Questions</p>
            <div className="grid grid-cols-2 gap-2.5">
              {QUICK_QUERIES.map((q, i) => {
                const colors = CATEGORY_COLORS[q.category];
                const { icon: QIcon } = q;
                return (
                  <motion.button
                    key={q.label}
                    onClick={() => { setQuery(q.label); handleAsk(q.label); }}
                    className="flex items-start gap-2.5 p-3.5 rounded-2xl border text-left active:scale-97 transition-transform"
                    style={{ background: colors.bg, borderColor: colors.border }}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 + i * 0.04 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    <QIcon size={14} style={{ color: colors.text, flexShrink: 0, marginTop: 2 }} />
                    <span className="text-xs font-semibold leading-snug" style={{ color: 'var(--vp-ink)' }}>
                      {q.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* Response */}
        <AnimatePresence>
          {response && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-3"
            >
              {/* Response block: explicitly styled not as a chat bubble, but as a report */}
              <div className="bg-vp-surface rounded-2xl border-2 border-vp-line-strong overflow-hidden shadow-sm">
                <div className="px-4 py-4">
                  <h2 className="text-base font-bold text-vp-ink mb-1">{response.headline}</h2>
                  {response.explanation.split('\n').map((line, i) => (
                    <p key={i} className="text-sm text-vp-ink leading-relaxed mb-1">{line}</p>
                  ))}
                </div>

                {!!response.evidence.length && (
                  <dl className="px-4 pb-4 divide-y divide-vp-line text-sm">
                    {response.evidence.map(({ label, value }, index) => (
                      <div key={index} className="flex gap-3 justify-between py-2">
                        <dt className="text-vp-ink-2">{label}</dt>
                        <dd className="font-semibold text-vp-ink text-right">{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {response.actionRoute && (
                   <div className="px-4 pb-4">
                     <button
                        onClick={() => navigate(response.actionRoute!)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-vp-surface border-2 border-vp-line-strong shadow-sm active:scale-95 transition-transform"
                      >
                        {response.actionLabel} <ChevronRight size={14} />
                      </button>
                   </div>
                )}
              </div>

              {/* Ask again */}
              <button
                onClick={() => { setAsked(''); setQuery(''); }}
                className="w-full py-3 text-sm font-semibold text-vp-ink-2 text-center"
              >
                Ask another question →
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Disclaimer */}
        <div className="flex items-start gap-2 px-1">
          <HelpCircle size={13} className="text-vp-ink-3 mt-0.5 shrink-0" />
          <p className="text-[10px] text-vp-ink-3 leading-relaxed">
            Answers use your sales and supplier invoices. Demand estimates use up to 14 days of recorded activity.
          </p>
        </div>

      </div>
    </motion.div>
  );
}
