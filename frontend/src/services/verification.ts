export type Claim = { reference: string; paise: number; time: number };
export type Credit = Claim & { source: string };
export const windowMs = 15 * 60 * 1000;

// Only one unambiguous, complete value of each kind may contribute to a match.
function single(values: string[]) {
  const unique = [...new Set(values)];
  return unique.length === 1 ? unique[0] : '';
}

export function readClaim(raw: string, now = new Date()): Claim | null {
  if (!raw || raw.length > 8192) return null;
  const text = raw
    .normalize('NFKC')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '');
  // UTR and RRN alone don't identify the payment network. Reject mixed
  // networks and uncertain states even if a positive word is also present.
  const status = text.replace(/\s+/g, ' ');
  if (
    !/(?:^|[^\w@.])upi\b/i.test(status) ||
    !/\b(?:paid|sent|received|credited|successful(?:ly)?|completed)\b/i.test(status) ||
    /\b(?:n[\s.-]*e[\s.-]*f[\s.-]*t|i[\s.-]*m[\s.-]*p[\s.-]*s|r[\s.-]*t[\s.-]*g[\s.-]*s|nach|ecs|cheque|atm|card payment|net ?banking|swift|wallet transfer)\b/i.test(
      status,
    ) ||
    /\b(?:no|not|never|yet|cannot|unable|unpaid|incomplete|unknown|unsuccessful|unconfirmed|unsettled|fail\w*|pending|cancel\w*|declin\w*|revers\w*|processing|refund\w*|request\w*|expired|awaiting|rejected|disputed|chargeback|on hold|delayed|in progress|initiated|scheduled|may(?!\s+\d{2,4}\b)|might|could|would|will|being|to be|subject to|if approved|in error|credited back|otp|collect|mandate|cashback)\b/i.test(
      status.replace(/\b(?:ref(?:erence)?|utr|rrn|txn|transaction)\.?\s*no\.?(?=\s*[:#.-]?\s*\d)/gi, ''),
    ) ||
    /n['’]t\b/i.test(status)
  )
    return null;
  const amount = single(
    [
      ...text.matchAll(
        /(?:₹|\bRs\.?|\bINR)\s*((?:\d{1,3}(?:,\d{2})*,\d{3}|\d+)(?:\.\d{1,2})?)(?![\w,.]|[ \t]+\d)/gi,
      ),
    ].map((m) => m[1].replace(/,/g, '')),
  );
  const reference = single(
    [
      ...text.matchAll(
        /\b(?:UPI\s*(?:(?:transaction|txn)\s*id|ref(?:erence)?(?:\s*(?:no\.?|number|id))?)|(?:UTR|RRN)(?:\s*(?:no\.?|number|id))?|reference\s*(?:no\.?|number|id))\s*[:#.-]?\s*(\d{12}|\d{4}[ -]\d{4}[ -]\d{4})\b(?![ -]+\d)/gi,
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
  const recent = (t: number) => Number.isFinite(t) && t <= now && now - t < windowMs;
  if (
    bill.method !== 'upi' ||
    !/^(?!0{12}$)\d{12}$/.test(claim.reference) ||
    !Number.isSafeInteger(claim.paise) ||
    claim.paise <= 0 ||
    !recent(claim.time) ||
    !recent(saleTime) ||
    claim.paise !== Math.round(bill.amount * 100)
  )
    return undefined;
  if (credits.some((c) => c.reference === claim.reference && c.paise !== claim.paise)) return undefined;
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
