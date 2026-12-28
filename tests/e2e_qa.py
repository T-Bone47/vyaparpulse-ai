"""
Vigil E2E QA Test Script
===========================
Covers: Backend API, Voice Agent, Extractor, Duplicate Protection, 
Payments, Seed Idempotency, Edge Cases.
"""
import urllib.request
import json
import sys
import os
from datetime import datetime, timezone
from hashlib import sha256
from uuid import uuid4

BASE_8000 = os.environ.get("VIGIL_LEDGER_URL", "http://127.0.0.1:8000")
BASE_8203 = os.environ.get("VIGIL_VOICE_URL", "http://127.0.0.1:8203")
MERCHANT = "qa_" + uuid4().hex

passed = 0
failed = 0
blocked = 0
results = []

def req(method, url, body=None, expect_status=None):
    """Low-level HTTP helper."""
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    if data:
        r.add_header("Content-Type", "application/json")
    try:
        resp = urllib.request.urlopen(r, timeout=60)
        return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        body_text = e.read().decode() if e.fp else ""
        try:
            return e.code, json.loads(body_text)
        except:
            return e.code, {"raw": body_text}
    except Exception as e:
        return 0, {"error": str(e)}

def test(name, condition, detail=""):
    global passed, failed
    status = "PASS" if condition else "FAIL"
    if condition:
        passed += 1
    else:
        failed += 1
    results.append((name, status, detail))
    icon = "OK" if condition else "XX"
    print(f"  [{icon}] {name}" + (f" -- {detail}" if detail else ""))

def section(title):
    print(f"\n{'='*60}")
    print(f"  {title}")
    print(f"{'='*60}")

# ============================================================
# 1. BACKEND 8000 HEALTH
# ============================================================
section("1. TEAMMATE-BACKEND :8000")

code, body = req("GET", f"{BASE_8000}/transactions?merchant_id={MERCHANT}")
test("GET /transactions returns 200", code == 200, f"status={code}")
test("Transactions is a list", isinstance(body, list), f"type={type(body).__name__}")
initial_txn_count = len(body) if isinstance(body, list) else 0
test(f"Initial transaction count recorded: {initial_txn_count}", True)

code, body = req("GET", f"{BASE_8000}/transactions/today")
test("GET /transactions/today returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/transactions/pending")
test("GET /transactions/pending returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/transactions/insights")
test("GET /transactions/insights returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/payments")
test("GET /payments returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/saksham/products?merchant_id={MERCHANT}")
test("GET /saksham/products returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/saksham/inventory")
test("GET /saksham/inventory returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/saksham/invoices")
test("GET /saksham/invoices returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/saksham/prices")
test("GET /saksham/prices returns 200", code == 200)

code, body = req("GET", f"{BASE_8000}/saksham/memory")
test("GET /saksham/memory returns 200", code == 200)

# ============================================================
# 2. VOICE AGENT :8203 HEALTH
# ============================================================
section("2. VOICE-AGENT :8203")

code, body = req("GET", f"{BASE_8203}/health")
test("GET /health returns 200", code == 200)
test("Vosk model ready", body.get("speech", {}).get("ready") == True, f"ready={body.get('speech',{}).get('ready')}")
test("No speech error", body.get("speech", {}).get("error") is None)

code, body = req("GET", f"{BASE_8203}/api/status")
test("GET /api/status returns 200", code == 200)

code, body = req("GET", f"{BASE_8203}/api/products")
test("GET /api/products returns 200", code == 200)

# ============================================================
# 3. BACKEND EDGE CASES
# ============================================================
section("3. BACKEND EDGE CASES")

# Invalid transaction ID
code, body = req("GET", f"{BASE_8000}/transactions/nonexistent-id-12345")
test("GET /transactions/<invalid_id> returns 404", code == 404)

# Create transaction with missing fields
code, body = req("POST", f"{BASE_8000}/transactions", {})
test("POST /transactions with empty body returns 422", code == 422)

# Create transaction with wrong types
code, body = req("POST", f"{BASE_8000}/transactions", {"item": 123, "amount": "abc"})
test("POST /transactions with wrong types returns 422", code == 422)

# ============================================================
# 4. EXTRACTOR / VOICE TEXT PIPELINE
# ============================================================
section("4. VOICE EXTRACTOR TESTS")

