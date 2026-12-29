// Pure, local checks. No request text, payment link or caller data is sent to a service.
export type Context = {
  caller?: boolean;
  pressure?: boolean;
  receiving?: boolean;
  secret?: boolean;
  payee?: string;
  amount?: string;
};
type Reason = { code: string; why: string; stop: boolean };
const unique = (values: string[]) => [...new Set(values)];
const handle = /^[a-z0-9._-]{2,128}@[a-z0-9.-]{2,64}$/i;
function money(value: string) {
  if (!/^(?:\d{1,3}(?:,\d{2})*,\d{3}|\d+)(?:\.\d{1,2})?$/.test(value)) return '';
  const n = Number(value.replace(/,/g, ''));
  return n > 0 && n <= 1e12 ? n.toFixed(2) : '';
}

export function extractSignals(raw: string) {
  const text = raw
    .slice(0, 8192)
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const links = text.match(/upi:\/\/pay\?[^\s]+/g) ?? [];
  const params = links.map((link) => new URLSearchParams(link.slice(link.indexOf('?') + 1)));
  const payees = params.flatMap((p) => p.getAll('pa')).map((v) => v.toLowerCase());
  const amounts = params.flatMap((p) => p.getAll('am'));
  const description = params
    .flatMap((p) => p.getAll('tn'))
    .join(' ')
    .toLowerCase();
  const fullText = text.replace(/upi:\/\/pay\?[^\s]+/g, ' ') + ' ' + description;
  const ids = unique(
    [
      ...payees,
      ...fullText
        .split(/\s+/)
        .filter((t) => t.includes('@'))
        .map((t) => t.replace(/[.,;]$/, '')),
    ].filter((v) => handle.test(v)),
  );
  const prices = unique(
    [
      ...amounts,
      ...[...fullText.matchAll(/(?:₹|rs\b\.?|inr\b)\s*(\d[\d,]*(?:\.\d+)?)(?![\d,.])/g)].map(
        (m) => m[1],
      ),
    ]
      .map(money)
      .filter(Boolean),
  );
  const payee = ids.length === 1 ? ids[0] : '';
  const amount = prices.length === 1 ? prices[0] : '';
  const body = fullText.replace(/[a-z0-9._-]{1,128}@[a-z0-9.-]{1,64}/g, ' ');
  const receiving =
    /\b(?:receive|get money|claim|refund|cashback|reward|prize|paise (?:lene|pane|milenge)|paisa milega)\b|पाने|प्राप्त|इनाम|रिफंड/.test(
      body,
    );
  const closed =
    /\b(?:request (?:was |is )?(?:declined|expired|accepted|cancelled|completed|rejected)|you (?:have )?requested|(?:declined|rejected|cancelled) (?:a |the )?(?:collect|payment) request)\b/.test(
      body,
    );
  const collect =
    links.length > 0 ||
    (!closed &&
      /\b(?:collect(?:ion)? request|(?:payment|money|upi) request|(?:has )?requested (?:money|payment|₹|rs|inr)|requests? (?:you to pay|money|₹)|pay (?:₹|rs|inr)|approve (?:this |the )?(?:payment|request|mandate)|autopay|pay now)\b|भुगतान अनुरोध/.test(
        body,
      ));
  const authorize =
    collect ||
    /\b(?:pin|approve|click|scan|qr|accept|authori[sz]e|send money|transfer)\b|क्यूआर|स्कैन|पिन|स्वीकार/.test(
      body,
    );
  const caller =
    /\b(?:bank (?:officer|support|agent|manager|executive)|from (?:the )?bank|sbi support|calling from|customer care|help ?desk|support|kyc|police|rbi|courier|bank officer)\b|बैंक|अधिकारी|पुलिस/.test(
      body,
    );
  const pressure =
    /\b(?:urgent\w*|immediately|right now|pay now|block(?:ed)?|suspend\w*|expire\w*|arrest\w*|stay on (?:the )?(?:line|call)|jaldi|abhi)\b|तुरंत|बंद हो/.test(
      body,
    );
  const secret =
    /\b(?:share|tell|send|give|read out|confirm|batao|forward)\b.{0,30}\b(?:otp|(?:upi )?pin|password|cvv|code)\b|\b(?:otp|pin)\s+(?:batao|bhejo)|(?:ओटीपी|पिन).{0,15}(?:बता|भेज)/.test(
      body.replace(/\b(?:never|do not|don.t)\s+(?:share|tell|give|send)\b/g, ''),
    );
  const remote =
    /\b(?:anydesk|teamviewer|quicksupport|remote (?:access|control)|screen ?shar\w*|share (?:your |my |the )?screen)\b|स्क्रीन शेयर/.test(
      body,
    );

  const ambiguous =
    raw.length > 8192 ||
    ids.length > 1 ||
    prices.length > 1 ||
    links.length > 1 ||
    params.some(
      (p) =>
        p.getAll('pa').length !== 1 ||
        !handle.test(p.get('pa') ?? '') ||
        p.getAll('am').length > 1 ||
        (p.has('am') && !money(p.get('am')!)) ||
        p.getAll('cu').some((v) => v.toUpperCase() !== 'INR'),
    );
  const transfer = /safe account|verification (?:payment|deposit)|security transfer|digital arrest/.test(
    body,
  );
  return {
    amount,
    payee,
    closed,
    collect,
    authorize,
    receiving,
    caller,
    pressure,
    secret,
    remote,
    transfer,
    ambiguous,
  };
}

