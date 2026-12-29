import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
});
after(async () => {
  await browser?.close();
});
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const fill = (p, name, value) => p.getByLabel(name, { exact: true }).fill(value);
const link = (p, name) => p.getByRole('link', { name, exact: true }).click();
async function enter(t) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    reducedMotion: 'reduce',
  });
  const p = await context.newPage();
  t.after(() => context.close());
  p.setDefaultTimeout(4500);
  await p.goto(process.env.VIGIL_URL || 'http://127.0.0.1:5417/');
  await link(p, 'Sell');
  await button(p, 'Enter manually').click();
  await fill(p, 'Item 1', 'Tea');
  await fill(p, 'Price each (₹)', '2.01');
  return p;
}
test('half paise rounds up on each line, from entry to persisted bill', async (t) => {
  const p = await enter(t);
  await fill(p, 'Quantity', '0.5');
  assert.equal(await button(p, /Review bill/).innerText(), 'Review bill · ₹1.01');
  await button(p, /Review bill/).click();
  await button(p, 'Confirm sale · ₹1.01').click();
  await button(p, 'Check payment').click();
  assert.match(await p.locator('select option:checked').innerText(), /₹1.01/);
});
test('credit requires an identifiable customer and recovers after editing', async (t) => {
  const p = await enter(t);
  await button(p, /Review bill/).click();
  await button(p, /Udhaar/).click();
  assert.ok(await button(p, /Confirm sale/).isDisabled(), 'anonymous credit must be blocked');
  await button(p, 'Edit').click();
  await fill(p, 'Customer', 'Shalini');
  await button(p, /Review bill/).click();
  await button(p, /Confirm sale/).click();
  await button(p, 'Check payment').click();
  assert.match(await p.locator('select option:checked').innerText(), /Shalini/);
});
test('manual confirmation never silently truncates a pasted reference', async (t) => {
  const p = await enter(t);
  await button(p, /Review bill/).click();
  await button(p, /Confirm sale/).click();
  await button(p, 'Check payment').click();
  await button(p, 'I checked my bank app').click();
  for (const value of ['1234567890123', '12X3456789012', '000000000000']) {
    await fill(p, '12-digit reference from your bank', value);
    assert.ok(await button(p, /Confirm manually/).isDisabled(), value);
  }
  await fill(p, '12-digit reference from your bank', '1234 5678 9012');
  await button(p, /Confirm manually/).click();
  await p.getByText('Manual confirmation', { exact: true }).waitFor();
});
test('unfinished sale survives navigation and restart, saving once retires its draft', async (t) => {
  const p = await enter(t);
  await fill(p, 'Customer', 'Asha');
  await button(p, 'Add item').click();
  await fill(p, 'Item 2', 'Milk');
  await link(p, 'Home');
  await link(p, 'Sell');
  await button(p, 'Resume bill').click();
  assert.equal(await p.getByLabel('Item 2', { exact: true }).inputValue(), 'Milk');
  await p.getByLabel('Price each (₹)').last().fill('12');
  await button(p, /Review bill/).click();
  await button(p, /Cash/).click();
  await p.reload();
  await button(p, 'Resume bill').click();
  await button(p, /Review bill/).click();
  assert.equal(await button(p, /Cash/).getAttribute('aria-pressed'), 'true');
  await button(p, 'Confirm sale · ₹14.01').click();
  await p.getByText('Sale recorded').waitFor();
  await p.reload();
  await button(p, 'Enter manually').waitFor();
  assert.equal(await button(p, 'Resume bill').count(), 0);
  await link(p, 'Home');
  await p.getByText('Asha', { exact: true }).waitFor();
});

