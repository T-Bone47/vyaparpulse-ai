# vigil. 1.5.1 • Branding update

The [debug APK](../app-debug.apk) uses the trailing dot on the home screen, browser title, Android label and launcher icon. Version code 7 retains the package `com.vigil.merchant`. The verified SHA-256 digest is
`6065e478ea3b562cbea61581be1dc5f49bd6ce4ac8e90acd10b2d59e850b2083`.

Frontend lint, tests, production build and the browser shop walkthrough passed, including a new assertion for the wordmark. The Android build, JVM tests, Android lint, v2 signature verification and packaged label check passed. The 1.5 emulator results below apply to that earlier build.

# Vigil 1.5 • Incoming UPI checks

The [1.5 APK](https://github.com/T-Bone47/vyaparpulse-ai/blob/b525c63df8810810cde18ac3a05f2b6475a82258/app-debug.apk) is version 1.5, code 6, package `com.vigil.merchant`, 51,835,607 bytes. SHA-256 digest
`7dd94a76ca96a278f0b93214d91a973022ed00c7166bdcf42aa82d23232e9eab`.

## Verified on this build

| Area | Result |
| --- | --- |
| Packaging | Verified v2 signature with the same certificate as 1.4. All eight non-browser-OCR web assets matched the production build byte for byte. No READ_SMS or RECEIVE_SMS in the packaged manifest. Android lint found no issues. |
| Android 15 emulator | 11 passed, zero skipped, including one template. No active network. Real WebView, offline OCR of generated receipts, delayed matching, unsupported notifications, manual review of a shared bill, observation mode, request warnings, voice callback, Saksham, repayment, replay and navigation. |
| Upgrade | Installed the prior 1.4 artifact over the disposable emulator’s test installation, then installed the delivered 1.5 APK with data retained. Cold launch succeeded and the existing synthetic ledger was visible. |
| JVM | 17 passed including one template. Synthetic sender and amount examples for all five banks, conflicting amounts, timestamps, status, network, numeric sender, reversal and repost checks. |
| Frontend | ESLint, TypeScript and production build passed. 26 Node tests, 96 economic checks and the live economics script passed. Vite warned that the main JavaScript chunk was 574 kB before gzip. |
| Browser | 16 production Chromium scenarios and the separate shop walkthrough passed. Playwright connected to a separately launched Chromium process. Includes voice error handling, Saksham stock calculations, OCR, pending bills, duplicate prevention across reload and local pilot counts. |

The regression tests cover “has not been credited”, non-UPI transfers with a UTR, a payee address ending in @upi without explicit UPI wording, a beneficiary update, a display name without a sender URI, conflicting amounts and a reversal that outlives the initial alert. A detected reversal prevents matching in the active window. There is no automatic reversal of an earlier ledger settlement.

## Privacy and field limits

After instrumentation, a targeted scan found no sample sender, reference or raw payment markers in 1,204 app-UID log lines or 68 private app files on the disposable emulator. The scan included two fixed synthetic references, AD-SBIUPI-T, the sample credit phrase, receipt patterns and the billing payload prefix. Other identifiers may persist as ledger data. This check cannot establish forensic deletion, network behavior on a connected device or removal of copies in other apps.

The delayed-alert test passed a constructed MessagingStyle notification to extraction. Actual Android delivery from the banks, carriers, default messaging apps and dual-SIM phones remains unverified. Voice results were supplied to the speech callback. Recognition with a live microphone remains device-dependent. The 11 allowed headers were checked against the [June 2020 TRAI list](https://www.trai.gov.in/sites/default/files/2024-09/List_SMS_Headers_16062020_0.pdf), pages 90, 200, 213, 253 and 374–377. Current [registry verification](https://smsheader.trai.gov.in/loginpage) remains open.

Use the [pilot and partner checklist](PILOT_AND_PARTNERS.md) before field testing. A notification match is supporting evidence. Verify the receiving account and actual credit independently.

# Vigil 1.4 • Voice billing and Saksham

The [1.4 debug APK](https://github.com/T-Bone47/vyaparpulse-ai/blob/f8717d44461faa71398af7b78018e4ff018a0e38/app-debug.apk) has version code 5 and a verified v2 signature. The eight production web assets matched byte for byte. SHA-256 digest
`1ea2b588a9bfa3717b8958c5943a46bd891875d53e6fda50cc9a5e2f517a5573`.

## What the tests covered

- Android 15 in airplane mode passed all nine instrumentation tests, including one template. The voice test supplied a controlled result to Android’s speech intent and exercised the Capacitor callback, WebView, sale confirmation, Saksham and ledger. “Sold two teas to Anita at fifteen rupees each” produced ₹30. Android lint found no issues. All 11 JVM tests passed, including one template.
- The production bundle passed 15 browser scenarios and the separate shop walkthrough. On this Windows machine, Edge had intermittent click timeouts and Chromium stalled on shutdown after reporting results. We used a separate Playwright Chromium process to verify the browser suites with the same test cases and timeouts.
- The browser supplied controlled speech events. Tests covered stopping mid-sentence, missing microphone permission, stale results after typing, cancellation, manual fallback, multiple items, a unit mismatch and the difference between a draft and a confirmed sale. No microphone was accessed in these tests.
- The shop test recorded a 3 kg rice purchase at ₹50 per kg and a 2 kg sale for ₹120.50. After a reload, Saksham showed 1 kg remaining, a 17 kg suggestion at ₹850 and a comparison of 8 kg at ₹400 with 4.5 days of estimated coverage. The evidence screen opened. The estimate relies on one day of sales in this fixture.
- ESLint, TypeScript, 96 economics checks, the live economics script and 19 Node tests passed. These include the six Saksham shortcuts with sample and empty shops. The 562 KB JavaScript bundle exceeds Vite’s 500 KB warning threshold.
- The isolated services passed 104 voice tests, 16 ledger tests, 67 ML tests, 70 API checks and the TypeScript HTTP integration covering voice preview, bill creation, readback, insights and settlement. The Python suites reported dependency deprecation warnings.

## Speech coverage and limits

The default APK asks the Android speech provider for English (India) with an offline preference. The provider controls microphone pickup and may use the network. The Sell microphone in the demo shop replays sample data. Test actual speech in **My shop**. Saksham uses supported question patterns and recorded shop data. Amounts include pending bills when asking for sales.

Optional builds with `VITE_VOICE_URL` require the updated voice service. The app previews through `/ws/draft` or `/api/voice/draft`. The standalone service’s original `/ws/audio` and `/api/voice/text` routes still write to its own ledger. Use isolated data for tests.

Five synthetic English clips from Microsoft Ravi at 16 kHz mono PCM16 went through the optional Vosk Indian English small model with `STT_GRAMMAR=1`, the draft WebSocket and the app parser. Initial runs lost opening quantities and confused tea with notebooks. The final run returned the following drafts with zero writes to the standalone store.

| Spoken input | Reviewed output |
| --- | --- |
| Two samosas for fifty rupees | 2 × Samosa, ₹50 |
| Sold ten notebooks to Rahul for twelve hundred rupees | 10 × Notebook, Rahul, ₹1,200 |
| Two cups of tea for twenty rupees | 2 × Tea, ₹20 |
| Cancel | No bill |
| Three notebooks for forty rupees each | 3 × Notebook, ₹120 |

Vosk still transcribed some “for” sounds as “four”. The app checks the interpreted item, quantity and amount before presenting a single remote line. Always review the displayed transcript and bill. Five synthetic clips cannot establish real-world accuracy.

## Before a live demonstration

On the intended phone, run the [voice walkthrough](../README.md#voice-billing-and-saksham-in-14) in a disposable shop. Repeat in a noisy room and with airplane mode on. Check cancellation, a denied microphone, accented speech, paise and partial kilograms. Verify that manual entry and typed questions still work. Physical microphone performance, local language coverage and offline speech availability remain unverified.

# Vigil 1.3 • Payment checks and shop screens

[Home](screens/home.png) · [Refund warning](screens/refund.png) · [Call checklist](screens/caller.png) · [Ledger](screens/ledger.png) · [Record sale](screens/sale.png) · [Insights](screens/insights.png)

The Android debug APK uses version code 4 and a verified v2 signature. All eight production assets matched the files inside the APK. Its SHA-256 digest is
`fc28600a8d695e7601174d87d103680787c96e2baf79f67919eef825081c8736`.

- TypeScript, ESLint, the economics tests and 11 payment and fraud tests passed. The main JavaScript bundle was 561 KB before compression, above the Vite warning threshold.
- All 12 browser scenarios and the separate shop walkthrough passed in Edge against the production bundle. Checks include maintaining the tapped row's position, returning to the reasons from the sticky header, distinguishing payment direction at 320 px with 125% text, and keeping the collection bar empty when no payments are due.
- Android lint found no issues. All 11 JVM tests passed, including one template.

## Readability and touch

The browser tests measure the rendered foreground and background, using the [WCAG normal-text contrast threshold](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Measured contrast ratios were 13.13 to 1 for Start check, 7.51 to 1 for New sale, 6.32 to 1 for the stop heading and 6.27 to 1 for the review heading. Each verdict uses [text and an icon alongside colour](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html).

The QR picker and both sample controls measured at least 48 by 48 CSS pixels at 390 px viewport width. We used [Android's touch target guidance](https://developer.android.com/guide/topics/ui/accessibility/apps) as the design reference. These checks cover selected elements. Verify system font scaling, TalkBack, one-handed use and visibility in daylight on physical phones.

## Device observations

Two earlier runs lost the Windows emulator while using software graphics. We changed to host graphics with Vulkan disabled. During development, some synthetic screenshots did not yield a complete reference, time and amount. The app showed an unreadable-image message and left the bill pending. The screenshot test still requires the exact reference. The demo test now waits until the sample shop is visible before navigating to Verify. Test more real, consented screenshot formats before relying on recognition in a pilot.

The final APK passed all eight instrumentation tests offline on the Android 15 emulator in 27.283 seconds, with zero skipped. The suite includes seven app tests and one template. All bank and payment events used synthetic inputs.

---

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
