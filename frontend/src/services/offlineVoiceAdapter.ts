import { native, vigil } from './recognition';

interface SpeechInput {
  lang: string;
  interimResults: boolean;
  onend: () => void;
  onerror: () => void;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechConstructor = new () => SpeechInput;
export type Dictation = { stop(): void; abort(): void };

// A session owns its callbacks. Late results after navigation, retry or typing
// must never replace a newer bill or question.
export function startDictation(
  onFinal: (text: string) => void,
  onError: () => void,
  onPartial?: (text: string) => void,
): Dictation {
  let active = true;
  let rec: SpeechInput | undefined;
  let timer: number | undefined;
  const finish = (text?: string) => {
    if (!active) return;
    active = false;
    window.clearTimeout(timer);
    if (text?.trim()) onFinal(text.trim());
    else onError();
  };
  const abort = () => {
    active = false;
    window.clearTimeout(timer);
    try {
      rec?.abort();
    } catch {
      /* Already stopped. */
    }
  };
  const timeout = () => {
    finish();
    abort();
  };
  const stop = () => {
    if (!active) return;
    if (!rec) return finish();
    window.clearTimeout(timer);
    timer = window.setTimeout(timeout, 4000);
    try {
      rec.stop();
    } catch {
      timeout();
    }
  };

  if (native) {
    void vigil.dictate().then(
      ({ text }) => finish(text),
      () => finish(),
    );
  } else {
    const browser = window as Window & {
      SpeechRecognition?: SpeechConstructor;
      webkitSpeechRecognition?: SpeechConstructor;
    };
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Speech) throw new Error('Speech unavailable');
    rec = new Speech();
    rec.lang = 'en-IN';
    rec.interimResults = !!onPartial;
    rec.onresult = (event) => {
      if (!active) return;
      const parts = Array.from(event.results);
      const text = parts
        .map((part) => part[0]?.transcript)
        .join(' ')
        .trim();
      if (parts.length && parts.every((p) => p.isFinal)) finish(text);
      else onPartial?.(text);
    };
    rec.onend = rec.onerror = () => finish();
    timer = window.setTimeout(timeout, 20000);
    try {
      rec.start();
    } catch (error) {
      abort();
      throw error;
    }
  }
  return { stop, abort };
}
