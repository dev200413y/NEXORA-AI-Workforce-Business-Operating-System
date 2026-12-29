"""Sarvam Cookbook Power Toolkit: Multi-sheet Excel, Safe Charts, Soundbox AI & PPTX Deck.

Zero dynamic code execution (no eval/exec). All downloads & insights come strictly from real
workspace database rows or validated Sarvam JSON specs.
"""

from __future__ import annotations

import io
import json
import re
from typing import Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.sarvam import SarvamLLMAdapter, SarvamTranslateAdapter
from app.agents.tools import sanitize_untrusted_text
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.business import Product
from app.models.finance import Invoice
from app.models.vyapar import KhataEntry

router = APIRouter(prefix="/toolkit", tags=["toolkit"])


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


def _workspace_snapshot(db: Session, workspace_id: str) -> dict[str, Any]:
    invoices = list(
        db.scalars(
            select(Invoice)
            .where(Invoice.workspace_id == workspace_id)
            .order_by(Invoice.created_at.desc())
        )
    )
    products = list(
        db.scalars(
            select(Product)
            .where(Product.workspace_id == workspace_id)
            .order_by(Product.created_at.desc())
        )
    )
    khata = list(
        db.scalars(
            select(KhataEntry)
            .where(KhataEntry.workspace_id == workspace_id)
            .order_by(KhataEntry.created_at.desc())
        )
    )
    gross_sales = sum((float(i.total_inr or 0) for i in invoices), 0.0)
    paid_sales = sum((float(i.total_inr or 0) for i in invoices if i.status == "paid"), 0.0)
    output_gst = sum((float(i.tax_inr or 0) for i in invoices), 0.0)
    receivable = sum(
        (float(e.amount_inr or 0) for e in khata if e.entry_type == "credit_sale"), 0.0
    ) - sum((float(e.amount_inr or 0) for e in khata if e.entry_type == "payment_received"), 0.0)
    payable = sum(
        (float(e.amount_inr or 0) for e in khata if e.entry_type == "purchase"), 0.0
    ) - sum((float(e.amount_inr or 0) for e in khata if e.entry_type == "payment_made"), 0.0)
    low_stock = [p for p in products if p.stock_qty <= p.reorder_level]
    return {
        "invoices": invoices,
        "products": products,
        "khata": khata,
        "gross_sales": round(gross_sales, 2),
        "paid_sales": round(paid_sales, 2),
        "pending_sales": round(max(0.0, gross_sales - paid_sales), 2),
        "output_gst": round(output_gst, 2),
        "receivable": round(max(0.0, receivable), 2),
        "payable": round(max(0.0, payable), 2),
        "low_stock": low_stock,
    }


