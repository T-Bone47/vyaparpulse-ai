import { linePaise } from '../utils/money.ts';
import type { SupplierInvoiceType } from '../types';
import { localDay, unitKey } from './liveEconomics.ts';

export const emptyLine = () => ({ productName: '', quantity: 0, unit: 'unit', unitPrice: 0, totalAmount: 0 });
export const roundPrice = (price: number) => Math.round(price * 100) / 100;

/** Parse printed quantity, rate and optional line total. Every field remains editable. */
export function parseInvoiceText(text = ''): SupplierInvoiceType {
  const now = new Date();
  const rows = text.split(/\r?\n/).map(row => row.trim()).filter(Boolean);
  const prefix = /^(?:from|supplier|vendor)\s*[:-]\s*/i;
  const supplier = rows.find(row => prefix.test(row))?.replace(prefix, '') ??
    rows.slice(0, 5).find(row => /wholesale|trader|supplier|distributor|store|mart/i.test(row)) ??
    rows.find(row => !/invoice|bill|date|gst|\d/i.test(row)) ?? '';
  const invoiceNumber = text.match(/\b(?:invoice|inv|bill)(?:[ \t]+(?:no\.?|number))?[ \t#:.-]+(?=[\w/-]*\d)([\w/-]+)/i)?.[1];
  const date = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/);
  const invoiceDate = date
    ? `${date[3].length === 2 ? '20' : ''}${date[3]}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}`
    : text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? localDay(now);
  const lines: SupplierInvoiceType['lines'] = [];
  for (const row of rows) {
    if (/^(?:grand|sub|total|amount|balance|round|discount|tax|[ics]?gst|date|invoice|bill|phone|mobile|address|vendor|supplier)/i.test(row)) continue;
    const cleaned = row.replace(/(\d),(?=\d)/g, '$1').replace(/(?:₹|\brs\.?|\binr|[|@=×])/gi, ' ')
      .replace(/\s+x\s+/gi, ' ').replace(/^\d+[.)]?\s+/, '').trim();
    const match = cleaned.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*(kg[s]?|g|ml|litres?|liters?|ltr|l|pkts?|packets?|packs?|pcs?|pieces?|bags?|bottles?|units?)?\s+(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?$/i);
    if (!match || !/\p{L}/u.test(match[1])) continue;
    const productName = match[1].trim();
    const quantity = Number(match[2]);
    const unit = unitKey(match[3] || 'unit');
    const unitPrice = Number(match[4]);
    const totalAmount = linePaise(quantity,unitPrice) / 100;
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) continue;
    lines.push({ productName, quantity, unit, unitPrice, totalAmount });
  }
  return {
    id: `inv-${now.getTime()}`, addedAt: now.toISOString(), invoiceDate, invoiceNumber, supplierName: supplier,
    source: text ? 'scanned' : 'manual', lines, grandTotal: roundPrice(lines.reduce((sum, line) => sum + line.totalAmount, 0)),
  };
}
