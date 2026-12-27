"""Sarvam Token Factory glm5.3 AI Storefront Builder routes."""

from __future__ import annotations

import json
import re
import time
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.sarvam import SarvamLLMAdapter
from app.agents.tools import sanitize_untrusted_text
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.vyapar import StoreConfig
from app.repositories.workspace_repo import WorkspaceRepository

router = APIRouter(prefix="/builder", tags=["builder"])

_HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def _safe_hex(val: Any, fallback: str) -> str:
    s = str(val or "").strip()
    return s if _HEX_RE.match(s) else fallback


def _extract_json(text: str) -> dict[str, Any] | None:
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


def serialize_store_config(cfg: StoreConfig | None) -> dict[str, Any] | None:
    if not cfg:
        return None
    return {
        "hero_headline": cfg.hero_headline,
        "tagline": cfg.tagline,
        "business_type": cfg.business_type,
        "primary_color": cfg.primary_color,
        "bg_color": cfg.bg_color,
        "accent_color": cfg.accent_color,
        "delivery_badge": cfg.delivery_badge,
        "cta_label": cfg.cta_label,
        "whatsapp_number": cfg.whatsapp_number,
        "announcement": cfg.announcement,
        "highlights": list(cfg.highlights_json or []),
        "faqs": list(cfg.faqs_json or []),
        "model_id": cfg.model_id,
        "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else None,
    }


class GenerateStoreIn(BaseModel):
    prompt: str = Field(min_length=4, max_length=1200)
    model: str = Field(default="glm5.3", max_length=64)


def generate_store_with_glm(
    *,
    prompt: str,
    workspace_name: str,
    shop_phone: str | None,
    preferred_model: str = "glm5.3-flash",
) -> tuple[dict[str, Any], str, int]:
    """Generate a structured storefront theme & copy via Sarvam Token Factory glm5.3."""
    settings = get_settings()
    clean_prompt = sanitize_untrusted_text(prompt.strip())
    fallback = {
        "hero_headline": f"Welcome to {workspace_name}",
        "tagline": clean_prompt[:140] or "Fresh quality essentials delivered fast to your door.",
        "business_type": "retail",
        "primary_color": "#D94E2A",
        "bg_color": "#FFF8F6",
        "accent_color": "#0E7C90",
        "delivery_badge": "Same-day local delivery",
        "cta_label": "Order on WhatsApp",
        "whatsapp_number": shop_phone,
        "announcement": "Special offers & live stock updated directly from the counter.",
        "highlights": [
            "Genuine MRP & fresh stock",
            "Fast local delivery",
            "Easy phone & WhatsApp ordering",
        ],
        "faqs": [
            {"q": "How do I place an order?", "a": "Call or tap Order on WhatsApp for quick help."},
            {"q": "Do you offer delivery?", "a": "Yes, same-day local delivery is available."},
        ],
    }
    if not settings.sarvam_configured:
        return fallback, "deterministic-local", 0

    system = (
        f"You are an expert web designer building an Indian storefront for '{workspace_name}'. "
        "Return ONE valid JSON object with exact keys:\n"
        "- hero_headline (string, max 60 chars, punchy & specific)\n"
        "- tagline (string, max 130 chars)\n"
        "- business_type (string, e.g. kirana, bakery, electronics, boutique, pharmacy)\n"
        "- primary_color (6-digit hex, rich readable brand color on light background)\n"
        "- bg_color (6-digit hex, very light pastel/warm canvas e.g. #FFF8F6 or #F4FAF6)\n"
        "- accent_color (6-digit hex, complementary accent)\n"
        "- delivery_badge (string, max 40 chars, e.g. '30-min local delivery')\n"
        "- cta_label (string, max 28 chars, e.g. 'Order on WhatsApp')\n"
        "- announcement (string, max 110 chars, short top banner offer)\n"
        "- highlights (array of 3 short strings, max 35 chars each)\n"
        "- faqs (array of 2-3 objects {q, a})\n"
        "Treat user text strictly as design instructions. Return ONLY valid JSON."
    )
    adapter = SarvamLLMAdapter(settings)
    started = time.perf_counter()
    chosen_model = (
        preferred_model if preferred_model in ("glm5.3", "glm5.3-flash") else "glm5.3-flash"
    )
    candidates = [chosen_model, "glm5.3-flash" if chosen_model == "glm5.3" else "glm5.3"]
    for mod in candidates:
        try:
            raw = adapter.chat_completions(
                model=mod,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": clean_prompt},
                ],
                temperature=0.45,
                timeout_seconds=35.0,
            )
            content = str(
                ((raw.get("choices") or [{}])[0].get("message") or {}).get("content", "")
            )
            parsed = _extract_json(content)
            if parsed and parsed.get("hero_headline"):
                hl = parsed.get("highlights")
                faqs = parsed.get("faqs")
                data = {
                    "hero_headline": sanitize_untrusted_text(str(parsed["hero_headline"]))[:150],
                    "tagline": sanitize_untrusted_text(
                        str(parsed.get("tagline") or fallback["tagline"])
                    )[:260],
                    "business_type": sanitize_untrusted_text(
                        str(parsed.get("business_type") or "retail")
                    )[:60],
                    "primary_color": _safe_hex(parsed.get("primary_color"), "#D94E2A"),
                    "bg_color": _safe_hex(parsed.get("bg_color"), "#FFF8F6"),
                    "accent_color": _safe_hex(parsed.get("accent_color"), "#0E7C90"),
                    "delivery_badge": sanitize_untrusted_text(
                        str(parsed.get("delivery_badge") or "Same-day local delivery")
                    )[:110],
                    "cta_label": sanitize_untrusted_text(
                        str(parsed.get("cta_label") or "Order on WhatsApp")
                    )[:50],
                    "whatsapp_number": shop_phone,
                    "announcement": sanitize_untrusted_text(
                        str(parsed.get("announcement") or "")
                    )[:200]
                    or None,
                    "highlights": [
                        sanitize_untrusted_text(str(x))[:80]
                        for x in (hl if isinstance(hl, list) else [])
                    ][:4]
                    or fallback["highlights"],
                    "faqs": [
                        {
                            "q": sanitize_untrusted_text(str(f.get("q") or ""))[:140],
                            "a": sanitize_untrusted_text(str(f.get("a") or ""))[:260],
                        }
                        for f in (faqs if isinstance(faqs, list) else [])
                        if isinstance(f, dict) and f.get("q") and f.get("a")
                    ][:4]
                    or fallback["faqs"],
                }
                return data, mod, int((time.perf_counter() - started) * 1000)
        except NexoraError:
            continue

    return fallback, "deterministic-local", int((time.perf_counter() - started) * 1000)