@router.get("/charts")
def get_chart_spec(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return validated JSON chart series strictly aggregated from real workspace records."""
    snap = _workspace_snapshot(db, ctx.workspace.id)
    cat_map: dict[str, dict[str, float]] = {}
    for p in snap["products"]:
        cat = p.category or "General"
        if cat not in cat_map:
            cat_map[cat] = {"qty": 0.0, "value_inr": 0.0}
        cat_map[cat]["qty"] += float(p.stock_qty)
        cat_map[cat]["value_inr"] += float(p.stock_qty) * float(p.unit_price_inr or 0)

    inventory_by_category = [
        {"label": k, "qty": int(v["qty"]), "value_inr": round(v["value_inr"], 2)}
        for k, v in sorted(cat_map.items(), key=lambda kv: -kv[1]["value_inr"])
    ][:6]

    top_products = sorted(
        [
            {
                "label": p.name,
                "sku": p.sku,
                "stock_qty": p.stock_qty,
                "value_inr": round(float(p.stock_qty) * float(p.unit_price_inr or 0), 2),
            }
            for p in snap["products"]
        ],
        key=lambda item: -item["value_inr"],
    )[:6]

    return {
        "workspace_name": ctx.workspace.name,
        "sales_series": [
            {"label": "Gross Sales", "value_inr": snap["gross_sales"], "color": "#C7441B"},
            {"label": "Paid / Collected", "value_inr": snap["paid_sales"], "color": "#1E9E5A"},
            {"label": "Pending Bills", "value_inr": snap["pending_sales"], "color": "#D97706"},
            {"label": "Output GST", "value_inr": snap["output_gst"], "color": "#0E7C90"},
        ],
        "khata_series": [
            {"label": "Receivable (Udhaar)", "value_inr": snap["receivable"], "color": "#0E7C90"},
            {"label": "Payable (Suppliers)", "value_inr": snap["payable"], "color": "#B91C1C"},
        ],
        "inventory_by_category": inventory_by_category,
        "top_products": top_products,
        "counts": {
            "invoices": len(snap["invoices"]),
            "products": len(snap["products"]),
            "low_stock": len(snap["low_stock"]),
            "khata_entries": len(snap["khata"]),
        },
    }


@router.get("/workbook.xlsx")
def export_excel_workbook(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Export a clean 4-sheet Excel workbook (Summary, GST Invoices, Party Khata, Inventory)."""
    snap = _workspace_snapshot(db, ctx.workspace.id)
    wb = Workbook()
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)

    def style_header(ws: Any, headers: list[str]) -> None:
        ws.append(headers)
        for col_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = header_fill
            cell.font = header_font

    # Sheet 1: Summary
    ws_sum = wb.active
    assert ws_sum is not None
    ws_sum.title = "Summary"
    style_header(ws_sum, ["Metric", "Value (INR / Count)"])
    for row in [
        ("Workspace", ctx.workspace.name),
        ("Invoice Count", len(snap["invoices"])),
        ("Gross Sales (INR)", snap["gross_sales"]),
        ("Paid / Collected (INR)", snap["paid_sales"]),
        ("Pending Bills (INR)", snap["pending_sales"]),
        ("Output GST (INR)", snap["output_gst"]),
        ("CGST Collected (INR)", round(snap["output_gst"] / 2, 2)),
        ("SGST Collected (INR)", round(snap["output_gst"] / 2, 2)),
        ("Udhaar Receivable (INR)", snap["receivable"]),
        ("Supplier Payable (INR)", snap["payable"]),
        ("Total Products", len(snap["products"])),
        ("Low Stock SKUs", len(snap["low_stock"])),
    ]:
        ws_sum.append(list(row))
    ws_sum.column_dimensions["A"].width = 28
    ws_sum.column_dimensions["B"].width = 24

    # Sheet 2: Invoices (GST)
    ws_inv = wb.create_sheet("GST Invoices")
    style_header(
        ws_inv,
        ["Invoice #", "Customer", "Status", "Subtotal (INR)", "CGST", "SGST", "Total (INR)"],
    )
    for inv in snap["invoices"]:
        tax = float(inv.tax_inr or 0)
        ws_inv.append(
            [
                inv.invoice_number,
                inv.customer_name,
                inv.status,
                float(inv.subtotal_inr or 0),
                round(tax / 2, 2),
                round(tax / 2, 2),
                float(inv.total_inr or 0),
            ]
        )

    # Sheet 3: Party Khata
    ws_kh = wb.create_sheet("Party Khata")
    style_header(ws_kh, ["Party", "Role", "Entry Type", "Amount (INR)", "Tax (INR)", "Note"])
    for entry in snap["khata"]:
        ws_kh.append(
            [
                entry.party_name,
                entry.party_type,
                entry.entry_type,
                float(entry.amount_inr or 0),
                float(entry.tax_inr or 0),
                entry.note or "",
            ]
        )

    # Sheet 4: Inventory
    ws_prod = wb.create_sheet("Inventory")
    style_header(
        ws_prod,
        ["SKU", "Name", "Category", "Unit Price (INR)", "Stock Qty", "Reorder Level", "Expiry"],
    )
    for p in snap["products"]:
        ws_prod.append(
            [
                p.sku,
                p.name,
                p.category,
                float(p.unit_price_inr or 0),
                p.stock_qty,
                p.reorder_level,
                p.expiry_date or "",
            ]
        )

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="nexora-business-workbook.xlsx"'},
    )


class SoundboxInsightIn(BaseModel):
    language_code: str = Field(default="hi-IN", max_length=16)
    question: str = Field(default="", max_length=400)