test('two open copies of a draft can record only one sale', async (t) => {
  const a = await enter(t);
  await fill(a, 'Customer', 'Rani');
  await button(a, /Review bill/).click();
  const b = await a.context().newPage();
  b.setDefaultTimeout(4500);
  await b.goto(a.url());
  await button(b, 'Resume bill').click();
  await button(b, /Review bill/).click();
  await Promise.all([a, b].map((p) => button(p, /Confirm sale/).click()));
  await a
    .getByText(/Sale recorded|already saved/)
    .first()
    .waitFor();
  await b
    .getByText(/Sale recorded|already saved/)
    .first()
    .waitFor();
  await a.reload();
  await link(a, 'Home');
  await a.getByText('Rani', { exact: true }).first().waitFor();
  assert.equal(await a.getByText('Rani', { exact: true }).count(), 1);
});
test('discard removes incomplete items and never adds them to the ledger', async (t) => {
  const p = await enter(t);
  await p.reload();
  await button(p, 'Discard draft').click();
  await p.reload();
  await button(p, 'Enter manually').waitFor();
  assert.equal(await button(p, 'Resume bill').count(), 0);
  await link(p, 'Home');
  await p.getByText('No bills yet').waitFor();
});

test('Udhaar cash repayment needs confirmation and survives reopening with a cash receipt', async (t) => {
  const p = await enter(t);
  await fill(p, 'Customer', 'Kiran');
  await button(p, /Review bill/).click();
  await button(p, /Udhaar/).click();
  await button(p, /Confirm sale/).click();
  await button(p, 'Check payment').click();
  await button(p, 'Record cash repayment').click();
  await button(p, 'Keep pending').click();
  assert.match(await p.locator('select option:checked').innerText(), /Kiran/);
  await button(p, 'Record cash repayment').click();
  await button(p, 'Confirm cash · ₹2.01').click();
  await p.getByText('Cash repayment recorded', { exact: true }).waitFor();
  await p.reload();
  await button(p, 'History').click();
  await p.getByText('Cash repayment', { exact: true }).click();
  await p.getByText('Udhaar paid in cash', { exact: true }).waitFor();
});

