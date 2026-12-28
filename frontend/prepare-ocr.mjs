import { mkdirSync, copyFileSync } from 'node:fs';
mkdirSync('public/ocr', { recursive: true });
for (const source of [
  'tesseract.js/dist/worker.min.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ...['', 'simd-', 'relaxedsimd-'].map(
    (variant) => 'tesseract.js-core/tesseract-core-' + variant + 'lstm.wasm.js',
  ),
])
  copyFileSync('node_modules/' + source, 'public/ocr/' + source.split('/').pop());
