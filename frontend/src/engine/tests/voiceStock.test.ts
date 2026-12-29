import assert from 'node:assert/strict';
import test from 'node:test';
import { parseVoiceBill } from '../voiceBill.ts';
import { ClientExtractor } from '../clientExtractor.ts';
import { IntentEngine } from '../intentEngine.ts';
import { LocalReasoner } from '../sakshamReasoner.ts';
import { deriveEconomics, localDay } from '../liveEconomics.ts';
import { billTotal } from '../../utils/money.ts';
import { mapVoiceToCanonical } from '../../services/canonicalTransaction.ts';
import type { Transaction, SupplierInvoiceType } from '../../types';

const examples = [
  ['sold two kg of rice to Anita for ₹120.50', 'Rice', 2, 120.5, 'Anita'],
  ['Sold 0.5 kg of rice for 30 rupees.', 'Rice', 0.5, 30, null],
  ['sold 2 rice to Rahul for 100', 'Rice', 2, 100, 'Rahul'],
  ['two teas at fifteen rupees each', 'Tea', 2, 30, null],
  ['sold two packets of tea for twenty five rupees each', 'Tea', 2, 50, null],
  ['sold 3 green tea for 150', 'Green tea', 3, 150, null],
  ['3 tea for 100', 'Tea', 3, 100, null],
  ['Sold ten notebooks to Rahul for twelve hundred rupees', 'Notebook', 10, 1200, 'Rahul'],
  ['two samosas fifty rupees', 'Samosa', 2, 50, null],
  ['one coffee at ₹12.75 each', 'Coffee', 1, 12.75, null],
  ['sold three notebooks for one hundred and twenty rupees', 'Notebook', 3, 120, null],
  ['two cups of tea for twenty rupees', 'Tea', 2, 20, null],
] as const;
test('voice preserves amount, decimal quantities, product and customer through the ledger', () => {
  for (const [sentence, item, quantity, amount, customer] of examples) {
    const t = ClientExtractor.extract(sentence).transaction;
    assert.ok(t, sentence);
    assert.deepEqual(
      [t.item, t.quantity, t.amount, t.customer],
      [item, quantity, amount, customer],
      sentence,
    );
    assert.equal(billTotal(mapVoiceToCanonical(t).items), amount);
  }
});
test('incomplete, cancelled, negative and ambiguous sales do not become voice bills', () => {
  for (const s of [
    '2 tea each',
    '2 notebooks',
    'tea -50 rupees',
    'cancel',
    '0 rice for 100 rupees',
    'tea for 0 rupees',
    'tea for 50 or 60 rupees',
    '1 tea and 2 notebooks for 100 rupees',
    '500',
    '12.5.3 tea for 60',
    'tea for 10.508 rupees',
  ]) {
    assert.equal(ClientExtractor.extract(s).ok, false, s);
  }
});
const date = localDay();
const purchase: SupplierInvoiceType = {
  id: 'rice',
  supplierName: 'Corner mill',
  source: 'manual',
  invoiceDate: date,
  addedAt: new Date().toISOString(),
  grandTotal: 150,
  lines: [{ productName: 'Rice', quantity: 3, unit: 'kg', unitPrice: 50, totalAmount: 150 }],
};
const stock = (transactions: Transaction[]) => {
  const { sakshamAnalyses, economicMemory } = deriveEconomics(transactions, [purchase], false);
  return (query: string) =>
    LocalReasoner.answer(IntentEngine.extract(query), sakshamAnalyses, economicMemory, 120.5);
};
test('stock questions identify the named item, even before a sale, and never substitute another product', () => {
  const ask = stock([]);
  assert.match(ask('how much rice is left?').headline, /3 kg/);
  assert.match(ask('Stock of mango?').headline, /not tracked/i);
  assert.match(ask('how much basmati rice stock is left?').headline, /not tracked/i);
});
test('a voice sale reduces the same stock once, and Saksham quotes the cost of the proposed order', () => {
  const raw = ClientExtractor.extract(examples[0][0]).transaction!;
  const sale: Transaction = {
    id: 's',
    ref: 's',
    name: 'Anita',
    initials: 'A',
    customerId: 'a',
    time: '10:00',
    dayLabel: 'Today',
    method: 'upi',
    status: 'pending',
    items: mapVoiceToCanonical(raw).items,
    amount: 120.5,
    receivedAmount: 0,
    createdAt: new Date().toISOString(),
  };
  const ask = stock([sale, sale]);
  for (const q of [
    'how much rice is left?',
    'how much stock of rice do I have?',
    'chawal kitna bacha hai?',
    'kitna chawal bacha hai?',
    'how much stock is left for rice?',
  ])
    assert.match(ask(q).headline, /1 kg/, q);
  for (const q of [
    'how much stock is left for mango?',
    'when will I run out of mango?',
    'how much stock of green rice do I have?',
  ])
    assert.match(ask(q).headline, /not tracked/i, q);
  assert.match(ask('how much money did I sell today?').headline, /120.50/);
  assert.match(ask('how much will it cost to reorder?').headline, /850/);
  assert.match(ask('What should I buy?').headline, /17 kg/);
  assert.match(ask('how much money do I need to reorder?').headline, /850/);
  assert.match(ask('what are today’s sales?').headline, /120.50/);
  assert.match(ask('when will rice run out?').explanation, /0.5 days/);
});