export type RequestSignals = ReturnType<typeof extractSignals>;

export function assess(raw: string, context: Context = {}) {
  return assessSignals(extractSignals(raw), context);
}

export function assessSignals(signals: RequestSignals, context: Context = {}) {
  const { amount, payee, closed, collect, authorize, remote, transfer, ambiguous } = signals;
  const receiving = signals.receiving || context.receiving;
  const caller = signals.caller || context.caller;
  const pressure = signals.pressure || context.pressure;
  const secret = signals.secret || context.secret;
  const reasons: Reason[] = [];
  const add = (code: string, why: string, stop = true) => reasons.push({ code, why, stop });
  if (ambiguous)
    add(
      'ambiguous',
      'The request has incomplete or conflicting payment details. Ask for a fresh invoice through a known contact.',
    );
  if (receiving && authorize)
    add(
      'receive',
      'Expecting money? Decline the request. Approving a payment, scanning a payment QR or entering a UPI PIN can send money out instead.',
    );
  if (secret)
    add(
      'secret',
      'A request for a PIN, OTP or security code can give someone access to your money. Keep these codes private.',
    );
  if (remote)
    add(
      'remote',
      'Screen sharing or remote access can expose your banking app. Close the session before opening it.',
    );
  if (transfer)
    add(
      'transfer',
      'Moving money to a so-called safe account or paying to prove your identity can transfer it to a scammer.',
    );
  if (caller && (pressure || authorize || secret || remote))
    add(
      'impersonation',
      'The caller may be impersonating an official. Hang up and contact the organisation using its official app or a number you already trust.',
    );
  else if (caller)
    add(
      'caller',
      'A caller’s identity cannot be confirmed here. Call back independently before acting.',
      false,
    );
  if (context.payee?.trim() && payee !== context.payee.trim().toLowerCase())
    add(
      'payee',
      payee
        ? 'The UPI ID differs from the one you expected. The display name alone cannot confirm the recipient.'
        : 'No single UPI ID could be compared with your entry.',
    );
  if (context.amount?.trim() && (!amount || amount !== money(context.amount.trim())))
    add(
      'amount',
      amount
        ? 'The amount differs from your entry. Compare it with the original invoice.'
        : 'No single amount could be compared with your entry.',
    );
  if (pressure && !caller && !closed)
    add(
      'pressure',
      'Pressure to act quickly can stop you checking the details. Pause and verify independently.',
      collect,
    );
  if (collect)
    add(
      'request',
      'This asks you to pay. Approving it can debit your account. Decline it if you did not initiate the purchase.',
      false,
    );
  const level = reasons.some((r) => r.stop) ? 'stop' : reasons.length ? 'review' : 'unknown';
  return { level, reasons, amount, payee };
}
export const looksLikeRequest = (text: string) =>
  assess(text).reasons.some((r) => r.stop || r.code === 'request');
