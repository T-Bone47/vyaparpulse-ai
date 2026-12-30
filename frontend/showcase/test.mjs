import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const base = process.env.VIGIL_URL;
assert(base, 'Set VIGIL_URL to the public site');
const dir = process.env.VIGIL_CAPTURES;
const log = [],
  errors = [];
const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
if (dir) mkdirSync(dir, { recursive: true });
const p = await b.newPage({
  viewport: { width: 1440, height: 900 },
  locale: 'en-IN',
  reducedMotion: 'reduce',
});
p.setDefaultTimeout(24000);
p.on('requestfailed', (r) => console.log('Request failed', r.url(), r.failure()));
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
});
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 220));
});
async function snap(name, fullPage = false) {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  const view = p.viewportSize();
  const width = await p.evaluate(() => document.documentElement.scrollWidth);
  assert(width <= view.width, name + ' overflow ' + width);
  if (dir) await p.screenshot({ path: dir + '/' + name + '.png', fullPage });
  log.push({ name, ...view });
}
const btn = (n) => p.getByRole('button', { name: n, exact: true });
const tap = (n) => btn(n).click();
const text = (s) => p.getByText(s).filter({ visible: true }).first().waitFor();
const home = async () => {
  await p.goto(base, { waitUntil: 'domcontentloaded' });
  await text('Spot scams');
};
const go = async (s) => p.getByRole('link', { name: s }).click();
try {
  await home();
  await snap('desktop', true);
  assert.equal(
    await p.locator('.git').getAttribute('href'),
    'https://github.com/T-Bone47/vyaparpulse-ai/tree/feature/vigil-prototype',
  );
  for (const [width, height] of [
    [1024, 768],
    [768, 1024],
    [320, 640],
    [390, 740],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await snap('mobile-' + width + '-' + height, true);
  }
  console.log('Mobile and desktop layouts captured');
  await p.locator('.watch').click();
  await p.waitForFunction(() => document.querySelector('video').currentTime > 0.15, null, {
    timeout: 45000,
  });
  const film = await p.locator('video').evaluate((v) => {
    v.pause();
    v.currentTime = 52;
    return [v.duration, v.videoWidth, v.videoHeight];
  });
  assert.deepEqual(film, [90, 1280, 720]);
  await p.waitForFunction(
    () => document.querySelector('video').readyState >= 2 && !document.querySelector('video').seeking,
  );
  await snap('video');
  console.log('Video plays and seeks', film);
  await go(/Try live demo/);
  await btn('Sample shop').waitFor();
  await text('Meera');
  await snap('shop');
  await go('Check before paying');
  await tap('Refund request');
  await text('Stop. Do not pay.');
  await text(/send money out instead/);
  await tap('Clear check');
  await tap('Bank caller');
  await text(/impersonating an official/);
  await tap('Exit demo');
  await text('Spot scams');
  await go(/Fake refund request/);
  await text('Stop. Do not pay.');
  await snap('mobile-warning');
  await tap('Exit demo');
  await go(/Bank impersonation call/);
  await text(/impersonating an official/);
  await tap('Exit demo');
  await go(/Two receipts/);
  await text(/9991/);
  await snap('receipt');
  await tap('Check credit alert');
  await text('No matching credit');
  await tap('Same ref');
  await tap('Check credit alert');
  await text('Credit alert matched');
  await snap('match');
  await tap('Check another bill');
  await tap('Same ref');
  await p.locator('select').selectOption({ index: 1 });
  await tap('Check credit alert');
  await text('Already used');
  await snap('duplicate');
  await p.reload();
  await text('Demo · Sample data');
  await tap('Reset demo');
  await text('Wrong ref');
  await snap('reset');
  await p.setViewportSize({ width: 1366, height: 860 });
  await go('Home');
  await text('Meera');
  await snap('desktop-demo');
  await go('Fake refund request');
  await text('Stop. Do not pay.');
  await go('Bank impersonation call');
  await text(/impersonating an official/);
  await go('Mismatched receipt');
  await text(/9991/);
  await snap('desktop-check');
  await tap('Exit demo');
  await text('Spot scams');
  console.log('Passed all three examples, reset, duplicate, reload, exit and desktop guide');
  const [file] = await Promise.all([
    p.waitForEvent('download', { timeout: 60000 }),
    p.locator('.download').click(),
  ]);
  assert.equal(file.suggestedFilename(), 'vigil-1.5.1.apk');
  assert.equal(await file.failure(), null);
  assert.equal(
    createHash('sha256').update(readFileSync(await file.path())).digest('hex'),
    '6065e478ea3b562cbea61581be1dc5f49bd6ce4ac8e90acd10b2d59e850b2083',
  );
  console.log('APK downloaded and verified');
  assert.deepEqual(errors, []);
  if (dir)
    writeFileSync(
      dir + '/results.json',
      JSON.stringify({ url: base, browser: b.version(), log, errors }, null, 2),
    );
  console.log('All checks passed');
} catch (e) {
  console.log('Error at', p.url(), errors);
  console.log((await p.locator('body').innerText()).slice(0, 590));
  console.error(e);
  process.exitCode = 1;
} finally {
  await b.close();
}
