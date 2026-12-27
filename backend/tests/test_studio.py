"""Focused Execution Studio tests: task/schedule/follow-up/Gmail draft + receipt + isolation."""

from __future__ import annotations

from fastapi.testclient import TestClient
from pytest import MonkeyPatch


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_studio_capture_task_gmail_draft_and_isolation(client: TestClient) -> None:
    retail = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    creator = client.post("/api/v1/auth/demo", json={"account": "creator"}).json()["access_token"]

    # 1. Capture a scheduled follow-up task
    res_task = client.post(
        "/api/v1/studio/capture",
        json={
            "prompt": "Remind me tomorrow to follow up with Rohan on LED quote",
            "language_code": "en-IN",
        },
        headers=_auth(retail),
    )
    assert res_task.status_code == 201
    body = res_task.json()
    assert body["task"]["task_type"] in ("follow_up", "reminder")
    assert body["latency_ms"] >= 0
    assert len(body["receipt"]) == 5
    task_id = body["task"]["id"]

    # Cross-tenant isolation: Creator cannot see or modify Retail's task.
    assert (
        client.patch(
            f"/api/v1/studio/tasks/{task_id}",
            json={"status": "done"},
            headers=_auth(creator),
        ).status_code
        == 404
    )

    # Mark done works for owner.
    done = client.patch(
        f"/api/v1/studio/tasks/{task_id}",
        json={"status": "done"},
        headers=_auth(retail),
    )
    assert done.status_code == 200
    assert done.json()["status"] == "done"

    # 2. Capture Gmail draft -> ALWAYS Tier 3 gated (never claimed sent!).
    res_mail = client.post(
        "/api/v1/studio/capture",
        json={
            "prompt": "Draft an email to rohan@deshmukh-homes.example about restock ETA",
            "language_code": "en-IN",
        },
        headers=_auth(retail),
    )
    assert res_mail.status_code == 201
    mail_body = res_mail.json()
    assert mail_body["task"]["task_type"] == "gmail_draft"
    assert mail_body["task"]["status"] == "awaiting_approval"
    assert mail_body["task"]["approval_id"] is not None
    assert mail_body["gmail_connected"] is False
    assert mail_body["task"]["email_to"] == "rohan@deshmukh-homes.example"


def test_studio_casual_utterance_skips_form_and_stream_tts_unconfigured(
    client: TestClient, monkeypatch: MonkeyPatch
) -> None:
    from app.adapters.sarvam import SarvamLLMAdapter
    from app.core import config as config_module

    retail = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]

    # Mock Sarvam returning is_action=false and title=None (casual greeting).
    monkeypatch.setenv("SARVAM_API_KEY", "unit-mock-placeholder")
    config_module.get_settings.cache_clear()

    def _fake_chat(self: object, **kwargs: object) -> dict[str, object]:
        return {
            "choices": [
                {
                    "message": {
                        "content": (
                            '{"is_action": false, "title": null, "task_type": "task", '
                            '"due_label": "Today", "priority": "medium", '
                            '"spoken_confirmation": "Ji sir, boliye kya kaam hai?"}'
                        )
                    }
                }
            ]
        }

    try:
        monkeypatch.setattr(SarvamLLMAdapter, "chat_completions", _fake_chat)
        res = client.post(
            "/api/v1/studio/extract",
            json={"prompt": "Okay sir.", "language_code": "en-IN"},
            headers=_auth(retail),
        )
        assert res.status_code == 200
        body = res.json()
        assert body["is_action"] is False
        assert body["title"] == ""
        assert "boliye" in body["spoken_confirmation"]

        # When SARVAM_API_KEY is empty (overrides .env), stream-tts returns 204 honestly.
        monkeypatch.setenv("SARVAM_API_KEY", "")
        config_module.get_settings.cache_clear()
        tts = client.get("/api/v1/voice/stream-tts", params={"text": "Hello"})
        assert tts.status_code == 204
    finally:
        config_module.get_settings.cache_clear()


def test_studio_in_place_update_and_auth_providers(
    client: TestClient, monkeypatch: MonkeyPatch
) -> None:
    from app.core import config as config_module

    retail = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    monkeypatch.setenv("SARVAM_API_KEY", "")
    config_module.get_settings.cache_clear()
    try:
        res = client.post(
            "/api/v1/studio/extract",
            json={
                "prompt": "Make it high priority and change time to 5 pm, save this for later",
                "language_code": "en-IN",
                "current_form": {
                    "task_type": "follow_up",
                    "title": "Follow up with Rohan on LED quote",
                    "due_label": "Tomorrow 10 AM",
                    "priority": "medium",
                    "contact_hint": "Rohan",
                },
            },
            headers=_auth(retail),
        )
        assert res.status_code == 200
        body = res.json()
        assert body["is_update"] is True
        assert body["title"] == "Follow up with Rohan on LED quote"
        assert body["contact_hint"] == "Rohan"
        assert body["priority"] == "high"
        assert body["due_label"] == "5 Pm"
        assert body["should_prompt_login"] is True

        providers = client.get("/api/v1/auth/providers")
        assert providers.status_code == 200
        assert "google_oauth_configured" in providers.json()
        assert "demo_login_enabled" in providers.json()

        # Missing photo guard: user mentions photo with has_photo=false -> AI asks for upload!
        no_photo = client.post(
            "/api/v1/studio/extract",
            json={
                "prompt": "Ye stock mein update kar do jo photo dala hai",
                "language_code": "en-IN",
                "has_photo": False,
            },
            headers=_auth(retail),
        )
        assert no_photo.status_code == 200
        np_body = no_photo.json()
        assert np_body["needs_photo"] is True
        assert np_body["is_action"] is False
        assert "photo" in np_body["spoken_confirmation"].lower()

        # Casual Hindi greeting in fallback mode must NEVER turn into a Task!
        casual = client.post(
            "/api/v1/studio/extract",
            json={"prompt": "हस जी।", "language_code": "hi-IN"},
            headers=_auth(retail),
        )
        assert casual.status_code == 200
        assert casual.json()["is_action"] is False
        assert casual.json()["intent"] == "chat"
        assert casual.json()["title"] == ""

        # Live web lookup routes weather/search questions away from Smart Action Form.
        from app.agents.web_lookup import WebLookupResult

        monkeypatch.setattr(
            "app.api.v1.studio.fetch_live_web_data",
            lambda q: WebLookupResult(
                kind="weather",
                summary="Live weather in Delhi, India: 20.2°C, mainly clear, humidity 76%.",
                source_label="Open-Meteo · Delhi",
                source_url="https://open-meteo.com/",
            ),
        )
        weather = client.post(
            "/api/v1/studio/extract",
            json={"prompt": "Delhi mein temperature kitna hai?", "language_code": "hi-IN"},
            headers=_auth(retail),
        )
        assert weather.status_code == 200
        wb = weather.json()
        assert wb["intent"] == "web_lookup"
        assert wb["is_action"] is False
        assert wb["title"] == ""
        assert "20.2" in wb["spoken_confirmation"]
        assert wb["source_url"] == "https://open-meteo.com/"
    finally:
        config_module.get_settings.cache_clear()
