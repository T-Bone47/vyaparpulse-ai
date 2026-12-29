import { ClientExtractor } from './clientExtractor.ts';
import { productKey, unitKey } from './liveEconomics.ts';
import { mapVoiceToCanonical, type VoiceTransaction } from '../services/canonicalTransaction.ts';
import { billTotal, validBill } from '../utils/money.ts';
import type { LineItem } from '../types';

type VoiceBill =
  | { ok: true; items: LineItem[]; customer: string; units: string[] }
  | { ok: false; reason: string; cancelled?: boolean };

export function parseVoiceBill(
  text: string,
  stock: { name: string; unit: string }[],
  remote?: VoiceTransaction,
): VoiceBill {
  const retry = {
    ok: false as const,
    reason: 'Say the quantity, item and price for each line, or enter the bill manually.',
  };
  if (!text.trim() || text.length > 512) return retry;
  let first = ClientExtractor.extract(text);
  if (remote && !first.ok && !first.cancel) {
    // Vosk can return "four" for "for" and "two" for "to". Only accept a
    // repair if the independent item, quantity and amount checks below agree.
    const repaired = text
      .toLowerCase()
      .replace(
        /\bfour (?=(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|eleven\b|twelve\b|\w+teen\b|\w+ty\b))/g,
        'for ',
      )
      .replace(/^(.+ \w+) two ([a-z]+) (for|at) /, '$1 to $2 $3 ');
    first = ClientExtractor.extract(repaired);
  }
  if (first.cancel) return { ok: false, cancelled: true, reason: 'Sale cancelled.' };
  // "one hundred and twenty" is one number, even inside a multi-item sale.
  const parts = first.ok ? [text] : text.split(/(?<!\b(?:hundred|thousand|lakh))\s+and\s+|[,;]\s+/i);
  const customers = new Set<string>();
  const items: LineItem[] = [];
  const units: string[] = [];
  for (const part of parts) {
    const local = parts.length === 1 ? first : ClientExtractor.extract(part);
    const server = parts.length === 1 ? remote : undefined;
    const tx = local.transaction;
    if (!tx?.item?.trim() || tx.item === 'Unspecified item' || !tx.quantity) return retry;
    const line = mapVoiceToCanonical(tx).items[0];
    if (!validBill([line], tx.amount) || billTotal([line]) !== tx.amount) return retry;
    if (
      server &&
      (!server.item ||
        server.quantity !== tx.quantity ||
        server.amount !== tx.amount ||
        productKey(server.item) !== productKey(tx.item) ||
        billTotal(mapVoiceToCanonical(server).items) !== server.amount)
    )
      return retry;
    const tracked = stock.find((p) => productKey(p.name) === productKey(line.name));
    const unit = unitKey(tracked?.unit ?? '');
    const spoken = unitKey(local.unit ?? local.rateUnit ?? '');
    if (
      (spoken !== 'unit' && unit !== 'unit' && spoken !== unit) ||
      (local.rateUnit && spoken !== unitKey(local.rateUnit))
    ) {
      return {
        ok: false,
        reason:
          unit === 'unit'
            ? 'Use the same unit for the quantity and price.'
            : line.name + ' is tracked in ' + unit + '. Enter the quantity and price in ' + unit + '.',
      };
    }
    if (tx.customer) customers.add(tx.customer.trim());
    items.push(line);
    units.push(unit !== 'unit' ? unit : spoken === 'unit' ? '' : spoken);
  }
  if (customers.size > 1) return { ok: false, reason: 'Use a separate bill for each customer.' };
  if (!validBill(items, billTotal(items))) return retry;
  return { ok: true, items, units, customer: [...customers][0] ?? 'Walk-in customer' };
}
