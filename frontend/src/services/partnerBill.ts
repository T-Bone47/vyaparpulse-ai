import { billTotal, validBill } from '../utils/money.ts';
import type { LineItem } from '../types';

export const partnerPrefix = 'VIGIL_BILL ';
export type PartnerBill = { id: string; items: LineItem[]; amount: number };

// Public share intents cannot authenticate a billing app. Accept only a
// versioned proposal, never a payment status, reference, link or callback.
export function readPartnerBill(raw: string): PartnerBill | null {
  if (raw.length > 8192 || !raw.startsWith(partnerPrefix)) return null;
  try {
    const data = JSON.parse(raw.slice(partnerPrefix.length));
    if (
      Object.keys(data).sort().join(',') !== 'billId,items,totalPaise,version' ||
      data.version !== 1 ||
      typeof data.billId !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(data.billId) ||
      !Array.isArray(data.items) ||
      !data.items.length ||
      data.items.length > 40 ||
      !Number.isSafeInteger(data.totalPaise)
    )
      return null;
    const items: LineItem[] = [];
    for (const item of data.items) {
      if (
        Object.keys(item).sort().join(',') !== 'name,pricePaise,qty' ||
        typeof item.name !== 'string' ||
        !/^[\p{L}\p{N}\p{M} .()&'-]{1,80}$/u.test(item.name) ||
        !Number.isFinite(item.qty) ||
        !Number.isSafeInteger(item.pricePaise)
      )
        return null;
      items.push({ name: item.name.trim(), qty: item.qty, unitPrice: item.pricePaise / 100 });
    }
    const amount = billTotal(items);
    if (!validBill(items, amount) || Math.round(amount * 100) !== data.totalPaise) return null;
    return { id: data.billId.toLowerCase(), amount, items };
  } catch {
    return null;
  }
}
