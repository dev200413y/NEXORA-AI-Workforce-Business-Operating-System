"""Sarvam Samvaad webhook tools + public zero-app kirana storefront API.

Covers all 4 validated India-first SMB/Kirana pain points in ONE phone call:
  1. Simple voice/WhatsApp-style follow-up & contact logging (no complex CRM)
  2. Voice-to-website storefront with shop hours, city, contact & live products
  3. Zero-typing stock tracking with transparent low-stock & reorder suggestions
  4. Quick-commerce / kirana batch expiry alerts (expired & expiring <= 7 days)
"""

from __future__ import annotations

import hmac
import re
import uuid
from datetime import date
from decimal import Decimal
from typing import Any, Literal

import httpx
from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.tools import sanitize_untrusted_text
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.business import Product, SupportTicket
from app.models.tasks import ActionTask
from app.models.tenancy import Workspace
from app.models.vyapar import StoreConfig
from app.repositories.workspace_repo import WorkspaceRepository

router = APIRouter(tags=["samvaad"])


class SamvaadTaskToolIn(BaseModel):
    workspace_slug: str = Field(default="kaveri-retail-demo", max_length=120)
    title: str = Field(min_length=2, max_length=220)
    task_type: Literal["task", "follow_up", "reminder", "gmail_draft"] = "task"
    due_label: str = Field(default="Today", max_length=80)
    priority: Literal["low", "medium", "high"] = "medium"
    contact_name: str | None = Field(default=None, max_length=160)
    caller_phone: str | None = Field(default=None, max_length=40)


class SamvaadTicketToolIn(BaseModel):
    workspace_slug: str = Field(default="kaveri-retail-demo", max_length=120)
    subject: str = Field(min_length=3, max_length=220)
    description: str = Field(default="", max_length=1000)
    order_ref: str | None = Field(default=None, max_length=80)
    priority: Literal["low", "medium", "high", "urgent"] = "high"
    caller_phone: str | None = Field(default=None, max_length=40)


class SamvaadProductToolIn(BaseModel):
    workspace_slug: str = Field(default="kaveri-retail-demo", max_length=120)
    name: str = Field(min_length=2, max_length=200)
    price_inr: Decimal = Field(ge=0)
    stock_qty: int = Field(default=10, ge=0)
    reorder_level: int = Field(default=5, ge=0)
    category: str = Field(default="Store Item", max_length=100)
    unit: str = Field(default="pcs", max_length=32)
    expiry_date: str | None = Field(
        default=None,
        max_length=32,
        description="Optional batch expiry date in YYYY-MM-DD format.",
    )
    shop_hours: str | None = Field(default=None, max_length=120)
    shop_phone: str | None = Field(default=None, max_length=40)
    shop_city: str | None = Field(default=None, max_length=120)


def _verify_webhook_key(x_nexora_webhook_key: str | None) -> None:
    secret = get_settings().samvaad_webhook_secret.strip()
    if not secret:
        return
    if not x_nexora_webhook_key or not hmac.compare_digest(x_nexora_webhook_key, secret):
        raise NexoraError("Invalid webhook key.", status_code=401, code="invalid_webhook_key")


def _resolve_workspace(db: Session, slug: str) -> Workspace:
    ws = db.scalar(select(Workspace).where(Workspace.slug == slug.strip()))
    if not ws:
        raise NexoraError(f"Workspace '{slug}' not found.", status_code=404, code="not_found")
    return ws


def _expiry_info(expiry_str: str | None) -> tuple[int | None, str]:
    """Compute honest days-to-expiry and status ('none' | 'ok' | 'expiring_soon' | 'expired')."""
    if not expiry_str:
        return None, "none"
    try:
        exp = date.fromisoformat(expiry_str.strip())
    except ValueError:
        return None, "none"
    days = (exp - date.today()).days
    if days < 0:
        return days, "expired"
    if days <= 7:
        return days, "expiring_soon"
    return days, "ok"


def _reorder_qty(stock_qty: int, reorder_level: int) -> int:
    """Transparent heuristic: if at/below reorder point, suggest restoring to 3x reorder level."""
    if reorder_level <= 0 or stock_qty > reorder_level:
        return 0
    return max(reorder_level * 3 - stock_qty, reorder_level)


