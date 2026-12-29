# Vigil 1.2 • Fraud defence checks

[Demonstration guide](FRAUD_DEFENCE.md) · [Android test setup](../ANDROID_SETUP.md)

The Android debug APK uses version code 3. Its SHA-256 digest is
`e23ffb6b8482e016646240133197e1a2b52869340e24a26e0dedb78f7f14b136`.
The v2 APK signature verified, and the seven bundled web assets matched the production build.

- Android lint found no issues. Ten JVM parser and credit-window tests passed, plus the template test.
- The production browser run passed nine counter scenarios, the shop walkthrough, 11 payment and fraud tests, 96 economics checks and the live economics assertions. These include reading a generated UPI QR without opening the URI and changing an assessment as a merchant describes a call.
- All eight instrumentation tests passed offline on the Android 15 emulator in 35.839 seconds (seven app tests and one template). In the first run a Pixel Launcher system dialog took focus during the Back test. After dismissing it, we reran the full suite with the same APK.
- The Android instrumentation suite includes text sharing, a sample impersonation call, a real Android notification generated from synthetic input, and inspection of the notification body for sender and amount leakage. It also exercises the previous image-sharing, bill, Back and reconciliation flows.

The emulator uses test records. The notification test supplies synthetic text to the same inspection method used by the listener. It confirms how Vigil handles that input. It does not measure how often real payment apps expose useful text, how often scams are detected, or whether a user will see a notification before paying. The previous service results below belong to 1.1.

---

# Vigil 1.1 test report

The Android demo runs with local storage. The tests use synthetic records and an isolated emulator. The optional services were exercised separately against disposable databases.

| Test surface | Coverage |
| --- | --- |
| Android 15, API 35, x86_64 | Package identity, interrupted bill recovery across launches, a cash repayment and receipt, ML Kit recognition of shared images at launch and while open, explicit bill selection, a delayed credit, sample mismatch and replay, system Back and sheet dismissal |
| Android JVM | Nine parser and credit-window tests plus the template unit test |
| Chrome production bundle | Seven counter tests and the shop walkthrough, including an actual synthetic screenshot read by Tesseract, duplicate submission across tabs, invoice entry, inventory, customers, forecasts and Ask Saksham |
| Frontend logic | 54 economic checks, 42 edge cases, the live economics and OCR assertions, and six payment verification tests |
| Services | 16 ledger, 67 ML and 96 voice tests, 70 end-to-end service checks, HTTP client integration, and competing offline ledgers syncing to a fresh database |

## Results for the packaged build

The six Android instrumentation tests passed twice on the same Android 15
emulator, once with network connectivity and once in airplane mode with no
active default network. Both runs reported zero failures and zero ignored
tests. Android lint reported no issues. The JVM, frontend, service and browser
checks above passed. The optional service tests used a fresh SQLite database.

The debug APK uses application ID `com.vigil.merchant`, version code 2 and a
verified APK Signature Scheme v2 signature. Its SHA-256 digest is
`6410a020be43a97550270a7c2875925dce1f0d9c9e85f90bf2760dad07b4dc62`.

## What to demonstrate

1. Run the [sample payment flow](../README.md#show-the-payment-check-in-a-minute). Show the same amount with a wrong reference, then the correct one, then attempt to reuse it.
2. In an empty test shop, enter half a unit at ₹2.01. Leave Sell and return. Resume the draft and verify the total of ₹1.01. Only a confirmed sale appears in the ledger.
3. Give the customer a name, record an Udhaar sale and use **Record cash repayment**. Test **Keep pending** first. Then confirm the full repayment and check its entry in **History**.
4. Show an invoice, sale and reorder estimate for the same product. Explain how the amount of recorded history affects the estimate.

Use [the browser commands](../frontend/README.md) and [the Android instructions](../ANDROID_SETUP.md) to repeat the checks.

## Limits before a merchant pilot

- The delayed-credit test passes synthetic alert text through the Android parser and credit window after a failed match. It does not establish real bank notification delivery or settlement. Test each supported bank and payment app on physical devices, including locked screens, redaction, delayed delivery and permission revocation.
- Exercise camera focus, speech recognition and background process termination on the intended phones. Test on an actual iQOO device before the event. The automated run covers a single Android emulator configuration.
- Draft recovery stores one live draft locally. Clearing storage or uninstalling can erase the ledger. A production pilot needs a recovery and retention plan, authenticated merchant separation for remote services, and release signing.
- Independent offline devices can temporarily disagree. The sync test checks that a rejected confirmation returns to pending after reconciliation. The cash repayment flow supports full settlement of a credit bill. Partial repayments remain outside this build.
