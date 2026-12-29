# Vigil • Real time payment fraud defence

**Pitch**

A merchant expects to receive ₹2,500. A caller says “approve this request to get your refund.” Vigil explains that approving could send money out, gives the merchant a reason to stop and helps them check who is asking for payment.

## Live demonstration

| Time | Action | What the judges should see |
| --- | --- | --- |
| 0–15 s | Open **Check before paying → Start check → Refund request** | The amount, a stop warning and a plain-language explanation of the direction of money |
| 15–30 s | **Clear check → Bank caller** | A warning about screen access and advice to hang up and call back independently |
| 30–45 s | Clear the check and tick the caller box, then the pressure box | The advice changes from verifying the caller to stopping the payment. Scroll down and tap **View reasons** to return to the explanation |
| 45–70 s | Paste `upi://pay?pa=other%40bank&am=450.05`. Compare with `shop@bank` and ₹450.50 | Vigil flags both mismatches without opening a payment app |
| 70–90 s | Show **Request warnings** on Android | Explain that supported payment-app collect notifications can trigger a local warning before approval |

If time permits, demonstrate the receiving side through **Home → My shop → Open demo shop → Verify**. First try the wrong reference, then a matching reference, then reuse it for another bill. Keep the two checks distinct. The first helps the merchant avoid a mistaken authorisation. The second checks the customer's payment claim.

## What the prototype can prove

- **Real-time signals** come from supported payment app notifications on Android when both notification access and warnings are enabled. The notification contains no payee, transaction amount or message body. It prompts the merchant to review a request. Android may delay, silence or hide notifications.
- **Manual checks** use shared text, pasted details, selected images and a caller checklist. QR contents stay inert. For a payment link the comparison uses the encoded UPI ID and amount. A correct-looking name or matching details do not prove identity.
- **Reasoning** uses local rules. A collect request alone produces a caution. An expectation of receiving money combined with payment authorisation, pressure from a purported official, screen sharing, requests for secret codes or conflicting payment details can produce a stop warning. The app gives no fraud probability or guarantee.
- **Boundaries** matter. Vigil cannot hear a phone call, block an external transfer, query a bank or verify the caller. It does not need a merchant to enter an OTP or PIN. The checks work offline. Notification delivery and bank-specific message coverage require testing on real phones.

## Before a pilot

Test with consenting merchants and anonymised examples from their actual payment apps. Measure missed suspicious requests, incorrect warnings on ordinary requests, time from notification to visible warning, and how often merchants understand what to do next. Report results by provider and language. The included synthetic checks establish functional behaviour only.
