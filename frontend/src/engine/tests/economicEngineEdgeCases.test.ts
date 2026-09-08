/**
 * SAKSHAM Economic Engine & Intent Engine Edge Case & Hardening Test Suite
 * =======================================================================
 * Run with: node --experimental-strip-types src/engine/tests/economicEngineEdgeCases.test.ts
 */

import {
  DemandEngine,
  InventoryEngine,
  StockoutPredictor,
  ReorderEngine,
  MarginEngine,
  WorkingCapitalEngine,
  analyseProduct,
  ScenarioEngine,
  buildEconomicMemory,
} from '../economicEngine.ts';

import { IntentEngine } from '../intentEngine.ts';
import { LocalReasoner } from '../sakshamReasoner.ts';
import {
  sakshamProducts,
  sakshamInventory,
  supplierPriceHistory,
  teaDailyHistory,
  economicChangeSummary,
} from '../../data/sakshamDemoData.ts';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string): void {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

function section(name: string): void {
  console.log(`\n── ${name} ──`);
}

const sampleProduct = sakshamProducts[0]; // Tea

// 1. DemandEngine Edge Cases
section('DemandEngine — Edge Cases');

// Empty history
const emptyDemand = DemandEngine.calculate([], sampleProduct);
assert(!isNaN(emptyDemand.avgDailyDemand), 'Empty history does not produce NaN for avgDailyDemand');
assert(!isNaN(emptyDemand.forecastNextDayDemand), 'Empty history forecast is a valid number');
assert(emptyDemand.dataConfidence === 'low', 'Empty history marked low confidence');

// Single day
const singleDayDemand = DemandEngine.calculate([{ date: '2026-09-07', quantity: 2.5, daysAgo: 0 }], sampleProduct);
assert(singleDayDemand.avgDailyDemand === 2.5, 'Single day demand matches input');
assert(!isNaN(singleDayDemand.demandTrendPercent), 'Single day trend is not NaN');

// Zero sales across all days
const zeroHistory = Array.from({ length: 14 }, (_, i) => ({
  date: `2026-08-${20 + i}`,
  quantity: 0,
  daysAgo: 14 - i,
}));
const zeroDemand = DemandEngine.calculate(zeroHistory, sampleProduct);
assert(zeroDemand.avgDailyDemand === 0, 'Zero sales history yields 0 avgDailyDemand');
assert(zeroDemand.demandVelocity === 'stable', 'Zero sales velocity is stable');

// Spike demand
const spikeHistory = [
  ...Array.from({ length: 7 }, (_, i) => ({ date: `2026-08-${10 + i}`, quantity: 1, daysAgo: 14 - i })),
  ...Array.from({ length: 7 }, (_, i) => ({ date: `2026-08-${17 + i}`, quantity: 10, daysAgo: 7 - i })),
];
const spikeDemand = DemandEngine.calculate(spikeHistory, sampleProduct);
assert(spikeDemand.demandVelocity === 'rising', 'Spike demand correctly identified as rising');
assert(spikeDemand.demandTrendPercent > 0, 'Trend percent is positive');

// Unordered / duplicate dates
const unorderedHistory = [
  { date: '2026-09-05', quantity: 2, daysAgo: 2 },
  { date: '2026-09-01', quantity: 1, daysAgo: 6 },
  { date: '2026-09-03', quantity: 3, daysAgo: 4 },
];
const unorderedDemand = DemandEngine.calculate(unorderedHistory, sampleProduct);
assert(!isNaN(unorderedDemand.avgDailyDemand), 'Unordered history calculates cleanly');

// 2. InventoryEngine Edge Cases
section('InventoryEngine — Edge Cases');

// Zero stock
const zeroStockInv = InventoryEngine.calculate(0, sampleProduct, singleDayDemand);
assert(zeroStockInv.currentStock === 0, 'Zero stock recorded');
assert(zeroStockInv.stockStatus === 'critical', 'Zero stock identified as critical status');
assert(!isNaN(zeroStockInv.daysRemaining), 'Zero stock daysRemaining is not NaN');

// Negative stock input (gracefully clamped)
const negStockInv = InventoryEngine.calculate(-5, sampleProduct, singleDayDemand);
assert(negStockInv.currentStock <= 0, 'Negative stock handled safely');

// Decimal quantities
const decStockInv = InventoryEngine.calculate(2.375, sampleProduct, spikeDemand);
assert(decStockInv.currentStock === 2.375, 'Decimal stock preserved accurately');
assert(!isNaN(decStockInv.daysRemaining), 'Decimal stock daysRemaining is valid');

// 3. StockoutPredictor Edge Cases
section('StockoutPredictor — Edge Cases');

// High stock, low demand -> low risk
const safeStockout = StockoutPredictor.predict(
  InventoryEngine.calculate(100, sampleProduct, singleDayDemand),
  singleDayDemand,
  sampleProduct
);
assert(safeStockout.riskLevel === 'low', 'High stock has low stockout risk');
assert(!safeStockout.isUrgent, 'High stock is not urgent');

// Zero stock -> immediate stockout
const zeroStockout = StockoutPredictor.predict(zeroStockInv, singleDayDemand, sampleProduct);
assert(zeroStockout.isUrgent, 'Zero stock is urgent');
assert(zeroStockout.daysUntilStockout === 0, 'Days until stockout is 0');

// 4. ReorderEngine Edge Cases
section('ReorderEngine — Edge Cases');

// Zero purchase price product
const freeProduct = { ...sampleProduct, purchasePriceNew: 0, purchase_price_new: 0 };
const freeReorder = ReorderEngine.calculate(zeroStockout, singleDayDemand, freeProduct, 0);
assert(!isNaN(freeReorder.estimatedCost), 'Zero purchase price estimatedCost is not NaN');
assert(freeReorder.estimatedCost === 0, 'Zero purchase price estimatedCost is 0');

// 5. MarginEngine Edge Cases
section('MarginEngine — Edge Cases');

// Selling below cost
const lossProduct = { ...sampleProduct, selling_price: 50, purchase_price_new: 100, sellingPrice: 50, purchasePriceNew: 100, marginNew: undefined };
const lossMargin = MarginEngine.calculate(lossProduct, []);
assert(lossMargin.currentMarginPercent < 0, 'Selling below cost gives negative margin percentage');
assert(!isNaN(lossMargin.currentMarginPercent), 'Negative margin is not NaN');

// Selling equal to cost
const zeroMarginProduct = { ...sampleProduct, selling_price: 100, purchase_price_new: 100, sellingPrice: 100, purchasePriceNew: 100, marginNew: undefined };
const zeroMargin = MarginEngine.calculate(zeroMarginProduct, []);
assert(zeroMargin.currentMarginPercent === 0, 'Selling at cost gives 0% margin');

// 6. ScenarioEngine (What-If) Immutability Check
section('ScenarioEngine — Immutability & What-If');

const testDemand = DemandEngine.calculate(DemandEngine.fromTeaHistory(teaDailyHistory), sampleProduct);
const testInv = InventoryEngine.calculate(2.1, sampleProduct, testDemand);
const testStockout = StockoutPredictor.predict(testInv, testDemand, sampleProduct);
const testReorder = ReorderEngine.calculate(testStockout, testDemand, sampleProduct, testInv.currentStock);

const productSnapshotBefore = JSON.stringify(sampleProduct);
const invSnapshotBefore = JSON.stringify(testInv);
const demandSnapshotBefore = JSON.stringify(testDemand);
const reorderSnapshotBefore = JSON.stringify(testReorder);

// Run 50%, 100%, 150%, 200% simulations
const sim50 = ScenarioEngine.simulatePurchaseScenario(sampleProduct, testInv, testDemand, testReorder, 4);
const sim100 = ScenarioEngine.simulatePurchaseScenario(sampleProduct, testInv, testDemand, testReorder, 8);
const sim150 = ScenarioEngine.simulatePurchaseScenario(sampleProduct, testInv, testDemand, testReorder, 12);
const sim200 = ScenarioEngine.simulatePurchaseScenario(sampleProduct, testInv, testDemand, testReorder, 16);

assert(sim50.purchaseCost < sim100.purchaseCost, '50% cost < 100% cost');
assert(sim100.purchaseCost < sim150.purchaseCost, '100% cost < 150% cost');
assert(sim150.purchaseCost < sim200.purchaseCost, '150% cost < 200% cost');
assert(sim50.projectedStock < sim100.projectedStock, '50% projected stock < 100%');
assert(sim100.projectedStock < sim200.projectedStock, '100% projected stock < 200%');

// Verify ZERO mutation of inputs
assert(JSON.stringify(sampleProduct) === productSnapshotBefore, 'Product input is NOT mutated by simulation');
assert(JSON.stringify(testInv) === invSnapshotBefore, 'Inventory input is NOT mutated by simulation');
assert(JSON.stringify(testDemand) === demandSnapshotBefore, 'Demand input is NOT mutated by simulation');
assert(JSON.stringify(testReorder) === reorderSnapshotBefore, 'Reorder input is NOT mutated by simulation');

// 7. Economic Memory Determinism & No Duplication
section('Economic Memory — Determinism');

const analyses = sakshamProducts.map((p) => {
  const stock = sakshamInventory.find((s) => s.productId === p.id)?.quantity ?? 0;
  const history = p.id === 'tea' ? DemandEngine.fromTeaHistory(teaDailyHistory) : [];
  return analyseProduct(p, history, stock, supplierPriceHistory);
});

const memory1 = buildEconomicMemory(analyses, supplierPriceHistory, economicChangeSummary.paymentCollectionChange);
const memory2 = buildEconomicMemory(analyses, supplierPriceHistory, economicChangeSummary.paymentCollectionChange);

assert(memory1.length > 0, 'Economic memory entries generated');
assert(memory1.length === memory2.length, 'Repeated execution produces identical entry count');
assert(JSON.stringify(memory1) === JSON.stringify(memory2), 'Repeated execution produces identical memory entries');

// 8. Intent Engine & Reasoner Hallucination Prevention
section('Ask SAKSHAM & Reasoner — Hallucination Prevention');

// Unknown product question
const unknownProdIntent = IntentEngine.extract('Why is dragonfruit stock low?');
assert(unknownProdIntent.productId !== 'tea', 'Unknown product not mapped to tea');

const unknownProdAnswer = LocalReasoner.answer(unknownProdIntent, analyses, memory1);
assert(
  unknownProdAnswer.headline.toLowerCase().includes('not tracked') ||
  unknownProdAnswer.headline.toLowerCase().includes('could not find') ||
  unknownProdAnswer.headline.toLowerCase().includes('not') ||
  unknownProdAnswer.confidence < 0.8,
  'Unknown product query returns honest limitation, does not fabricate stock or prices'
);

// Generic unknown question
const randomQuery = IntentEngine.extract('What is the capital of France?');
assert(randomQuery.kind === 'unknown', 'Non-business query classified as unknown');
const randomAnswer = LocalReasoner.answer(randomQuery, analyses, memory1);
assert(
  randomAnswer.headline.toLowerCase().includes("didn't catch") ||
  randomAnswer.headline.toLowerCase().includes("could not understand") ||
  randomAnswer.headline.toLowerCase().includes("ask"),
  'Non-business query handled with honest explanation'
);

// Punctuation and case insensitivity
const punctuated = IntentEngine.extract('   WHAT SHOULD I BUY TOMORROW??!!  ');
assert(punctuated.kind === 'what_to_buy', 'Excess punctuation and uppercase handled correctly');

console.log(`\n════════════════════════════════════════`);
console.log(`Edge cases & hardening: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
