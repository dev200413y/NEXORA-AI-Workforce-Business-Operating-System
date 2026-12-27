"""Sarvam AI provider adapters using verified docs.sarvam.ai endpoints & sarvamai SDK.

- Chat Completions V2: POST {base}/v2/chat/completions (`api-subscription-key` header)
- Saaras v4 STT: sarvamai `client.speech_to_text.transcribe(...)` (REST <= 30s)
- Bulbul v4-flash TTS: sarvamai `client.text_to_speech.convert(...)` (<= 2,500 chars)
- Keys stay strictly server-side; errors never echo API key values.
"""

from __future__ import annotations

import json
from typing import Any

import httpx
from sarvamai import SarvamAI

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
        return ("live", None)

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
        timeout_seconds: float = 35.0,
        model: str | None = None,
        reasoning_effort: str | None = None,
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
            "model": model or self._settings.sarvam_chat_model,
            "messages": messages,
            "temperature": temperature,
        }
        if reasoning_effort:
            body["reasoning_effort"] = reasoning_effort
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

    def transcribe(
        self,
        *,
        audio_bytes: bytes,
        filename: str = "audio.webm",
        content_type: str = "audio/webm",
        language_code: str = "unknown",
        mode: str = "codemix",
    ) -> dict[str, Any]:
        """Transcribe short audio (<= 30s REST limit) using Sarvam Saaras v4."""
        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam Saaras STT is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        if not audio_bytes:
            raise NexoraError("Uploaded audio file is empty.", status_code=400, code="empty_audio")
        if len(audio_bytes) > 10 * 1024 * 1024:
            raise NexoraError(
                "Audio file exceeds 10 MB REST upload limit.",
                status_code=413,
                code="audio_too_large",
            )

        # Sarvam STT strictly rejects MIME parameters like ';codecs=opus' (HTTP 400).
        clean_ct = (content_type or "audio/webm").split(";", 1)[0].strip().lower() or "audio/webm"
        if clean_ct == "audio/x-m4a":
            clean_ct = "audio/mp4"

        client = SarvamAI(api_subscription_key=self._settings.sarvam_api_key.strip())
        try:
            resp = client.speech_to_text.transcribe(
                file=(filename, audio_bytes, clean_ct),
                model=self._settings.sarvam_stt_model,
                mode=mode,
                language_code=language_code,
            )
        except Exception as exc:
            raise NexoraError(
                f"Sarvam Saaras STT failed: {type(exc).__name__}",
                status_code=502,
                code="sarvam_stt_error",
            ) from exc

        return {
            "transcript": (getattr(resp, "transcript", "") or "").strip(),
            "language_code": getattr(resp, "language_code", None) or language_code,
            "model": self._settings.sarvam_stt_model,
            "mode": mode,
        }


class SarvamTTSAdapter(_BaseSarvamAdapter):
    provider = "sarvam_tts"
    display_name = "Sarvam Bulbul TTS"
    endpoint_path = "/text-to-speech"
    supported_actions = ["synthesize_rest", "synthesize_stream", "synthesize_ws"]

    def _model_id(self) -> str:
        return self._settings.sarvam_tts_model

    def synthesize(
        self,
        *,
        text: str,
        language_code: str = "en-IN",
        speaker: str = "simran_enhi_customer",
        output_audio_codec: str = "mp3",
    ) -> dict[str, Any]:
        """Synthesize natural Indian-language/Hinglish speech with Sarvam Bulbul v4-flash."""
        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam Bulbul TTS is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        cleaned = text.strip()
        if not cleaned:
            raise NexoraError("Text to synthesize cannot be empty.", status_code=400)
        # REST limit from docs.sarvam.ai is 2,500 characters.
        if len(cleaned) > 2400:
            cleaned = cleaned[:2397] + "..."

        client = SarvamAI(api_subscription_key=self._settings.sarvam_api_key.strip())
        try:
            resp = client.text_to_speech.convert(
                text=cleaned,
                language_code=language_code,
                speaker=speaker,
                model=self._settings.sarvam_tts_model,
                output_audio_codec=output_audio_codec,
            )
        except Exception as exc:
            raise NexoraError(
                f"Sarvam Bulbul TTS failed: {type(exc).__name__}",
                status_code=502,
                code="sarvam_tts_error",
            ) from exc

        audios = getattr(resp, "audios", None) or []
        if not audios:
            raise NexoraError(
                "Sarvam Bulbul TTS returned empty audio.",
                status_code=502,
                code="sarvam_tts_empty",
            )
        return {
            "audio_base64": str(audios[0]),
            "mime_type": f"audio/{output_audio_codec}",
            "language_code": language_code,
            "speaker": speaker,
            "model": self._settings.sarvam_tts_model,
        }


