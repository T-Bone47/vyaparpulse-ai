import { build } from 'vite';
import { cp, copyFile, rename, stat, readdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';

const out = 'showcase/dist';
const film = process.env.VIGIL_VIDEO;
if (!film || !(await stat(film)).isFile()) throw Error('Set VIGIL_VIDEO to the final MP4 file.');
const apk = '../app-debug.apk';
async function check(file, digest) {
  const h = createHash('sha256');
  for await (const bytes of createReadStream(file)) h.update(bytes);
  if (h.digest('hex') !== digest) throw Error('Review the asset version before publishing ' + file);
}
await check(apk, '6065e478ea3b562cbea61581be1dc5f49bd6ce4ac8e90acd10b2d59e850b2083');
await check(film, 'dfe3acdf2421456ebf127406c04936a1c51b052169f7cd7c0e5b1a3177e11385');
await check('showcase/walkthrough.mp4', '7bfde06e8856b92ac940a0d599e051448386b738838c4df464cf5f41f6568b2f');
await build({
  mode: 'showcase',
  build: { outDir: out, emptyOutDir: true },
  define: {
    'import.meta.env.VITE_BACKEND_URL': '""',
    'import.meta.env.VITE_VOICE_URL': '""',
  },
});
await rename(out + '/index.html', out + '/app.html');
const shell = await readFile(out + '/app.html', 'utf8');
await writeFile(
  out + '/app.html',
  shell.replace('</head>', '<link rel="icon" href="/guard.svg"></head>'),
);
await cp('showcase/site', out, { recursive: true });
const font = (await readdir(out + '/assets')).find((n) => n.endsWith('.woff2'));
await copyFile(resolve(out, 'assets', font), out + '/geist.woff2');
await copyFile('node_modules/@fontsource-variable/geist/LICENSE', out + '/geist-license.txt');
await copyFile(apk, out + '/vigil-1.5.1.apk');
await copyFile(film, out + '/vigil-demo.mp4');
await copyFile('showcase/walkthrough.mp4', out + '/walkthrough.mp4');
await writeFile(
  out + '/vercel.json',
  JSON.stringify(
    {
      framework: null,
      installCommand: null,
      buildCommand: null,
      rewrites: [
        { source: '/demo', destination: '/app.html' },
        { source: '/demo/:path*', destination: '/app.html' },
      ],
      headers: [
        {
          source: '/(.*)',
          headers: [
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
            { key: 'Permissions-Policy', value: 'geolocation=(), camera=(), microphone=()' },
            {
              key: 'Content-Security-Policy',
              value:
                "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            },
          ],
        },
        {
          source: '/vigil-1.5.1.apk',
          headers: [
            { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
            { key: 'Content-Disposition', value: 'attachment; filename="vigil-1.5.1.apk"' },
          ],
        },
        { source: '/vigil-demo.mp4', headers: [{ key: 'Content-Type', value: 'video/mp4' }] },
      ],
    },
    null,
    2,
  ),
);
