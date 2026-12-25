"""Tenant-scoped Products & Inventory endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.business import Product
from app.repositories.workspace_repo import WorkspaceRepository
from app.schemas.api import PaginatedOut, ProductCreate, ProductOut, ProductUpdate

router = APIRouter(prefix="/inventory", tags=["inventory"])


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