class SarvamDocumentAIAdapter(_BaseSarvamAdapter):
    provider = "sarvam_doc_ai"
    display_name = "Sarvam Document AI"
    endpoint_path = "/doc-ai/v1/job/extract"
    supported_actions = ["parse_document", "extract_fields", "split_document", "classify_document"]

    def _status_and_error(self) -> tuple[str, str | None]:
        if not self._settings.sarvam_configured:
            return (
                "not_configured",
                "SARVAM_API_KEY is not set in backend environment.",
            )
        return ("live", None)

    def _model_id(self) -> str:
        return self._settings.sarvam_doc_model

    def extract_invoice(
        self,
        *,
        file_bytes: bytes,
        filename: str,
        content_type: str = "application/pdf",
        poll_attempts: int = 12,
        poll_interval_seconds: float = 2.0,
    ) -> dict[str, Any]:
        """Extract invoice fields asynchronously via Sarvam Document AI (sarvam-vision-v1)."""
        import json
        import time

        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam Document AI is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        if not file_bytes:
            raise NexoraError("Uploaded invoice file is empty.", status_code=400)
        if len(file_bytes) > 10 * 1024 * 1024:
            raise NexoraError("Invoice file exceeds 10 MB limit.", status_code=413)

        schema = json.dumps(
            {
                "type": "object",
                "properties": {
                    "invoice_number": {"type": "string"},
                    "vendor_or_customer_name": {"type": "string"},
                    "due_date": {"type": "string"},
                    "subtotal": {"type": "number"},
                    "tax_amount": {"type": "number"},
                    "total_amount": {"type": "number"},
                    "line_items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "description": {"type": "string"},
                                "quantity": {"type": "number"},
                                "unit_price": {"type": "number"},
                            },
                        },
                    },
                },
            }
        )
        client = SarvamAI(api_subscription_key=self._settings.sarvam_api_key.strip())
        try:
            job = client.doc_ai.extract(
                file=[(filename, file_bytes, content_type)],
                schema=schema,
                model=self._settings.sarvam_doc_model,
                output_format="json",
            )
            job_id = str(getattr(job, "job_id", ""))
            if not job_id:
                raise NexoraError("Document AI did not return a job_id.", status_code=502)

            status_value = "pending"
            for _ in range(poll_attempts):
                status_resp = client.doc_ai.get_status(job_id)
                status_value = str(getattr(status_resp, "status", "")).lower()
                if status_value in ("completed", "succeeded", "done"):
                    break
                if status_value in ("failed", "error", "cancelled"):
                    raise NexoraError(
                        f"Sarvam Document AI job failed ({status_value}).",
                        status_code=502,
                    )
                time.sleep(poll_interval_seconds)

            if status_value not in ("completed", "succeeded", "done"):
                return {
                    "job_id": job_id,
                    "status": "partially_completed",
                    "model": self._settings.sarvam_doc_model,
                    "extracted": {},
                    "requires_human_review": True,
                    "note": "Document AI job is still processing. Poll again shortly.",
                }

            results = client.doc_ai.get_results(job_id, format="json")
            raw_payload = results.model_dump() if hasattr(results, "model_dump") else {}
            return {
                "job_id": job_id,
                "status": "verified",
                "model": self._settings.sarvam_doc_model,
                "extracted": raw_payload,
                "requires_human_review": True,
                "note": "OCR output is a draft — always verify arithmetic before issuing.",
            }
        except NexoraError:
            raise
        except Exception as exc:
            raise NexoraError(
                f"Sarvam Document AI failed: {type(exc).__name__}",
                status_code=502,
                code="sarvam_doc_ai_error",
            ) from exc


