import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readClaim, matchingCredit, evidenceId, windowMs } from './verification.ts';

const now = new Date(2026, 11, 28, 18, 43, 10);
const time = now.getTime();
const text = 'Paid ₹2,500.00 on 28 Dec 2026 at 6:42 pm\nUPI transaction ID: 123456784821';
const claim = {
  reference: '123456784821',
  paise: 250000,
  time: new Date(2026, 11, 28, 18, 42).getTime(),
};
const credit = { ...claim, source: 'SBI', time: time - 30000 };
const bill = { method: 'upi', amount: 2500, createdAt: now.toISOString() };

test('parse amount in paise, full reference and local date', () => {
  assert.deepEqual(readClaim(text, now), claim);
  assert.deepEqual(readClaim(text.replace('123456784821', '1234 5678 4821'), now), claim);
  assert.deepEqual(readClaim('UPI paid Rs. 2500 at 18:42 on 28-12-2026 UTR 123456784821', now), claim);
  assert.equal(readClaim(text.replace('2,500.00', '2,500.09'), now)?.paise, 250009);
  assert.equal(readClaim(text.replace('2,500.00', '1,23,450.19'), now)?.paise, 12345019);
});
test('ambiguous or incomplete OCR cannot validate', () => {
  for (const input of [
    '₹2500',
    text.replace(claim.reference, '4821'),
    text + ' ₹500',
    text + ' UTR 223456784821',
    text + ' pending',
    text + ' refunded',
    text + ' 15:40',
    text.replace('6:42', '25:00'),
    text.replace('28 Dec', '31 Feb'),
    text.replace('2,500.00', '2,500.001'),
  ])
    assert.equal(readClaim(input, now), null, input);
});
test('same amount, different reference or expired evidence stays pending', () => {
  assert.equal(matchingCredit(claim, [credit], bill, time), credit);
  for (const wrong of [
    { ...credit, reference: '999999994821' },
    { ...credit, paise: 249999 },
    { ...credit, time: time - windowMs - 1 },
    { ...credit, time: time + 90000 },
  ])
    assert.equal(matchingCredit(claim, [wrong], bill, time), undefined);
  assert.equal(matchingCredit(claim, [credit], { ...bill, amount: 2499 }, time), undefined);
  assert.equal(matchingCredit(claim, [credit], { ...bill, method: 'credit' }, time), undefined);
  assert.equal(matchingCredit(claim, [], bill, time), undefined);
  assert.equal(
    matchingCredit(readClaim(text.replace('28 Dec', '27 Dec'), now)!, [credit], bill, time),
    undefined,
  );
});
test('manual and automatic checks use one opaque evidence ID', async () => {
  const id = await evidenceId(claim.reference);
  assert.match(id, /^[a-f0-9]{64}$/);
  assert.equal(id, await evidenceId(credit.reference));
  await assert.rejects(evidenceId('4821'));
  await assert.rejects(evidenceId('000000000000'));
});

test('reject negative payment states, truncated identifiers and split amounts', () => {
  for (const bad of [
    'Unsuccessful',
    'Not paid',
    'Payment request',
    'Awaiting approval',
    'Refund initiated',
    'Payment expired',
    'Cancelled',
    'Canceled',
    'Reversal',
  ]) {
    assert.equal(readClaim(text.replace('Paid', bad), now), null, bad);
  }
  for (const bad of [
    text.replace('2,500.00', '2 500.00'),
    text.replace('transaction ID', 'ID'),
    text.replace('4821', '4821-9'),
  ]) {
    assert.equal(readClaim(bad, now), null, bad);
  }
});
test('seconds and midnight are preserved when computing the credit window', () => {
  assert.equal(readClaim(text.replace('6:42 pm', '6:42:59 pm'), now)?.time, claim.time + 59000);
  assert.equal(
    readClaim('UPI paid ₹25 at 23:59 UTR 123456789012', new Date(2026, 0, 1, 0, 1))?.time,
    new Date(2025, 11, 31, 23, 59).getTime(),
  );
  assert.equal(readClaim(text.replace('6:42 pm', '6:42:99 pm'), now), null);
});

