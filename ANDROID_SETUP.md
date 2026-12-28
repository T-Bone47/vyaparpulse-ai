# Vigil on Android

The root `app-debug.apk` is a debug build for the hackathon. Its application ID is `com.vigil.merchant`. This installs alongside Saksham and starts with its own empty storage. Existing Saksham records are separate.

## Build

Use Node.js 24 or 26, JDK 21, Android SDK Platform 36, Build Tools 35.0.0 and platform-tools. Set `JAVA_HOME` and `ANDROID_HOME` to your installed paths. Run from the repository root in PowerShell.

```powershell
Set-Location frontend
npm ci
npm run build
npx cap sync android
Set-Location android
.\gradlew.bat :app:assembleDebug :app:testDebugUnitTest
```

The output is `frontend/android/app/build/outputs/apk/debug/app-debug.apk`. Rebuild the web assets and sync after frontend changes. To install on a connected test device with USB debugging enabled, run from `frontend/android`

```powershell
adb devices
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## Phone walkthrough

1. Launch Vigil on Android 7 or newer with a current Android System WebView. Use the [demo steps](README.md) first. The demo needs no notification permission.
2. Exit the sample shop. Try a voice sale and review the draft before saving. Speech support depends on the installed recognition service. Try supplier invoice capture and compare the proposed fields against the original.
3. For an optional alert test, open **Verify → Notification settings**. Android notification access is broad. Enable it only on a test device you control. Revoke it in Android settings when done.
4. Record a UPI bill. Use **Choose screenshot** or share an image with Vigil from another app. Check the parsed fields, select the intended bill and run the check. Recheck after a delayed alert. Test both a cold launch and sharing while Vigil is open.
5. Confirm that a wrong reference stays pending. Check the actual bank entry independently. Reusing a confirmed reference for a second bill should fail even after reopening the app.

The listener considers a limited set of bank and payment app packages and registered sender patterns from supported default messaging apps. See [CreditParser](frontend/android/app/src/main/java/com/vyaparpulse/app/CreditParser.java) for the exact list. Notification formatting, redaction and device restrictions can prevent matching. A match provides corroborating evidence only.

## Optional USB development

For locally running test services, configure the [frontend variables](frontend/README.md) before building and forward the relevant ports with `adb reverse tcp:8000 tcp:8000` and `adb reverse tcp:8203 tcp:8203`. The standalone build needs neither service.
