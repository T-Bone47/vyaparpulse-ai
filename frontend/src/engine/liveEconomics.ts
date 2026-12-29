import { linePaise } from '../utils/money.ts';
import { sakshamProducts, sakshamSupplierInvoices, teaDailyHistory } from '../data/sakshamDemoData.ts';
import type { SakshamProduct, SupplierPriceRecord } from '../data/sakshamDemoData';
import type { DailyDemandPoint, SupplierInvoiceType, Transaction } from '../types';
import { analyseProduct, buildEconomicMemory, grossMargin } from './economicEngine.ts';

export function localDay(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function productKey(name: string) {
  return name.normalize('NFKC').trim().toLowerCase().replace(/(\d)\s+(kg|g|ml|l)\b/g, '$1$2')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

export function unitKey(unit: string) {
  const key = unit.toLowerCase().trim();
  const aliases = new Map([
    ['kilogram', 'kg'], ['kilograms', 'kg'], ['grams','g'], ['gram','g'], ['liters','litre'],
    ['cups','cup'], ['plates','plate'], ['jars','jar'],
    ['kgs', 'kg'], ['pcs', 'piece'], ['pieces', 'piece'], ['pc', 'piece'], ['units', 'unit'],
    ['ltr', 'litre'], ['l', 'litre'], ['liter', 'litre'], ['litres', 'litre'],
    ['pkt', 'packet'], ['pkts', 'packet'], ['packets', 'packet'], ['bags', 'bag'], ['bottles', 'bottle'], ['packs', 'pack'],
  ]);
  return aliases.get(key) ?? (key || 'unit');
}

interface ProductLedger {
  product: SakshamProduct;
  days: Map<string, DailyDemandPoint>;
  movements: Map<string, number>;
  invoices: SupplierInvoiceType[];
  prices: SupplierPriceRecord[];
  seeded: boolean;
}

/** Build each result from the ledger, so settling or reloading a bill never sells it twice. */
export function deriveEconomics(transactions: Transaction[], invoices: SupplierInvoiceType[], demo: boolean) {
  const now = new Date();
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() + i - 13);
    return localDay(date);
  });
  const today = days[13];
  const catalog = new Map<string, ProductLedger>();
  const aliases = new Map<string, string>();
  function getProduct(name: string, id?: string, seed?: SakshamProduct) {
    const key = productKey(name);
    const productId = aliases.get(key) ?? (id && productKey(id) || key);
    aliases.set(key, productId);
    let ledger = catalog.get(productId);
    if (!ledger) {
      ledger = {
        product: seed ? { ...seed } : {
          id: productId, name: name.trim(), unit: 'unit', sellingPrice: 0,
          purchasePriceOld: 0, purchasePriceNew: 0, supplierName: '',
          marginOld: 0, marginNew: 0, currentStock: 0, safetyStockDays: 2, reorderUnit: 1, category: '',
        },
        days: new Map(), movements: new Map(), invoices: [], prices: [], seeded: !!seed,
      };
      catalog.set(productId, ledger);
    }
    return ledger;
  }

  const bills = invoices.filter(bill => (demo || bill.source !== 'demo') && bill.invoiceDate <= today);
  if (demo) {
    for (const product of sakshamProducts) getProduct(product.name, product.id, product);
    const tea = catalog.get('tea')!;
    for (const point of teaDailyHistory) {
      if (point.daysAgo >= days.length) continue;
      const date = days[13 - point.daysAgo];
      tea.days.set(date, { date, quantity: point.kgSold, revenue: point.teaRevenue });
    }
    // These invoices already contributed to the opening stock of the sample catalog.
    for (const bill of sakshamSupplierInvoices) {
      bills.push({ ...bill, source: 'demo', addedAt: bill.invoiceDate, grandTotal: bill.totalAmount });
    }
  }
  const seenBills = new Set<string>();
  for (const bill of bills.sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate) || a.addedAt.localeCompare(b.addedAt))) {
    if (seenBills.has(bill.id)) continue;
    seenBills.add(bill.id);
    for (const line of bill.lines) {
      if (!productKey(line.productName) || !(line.quantity > 0 && line.unitPrice > 0)) continue;
      const ledger = getProduct(line.productName, line.productId);
      const { product, prices, movements } = ledger;
      const unit = unitKey(line.unit);
      if (product.unit !== 'unit' && unit !== 'unit' && unit !== product.unit) continue;
      if (unit !== 'unit') product.unit = unit;
      if (!ledger.invoices.includes(bill)) ledger.invoices.push(bill);
      if (!(demo && sakshamSupplierInvoices.some(seed => seed.id === bill.id))) {
        movements.set(bill.invoiceDate, (movements.get(bill.invoiceDate) ?? 0) + line.quantity);
      }
      prices.push({ productId: product.id, productName: product.name, invoiceId: bill.id,
        supplierName: bill.supplierName, date: bill.invoiceDate, pricePerUnit: line.unitPrice, unit: product.unit });
    }
  }

  const weeks = [{ sales: 0, collected: 0 }, { sales: 0, collected: 0 }];
  const seenSales = new Set<string>();
  const sales = transactions.map(tx => ({
    tx, date: tx.createdAt && Number.isFinite(Date.parse(tx.createdAt))
      ? localDay(new Date(tx.createdAt)) : tx.dayLabel === 'Yesterday' ? days[12] : today,
  })).filter(sale => sale.date <= today).sort((a, b) =>
    b.date.localeCompare(a.date) || (b.tx.createdAt ?? '').localeCompare(a.tx.createdAt ?? ''));
  const priced = new Set<string>();
  for (const { tx, date } of sales) {
    if (seenSales.has(tx.id)) continue;
    seenSales.add(tx.id);
    if (date >= days[0]) {
      const week = weeks[date < days[7] ? 0 : 1];
      week.sales += tx.amount;
      week.collected += tx.receivedAmount;
    }
    for (const item of tx.items) {
      if (!productKey(item.name) || !(item.qty > 0)) continue;
      const ledger = getProduct(item.name);
      const { product, movements } = ledger;
      movements.set(date, (movements.get(date) ?? 0) - item.qty);
      const point = ledger.days.get(date) ?? { date, quantity: 0, revenue: 0 };
      point.quantity += item.qty;
      point.revenue += linePaise(item.qty, item.unitPrice) / 100;
      ledger.days.set(date, point);
      if (!priced.has(product.id) && item.unitPrice > 0) {
        product.sellingPrice = item.unitPrice;
        priced.add(product.id);
      }
    }
  }

  const sakshamAnalyses = Array.from(catalog.values(), ledger => {
    const { product, prices, movements } = ledger;
    const latest = prices[prices.length - 1];
    if (latest) {
      const previous = [...prices].reverse().find(record =>
        record.invoiceId !== latest.invoiceId && record.supplierName.toLowerCase() === latest.supplierName.toLowerCase()
        && record.pricePerUnit !== latest.pricePerUnit);
      product.purchasePriceNew = latest.pricePerUnit;
      product.purchasePriceOld = previous?.pricePerUnit ?? latest.pricePerUnit;
      product.supplierName = latest.supplierName;
    } else {
      product.purchasePriceOld = product.purchasePriceNew;
    }
    product.marginOld = grossMargin(product.sellingPrice, product.purchasePriceOld);
    product.marginNew = grossMargin(product.sellingPrice, product.purchasePriceNew);

    // Treat receipts as arriving before sales on the invoice date. Unknown opening
    // stock cannot create negative balances that consume a later replenishment.
    let stock = product.currentStock;
    for (const day of [...movements.keys()].sort()) {
      stock = Math.max(0, stock + (movements.get(day) ?? 0));
    }
    product.currentStock = Math.round(stock * 1000) / 1000;
    const firstSale = [...ledger.days.keys()].sort()[0];
    const history = days.filter(day => firstSale && day >= firstSale)
      .map(date => ledger.days.get(date) ?? { date, quantity: 0, revenue: 0 });
    return analyseProduct(product, history, product.currentStock, prices, now,
      ledger.invoices.reverse(), ledger.seeded || !!latest);
  }).sort((a, b) => a.stockout.daysUntilStockout - b.stockout.daysUntilStockout);

  const [before, after] = weeks;
  const growth = before.sales ? Math.round(100 * (after.sales / before.sales - 1)) : 0;
  const collectionChange = before.sales && after.sales
    ? Math.round(100 * (after.collected / after.sales - before.collected / before.sales)) : 0;
  const economicMemory = buildEconomicMemory(sakshamAnalyses, growth, collectionChange);
  return { sakshamAnalyses, economicMemory };
}