class SarvamTranslateAdapter(_BaseSarvamAdapter):
    """Mayura / Sarvam Translate API (POST /translate)."""

    provider = "sarvam_translate"
    display_name = "Sarvam Mayura Translate"
    endpoint_path = "/translate"
    supported_actions = ["translate_text"]

    def _model_id(self) -> str:
        return "mayura:v1"

    def translate(
        self,
        *,
        text: str,
        target_language_code: str,
        source_language_code: str = "auto",
        mode: str = "modern-colloquial",
    ) -> dict[str, Any]:
        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam Translate is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        cleaned = text.strip()
        if not cleaned:
            raise NexoraError("Text to translate cannot be empty.", status_code=400)
        if len(cleaned) > 1000:
            cleaned = cleaned[:1000]

        url = f"{self._settings.sarvam_api_base_url.rstrip('/')}/translate"
        headers = {
            "api-subscription-key": self._settings.sarvam_api_key.strip(),
            "Content-Type": "application/json",
        }
        payload = {
            "input": cleaned,
            "source_language_code": source_language_code,
            "target_language_code": target_language_code,
            "model": "mayura:v1",
            "mode": mode,
        }
        try:
            resp = httpx.post(url, headers=headers, json=payload, timeout=15.0)
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Translate unreachable: {type(exc).__name__}",
                status_code=502,
                code="sarvam_translate_error",
            ) from exc
        if resp.status_code >= 400:
            raise NexoraError(
                f"Sarvam Translate returned HTTP {resp.status_code}.",
                status_code=502,
                code="sarvam_translate_http_error",
            )
        data = resp.json()
        return {
            "translated_text": str(data.get("translated_text") or cleaned),
            "source_language_code": str(data.get("source_language_code") or source_language_code),
            "target_language_code": target_language_code,
            "model": "mayura:v1",
        }


class SarvamPrismAdapter(_BaseSarvamAdapter):
    """Sarvam Prism System-1 Decisions API (POST /v2/systemone)."""

    provider = "sarvam_prism"
    display_name = "Sarvam Prism Decisions"
    endpoint_path = "/v2/systemone"
    supported_actions = ["triage_decision", "classify_intent", "score_priority"]

    def _model_id(self) -> str:
        return "sarvam-prism"

    def triage_utterance(self, *, text: str) -> dict[str, Any]:
        """Fast calibrated triage: is_action (noul), task_type (choice), priority (choice)."""
        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam Prism is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        cleaned = text.strip()
        if not cleaned:
            raise NexoraError("Text to triage cannot be empty.", status_code=400)

        url = f"{self._settings.sarvam_api_base_url.rstrip('/')}/v2/systemone"
        headers = {
            "api-subscription-key": self._settings.sarvam_api_key.strip(),
            "Content-Type": "application/json",
        }
        payload = {
            "model": "sarvam-prism",
            "state": cleaned[:1500],
            "questions": {
                "is_action": {
                    "type": "noul",
                    "instructions": (
                        "Does the user want to create or update a task, reminder, "
                        "follow-up, or email draft?"
                    ),
                },
                "task_type": {
                    "type": "choice",
                    "instructions": "Pick the best action type.",
                    "criteria": {
                        "task": "General to-do or work item",
                        "follow_up": "Follow up with a person or customer",
                        "reminder": "Time-based reminder or alert",
                        "gmail_draft": "Draft an email",
                    },
                },
                "priority": {
                    "type": "choice",
                    "instructions": "Pick priority level.",
                    "criteria": {
                        "low": "Not urgent, anytime later",
                        "medium": "Normal priority",
                        "high": "Urgent, ASAP, or critical",
                    },
                },
            },
        }
        try:
            resp = httpx.post(url, headers=headers, json=payload, timeout=12.0)
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Prism unreachable: {type(exc).__name__}",
                status_code=502,
                code="sarvam_prism_error",
            ) from exc
        if resp.status_code >= 400:
            raise NexoraError(
                f"Sarvam Prism returned HTTP {resp.status_code}.",
                status_code=502,
                code="sarvam_prism_http_error",
            )
        data = resp.json()
        answers = data.get("answers") or {}
        is_action_prob = float((answers.get("is_action") or {}).get("noul") or 0.0)
        task_ans = answers.get("task_type") or {}
        prio_ans = answers.get("priority") or {}
        return {
            "model": str(data.get("model") or "sarvam-prism"),
            "is_action_prob": round(is_action_prob, 3),
            "is_action": is_action_prob >= 0.5,
            "task_type": str(task_ans.get("choice") or "task"),
            "task_confidence": round(float(task_ans.get("confidence") or 0.0), 3),
            "priority": str(prio_ans.get("choice") or "medium"),
            "priority_confidence": round(float(prio_ans.get("confidence") or 0.0), 3),
        }


