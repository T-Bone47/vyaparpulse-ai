# Observation pilot and billing-app handoff

Vigil 1.5 is a debug prototype. No shops have been enrolled or partner systems authenticated as part of this build. Its incoming checks use rules. Defer fraud ML until representative labelled observations and independent validation are available.

## Before recruiting shops

- Prepare a signed, non-debug pilot build with an owner for incident response. Agree on consent, support, retention and deletion with each shop. Keep bank access under the merchant’s control. Never request passwords, PINs, customer screenshots, raw alerts or full references for the pilot report.
- Check the current owner of every allowed sender with the [TRAI Header Information Portal](https://smsheader.trai.gov.in/loginpage). The [historical TRAI list](https://www.trai.gov.in/sites/default/files/2024-09/List_SMS_Headers_16062020_0.pdf) supports the initial selection. The live lookup requires interactive verification. Record lookup date and result per header. Remove any unconfirmed entries before field use.
- Verify bank and payment-app packages, signing identities and actual message formats with partners. The prototype filters packages and notification metadata. It cannot authenticate the merchant’s receiving account. Use one installation with a known receiving account per shop. Independent phones and cleared app data can lose replay protection.
- Test physical Android devices, including the target iQOO, both SIM slots and single-SIM operation. Cover SBI, HDFC, ICICI, Axis, Kotak and each proposed payment app. With permission, check normal, delayed, grouped, redacted and missing alerts, numeric senders, lock screen, power saving, reboot, listener reconnect, dismissed alerts and revoked access. Record whether the messaging app supplies a usable address. A missing address should require a bank check.
- Compare real delivery against the merchant’s bank record. Exercise wrong amount, same amount with different reference, duplicate, reversal, ambiguous OCR and stale receipts in controlled fixtures. Inspect logs, stored files and network traffic with synthetic markers. Stop on any false match, replay, sensitive data leak or unexpected paid bill.

## Suggested rollout to 50 shops

Start with five consenting shops, review findings and expand to the remaining 45 only after resolving critical issues. This is a proposed sequence. No handover decision should depend on a match alone.

1. Turn on **My shop → Shop pilot → Start observation**. Confirm **Observation mode** appears in Verify. Leave the demo shop first.
2. Check a pending UPI bill against a shared image. Review the exact bank credit independently. An absent alert can indicate delayed delivery. Recheck later if necessary. If the bank result is uncertain, leave the bill pending and skip labelling.
3. Record **Credit present** or **Credit absent**. Choose the expected provider if prompted. A separate manual confirmation requires the full bank reference. A subsequent reversal cannot automatically reopen an already closed bill. Review such cases directly in the bank and ledger.
4. Review local counts with the owner. For each anonymous shop code and provider, record the four bank comparison counts, stopped duplicates, manual checks, and matches under 10 seconds or at least 10 seconds. Count retries as checks. Manual and duplicate attempts can appear under Other. Time runs from the first check to the matching check and includes merchant retry time. These figures cannot establish bank latency or a transaction-level fraud rate.
5. Pause on a match absent from the bank and investigate with the merchant. At exit use **Stop observation**, then clear counts with consent and revoke Notification Access. Clearing pilot counts preserves ledger records and used reference hashes.

## Billing partner example

Share one proposal as plain text from Android. Use a new UUID v4 per bill and reuse it for retries. The receiver rejects extra fields, invalid amounts and mismatched totals. The example proposes three items at ₹166.75 each for a total of ₹500.25.

```kotlin
val proposal = """VIGIL_BILL {"version":1,"billId":"24be1225-c0de-4bd9-b88a-2f966328cee8","totalPaise":50025,"items":[{"name":"Rice","qty":3,"pricePaise":16675}]}"""
val intent = Intent(Intent.ACTION_SEND).apply {
    type = "text/plain"
    setPackage("com.vigil.merchant")
    putExtra(Intent.EXTRA_TEXT, proposal)
}
try {
    startActivity(intent)
} catch (missing: ActivityNotFoundException) {
    // Offer manual entry when Vigil is unavailable.
}
```

The payload is limited to 8,192 characters and 1–40 items. Use integer paise for prices and totals. Include no personal or payment details in item names. Compare all lines and the total with your own invoice. **Discard** creates nothing. **Add pending UPI bill** creates an unpaid walk-in sale. Repeating the same ID cannot create a second sale in that ledger. Test the example in a disposable shop.

Any app can propose a bill. This interface supplies no authenticated sender, settlement query or payment callback. A production partner deployment needs agreed identities, supported versions, reconciliation and failure handling.
