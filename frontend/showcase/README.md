# Public prototype

[Open the public page](https://vigil-upi.vercel.app/). The live shop runs the React app in a separate Vite mode under `/demo`. It uses sample records in a dedicated browser ledger. Exit demo returns to the project page. Reset demo restores the sample bills. The Android build and the normal browser build continue to use their own entry points.

## Reproduce the static site

Run the following from `frontend` after installing dependencies. Keep the two approved media files outside the Git history. For this release you can use the originals or retrieve the deployed copies. The build verifies SHA-256 digests for the APK and both videos.

```powershell
curl.exe -fL https://vigil-upi.vercel.app/vigil-demo.mp4 -o showcase/original.mp4
curl.exe -fL https://vigil-upi.vercel.app/walkthrough.mp4 -o showcase/walkthrough.mp4
$env:VIGIL_VIDEO = 'showcase/original.mp4'
npm run build:showcase
```

The build produces `showcase/dist` with an HTML landing page, browser shop, local OCR assets, APK, inline 720p video and full HD original. Use that standalone directory as the deployment root. Vercel uses its generated configuration for routing and response headers. Releases are manual. On a release change, review the asset hashes, filename, visible version and test expectations together.

## Smoke test

Run the test from `frontend` with Chrome installed. It opens a clean session, exercises sample data, tests playback and seeking, and verifies the downloaded APK. Set `VIGIL_CAPTURES` to a local folder for screenshots.

```powershell
$env:CHROME_CHANNEL = 'chrome'
$env:VIGIL_URL = 'https://vigil-upi.vercel.app'
node showcase/test.mjs
```
