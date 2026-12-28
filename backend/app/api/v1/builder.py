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


def _niche_preset(prompt: str, workspace_name: str) -> dict[str, Any]:
    """Build a cohesive, niche-accurate preset palette & showcase catalog from prompt cues."""
    low = prompt.lower()
    if any(k in low for k in ("organic", "kirana", "grocery", "ration", "sabzi", "farm", "dal")):
        return {
            "store_name": "Prakriti Organic Kirana",
            "hero_headline": "Organic Kirana, Ghar Tak 30 Min",
            "tagline": (
                "Farm-fresh dals, cold-pressed oils, stone-ground atta & spices — "
                "zero preservatives, delivered fast to your doorstep."
            ),
            "business_type": "organic_kirana",
            "primary_color": "#2D6A4F",
            "bg_color": "#F1F7F4",
            "accent_color": "#C97B2E",
            "delivery_badge": "30-min local delivery",
            "cta_label": "Order on WhatsApp",
            "announcement": "Fresh harvest stock arrived today — free delivery above ₹499",
            "highlights": [
                "100% chemical-free staples",
                "Stone-ground fresh atta & masale",
                "Same-hour doorstep delivery",
            ],
            "categories": ["Staples & Dals", "Cold-Pressed Oils", "Atta & Millets", "Spices"],
            "showcase_products": [
                {
                    "name": "Organic Unpolished Toor Dal",
                    "category": "Staples & Dals",
                    "price_inr": 185,
                    "unit": "1 kg",
                    "badge": "Bestseller",
                    "description": "Sun-dried farm dal without artificial polish.",
                },
                {
                    "name": "Cold-Pressed Kachi Ghani Mustard Oil",
                    "category": "Cold-Pressed Oils",
                    "price_inr": 265,
                    "unit": "1 L",
                    "badge": "Wood Pressed",
                    "description": "Pure aromatic mustard oil extracted below 45°C.",
                },
                {
                    "name": "Chakki Fresh Sharbati Wheat Atta",
                    "category": "Atta & Millets",
                    "price_inr": 320,
                    "unit": "5 kg",
                    "badge": "Fresh Mill",
                    "description": "Stone-ground weekly for soft, nutritious rotis.",
                },
                {
                    "name": "Lakadong High-Curcumin Turmeric",
                    "category": "Spices",
                    "price_inr": 140,
                    "unit": "200 g",
                    "badge": "Single Origin",
                    "description": "Rich golden haldi sourced directly from small farms.",
                },
                {
                    "name": "Wild Forest Multiflora Raw Honey",
                    "category": "Staples & Dals",
                    "price_inr": 340,
                    "unit": "500 g",
                    "badge": "No Added Sugar",
                    "description": "Unheated raw honey packed with natural pollen.",
                },
                {
                    "name": "Organic Foxtail Millet (Kangni)",
                    "category": "Atta & Millets",
                    "price_inr": 155,
                    "unit": "1 kg",
                    "badge": "Gluten Free",
                    "description": "Clean unpolished millet rich in fiber and protein.",
                },
            ],
            "faqs": [
                {
                    "q": "How fast do you deliver locally?",
                    "a": (
                        "Orders placed within store hours arrive at your doorstep "
                        "in 30–45 minutes."
                    ),
                },
                {
                    "q": "Are staples really unpolished and preservative-free?",
                    "a": "Yes — every batch is sourced directly from verified organic growers.",
                },
            ],
        }
    if any(k in low for k in ("bakery", "cake", "bread", "dessert", "sweet", "mithai", "cafe")):
        return {
            "store_name": "Warm Hearth Bakery",
            "hero_headline": "Oven-Fresh Breads & Cakes Daily",
            "tagline": (
                "Handcrafted sourdough, eggless celebration cakes & flaky pastries "
                "baked fresh every morning."
            ),
            "business_type": "bakery",
            "primary_color": "#8C4A27",
            "bg_color": "#FBF5EE",
            "accent_color": "#D97706",
            "delivery_badge": "Same-day fresh bake",
            "cta_label": "Pre-Order on WhatsApp",
            "announcement": "Fresh sourdough batch out at 11 AM & 5 PM daily",
            "highlights": ["100% eggless options", "Zero palm oil", "Custom cake messages"],
            "categories": ["Breads", "Celebration Cakes", "Pastries", "Cookies"],
            "showcase_products": [
                {
                    "name": "Country Sourdough Loaf",
                    "category": "Breads",
                    "price_inr": 240,
                    "unit": "600 g",
                    "badge": "Fresh Batch",
                    "description": "24-hour slow fermented crust with airy crumb.",
                },
                {
                    "name": "Belgian Dark Chocolate Truffle Cake",
                    "category": "Celebration Cakes",
                    "price_inr": 690,
                    "unit": "500 g",
                    "badge": "Bestseller",
                    "description": "Rich eggless ganache sponge baked to order.",
                },
                {
                    "name": "Butter Garlic Herb Croissant",
                    "category": "Pastries",
                    "price_inr": 135,
                    "unit": "pc",
                    "badge": "Flaky",
                    "description": "Laminated with cultured butter and roasted garlic.",
                },
                {
                    "name": "Almond Jaggery Tea Cookies",
                    "category": "Cookies",
                    "price_inr": 195,
                    "unit": "250 g",
                    "badge": "No Refined Sugar",
                    "description": "Crisp whole-wheat cookies sweetened with desi gur.",
                },
            ],
            "faqs": [
                {
                    "q": "Can I order a custom birthday cake?",
                    "a": "Yes! Message us 4 hours ahead on WhatsApp for same-day custom cakes.",
                },
                {
                    "q": "Are all cakes available eggless?",
                    "a": "Yes, our entire cake menu is 100% eggless by default.",
                },
            ],
        }
    if any(k in low for k in ("pharmacy", "medical", "chemist", "medicine", "health", "clinic")):
        return {
            "store_name": "CarePlus Pharmacy",
            "hero_headline": "Trusted Medicines in 30 Minutes",
            "tagline": (
                "100% genuine batch-verified medicines, baby care & wellness essentials "
                "from your neighbourhood chemist."
            ),
            "business_type": "pharmacy",
            "primary_color": "#0F766E",
            "bg_color": "#F0FDFA",
            "accent_color": "#0284C7",
            "delivery_badge": "Batch-verified stock",
            "cta_label": "Send Prescription",
            "announcement": "Upload prescription or call for quick pharmacist guidance",
            "highlights": ["Genuine sealed packs", "Expiry checked daily", "Fast home delivery"],
            "categories": ["Daily Wellness", "First Aid", "Baby Care", "Immunity"],
            "showcase_products": [
                {
                    "name": "Digital Infrared Thermometer",
                    "category": "First Aid",
                    "price_inr": 899,
                    "unit": "1 unit",
                    "badge": "Certified",
                    "description": "Fast 1-second non-contact fever reading.",
                },
                {
                    "name": "Electrolyte ORS Hydration Sachet Pack",
                    "category": "Daily Wellness",
                    "price_inr": 120,
                    "unit": "pack of 5",
                    "badge": "Essential",
                    "description": "WHO-formula oral rehydration salts.",
                },
                {
                    "name": "Herbal Tulsi & Ginger Cough Syrup",
                    "category": "Immunity",
                    "price_inr": 135,
                    "unit": "100 ml",
                    "badge": "Non-Drowsy",
                    "description": "Soothing herbal relief without alcohol.",
                },
                {
                    "name": "Antiseptic First Aid Bandage Kit",
                    "category": "First Aid",
                    "price_inr": 249,
                    "unit": "1 box",
                    "badge": "Home Care",
                    "description": "24-piece travel-ready wound care kit.",
                },
            ],
            "faqs": [
                {
                    "q": "Do you check medicine expiry dates?",
                    "a": "Every order is manually checked for batch and expiry before dispatch.",
                },
                {
                    "q": "Can I share a prescription photo?",
                    "a": "Yes — tap Send Prescription to share securely on WhatsApp.",
                },
            ],
        }
    if any(k in low for k in ("fashion", "boutique", "saree", "kurta", "clothing", "apparel")):
        return {
            "store_name": "Kala Loom Studio",
            "hero_headline": "Handcrafted Wear, Made for Everyday",
            "tagline": (
                "Breathable cotton kurtas, festive sarees & artisan weaves "
                "curated directly from Indian looms."
            ),
            "business_type": "boutique",
            "primary_color": "#6D28D9",
            "bg_color": "#FAF7FF",
            "accent_color": "#BE185D",
            "delivery_badge": "Pan-India shipping",
            "cta_label": "Shop on WhatsApp",
            "announcement": "Festive edit live — easy 7-day size exchange",
            "highlights": ["Pure breathable fabrics", "Artisan direct looms", "Easy exchanges"],
            "categories": ["Kurtas", "Sarees", "Co-ords", "Dupattas"],
            "showcase_products": [
                {
                    "name": "Handblock Indigo Cotton Kurta",
                    "category": "Kurtas",
                    "price_inr": 1290,
                    "unit": "1 pc",
                    "badge": "New Arrival",
                    "description": "Jaipur handblock print on soft 60-count cotton.",
                },
                {
                    "name": "Chanderi Silk Blend Festive Saree",
                    "category": "Sarees",
                    "price_inr": 3450,
                    "unit": "1 saree",
                    "badge": "Bestseller",
                    "description": "Lightweight zari border weave with blouse piece.",
                },
                {
                    "name": "Ivory Mulmul Lounge Co-ord Set",
                    "category": "Co-ords",
                    "price_inr": 1850,
                    "unit": "1 set",
                    "badge": "Summer Edit",
                    "description": "Relaxed tailored fit in double-layered mulmul.",
                },
                {
                    "name": "Kota Doria Embroidered Dupatta",
                    "category": "Dupattas",
                    "price_inr": 890,
                    "unit": "1 pc",
                    "badge": "Handloom",
                    "description": "Sheer woven texture with delicate floral motif.",
                },
            ],
            "faqs": [
                {
                    "q": "Do you offer size exchanges?",
                    "a": "Yes, unused items can be exchanged within 7 days of delivery.",
                },
                {
                    "q": "Do you ship outside my city?",
                    "a": "Yes, insured pan-India shipping takes 3–5 business days.",
                },
            ],
        }
    return {
        "store_name": workspace_name,
        "hero_headline": f"Welcome to {workspace_name}",
        "tagline": (
            sanitize_untrusted_text(prompt.strip())[:140]
            or "Fresh quality essentials delivered fast to your door."
        ),
        "business_type": "retail",
        "primary_color": "#D94E2A",
        "bg_color": "#FFF8F6",
        "accent_color": "#0E7C90",
        "delivery_badge": "Same-day local delivery",
        "cta_label": "Order on WhatsApp",
        "announcement": "Special offers & live stock updated directly from the counter.",
        "highlights": [
            "Genuine MRP & fresh stock",
            "Fast local delivery",
            "Easy phone & WhatsApp ordering",
        ],
        "categories": ["Featured", "Bestsellers", "New Stock", "Deals"],
        "showcase_products": [],
        "faqs": [
            {"q": "How do I place an order?", "a": "Call or tap Order on WhatsApp for quick help."},
            {"q": "Do you offer delivery?", "a": "Yes, same-day local delivery is available."},
        ],
    }


