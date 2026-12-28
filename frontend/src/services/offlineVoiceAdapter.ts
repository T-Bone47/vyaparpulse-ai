import type { VoiceAgentEvent } from './voiceAgentClient';
import { ClientExtractor } from '../engine/clientExtractor';

export class OfflineVoiceAdapter {
  private recognition: any = null;
  private isListening = false;
  private currentTranscript = '';
  private onEventCallback: ((event: VoiceAgentEvent) => void) | null = null;
  private stopTimer: number | null = null;

  async startListening(onEvent: (event: VoiceAgentEvent) => void): Promise<void> {
    this.currentTranscript='';
    this.isListening = true;
    this.currentTranscript = '';
    this.onEventCallback = onEvent;

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      throw new Error('On-device speech recognition is not supported in this environment.');
    }

    try {
      const rec = new SpeechRec();
      this.recognition = rec;
      rec.lang = 'en-IN';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (!this.isListening) {
          try { rec.stop(); } catch { /* Best effort during shutdown. */ }
        }
      };

      rec.onresult = (event: any) => {
        if (!this.isListening) return;
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) {
            final += item[0].transcript;
          } else {
            interim += item[0].transcript;
          }
        }

        const candidate = (final || interim).trim();
        if (candidate) {
          this.currentTranscript = candidate;
          this.onEventCallback?.({ type: 'partial', mode: 'local', text: candidate });
        }

        if (final) {
          this.finalize(final);
        }
      };

      rec.onerror = (err: any) => {
        if (!this.isListening) return;
        console.warn('OfflineVoiceAdapter: recognition error', err);
        // If error or no speech, handle gracefully
        if (this.currentTranscript) {
          this.finalize(this.currentTranscript);
        } else {
          this.onEventCallback?.({ type: 'error', message: "Didn't catch the sale details." });
        }
      };

      rec.onend = () => {
        if (!this.isListening) return;
        if (this.currentTranscript) {
          this.finalize(this.currentTranscript);
        } else {
          this.onEventCallback?.({ type: 'error', message: "Didn't catch the sale details." });
        }
      };

      rec.start();
    } catch (err) {
      this.isListening = false;
      throw err;
    }
  }

  stopListening(): void {
    this.isListening = false;
    if (this.stopTimer) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch { /* Best effort during shutdown. */ }
      this.recognition = null;
    }

    if (this.currentTranscript) {
      this.finalize(this.currentTranscript);
    }
  }

  private finalize(text: string): void {
    if (!this.onEventCallback) return;
    const cb = this.onEventCallback;
    this.onEventCallback = null;

    const extraction = ClientExtractor.extract(text);
    cb({
      type: 'result',
      accepted: extraction.ok,
      cancelled: !!extraction.cancel,
      reason: extraction.reason ?? '',
      transcript: text,
      transaction: extraction.transaction,
    });
  }
}
