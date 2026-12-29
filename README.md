# Vigil

Vigil combines Vyapar Pulse billing and customer accounts, Saksham shop insights and a UPI payment check in one Android and web app. This hackathon branch starts from IQOO at `045805c`.

[Download the Android debug APK](https://github.com/T-Bone47/vyaparpulse-ai/raw/refs/heads/feature/vigil-prototype/app-debug.apk) · [Android setup and device checks](ANDROID_SETUP.md) · [Browser development and testing](frontend/README.md)

See the [1.1 test report](docs/VIGIL_QA.md) for tested scenarios and remaining device checks.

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

An alert match requires a pending UPI bill, an unambiguous screenshot with a full 12-digit reference, amount and time, and a recent supported incoming credit notification on the merchant's Android device. The amount must agree to the paise and the references must match. The check uses a 15-minute window. A missing, ambiguous, stale or previously used reference cannot close a bill automatically.

**Vigil has no direct bank connection.** A notification match cannot guarantee settlement. Check the actual credit in your bank app before relying on it. If a notification is missing, recheck after it arrives or use **I checked my bank app** after verifying the deposit yourself. Enter the full reference from your bank. The browser supports screenshot OCR and manual confirmation. Its automatic matching example uses the sample shop.

## Storage and connectivity

The default build runs without a server. Bills, invoice fields and used reference hashes live in this installation's IndexedDB. Clearing app or site storage or uninstalling deletes them. The app keeps recent parsed credit details in memory only. Android can clear them when the process stops. Vigil does not read the SMS inbox or send payment screenshots and notification bodies to the ledger service. Speech recognition may use a network depending on the device and chosen service.

Optional development services support bill sync, ML forecasting and server speech recognition. Only use them on a trusted test network with disposable data. They lack production merchant authentication. Invoices remain local. Independent devices can accept the same reference while disconnected. When both sync to the same server, the second conflicting confirmation is rejected and the ledger is reconciled. Review any conflict against the bank account.

The active app is in [frontend](frontend). Earlier handoff documents and the standalone voice client describe earlier prototypes.