test('only a positive UPI receipt can enter the automatic check', () => {
  for (const state of [
    'has not been credited',
    'not yet been received',
    'Not successfully completed',
    'is yet to be credited',
    'was never credited',
    'hasn’t been paid',
    'may be credited',
    'payment is on hold',
    'Not\n credited',
    'verification pending',
    'status unknown',
    'no credit received',
    'will be credited',
    'not credited yet',
    'could be successful',
    'credited back',
    'unpaid',
    'reversed',
    'to be paid',
    'payment incomplete',
    'credit delayed',
    'in progress',
    'not successful',
    'OTP received',
  ]) {
    assert.equal(readClaim(text.replace('Paid', state), now), null, state);
  }
  for (const rail of [
    'NEFT',
    'RTGS',
    'IMPS',
    'N.E.F.T.',
    'card payment',
    'bank transfer via NEFT',
    'NACH',
  ]) {
    assert.equal(readClaim(text + ' ' + rail, now), null, rail);
  }
  for (const part of ['UTR', 'RRN', 'Reference No'])
    assert.equal(readClaim(text.replace('UPI transaction ID', part), now), null, part);
  assert.equal(readClaim(text.replace('Paid', ''), now), null);
  assert.equal(readClaim(text.replace('Paid', 'UPI Payment successful'), now)?.paise, 250000);
});
test('conflicts, zero identifiers, stale and future credits never match', () => {
  const conflict = { ...credit, paise: 249999 };
  for (const alerts of [
    [conflict, credit],
    [credit, conflict],
    [{ ...credit, time: time + 1 }],
    [{ ...credit, time: time - windowMs }],
  ])
    assert.equal(matchingCredit(claim, alerts, bill, time), undefined);
  assert.equal(
    matchingCredit(
      { ...claim, reference: '000000000000' },
      [{ ...credit, reference: '000000000000' }],
      bill,
      time,
    ),
    undefined,
  );
  assert.equal(
    matchingCredit({ ...claim, paise: 0 }, [{ ...credit, paise: 0 }], { ...bill, amount: 0 }, time),
    undefined,
  );
});

test('May dates and Ref No labels remain usable without weakening uncertainty checks', () => {
  const receipt = 'Paid ₹500 on 29 May 2026 at 6:42 pm UPI Ref No. 123456784821';
  assert.equal(readClaim(receipt, now)?.paise, 50000);
  assert.equal(readClaim(receipt + ' may have failed', now), null);
});

test('partner billing can only propose a valid, unpaid bill with an idempotent ID', async () => {
  const { readPartnerBill } = await import('./partnerBill.ts');
  const input = {
    version: 1,
    billId: '24be1225-c0de-4bd9-b88a-2f966328cee8',
    totalPaise: 50025,
    items: [{ name: 'Rice', qty: 3, pricePaise: 16675 }],
  };
  const parse = (patch: object) =>
    readPartnerBill('VIGIL_BILL ' + JSON.stringify({ ...input, ...patch }));
  assert.equal(parse({})?.items[0].unitPrice, 166.75);
  assert.equal(parse({})?.id, parse({})?.id);
  for (const patch of [
    { paid: true },
    { totalPaise: 50100 },
    { status: 'paid' },
    { billId: '123' },
    { items: [] },
    { items: [{ ...input.items[0], qty: 0 }] },
    { reference: '123456789012' },
    { version: 2 },
  ]) {
    assert.equal(parse(patch), null);
  }
  assert.equal(readPartnerBill('VIGIL_BILL {broken'), null);
});

test('pilot statistics contain counts only, grouped by supported source', async () => {
  const { countPilot } = await import('./pilot.ts');
  const first = countPilot({}, 'HDFC SMS', 'falseMatch', 4200);
  assert.equal(first.HDFC.falseMatch, 1);
  assert.equal(first.HDFC.under10s, 1);
  const next = countPilot(first, 'private 123456789012', 'missed', null);
  assert.equal(next.Other.missed, 1);
  assert.ok(!JSON.stringify(next).includes('123456'));
  assert.equal(first.Other, undefined);
});

test('a UPI handle alone does not identify the transfer network', () => {
  assert.equal(readClaim(text.replace('UPI transaction ID', 'to store@upi UTR'), now), null);
});
