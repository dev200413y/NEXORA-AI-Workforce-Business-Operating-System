"""Phase 4-5 tests: Creator Studio, Support AI draft reply, Voice STT/TTS, Daily Pulse."""

from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_creator_brand_pack_and_approval_gate(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    creator_token = client.post("/api/v1/auth/demo", json={"account": "creator"}).json()[
        "access_token"
    ]

    brand_res = client.post(
        "/api/v1/creator/brands",
        json={
            "name": "Kaveri Lighting",
            "audience": "Retailers & interior designers",
            "tone": "practical, crisp",
            "prohibited_claims": "No 10-year lifetime guarantee claims",
        },
        headers=_auth(token),
    )
    assert brand_res.status_code == 201
    brand_id = brand_res.json()["id"]

    pack_res = client.post(
        "/api/v1/creator/generate",
        json={
            "brand_profile_id": brand_id,
            "topic": "Smart LED panel restock alert for Pune showrooms",
            "objective": "leads",
            "language": "English",
        },
        headers=_auth(token),
    )
    assert pack_res.status_code == 201
    pack = pack_res.json()
    assert pack["status"] == "draft"
    assert set(pack["variants_json"].keys()) >= {
        "linkedin_post",
        "instagram_caption",
        "video_script",
        "blog_outline",
        "creative_brief",
    }

    # Cross-tenant isolation: Creator workspace cannot queue Retail's pack.
    cross = client.post(
        f"/api/v1/creator/packs/{pack['id']}/queue-publish",
        headers=_auth(creator_token),
    )
    assert cross.status_code == 404

    queued = client.post(
        f"/api/v1/creator/packs/{pack['id']}/queue-publish",
        headers=_auth(token),
    )
    assert queued.status_code == 200
    assert queued.json()["status"] == "awaiting_approval"
    assert queued.json()["approval_id"] is not None


def test_support_ai_draft_reply_and_approval_queue(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    tickets = client.get("/api/v1/crm/tickets", headers=_auth(token)).json()["items"]
    assert len(tickets) >= 1
    ticket_id = tickets[0]["id"]

    res = client.post(
        f"/api/v1/crm/tickets/{ticket_id}/draft-reply?queue_approval=true",
        headers=_auth(token),
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["draft_reply"]) > 10
    assert body["queued_approval_id"] is not None


def test_daily_business_pulse_endpoint(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    res = client.get("/api/v1/dashboard/daily-briefing", headers=_auth(token))
    assert res.status_code == 200
    body = res.json()
    assert body["workspace_name"] == "Kaveri Retail Co."
    assert body["provider_mode"] == "live_db_evidence"
    assert len(body["highlights"]) >= 4
    assert isinstance(body["missing_data_notes"], list)


def test_voice_ask_pipeline_with_mocked_sarvam_speech(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]

    with (
        patch(
            "app.api.v1.voice.SarvamSTTAdapter.transcribe",
            return_value={
                "transcript": "Check KVR-LED-12W stock",
                "language_code": "en-IN",
                "model": "saaras:v4",
                "mode": "codemix",
            },
        ),
        patch(
            "app.api.v1.voice.SarvamTTSAdapter.synthesize",
            return_value={
                "audio_base64": "ZmFrZS1tcDM=",
                "mime_type": "audio/mp3",
                "language_code": "en-IN",
                "speaker": "simran_enhi_customer",
                "model": "bulbul:v4-flash",
            },
        ),
    ):
        res = client.post(
            "/api/v1/voice/ask",
            files={"file": ("test.webm", b"dummy-audio-bytes", "audio/webm")},
            data={"language_code": "unknown", "tts_language_code": "auto"},
            headers=_auth(token),
        )
    assert res.status_code == 200
    body = res.json()
    assert body["transcript"] == "Check KVR-LED-12W stock"
    assert "42" in body["reply_text"]
    assert body["audio_base64"] == "ZmFrZS1tcDM="

    history = client.get("/api/v1/voice/history", headers=_auth(token))
    assert history.status_code == 200
    assert history.json()["total"] >= 1
