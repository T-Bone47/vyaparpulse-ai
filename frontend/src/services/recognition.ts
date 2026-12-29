import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { readClaim, type Claim, type Credit } from './verification';
import { extractSignals, looksLikeRequest, type RequestSignals } from './fraud';
import { partnerPrefix, readPartnerBill, type PartnerBill } from './partnerBill';

type NativeShare = { text?: string; error?: string; alert?: boolean; message?: boolean };
export type SharedItem = {
  claim?: Claim | null;
  signals?: RequestSignals;
  error?: string;
  alert?: boolean;
  bill?: PartnerBill | null;
};
export function prepareShare(input: NativeShare): SharedItem {
  const text = input.text ?? '';
  if (input.message && !input.alert && text.startsWith(partnerPrefix))
    return { bill: readPartnerBill(text) };
  if (input.alert || input.message || looksLikeRequest(text))
    return { signals: extractSignals(text), alert: input.alert, error: input.error };
  return { claim: readClaim(text), error: input.error };
}
type AlertStatus = { enabled: boolean; alerts: boolean; allowed: boolean };
interface VigilPlugin {
  setAlerts(options: { enabled: boolean }): Promise<AlertStatus>;
  openAlerts(): Promise<void>;
  dictate(): Promise<{ text: string }>;
  getStatus(): Promise<AlertStatus>;
  openSettings(): Promise<void>;
  getCredits(options: { reference: string }): Promise<{ credits: Credit[] }>;
  takeShare(): Promise<NativeShare>;
  recognize(options: { dataUrl: string }): Promise<{ text: string }>;
  addListener(event: 'shareReady', notify: () => void): Promise<PluginListenerHandle>;
}
export const vigil = registerPlugin<VigilPlugin>('Vigil');
export const native = Capacitor.getPlatform() === 'android';
function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Cannot read image'));
    reader.readAsDataURL(blob);
  });
}

export async function recognizeImage(image: string | Blob | HTMLCanvasElement): Promise<string> {
  if (image instanceof Blob && image.size > 10 * 1024 * 1024) throw new Error('Choose a smaller image.');
  if (native) {
    const input =
      typeof image === 'string'
        ? image
        : image instanceof Blob
          ? await dataUrl(image)
          : image.toDataURL();
    return (await vigil.recognize({ dataUrl: input })).text;
  }
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    workerPath: location.origin + '/ocr/worker.min.js',
    corePath: location.origin + '/ocr',
    langPath: location.origin + '/ocr',
  });
  try {
    return (await worker.recognize(image)).data.text;
  } finally {
    await worker.terminate();
  }
}

// Decode the QR as untrusted text. Never hand a payment URI to Android or a browser.
export async function readPaymentRequest(image: File) {
  if (image.size > 10 * 1024 * 1024) throw new Error('Image too large');
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(image);
    try {
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const { default: decode } = await import('jsqr');
        const qr = decode(pixels.data, canvas.width, canvas.height);
        if (qr) return { text: qr.data, qr: true };
      }
    } finally {
      bitmap.close();
    }
  }
  return { text: await recognizeImage(image), qr: false };
}