test('before paying, stop a fake refund, check a caller and compare an invoice without touching the ledger', async (t) => {
  const p = await browser.newPage({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  t.after(() => p.close());
  p.setDefaultTimeout(3500);
  await p.goto(process.env.VIGIL_URL || 'http://127.0.0.1:5417/');
  await link(p, 'Check before paying');
  await button(p, 'Refund request').click();
  await p.getByRole('heading', { name: 'Stop. Do not pay.' }).waitFor();
  await p.getByText(/send money out instead/).waitFor();
  await button(p, 'Clear check').click();
  await p.getByLabel('Someone is guiding me on a call').check();
  await p.getByLabel('I am being rushed or threatened').check();
  await p.getByText(/Hang up/).waitFor();
  await button(p, 'Clear check').click();
  await fill(p, 'Payment request or message', 'upi://pay?pa=other%40bank&am=50');
  await p.getByRole('heading', { name: 'Pause and verify' }).waitFor();
  await p.getByText('Compare with your invoice').click();
  await fill(p, 'Expected UPI ID', 'shop@bank');
  await p.getByText(/UPI ID differs/).waitFor();
  await p.reload();
  assert.equal(await p.getByLabel('Payment request or message').inputValue(), '');
  await link(p, 'Home');
  await p.getByText('No bills yet').waitFor();
});

test('read a UPI payment QR locally without navigation or authorisation', async (t) => {
  const { default: QR } = await import('qrcode');
  const p = await browser.newPage({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  t.after(() => p.close());
  p.setDefaultTimeout(5000);
  await p.goto(process.env.VIGIL_URL || 'http://127.0.0.1:5417/');
  await link(p, 'Check before paying');
  const uri = 'upi://pay?pa=testshop%40bank&am=2500&tn=refund';
  const buffer = await QR.toBuffer(uri, { width: 540 });
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'payment.png', mimeType: 'image/png', buffer });
  await p.getByRole('heading', { name: 'Stop. Do not pay.' }).waitFor();
  await p.getByText('₹2,500 · testshop@bank').waitFor();
  assert.equal(new URL(p.url()).pathname, '/protect');
  assert.equal(await p.locator('a[href^="upi:"]').count(), 0);
});

test('caller checks keep their position and the warning remains reachable while scrolling', async (t) => {
  const p = await browser.newPage({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  t.after(() => p.close());
  p.setDefaultTimeout(5000);
  await p.goto(process.env.VIGIL_URL || 'http://127.0.0.1:5417/');
  await link(p, 'Check before paying');
  const caller = p.getByLabel('Someone is guiding me on a call');
  await caller.waitFor();
  await p.evaluate(() => document.fonts.ready);
  const top = (await caller.boundingBox()).y;
  await caller.check();
  const second = p.getByLabel('I am being rushed or threatened');
  assert.ok(Math.abs((await caller.boundingBox()).y - top) < 2);
  await second.check();
  assert.ok(Math.abs((await caller.boundingBox()).y - top) < 2);
  const why = p.getByText(/Hang up/);
  assert.ok((await why.boundingBox()).y >= 60);
  await p.locator('main').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  const compact = button(p, /Stop.*View reasons/);
  await compact.click();
  await compact.waitFor({ state: 'hidden' });
  assert.ok((await why.boundingBox()).y >= 60 && (await why.boundingBox()).y < 600);
  assert.equal(await caller.isChecked(), true);
  await button(p, 'Clear check').click();
  assert.equal(await caller.isChecked(), false);
  assert.equal(await second.isChecked(), false);
});

test('payment directions stay distinct at narrow phone widths and larger text', async (t) => {
  const p = await browser.newPage({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' });
  t.after(() => p.close());
  p.setDefaultTimeout(5000);
  await p.goto(process.env.VIGIL_URL || 'http://127.0.0.1:5417/');
  await p.addStyleTag({ content: 'html {font-size:125%}' });
  const fits = async () => {
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
  };
  await p.getByText('No bills yet').waitFor();
  await fits();
  await link(p, 'Verify money received');
  await p.getByRole('heading', { name: 'Verify incoming payment' }).waitFor();
  await fits();
  await link(p, 'Asked to pay? Check the request');
  await button(p, 'Refund request').click();
  await p.getByRole('heading', { name: 'Stop. Do not pay.' }).waitFor();
  await fits();
  await button(p, 'Clear check').click();
  await fits();
});

test('empty ledger has no outstanding bar and payment actions and verdicts remain legible', async (t) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  t.after(() => p.close());
  p.setDefaultTimeout(5000);
  await p.goto(process.env.VIGIL_URL || 'http://127.0.0.1:5417/');
  const contrast = async (text, surface = text) => {
    const [fg, bg] = await Promise.all([
      text.evaluate((el) => getComputedStyle(el).color),
      surface.evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    const luma = (rgb) => {
      const [r, g, b] = rgb
        .match(/[\d.]+/g)
        .map((n) => Number(n) / 255)
        .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const a = luma(fg),
      b = luma(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert.ok(ratio >= 4.5, fg + ' on ' + bg + ' has contrast ' + ratio);
    return ratio.toFixed(2);
  };
  const start = await contrast(p.getByText('Start check'));
  const sale = await contrast(button(p, 'New sale'));
  await link(p, 'Ledger');
  const bar = p.getByRole('img', { name: /0% collected/ });
  await bar.waitFor();
  assert.deepEqual(
    await bar.locator('div').evaluateAll((els) => els.map((el) => el.clientWidth)),
    [0, 0],
  );
  await link(p, 'Home');
  await link(p, 'Check before paying');
  for (const name of ['Refund request', 'Bank caller', 'Read screenshot or QR']) {
    const box = await button(p, name).boundingBox();
    assert.ok(box.width >= 48 && box.height >= 48, name);
  }
  await button(p, 'Refund request').click();
  const report = p.getByRole('status');
  await report.getByText('Money at risk').waitFor();
  const stop = await contrast(report.getByRole('heading'), report);
  await button(p, 'Clear check').click();
  await p.getByLabel('Someone is guiding me on a call').check();
  const review = await contrast(report.getByRole('heading'), report);
  t.diagnostic(JSON.stringify({ start, sale, stop, review }));
});
