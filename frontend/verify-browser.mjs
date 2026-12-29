// Exercise the shipped bundle on a private loopback server without a running Vite dev session.
import { preview } from 'vite';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
try {
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  for (const args of [['--test', 'counter.test.mjs'], ['shop-smoke.mjs']]) {
    const child = spawn(process.execPath, args, {
      env: { ...process.env, VIGIL_URL: origin },
      stdio: 'inherit',
    });
    const [code] = await once(child, 'exit');
    if (code !== 0) throw new Error(args.at(-1) + ' failed.');
  }
} finally {
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
