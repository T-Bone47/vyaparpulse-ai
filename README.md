# vigil.

**Real-time payment fraud defence for small merchants.** vigil. flags suspicious payment requests before the merchant approves them. It also helps the merchant check incoming credits before handing over goods. The Android app combines these checks with Vyapar Pulse billing and Saksham inventory insights.

[Open the prototype](https://vigil-upi.vercel.app/) · [Try the sample shop](https://vigil-upi.vercel.app/demo) · [Watch the 90-second walkthrough](https://vigil-upi.vercel.app/vigil-demo.mp4)

In the [refund example](https://vigil-upi.vercel.app/demo/protect?sample=refund), check which way the money would move. Then [compare two receipts](https://vigil-upi.vercel.app/demo/verify?sample=receipt). Check the first reference, try **Same ref** and check again. The demo uses sample alerts. Select **Reset demo** for fresh bills. [Build and test the showcase](frontend/showcase/README.md).

[Download the Android debug APK](https://github.com/T-Bone47/vyaparpulse-ai/raw/refs/heads/feature/vigil-prototype/app-debug.apk) · [Android setup](ANDROID_SETUP.md) · [Browser testing](frontend/README.md) · [Test report](docs/VIGIL_QA.md)

## Incoming UPI checks in 1.5

1. Use **My shop → Shop pilot → Start observation** for a controlled trial. In this mode an alert match leaves the bill pending. The demo shop stays separate.
2. In **Verify**, optionally grant Android Notification Access for supported alerts. Record a UPI sale, then share the receipt image to Vigil. Select the correct pending bill and tap **Check credit alert**. Sharing never confirms a bill.
3. If an alert is missing, SMS or dual-SIM delivery may be slow. Keep Verify open for up to 30 seconds and tap **Check again** if prompted. Check the credit directly in your bank app before handing over goods.
4. In observation mode compare the exact reference and amount with the bank entry, then record **Credit present** or **Credit absent**. This updates counts only. Use **I checked my bank app** separately to record a confirmed deposit.

No Soundbox, bank login or PIN is required by Vigil. See the [field checklist and billing-app example](docs/PILOT_AND_PARTNERS.md) before involving merchants. This is a debug build for controlled testing.

## Voice billing and Saksham in 1.4

Use **My shop** for real speech. The demo shop replays a sample sale when you tap the Sell microphone.

1. In a fresh test shop, add a supplier invoice for **Rice**, **3 kg** at **₹50 per kg**.
2. Open **Sell** and tap the mic. Say “Sold two kilograms of rice to Anita for one hundred and twenty rupees.” Check the words, item, quantity, buyer and payment method. Tap **Confirm sale** once. A draft leaves sales and stock unchanged.
3. Open **Home → Ask Saksham**. Say or type “How much rice is left?” The estimate should be **1 kg**. Ask “What should I buy tomorrow?” With only that sale recorded today, the example gives **17 kg at ₹850**. Open **Review purchase options** to compare 8 kg at ₹400. The example has only one day of sales, so check actual demand before ordering.

The Android build requests English (India) from the device speech service and prefers offline recognition. Availability and network use depend on the phone. Use **Enter manually** or type a question if speech is unavailable. Review every transcript. The app supports common sale and shop questions, and can mishear names or amounts. Use a consistent product name and unit across invoices and bills.

## Payment checks

<p>
  <img src="docs/screens/home.png" width="30%" alt="Home with separate outgoing and incoming checks">
  <img src="docs/screens/refund.png" width="30%" alt="Sample refund request for ₹2,500 with a stop warning">
  <img src="docs/screens/caller.png" width="30%" alt="Advice to hang up and call back after selecting two warning signs">
</p>

From Home, tap **Start check** before approving a request. Paste a message, choose a screenshot or QR image, or select what a caller is asking you to do. The warning changes as you add details. If you scroll past it, tap **View reasons** in the header. **Clear check** removes the current input.

When a customer says they have paid you, use **Verify money received**. This opens the same incoming payment check as **Verify** in the navigation bar. Recording a sale creates a bill you can compare with the customer's screenshot.

[View the updated ledger](docs/screens/ledger.png) · [Record sale](docs/screens/sale.png) · [Business insights](docs/screens/insights.png)

## Show the fraud defence in 90 seconds

[Judge walkthrough and pilot checklist](docs/FRAUD_DEFENCE.md)

1. On Home open **Check before paying → Refund request**. Show the ₹2,500 amount, the warning and the explanation of why an approval could send money out.
2. Tap **Clear check → Bank caller**. Show the screen-sharing and impersonation warning. Clear it and tick the call and pressure boxes together to see the advice change as the caller's instructions change.
3. Paste `upi://pay?pa=other%40bank&am=450.05` in the checker. Expand **Compare with your invoice** and enter `shop@bank` and `450.50`. The checker flags both differences. It never launches the link or asks for a PIN. Use synthetic details for the demo.
4. For the merchant receiving money, return to Home and use the separate [incoming credit demo](#show-the-payment-check-in-a-minute).

## Before you pay

Share a text request to Vigil on Android, paste it, or use **Read screenshot or QR** to select a payment image. The picker checks for a QR first, then falls back to text recognition. A payment QR supplies the encoded details. Verify them against an independent bill. Android image sharing uses text recognition. Images that look like collect requests go to the warning screen. Other shared images go to incoming payment verification.

The check uses local rules, including selected Hindi and Hinglish phrases. It has no caller identity database and never listens to calls. Use the checklist to describe pressure, requests for private codes or an expected incoming payment. **Cannot verify** means insufficient evidence. No result guarantees a legitimate payment. Use **Clear check** to discard the current input.

For optional background warnings on Android, open **Check before paying**. Under **Request warnings**, open notification access, enable Vigil in system settings, return, tap **Enable warnings** and allow notifications. A supported payment app's visible collect request can trigger a generic warning. No sender, amount or payment link appears in that notification. Tap it to review the risk. Android notification access is broad. You can turn off warnings independently or revoke access to stop both notification checks. Delivery depends on the app package, visible wording, device settings and OS restrictions. Vigil cannot intercept or block a transfer in another app.

The safety guidance draws on the [RBI fraud awareness booklet](https://www.rbi.org.in/commonman/Upload/english/Content/PDFs/English%20BEAWARE.pdf), [NPCI UPI FAQ](https://www.npci.org.in/what-we-do/upi/faqs) and [India's National Cyber Crime Reporting Portal](https://cybercrime.gov.in/).

## What's new in 1.1

- **Resume bill** restores an unfinished sale from this device. Use **Discard draft** to start fresh. One live draft is kept until you save or discard it. The demo uses separate records.
- **Udhaar** requires a customer name or phone number. Open the pending bill, tap **Record cash repayment**, count the full payment and confirm. The receipt appears in **History**. A repayment closes the original sale without adding sales revenue again.
- Fractional quantities use decimal arithmetic. Vigil rounds each line to the nearest paise, with half a paise rounded up.
- Sharing a new screenshot on Android clears any previous bill selection. Check the customer, bill and amount before checking the credit. Android Back dismisses the shop sheet or returns to the previous screen.

## Show the payment check in a minute

1. Open **Try the demo** on an empty home screen or **My shop → Open demo shop**. A banner identifies the sample shop. Its ledger is separate from your own.
2. Tap **Verify**, choose **Wrong ref**, select Meera's ₹2,500 bill and tap **Check credit alert**. The amount agrees but the reference differs. The bill stays pending.
3. Choose **Same ref** and check again. The sample alert matches Meera's bill.
4. Tap **Check another bill**, choose **Same ref** and select Dev. Vigil blocks reuse even though both bills have the same total.
5. Open **Insights** for the sales trend, forecast and financial profile. Open **Home → Stock & reorder advice** for the estimate and its underlying evidence. Use **Reset demo** to start over or **Exit demo** to return to your own ledger.

## Use your shop

- **Sell** records one or more items by hand or from a reviewed voice draft. Cash is collected at sale. UPI and credit bills stay pending until confirmed.
- **Verify** accepts an image from the picker or the Android share sheet. Select the intended bill. On Android, notification access is optional. Enable it before receiving an alert if you want to try matching.
- **Ledger** tracks outstanding and paid bills. **My shop** opens customers and payment history. Merchant confirmations are labelled separately from matches.
- **Scan supplier invoice** reads a purchase image or accepts manual lines. Review the quantities, units and purchase rates. Keep the product names and units consistent between purchases and sales.
- **Ask Saksham** answers shop questions using recorded data. The stock estimate uses purchases and sales, combines movements by day and floors inventory at zero. Demand uses up to 14 days of activity. Missing opening stock, returns or unrecorded sales affect the estimates. Reorder, margin and financial profile figures are planning aids.

## What a match means

An alert match requires a pending UPI bill, a completed UPI receipt with a full 12-digit reference, amount and time, and a recent supported incoming credit notification on the merchant's Android device. The amount must agree to the paise and the references must match. Both the receipt and the alert must explicitly identify UPI. A bare UTR, a payee handle or an amount alone is insufficient. The check uses a 15-minute window. A missing, ambiguous, stale or previously used reference cannot close a bill automatically.

**Vigil has no direct bank connection.** A notification match cannot guarantee settlement. Check the actual credit in your bank app before relying on it. If a notification is missing, recheck after it arrives or use **I checked my bank app** after verifying the deposit yourself. Enter the full reference from your bank. The browser supports screenshot OCR and manual confirmation. Its automatic matching example uses the sample shop.

## Storage and connectivity

The default build runs without a server. Bills, invoice fields and used reference hashes live in this installation's IndexedDB. Clearing app or site storage or uninstalling deletes them. The credit cache keeps parsed details in memory with a 15-minute eligibility window. Reconnecting may restore recent notifications still visible to Android. Only a requested reference is queried by the incoming checker. SMS requires a supported default messaging app and consistent sender metadata including an allowed sender address. Missing or numeric addresses require manual review. App package names and sender metadata cannot prove account ownership.

Vigil processes incoming images locally and does not save the image or raw notification to the ledger. The app drops raw shared text after extraction. A share awaiting the web interface can remain in memory for up to 30 seconds. Text you type in the outgoing checker stays editable until cleared or closed. Originals in other apps, the gallery, clipboard or Android notification history are outside Vigil’s control. Vigil does not read the SMS inbox or send payment screenshots and notification bodies to the ledger service. Speech recognition may use a network depending on the device and chosen service.

Optional development services support bill sync, ML forecasting and server speech recognition. Only use them on a trusted test network with disposable data. They lack production merchant authentication. Invoices remain local. Independent devices can accept the same reference while disconnected. When both sync to the same server, the second conflicting confirmation is rejected and the ledger is reconciled. Review any conflict against the bank account.

The active app is in [frontend](frontend). Earlier handoff documents and the standalone voice client describe earlier prototypes.