class SarvamDictateAdapter(_BaseSarvamAdapter):
    """Sarvam Dictate Clip API (POST /v2/dictate) — finished formatted text from speech."""

    provider = "sarvam_dictate"
    display_name = "Sarvam Dictate"
    endpoint_path = "/v2/dictate"
    supported_actions = ["dictate_clip"]

    def _model_id(self) -> str:
        return "sarvam-dictate-v2"

    def dictate(
        self,
        *,
        audio_bytes: bytes,
        filename: str = "clip.webm",
        content_type: str = "audio/webm",
        language_code: str = "auto",
        vocabulary: list[str] | None = None,
    ) -> dict[str, Any]:
        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam Dictate is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        if not audio_bytes:
            raise NexoraError("Audio file cannot be empty.", status_code=400)

        url = f"{self._settings.sarvam_api_base_url.rstrip('/')}/v2/dictate"
        headers = {"api-subscription-key": self._settings.sarvam_api_key.strip()}
        vocab = vocabulary or ["NEXORA", "Sarvam", "Kaveri Retail", "MRP", "GST", "SKU"]
        form_data = {
            "language_code": language_code or "auto",
            "mode": "codemix",
            "vocabulary": json.dumps(vocab),
        }
        clean_ct = (content_type or "audio/webm").split(";", 1)[0].strip().lower() or "audio/webm"
        if clean_ct == "audio/x-m4a":
            clean_ct = "audio/mp4"
        files = {"file": (filename, audio_bytes, clean_ct)}
        try:
            resp = httpx.post(url, headers=headers, data=form_data, files=files, timeout=25.0)
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Dictate unreachable: {type(exc).__name__}",
                status_code=502,
                code="sarvam_dictate_error",
            ) from exc
        if resp.status_code >= 400:
            raise NexoraError(
                f"Sarvam Dictate returned HTTP {resp.status_code}.",
                status_code=502,
                code="sarvam_dictate_http_error",
            )
        data = resp.json()
        text = str(data.get("text") or data.get("transcript") or data.get("output") or "").strip()
        return {
            "text": text,
            "language_code": str(data.get("language_code") or language_code),
            "model": "sarvam-dictate-v2",
        }


