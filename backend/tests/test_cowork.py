"""Tests for Sarvam Cowork (Managed Agents) and Content Studio (Voice Cloning) routes."""

from __future__ import annotations

from fastapi.testclient import TestClient
from pytest import MonkeyPatch

from app.adapters.sarvam import SarvamManagedAgentsAdapter, SarvamVoiceCloneAdapter


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_cowork_and_voice_clone_endpoints(client: TestClient, monkeypatch: MonkeyPatch) -> None:
    monkeypatch.setattr(
        SarvamManagedAgentsAdapter,
        "ensure_deployed_agent",
        lambda self, **kw: {
            "agent_id": "01TESTAGENTID",
            "name": "NEXORA Business Companion",
            "deploy_state": "live",
            "reused": True,
        },
    )
    monkeypatch.setattr(
        SarvamManagedAgentsAdapter,
        "create_session",
        lambda self, **kw: "01TESTSESSIONID",
    )
    monkeypatch.setattr(
        SarvamManagedAgentsAdapter,
        "send_message",
        lambda self, **kw: {
            "session_id": "01TESTSESSIONID",
            "reply": "Namaste! Main Sarvam Cowork se live jawab de rahi hoon.",
            "session_title": "Greeting",
            "model": "sarvam-managed-agents",
        },
    )
    monkeypatch.setattr(
        SarvamVoiceCloneAdapter,
        "create_voice",
        lambda self, **kw: {
            "voice_id": "vc_test_123",
            "name": "Kaveri Founder",
            "model": "sarvam-voice-clone-v1",
        },
    )
    monkeypatch.setattr(
        SarvamVoiceCloneAdapter,
        "clone_speak",
        lambda self, **kw: {
            "audio_base64": "UklGRg==",
            "mime_type": "audio/wav",
            "voice_id": "vc_test_123",
            "model": "sarvam-voice-clone-v1",
        },
    )

    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]

    setup = client.post("/api/v1/cowork/setup", headers=_auth(token))
    assert setup.status_code == 200
    assert setup.json()["agent_id"] == "01TESTAGENTID"

    msg = client.post(
        "/api/v1/cowork/message",
        json={"message": "Namaste"},
        headers=_auth(token),
    )
    assert msg.status_code == 200
    assert msg.json()["provider_mode"] == "live_sarvam_cowork"
    assert "Cowork" in msg.json()["reply"]

    vc = client.post(
        "/api/v1/voice/clone-profile",
        data={"name": "Kaveri Founder"},
        files={"file": ("sample.wav", b"fake-wav", "audio/wav")},
        headers=_auth(token),
    )
    assert vc.status_code == 200
    assert vc.json()["voice_id"] == "vc_test_123"

    sp = client.post(
        "/api/v1/voice/clone-speak",
        json={"text": "Namaste!", "voice_id": "vc_test_123", "language_code": "hi-IN"},
        headers=_auth(token),
    )
    assert sp.status_code == 200
    assert sp.json()["model"] == "sarvam-voice-clone-v1"
