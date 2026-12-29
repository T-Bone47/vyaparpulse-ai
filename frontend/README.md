# Vigil frontend

Use Node.js 24 or 26 with npm. From this directory run

```powershell
npm ci
npm run dev -- --host 127.0.0.1 --port 5417
```

Open [the local app](http://127.0.0.1:5417). The development and production scripts copy the English Tesseract data, worker and WebAssembly from npm dependencies into the ignored `public/ocr` directory. Android uses ML Kit. For the demo see [the project guide](../README.md).

## Optional services

Leave both variables unset for device-only use. For local development, start the [ledger](../teammate-backend/README.md) and [voice server](../voice-agent/backend/README.md), then add the desired entries to `.env.local` and restart Vite.

```dotenv
VITE_BACKEND_URL=http://127.0.0.1:8000
VITE_VOICE_URL=http://127.0.0.1:8203
```

Vite embeds these settings during builds. Remove local overrides when building the standalone demo. The ledger uses a single default merchant. Sales and confirmation metadata created with sync enabled wait locally for retry when disconnected. Voice mode can stream microphone audio to the configured service. Use the updated service with the read-only `/ws/draft` and `/api/voice/draft` routes. The standalone console still writes to its own store. Use test records only.

## Standalone regression run

With Chrome installed and service URLs unset, run the following in this directory.
This lints, runs the engine and payment tests, builds the app, and tests the
production bundle in fresh browser contexts. The preview server shuts down at
the end of the run. Use an isolated test environment as the scripts enter
synthetic sales.

```powershell
$env:CHROME_CHANNEL = 'chrome'
npm run qa
```

## Individual checks

Run these in a second terminal from this directory. Use installed Google Chrome as shown, or install the Playwright Chromium binary and omit the channel setting.

```powershell
npm run lint
npm test
npm run build
$env:CHROME_CHANNEL = 'chrome'
npm run test:counter
npm run test:shop
```

The browser walkthrough uses a fresh profile. Set `VIGIL_URL` to override the Vite address and `VIGIL_CAPTURES` to save screenshots. To exercise sync conflicts, start a **fresh disposable** ledger with a new SQLite file and use the Vite development server. The test uses fixed synthetic payment references.

```powershell
$env:BACKEND_URL = 'http://127.0.0.1:8000'
node sync-smoke.mjs
```

With both services running, `node integration_test.ts` exercises the voice and ledger clients. It and the [service checks](../tests/e2e_qa.py) write test records. Use disposable databases.

The original Vite template came from [Magic Patterns](https://www.magicpatterns.com/c/9m73wqv7h9hrylvk23cdq3).
