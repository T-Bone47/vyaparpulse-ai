import os
import sys
import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient

backend_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_dir)
from app.api import router as voice_router

app = FastAPI()
app.include_router(voice_router)


class TestVoiceBackendQA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_01_voice_agent_health(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["status"], "ok")

    def test_02_voice_agent_status(self):
        res = self.client.get("/api/status")
        self.assertEqual(res.status_code, 200)
        self.assertIn("products", res.json())

    def test_03_voice_text_extraction(self):
        # Valid utterance 1: "two samosas"
        res1 = self.client.post("/api/voice/text", json={"text": "two samosas", "confidence": 0.95})
        self.assertEqual(res1.status_code, 200)
        d1 = res1.json()
        self.assertTrue(d1["accepted"])
        self.assertEqual(d1["transaction"]["item"], "Samosa")
        self.assertEqual(d1["transaction"]["quantity"], 2)

        # Valid utterance 2: "sell 2 kg tea for 600"
        res2 = self.client.post("/api/voice/text", json={"text": "sell 2 kg tea for 600", "confidence": 0.92})
        self.assertEqual(res2.status_code, 200)
        d2 = res2.json()
        self.assertTrue(d2["accepted"])
        self.assertEqual(d2["transaction"]["amount"], 600.0)

        # Unsupported utterance
        res3 = self.client.post("/api/voice/text", json={"text": "unsupported random noise command", "confidence": 0.5})
        self.assertEqual(res3.status_code, 200)
        d3 = res3.json()
        self.assertFalse(d3["accepted"])
        self.assertIsNone(d3["transaction"])

    def test_04_voice_agent_products(self):
        res = self.client.get("/api/products")
        self.assertEqual(res.status_code, 200)
        self.assertIsInstance(res.json(), list)

    def test_05_voice_agent_summary(self):
        res = self.client.get("/api/summary")
        self.assertEqual(res.status_code, 200)


if __name__ == "__main__":
    unittest.main(verbosity=2)
