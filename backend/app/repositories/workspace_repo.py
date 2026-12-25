"""Tenant-scoped repositories.

Every query requires an explicit workspace_id derived from the verified server session.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.logging import request_id_ctx
from app.models.business import Activity, Customer, Lead, Product, SupportTicket
from app.models.governance import AgentWorkLedger, Approval, AuditLog


class WorkspaceRepository:
    def __init__(self, db: Session, workspace_id: str) -> None:
        self.db = db
        self.workspace_id = workspace_id

    # --- Audit & Ledger ---
    def record_audit(
        self,
        *,
        actor_user_id: str | None,
        event_type: str,
        entity_type: str,
        entity_id: str,
        metadata: dict[str, Any] | None = None,
    ) -> AuditLog:
        entry = AuditLog(
            workspace_id=self.workspace_id,
            actor_user_id=actor_user_id,
            event_type=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            request_id=request_id_ctx.get("-"),
            metadata_json=metadata or {},
        )
        self.db.add(entry)
        return entry

    def record_ledger(
        self,
        *,
        run_id: str,
        agent_name: str,
        action: str,
        permission_tier: int,
        status: str,
        input_summary: str,
        result_summary: str,
        result_payload: dict[str, Any] | None = None,
        verification_ref: str | None = None,
    ) -> AgentWorkLedger:
        entry = AgentWorkLedger(
            workspace_id=self.workspace_id,
            run_id=run_id,
            agent_name=agent_name,
            action=action,
            permission_tier=permission_tier,
            status=status,
            input_summary=input_summary,
            result_summary=result_summary,
            result_payload_json=result_payload or {},
            verification_ref=verification_ref,
        )
        self.db.add(entry)
        return entry

    def list_ledger(self, *, limit: int = 50, offset: int = 0) -> tuple[list[AgentWorkLedger], int]:
        base = select(AgentWorkLedger).where(AgentWorkLedger.workspace_id == self.workspace_id)
        total = self.db.scalar(select(func.count()).select_from(base.subquery())) or 0
        items = list(
            self.db.scalars(
                base.order_by(AgentWorkLedger.created_at.desc()).limit(limit).offset(offset)
            )
        )
        return items, int(total)

    # --- Products ---
    def list_products(
        self,
        *,
        q: str | None = None,
        low_stock_only: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Product], int]:
        stmt = select(Product).where(Product.workspace_id == self.workspace_id)
        if q:
            pattern = f"%{q.strip()}%"
            stmt = stmt.where(
                or_(
                    Product.name.ilike(pattern),
                    Product.sku.ilike(pattern),
                    Product.category.ilike(pattern),
                )
            )
        if low_stock_only:
            stmt = stmt.where(Product.stock_qty <= Product.reorder_level)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = list(self.db.scalars(stmt.order_by(Product.name.asc()).limit(limit).offset(offset)))
        return items, int(total)

    def get_product(self, product_id: str) -> Product | None:
        return self.db.scalar(
            select(Product).where(
                Product.id == product_id,
                Product.workspace_id == self.workspace_id,
            )
        )

    def get_product_by_sku(self, sku: str) -> Product | None:
        return self.db.scalar(
            select(Product).where(
                Product.sku == sku,
                Product.workspace_id == self.workspace_id,
            )
        )

    # --- CRM ---
    def list_customers(self, *, limit: int = 50, offset: int = 0) -> tuple[list[Customer], int]:
        stmt = select(Customer).where(Customer.workspace_id == self.workspace_id)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = list(
            self.db.scalars(stmt.order_by(Customer.created_at.desc()).limit(limit).offset(offset))
        )
        return items, int(total)

    def list_leads(self, *, limit: int = 50, offset: int = 0) -> tuple[list[Lead], int]:
        stmt = select(Lead).where(Lead.workspace_id == self.workspace_id)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = list(
            self.db.scalars(stmt.order_by(Lead.created_at.desc()).limit(limit).offset(offset))
        )
        return items, int(total)

    def list_tickets(self, *, limit: int = 50, offset: int = 0) -> tuple[list[SupportTicket], int]:
        stmt = select(SupportTicket).where(SupportTicket.workspace_id == self.workspace_id)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = list(
            self.db.scalars(
                stmt.order_by(SupportTicket.created_at.desc()).limit(limit).offset(offset)
            )
        )
        return items, int(total)

    def list_activities(self, *, limit: int = 50, offset: int = 0) -> tuple[list[Activity], int]:
        stmt = select(Activity).where(Activity.workspace_id == self.workspace_id)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = list(
            self.db.scalars(stmt.order_by(Activity.created_at.desc()).limit(limit).offset(offset))
        )
        return items, int(total)

    # --- Approvals ---
    def list_approvals(
        self, *, status: str | None = None, limit: int = 50, offset: int = 0
    ) -> tuple[list[Approval], int]:
        stmt = select(Approval).where(Approval.workspace_id == self.workspace_id)
        if status:
            stmt = stmt.where(Approval.status == status)
        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = list(
            self.db.scalars(stmt.order_by(Approval.created_at.desc()).limit(limit).offset(offset))
        )
        return items, int(total)

    def get_approval(self, approval_id: str) -> Approval | None:
        return self.db.scalar(
            select(Approval).where(
                Approval.id == approval_id,
                Approval.workspace_id == self.workspace_id,
            )
        )

    # --- Summary counts ---
    def summary_counts(self) -> dict[str, int]:
        ws = self.workspace_id
        products = (
            self.db.scalar(select(func.count(Product.id)).where(Product.workspace_id == ws)) or 0
        )
        low_stock = (
            self.db.scalar(
                select(func.count(Product.id)).where(
                    Product.workspace_id == ws,
                    Product.stock_qty <= Product.reorder_level,
                )
            )
            or 0
        )
        customers = (
            self.db.scalar(select(func.count(Customer.id)).where(Customer.workspace_id == ws)) or 0
        )
        leads = self.db.scalar(select(func.count(Lead.id)).where(Lead.workspace_id == ws)) or 0
        open_tickets = (
            self.db.scalar(
                select(func.count(SupportTicket.id)).where(
                    SupportTicket.workspace_id == ws,
                    SupportTicket.status.in_(["open", "in_progress", "escalated"]),
                )
            )
            or 0
        )
        pending_approvals = (
            self.db.scalar(
                select(func.count(Approval.id)).where(
                    Approval.workspace_id == ws,
                    Approval.status == "awaiting_approval",
                )
            )
            or 0
        )
        return {
            "total_products": int(products),
            "low_stock_products": int(low_stock),
            "total_customers": int(customers),
            "total_leads": int(leads),
            "open_tickets": int(open_tickets),
            "pending_approvals": int(pending_approvals),
        }
