"""Vyapar-Lite API: Party Khata (Udhaar/Baki), GST Tax Summary, CA CSV Export & Bill-to-Stock."""

from __future__ import annotations

import csv
import io
import re
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.tools import sanitize_untrusted_text
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.models.business import Product
from app.models.finance import Invoice
from app.models.vyapar import KhataEntry
from app.repositories.workspace_repo import WorkspaceRepository

router = APIRouter(prefix="/vyapar", tags=["vyapar"])


def _money(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class KhataCreateIn(BaseModel):
    party_name: str = Field(min_length=1, max_length=160)
    party_phone: str | None = Field(default=None, max_length=32)
    party_type: Literal["customer", "supplier"] = "customer"
    entry_type: Literal["credit_sale", "payment_received", "purchase", "payment_made"] = (
        "credit_sale"
    )
    amount_inr: Decimal = Field(gt=0, le=100000000)
    tax_inr: Decimal = Field(default=Decimal("0"), ge=0, le=10000000)
    note: str | None = Field(default=None, max_length=300)


class BillStockItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    qty: int = Field(ge=1, le=100000)
    rate_inr: Decimal = Field(default=Decimal("0"), ge=0)
    category: str = Field(default="General", max_length=80)
    unit: str = Field(default="pcs", max_length=32)


class StockFromBillIn(BaseModel):
    supplier: str | None = Field(default=None, max_length=160)
    tax_inr: Decimal = Field(default=Decimal("0"), ge=0)
    total_inr: Decimal = Field(default=Decimal("0"), ge=0)
    items: list[BillStockItemIn] = Field(min_length=1, max_length=60)


def record_khata_entry(
    db: Session,
    *,
    workspace_id: str,
    user_id: str,
    is_demo: bool,
    payload: KhataCreateIn,
) -> KhataEntry:
    entry = KhataEntry(
        workspace_id=workspace_id,
        party_name=sanitize_untrusted_text(payload.party_name.strip())[:160],
        party_phone=payload.party_phone.strip() if payload.party_phone else None,
        party_type=payload.party_type,
        entry_type=payload.entry_type,
        amount_inr=_money(payload.amount_inr),
        tax_inr=_money(payload.tax_inr),
        note=sanitize_untrusted_text(payload.note.strip())[:300] if payload.note else None,
        is_demo=is_demo,
    )
    db.add(entry)
    db.flush()
    WorkspaceRepository(db, workspace_id).record_audit(
        actor_user_id=user_id,
        event_type="khata.entry_created",
        entity_type="khata_entry",
        entity_id=entry.id,
        metadata={
            "party_name": entry.party_name,
            "entry_type": entry.entry_type,
            "amount_inr": float(entry.amount_inr),
        },
    )
    return entry


@router.get("/khata")
def list_khata(
    party_type: str | None = Query(default=None, max_length=24),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Party-wise Udhaar/Baki balances + chronological ledger."""
    q = select(KhataEntry).where(KhataEntry.workspace_id == ctx.workspace.id)
    if party_type in ("customer", "supplier"):
        q = q.where(KhataEntry.party_type == party_type)
    rows = list(db.scalars(q.order_by(KhataEntry.created_at.desc()).limit(300)))

    parties: dict[str, dict[str, Any]] = {}
    for r in rows:
        key = f"{r.party_type}:{r.party_name.strip().lower()}"
        if key not in parties:
            parties[key] = {
                "party_name": r.party_name,
                "party_phone": r.party_phone,
                "party_type": r.party_type,
                "balance_due_inr": Decimal("0"),
                "entry_count": 0,
            }
        amt = Decimal(r.amount_inr)
        if r.entry_type in ("credit_sale", "purchase"):
            parties[key]["balance_due_inr"] += amt
        else:
            parties[key]["balance_due_inr"] -= amt
        parties[key]["entry_count"] += 1

    party_summary = sorted(
        [
            {
                **p,
                "balance_due_inr": float(_money(p["balance_due_inr"])),
            }
            for p in parties.values()
        ],
        key=lambda x: abs(x["balance_due_inr"]),
        reverse=True,
    )
    total_receivable = sum(
        p["balance_due_inr"]
        for p in party_summary
        if p["party_type"] == "customer" and p["balance_due_inr"] > 0
    )
    total_payable = sum(
        p["balance_due_inr"]
        for p in party_summary
        if p["party_type"] == "supplier" and p["balance_due_inr"] > 0
    )
    return {
        "total_receivable_inr": round(total_receivable, 2),
        "total_payable_inr": round(total_payable, 2),
        "parties": party_summary,
        "entries": [
            {
                "id": r.id,
                "party_name": r.party_name,
                "party_phone": r.party_phone,
                "party_type": r.party_type,
                "entry_type": r.entry_type,
                "amount_inr": float(r.amount_inr),
                "tax_inr": float(r.tax_inr),
                "note": r.note,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows[:100]
        ],
    }


@router.post("/khata", status_code=201)
def create_khata_entry(
    payload: KhataCreateIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    entry = record_khata_entry(
        db,
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        is_demo=ctx.workspace.is_demo,
        payload=payload,
    )
    db.commit()
    db.refresh(entry)
    return {
        "id": entry.id,
        "party_name": entry.party_name,
        "party_type": entry.party_type,
        "entry_type": entry.entry_type,
        "amount_inr": float(entry.amount_inr),
        "note": entry.note,
        "created_at": entry.created_at.isoformat(),
    }


@router.get("/tax-summary")
def get_tax_summary(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """CA-ready GSTR-1 / GSTR-3B estimation from workspace invoices & supplier purchases."""
    invoices = list(
        db.scalars(select(Invoice).where(Invoice.workspace_id == ctx.workspace.id))
    )
    purchases = list(
        db.scalars(
            select(KhataEntry).where(
                KhataEntry.workspace_id == ctx.workspace.id,
                KhataEntry.entry_type == "purchase",
            )
        )
    )
    taxable_sales = sum((Decimal(i.subtotal_inr) for i in invoices), Decimal("0"))
    output_gst = sum((Decimal(i.tax_inr) for i in invoices), Decimal("0"))
    gross_sales = sum((Decimal(i.total_inr) for i in invoices), Decimal("0"))
    paid_sales = sum(
        (Decimal(i.total_inr) for i in invoices if i.status == "paid"), Decimal("0")
    )
    input_gst = sum((Decimal(p.tax_inr) for p in purchases), Decimal("0"))
    net_gst = max(Decimal("0"), output_gst - input_gst)
    half_output = _money(output_gst / Decimal("2"))

    return {
        "workspace_name": ctx.workspace.name,
        "invoice_count": len(invoices),
        "purchase_bill_count": len(purchases),
        "taxable_sales_inr": float(_money(taxable_sales)),
        "cgst_collected_inr": float(half_output),
        "sgst_collected_inr": float(half_output),
        "total_output_gst_inr": float(_money(output_gst)),
        "estimated_input_gst_inr": float(_money(input_gst)),
        "estimated_net_gst_payable_inr": float(_money(net_gst)),
        "gross_sales_inr": float(_money(gross_sales)),
        "collected_sales_inr": float(_money(paid_sales)),
        "pending_sales_inr": float(_money(gross_sales - paid_sales)),
        "disclaimer": "CA review draft only — verify HSN/GSTIN and file manually on GST portal.",
    }


@router.get("/tax-export.csv")
def export_tax_csv(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> Response:
    """Downloadable CA-ready CSV of all workspace invoices with CGST/SGST split."""
    invoices = list(
        db.scalars(
            select(Invoice)
            .where(Invoice.workspace_id == ctx.workspace.id)
            .order_by(Invoice.created_at.desc())
        )
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Invoice No",
            "Date",
            "Party / Customer",
            "Status",
            "Taxable Value (INR)",
            "GST Rate (%)",
            "CGST (INR)",
            "SGST (INR)",
            "Total GST (INR)",
            "Invoice Total (INR)",
            "Source",
        ]
    )
    for inv in invoices:
        half_tax = _money(Decimal(inv.tax_inr) / Decimal("2"))
        writer.writerow(
            [
                inv.invoice_number,
                inv.created_at.strftime("%Y-%m-%d"),
                inv.customer_name,
                inv.status,
                f"{Decimal(inv.subtotal_inr):.2f}",
                f"{Decimal(inv.tax_rate_pct):.2f}",
                f"{half_tax:.2f}",
                f"{half_tax:.2f}",
                f"{Decimal(inv.tax_inr):.2f}",
                f"{Decimal(inv.total_inr):.2f}",
                inv.source,
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="nexora-gst-{ctx.workspace.slug}.csv"'
        },
    )


def _slug_sku(name: str) -> str:
    clean = re.sub(r"[^A-Z0-9]+", "", name.upper())[:6] or "ITEM"
    return f"BL-{clean}"


@router.post("/stock-from-bill")
def add_stock_from_bill(
    payload: StockFromBillIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Increment or create products from a gemma4-scanned supplier bill (+ record ITC purchase)."""
    added = 0
    updated = 0
    for item in payload.items:
        clean_name = sanitize_untrusted_text(item.name.strip())[:180]
        if not clean_name:
            continue
        existing = db.scalar(
            select(Product).where(
                Product.workspace_id == ctx.workspace.id,
                Product.name.ilike(f"%{clean_name[:20]}%"),
            )
        )
        if existing:
            existing.stock_qty += item.qty
            if item.rate_inr > 0:
                existing.unit_price_inr = _money(item.rate_inr)
            updated += 1
        else:
            base_sku = _slug_sku(clean_name)
            sku = base_sku
            suffix = 1
            while db.scalar(
                select(Product).where(
                    Product.workspace_id == ctx.workspace.id, Product.sku == sku
                )
            ):
                suffix += 1
                sku = f"{base_sku}{suffix}"
            db.add(
                Product(
                    workspace_id=ctx.workspace.id,
                    sku=sku,
                    name=clean_name,
                    category=sanitize_untrusted_text(item.category),
                    unit_price_inr=_money(item.rate_inr),
                    stock_qty=item.qty,
                    reorder_level=5,
                    unit=sanitize_untrusted_text(item.unit),
                    supplier_name=payload.supplier,
                    is_demo=ctx.workspace.is_demo,
                )
            )
            added += 1

    if payload.supplier or payload.total_inr > 0 or payload.tax_inr > 0:
        record_khata_entry(
            db,
            workspace_id=ctx.workspace.id,
            user_id=ctx.user.id,
            is_demo=ctx.workspace.is_demo,
            payload=KhataCreateIn(
                party_name=payload.supplier or "Supplier Bill",
                party_type="supplier",
                entry_type="purchase",
                amount_inr=payload.total_inr if payload.total_inr > 0 else Decimal("1"),
                tax_inr=payload.tax_inr,
                note=f"Added {added} new + {updated} updated SKUs from scanned bill",
            ),
        )
    db.commit()
    return {"ok": True, "added_skus": added, "updated_skus": updated}
