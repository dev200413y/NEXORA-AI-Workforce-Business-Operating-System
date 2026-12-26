"""Tenant-scoped Products & Inventory endpoints + Sarvam gemma4 packet photo scanner."""

from __future__ import annotations

import base64
import json
import re
import time
from typing import Any

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from app.adapters.sarvam import SarvamLLMAdapter
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.business import Product
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import PaginatedOut, ProductCreate, ProductOut, ProductScanOut, ProductUpdate

router = APIRouter(prefix="/inventory", tags=["inventory"])

_ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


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


@router.get("/products", response_model=PaginatedOut[ProductOut])
def list_products(
    q: str | None = Query(default=None, max_length=120),
    low_stock_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> PaginatedOut[ProductOut]:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    items, total = repo.list_products(
        q=q, low_stock_only=low_stock_only, limit=limit, offset=offset
    )
    return PaginatedOut[ProductOut](
        items=[ProductOut.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("/products", response_model=ProductOut, status_code=201)
def create_product(
    payload: ProductCreate,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> ProductOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    sku = payload.sku.strip().upper()
    if repo.get_product_by_sku(sku):
        raise NexoraError(
            f"SKU '{sku}' already exists in this workspace.",
            status_code=409,
            code="duplicate_sku",
        )
    product = Product(
        workspace_id=ctx.workspace.id,
        sku=sku,
        name=payload.name.strip(),
        category=payload.category.strip(),
        unit_price_inr=payload.unit_price_inr,
        stock_qty=payload.stock_qty,
        reorder_level=payload.reorder_level,
        unit=payload.unit.strip(),
        supplier_name=payload.supplier_name.strip() if payload.supplier_name else None,
        mfg_date=payload.mfg_date.strip() if payload.mfg_date else None,
        expiry_date=payload.expiry_date.strip() if payload.expiry_date else None,
        batch_no=payload.batch_no.strip() if payload.batch_no else None,
        is_demo=ctx.workspace.is_demo,
    )
    db.add(product)
    db.flush()
    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="product.created",
        entity_type="product",
        entity_id=product.id,
        metadata={"sku": product.sku, "stock_qty": product.stock_qty},
    )
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.post("/scan-product", response_model=ProductScanOut)
async def scan_product_photo(
    file: UploadFile = File(...),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> ProductScanOut:
    """Scan a product packet/label photo via Sarvam V2 gemma4 vision (base64 inline URI).

    Extracts name, brand, category, MRP, MFD, expiry date, and batch number for human review.
    Never invents unreadable dates — unreadable fields stay null.
    """
    content_type = file.content_type or "image/jpeg"
    if content_type not in _ALLOWED_IMAGE_TYPES:
        raise NexoraError(
            f"Unsupported image type '{content_type}'. Use JPEG, PNG, or WebP.",
            status_code=400,
            code="unsupported_image_type",
        )
    image_bytes = await file.read()
    if not image_bytes:
        raise NexoraError("Uploaded image is empty.", status_code=400, code="empty_image")
    if len(image_bytes) > 8 * 1024 * 1024:
        raise NexoraError("Image exceeds 8 MB limit.", status_code=413, code="image_too_large")

    settings = get_settings()
    if not settings.sarvam_configured:
        raise NexoraError(
            "Sarvam Vision (gemma4) is not configured (missing SARVAM_API_KEY).",
            status_code=503,
            code="integration_not_configured",
        )

    encoded = base64.b64encode(image_bytes).decode("utf-8")
    data_uri = f"data:{content_type};base64,{encoded}"
    prompt = (
        "Read this Indian retail product packet / box / label carefully and extract ONLY "
        "clearly visible fields as a STRICT JSON object with exact keys:\n"
        "- name (string or null, e.g. 'Amul Taaza Toned Milk 500ml')\n"
        "- brand (string or null)\n"
        "- category (string or null, e.g. Dairy, Snacks, Beverages, Personal Care, Electrical)\n"
        "- mrp_inr (number or null, numeric MRP in INR)\n"
        "- unit (string or null, e.g. pcs, packs, kg, L)\n"
        "- mfg_date (string in YYYY-MM-DD format if clearly readable, else null)\n"
        "- expiry_date (string in YYYY-MM-DD format if clearly readable, else null; "
        "also read 'Best Before' / 'USE BY')\n"
        "- batch_no (string or null)\n"
        "- confidence_note (short 1-line note on any blurry/unreadable fields)\n"
        "NEVER guess dates or prices that are not visibly printed. Return ONLY valid JSON."
    )

    started = time.perf_counter()
    adapter = SarvamLLMAdapter(settings)
    raw = adapter.chat_completions(
        model="gemma4",
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": data_uri}},
                ],
            }
        ],
        temperature=0.1,
        timeout_seconds=45.0,
    )
    latency_ms = int((time.perf_counter() - started) * 1000)
    content = str(((raw.get("choices") or [{}])[0].get("message") or {}).get("content", ""))
    parsed = _extract_json(content) or {}

    mrp_val = parsed.get("mrp_inr")
    mrp_num: float | None = None
    if isinstance(mrp_val, (int, float)):
        mrp_num = float(mrp_val)

    WorkspaceRepository(db, ctx.workspace.id).record_audit(
        actor_user_id=ctx.user.id,
        event_type="product.photo_scanned",
        entity_type="image",
        entity_id="gemma4",
        metadata={"latency_ms": latency_ms, "name": parsed.get("name")},
    )
    db.commit()

    return ProductScanOut(
        model="gemma4",
        name=str(parsed["name"]).strip() if parsed.get("name") else None,
        brand=str(parsed["brand"]).strip() if parsed.get("brand") else None,
        category=str(parsed["category"]).strip() if parsed.get("category") else None,
        mrp_inr=mrp_num,
        unit=str(parsed["unit"]).strip() if parsed.get("unit") else None,
        mfg_date=str(parsed["mfg_date"]).strip() if parsed.get("mfg_date") else None,
        expiry_date=str(parsed["expiry_date"]).strip() if parsed.get("expiry_date") else None,
        batch_no=str(parsed["batch_no"]).strip() if parsed.get("batch_no") else None,
        confidence_note=str(
            parsed.get("confidence_note") or "Verify extracted MRP, MFD & expiry before saving."
        ),
        requires_human_review=True,
        latency_ms=latency_ms,
    )


@router.get("/products/{product_id}", response_model=ProductOut)
def get_product(
    product_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> ProductOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    product = repo.get_product(product_id)
    if not product:
        raise NexoraError("Product not found.", status_code=404, code="not_found")
    return ProductOut.model_validate(product)


@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: str,
    payload: ProductUpdate,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> ProductOut:
    repo = WorkspaceRepository(db, ctx.workspace.id)
    product = repo.get_product(product_id)
    if not product:
        raise NexoraError("Product not found.", status_code=404, code="not_found")

    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(product, field, value)

    repo.record_audit(
        actor_user_id=ctx.user.id,
        event_type="product.updated",
        entity_type="product",
        entity_id=product.id,
        metadata={"sku": product.sku, "fields": list(changes.keys())},
    )
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)
