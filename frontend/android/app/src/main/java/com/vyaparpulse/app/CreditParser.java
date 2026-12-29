package com.vyaparpulse.app;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Parse one posted alert only. Never combine fields from separate notifications. */
final class CreditParser {
    private static final Pattern SMS_HEADER = Pattern.compile(
        "(?:[A-Z]{2}-)?([A-Z]{6})(?:-[ST])?", Pattern.CASE_INSENSITIVE);
    private static final Pattern NON_CREDIT = Pattern.compile(
        "\\b(?:debit(?:ed)?|sent|paid|spent|withdraw[n]?|transferred to|dr|pending|declin\\w*|fail\\w*|"
        + "unsuccessful|on hold|expired|awaiting|disputed|rejected|chargeback|request\\w*|collect|mandate|"
        + "refund\\w*|revers\\w*|cancel\\w*|cashback|otp|scheduled|processing|delayed|in progress|"
        + "initiated|unknown|incomplete|unsettled|unconfirmed|unable|not|never|yet|cannot|"
        + "may(?! \\d{2,4}\\b)|might|could|would|will|being|to be|subject to|if approved|in error|credited back|"
        + "(?:credited to|received by) (?:the |your )?(?:beneficiary|recipient|payee)|"
        + "no (?:credit|funds|money|payment|amount|transfer|deposit)|n[ .-]*e[ .-]*f[ .-]*t|"
        + "i[ .-]*m[ .-]*p[ .-]*s|r[ .-]*t[ .-]*g[ .-]*s|nach|ecs|cheque|atm|card payment|"
        + "net ?banking|swift|wallet transfer)\\b|n['’]t\\b");
    private static final Pattern INCOMING = Pattern.compile("\\b(?:credited|received)\\b");
    private static final Pattern UPI = Pattern.compile("(?:^|[^\\w@.])upi\\b");
    private static final Pattern REFERENCE = Pattern.compile(
        "\\b(?:utr|rrn|ref(?:erence)?|upi\\s*(?:txn|transaction)|upi(?=[:/]))"
        + "\\.?\\s*(?:no\\.?|number|id)?[\\s:#=./-]*"
        + "(\\d{12}|\\d{4}[ -]\\d{4}[ -]\\d{4})(?![\\w]|[ -]+\\d)");
    private static final Pattern AMOUNT = Pattern.compile(
        "(?:₹|\\b(?:rs\\.?|inr))\\s*"
        + "(\\d{1,3}(?:,\\d{2})*,\\d{3}|\\d{1,3}(?:,\\d{3})+|\\d+)"
        + "(?:\\.\\d{1,2})?(?![\\w]|[.,]\\d|\\s+\\d)");
    private static final Pattern BALANCE = Pattern.compile("\\b(?:avl\\.?|avail(?:able)?|bal(?:ance)?)\\b");

    static boolean isSms(String pkg) {
        return "com.google.android.apps.messaging".equals(pkg)
            || "com.samsung.android.messaging".equals(pkg)
            || "com.android.mms".equals(pkg);
    }

    // Restricted subset of TRAI's registered SMS headers (List_SMS_Headers_16062020).
    static String bankSender(String title) {
        if (title == null) return null;
        Matcher header = SMS_HEADER.matcher(title.trim());
        if (!header.matches()) return null;
        switch (header.group(1).toUpperCase(Locale.ROOT)) {
            case "SBIINB": case "SBIPSG": case "SBIUPI": case "SBIBNK": return "SBI";
            case "HDFCBK": case "HDFCBN": return "HDFC";
            case "ICICIB": case "ICICBK": return "ICICI";
            case "AXISBK": case "AXISIN": return "Axis";
            case "KOTAKB": return "Kotak";
            default: return null;
        }
    }