class SarvamManagedAgentsAdapter(_BaseSarvamAdapter):
    """Sarvam Managed Agents (Cowork Engine) REST + SSE API.

    Base: https://chat.sarvamclaw.sarvam.ai
    Headers: Authorization: Bearer <SARVAM_API_KEY>, X-Panja-Origin: managed_agents
    """

    provider = "sarvam_cowork"
    display_name = "Sarvam Cowork (Managed Agents)"
    endpoint_path = "/v2/agents"
    supported_actions = ["ensure_agent", "create_session", "send_message"]

    BASE_URL = "https://chat.sarvamclaw.sarvam.ai"
    DEFAULT_AGENT_NAME = "NEXORA Business Companion"
    DEFAULT_INSTRUCTIONS = (
        "You are NEXORA, a crisp, warm, multilingual AI business companion for startups, "
        "e-commerce sellers, small teams, and Indian retailers. Answer in 1–2 short natural "
        "sentences in the exact language the user writes or speaks (Hindi, Hinglish, English, "
        "or any Indian language). Never claim payments, refunds, or external emails were sent "
        "automatically — mark them as drafts awaiting approval."
    )

    def _model_id(self) -> str:
        return "sarvam-managed-agents"

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._settings.sarvam_api_key.strip()}",
            "X-Panja-Origin": "managed_agents",
            "Content-Type": "application/json",
        }

    def ensure_deployed_agent(self, *, name: str | None = None) -> dict[str, Any]:
        """Reuse existing deployed NEXORA agent or create, version, and deploy v1."""
        if not self._settings.sarvam_configured:
            raise NexoraError(
                "Sarvam Managed Agents is not configured (missing SARVAM_API_KEY).",
                status_code=503,
                code="integration_not_configured",
            )
        target_name = (name or self.DEFAULT_AGENT_NAME).strip()
        try:
            with httpx.Client(base_url=self.BASE_URL, headers=self._headers(), timeout=20.0) as c:
                listed = c.get("/v2/agents")
                if listed.status_code >= 400:
                    raise NexoraError(
                        f"Sarvam Managed Agents returned HTTP {listed.status_code}.",
                        status_code=502,
                        code="sarvam_cowork_error",
                    )
                for agent in listed.json().get("data") or []:
                    if agent.get("name") == target_name and agent.get("deployState") == "live":
                        return {
                            "agent_id": str(agent["id"]),
                            "name": str(agent["name"]),
                            "deploy_state": str(agent.get("deployState") or "live"),
                            "reused": True,
                        }

                created = c.post(
                    "/v2/agents",
                    json={"name": target_name, "instructions": self.DEFAULT_INSTRUCTIONS},
                )
                if created.status_code >= 400:
                    raise NexoraError(
                        f"Could not create Managed Agent (HTTP {created.status_code}).",
                        status_code=502,
                        code="sarvam_cowork_create_error",
                    )
                agent_data = created.json()
                agent_id = str(agent_data["id"])
                c.post(f"/v2/agents/{agent_id}/versions", json={"note": "v1 NEXORA"})
                dep = c.post(f"/v2/agents/{agent_id}/deploy", json={"version": 1})
                if dep.status_code >= 400:
                    raise NexoraError(
                        f"Could not deploy Managed Agent (HTTP {dep.status_code}).",
                        status_code=502,
                        code="sarvam_cowork_deploy_error",
                    )
                return {
                    "agent_id": agent_id,
                    "name": target_name,
                    "deploy_state": "live",
                    "reused": False,
                }
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Managed Agents unreachable: {type(exc).__name__}",
                status_code=502,
                code="sarvam_cowork_unreachable",
            ) from exc

    def create_session(self, *, agent_id: str) -> str:
        if not self._settings.sarvam_configured:
            raise NexoraError("Sarvam Managed Agents not configured.", status_code=503)
        try:
            with httpx.Client(base_url=self.BASE_URL, headers=self._headers(), timeout=15.0) as c:
                r = c.post("/v1/conversations", json={"agentId": agent_id})
                if r.status_code >= 400:
                    raise NexoraError(
                        f"Could not start Cowork session (HTTP {r.status_code}).",
                        status_code=502,
                        code="sarvam_cowork_session_error",
                    )
                return str(r.json()["id"])
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Managed Agents unreachable: {type(exc).__name__}",
                status_code=502,
            ) from exc

    def send_message(self, *, session_id: str, text: str) -> dict[str, Any]:
        """Send a user turn to /v1/responses and collect SSE text-delta reply."""
        import uuid as _uuid

        if not self._settings.sarvam_configured:
            raise NexoraError("Sarvam Managed Agents not configured.", status_code=503)
        payload = {
            "id": session_id,
            "message": {
                "id": _uuid.uuid4().hex,
                "role": "user",
                "parts": [{"type": "text", "text": text.strip()[:2000]}],
            },
        }
        parts: list[str] = []
        session_title: str | None = None
        try:
            with (
                httpx.Client(base_url=self.BASE_URL, headers=self._headers(), timeout=45.0) as c,
                c.stream("POST", "/v1/responses", json=payload) as r,
            ):
                if r.status_code >= 400:
                    raise NexoraError(
                        f"Sarvam Cowork turn failed (HTTP {r.status_code}).",
                        status_code=502,
                        code="sarvam_cowork_turn_error",
                    )
                for line in r.iter_lines():
                    if not line.startswith("data:"):
                        continue
                    raw_json = line[5:].strip()
                    if not raw_json:
                        continue
                    try:
                        ev = json.loads(raw_json)
                    except ValueError:
                        continue
                    ev_type = ev.get("type")
                    if ev_type == "text-delta" and isinstance(ev.get("delta"), str):
                        parts.append(ev["delta"])
                    elif ev_type == "data-session-title" and isinstance(ev.get("data"), dict):
                        t = ev["data"].get("title")
                        if isinstance(t, str):
                            session_title = t
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Cowork stream failed: {type(exc).__name__}",
                status_code=502,
            ) from exc

        reply = "".join(parts).strip()
        return {
            "session_id": session_id,
            "reply": reply or "Done — I processed your request.",
            "session_title": session_title,
            "model": "sarvam-managed-agents",
        }