def _clean_showcase_products(
    raw_items: Any, fallback_items: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    if not isinstance(raw_items, list):
        return fallback_items
    cleaned: list[dict[str, Any]] = []
    for item in raw_items:
        if not isinstance(item, dict) or not item.get("name"):
            continue
        try:
            price = max(1, float(item.get("price_inr") or 0))
        except (TypeError, ValueError):
            continue
        cleaned.append(
            {
                "name": sanitize_untrusted_text(str(item["name"]))[:90],
                "category": sanitize_untrusted_text(str(item.get("category") or "Featured"))[:40],
                "price_inr": round(price, 2),
                "unit": sanitize_untrusted_text(str(item.get("unit") or "1 pc"))[:24],
                "badge": sanitize_untrusted_text(str(item.get("badge") or ""))[:28] or None,
                "description": sanitize_untrusted_text(str(item.get("description") or ""))[:140],
            }
        )
        if len(cleaned) >= 8:
            break
    return cleaned if len(cleaned) >= 3 else fallback_items


def serialize_store_config(cfg: StoreConfig | None) -> dict[str, Any] | None:
    if not cfg:
        return None
    return {
        "store_name": cfg.store_name,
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
        "categories": list(cfg.categories_json or []),
        "showcase_products": list(cfg.showcase_products_json or []),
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
    """Generate a rich, niche-matched storefront theme & showcase catalog via glm5.3."""
    settings = get_settings()
    clean_prompt = sanitize_untrusted_text(prompt.strip())
    preset = _niche_preset(clean_prompt, workspace_name)
    fallback = {
        **preset,
        "whatsapp_number": shop_phone,
    }
    if not settings.sarvam_configured:
        return fallback, "deterministic-local", 0

    system = (
        f"You are an award-winning web designer building a polished Indian storefront website.\n"
        f"The user's workspace fallback name is '{workspace_name}', but INVENT a fitting brand "
        "store_name if the user names a niche (e.g. Organic Kirana, Bakery, Boutique).\n"
        "Return ONE valid JSON object with EXACT keys:\n"
        "- store_name (string, max 42 chars, matching the niche)\n"
        "- hero_headline (string, max 54 chars, crisp & appetizing)\n"
        "- tagline (string, max 130 chars)\n"
        "- business_type (string, e.g. organic_kirana, bakery, electronics, boutique, pharmacy)\n"
        "- primary_color (6-digit hex, rich readable brand color honoring user's color cue)\n"
        "- bg_color (6-digit hex, ultra-light harmonious tint matching primary_color)\n"
        "- accent_color (6-digit hex, warm complementary accent)\n"
        "- delivery_badge (string, max 36 chars, e.g. '30-min local delivery')\n"
        "- cta_label (string, max 28 chars, e.g. 'Order on WhatsApp')\n"
        "- announcement (string, max 100 chars, top promo banner)\n"
        "- highlights (array of 3 crisp trust chips, max 34 chars each)\n"
        "- categories (array of 4 short category names matching the products)\n"
        "- showcase_products (array of 6 realistic Indian catalog products matching the niche, "
        "each with {name, category, price_inr (realistic number), unit, badge, description})\n"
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
                cats = parsed.get("categories")
                faqs = parsed.get("faqs")
                showcase = _clean_showcase_products(
                    parsed.get("showcase_products"),
                    list(preset.get("showcase_products") or []),
                )
                clean_cats = [
                    sanitize_untrusted_text(str(x))[:36]
                    for x in (cats if isinstance(cats, list) else [])
                    if str(x).strip()
                ][:5]
                if not clean_cats and showcase:
                    seen: list[str] = []
                    for item in showcase:
                        c = item["category"]
                        if c not in seen:
                            seen.append(c)
                    clean_cats = seen[:5]
                data = {
                    "store_name": sanitize_untrusted_text(
                        str(parsed.get("store_name") or preset["store_name"])
                    )[:150],
                    "hero_headline": sanitize_untrusted_text(str(parsed["hero_headline"]))[:150],
                    "tagline": sanitize_untrusted_text(
                        str(parsed.get("tagline") or fallback["tagline"])
                    )[:260],
                    "business_type": sanitize_untrusted_text(
                        str(parsed.get("business_type") or preset["business_type"])
                    )[:60],
                    "primary_color": _safe_hex(
                        parsed.get("primary_color"), preset["primary_color"]
                    ),
                    "bg_color": _safe_hex(parsed.get("bg_color"), preset["bg_color"]),
                    "accent_color": _safe_hex(parsed.get("accent_color"), preset["accent_color"]),
                    "delivery_badge": sanitize_untrusted_text(
                        str(parsed.get("delivery_badge") or preset["delivery_badge"])
                    )[:110],
                    "cta_label": sanitize_untrusted_text(
                        str(parsed.get("cta_label") or preset["cta_label"])
                    )[:50],
                    "whatsapp_number": shop_phone,
                    "announcement": sanitize_untrusted_text(
                        str(parsed.get("announcement") or "")
                    )[:200]
                    or preset.get("announcement"),
                    "highlights": [
                        sanitize_untrusted_text(str(x))[:80]
                        for x in (hl if isinstance(hl, list) else [])
                    ][:4]
                    or fallback["highlights"],
                    "categories": clean_cats or list(preset.get("categories") or []),
                    "showcase_products": showcase,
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
    cfg.store_name = data.get("store_name")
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
    cfg.categories_json = data.get("categories") or []
    cfg.showcase_products_json = data.get("showcase_products") or []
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
