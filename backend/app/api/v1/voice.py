"""Phase 5 Voice API: Sarvam Saaras v4 STT, Bulbul v4-flash TTS, and full Voice-to-Action loop."""

from __future__ import annotations

import re

import httpx
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.adapters.sarvam import (
    SarvamDictateAdapter,
    SarvamPrismAdapter,
    SarvamSTTAdapter,
    SarvamTranslateAdapter,
    SarvamTTSAdapter,
    SarvamVoiceCloneAdapter,
)
from app.agents.orchestrator import run_orchestrator
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.models.creator import VoiceInteraction
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import (
    PaginatedOut,
    VoiceAskOut,
    VoiceInteractionOut,
    VoiceSynthesizeOut,
    VoiceSynthesizeRequest,
    VoiceTranscribeOut,
)

router = APIRouter(prefix="/voice", tags=["voice"])


def _strip_markdown_for_tts(text: str) -> str:
    cleaned = re.sub(r"[`*_#>]+", "", text)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()[:1200]


@router.post("/transcribe", response_model=VoiceTranscribeOut)
async def transcribe_audio(
    file: UploadFile = File(...),
    language_code: str = Form(default="unknown"),
    mode: str = Form(default="codemix"),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> VoiceTranscribeOut:
    settings = get_settings()
    audio_bytes = await file.read()
    stt = SarvamSTTAdapter(settings)
    result = stt.transcribe(
        audio_bytes=audio_bytes,
        filename=file.filename or "recording.webm",
        content_type=file.content_type or "audio/webm",
        language_code=language_code,
        mode=mode,
    )
    record = VoiceInteraction(
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        direction="transcribe",
        language_code=result["language_code"],
        transcript=result["transcript"],
        stt_model=result["model"],
        status="verified",
    )
    db.add(record)
    WorkspaceRepository(db, ctx.workspace.id).record_audit(
        actor_user_id=ctx.user.id,
        event_type="voice.transcribed",
        entity_type="voice_interaction",
        entity_id=record.id,
        metadata={"language_code": result["language_code"], "model": result["model"]},
    )
    db.commit()
    return VoiceTranscribeOut(**result)


@router.post("/synthesize", response_model=VoiceSynthesizeOut)
def synthesize_speech(
    payload: VoiceSynthesizeRequest,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> VoiceSynthesizeOut:
    settings = get_settings()
    tts = SarvamTTSAdapter(settings)
    result = tts.synthesize(
        text=_strip_markdown_for_tts(payload.text),
        language_code=payload.language_code,
        speaker=payload.speaker,
        output_audio_codec=payload.output_audio_codec,
    )
    record = VoiceInteraction(
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        direction="synthesize",
        language_code=result["language_code"],
        reply_text=payload.text[:500],
        stt_model=settings.sarvam_stt_model,
        tts_model=result["model"],
        status="verified",
    )
    db.add(record)
    db.commit()
    return VoiceSynthesizeOut(**result)


@router.get("/stream-tts")
async def stream_tts_audio(
    text: str = Query(..., min_length=1, max_length=2000),
    language_code: str = Query(default="en-IN", max_length=16),
    speaker: str = Query(default="simran_enhi_customer", max_length=80),
) -> StreamingResponse:
    """Stream chunked audio/mpeg directly from Sarvam Bulbul v4-flash for low-latency playback."""
    settings = get_settings()
    cleaned = _strip_markdown_for_tts(text)
    if not settings.sarvam_configured or not cleaned:
        return StreamingResponse(iter(()), status_code=204, media_type="audio/mpeg")

    url = f"{settings.sarvam_api_base_url.rstrip('/')}/text-to-speech/stream"
    payload = {
        "text": cleaned,
        "target_language_code": language_code,
        "speaker": speaker,
        "model": settings.sarvam_tts_model,
        "output_audio_codec": "mp3",
    }
    headers = {
        "api-subscription-key": settings.sarvam_api_key.strip(),
        "Content-Type": "application/json",
    }

    async def _gen():
        async with (
            httpx.AsyncClient(timeout=30.0) as client,
            client.stream("POST", url, headers=headers, json=payload) as resp,
        ):
            if resp.status_code >= 400:
                return
            async for chunk in resp.aiter_bytes(chunk_size=4096):
                if chunk:
                    yield chunk

    return StreamingResponse(
        _gen(),
        media_type="audio/mpeg",
        headers={"Cache-Control": "no-store"},
    )


@router.post("/ask", response_model=VoiceAskOut)
async def voice_ask(
    file: UploadFile = File(...),
    language_code: str = Form(default="unknown"),
    tts_language_code: str = Form(default="en-IN"),
    speaker: str = Form(default="simran_enhi_customer"),
    context_scope: str = Form(default="all"),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> VoiceAskOut:
    """Full multilingual voice-to-action loop:
    audio -> Saaras v4 STT -> LangGraph Ask NEXORA -> Bulbul v4-flash TTS audio reply.
    """
    settings = get_settings()
    audio_bytes = await file.read()
    stt = SarvamSTTAdapter(settings)
    stt_res = stt.transcribe(
        audio_bytes=audio_bytes,
        filename=file.filename or "recording.webm",
        content_type=file.content_type or "audio/webm",
        language_code=language_code,
        mode="codemix",
    )
    transcript = stt_res["transcript"]

    safe_scope = (
        context_scope if context_scope in ("all", "inventory", "crm", "support") else "all"
    )
    run, conversation, assistant_msg = run_orchestrator(
        prompt=transcript or "Show workspace overview",
        context_scope=safe_scope,
        conversation_id=None,
        ctx=ctx,
        db=db,
    )

    tts_lang = tts_language_code
    detected = stt_res["language_code"]
    if tts_lang == "auto" and detected in (
        "bn-IN",
        "en-IN",
        "gu-IN",
        "hi-IN",
        "kn-IN",
        "ml-IN",
        "mr-IN",
        "od-IN",
        "pa-IN",
        "ta-IN",
        "te-IN",
    ):
        tts_lang = detected
    elif tts_lang == "auto":
        tts_lang = "en-IN"

    audio_base64: str | None = None
    mime_type: str | None = None
    tts_error: str | None = None
    try:
        tts = SarvamTTSAdapter(settings)
        tts_res = tts.synthesize(
            text=_strip_markdown_for_tts(assistant_msg.content),
            language_code=tts_lang,
            speaker=speaker,
            output_audio_codec="mp3",
        )
        audio_base64 = tts_res["audio_base64"]
        mime_type = tts_res["mime_type"]
    except Exception as exc:
        tts_error = f"Spoken reply unavailable: {type(exc).__name__}"

    record = VoiceInteraction(
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        direction="voice_ask",
        language_code=detected,
        transcript=transcript,
        reply_text=assistant_msg.content,
        stt_model=stt_res["model"],
        tts_model=settings.sarvam_tts_model if audio_base64 else None,
        agent_run_id=run.id,
        status=run.status,
    )
    db.add(record)
    db.commit()

    return VoiceAskOut(
        transcript=transcript,
        detected_language=detected,
        conversation_id=conversation.id,
        run_id=run.id,
        provider_mode=run.provider_mode,
        status=run.status,
        reply_text=assistant_msg.content,
        tool_results=run.tool_results_json,
        audio_base64=audio_base64,
        mime_type=mime_type,
        tts_error=tts_error,
    )


@router.get("/history", response_model=PaginatedOut[VoiceInteractionOut])
def list_voice_history(
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[VoiceInteractionOut]:
    base = select(VoiceInteraction).where(VoiceInteraction.workspace_id == ctx.workspace.id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    items = list(
        db.scalars(base.order_by(VoiceInteraction.created_at.desc()).limit(limit).offset(offset))
    )
    return PaginatedOut[VoiceInteractionOut](
        items=[VoiceInteractionOut.model_validate(item) for item in items],
        total=int(total),
        limit=limit,
        offset=offset,
    )


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    target_language_code: str = Field(default="hi-IN", max_length=16)
    source_language_code: str = Field(default="auto", max_length=16)
    mode: str = Field(default="modern-colloquial", max_length=40)


@router.post("/translate")
def translate_text(payload: TranslateRequest) -> dict[str, str]:
    """Translate storefront/UI text across Indian languages using Sarvam Mayura (mayura:v1)."""
    settings = get_settings()
    adapter = SarvamTranslateAdapter(settings)
    return adapter.translate(
        text=payload.text,
        target_language_code=payload.target_language_code,
        source_language_code=payload.source_language_code,
        mode=payload.mode,
    )


class TriageRequest(BaseModel):
    text: str = Field(min_length=2, max_length=1500)


@router.post("/triage")
def triage_with_prism(
    payload: TriageRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, object]:
    """Fast calibrated intent/priority decisioning via Sarvam Prism (POST /v2/systemone)."""
    del ctx
    settings = get_settings()
    adapter = SarvamPrismAdapter(settings)
    return adapter.triage_utterance(text=payload.text)


@router.post("/dictate")
async def dictate_audio(
    file: UploadFile = File(...),
    language_code: str = Form(default="auto"),
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, str]:
    """Clean punctuated speech-to-text via Sarvam Dictate (POST /v2/dictate)."""
    del ctx
    settings = get_settings()
    audio_bytes = await file.read()
    adapter = SarvamDictateAdapter(settings)
    return adapter.dictate(
        audio_bytes=audio_bytes,
        filename=file.filename or "clip.webm",
        content_type=file.content_type or "audio/webm",
        language_code=language_code,
    )


class CloneSpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1200)
    voice_id: str = Field(min_length=1, max_length=120)
    language_code: str = Field(default="hi-IN", max_length=16)


@router.post("/clone-profile")
async def create_cloned_voice(
    name: str = Form(..., min_length=2, max_length=80),
    file: UploadFile = File(...),
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, object]:
    """Create a reusable brand voice via Sarvam Content Studio (/voices/create)."""
    del ctx
    audio_bytes = await file.read()
    return SarvamVoiceCloneAdapter(get_settings()).create_voice(
        name=name,
        audio_bytes=audio_bytes,
        filename=file.filename or "sample.wav",
        content_type=file.content_type or "audio/wav",
    )


@router.post("/clone-speak")
def speak_cloned_voice(
    payload: CloneSpeakRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, object]:
    """Synthesize speech in a cloned brand voice via Sarvam Content Studio (/voices/clone)."""
    del ctx
    return SarvamVoiceCloneAdapter(get_settings()).clone_speak(
        text=payload.text,
        voice_id=payload.voice_id,
        language_code=payload.language_code,
    )