@router.post("/samvaad/tools/capture-task", status_code=201)
def samvaad_capture_task(
    payload: SamvaadTaskToolIn,
    x_nexora_webhook_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    _verify_webhook_key(x_nexora_webhook_key)
    ws = _resolve_workspace(db, payload.workspace_slug)
    task = ActionTask(
        workspace_id=ws.id,
        title=sanitize_untrusted_text(payload.title),
        task_type=payload.task_type,
        due_label=sanitize_untrusted_text(payload.due_label),
        priority=payload.priority,
        status="pending",
        contact_hint=(
            sanitize_untrusted_text(payload.contact_name) if payload.contact_name else None
        ),
        source="voice",
        language_code="auto",
        provider_mode="live_samvaad",
        model_id="sarvam-samvaad",
        raw_prompt=f"Samvaad call ({payload.caller_phone or 'caller'}): {payload.title}",
        is_demo=ws.is_demo,
    )
    db.add(task)
    db.flush()
    WorkspaceRepository(db, ws.id).record_ledger(
        run_id=f"samvaad-{uuid.uuid4().hex[:8]}",
        agent_name="sarvam_samvaad",
        action=f"call.capture_{payload.task_type}",
        permission_tier=2,
        status="verified",
        input_summary=payload.title,
        result_summary=f"Saved {payload.task_type} '{task.title}' for {task.due_label}.",
        result_payload={"task_id": task.id, "caller_phone": payload.caller_phone},
        verification_ref=f"db:action_task:{task.id}",
    )
    db.commit()
    return {
        "ok": True,
        "task_id": task.id,
        "spoken_reply": f"Done! I scheduled {task.title} for {task.due_label}.",
    }


@router.post("/samvaad/tools/create-ticket", status_code=201)
def samvaad_create_ticket(
    payload: SamvaadTicketToolIn,
    x_nexora_webhook_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    _verify_webhook_key(x_nexora_webhook_key)
    ws = _resolve_workspace(db, payload.workspace_slug)
    desc_parts = [sanitize_untrusted_text(payload.description)]
    if payload.order_ref:
        desc_parts.append(f"Order ref: {sanitize_untrusted_text(payload.order_ref)}")
    if payload.caller_phone:
        desc_parts.append(f"Caller: {sanitize_untrusted_text(payload.caller_phone)}")

    ticket = SupportTicket(
        workspace_id=ws.id,
        subject=sanitize_untrusted_text(payload.subject),
        description=" | ".join(p for p in desc_parts if p) or None,
        status="open",
        priority=payload.priority,
        channel="samvaad_phone",
        is_demo=ws.is_demo,
    )
    db.add(ticket)
    db.flush()
    WorkspaceRepository(db, ws.id).record_ledger(
        run_id=f"samvaad-{uuid.uuid4().hex[:8]}",
        agent_name="sarvam_samvaad",
        action="call.create_support_ticket",
        permission_tier=2,
        status="verified",
        input_summary=payload.subject,
        result_summary=f"Opened {payload.priority} support ticket from phone call.",
        result_payload={"ticket_id": ticket.id, "order_ref": payload.order_ref},
        verification_ref=f"db:ticket:{ticket.id}",
    )
    db.commit()
    return {
        "ok": True,
        "ticket_id": ticket.id,
        "spoken_reply": (
            f"Your support ticket for {ticket.subject} is logged. "
            "The business owner will review and follow up shortly."
        ),
    }


@router.post("/samvaad/tools/add-product", status_code=201)
def samvaad_add_storefront_product(
    payload: SamvaadProductToolIn,
    x_nexora_webhook_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Keypad-phone retailer onboarding: speak item + expiry + hours -> live storefront SKU."""
    _verify_webhook_key(x_nexora_webhook_key)
    ws = _resolve_workspace(db, payload.workspace_slug)

    # Update optional storefront profile details spoken on the same call.
    if payload.shop_hours:
        ws.shop_hours = sanitize_untrusted_text(payload.shop_hours)
    if payload.shop_phone:
        ws.shop_phone = sanitize_untrusted_text(payload.shop_phone)
    if payload.shop_city:
        ws.shop_city = sanitize_untrusted_text(payload.shop_city)

    clean_name = sanitize_untrusted_text(payload.name)
    slug_code = re.sub(r"[^A-Z0-9]+", "", clean_name.upper())[:6] or "ITEM"
    sku = f"VOX-{slug_code}-{uuid.uuid4().hex[:3].upper()}"
    days_left, exp_status = _expiry_info(payload.expiry_date)

    product = Product(
        workspace_id=ws.id,
        sku=sku,
        name=clean_name,
        category=sanitize_untrusted_text(payload.category),
        unit_price_inr=payload.price_inr,
        stock_qty=payload.stock_qty,
        reorder_level=payload.reorder_level,
        unit=sanitize_untrusted_text(payload.unit),
        supplier_name="Added via Phone Call",
        expiry_date=payload.expiry_date.strip() if payload.expiry_date else None,
        is_demo=ws.is_demo,
    )
    db.add(product)
    db.flush()
    WorkspaceRepository(db, ws.id).record_ledger(
        run_id=f"samvaad-{uuid.uuid4().hex[:8]}",
        agent_name="sarvam_samvaad",
        action="call.add_storefront_product",
        permission_tier=2,
        status="verified",
        input_summary=f"{clean_name} @ INR {payload.price_inr}",
        result_summary=f"Published live storefront item '{clean_name}' (SKU {sku}).",
        result_payload={
            "product_id": product.id,
            "sku": sku,
            "expiry_status": exp_status,
            "days_to_expiry": days_left,
        },
        verification_ref=f"db:product:{product.id}",
    )
    db.commit()

    exp_note = ""
    if exp_status == "expiring_soon":
        exp_note = f" Alert: expires in {days_left} day(s) — marked for clearance deal."
    elif exp_status == "expired":
        exp_note = " Alert: this batch is already expired — please remove from shelf."

    return {
        "ok": True,
        "sku": sku,
        "expiry_status": exp_status,
        "days_to_expiry": days_left,
        "storefront_path": f"/store/{ws.slug}",
        "spoken_reply": (
            f"Added {clean_name} at rupees {int(payload.price_inr)} to your live shop page!"
            + exp_note
        ),
    }


class SamvaadStockUpdateIn(BaseModel):
    workspace_slug: str = Field(default="kaveri-retail-demo", max_length=120)
    product_query: str = Field(min_length=1, max_length=160)
    quantity: int = Field(ge=0)
    mode: Literal["add", "subtract", "set"] = "add"
    expiry_date: str | None = Field(default=None, max_length=32)
    mfg_date: str | None = Field(default=None, max_length=32)
    unit_price_inr: Decimal | None = Field(default=None, ge=0)


@router.post("/samvaad/tools/update-stock")
def samvaad_update_stock(
    payload: SamvaadStockUpdateIn,
    x_nexora_webhook_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Update product stock qty/expiry/price by voice (add / subtract / set)."""
    _verify_webhook_key(x_nexora_webhook_key)
    ws = _resolve_workspace(db, payload.workspace_slug)
    q = payload.product_query.strip()
    pattern = f"%{q}%"
    product = db.scalar(
        select(Product).where(
            Product.workspace_id == ws.id,
            (Product.sku.ilike(pattern)) | (Product.name.ilike(pattern)),
        )
    )
    if not product:
        return {
            "ok": False,
            "spoken_reply": (
                f"I could not find '{q}' in your shop catalogue. Say add product to list it."
            ),
        }

    old_qty = product.stock_qty
    if payload.mode == "add":
        product.stock_qty = old_qty + payload.quantity
    elif payload.mode == "subtract":
        product.stock_qty = max(0, old_qty - payload.quantity)
    else:
        product.stock_qty = payload.quantity

    if payload.expiry_date:
        product.expiry_date = payload.expiry_date.strip()
    if payload.mfg_date:
        product.mfg_date = payload.mfg_date.strip()
    if payload.unit_price_inr is not None:
        product.unit_price_inr = payload.unit_price_inr

    days_left, exp_status = _expiry_info(product.expiry_date)
    reorder = _reorder_qty(product.stock_qty, product.reorder_level)
    WorkspaceRepository(db, ws.id).record_ledger(
        run_id=f"samvaad-{uuid.uuid4().hex[:8]}",
        agent_name="sarvam_samvaad",
        action=f"call.stock_{payload.mode}",
        permission_tier=2,
        status="verified",
        input_summary=f"{product.sku}: {payload.mode} {payload.quantity}",
        result_summary=f"Stock updated {old_qty} -> {product.stock_qty} {product.unit}.",
        result_payload={
            "product_id": product.id,
            "old_qty": old_qty,
            "new_qty": product.stock_qty,
            "expiry_status": exp_status,
        },
        verification_ref=f"db:product:{product.id}",
    )
    db.commit()

    alerts = []
    if reorder > 0:
        alerts.append(f"Low stock alert — consider ordering {reorder} {product.unit}.")
    if exp_status == "expiring_soon":
        alerts.append(f"Expires in {days_left} day(s).")
    elif exp_status == "expired":
        alerts.append("Alert: batch already expired.")
    alert_text = (" " + " ".join(alerts)) if alerts else ""

    return {
        "ok": True,
        "sku": product.sku,
        "name": product.name,
        "old_qty": old_qty,
        "new_qty": product.stock_qty,
        "expiry_status": exp_status,
        "recommended_reorder_qty": reorder,
        "spoken_reply": (
            f"Updated {product.name} stock from {old_qty} to {product.stock_qty} "
            f"{product.unit}.{alert_text}"
        ),
    }


@router.get("/samvaad/kirana-alerts/{workspace_slug}")
def get_kirana_alerts(
    workspace_slug: str,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Low-stock reorder suggestions + Zepto-style batch expiry / clearance alerts."""
    ws = _resolve_workspace(db, workspace_slug)
    products = list(db.scalars(select(Product).where(Product.workspace_id == ws.id)))

    low_stock: list[dict[str, Any]] = []
    expiring: list[dict[str, Any]] = []
    for p in products:
        reorder = _reorder_qty(p.stock_qty, p.reorder_level)
        if reorder > 0:
            low_stock.append(
                {
                    "sku": p.sku,
                    "name": p.name,
                    "stock_qty": p.stock_qty,
                    "reorder_level": p.reorder_level,
                    "recommended_reorder_qty": reorder,
                    "unit": p.unit,
                }
            )
        days, status = _expiry_info(p.expiry_date)
        if status in ("expired", "expiring_soon"):
            expiring.append(
                {
                    "sku": p.sku,
                    "name": p.name,
                    "expiry_date": p.expiry_date,
                    "days_to_expiry": days,
                    "expiry_status": status,
                    "stock_qty": p.stock_qty,
                    "suggested_action": (
                        "Remove from shelf immediately"
                        if status == "expired"
                        else "Flag as clearance deal on storefront"
                    ),
                }
            )

    return {
        "shop_name": ws.name,
        "low_stock_count": len(low_stock),
        "expiring_or_expired_count": len(expiring),
        "low_stock": low_stock,
        "expiring": expiring,
    }


@router.get("/storefront/{workspace_slug}")
def get_public_storefront(
    workspace_slug: str,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Public read-only catalogue page for zero-app keypad-phone retailers."""
    ws = _resolve_workspace(db, workspace_slug)
    products = list(
        db.scalars(
            select(Product)
            .where(Product.workspace_id == ws.id)
            .order_by(Product.created_at.desc())
            .limit(100)
        )
    )
    items: list[dict[str, Any]] = []
    expiring_count = 0
    low_stock_count = 0
    for p in products:
        days, exp_status = _expiry_info(p.expiry_date)
        reorder = _reorder_qty(p.stock_qty, p.reorder_level)
        if exp_status in ("expired", "expiring_soon"):
            expiring_count += 1
        if reorder > 0:
            low_stock_count += 1
        items.append(
            {
                "id": p.id,
                "sku": p.sku,
                "name": p.name,
                "category": p.category,
                "unit_price_inr": float(p.unit_price_inr),
                "stock_qty": p.stock_qty,
                "unit": p.unit,
                "in_stock": p.stock_qty > 0,
                "is_low_stock": reorder > 0,
                "recommended_reorder_qty": reorder,
                "expiry_date": p.expiry_date,
                "mfg_date": p.mfg_date,
                "batch_no": p.batch_no,
                "days_to_expiry": days,
                "expiry_status": exp_status,
            }
        )

    store_cfg = db.scalar(select(StoreConfig).where(StoreConfig.workspace_id == ws.id))
    return {
        "shop_name": ws.name,
        "shop_slug": ws.slug,
        "shop_hours": ws.shop_hours or "9:00 AM – 9:00 PM",
        "shop_phone": ws.shop_phone,
        "shop_city": ws.shop_city,
        "workspace_type": ws.workspace_type,
        "is_demo": ws.is_demo,
        "product_count": len(items),
        "low_stock_count": low_stock_count,
        "expiring_count": expiring_count,
        "store_config": (
            {
                "store_name": store_cfg.store_name,
                "hero_headline": store_cfg.hero_headline,
                "tagline": store_cfg.tagline,
                "business_type": store_cfg.business_type,
                "primary_color": store_cfg.primary_color,
                "bg_color": store_cfg.bg_color,
                "accent_color": store_cfg.accent_color,
                "delivery_badge": store_cfg.delivery_badge,
                "cta_label": store_cfg.cta_label,
                "whatsapp_number": store_cfg.whatsapp_number,
                "announcement": store_cfg.announcement,
                "highlights": list(store_cfg.highlights_json or []),
                "categories": list(store_cfg.categories_json or []),
                "showcase_products": list(store_cfg.showcase_products_json or []),
                "faqs": list(store_cfg.faqs_json or []),
                "model_id": store_cfg.model_id,
            }
            if store_cfg
            else None
        ),
        "products": items,
    }


def _normalize_in_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10 and digits[0] in "6789":
        return f"+91{digits}"
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    if raw.strip().startswith("+") and 10 <= len(digits) <= 15:
        return f"+{digits}"
    raise NexoraError(
        "Enter a valid phone number (e.g. 9876543210 or +919876543210).",
        status_code=400,
        code="invalid_phone_number",
    )


class SamvaadOutboundCallIn(BaseModel):
    phone_number: str = Field(min_length=10, max_length=24)
    reminder_text: str = Field(min_length=2, max_length=320)
    due_label: str = Field(default="Now", max_length=80)


@router.get("/samvaad/status")
def get_samvaad_status() -> dict[str, Any]:
    """Non-secret configuration status for Sarvam Samvaad outbound phone calls."""
    s = get_settings()
    return {
        "outbound_configured": s.samvaad_outbound_configured,
        "phone_number": s.samvaad_phone_number,
        "app_id": s.samvaad_app_id,
        "app_version": s.samvaad_app_version,
    }


def trigger_samvaad_outbound_call(
    *,
    phone_number: str,
    reminder_text: str,
    due_label: str,
    ctx: TenantContext,
    db: Session,
) -> dict[str, Any]:
    """Reusable helper that places a real instant call via Sarvam Samvaad Outbounds API."""
    if ctx.workspace.is_demo:
        raise NexoraError(
            "Sign in with Google or your own account to trigger live phone calls.",
            status_code=403,
            code="auth_required_for_call",
        )
    s = get_settings()
    if not s.samvaad_outbound_configured:
        raise NexoraError(
            "Add SAMVAAD_API_KEY in AWS ECS env vars (from Sarvam Voice Agents -> Settings -> "
            f"API Key) to ring phones live from {s.samvaad_phone_number}.",
            status_code=503,
            code="samvaad_api_key_missing",
        )
    to_number = _normalize_in_phone(phone_number)
    clean_text = sanitize_untrusted_text(reminder_text)
    url = (
        f"https://apps.sarvam.ai/api/outbounds/v1/orgs/{s.samvaad_org_id.strip()}"
        f"/workspaces/{s.samvaad_workspace_id.strip()}/outbounds"
    )
    body = {
        "app_config": {
            "app_id": s.samvaad_app_id.strip(),
            "app_version": s.samvaad_app_version,
            "connection_config": {
                "connection_id": s.samvaad_connection_id.strip(),
                "agent_phone_number": s.samvaad_phone_number.strip(),
            },
        },
        "user_config": {
            "user_phone_number": to_number,
        },
    }
    try:
        resp = httpx.post(
            url,
            headers={"X-API-Key": s.samvaad_api_key.strip(), "Content-Type": "application/json"},
            json=body,
            timeout=18.0,
        )
        if resp.status_code in (401, 403):
            raise NexoraError(
                "Sarvam rejected SAMVAAD_API_KEY — check Voice Agents -> Settings -> API Key.",
                status_code=403,
                code="samvaad_auth_failed",
            )
        if not resp.is_success:
            raise NexoraError(
                f"Sarvam outbound call failed (HTTP {resp.status_code}).",
                status_code=502,
                code="samvaad_call_failed",
            )
        data = resp.json() if resp.content else {}
    except NexoraError:
        raise
    except Exception as exc:
        raise NexoraError(f"Sarvam outbound error: {type(exc).__name__}", status_code=502) from exc

    repo = WorkspaceRepository(db, ctx.workspace.id)
    repo.record_ledger(
        run_id=f"call-{uuid.uuid4().hex[:8]}",
        agent_name="sarvam_samvaad",
        action="call.outbound_reminder",
        permission_tier=3,
        status="verified",
        input_summary=f"Call {to_number}: {clean_text}",
        result_summary=f"Triggered live call from {s.samvaad_phone_number} to {to_number}.",
        result_payload={"to_number": to_number, "from_number": s.samvaad_phone_number},
        verification_ref=f"samvaad:{data.get('id') or data.get('call_id') or 'initiated'}",
    )
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="samvaad.outbound_call_initiated",
        entity_type="phone_call",
        entity_id=to_number,
        metadata={
            "to_number": to_number,
            "from_number": s.samvaad_phone_number,
            "reminder_text": clean_text,
            "due_label": due_label,
            "workspace_name": ctx.workspace.name,
            "call_id": str(data.get("id") or data.get("call_id") or ""),
        },
    )
    db.commit()
    return {
        "ok": True,
        "from_number": s.samvaad_phone_number,
        "to_number": to_number,
        "reminder_text": clean_text,
        "call_id": data.get("id") or data.get("call_id"),
        "message": f"Calling {to_number} now from {s.samvaad_phone_number}!",
    }


@router.post("/samvaad/call-me", status_code=201)
def samvaad_outbound_call_me(
    payload: SamvaadOutboundCallIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Trigger a real instant outbound call from the user's rented Sarvam Samvaad line."""
    return trigger_samvaad_outbound_call(
        phone_number=payload.phone_number,
        reminder_text=payload.reminder_text,
        due_label=payload.due_label,
        ctx=ctx,
        db=db,
    )


def _lookup_call_context(phone: str, db: Session) -> dict[str, Any]:
    from datetime import UTC, datetime, timedelta

    from app.models.governance import AuditLog

    digits = re.sub(r"\D", "", phone or "")
    tail = digits[-10:] if len(digits) >= 10 else ""
    cutoff = datetime.now(UTC) - timedelta(minutes=15)
    matched: AuditLog | None = None
    if tail:
        rows = list(
            db.scalars(
                select(AuditLog)
                .where(
                    AuditLog.event_type == "samvaad.outbound_call_initiated",
                    AuditLog.created_at >= cutoff,
                )
                .order_by(AuditLog.created_at.desc())
                .limit(25)
            )
        )
        for row in rows:
            meta = row.metadata_json or {}
            to_digits = re.sub(r"\D", "", str(meta.get("to_number") or row.entity_id or ""))
            if to_digits.endswith(tail):
                matched = row
                break

    if not matched:
        return {
            "ok": True,
            "has_reminder": False,
            "reminder_text": "",
            "due_label": "",
            "workspace_name": "NEXORA",
            "greeting": (
                "Namaste! NEXORA Voice Assistant bol raha hoon. "
                "Aap task, reminder, stock update ya shop help ke liye bol sakte hain!"
            ),
        }

    meta = matched.metadata_json or {}
    reminder = str(meta.get("reminder_text") or "").strip()
    due = str(meta.get("due_label") or "").strip()
    ws_name = str(meta.get("workspace_name") or "NEXORA").strip()
    due_part = f" ({due})" if due else ""
    greeting = (
        f"Namaste! {ws_name} se aapka NEXORA reminder call hai: {reminder}{due_part}. "
        "Kya main ise complete mark kar doon ya koi aur reminder set karoon?"
        if reminder
        else f"Namaste! {ws_name} se NEXORA bol raha hoon. Bataiye kaise madad karoon?"
    )
    return {
        "ok": True,
        "has_reminder": bool(reminder),
        "reminder_text": reminder,
        "due_label": due,
        "workspace_name": ws_name,
        "greeting": greeting,
    }


@router.get("/samvaad/call-context")
def samvaad_call_context_get(
    phone: str = "",
    x_nexora_webhook_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Sarvam Samvaad On-Start Hook (GET): return exact reminder text before agent speaks."""
    _verify_webhook_key(x_nexora_webhook_key)
    return _lookup_call_context(phone, db)


class SamvaadCallContextIn(BaseModel):
    phone: str = ""
    user_phone_number: str = ""
    caller_phone: str = ""


@router.post("/samvaad/call-context")
def samvaad_call_context_post(
    payload: SamvaadCallContextIn,
    x_nexora_webhook_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Sarvam Samvaad On-Start Hook (POST): return exact reminder text before agent speaks."""
    _verify_webhook_key(x_nexora_webhook_key)
    num = payload.user_phone_number or payload.phone or payload.caller_phone
    return _lookup_call_context(num, db)