# Valid inputs
for text, expect_item, expect_qty, expect_amt in [
    ("two samosas", "Samosa", 2, 50.0),
    ("two samosas for 100", "Samosa", 2, 100.0),
    ("sell 2 kg tea for 600", "Tea", 2, 600.0),
]:
    code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": text, "confidence": 1.0})
    txn = body.get("transaction") or {}
    test(
        f"Text '{text}' -> accepted",
        body.get("accepted") == True,
        f"accepted={body.get('accepted')}"
    )
    test(
        f"  -> item={expect_item}",
        txn.get("item") == expect_item,
        f"got={txn.get('item')}"
    )
    test(
        f"  -> qty={expect_qty}",
        txn.get("quantity") == expect_qty,
        f"got={txn.get('quantity')}"
    )
    test(
        f"  -> amount={expect_amt}",
        txn.get("amount") == expect_amt,
        f"got={txn.get('amount')}"
    )

# Edge: empty transcript
code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": "", "confidence": 1.0})
test("Empty text -> not accepted", body.get("accepted") == False)
test("Empty text -> no transaction", body.get("transaction") is None)

# Edge: garbage text
code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": "asdfghjkl qwerty", "confidence": 1.0})
test("Garbage text -> not accepted", body.get("accepted") == False)

# Edge: unknown product
code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": "two elephants for 500", "confidence": 1.0})
test("Unknown product -> handled gracefully", code == 200, f"accepted={body.get('accepted')}")

# Edge: missing quantity
code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": "samosa for 100", "confidence": 1.0})
test("Missing quantity -> handled", code == 200)

# Edge: only number
code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": "500", "confidence": 1.0})
test("Just a number -> handled gracefully", code == 200)

# ============================================================
# 5. TRANSACTION CREATE + DUPLICATE PROTECTION
# ============================================================
section("5. TRANSACTION CREATE + DUPLICATE PROTECTION (Backend :8000)")

# Create a valid transaction
txn_payload = {
    "merchant_id": MERCHANT,
    "item": "TestItem_QA",
    "quantity": 1,
    "amount": 999.0,
    "customer_name": "QA_Test"
}
code, body = req("POST", f"{BASE_8000}/transactions", txn_payload)
test("POST /transactions valid -> 200/201", code in (200, 201), f"status={code}")
created_id = body.get("transaction_id", "")
test("Transaction has ID", len(created_id) > 0, f"id={created_id}")

# Read it back
code2, body2 = req("GET", f"{BASE_8000}/transactions/{created_id}?merchant_id={MERCHANT}")
test("GET created transaction -> 200", code2 == 200)
test("Read-back matches amount", body2.get("amount") == 999.0)

# Count after create
code, all_txns = req("GET", f"{BASE_8000}/transactions?merchant_id={MERCHANT}")
new_count = len(all_txns) if isinstance(all_txns, list) else 0
test(f"Count after create: {new_count} (was {initial_txn_count})", new_count == initial_txn_count + 1)

# Submit the SAME payload again (not same UUID — new row expected since backend generates IDs)
code3, body3 = req("POST", f"{BASE_8000}/transactions", txn_payload)
test("Second POST also succeeds (backend generates new ID)", code3 in (200, 201))
second_id = body3.get("transaction_id", "")
test("Second transaction has DIFFERENT ID", second_id != created_id, f"id1={created_id}, id2={second_id}")

# ============================================================
# 6. PAYMENT DUPLICATE PROTECTION
# ============================================================
section("6. PAYMENT DUPLICATE PROTECTION")

def confirmation(txn_id, amount, kind="alert"):
    return {
        "merchant_id": MERCHANT,
        "transaction_id": txn_id,
        "amount": amount,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "kind": kind,
        "evidence_id": sha256(uuid4().bytes).hexdigest(),
    }


settle_url = f"{BASE_8000}/payments/settle"
pay_payload = confirmation(created_id, 999)
code, body = req("POST", settle_url, pay_payload)
test("First confirmation -> 200", code == 200)
first_pay_id = body.get("payment", {}).get("payment_id", "")
test("Payment ID present", bool(first_pay_id))
test("Correct same-amount bill confirmed", body.get("matched_transaction", {}).get("transaction_id") == created_id)
code2, body2 = req("POST", settle_url, pay_payload)
test("Duplicate confirmation -> 200", code2 == 200)
test("Duplicate returns same payment ID", body2.get("payment", {}).get("payment_id") == first_pay_id)
test("Duplicate reported", "duplicate" in body2.get("message", "").lower())
code, _ = req("POST", settle_url, {**pay_payload, "transaction_id": second_id})
test("Reused evidence rejected", code == 409)
code, other = req("GET", f"{BASE_8000}/transactions/{second_id}?merchant_id={MERCHANT}")
test("Other same-amount bill remains pending", other.get("status") == "PENDING")

