"""Lightweight, zero-dependency per-IP sliding-window rate limiter.

Protects Sarvam AI credits and auth routes against bot bursts without requiring Redis.
Uses the rightmost X-Forwarded-For entry appended by the AWS Load Balancer so callers
cannot spoof client IP headers to bypass limits.
"""

from __future__ import annotations

import threading
import time
from collections import deque
from dataclasses import dataclass

from fastapi import Request
from starlette.responses import JSONResponse, Response


@dataclass(frozen=True)
class RateRule:
    name: str
    max_requests: int
    window_seconds: int


AI_MINUTE_RULE = RateRule(name="ai_min", max_requests=20, window_seconds=60)
AI_HOUR_RULE = RateRule(name="ai_hour", max_requests=120, window_seconds=3600)
TTS_MINUTE_RULE = RateRule(name="tts_min", max_requests=20, window_seconds=60)
TTS_HOUR_RULE = RateRule(name="tts_hour", max_requests=120, window_seconds=3600)
AUTH_MINUTE_RULE = RateRule(name="auth_min", max_requests=30, window_seconds=60)
GENERAL_MINUTE_RULE = RateRule(name="api_min", max_requests=120, window_seconds=60)

_AI_PATHS = (
    "/api/v1/studio/voice-extract",
    "/api/v1/studio/extract",
    "/api/v1/studio/commit",
    "/api/v1/studio/analyze-image",
    "/api/v1/studio/live-video-turn",
    "/api/v1/inventory/scan-product",
    "/api/v1/finance/parse-invoice",
    "/api/v1/voice/ask",
    "/api/v1/voice/synthesize",
    "/api/v1/voice/transcribe",
    "/api/v1/voice/translate",
    "/api/v1/voice/triage",
    "/api/v1/voice/dictate",
    "/api/v1/voice/clone-profile",
    "/api/v1/voice/clone-speak",
    "/api/v1/cowork/setup",
    "/api/v1/cowork/message",
    "/api/v1/builder/generate-store",
    "/api/v1/knowledge/upload",
    "/api/v1/knowledge/paste",
    "/api/v1/creator/generate",
)


def _client_ip(request: Request) -> str:
    xff = request.headers.get("X-Forwarded-For", "").strip()
    if xff:
        # Behind a single trusted ALB, the rightmost IP is appended by the load balancer.
        return xff.split(",")[-1].strip() or "unknown"
    return request.client.host if request.client else "unknown"


def _rules_for_path(path: str) -> tuple[RateRule, ...]:
    if path == "/api/v1/voice/stream-tts":
        return (TTS_MINUTE_RULE, TTS_HOUR_RULE)
    if path.startswith(_AI_PATHS):
        return (AI_MINUTE_RULE, AI_HOUR_RULE)
    if path.startswith("/api/v1/auth/"):
        return (AUTH_MINUTE_RULE,)
    if path.startswith("/api/v1/"):
        return (GENERAL_MINUTE_RULE,)
    return ()


class SlidingWindowRateLimiter:
    def __init__(self, *, max_keys: int = 10_000) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[tuple[str, str], deque[float]] = {}
        self._max_keys = max_keys
        self._ops = 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()
            self._ops = 0

    def check(self, key: tuple[str, str], rule: RateRule, now: float | None = None) -> int | None:
        """Return retry-after seconds if blocked, else None."""
        ts = time.monotonic() if now is None else now
        cutoff = ts - rule.window_seconds

        with self._lock:
            self._ops += 1
            if self._ops % 500 == 0 or len(self._buckets) > self._max_keys:
                self._prune(ts)

            q = self._buckets.get(key)
            if q is None:
                q = deque()
                self._buckets[key] = q
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= rule.max_requests:
                retry = max(1, int(rule.window_seconds - (ts - q[0])))
                return retry
            q.append(ts)
            return None

    def _prune(self, now: float) -> None:
        stale_keys = [
            k for k, q in self._buckets.items() if not q or (now - q[-1]) > 3600
        ]
        for k in stale_keys:
            del self._buckets[k]
        if len(self._buckets) > self._max_keys:
            # Drop oldest half defensively under distributed flood.
            for k in list(self._buckets.keys())[: len(self._buckets) // 2]:
                del self._buckets[k]


rate_limiter = SlidingWindowRateLimiter()


def check_request_rate_limit(request: Request) -> Response | None:
    if request.method == "OPTIONS":
        return None
    path = request.url.path
    if path == "/health" or path.startswith(("/docs", "/redoc", "/openapi.json")):
        return None
    rules = _rules_for_path(path)
    if not rules:
        return None

    ip = _client_ip(request)
    for rule in rules:
        retry_after = rate_limiter.check((ip, rule.name), rule)
        if retry_after is not None:
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(retry_after)},
                content={
                    "error": {
                        "code": "rate_limited",
                        "message": (
                            f"Too many requests. Please wait {retry_after}s and try again."
                        ),
                    }
                },
            )
    return None
