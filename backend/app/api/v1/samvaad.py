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

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.tools import sanitize_untrusted_text
from app.core.config import get_settings
from app.core.db import get_db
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
