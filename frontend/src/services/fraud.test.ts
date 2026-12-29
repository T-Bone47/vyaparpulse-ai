import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assess, looksLikeRequest } from './fraud.ts';

test('a refund pitch combined with debit authorization must stop the flow', () => {
  for (const text of [
    'Approve the collect request to receive your ₹2,500 refund',
    'Scan this QR code for cashback',
    'Paise lene ke liye UPI PIN daalo',
    'पैसे पाने के लिए क्यूआर स्कैन करें',
    'Receive payment by entering P\u200bIN',
    'upi://pay?pa=trader%40bank&am=50&tn=refund',
  ]) {
    const result = assess(text);
    assert.equal(result.level, 'stop', text);
    assert.ok(
      result.reasons.some((r) => r.code === 'receive'),
      text,
    );
  }
});
test('impersonation and pressure, including call-only cases', () => {
  for (const text of [
    'SBI support here. Your account will be blocked. Pay now',
    'KYC expired, share OTP immediately',
    'Bank officer: install AnyDesk',
    'Customer care asking me to share my screen',
    'Transfer to a safe account',
    'बैंक अधिकारी ओटीपी बताओ',
  ]) {
    assert.equal(assess(text).level, 'stop', text);
  }
  assert.equal(assess('', { caller: true, pressure: true }).level, 'stop');
  assert.equal(assess('', { caller: true }).level, 'review');
  assert.equal(assess('', { secret: true }).level, 'stop');
});
test('distinguish a request from a receipt and avoid false assurance', () => {
  for (const text of [
    'Pranav requested ₹500',
    'Collect request from Ravi',
    'UPI payment request',
    'pay ₹125 to vendor@bank',
    'upi://pay?pa=shop%40bank&am=400',
  ]) {
    assert.equal(assess(text).level, 'review', text);
    assert.equal(looksLikeRequest(text), true, text);
  }
  for (const text of [
    'Paid at 15:20 INR 2,500.00 UPI Ref 123456789012',
    'INR 300 credited to your account',
    'Thanks for your order',
    'Never share your OTP or PIN',
    '',
  ]) {
    assert.equal(assess(text).level, 'unknown', text);
    assert.equal(looksLikeRequest(text), false, text);
  }
});
test('compare amount and payee locally without trusting the display name', () => {
  const uri = 'upi://pay?pa=someone%40bank&pn=My%20Supplier&am=450.05';
  const risk = assess(uri, { payee: 'supplier@bank', amount: '450.50' });
  assert.equal(risk.level, 'stop');
  assert.deepEqual(risk.reasons.map((r) => r.code).sort(), ['amount', 'payee', 'request']);
  assert.equal(risk.amount, '450.05');
  assert.equal(risk.payee, 'someone@bank');
  assert.equal(assess(uri, { payee: 'SOMEONE@bank', amount: '450.05' }).level, 'review');
  assert.equal(assess('upi://pay?pa=x@bank&pa=y@bank&am=500').level, 'stop');
  assert.equal(assess('Payment request ₹500 or ₹900').level, 'stop');
  assert.equal(assess('Requested ₹2,500.09 from you').amount, '2500.09');
  assert.equal(assess('₹500 collect request', { receiving: true }).level, 'stop');
});

test('do not present closed requests as open or miss payment pressure in messages', () => {
  for (const text of [
    'Payment request declined',
    'Your collect request expired',
    'You requested ₹500',
    'Payment request completed',
  ])
    assert.equal(looksLikeRequest(text), false, text);
  for (const text of [
    'Click this link to receive a refund',
    'Scan QR to get money',
    'KYC ke liye OTP batao',
    'I am calling from SBI, transfer money now',
    'Pay Rs. 500 now or your account will be blocked',
  ])
    assert.equal(assess(text).level, 'stop', text);
  assert.equal(assess('Pay Rs. 500 now').amount, '500.00');
});

test('shared payment data can be rechecked without keeping raw message text', async () => {
  const { extractSignals, assessSignals } = await import('./fraud.ts');
  const signals = extractSignals('private-example-7788 approve this UPI request ₹125 to merchant@bank');
  assert.ok(!JSON.stringify(signals).includes('private-example'));
  assert.equal(assessSignals(signals, { receiving: true }).level, 'stop');
  assert.equal(assessSignals(signals, { payee: 'other@bank' }).level, 'stop');
});
