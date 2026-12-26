"""Tests for per-IP sliding-window rate limiting."""

from __future__ import annotations

from fastapi.testclient import TestClient
from pytest import MonkeyPatch

from app.core.rate_limit import rate_limiter


def test_stream_tts_rate_limited_and_spoofed_xff_ignored(
    client: TestClient, monkeypatch: MonkeyPatch
) -> None:
    from app.core import config as config_module

    rate_limiter.reset()
    monkeypatch.setenv("SARVAM_API_KEY", "")
    config_module.get_settings.cache_clear()
    try:
        # 20 requests/min allowed from same ALB-appended client IP (even with spoofed prefix).
        for i in range(20):
            res = client.get(
                "/api/v1/voice/stream-tts",
                params={"text": "hi"},
                headers={"X-Forwarded-For": f"10.0.0.{i}, 203.0.113.5"},
            )
            assert res.status_code == 204

        blocked = client.get(
            "/api/v1/voice/stream-tts",
            params={"text": "hi"},
            headers={"X-Forwarded-For": "198.51.100.99, 203.0.113.5"},
        )
        assert blocked.status_code == 429
        assert blocked.json()["error"]["code"] == "rate_limited"
        assert "Retry-After" in blocked.headers

        # /health is never rate-limited.
        assert client.get("/health").status_code == 200
    finally:
        rate_limiter.reset()
        config_module.get_settings.cache_clear()
