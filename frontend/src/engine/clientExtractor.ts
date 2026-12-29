import type { VoiceTransaction } from '../services/canonicalTransaction';
import { linePaise, validBill } from '../utils/money.ts';

export interface ClientExtractionResult {
  ok: boolean;
  transaction: VoiceTransaction | null;
  reason?: string;
  cancel?: boolean;
  unit?: string;
  rateUnit?: string;
}

const aliases = new Map<string, string>();
for (const [name, ...alternates] of [
  ['Tea', 'teas', 'chai', 'chay'],
  ['Samosa', 'samosas', 'somosa', 'samos'],
  ['Notebook', 'notebooks', 'copy', 'books', 'book'],
  ['Bottled Water', 'water bottle', 'bisleri'],
  ['Biscuits', 'biscuit', 'cookies', 'parle'],
  ['Milk', 'doodh'],
  ['Chips', 'lays', 'wafer', 'wafers'],
  ['Coffee', 'kaapi', 'coffees'],
  ['Rice', 'chawal'],
  ['Sugar', 'cheeni'],
  ['Oil', 'tel'],
])
  for (const alias of [name, ...alternates]) aliases.set(alias.toLowerCase(), name);

export function canonicalProductName(name: string) {
  return aliases.get(name.toLowerCase());
}

const numbers = new Map<string, number>(
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
    .split(' ')
    .map((w, i) => [w, i]),
);
'Twenty thirty forty fifty sixty seventy eighty ninety'
  .toLowerCase()
  .split(' ')
  .forEach((w, i) => numbers.set(w, 20 + i * 10));
numbers.set('a', 1);
numbers.set('an', 1);
numbers.set('half', 0.5);

const numeric = /^(?:\d+(?:\.\d+)?|\.\d+)$/;
const numberToken = (w: string) =>
  numeric.test(w) || numbers.has(w) || ['hundred', 'thousand', 'lakh'].includes(w);

// Parse one complete number, never a prefix of a price or an arbitrary sum of digits.
function readNumber(tokens: string[]) {
  if (!tokens.length) return NaN;
  if (tokens.length === 1 && numeric.test(tokens[0])) return Number(tokens[0]);
  let total = 0,
    group = 0,
    last = 0,
    scale = Infinity;
  for (const [i, word] of tokens.entries()) {
    if (
      word === 'and' &&
      ['hundred', 'thousand', 'lakh'].includes(tokens[i - 1]) &&
      i + 1 < tokens.length
    )
      continue;
    if (word === 'hundred' && group >= 1 && group < 100 && Number.isInteger(group)) {
      group *= 100;
      last = 0;
      continue;
    }
    if (word === 'thousand' || word === 'lakh') {
      const factor = word === 'lakh' ? 100000 : 1000;
      if (!group || factor >= scale) return NaN;
      total += group * factor;
      scale = factor;
      group = last = 0;
      continue;
    }
    const n = numbers.get(word) ?? (numeric.test(word) ? Number(word) : NaN);
    if (
      !(n > 0) ||
      (last && (numeric.test(word) || numeric.test(tokens[i - 1]))) ||
      (last && !(last >= 20 && last % 10 === 0 && last < 100 && n < 10))
    )
      return NaN;
    group += n;
    last = n;
  }
  return total + group;
}

const fail = (
  reason = 'Say the item, quantity and price, or enter the bill manually.',
): ClientExtractionResult => ({ ok: false, transaction: null, reason });
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const unitPattern =
  /^(?:kg|kgs|kilograms?|grams?|g|litres?|liters?|l|ml|packets?|packs?|pieces?|cups?|bottles?|bags?|jars?|units?|plates?)$/;

export class ClientExtractor {
  static extract(rawText: string): ClientExtractionResult {
    const raw = rawText.trim();
    if (!raw || raw.length > 512) return fail();
    if (/\b(cancel|undo|delete|scratch that|galat)\b/i.test(raw))
      return { ...fail('Sale cancelled.'), cancel: true };
    let text = raw
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[.!?]+$/, '')
      .replace(/\b([a-z]+)-([a-z]+)\b/g, '$1 $2')
      .replace(/\b\d{1,3}(?:,\d{2})*,\d{3}\b/g, (m) => m.replace(/,/g, ''))
      .replace(/₹|\brs\.?(?=\s|\d)|\binr\b|\b(?:rupees?|rupaye|bucks)\b/g, ' ')
      .replace(/(\d)(kg|ml|g|l)\b/g, '$1 $2')
      .replace(/,\s+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (/[^\p{L}\p{M}\d. ]/u.test(text) || /\b(?:minus|negative|or|plus)\b/.test(text)) return fail();
    let customer: string | null = null;
    text = text
      .replace(
        /\b(?:to|customer|bhaiya) ([\p{L}\p{M}]+(?: (?!for\b|at\b|each\b|per\b|total\b|and\b)[\p{L}\p{M}]+)*)(?= (?:for|at|each|per|total)\b|$)/u,
        (_, name: string) => {
          customer = name.split(' ').map(capitalize).join(' ');
          return '';
        },
      )
      .trim();
    const rateUnit = text.match(/\bper (piece|unit|kg|packet|bottle|litre)$/)?.[1];
    const each = /\b(?:each|apiece|per(?: piece| unit| kg| packet| bottle| litre)?)$/.test(text);
    text = text
      .replace(/ (?:each|apiece|per(?: piece| unit| kg| packet| bottle| litre)?|total)$/, '')
      .replace(/^(?:please )?(?:sell|give|sold|take|took) /, '')
      .trim();
    const tokens = text.split(/\s+/);
    let start = 0;
    while (start < tokens.length && numberToken(tokens[start])) start++;
    const qty = start ? readNumber(tokens.slice(0, start)) : 1;
    let unit: string | undefined;
    if (
      start &&
      unitPattern.test(tokens[start]) &&
      tokens[start + 1] &&
      !numberToken(tokens[start + 1]) &&
      !['for', 'at'].includes(tokens[start + 1])
    ) {
      unit = tokens[start++];
      if (tokens[start] === 'of') start++;
    }
    let end = tokens.findIndex(
      (w, i) => i >= start && (numberToken(w) || ['for', 'at', 'total'].includes(w)),
    );
    if (end <= start) return fail();
    const product = tokens.slice(start, end).join(' ');
    if (
      !/^[\p{L}\p{M} ]+$/u.test(product) ||
      /\b(?:and|each|per|to|customer|for|at|total|of|pay|sale|sold)\b/.test(product)
    )
      return fail();
    const at = tokens[end] === 'at';
    if (['for', 'at', 'total'].includes(tokens[end])) end++;
    const price = readNumber(tokens.slice(end));
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isSafeInteger(Math.round(price * 100)) ||
      Math.abs(price * 100 - Math.round(price * 100)) > 1e-5
    )
      return fail();
    const item = canonicalProductName(product) ?? capitalize(product);
    const rate = each || at ? price : price / qty;
    const amount = linePaise(qty, rate) / 100;
    if (!validBill([{ name: item, qty, unitPrice: rate }], amount)) return fail();
    return {
      ok: true,
      unit,
      rateUnit,
      transaction: {
        id: 'v-' + Date.now(),
        item,
        quantity: qty,
        amount,
        unit_price: rate,
        timestamp: new Date().toISOString(),
        status: 'PENDING',
        raw_text: raw,
        confidence: null,
        customer,
      },
    };
  }
}