test('a bill must have complete lines, consistent units and a single buyer', () => {
  const tracked = [{ name: 'Rice', unit: 'kg' }];
  for (const text of [
    'two rice for 100 and two tea',
    'two rice to Ravi for 100 and two tea to Anita for 40',
    'two packets of rice for 100',
    'two rice for 100 and cancel',
    'two kg rice for 50 per packet',
  ]) {
    assert.equal(parseVoiceBill(text, tracked).ok, false, text);
  }
  const result = parseVoiceBill(
    'two kilograms of rice for one hundred and twenty rupees and three teas for thirty rupees',
    tracked,
  );
  assert.ok(result.ok);
  assert.equal(result.items.length, 2);
  assert.equal(billTotal(result.items), 150);
  assert.equal(parseVoiceBill('two rice for one hundred and twenty rupees', tracked).ok, true);
});
test('remote drafts with inconsistent totals or missing products need a retry', () => {
  const draft = ClientExtractor.extract('two rice for 100').transaction!;
  for (const patch of [
    { quantity: 0 },
    { item: null },
    { amount: 10 },
    { quantity: 8, unit_price: null, amount: 100 },
  ]) {
    assert.equal(parseVoiceBill(draft.raw_text, [], { ...draft, ...patch }).ok, false);
  }
});

test('all six Saksham shortcuts use shop data and show useful empty states', () => {
  const demo = deriveEconomics([], [], true);
  for (const [q, expected, empty] of [
    ['What changed this week?', /Tea/, /No changes/],
    ['What should I buy tomorrow?', /Buy .*Tea/, /Stock is unknown/],
    ['Which product is selling fastest?', /Tea.*day/, /Waiting for sales/],
    ['What are today’s sales?', /19.50/, /₹0 /],
    ['Which supplier increased prices?', /Anna Mini Mart/, /No supplier increase/],
    ['How much money do I need for stock?', /4,896/, /Stock is unknown/],
  ] as const) {
    const intent = IntentEngine.extract(q);
    assert.match(
      LocalReasoner.answer(intent, demo.sakshamAnalyses, demo.economicMemory, 19.5).headline,
      expected,
      q,
    );
    assert.match(LocalReasoner.answer(intent, [], [], 0).headline, empty, q);
  }
});

test('service speech drafts require a quoted price, matching units and no invented account', () => {
  const tea = ClientExtractor.extract('two cups of tea for twenty rupees').transaction!;
  const phrase = 'two cups of tea four twenty rupees';
  assert.equal(parseVoiceBill(phrase, [], tea).ok, true);
  assert.equal(parseVoiceBill(phrase, [{ name: 'Tea', unit: 'kg' }], tea).ok, false);
  assert.equal(parseVoiceBill('two teas', [], tea).ok, false);
  const notebooks = ClientExtractor.extract(
    'sold ten notebooks to Rahul for twelve hundred rupees',
  ).transaction!;
  const result = parseVoiceBill('sold ten notebooks two rahul four twelve hundred rupees', [], {
    ...notebooks,
    customer: 'Rahul Sharma',
  });
  assert.ok(result.ok);
  assert.equal(result.customer, 'Rahul');
  const samosa = ClientExtractor.extract('two samosas for fifty rupees').transaction!;
  assert.ok(parseVoiceBill('two samos four fifty rupees', [], samosa).ok);
  const three = ClientExtractor.extract('three notebooks for forty rupees each').transaction!;
  assert.ok(parseVoiceBill('three notebooks four forty rupees each', [], three).ok);
});
