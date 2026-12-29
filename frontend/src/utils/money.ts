import { Decimal } from 'decimal.js';
import type { LineItem } from '../types';

// Apply the ledger API's decimal half-up rule to each line before adding.
// 0.5 × ₹2.01 is ₹1.005, which rounds to ₹1.01 even on a binary-float device.
const Rate = Decimal.clone({ precision: 40 });
export function linePaise(qty: number, price: number) {
  if (
    !Number.isFinite(qty) ||
    !Number.isFinite(price) ||
    qty <= 0 ||
    qty > 1e9 ||
    price <= 0 ||
    price > 1e12
  )
    return 0;
  return new Rate(qty).times(price).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export function billTotal(items: LineItem[]) {
  return items.reduce((sum, i) => sum + linePaise(i.qty, i.unitPrice), 0) / 100;
}

export function validBill(items: LineItem[], amount: number) {
  return (
    amount > 0 &&
    amount <= 1e12 &&
    items.length > 0 &&
    items.every((i) => i.name.trim() && i.name.trim().length <= 256 && linePaise(i.qty, i.unitPrice) > 0)
  );
}

export function anonymous(name: string | null) {
  return !name?.trim() || /^walk[- ]?in(?:\s+customer)?$/i.test(name.trim());
}
