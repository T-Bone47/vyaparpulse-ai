import os
import sys
import unittest
from datetime import datetime, timezone, timedelta
from fastapi.testclient import TestClient

backend_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_dir)
from app.main import app as teammate_app
from app.database import Base, engine, SessionLocal
from app import models, crud, schemas


class TestTeammateBackendQA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        cls.client = TestClient(teammate_app)

    def setUp(self):
        self.db = SessionLocal()

    def tearDown(self):
        self.db.close()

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

    def test_06_payments_reconciliation_exact_and_duplicate(self):
        # Create a pending transaction
        txn_id = "test-pay-txn-exact"
        self.client.post("/transactions", json={
            "transaction_id": txn_id,
            "merchant_id": "merchant_test_pay",
            "item": "Samosa",
            "quantity": 2,
            "amount": 40.0
        })

        # Submit structured payment for exact amount
        now = datetime.now(timezone.utc).isoformat()
        pay_payload = {
            "merchant_id": "merchant_test_pay",
            "type": "CREDIT",
            "amount": 40.0,
            "reference": "UPI999888777111",
            "timestamp": now
        }
        res = self.client.post("/payments", json=pay_payload)
        self.assertEqual(res.status_code, 200)
        result = res.json()
        self.assertTrue(result["payment"]["matched"])
        self.assertIsNotNone(result["matched_transaction"])
        self.assertEqual(result["matched_transaction"]["status"], "PAID")

        # Duplicate payment submission with SAME reference
        res_dup = self.client.post("/payments", json=pay_payload)
        self.assertEqual(res_dup.status_code, 200)
        self.assertIn("already processed", res_dup.json()["message"])

    def test_07_payment_raw_sms_matching(self):
        # Create pending txn
        txn_id = "test-raw-sms-exact"
        self.client.post("/transactions", json={
            "transaction_id": txn_id,
            "merchant_id": "merchant_test_sms",
            "item": "Biscuits",
            "quantity": 1,
            "amount": 100.0
        })

        # Submit raw bank SMS
        sms_payload = {
            "merchant_id": "merchant_test_sms",
            "message": "Rs. 100.00 credited to your A/c on 08-09-2026 via UPI Ref 888777666555",
            "sender": "HDFCBK"
        }
        res = self.client.post("/payments/raw", json=sms_payload)
        self.assertEqual(res.status_code, 200)
        result = res.json()
        self.assertTrue(result["payment"]["matched"])

    def test_08_payment_manual_match_and_skip(self):
        # Create unmatched payment
        pay_payload = {
            "merchant_id": "merchant_manual",
            "type": "CREDIT",
            "amount": 75.0,
            "reference": "MANUALREF123"
        }
        res = self.client.post("/payments", json=pay_payload)
        pay_id = res.json()["payment"]["payment_id"]

        # Create pending transaction
        txn_res = self.client.post("/transactions", json={
            "merchant_id": "merchant_manual",
            "item": "Oil",
            "quantity": 1,
            "amount": 75.0
        })
        txn_id = txn_res.json()["transaction_id"]

        # Manual match
        patch_res = self.client.patch(f"/payments/{pay_id}/match", json={"transaction_id": txn_id})
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["matched_transaction"]["status"], "PAID")

        # Try to match again to already paid txn -> 409 Conflict
        patch_err = self.client.patch(f"/payments/{pay_id}/match", json={"transaction_id": txn_id})
        self.assertEqual(patch_err.status_code, 409)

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
