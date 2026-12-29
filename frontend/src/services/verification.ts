export type Claim = { reference: string; paise: number; time: number };
export type Credit = Claim & { source: string };
export const windowMs = 15 * 60 * 1000;

// Only one unambiguous, complete value of each kind may contribute to a match.
function single(values: string[]) {
  const unique = [...new Set(values)];
  return unique.length === 1 ? unique[0] : '';
}

export function readClaim(raw: string, now = new Date()): Claim | null {
  const text = raw.normalize('NFKC').replace(/\u00a0/g, ' ');
  if (
    /\b(failed|failure|unsuccessful|pending|cancel(?:l?ed)?|declined|revers\w*|processing|refund\w*|request\w*|expired|awaiting|rejected|disputed|chargeback|on\s+hold|not\s+(?:yet\s+)?(?:paid|successful|received|completed|credited))\b/i.test(
      text,
    )
  )
    return null;
  const amount = single(
    [
      ...text.matchAll(
        /(?:₹|Rs\.?|INR)\s*((?:\d{1,3}(?:,\d{2})*,\d{3}|\d+)(?:\.\d{1,2})?)(?![\d,.]|[ \t]+\d)/gi,
      ),
    ].map((m) => m[1].replace(/,/g, '')),
  );
  const reference = single(
    [
      ...text.matchAll(
        /\b(?:UPI\s*(?:(?:transaction|txn)\s*id|ref(?:erence)?(?:\s*(?:no\.?|number|id))?)|(?:UTR|RRN)(?:\s*(?:no\.?|number))?|reference\s*(?:no\.?|number|id))\s*[:#.-]?\s*(\d{12}|\d{4}[ -]\d{4}[ -]\d{4})\b(?![ -]\d)/gi,
      ),
    ].map((m) => m[1].replace(/[ -]/g, '')),
  );
  const clock = single(
    [...text.matchAll(/(?<![\d:])\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?!:)\s*(am|pm)?\b/gi)].map(
      (m) => [m[1], m[2], m[3] ?? '0', m[4]?.toLowerCase()].join('|'),
    ),
  );
  if (!clock || !amount || !reference || /^0+$/.test(reference)) return null;
  const [hour, minute, second, period] = clock.split('|');
  if (period && (+hour > 12 || !+hour)) return null;
  const date = new Date(now);
  const dates = [...text.matchAll(/\b(\d{1,2})(?:[ /.-])(\d{1,2}|[a-z]{3,9})[, /.-]+(\d{4}|\d{2})\b/gi)];
  if (dates.length > 1 || /\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/.test(text)) return null;
  if (dates.length) {
    const [, day, m, y] = dates[0];
    const month = /^\d+$/.test(m)
      ? +m - 1
      : 'jan feb mar apr may jun jul aug sep oct nov dec'
          .split(' ')
          .indexOf(m.slice(0, 3).toLowerCase());
    if (month < 0 || month > 11) return null;
    date.setFullYear(+y + (y.length === 2 ? 2000 : 0), month, +day);
    if (date.getDate() !== +day) return null;
  }
  date.setHours(period ? (+hour % 12) + (period === 'pm' ? 12 : 0) : +hour, +minute, +second, 0);
  if (!dates.length && date.getTime() - now.getTime() > 23 * 3600000) date.setDate(date.getDate() - 1);
  const paise = Math.round(Number(amount) * 100);
  return Number.isSafeInteger(paise) && paise > 0 ? { reference, paise, time: date.getTime() } : null;
}

export function matchingCredit(
  claim: Claim,
  credits: Credit[],
  bill: { amount: number; createdAt?: string; method: string },
  now = Date.now(),
) {
  const saleTime = Date.parse(bill.createdAt ?? '');
  const recent = (t: number) => Number.isFinite(t) && t <= now + 60000 && now - t <= windowMs;
  if (
    bill.method !== 'upi' ||
    !/^\d{12}$/.test(claim.reference) ||
    !recent(claim.time) ||
    !recent(saleTime) ||
    claim.paise !== Math.round(bill.amount * 100)
  )
    return undefined;
  return credits.find(
    (c) =>
      c.reference === claim.reference &&
      c.paise === claim.paise &&
      recent(c.time) &&
      Math.abs(c.time - claim.time) <= windowMs &&
      Math.abs(c.time - saleTime) <= windowMs,
  );
}

export async function evidenceId(reference: string) {
  if (!/^\d{12}$/.test(reference) || /^0+$/.test(reference))
    throw new Error('Enter the complete 12-digit bank reference.');
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode('vigil:upi:' + reference),
  );
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