@router.post("/soundbox/insights")
def soundbox_insights(
    payload: SoundboxInsightIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Paytm/PhonePe-inspired Indic Soundbox AI insight grounded in real workspace numbers."""
    snap = _workspace_snapshot(db, ctx.workspace.id)
    is_hi = payload.language_code.startswith("hi")
    base_summary = (
        f"Aaj tak {len(snap['invoices'])} bills se ₹{snap['gross_sales']:,.0f} ki sale hui hai, "
        f"₹{snap['receivable']:,.0f} udhaar baaki hai aur {len(snap['low_stock'])} item low stock "
        "mein hain. Payment reminders aur low-stock restock karne se bikri turant badhegi."
        if is_hi
        else f"Total sales stand at ₹{snap['gross_sales']:,.0f} across "
        f"{len(snap['invoices'])} invoices, ₹{snap['receivable']:,.0f} receivable, and "
        f"{len(snap['low_stock'])} low-stock item(s). Send gentle reminders and restock fast "
        "movers to grow sales."
    )
    settings = get_settings()
    model_used = "live-db-summary"
    spoken = base_summary
    if settings.sarvam_configured:
        try:
            q = sanitize_untrusted_text(payload.question.strip()) or "Give one crisp growth tip."
            prompt = (
                f"You are NEXORA Soundbox AI speaking to merchant '{ctx.workspace.name}'. "
                f"Use ONLY these real DB figures: gross_sales=₹{snap['gross_sales']:,.0f}, "
                f"paid=₹{snap['paid_sales']:,.0f}, pending=₹{snap['pending_sales']:,.0f}, "
                f"receivable_udhaar=₹{snap['receivable']:,.0f}, "
                f"invoices={len(snap['invoices'])}, products={len(snap['products'])}, "
                f"low_stock={len(snap['low_stock'])}. "
                f"Reply in 2 punchy, warm spoken sentences (max 38 words) in language code "
                f"{payload.language_code}. Question: {q}"
            )
            raw = SarvamLLMAdapter(settings).chat_completions(
                model="sarvam-105b-conversations",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.35,
                timeout_seconds=18.0,
            )
            txt = str(((raw.get("choices") or [{}])[0].get("message") or {}).get("content", ""))
            if txt.strip():
                spoken = txt.strip()[:360]
                model_used = "sarvam-105b-conversations"
        except NexoraError:
            pass

    return {
        "announcement": spoken,
        "language_code": payload.language_code,
        "model_id": model_used,
        "metrics": {
            "gross_sales_inr": snap["gross_sales"],
            "paid_sales_inr": snap["paid_sales"],
            "receivable_inr": snap["receivable"],
            "low_stock_count": len(snap["low_stock"]),
            "invoice_count": len(snap["invoices"]),
        },
    }


class DeckGenerateIn(BaseModel):
    topic: str = Field(min_length=4, max_length=300)
    language_code: str = Field(default="en-IN", max_length=16)
    slide_count: int = Field(default=6, ge=4, le=8)


@router.post("/deck.pptx")
def generate_pptx_deck(
    payload: DeckGenerateIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """AI Presentation Architect: Topic -> structured multilingual slides -> downloadable .pptx."""
    topic = sanitize_untrusted_text(payload.topic.strip())
    settings = get_settings()
    snap = _workspace_snapshot(db, ctx.workspace.id)

    fallback_slides = [
        {
            "title": topic[:60],
            "bullets": [
                f"Prepared for {ctx.workspace.name}",
                f"Live workspace snapshot: {len(snap['products'])} SKUs & "
                f"{len(snap['invoices'])} invoices",
                "Multilingual voice, vision & operations powered by Sarvam AI",
            ],
            "note": "Cover slide introducing the business vision and live traction.",
        },
        {
            "title": "Problem & Opportunity",
            "bullets": [
                "Manual bills, scattered chats & English-only software slow teams down",
                "Voice & camera workflows remove friction across 11 Indian languages",
                "Instant mobile-first visibility unlocks faster local execution",
            ],
            "note": "Explain the core customer pain point clearly.",
        },
        {
            "title": "Solution Architecture",
            "bullets": [
                "Saaras v4 STT + sarvam-105b-conversations + Bulbul v4-flash TTS",
                "gemma4 Vision for packets, bills & live screen-share assistance",
                "glm5.3-flash storefront builder + embeddinggemma-2 RAG Knowledge Base",
            ],
            "note": "Walk through the integrated platform workflow.",
        },
        {
            "title": "Traction & Operations",
            "bullets": [
                f"Recorded gross sales: ₹{snap['gross_sales']:,.0f}",
                f"Active inventory catalog: {len(snap['products'])} SKUs",
                f"Pending receivable udhaar: ₹{snap['receivable']:,.0f}",
            ],
            "note": "Real metrics pulled directly from the workspace database.",
        },
        {
            "title": "Growth & Next Steps",
            "bullets": [
                "Connect Gmail, Calendar, Drive, WhatsApp & Razorpay UPI links",
                "Launch Indic Soundbox announcements for every paid order",
                "Expand multi-language customer storefronts across Indian cities",
            ],
            "note": "Close with a clear roadmap and call to action.",
        },
    ][: payload.slide_count]

    slides: list[dict[str, Any]] = list(fallback_slides)
    if settings.sarvam_configured:
        try:
            prompt = (
                f"Create a crisp {payload.slide_count}-slide executive presentation on: '{topic}' "
                f"for '{ctx.workspace.name}'. "
                "Return ONE valid JSON object with key 'slides' containing an array of objects: "
                "{title (max 52 chars), bullets (array of 3-4 short punchy points, max 78 chars "
                "each), note (1-sentence speaker note)}. Return ONLY valid JSON."
            )
            raw = SarvamLLMAdapter(settings).chat_completions(
                model="sarvam-105b-conversations",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.4,
                timeout_seconds=25.0,
            )
            content = str(((raw.get("choices") or [{}])[0].get("message") or {}).get("content", ""))
            parsed = _extract_json(content)
            raw_slides = parsed.get("slides") if parsed else None
            if isinstance(raw_slides, list) and len(raw_slides) >= 3:
                cleaned_slides: list[dict[str, Any]] = []
                for s in raw_slides[: payload.slide_count]:
                    if not isinstance(s, dict) or not s.get("title"):
                        continue
                    bullets = [
                        sanitize_untrusted_text(str(b))[:95]
                        for b in (s.get("bullets") or [])
                        if str(b).strip()
                    ][:4]
                    cleaned_slides.append(
                        {
                            "title": sanitize_untrusted_text(str(s["title"]))[:72],
                            "bullets": bullets or ["Key takeaway"],
                            "note": sanitize_untrusted_text(str(s.get("note") or ""))[:220],
                        }
                    )
                if cleaned_slides:
                    slides = cleaned_slides
        except NexoraError:
            pass

    # Optional Mayura translation for Indic presentation decks!
    if settings.sarvam_configured and payload.language_code not in ("en-IN", "unknown", ""):
        tr = SarvamTranslateAdapter(settings)
        for s in slides:
            try:
                t_res = tr.translate(
                    text=s["title"],
                    source_language_code="en-IN",
                    target_language_code=payload.language_code,
                )
                if t_res.get("translated_text"):
                    s["title"] = str(t_res["translated_text"])[:90]
                joined = " || ".join(s["bullets"])
                b_res = tr.translate(
                    text=joined,
                    source_language_code="en-IN",
                    target_language_code=payload.language_code,
                )
                parts = [p.strip() for p in str(b_res.get("translated_text") or "").split("||")]
                if len(parts) == len(s["bullets"]):
                    s["bullets"] = parts
            except NexoraError:
                break

    # Build polished 16:9 PowerPoint deck
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    navy = RGBColor(17, 24, 39)
    warm_bg = RGBColor(250, 245, 240)
    terra = RGBColor(199, 68, 27)
    teal = RGBColor(14, 124, 144)
    slate = RGBColor(55, 65, 81)
    white = RGBColor(255, 255, 255)

    for idx, sl in enumerate(slides):
        slide = prs.slides.add_slide(blank)
        bg = slide.background.fill
        bg.solid()
        is_cover = idx == 0
        bg.fore_color.rgb = navy if is_cover else warm_bg

        # Accent bar
        bar = slide.shapes.add_shape(
            1,
            Inches(0),
            Inches(0),
            Inches(13.333 if is_cover else 0.22),
            Inches(0.2 if is_cover else 7.5),
        )
        bar.fill.solid()
        bar.fill.fore_color.rgb = terra if idx % 2 == 0 else teal
        bar.line.fill.background()

        # Title
        t_box = slide.shapes.add_textbox(
            Inches(0.9), Inches(1.9 if is_cover else 0.75), Inches(11.4), Inches(1.4)
        )
        tf = t_box.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = sl["title"]
        p.font.size = Pt(40 if is_cover else 30)
        p.font.bold = True
        p.font.color.rgb = white if is_cover else navy

        # Bullets
        b_box = slide.shapes.add_textbox(
            Inches(0.95), Inches(3.55 if is_cover else 2.2), Inches(11.0), Inches(4.1)
        )
        bf = b_box.text_frame
        bf.word_wrap = True
        for b_i, bullet in enumerate(sl["bullets"]):
            bp = bf.paragraphs[0] if b_i == 0 else bf.add_paragraph()
            bp.text = f"•  {bullet}"
            bp.font.size = Pt(20 if is_cover else 21)
            bp.font.color.rgb = RGBColor(226, 232, 240) if is_cover else slate
            bp.space_after = Pt(18)

        # Footer watermark
        f_box = slide.shapes.add_textbox(Inches(0.9), Inches(6.85), Inches(11.4), Inches(0.4))
        fp = f_box.text_frame.paragraphs[0]
        fp.text = f"NEXORA · Powered by Sarvam AI   |   Slide {idx + 1} / {len(slides)}"
        fp.font.size = Pt(11)
        fp.font.color.rgb = RGBColor(148, 163, 184)

        if sl.get("note"):
            slide.notes_slide.notes_text_frame.text = sl["note"]

    out = io.BytesIO()
    prs.save(out)
    out.seek(0)
    safe_slug = re.sub(r"[^a-z0-9]+", "-", topic.lower()).strip("-")[:32] or "deck"
    return StreamingResponse(
        out,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        headers={"Content-Disposition": f'attachment; filename="nexora-{safe_slug}.pptx"'},
    )
