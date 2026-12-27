"""Tests for Sarvam Mayura Translate, Sarvam Prism Decisions, and Sarvam Dictate endpoints."""

from __future__ import annotations

from fastapi.testclient import TestClient
from pytest import MonkeyPatch

from app.adapters.sarvam import (
    SarvamDictateAdapter,
    SarvamPrismAdapter,
    SarvamTranslateAdapter,
)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_mayura_translate_prism_triage_and_dictate_endpoints(
    client: TestClient, monkeypatch: MonkeyPatch
) -> None:
    def _fake_translate(self: object, **kwargs: object) -> dict[str, str]:
        return {
            "translated_text": "रोहन को कल 10 AM पर याद दिलाना।",
            "source_language_code": "en-IN",
            "target_language_code": str(kwargs.get("target_language_code") or "hi-IN"),
            "model": "mayura:v1",
        }

    def _fake_triage(self: object, **kwargs: object) -> dict[str, object]:
        return {
            "model": "sarvam-prism",
            "is_action_prob": 0.953,
            "is_action": True,
            "task_type": "reminder",
            "task_confidence": 0.873,
            "priority": "high",
            "priority_confidence": 0.731,
        }

    def _fake_dictate(self: object, **kwargs: object) -> dict[str, str]:
        return {
            "text": "Call Rohan tomorrow at 10 AM regarding MRP update.",
            "language_code": "en-IN",
            "model": "sarvam-dictate-v2",
        }

    monkeypatch.setattr(SarvamTranslateAdapter, "translate", _fake_translate)
    monkeypatch.setattr(SarvamPrismAdapter, "triage_utterance", _fake_triage)
    monkeypatch.setattr(SarvamDictateAdapter, "dictate", _fake_dictate)

    # 1. Public storefront translation endpoint (rate-limited).
    tr = client.post(
        "/api/v1/voice/translate",
        json={"text": "Remind Rohan tomorrow 10 AM", "target_language_code": "hi-IN"},
    )
    assert tr.status_code == 200
    assert tr.json()["model"] == "mayura:v1"
    assert "रोहन" in tr.json()["translated_text"]

    # 2. Auth-protected Sarvam Prism triage endpoint.
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    pr = client.post(
        "/api/v1/voice/triage",
        json={"text": "Urgent: remind Rohan tomorrow 10 AM"},
        headers=_auth(token),
    )
    assert pr.status_code == 200
    assert pr.json()["model"] == "sarvam-prism"
    assert pr.json()["priority"] == "high"
    assert pr.json()["is_action"] is True

    # 3. Auth-protected Sarvam Dictate endpoint.
    dc = client.post(
        "/api/v1/voice/dictate",
        files={"file": ("clip.webm", b"fake-audio-bytes", "audio/webm")},
        data={"language_code": "en-IN"},
        headers=_auth(token),
    )
    assert dc.status_code == 200
    assert dc.json()["model"] == "sarvam-dictate-v2"
    assert "MRP" in dc.json()["text"]
