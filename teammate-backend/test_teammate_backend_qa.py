import os
import tempfile
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from uuid import uuid4
import sys
import unittest
from datetime import datetime, timezone, timedelta
from fastapi.testclient import TestClient

backend_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_dir)
# Never run QA against the developer's working ledger.
temp_db = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = f"sqlite:///{temp_db.name}/qa.db"
from app.main import app as teammate_app
from app.database import Base, engine, SessionLocal
from app import models


def tearDownModule():
    engine.dispose()
    temp_db.cleanup()


def settlement(txn, kind="alert"):
    return {
        "merchant_id": txn["merchant_id"],
        "transaction_id": txn["transaction_id"],
        "amount": txn["amount"],
        "kind": kind,
        "evidence_id": sha256(uuid4().bytes).hexdigest(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }



class TestTeammateBackendQA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        cls.client = TestClient(teammate_app)

    def setUp(self):
        self.db = SessionLocal()

    def tearDown(self):
        self.db.close()

    def test_cash_collection_is_scoped_to_credit_and_retry_safe(self):
        for method in ("upi", "credit"):
            row = self.client.post("/transactions", json={
                "merchant_id":"qa-cash", "transaction_id":str(uuid4()), "customer_name":"Asha",
                "method":method, "items":[{"name":"Tea","qty":0.5,"unitPrice":2.01}], "amount":1.01,
            }).json()
            receipt = settlement(row, "cash")
            res = self.client.post("/payments/settle", json=receipt)
            if method == "upi":
                self.assertEqual(409, res.status_code)
                continue
            self.assertEqual(200, res.status_code)
            self.assertEqual("cash", res.json()["matched_transaction"]["payment_kind"])
            self.assertEqual("CASH", res.json()["payment"]["type"])
            replay = self.client.post("/payments/settle", json=receipt)
            self.assertEqual(res.json()["payment"], replay.json()["payment"])
            self.assertEqual(409, self.client.post("/payments/settle", json=settlement(row, "cash")).status_code)

    def test_01_backend_health(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "ok")

    def test_02_create_transaction_and_idempotency(self):
        txn_id = "test-uuid-idemp-1"
        payload = {
            "transaction_id": txn_id,
            "merchant_id": "merchant_test",
            "customer_name": "Ramesh",
            "item": "Tea",
            "quantity": 2,
            "amount": 50.0
        }
        # First submission
        res1 = self.client.post("/transactions", json=payload)
        self.assertEqual(res1.status_code, 200)
        data1 = res1.json()
        self.assertEqual(data1["transaction_id"], txn_id)
        self.assertEqual(data1["item"], "Tea")
        self.assertEqual(data1["amount"], 50.0)

        # Duplicate submission with SAME UUID
        res2 = self.client.post("/transactions", json=payload)
        self.assertEqual(res2.status_code, 200)
        data2 = res2.json()
        self.assertEqual(data2["transaction_id"], txn_id)

        # Verify DB only has 1 record for this UUID
        count = self.db.query(models.Transaction).filter_by(transaction_id=txn_id).count()
        self.assertEqual(count, 1, "Duplicate submission must NOT create duplicate DB rows")

    def test_03_transaction_validation_errors(self):
        # Missing required item
        res = self.client.post("/transactions", json={"amount": 50.0})
        self.assertEqual(res.status_code, 422)

        # Zero or negative amount
        res = self.client.post("/transactions", json={"item": "Tea", "amount": 0})
        self.assertEqual(res.status_code, 422)

        res = self.client.post("/transactions", json={"item": "Tea", "amount": -10.0})
        self.assertEqual(res.status_code, 422)

    def test_04_list_and_filter_transactions(self):
        res = self.client.get("/transactions?merchant_id=merchant_test")
        self.assertEqual(res.status_code, 200)
        self.assertIsInstance(res.json(), list)

        res_pending = self.client.get("/transactions/pending?merchant_id=merchant_test")
        self.assertEqual(res_pending.status_code, 200)

        res_stale = self.client.get("/transactions/pending/stale?merchant_id=merchant_test")
        self.assertEqual(res_stale.status_code, 200)

        res_today = self.client.get("/transactions/today?merchant_id=merchant_test")
        self.assertEqual(res_today.status_code, 200)
        self.assertIn("total_transactions", res_today.json())

        res_insights = self.client.get("/transactions/insights?merchant_id=merchant_test&days=7")
        self.assertEqual(res_insights.status_code, 200)
        self.assertIn("collection_rate", res_insights.json())

    def test_05_get_single_transaction(self):
        # Non-existent
        res = self.client.get("/transactions/non_existent_99999")
        self.assertEqual(res.status_code, 404)

    def bill(self, **overrides):
        payload = {"merchant_id": "shop", "item": "Tea", "amount": 40, **overrides}
        response = self.client.post("/transactions", json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def settle(self, payload, status=200):
        response = self.client.post("/payments/settle", json=payload)
        self.assertEqual(response.status_code, status, response.text)
        return response.json()

    def test_06_exact_bill_and_duplicate(self):
        first, second = self.bill(), self.bill()
        payload = settlement(second)
        result = self.settle(payload)
        self.assertEqual(result["matched_transaction"]["transaction_id"], second["transaction_id"])
        self.assertEqual(result["matched_transaction"]["status"], "PAID")
        self.assertEqual(result["matched_transaction"]["payment_kind"], "alert")
        self.assertTrue(result["payment"]["matched"])
        self.assertEqual(result["payment"]["evidence_id"], payload["evidence_id"])
        self.assertEqual(self.settle(payload)["payment"], result["payment"])
        self.settle({**payload, "transaction_id": first["transaction_id"]}, 409)
        self.settle({**payload, "kind": "manual"}, 409)
        self.settle(settlement(second), 409)
        unpaid = self.client.get("/transactions/pending?merchant_id=shop").json()
        self.assertIn(first["transaction_id"], [t["transaction_id"] for t in unpaid])

    def test_07_legacy_routes_and_raw_data_rejected(self):
        txn = self.bill(merchant_id="privacy")
        for endpoint, payload in [
            ("/payments", {"type": "CREDIT", "amount": 40}),
            ("/payments", {"type": "DEBIT", "amount": 40}),
            ("/payments/raw", {"message": "Rs.40 received via UPI Ref 888777666555"}),
        ]:
            self.assertEqual(self.client.post(endpoint, json=payload).status_code, 410)
        bypass = self.client.patch("/payments/old/match", json={"transaction_id": txn["transaction_id"]})
        self.assertEqual(bypass.status_code, 410)
        for field in ["raw_message", "reference", "sender", "type"]:
            error = self.settle({**settlement(txn), field: "private"}, 422)
            self.assertNotIn("private", str(error))
        self.assertEqual(self.client.get("/payments?merchant_id=privacy").json(), [])
        result = self.settle(settlement(txn))
        self.assertNotIn("raw_message", result["payment"])
        self.assertNotIn("reference", result["payment"])

    def test_08_validation_and_manual_confirmation(self):
        now = datetime.now(timezone.utc)
        old = (now - timedelta(days=2)).isoformat()
        txn = self.bill(created_at=old)
        payload = settlement(txn)
        for field, value, status in [
            ("evidence_id", "abc", 422), ("amount", 0, 422), ("amount", -1, 422),
            ("amount", 40.001, 422), ("amount", 39.99, 409), ("merchant_id", "another", 404),
            ("transaction_id", "unknown", 404), ("kind", "cash", 409), ("kind", "unknown", 422),
        ]:
            self.settle({**payload, field: value}, status)
        self.settle(payload, 409)  # alert too far from bill
        self.settle({**payload, "timestamp": old})  # delayed upload is valid
        credit = self.bill(method="credit", created_at=old)
        self.settle({**settlement(credit), "timestamp": old}, 409)
        self.settle(settlement(credit, "manual"))
        future = (now + timedelta(days=1)).isoformat()
        self.settle({**settlement(self.bill(), "manual"), "timestamp": future}, 409)

    def test_multi_item_cash_summary_and_ml(self):
        items = [{"name": "Tea", "qty": 2, "unitPrice": 10},
                 {"name": "Rice", "qty": 0.5, "unitPrice": 60}]
        local_time = datetime.now(timezone(timedelta(hours=5, minutes=30)))
        txn = self.bill(items=items, method="cash", amount=50, merchant_id="cash", created_at=local_time.isoformat())
        self.assertEqual(txn["items"], items)
        self.assertEqual(txn["paid_at"], txn["created_at"])
        self.assertEqual(datetime.fromisoformat(txn["paid_at"]), local_time)
        self.assertEqual(txn["payment_kind"], "cash")
        self.assertEqual(txn["status"], "PAID")
        self.settle(settlement(txn), 409)
        summary = self.client.get("/transactions/today?merchant_id=cash").json()
        self.assertEqual(summary["total_transactions"], 1)
        self.assertEqual(summary["total_paid_amount"], 50)
        insights = self.client.get("/transactions/insights?merchant_id=cash").json()
        self.assertEqual(insights["top_product"], "Rice")
        self.assertEqual(insights["daily_revenue"][-1]["revenue"], 50)
        ml = self.client.get("/transactions/intelligence/ml2?merchant_id=cash").json()
        self.assertEqual(ml["status"], "success")
        self.assertEqual(ml["insights"]["product_demand"], {"Tea": 2, "Rice": 0.5})
        self.assertEqual(ml["health"]["payment_collection_rate"], 1)

    def test_fractional_unit_rates_and_per_line_rounding(self):
        txn = self.bill(quantity=3, amount=100)
        payload = {"transaction_id": txn["transaction_id"], "merchant_id": "shop", "amount": 100,
                   "items": [{"name": "Tea", "qty": 3, "unitPrice": 100 / 3}]}
        result = self.client.post("/transactions", json=payload)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["transaction_id"], txn["transaction_id"])
        items = [{"name": "Rice", "qty": 0.5, "unitPrice": 0.25},
                 {"name": "Tea", "qty": 0.5, "unitPrice": 0.25}]
        self.assertEqual(self.bill(items=items, amount=0.26)["amount"], 0.26)

    def test_forecast_with_sales_and_payments(self):
        today = datetime.now(timezone.utc)
        for days_ago in range(8):
            created = today - timedelta(days=days_ago)
            txn = self.bill(merchant_id="forecast", created_at=created.isoformat())
            self.settle({**settlement(txn), "timestamp": created.isoformat()})
        result = self.client.get("/transactions/intelligence/ml2?merchant_id=forecast").json()
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["health"]["payment_collection_rate"], 1)
        self.assertGreater(result["forecast"]["next_7_days_revenue"], 0)

    def test_invalid_bills_and_id_conflicts(self):
        line = {"name": "Tea", "qty": 2, "unitPrice": 20}
        for override in [{"items": []}, {"quantity": 0}, {"amount": 2.001},
                         {"items": [line], "amount": 41}, {"method": "whatever"},
                         {"items": [{**line, "qty": -1}]}, {"items": [{**line, "name": " "}]}]:
            payload = {"item": "Tea", "amount": 40, **override}
            self.assertEqual(self.client.post("/transactions", json=payload).status_code, 422)
        txn = self.bill(transaction_id="immutable")
        for override in [{"amount": 42}, {"merchant_id": "elsewhere"}, {"method": "cash"}]:
            payload = {"transaction_id": txn["transaction_id"], "merchant_id": "shop",
                       "item": "Tea", "amount": 40, **override}
            self.assertEqual(self.client.post("/transactions", json=payload).status_code, 409)

    def test_concurrent_confirmation_is_atomic(self):
        for mode in ("repeat", "different_bill", "different_evidence"):
            txn = self.bill(merchant_id=mode)
            left = settlement(txn)
            right = left.copy()
            if mode == "different_bill":
                right["transaction_id"] = self.bill(merchant_id=mode)["transaction_id"]
            elif mode == "different_evidence":
                right = settlement(txn)
            with ThreadPoolExecutor(max_workers=2) as group:
                results = list(group.map(lambda p: self.client.post("/payments/settle", json=p), [left, right]))
            expected = [200, 200] if mode == "repeat" else [200, 409]
            self.assertEqual(sorted(r.status_code for r in results), expected)
            self.assertEqual(len(self.client.get(f"/payments?merchant_id={mode}").json()), 1)

    def test_09_saksham_products_inventory_invoices(self):
        # Create product
        prod_res = self.client.post("/saksham/products", json={
            "merchant_id": "merchant_saksham",
            "name": "Basmati Rice",
            "unit": "kg",
            "selling_price": 120.0,
            "purchase_price_new": 95.0,
            "margin_new": 20.8
        })
        self.assertEqual(prod_res.status_code, 200)
        prod_id = prod_res.json()["product_id"]

        # Record inventory
        inv_res = self.client.post("/saksham/inventory", json={
            "merchant_id": "merchant_saksham",
            "product_id": prod_id,
            "quantity": 25.0,
            "source": "manual"
        })
        self.assertEqual(inv_res.status_code, 200)

        # Record inventory for non-existent product -> 404
        inv_err = self.client.post("/saksham/inventory", json={
            "merchant_id": "merchant_saksham",
            "product_id": "invalid_id_999",
            "quantity": 10.0
        })
        self.assertEqual(inv_err.status_code, 404)

        # Create Invoice
        inv_res = self.client.post("/saksham/invoices", json={
            "merchant_id": "merchant_saksham",
            "supplier_name": "Agro Suppliers",
            "invoice_number": "INV-2026-001",
            "invoice_date": "2026-09-08",
            "line_items": [
                {
                    "product_name": "Basmati Rice",
                    "quantity": 50.0,
                    "unit": "kg",
                    "unit_price": 98.0,
                    "total_amount": 4900.0,
                    "product_id": prod_id
                }
            ]
        })
        self.assertEqual(inv_res.status_code, 200)

        # Verify price history was populated
        prices_res = self.client.get(f"/saksham/prices?merchant_id=merchant_saksham&product_id={prod_id}")
        self.assertEqual(prices_res.status_code, 200)
        self.assertTrue(len(prices_res.json()) >= 1)

        # Verify Economic Memory
        mem_res = self.client.get("/saksham/memory?merchant_id=merchant_saksham")
        self.assertEqual(mem_res.status_code, 200)
        self.assertIn("products", mem_res.json())

    def test_10_seed_determinism(self):
        # Call seed once
        res1 = self.client.post("/saksham/seed?merchant_id=merchant_seed_test")
        self.assertEqual(res1.status_code, 200)

        # Count records
        prods1 = len(self.client.get("/saksham/products?merchant_id=merchant_seed_test").json())
        invs1 = len(self.client.get("/saksham/inventory?merchant_id=merchant_seed_test").json())
        invoices1 = len(self.client.get("/saksham/invoices?merchant_id=merchant_seed_test").json())

        # Call seed a SECOND time
        res2 = self.client.post("/saksham/seed?merchant_id=merchant_seed_test")
        self.assertEqual(res2.status_code, 200)

        # Count records again
        prods2 = len(self.client.get("/saksham/products?merchant_id=merchant_seed_test").json())
        invs2 = len(self.client.get("/saksham/inventory?merchant_id=merchant_seed_test").json())
        invoices2 = len(self.client.get("/saksham/invoices?merchant_id=merchant_seed_test").json())

        self.assertEqual(prods1, prods2, "Repeated seeding must NOT duplicate products")
        self.assertEqual(invs1, invs2, "Repeated seeding must NOT duplicate inventory")
        self.assertEqual(invoices1, invoices2, "Repeated seeding must NOT duplicate invoices")


if __name__ == "__main__":
    unittest.main(verbosity=2)
