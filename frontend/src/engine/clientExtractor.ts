import type { VoiceTransaction } from '../services/canonicalTransaction';

export interface ClientExtractionResult {
  ok: boolean;
  transaction: VoiceTransaction | null;
  reason?: string;
  cancel?: boolean;
}

interface KnownProduct {
  name: string;
  aliases: string[];
  defaultPrice?: number;
}

const KNOWN_PRODUCTS: KnownProduct[] = [
  { name: 'Tea (loose)', aliases: ['tea', 'chai', 'tea powder', 'loose tea'], defaultPrice: 20 },
  { name: 'Samosa', aliases: ['samosa', 'samosas', 'somosa'], defaultPrice: 15 },
  { name: 'Notebook', aliases: ['notebook', 'notebooks', 'copy', 'books', 'book'], defaultPrice: 40 },
  { name: 'Bottled Water', aliases: ['water', 'bottled water', 'water bottle', 'bisleri'], defaultPrice: 20 },
  { name: 'Biscuits', aliases: ['biscuit', 'biscuits', 'cookies', 'parle'], defaultPrice: 20 },
  { name: 'Milk', aliases: ['milk', 'doodh'], defaultPrice: 30 },
  { name: 'Chips', aliases: ['chips', 'lays', 'wafer', 'wafers'], defaultPrice: 20 },
  { name: 'Coffee', aliases: ['coffee', 'kaapi'], defaultPrice: 25 },
];

const KNOWN_CUSTOMERS: Record<string, string> = {
  jack: 'Jack',
  rahul: 'Rahul Sharma',
  anita: 'Anita Stores',
  vikram: 'Vikram Kumar',
  priya: 'Priya Traders',
  suresh: 'Suresh Kirana',
  meena: 'Meena Devi',
  ravi: 'Ravi Yadav',
  raju: 'Raju',
};

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000,
};

function parseWordNumber(phrase: string): number | null {
  const words = phrase.toLowerCase().split(/[\s-]+/);
  let total = 0;
  let current = 0;
  let found = false;

  for (const w of words) {
    if (NUMBER_WORDS[w] !== undefined) {
      found = true;
      const val = NUMBER_WORDS[w];
      if (val === 100) {
        current = (current || 1) * 100;
      } else if (val === 1000) {
        total += (current || 1) * 1000;
        current = 0;
      } else {
        current += val;
      }
    } else if (/^\d+$/.test(w)) {
      found = true;
      current += parseInt(w, 10);
    }
  }

  total += current;
  return found ? total : null;
}

export class ClientExtractor {
  static extract(rawText: string): ClientExtractionResult {
    const text = (rawText || '').trim();
    if (!text) {
      return { ok: false, transaction: null, reason: "Didn't catch the sale details." };
    }

    const lower = text.toLowerCase();

    // Cancel commands
    if (/\b(cancel|undo|delete|scratch that|galat)\b/.test(lower)) {
      return { ok: false, transaction: null, cancel: true, reason: 'Sale cancelled.' };
    }

    // Single words or incomplete speech e.g. "we", "hi", "uh"
    const words = lower.split(/\s+/).filter(Boolean);
    if (words.length <= 1 && !/^\d+$/.test(words[0])) {
      return { ok: false, transaction: null, reason: "Didn't catch the sale details." };
    }

    // 1. Detect Customer
    let detectedCustomer: string | null = null;
    for (const w of words) {
      if (KNOWN_CUSTOMERS[w]) {
        detectedCustomer = KNOWN_CUSTOMERS[w];
        break;
      }
    }
    if (!detectedCustomer) {
      const match = lower.match(/\b(?:customer|to|for|bhaiya)\s+([a-z]{3,})\b/);
      if (match && !['rupees', 'rupee', 'each', 'cash', 'upi', 'sale'].includes(match[1])) {
        detectedCustomer = match[1].charAt(0).toUpperCase() + match[1].slice(1);
      }
    }

    // 2. Detect Product
    let matchedProduct: KnownProduct | null = null;
    for (const p of KNOWN_PRODUCTS) {
      for (const alias of p.aliases) {
        const regex = new RegExp(`\\b${alias}\\b`, 'i');
        if (regex.test(lower)) {
          matchedProduct = p;
          break;
        }
      }
      if (matchedProduct) break;
    }

    // 3. Rate vs Total detection ("each", "per", "apiece")
    const isPerUnit = /\b(each|per|apiece|per piece|per unit)\b/i.test(lower);

    // 4. Extract Quantities and Amounts
    // Look for explicit pattern: "sell <qty> (kg)? <item> for <amount>"
    const sellForMatch = lower.match(/(?:sell|give|sold)?\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:kg|kgs|packets|units|pieces|bottles|cups)?\s*(?:of\s+)?([a-z\s]+?)\s+for\s+(\d+|[a-z\s]+?)(?:\s*rupees?|\s*rs)?$/i);
    if (sellForMatch) {
      const qVal = parseWordNumber(sellForMatch[1]) ?? 1;
      const amtVal = parseWordNumber(sellForMatch[3]) ?? parseFloat(sellForMatch[3]);
      if (amtVal && !isNaN(amtVal)) {
        return {
          ok: true,
          transaction: {
            id: `v-${Date.now()}`,
            item: matchedProduct ? matchedProduct.name : sellForMatch[2].trim(),
            quantity: qVal,
            amount: amtVal,
            unit_price: qVal > 0 ? amtVal / qVal : amtVal,
            timestamp: new Date().toISOString(),
            status: 'PENDING',
            raw_text: text,
            confidence: 1.0,
            customer: detectedCustomer,
          },
        };
      }
    }