    // A display name alone is never an address. Require the same six-letter
    // sender header in the notification, message author and sender URI.
    static String smsOrigin(String title, String author, String uri) {
        String bank = bankSender(title);
        if (bank == null || author == null || uri == null ||
            !(uri.regionMatches(true, 0, "tel:", 0, 4) || uri.regionMatches(true, 0, "sms:", 0, 4))) return null;
        Matcher label = SMS_HEADER.matcher(title.trim());
        Matcher from = SMS_HEADER.matcher(author.trim());
        Matcher address = SMS_HEADER.matcher(uri.substring(4));
        if (!label.matches() || !from.matches() || !address.matches()
            || !label.group(1).equalsIgnoreCase(from.group(1))
            || !label.group(1).equalsIgnoreCase(address.group(1))) return null;
        return bank + " SMS";
    }

    static String appSource(String pkg) {
        switch (pkg) {
            case "com.sbi.lotusintouch": return "SBI";
            case "com.hdfcbank.android.now": case "com.snapwork.hdfc": return "HDFC";
            case "com.csam.icici.bank.imobile": return "ICICI";
            case "com.axis.mobile": return "Axis";
            case "com.kotak.bank.mobile": case "com.msf.kbank.mobile": return "Kotak";
            case "com.phonepe.app": case "com.phonepe.app.business": return "PhonePe";
            case "com.google.android.apps.nbu.paisa.user":
            case "com.google.android.apps.nbu.paisa.merchant": return "Google Pay";
            case "net.one97.paytm": case "com.paytm.business": return "Paytm";
            default: return null;
        }
    }

    private static final Pattern REVOKED = Pattern.compile(
        "\\b(?:revers\\w*|refund\\w*|chargeback|cancel\\w*|failed|unsuccessful|disputed|not (?:yet )?(?:been )?(?:credited|received))\\b");

    static String revokedReference(String body) {
        if (body == null || body.length() > 2048) return null;
        String text = normalize(body);
        if (!REVOKED.matcher(text).find() || !UPI.matcher(text).find()) return null;
        Matcher ref = REFERENCE.matcher(text);
        if (!ref.find()) return null;
        String id = ref.group(1).replace(" ", "").replace("-", "");
        return ref.find() ? null : id;
    }

    private static String normalize(String body) {
        return java.text.Normalizer.normalize(body, java.text.Normalizer.Form.NFKC)
            .replaceAll("[\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\ufeff]", "")
            .toLowerCase(Locale.ROOT).replace('\u00a0', ' ').replaceAll("\\s+", " ");
    }

    static Credit parse(String source, String body, long time) {
        if (source == null || body == null || body.length() > 2048) return null;
        String text = normalize(body);
        if (NON_CREDIT.matcher(text).find() || !UPI.matcher(text).find()) return null;

        Matcher ref = REFERENCE.matcher(text);
        if (!ref.find()) return null;
        String reference = ref.group(1).replace(" ", "").replace("-", "");
        if (ref.find() || reference.equals("000000000000")) return null;

        // A balance may follow the transfer. It must never stand in for the amount.
        Matcher balance = BALANCE.matcher(text);
        String transfer = balance.find() ? text.substring(0, balance.start()) : text;
        Matcher amount = AMOUNT.matcher(transfer);
        if (!UPI.matcher(transfer).find() || !INCOMING.matcher(transfer).find() || !amount.find()) return null;
        String value = transfer.substring(amount.start(1), amount.end()).replace(",", "");
        if (amount.find()) return null;
        try {
            long paise = new BigDecimal(value).movePointRight(2).longValueExact();
            if (paise <= 0 || paise > Integer.MAX_VALUE) return null;
            return new Credit(reference, (int) paise, time, source);
        } catch (ArithmeticException | NumberFormatException malformedAmount) {
            return null;
        }
    }

    static final class Credit {
        final String reference;
        final int paise;
        final long time;
        final String source;

        Credit(String reference, int paise, long time, String source) {
            this.reference = reference;
            this.paise = paise;
            this.time = time;
            this.source = source;
        }
    }
}