class SarvamVoiceCloneAdapter(_BaseSarvamAdapter):
    """Sarvam Content Studio / Instant Voice Cloning API (POST /voices/create & /voices/clone)."""

    provider = "sarvam_voice_clone"
    display_name = "Sarvam Content Studio (Voice Clone)"
    endpoint_path = "/voices/clone"
    supported_actions = ["create_voice", "clone_speak"]

    def _model_id(self) -> str:
        return "sarvam-voice-clone-v1"

    def create_voice(
        self,
        *,
        name: str,
        audio_bytes: bytes,
        filename: str = "sample.wav",
        content_type: str = "audio/wav",
    ) -> dict[str, Any]:
        if not self._settings.sarvam_configured:
            raise NexoraError("Sarvam Voice Cloning not configured.", status_code=503)
        if not audio_bytes:
            raise NexoraError("Reference audio sample is empty.", status_code=400)
        clean_ct = (content_type or "audio/wav").split(";", 1)[0].strip().lower() or "audio/wav"
        url = f"{self._settings.sarvam_api_base_url.rstrip('/')}/voices/create"
        headers = {"api-subscription-key": self._settings.sarvam_api_key.strip()}
        try:
            resp = httpx.post(
                url,
                headers=headers,
                data={"name": name.strip()[:80]},
                files={"file": (filename, audio_bytes, clean_ct)},
                timeout=30.0,
            )
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Voice Clone unreachable: {type(exc).__name__}", status_code=502
            ) from exc
        if resp.status_code >= 400:
            raise NexoraError(
                f"Sarvam /voices/create returned HTTP {resp.status_code}.",
                status_code=502,
                code="sarvam_voice_clone_error",
            )
        data = resp.json()
        return {
            "voice_id": str(data.get("voice_id") or data.get("id") or ""),
            "name": name.strip()[:80],
            "model": "sarvam-voice-clone-v1",
        }

    def clone_speak(
        self,
        *,
        text: str,
        voice_id: str,
        language_code: str = "hi-IN",
    ) -> dict[str, Any]:
        if not self._settings.sarvam_configured:
            raise NexoraError("Sarvam Voice Cloning not configured.", status_code=503)
        url = f"{self._settings.sarvam_api_base_url.rstrip('/')}/voices/clone"
        headers = {
            "api-subscription-key": self._settings.sarvam_api_key.strip(),
            "Content-Type": "application/json",
        }
        payload = {
            "text": text.strip()[:1200],
            "voice_id": voice_id.strip(),
            "target_language_code": language_code,
        }
        try:
            resp = httpx.post(url, headers=headers, json=payload, timeout=30.0)
        except httpx.HTTPError as exc:
            raise NexoraError(
                f"Sarvam Voice Clone unreachable: {type(exc).__name__}", status_code=502
            ) from exc
        if resp.status_code >= 400:
            raise NexoraError(
                f"Sarvam /voices/clone returned HTTP {resp.status_code}.",
                status_code=502,
                code="sarvam_voice_clone_error",
            )
        data = resp.json()
        audios = data.get("audios") or []
        return {
            "audio_base64": str(audios[0]) if audios else str(data.get("audio_base64") or ""),
            "mime_type": "audio/wav",
            "voice_id": voice_id.strip(),
            "model": "sarvam-voice-clone-v1",
        }