    // Look for pattern with "each": "3 notebooks for 40 rupees each"
    const eachMatch = lower.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+([a-z\s]+?)\s+(?:for\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred)\s*(?:rupees?|rs)?\s*each/i);
    if (eachMatch) {
      const qVal = parseWordNumber(eachMatch[1]) ?? 1;
      const rateVal = parseWordNumber(eachMatch[3]) ?? parseFloat(eachMatch[3]);
      if (rateVal && !isNaN(rateVal)) {
        const totalAmount = qVal * rateVal;
        return {
          ok: true,
          transaction: {
            id: `v-${Date.now()}`,
            item: matchedProduct ? matchedProduct.name : eachMatch[2].trim(),
            quantity: qVal,
            amount: totalAmount,
            unit_price: rateVal,
            timestamp: new Date().toISOString(),
            status: 'PENDING',
            raw_text: text,
            confidence: 1.0,
            customer: detectedCustomer,
          },
        };
      }
    }

    // Look for generic currency pattern: "<amount> rupees" or "rs <amount>"
    const currMatch = lower.match(/(?:(?:rs\.?|inr|₹)\s*(\d+))|(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)(?:\s+(\d+|hundred|thousand))*\s*(?:rupees?|rs|rupaye|bucks))/i);
    let amount: number | null = null;
    if (currMatch) {
      amount = parseWordNumber(currMatch[0].replace(/(?:rupees?|rs|rupaye|bucks|inr|₹)/gi, '').trim());
    }

    // If still no amount, look for any standalone numbers
    if (amount === null) {
      const allNums = text.match(/\b\d+(\.\d+)?\b/g);
      if (allNums && allNums.length > 0) {
        amount = parseFloat(allNums[allNums.length - 1]);
      } else {
        // Try parsing full text for numbers
        amount = parseWordNumber(text);
      }
    }

    // Detect quantity
    let quantity: number = 1;
    const qtyMatch = lower.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:kg|kgs|packet|packets|piece|pieces|plate|unit|units|bottle|bottles|cups?)\b/i) ||
                     lower.match(/\b(?:give|sell|sold|took|take)\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
    if (qtyMatch) {
      quantity = parseWordNumber(qtyMatch[1]) ?? 1;
    }

    // Final checks
    if (!amount || isNaN(amount) || amount <= 0) {
      // If we have product with default price
      if (matchedProduct && matchedProduct.defaultPrice) {
        amount = matchedProduct.defaultPrice * quantity;
      } else {
        return { ok: false, transaction: null, reason: "Didn't catch the sale details." };
      }
    }

    if (isPerUnit && quantity > 1) {
      const unitPrice = amount;
      amount = unitPrice * quantity;
      return {
        ok: true,
        transaction: {
          id: `v-${Date.now()}`,
          item: matchedProduct ? matchedProduct.name : 'Unspecified item',
          quantity,
          amount,
          unit_price: unitPrice,
          timestamp: new Date().toISOString(),
          status: 'PENDING',
          raw_text: text,
          confidence: 1.0,
          customer: detectedCustomer,
        },
      };
    }

    return {
      ok: true,
      transaction: {
        id: `v-${Date.now()}`,
        item: matchedProduct ? matchedProduct.name : (detectedCustomer ? null : 'Unspecified item'),
        quantity,
        amount,
        unit_price: quantity > 0 ? amount / quantity : amount,
        timestamp: new Date().toISOString(),
        status: 'PENDING',
        raw_text: text,
        confidence: 1.0,
        customer: detectedCustomer,
      },
    };
  }
}
