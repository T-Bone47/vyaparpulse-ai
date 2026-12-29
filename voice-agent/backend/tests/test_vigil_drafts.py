"""The Vigil review channel must leave the standalone merchant store alone."""
from unittest.mock import Mock
import pytest
from app.voice.agent import StreamSession, VoiceAgent, engine, store


@pytest.mark.parametrize("phrase", ["three notebooks for forty rupees each", "cancel"])
def test_review_only_stream_never_mutates_the_agent_store(monkeypatch, phrase):
    monkeypatch.setattr(engine, "new_recognizer", lambda *_: Mock())
    for method in ("add", "delete", "last_pending"):
        monkeypatch.setattr(store, method, Mock(side_effect=AssertionError(method)))
    session = StreamSession(owner=VoiceAgent(), draft_only=True)
    session._handle(phrase, 0.98, "phone")
    result = session._drain()[0]
    assert result["type"] == "result"
    if phrase == "cancel":
        assert result["cancelled"]
    else:
        assert result["transaction"]["amount"] == 120


@pytest.mark.parametrize(("phrase", "name"), [
    ("sold ten notebooks two rahul four twelve hundred rupees", "Rahul"),
    ("sold ten notebooks to anita for forty rupees", "Anita"),
    ("sold two samosas for fifty rupees", None),
    ("cups of tea for twenty rupees", None),
])
def test_review_does_not_invent_customer_names(monkeypatch, phrase, name):
    monkeypatch.setattr(engine, "new_recognizer", lambda *_: Mock())
    session = StreamSession(owner=VoiceAgent(), draft_only=True)
    session._handle(phrase, 0.98, "phone")
    assert session._drain()[0]["transaction"]["customer"] == name


@pytest.mark.parametrize("phrase", ["two samosas for fifty rupees", "cancel"])
def test_draft_routes_leave_stored_sales_intact(monkeypatch, phrase):
    import json
    from fastapi.testclient import TestClient
    from app.main import app

    recognizer = Mock()
    recognizer.FinalResult.return_value = json.dumps({"text": phrase})
    monkeypatch.setattr(engine, "load", lambda: True)
    monkeypatch.setattr(engine, "new_recognizer", lambda *_: recognizer)
    for method in ("add", "delete", "last_pending"):
        monkeypatch.setattr(store, method, Mock(side_effect=AssertionError(method)))
    client = TestClient(app)
    preview = client.post("/api/voice/draft", json={"text": phrase, "confidence": 0.98}).json()
    with client.websocket_connect("/ws/draft") as ws:
        assert ws.receive_json()["type"] == "hello"
        ws.send_json({"action": "listen", "buffered": True})
        ws.send_json({"action": "flush"})
        for _ in range(6):
            event = ws.receive_json()
            if event["type"] == "result":
                break
        assert event["type"] == "result"
        for result in (event, preview):
            assert result["cancelled"] == (phrase == "cancel")
            if phrase != "cancel":
                assert result["transaction"]["amount"] == 50