# ============================================================
# 7. SEED IDEMPOTENCY
# ============================================================
section("7. SEED IDEMPOTENCY")

code, body = req("POST", f"{BASE_8000}/saksham/seed?merchant_id={MERCHANT}")
test("First seed call -> 200", code == 200)
first_created = body.get("created_products", -1)

# Count products
code, products = req("GET", f"{BASE_8000}/saksham/products?merchant_id={MERCHANT}")
product_count_after_first = len(products) if isinstance(products, list) else 0

# Seed again
code, body2 = req("POST", f"{BASE_8000}/saksham/seed?merchant_id={MERCHANT}")
test("Second seed call -> 200", code == 200)
second_created = body2.get("created_products", -1)

code, products2 = req("GET", f"{BASE_8000}/saksham/products?merchant_id={MERCHANT}")
product_count_after_second = len(products2) if isinstance(products2, list) else 0
test(
    "Seed is idempotent (no product duplication)",
    product_count_after_second == product_count_after_first,
    f"first={product_count_after_first}, second={product_count_after_second}"
)

# ============================================================
# 8. PAYMENT MATCHING
# ============================================================
section("8. PAYMENT MATCHING")

# Create a PENDING transaction to match against
match_payload = {
    "merchant_id": MERCHANT,
    "item": "MatchTest",
    "quantity": 1,
    "amount": 777.0,
    "customer_name": "MatchCustomer"
}
code, txn = req("POST", f"{BASE_8000}/transactions", match_payload)
test("Create pending transaction for matching -> 200/201", code in (200, 201))
match_txn_id = txn.get("transaction_id", "")

for direction in ("CREDIT", "DEBIT"):
    code, _ = req("POST", f"{BASE_8000}/payments", {"type": direction, "amount": 777})
    test(f"Legacy {direction} cannot settle by amount", code == 410)
code, _ = req("POST", settle_url, confirmation(match_txn_id, 0.01))
test("Wrong amount rejected", code == 409)
code, result = req("POST", settle_url, confirmation(match_txn_id, 777, "manual"))
test("Manual confirmation on selected bill", code == 200)
test("Selected bill marked paid", result.get("matched_transaction", {}).get("status") == "PAID")
code, _ = req("POST", settle_url, confirmation(match_txn_id, 777))
test("Already paid bill cannot be settled again", code == 409)
code, _ = req("POST", f"{BASE_8203}/api/payments/match", {"direction": "CREDIT", "amount": 777})
test("Voice service cannot match by amount", code == 410)

# ============================================================
# 9. RAW PAYMENT MESSAGE PARSING
# ============================================================
section("9. RAW PAYMENT SUBMISSION RETIRED")

raw_pay = {
    "message": "₹500 received from Raju via UPI ref 123456789",
    "sender": "ICICI-UPI"
}
code, body = req("POST", f"{BASE_8000}/payments/raw", raw_pay)
test("POST /payments/raw -> 410", code == 410)

# Garbage message
raw_garbage = {
    "message": "Your OTP is 482910",
    "sender": "BANK"
}
code, body2 = req("POST", f"{BASE_8000}/payments/raw", raw_garbage)
test("Unrelated SMS rejected", code == 410)
test("Garbage SMS -> not matched", body2.get("matched_transaction") is None)

# ============================================================
# 10. VOICE AGENT EDGE CASES
# ============================================================
section("10. VOICE AGENT EDGE CASES")

# Missing body
code, body = req("POST", f"{BASE_8203}/api/voice/text", {})
test("POST /api/voice/text empty body -> 422", code == 422)

# Very long text
long_text = "samosa " * 500
code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": long_text, "confidence": 1.0})
test("Very long text -> no crash", code in (200, 422, 400))

# Negative confidence
code, body = req("POST", f"{BASE_8203}/api/voice/text", {"text": "two samosas", "confidence": -1.0})
test("Negative confidence -> handled", code in (200, 422))

# ============================================================
# SUMMARY
# ============================================================
section("SUMMARY")
print(f"\n  PASSED: {passed}")
print(f"  FAILED: {failed}")
print(f"  BLOCKED: {blocked}")
print(f"  TOTAL: {passed + failed + blocked}")
print()

if failed > 0:
    print("  FAILED TESTS:")
    for name, status, detail in results:
        if status == "FAIL":
            print(f"    XX {name} — {detail}")
    print()

sys.exit(0 if failed == 0 else 1)
