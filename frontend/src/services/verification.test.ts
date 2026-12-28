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
  assert.deepEqual(readClaim('Rs. 2500 at 18:42 on 28-12-2026 UTR 123456784821', now), claim);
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
