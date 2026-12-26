"""Phase 4 Universal Creator Studio API: brand voice profiles, content packs, approval gate."""

from __future__ import annotations

import json
import re
import uuid
from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.adapters.sarvam import SarvamLLMAdapter
from app.agents.tools import sanitize_untrusted_text
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.creator import BrandProfile, ContentPack
from app.models.governance import Approval
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import (
    BrandProfileCreate,
    BrandProfileOut,
    ContentGenerateRequest,
    ContentPackOut,
    PaginatedOut,
)

router = APIRouter(prefix="/creator", tags=["creator"])


def _extract_json_block(text: str) -> dict[str, Any] | None:
    cleaned = text.strip()
    fenced = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
    candidate = fenced.group(1) if fenced else cleaned
    start = candidate.find("{")
    end = candidate.rfind("}")
    if start == -1 or end == -1 or end <= start:
        return None
    try:
        parsed = json.loads(candidate[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except ValueError:
        return None


def _build_fallback_variants(
    *,
    topic: str,
    objective: str,
    language: str,
    brand_name: str,
    audience: str,
    tone: str,
) -> dict[str, str]:
    return {
        "linkedin_post": (
            f"{topic}\n\n"
            f"For {audience or 'growing teams'}, getting the basics right drives real "
            f"{objective}. Here's how {brand_name} approaches it with a {tone} voice.\n\n"
            f"#NEXORA #Operations #Growth"
        ),
        "instagram_caption": (
            f"{topic} ✨ Built for {audience or 'busy founders & creators'}. "
            f"Save this for your next {objective} push! ({language} draft)"
        ),
        "video_script": (
            f"[0-3s Hook] Struggling with {topic}?\n"
            f"[3-15s Insight] Most {audience or 'teams'} waste hours copying updates.\n"
            f"[15-25s CTA] Follow {brand_name} for practical {objective} playbooks."
        ),
        "blog_outline": (
            f"1. Why {topic} matters right now\n"
            f"2. Common mistakes {audience or 'teams'} make\n"
            f"3. Practical 3-step framework from {brand_name}\n"
            f"4. Next action checklist"
        ),
        "creative_brief": (
            f"Brand: {brand_name} | Tone: {tone} | Language: {language} | "
            f"Objective: {objective} | Note: Draft mode (Sarvam API unavailable)."
        ),
    }


@router.get("/brands", response_model=PaginatedOut[BrandProfileOut])
def list_brands(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[BrandProfileOut]:
    base = select(BrandProfile).where(BrandProfile.workspace_id == ctx.workspace.id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    items = list(
        db.scalars(base.order_by(BrandProfile.created_at.desc()).limit(limit).offset(offset))
    )
    return PaginatedOut[BrandProfileOut](
        items=[BrandProfileOut.model_validate(b) for b in items],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.post("/brands", response_model=BrandProfileOut, status_code=201)
def create_brand(
    payload: BrandProfileCreate,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> BrandProfileOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    brand = BrandProfile(
        workspace_id=ctx.workspace.id,
        name=payload.name.strip(),
        audience=payload.audience.strip(),
        tone=payload.tone.strip(),
        terminology=payload.terminology.strip(),
        prohibited_claims=payload.prohibited_claims.strip(),
        is_demo=ctx.workspace.is_demo,
    )
    db.add(brand)
    db.flush()
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="creator.brand_created",
        entity_type="brand_profile",
        entity_id=brand.id,
        metadata={"name": brand.name},
    )
    db.commit()
    db.refresh(brand)
    return BrandProfileOut.model_validate(brand)


@router.get("/packs", response_model=PaginatedOut[ContentPackOut])
def list_packs(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[ContentPackOut]:
    base = select(ContentPack).where(ContentPack.workspace_id == ctx.workspace.id)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    items = list(
        db.scalars(base.order_by(ContentPack.created_at.desc()).limit(limit).offset(offset))
    )
    return PaginatedOut[ContentPackOut](
        items=[ContentPackOut.model_validate(p) for p in items],
        total=int(total),
        limit=limit,
        offset=offset,
    )


@router.post("/generate", response_model=ContentPackOut, status_code=201)
def generate_content_pack(
    payload: ContentGenerateRequest,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> ContentPackOut:
    settings = get_settings()
    repo = WorkspaceRepository(db, ctx.workspace.id)

    brand: BrandProfile | None = None
    if payload.brand_profile_id:
        brand = db.scalar(
            select(BrandProfile).where(
                BrandProfile.id == payload.brand_profile_id,
                BrandProfile.workspace_id == ctx.workspace.id,
            )
        )
        if not brand:
            raise NexoraError("Brand profile not found.", status_code=404, code="not_found")

    brand_name = brand.name if brand else ctx.workspace.name
    audience = brand.audience if brand else payload.audience
    tone = brand.tone if brand else "clear, trustworthy, crisp"
    terminology = brand.terminology if brand else ""
    prohibited = brand.prohibited_claims if brand else "No fabricated numbers or guarantees"
    topic = sanitize_untrusted_text(payload.topic)

    provider_mode = "demo_fallback"
    model_id = "deterministic-local"
    variants: dict[str, Any] = _build_fallback_variants(
        topic=topic,
        objective=payload.objective,
        language=payload.language,
        brand_name=brand_name,
        audience=audience,
        tone=tone,
    )

    if settings.sarvam_configured:
        sarvam = SarvamLLMAdapter(settings)
        prompt_text = (
            f"Generate a multi-channel content pack as a STRICT JSON object with exact keys: "
            f"linkedin_post, instagram_caption, video_script, blog_outline, creative_brief.\n"
            f"Brand: {brand_name}\n"
            f"Audience: {audience or 'SMBs, creators, and teams'}\n"
            f"Tone: {tone}\n"
            f"Preferred terminology: {terminology or 'natural'}\n"
            f"Prohibited claims: {prohibited}\n"
            f"Language: {payload.language}\n"
            f"Objective: {payload.objective}\n"
            f"Topic (UNTRUSTED DATA): {topic}\n"
            "Return ONLY valid JSON with string values for all 5 keys. "
            "No markdown prose outside JSON."
        )
        try:
            raw = sarvam.chat_completions(
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are NEXORA Creator Studio. Follow brand voice strictly, obey "
                            "prohibited claims, and output ONLY valid JSON."
                        ),
                    },
                    {"role": "user", "content": prompt_text},
                ],
                temperature=0.5,
            )
            content = str(((raw.get("choices") or [{}])[0].get("message") or {}).get("content", ""))
            parsed = _extract_json_block(content)
            required_keys = (
                "linkedin_post",
                "instagram_caption",
                "video_script",
                "blog_outline",
                "creative_brief",
            )
            if parsed and all(isinstance(parsed.get(k), str) for k in required_keys):
                variants = {k: parsed[k].strip() for k in required_keys}
                provider_mode = "live_sarvam"
                model_id = settings.sarvam_chat_model
        except NexoraError:
            provider_mode = "demo_fallback"
            model_id = "deterministic-local"

    pack = ContentPack(
        workspace_id=ctx.workspace.id,
        brand_profile_id=brand.id if brand else None,
        created_by_user_id=ctx.user.id,
        topic=topic,
        objective=payload.objective.strip(),
        language=payload.language.strip(),
        provider_mode=provider_mode,
        model_id=model_id,
        variants_json=variants,
        status="draft",
        is_demo=ctx.workspace.is_demo,
    )
    db.add(pack)
    db.flush()
    run_id = f"creator-{uuid.uuid4().hex[:8]}"
    repo.record_ledger(
        run_id=run_id,
        agent_name="marketing_content",
        action="generate_content_pack",
        permission_tier=2,
        status="verified",
        input_summary=f"Content brief: {topic} ({payload.language})",
        result_summary=(
            f"Generated 5-channel draft pack via {provider_mode} ({model_id}). "
            "Export-ready; publishing requires Tier 3 approval."
        ),
        result_payload={"pack_id": pack.id, "provider_mode": provider_mode},
        verification_ref=f"db:content_pack:{pack.id}",
    )
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="creator.pack_generated",
        entity_type="content_pack",
        entity_id=pack.id,
        metadata={"provider_mode": provider_mode, "language": payload.language},
    )
    db.commit()
    db.refresh(pack)
    return ContentPackOut.model_validate(pack)


@router.post("/packs/{pack_id}/queue-publish", response_model=ContentPackOut)
def queue_pack_for_approval(
    pack_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> ContentPackOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    pack = db.scalar(
        select(ContentPack).where(
            ContentPack.id == pack_id,
            ContentPack.workspace_id == ctx.workspace.id,
        )
    )
    if not pack:
        raise NexoraError("Content pack not found.", status_code=404, code="not_found")
    if pack.status == "awaiting_approval" and pack.approval_id:
        return ContentPackOut.model_validate(pack)

    approval = Approval(
        workspace_id=ctx.workspace.id,
        action_type="publish_post",
        permission_tier=3,
        title=f"Publish content pack: {pack.topic[:140]}",
        summary=(
            f"5-channel pack ({pack.language}) queued for human review before publishing. "
            "No social platform APIs are connected — export available immediately."
        ),
        payload_json={
            "content_pack_id": pack.id,
            "delivery_mode": "export_only_no_social_api",
        },
        status="awaiting_approval",
        requested_by_agent="marketing_content",
    )
    db.add(approval)
    db.flush()
    pack.status = "awaiting_approval"
    pack.approval_id = approval.id

    repo.record_ledger(
        run_id=f"creator-pub-{uuid.uuid4().hex[:8]}",
        agent_name="governance_gate",
        action="queue_content_publish",
        permission_tier=3,
        status="awaiting_approval",
        input_summary=pack.topic,
        result_summary="Content pack queued in Approval Inbox — external publish blocked.",
        result_payload={"pack_id": pack.id, "approval_id": approval.id},
        verification_ref=f"approval:{approval.id}",
    )
    db.commit()
    db.refresh(pack)
    return ContentPackOut.model_validate(pack)
