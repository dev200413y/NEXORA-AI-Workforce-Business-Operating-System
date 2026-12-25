"""Sarvam AI provider adapters using verified docs.sarvam.ai endpoints.

- Chat Completions V2: POST {base}/v2/chat/completions (`api-subscription-key` header)
- Tool calling uses OpenAI-compatible `tools` / `tool_choice` (legacy `functions` rejected)
- Keys stay strictly server-side; errors never echo API key values.
"""

from __future__ import annotations

from typing import Any

import httpx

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
        return ("demo", "Credentials detected; ready for live backend verification.")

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

    def _status_and_error(self) -> tuple[str, str | None]:
        if not self._settings.sarvam_configured:
            return (
                "not_configured",
                "SARVAM_API_KEY is not set. Ask NEXORA uses clearly labelled demo fallback.",
            )
        return ("live", None)

    def chat_completions(
        self,
        *,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        tool_choice: str = "auto",
        temperature: float = 0.2,
        timeout_seconds: float = 30.0,
    ) -> dict[str, Any]:
        """Call Sarvam Token Factory Chat Completions V2 directly from backend."""
        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam LLM is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )

        url = f"{self._settings.sarvam_api_base_url.rstrip('/')}{self.endpoint_path}"
        body: dict[str, Any] = {
            "model": self._settings.sarvam_chat_model,
            "messages": messages,
            "temperature": temperature,
        }
        if tools:
            body["tools"] = tools
            body["tool_choice"] = tool_choice

        headers = {
            "api-subscription-key": self._settings.sarvam_api_key.strip(),
            "Content-Type": "application/json",
        }
        try:
            with httpx.Client(timeout=timeout_seconds) as client:
                response = client.post(url, headers=headers, json=body)
        except httpx.TimeoutException as exc:
            raise NexoraError(
                "Sarvam Chat V2 request timed out.",
                status_code=504,
                code="sarvam_timeout",
            ) from exc
        except httpx.RequestError as exc:
            raise NexoraError(
                f"Sarvam Chat V2 network error: {type(exc).__name__}",
                status_code=502,
                code="sarvam_network_error",
            ) from exc

        if response.status_code >= 400:
            raise NexoraError(
                f"Sarvam Chat V2 returned HTTP {response.status_code}.",
                status_code=502,
                code="sarvam_upstream_error",
            )

        data: dict[str, Any] = response.json()
        return data

    def execute(self, action: str, payload: dict[str, Any]) -> dict[str, Any]:
        if action == "chat_completion":
            return self.chat_completions(
                messages=payload.get("messages", []),
                tools=payload.get("tools"),
            )
        return super().execute(action, payload)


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
