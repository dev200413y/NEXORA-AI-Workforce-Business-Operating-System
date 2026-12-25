"""Sarvam AI provider adapter interfaces using verified docs.sarvam.ai endpoints.

Phase 1 implements honest health checks and configuration reporting. Live HTTP calls
for Chat Completions V2, Saaras v4 STT, Bulbul v4-flash TTS, and Document AI are wired
in Phases 3 and 5 — never fake responses when SARVAM_API_KEY is absent.
"""

from __future__ import annotations

from typing import Any

from app.adapters.base import AdapterHealth
from app.core.config import Settings
from app.core.errors import NexoraError


class _BaseSarvamAdapter:
    provider: str
    display_name: str
    category: str = "ai_provider"
    endpoint_path: str
    supported_actions: list[str]

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def _model_id(self) -> str:
        raise NotImplementedError

    def _status_and_error(self) -> tuple[str, str | None]:
        if not self._settings.sarvam_configured:
            return (
                "not_configured",
                "SARVAM_API_KEY is not set in backend environment.",
            )
        return ("demo", "Credentials detected; live execution activates in Phase 3/5.")

    def connect(self) -> AdapterHealth:
        return self.health_check()

    def disconnect(self) -> AdapterHealth:
        return AdapterHealth(
            provider=self.provider,
            display_name=self.display_name,
            category=self.category,
            status="disconnected",
            supported_actions=self.supported_actions,
            meta={"endpoint": f"{self._settings.sarvam_api_base_url}{self.endpoint_path}"},
        )

    def health_check(self) -> AdapterHealth:
        status, error = self._status_and_error()
        return AdapterHealth(
            provider=self.provider,
            display_name=self.display_name,
            category=self.category,
            status=status,  # type: ignore[arg-type]
            scopes=["backend-api-key"],
            supported_actions=self.supported_actions,
            last_error=error,
            meta={
                "endpoint": f"{self._settings.sarvam_api_base_url}{self.endpoint_path}",
                "model": self._model_id(),
                "auth_header": "api-subscription-key",
            },
        )

    def list_capabilities(self) -> list[str]:
        return list(self.supported_actions)

    def execute(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        if not self._settings.sarvam_configured:
            raise NexoraError(
                f"{self.display_name} is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        raise NexoraError(
            f"{self.display_name} execution for '{action}' activates in a later phase.",
            status_code=501,
            code="not_implemented",
        )

    def verify(self, action_id: str) -> dict[str, Any]:
        return {"provider": self.provider, "action_id": action_id, "verified": False}


class SarvamLLMAdapter(_BaseSarvamAdapter):
    provider = "sarvam_llm"
    display_name = "Sarvam Token Factory (Chat V2)"
    endpoint_path = "/v2/chat/completions"
    supported_actions = ["chat_completion", "tool_calling", "list_models"]

    def _model_id(self) -> str:
        return self._settings.sarvam_chat_model


class SarvamSTTAdapter(_BaseSarvamAdapter):
    provider = "sarvam_stt"
    display_name = "Sarvam Saaras STT"
    endpoint_path = "/speech-to-text"
    supported_actions = ["transcribe_rest_30s", "transcribe_realtime_ws", "transcribe_batch"]

    def _model_id(self) -> str:
        return self._settings.sarvam_stt_model


class SarvamTTSAdapter(_BaseSarvamAdapter):
    provider = "sarvam_tts"
    display_name = "Sarvam Bulbul TTS"
    endpoint_path = "/text-to-speech"
    supported_actions = ["synthesize_rest", "synthesize_stream", "synthesize_ws"]

    def _model_id(self) -> str:
        return self._settings.sarvam_tts_model


class SarvamDocumentAIAdapter(_BaseSarvamAdapter):
    provider = "sarvam_doc_ai"
    display_name = "Sarvam Document AI"
    endpoint_path = "/doc-ai/v1/job/parse"
    supported_actions = ["parse_document", "extract_fields", "split_document", "classify_document"]

    def _model_id(self) -> str:
        return self._settings.sarvam_doc_model
