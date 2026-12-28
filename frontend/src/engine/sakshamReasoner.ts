import type { EconomicMemoryEntry, SakshamIntent, SakshamResponse } from '../types';
import { WorkingCapitalEngine, type ProductAnalysis } from './economicEngine.ts';
import { formatRupees } from '../utils/format.ts';

const money = (amount: number) => formatRupees(amount, { decimals: !Number.isInteger(amount) });

function words(text: string) {
  return ' ' + text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim() + ' ';
}

export class LocalReasoner {
  static answer(intent: SakshamIntent, analyses: ProductAnalysis[], memory: EconomicMemoryEntry[], salesToday?: number): SakshamResponse {
    const base = { intent, computedOffline: true, evidence: [] };
    const scan = { actionRoute: '/scan', actionLabel: 'Add supplier invoice' };
    const sell = { actionRoute: '/sell', actionLabel: 'Record sale' };
    const changes = { actionRoute: '/memory', actionLabel: 'See economic memory' };
    const missingSales = { ...base, ...sell, headline: 'Waiting for sales',
      explanation: 'Record a sale with the product name and quantity to measure daily demand.' };
    const missingStock = { ...base, ...scan, headline: 'Stock is unknown',
      explanation: 'Add a supplier invoice with the same product name and unit you use in sales.' };

    if (intent.kind === 'unknown') return {
      ...base, headline: 'Try asking about your shop',
      explanation: 'Ask “What should I buy?”, “Which product sells fastest?” or “What changed?”',
    };
    if (intent.kind === 'revenue_today') return {
      ...base, headline: salesToday === undefined ? 'Today’s sales' : `${money(salesToday)} in sales today`,
      explanation: 'Sales include paid and outstanding bills. Check the ledger for each payment.',
      actionRoute: '/ledger', actionLabel: 'Open ledger',
    };

    const query = words(intent.rawText);
    const named = analyses.filter(a => query.includes(words(a.product.name)))
      .sort((a, b) => b.product.name.length - a.product.name.length)[0];
    const target = named ?? analyses.find(a => a.product.id === intent.productId);
    const explicitName = query.match(/why is (?:my )?(.+?) (?:stock|inventory) (?:so )?low /)?.[1]
      ?? query.match(/when (?:does|will) (.+?) run out /)?.[1]
      ?? query.match(/how much (.+?) stock (?:is )?left /)?.[1];
    if (!target && (intent.productId || (explicitName && !['the', 'our', 'all'].includes(explicitName)))) {
      return { ...base, ...scan, headline: 'Product not tracked',
        explanation: 'Use the product name on a saved invoice or sale.' };
    }
    const products = target ? [target] : analyses;
    const tracked = products.filter(a => a.stockKnown);
    const ranked = tracked.filter(a => a.demand.avgDailyDemand > 0)
      .sort((a, b) => a.stockout.daysUntilStockout - b.stockout.daysUntilStockout);
    const first = ranked[0];

    switch (intent.kind) {
      case 'what_changed': {
        const events = target ? memory.filter(e => e.productId === target.product.id) : memory;
        return {
          ...base, ...changes, headline: events.length ? events[0].headline : 'No changes to compare yet',
          explanation: events.length ? 'These changes come from your ledger and supplier invoices.'
            : 'Keep recording purchases and sales to compare prices, demand and margins.',
          evidence: events.slice(0, 4).map(e => ({ label: e.headline, value: `${e.beforeValue} → ${e.afterValue}` })),
        };
      }
      case 'fastest_selling': {
        const top = [...products].sort((a, b) => b.demand.avgDailyDemand - a.demand.avgDailyDemand)[0];
        if (!top?.demand.avgDailyDemand) return missingSales;
        const { demand } = top;
        return {
          ...base, headline: `${top.product.name} sells ${demand.avgDailyDemand} ${demand.unit}/day`,
          explanation: `Average daily quantity over ${demand.period} recorded day${demand.period === 1 ? '' : 's'}, including days with no sales.`,
          evidence: [{ label: 'Quantity sold', value: `${demand.totalSold} ${demand.unit}` }],
          ...(!top.stockKnown ? scan : changes),
        };
      }
      case 'which_supplier_raised_price': {
        const increases = tracked.filter(a => a.margin.previousPurchasePrice !== null &&
          a.margin.currentPurchasePrice > a.margin.previousPurchasePrice);
        if (!increases.length) return { ...base, ...scan, headline: 'No supplier increase recorded',
          explanation: 'Compare invoices from the same supplier for the same product and unit.' };
        return {
          ...base, ...changes, headline: `${increases[0].product.supplierName} raised the price of ${increases[0].product.name}`,
          explanation: 'Compared with the preceding price from the same supplier.',
          evidence: increases.map(({ product, margin }) => ({
            label: `${product.supplierName} · ${product.name}`,
            value: `₹${margin.previousPurchasePrice} → ₹${margin.currentPurchasePrice}/${product.unit}`,
          })),
        };
      }
      case 'why_margin_fell': {
        const priced = tracked.filter(a => a.product.sellingPrice > 0);
        const top = priced.sort((a, b) => (a.margin.marginChange ?? 0) - (b.margin.marginChange ?? 0))[0];
        if (!top) return tracked.length ? missingSales : missingStock;
        const { product, margin } = top;
        return {
          ...base, ...changes,
          headline: `${product.name} gross margin is ${margin.currentMarginPercent}%`,
          explanation: margin.previousMarginPercent === null ? 'Add a second invoice with a different price to measure its impact.'
            : `At the current selling price, margin ${(margin.marginChange ?? 0) < 0 ? 'fell' : 'rose'} from ${margin.previousMarginPercent}% as ${product.supplierName} changed the cost from ₹${margin.previousPurchasePrice} to ₹${margin.currentPurchasePrice}.`,
          evidence: [{ label: 'Selling price', value: money(product.sellingPrice) },
            { label: 'Purchase price', value: money(product.purchasePriceNew) }],
        };
      }
      default: {
        if (!tracked.length) return missingStock;
        const untracked = products.filter(a => !a.stockKnown && a.demand.totalSold > 0);
        if ((!first || first.recommendation.priority === 'routine') && untracked.length && !target) {
          return { ...missingStock, headline: 'Some stock levels are unknown',
            evidence: untracked.map(({ product, demand }) => ({ label: product.name, value: `${demand.totalSold} sold` })) };
        }
        if (!first) return {
          ...missingSales, headline: 'Waiting for matching sales',
          explanation: `Record a sale of ${tracked[0].product.name} to estimate how long your stock will last.`,
          evidence: tracked.slice(0, 4).map(({ product }) => ({ label: product.name, value: `${product.currentStock} ${product.unit}` })),
        };
        const { product, demand, stockout, recommendation: rec } = first;
        const evidence = [
          { label: 'Estimated stock', value: `${stockout.currentStock} ${product.unit}` },
          { label: 'Average sold', value: `${demand.avgDailyDemand} ${product.unit}/day` },
          { label: 'Sales history', value: `${demand.period} day${demand.period === 1 ? '' : 's'}` },
        ];
        if (intent.kind === 'stockout_risk' || intent.kind === 'why_low_stock') {
          return { ...base, evidence, headline: `${product.name} · ${stockout.stockoutTimeEstimate}`,
            explanation: `Estimated stock covers ${stockout.daysUntilStockout.toFixed(1)} days at current demand. The buffer is ${product.safetyStockDays} days.`,
            actionRoute: `/why/${product.id}`, actionLabel: 'See evidence' };
        }
        if (rec.priority === 'routine') return {
          ...base, ...changes, evidence, headline: 'No urgent reorder for tracked stock',
          explanation: `${ranked.length} ${ranked.length === 1 ? 'product has' : 'products have'} both sales and stock records. ${product.name} has about ${stockout.daysUntilStockout.toFixed(1)} days left.`,
        };
        if (intent.kind === 'working_capital_needed') {
          const capital = WorkingCapitalEngine.estimate(ranked.map(a => a.recommendation));
          return {
            ...base, ...changes, headline: `${money(capital.totalRequired)} for restocking`,
            explanation: 'Estimated from urgent and upcoming orders at the latest invoice prices.',
            evidence: capital.breakdownByProduct.map(p => ({
              label: `${p.productName} · ${p.quantity} ${p.unit}`, value: money(p.totalCost),
            })),
          };
        }
        return {
          ...base, recommendation: rec, evidence,
          headline: `Buy ${rec.recommendedQuantity} ${rec.unit} of ${rec.productName}`,
          explanation: `Estimated cost is ${money(rec.estimatedCost)} at ${rec.supplierName}. This adds about ${rec.daysOfStockProvided} days of stock.${demand.dataConfidence === 'low' ? ' Limited sales history. Check the quantity before buying.' : ''}`,
          actionRoute: `/recommendation/${product.id}`, actionLabel: 'Review purchase options',
        };
      }
    }
  }
}
