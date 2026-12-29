// Run against a local Vite development server and a disposable local ledger.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const url = process.env.BACKEND_URL;
if (!url || new URL(url).hostname !== '127.0.0.1')
  throw Error('Specify BACKEND_URL for a local test database.');
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
try {
  const page = await browser.newPage();
  await page.goto(process.env.VIGIL_URL || 'http://127.0.0.1:5417/');
  const result = await page.evaluate(async (base) => {
    const {
      loadLedger,
      updateLedger,
      makeBill,
      syncLedger,
      applySettlement,
      BackendApiClient,
      LedgerConflict,
    } = await import('/src/services/localRepository.ts');
    const { evidenceId } = await import('/src/services/verification.ts');
    const client = new BackendApiClient(base, 'qa-' + crypto.randomUUID());
    const now = new Date().toISOString();
    const bill = (method) => ({
      ...makeBill(
        crypto.randomUUID(),
        'Test',
        [
          { name: 'Tea', qty: 2, unitPrice: 15 },
          { name: 'Coffee', qty: 1, unitPrice: 30 },
        ],
        method,
        now,
      ),
      syncedOffline: true,
    });
    const a = bill('upi'),
      b = bill('upi'),
      cash = bill('cash');
    const token = await evidenceId('612300004821');
    for (const [key, row] of [
      ['one', a],
      ['two', b],
    ]) {
      await updateLedger(key, (l) =>
        applySettlement({ ...l, bills: [row] }, row.id, token, 'alert', now),
      );
    }
    await updateLedger('two', (l) => ({ ...l, bills: [cash, ...l.bills] }));
    await syncLedger(client, 'one');
    let collision = false;
    try {
      await syncLedger(client, 'two');
    } catch (err) {
      if (!(err instanceof LedgerConflict)) throw err;
      collision = true;
    }
    await syncLedger(client, 'two');
    const snapshot = await loadLedger('two');
    const udhaar = bill('credit');
    const receipt = 'c'.repeat(64);
    await updateLedger('two', (l) =>
      applySettlement({ ...l, bills: [udhaar, ...l.bills] }, udhaar.id, receipt, 'cash', now),
    );
    await syncLedger(client, 'two');
    await syncLedger(client, 'fresh');
    const fresh = await loadLedger('fresh');
    const replay = await Promise.allSettled(
      ['alert', 'manual'].map(async (kind) =>
        updateLedger('fresh', (l) => applySettlement(l, b.id, token, kind, now)),
      ),
    );
    const token2 = await evidenceId('612300004822');
    const other = bill('upi');
    await updateLedger('fresh', (l) => ({ ...l, bills: [other, ...l.bills] }));
    const race = await Promise.allSettled(
      [b.id, other.id].map((id) =>
        updateLedger('fresh', (l) => applySettlement(l, id, token2, 'manual', now)),
      ),
    );
    return {
      collision,
      paid: snapshot.bills.filter((t) => t.status === 'paid').length,
      pending: snapshot.bills.find((t) => t.id === b.id)?.status,
      cash: fresh.bills.find((t) => t.id === cash.id)?.method,
      lines: fresh.bills.find((t) => t.id === a.id)?.items.length,
      waiting: snapshot.bills.filter((t) => t.syncedOffline).length,
      restored: fresh.used.includes(token),
      repayment: fresh.bills.find((t) => t.id === udhaar.id)?.paymentKind,
      receipt: fresh.bills.find((t) => t.id === udhaar.id)?.evidenceId,
      replay: replay.filter((r) => r.status === 'rejected').length,
      won: race.filter((r) => r.status === 'fulfilled').length,
    };
  }, url);
  assert.deepEqual(result, {
    collision: true,
    paid: 2,
    pending: 'pending',
    cash: 'cash',
    lines: 2,
    waiting: 0,
    restored: true,
    repayment: 'cash',
    receipt: 'c'.repeat(64),
    replay: 2,
    won: 1,
  });
  console.log(
    'PASS: competing offline ledgers, payment conflict recovery, cash and bill roundtrip, restored evidence, concurrent single use.',
  );
} finally {
  await browser.close();
}
