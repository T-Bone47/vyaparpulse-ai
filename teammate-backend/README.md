# Vigil ledger

This FastAPI service stores bills, payment confirmations and the Saksham
catalog. It records what the merchant confirmed locally. It has no bank
connection or merchant authentication. Run it on a trusted development
machine and keep demo data separate from any real business records.

## Run

From `teammate-backend` on Windows with Python 3.12 available through uv, run

```powershell
uv venv --python 3.12 venv
uv pip install --python venv/Scripts/python.exe -r requirements.txt
venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open [the API explorer](http://127.0.0.1:8000/docs). For USB debugging on
Android, run `adb reverse tcp:8000 tcp:8000`. The optional
[voice service](../voice-agent/backend/README.md) uses port 8203.

| Environment variable | Default | Meaning |
|---|---|---|
| DATABASE_URL | sqlite:///./merchant.db | SQLite file, created at startup |
| DEFAULT_MERCHANT_ID | merchant_1 | Used when merchant_id is omitted |
| MATCH_TIME_WINDOW_SECONDS | 900 | Allowed time difference between UPI alert and sale |
| PENDING_ALERT_AFTER_MINUTES | 7 | When a pending sale appears in the stale list |

The service adds missing bill and payment fields to older SQLite ledgers.
It leaves historical data intact. Existing databases from the old SMS demo
may contain sensitive messages or references. Use a fresh database for Vigil.
The current API accepts no payment text or reference and exposes neither.

## One bill per sale

`POST /transactions` accepts a client-generated ID for offline retries.

```json
{
  "transaction_id": "counter-001",
  "merchant_id": "merchant_1",
  "items": [
    {"name": "Tea", "qty": 2, "unitPrice": 10},
    {"name": "Rice", "qty": 0.5, "unitPrice": 60}
  ],
  "method": "upi",
  "amount": 50,
  "created_at": "2026-12-01T09:00:00Z"
}
```

Amounts are in rupees. Each line rounds to whole paise before summing.
The server checks the supplied total. Times use UTC and historical timestamps
without a zone are treated as UTC. Cash creates a paid bill and linked payment
in one commit. UPI and credit start pending. Single-item callers can still
send `item`, `quantity` and `amount` with UPI as the default method.

## Confirm a specific bill

`POST /payments/settle` records a confirmation made on the device.

```json
{
  "transaction_id": "counter-001",
  "merchant_id": "merchant_1",
  "amount": 50,
  "timestamp": "2026-12-01T09:01:00Z",
  "kind": "alert",
  "evidence_id": "abef8db12a1399e30b2d1725aacc6f4c0fba954d3b259e0c02d986a66732d77e"
}
```

Send a stable SHA-256 digest as 64 hexadecimal digits. Each digest can be
used once. Repeating a confirmation returns the original payment and bill.
A different bill using that evidence, a conflicting payment on a closed bill
or an incorrect total returns HTTP 409. A missing bill or merchant mismatch
returns HTTP 404. Invalid fields return HTTP 422.

An alert can settle only a UPI bill within the configured window. The server
compares the original event times so delayed sync works. A manual confirmation
can close an older pending bill after merchant review. For a full cash repayment
against an Udhaar bill, use `kind` equal to `cash` and a random 32-byte receipt ID
encoded as 64 hex digits in `evidence_id`. Reuse that ID on retry. This receipt
has no bank reference. A cash repayment on a UPI bill returns HTTP 409.
The server allows
60 seconds of clock skew for future timestamps. Legacy payment submission,
raw text submission and manual linking return HTTP 410.

## Read and test

- `GET /transactions` and `GET /payments` accept merchant_id, limit and offset.
- `GET /transactions/{id}` accepts merchant_id.
- `GET /transactions/pending` and `GET /transactions/pending/stale` list open bills.
- `GET /transactions/today` and `GET /transactions/insights` report UTC totals.
- `GET /transactions/intelligence/ml2` computes health and product demand.
  Forecasts require a complete feature row and the bundled ML-2 model.
- `/saksham` provides products, stock, supplier invoices, price history and demo seeding.

Run `venv/Scripts/python.exe -m pytest -q` for isolated ledger tests.
For integration tests, start both services with a scratch DATABASE_URL and
voice DATA_DIR, install the Vosk model and run
`venv/Scripts/python.exe ../tests/e2e_qa.py`. Set VIGIL_LEDGER_URL and
VIGIL_VOICE_URL to target different ports.