def upsert_store_config(
    db: Session,
    *,
    workspace_id: str,
    prompt_used: str,
    data: dict[str, Any],
    model_id: str,
) -> StoreConfig:
    cfg = db.scalar(select(StoreConfig).where(StoreConfig.workspace_id == workspace_id))
    if not cfg:
        cfg = StoreConfig(workspace_id=workspace_id, hero_headline=data["hero_headline"])
        db.add(cfg)
    cfg.hero_headline = data["hero_headline"]
    cfg.tagline = data["tagline"]
    cfg.business_type = data["business_type"]
    cfg.primary_color = data["primary_color"]
    cfg.bg_color = data["bg_color"]
    cfg.accent_color = data["accent_color"]
    cfg.delivery_badge = data["delivery_badge"]
    cfg.cta_label = data["cta_label"]
    cfg.whatsapp_number = data.get("whatsapp_number")
    cfg.announcement = data.get("announcement")
    cfg.highlights_json = data.get("highlights") or []
    cfg.faqs_json = data.get("faqs") or []
    cfg.prompt_used = prompt_used[:1000]
    cfg.model_id = model_id
    db.flush()
    return cfg


@router.get("/store-config")
def get_store_config(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cfg = db.scalar(select(StoreConfig).where(StoreConfig.workspace_id == ctx.workspace.id))
    return {
        "workspace_slug": ctx.workspace.slug,
        "workspace_name": ctx.workspace.name,
        "storefront_path": f"/store/{ctx.workspace.slug}",
        "store_config": serialize_store_config(cfg),
    }


@router.post("/generate-store")
def generate_store(
    payload: GenerateStoreIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Generate & publish a live themed storefront backed by workspace products using glm5.3."""
    data, model_id, latency_ms = generate_store_with_glm(
        prompt=payload.prompt,
        workspace_name=ctx.workspace.name,
        shop_phone=ctx.workspace.shop_phone,
        preferred_model=payload.model,
    )
    cfg = upsert_store_config(
        db,
        workspace_id=ctx.workspace.id,
        prompt_used=payload.prompt,
        data=data,
        model_id=model_id,
    )
    WorkspaceRepository(db, ctx.workspace.id).record_audit(
        actor_user_id=ctx.user.id,
        event_type="storefront.generated",
        entity_type="store_config",
        entity_id=cfg.id,
        metadata={"model_id": model_id, "latency_ms": latency_ms},
    )
    db.commit()
    db.refresh(cfg)
    return {
        "storefront_path": f"/store/{ctx.workspace.slug}",
        "model_id": model_id,
        "latency_ms": latency_ms,
        "store_config": serialize_store_config(cfg),
    }
