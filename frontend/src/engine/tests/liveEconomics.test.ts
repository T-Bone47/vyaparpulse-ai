import assert from 'node:assert/strict';
import type { Transaction, SupplierInvoiceType } from '../../types';
import { deriveEconomics, localDay } from '../liveEconomics.ts';
import { parseInvoiceText } from '../ocrEngine.ts';
import { IntentEngine } from '../intentEngine.ts';
import { LocalReasoner } from '../sakshamReasoner.ts';
import { ScenarioEngine } from '../economicEngine.ts';
import { ClientExtractor } from '../clientExtractor.ts';

const date = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return d;
};
const sale: Transaction = {
  id: 's', ref: 's', name: 'A', customerId: 'a', initials: 'A', time: '12:00', dayLabel: 'Today',
  method: 'credit', status: 'pending', items: [{ name: ' Mango   PICKLE ', qty: 4, unitPrice: 100 }],
  amount: 400, receivedAmount: 0, createdAt: date(0).toISOString(),
};
const bill = (id: string, ago: number, price: number): SupplierInvoiceType => ({
  id, supplierName: 'Supplier', addedAt: date(ago).toISOString(), source: 'manual', invoiceDate: localDay(date(ago)),
  lines: [{ productName: 'Mango pickle', quantity: 3, unit: 'jar', unitPrice: price, totalAmount: 3 * price }],
  grandTotal: 3 * price,
});
assert.deepEqual(deriveEconomics([], [], false), { sakshamAnalyses: [], economicMemory: [] });
assert.equal(deriveEconomics([], [{ ...bill('sample', 1, 30), source: 'demo' }], false).sakshamAnalyses.length, 0);
assert.equal(deriveEconomics([sale], [], false).sakshamAnalyses[0].stockout.isUrgent, false);
const invoices = [bill('new', 0, 60), bill('old', 2, 50)];
const { sakshamAnalyses, economicMemory } = deriveEconomics([sale], invoices, false);
assert.equal(sakshamAnalyses.length, 1);
const a = sakshamAnalyses[0];
assert.equal(a.inventory.currentStock, 2);
assert.equal(a.demand.avgDailyDemand, 4);
assert.equal(a.margin.marginChange, -10);
assert.equal(a.stockout.daysUntilStockout, .5);
assert.equal(a.recommendation.recommendedQuantity, 34);
assert.equal(a.recommendation.estimatedCost, 2040);
assert.equal(ScenarioEngine.simulatePurchaseScenario(a.product, a.inventory, a.demand, a.recommendation, 6).coverageDays, 2);
assert.ok(economicMemory.some(e => e.type === 'supplier_price_change'));
assert.ok(economicMemory.some(e => e.type === 'stockout_risk'));
const paid: Transaction = { ...sale, status: 'paid', receivedAmount: 400 };
assert.equal(deriveEconomics([paid, sale], invoices, false).sakshamAnalyses[0].inventory.currentStock, 2);
const past = { ...sale, createdAt: date(2).toISOString() };
assert.equal(deriveEconomics([past], invoices, false).sakshamAnalyses[0].inventory.currentStock, 3);
assert.equal(deriveEconomics([past], invoices, false).sakshamAnalyses[0].demand.period, 3);
const ask = (query: string) => LocalReasoner.answer(IntentEngine.extract(query), sakshamAnalyses, economicMemory, 400);
assert.equal(ask('Why is mango pickle stock low?').actionRoute, '/why/mango-pickle');
assert.match(ask('What are today’s sales?').headline, /400/);
assert.match(ask('Which product is selling fastest?').headline, /Mango pickle/);
assert.match(ask('What should I buy?').headline, /34 jar/);
assert.match(ask('How much money do I need for stock?').headline, /2,040/);
assert.match(LocalReasoner.answer(IntentEngine.extract('Which product sells fastest?'), [], []).headline, /Waiting/);
const drop = deriveEconomics([], [bill('new', 0, 40), bill('old', 1, 50)], false);
assert.match(drop.economicMemory[0].headline, /fell/);
assert.equal(drop.economicMemory.length, 1);
const ocr = parseInvoiceText('Supplier: Anna Mini Mart\nInvoice No. INV-2048\nDate 01/01/2026\nTea loose 5kg @306 = 1,530\nMango pickle 3 pcs 45.50 136.50\nGrand Total 1666.50');
assert.equal(ocr.supplierName, 'Anna Mini Mart');
assert.equal(ocr.invoiceNumber, 'INV-2048');
assert.equal(ocr.invoiceDate, '2026-01-01');
assert.equal(ocr.source, 'scanned');
assert.equal(ocr.lines.length, 2);
assert.equal(ocr.lines[1].productName, 'Mango pickle');
assert.equal(ocr.grandTotal, 1666.50);
assert.equal(parseInvoiceText('unreadable').lines.length, 0);
assert.equal(ClientExtractor.extract('2 notebooks').ok, false);
assert.equal(ClientExtractor.extract('3 notebooks for 40 rupees each').transaction?.amount, 120);
assert.ok(deriveEconomics([], [], true).sakshamAnalyses.find(item => item.product.id === 'tea')?.stockout.isUrgent);
assert.equal(parseInvoiceText('Tea 0.5 kg 2.01').grandTotal,1.01,'round half paise up on purchases');
console.log('Live economics, OCR parsing and local answers passed.');
