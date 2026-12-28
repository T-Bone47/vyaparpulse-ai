import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { Credit } from './verification';

interface VigilPlugin {
  dictate(): Promise<{ text: string }>;
  getStatus(): Promise<{ enabled: boolean }>;
  openSettings(): Promise<void>;
  getCredits(): Promise<{ credits: Credit[] }>;
  takeShare(): Promise<{ text?: string; error?: string }>;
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
