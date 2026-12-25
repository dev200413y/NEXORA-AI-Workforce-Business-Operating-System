"""Idempotent seed script creating two strictly isolated demo workspaces."""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import select

from app.adapters.registry import collect_integration_health
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models.business import Activity, Customer, Lead, Product, SupportTicket
from app.models.governance import AgentWorkLedger, Approval, AuditLog, Integration
from app.models.tenancy import Organization, User, Workspace, WorkspaceMember

DEMO_PASSWORD = "nexora-demo-2026"
RETAIL_DEMO_EMAIL = "owner@kaveri-retail.demo"
CREATOR_DEMO_EMAIL = "mehta@apex-studio.demo"


def _ensure_org_user_ws(
    db,
    *,
    org_slug: str,
    org_name: str,
    ws_slug: str,
    ws_name: str,
    ws_type: str,
    email: str,
    full_name: str,
) -> tuple[User, Workspace, bool]:
    existing_ws = db.scalar(select(Workspace).where(Workspace.slug == ws_slug))
    existing_user = db.scalar(select(User).where(User.email == email))
    if existing_ws and existing_user:
        return existing_user, existing_ws, False

    org = db.scalar(select(Organization).where(Organization.slug == org_slug))
    if not org:
        org = Organization(name=org_name, slug=org_slug, plan_tier="demo")
        db.add(org)
        db.flush()

    if not existing_user:
        existing_user = User(
            email=email,
            full_name=full_name,
            password_hash=hash_password(DEMO_PASSWORD),
            is_active=True,
            is_demo=True,
        )
        db.add(existing_user)
        db.flush()

    if not existing_ws:
        existing_ws = Workspace(
            organization_id=org.id,
            name=ws_name,
            slug=ws_slug,
            workspace_type=ws_type,
            is_demo=True,
        )
        db.add(existing_ws)
        db.flush()

    membership = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == existing_ws.id,
            WorkspaceMember.user_id == existing_user.id,
        )
    )
    if not membership:
        db.add(
            WorkspaceMember(
                workspace_id=existing_ws.id,
                user_id=existing_user.id,
                role="owner",
            )
        )
    db.flush()
    return existing_user, existing_ws, True


def _sync_integrations(db, workspace_id: str) -> None:
    settings = get_settings()
    for health in collect_integration_health(settings):
        row = db.scalar(
            select(Integration).where(
                Integration.workspace_id == workspace_id,
                Integration.provider == health.provider,
            )
        )
        if not row:
            db.add(
                Integration(
                    workspace_id=workspace_id,
                    provider=health.provider,
                    display_name=health.display_name,
                    category=health.category,
                    status=health.status,
                    scopes_json=health.scopes,
                    last_health_check_at=health.checked_at,
                    last_error=health.last_error,
                    config_meta_json=health.meta,
                )
            )


def seed_database() -> None:
    with SessionLocal() as db:
        # Workspace 1: Retail / SMB Demo
        retail_user, retail_ws, retail_created = _ensure_org_user_ws(
            db,
            org_slug="kaveri-retail-org",
            org_name="Kaveri Retail Co. (Demo)",
            ws_slug="kaveri-retail-demo",
            ws_name="Kaveri Retail Co.",
            ws_type="business",
            email=RETAIL_DEMO_EMAIL,
            full_name="Ananya Rao (Demo Owner)",
        )
        _sync_integrations(db, retail_ws.id)

        if retail_created:
            cust1 = Customer(
                workspace_id=retail_ws.id,
                name="Rohan Deshmukh",
                email="rohan@deshmukh-homes.example",
                phone="+91-98200-00112",
                company="Deshmukh Interiors",
                notes="Repeat wholesale buyer for smart lighting and hardware.",
                is_demo=True,
            )
            cust2 = Customer(
                workspace_id=retail_ws.id,
                name="Priya Nair",
                email="priya@malabar-cafe.example",
                phone="+91-98450-00981",
                company="Malabar Roast Cafe",
                notes="Prefers WhatsApp reminders once connected.",
                is_demo=True,
            )
            db.add_all([cust1, cust2])
            db.flush()

            db.add_all(
                [
                    Product(
                        workspace_id=retail_ws.id,
                        sku="KVR-LED-12W",
                        name="Warm White Smart LED Panel 12W",
                        category="Lighting",
                        unit_price_inr=Decimal("849.00"),
                        stock_qty=42,
                        reorder_level=15,
                        unit="pcs",
                        supplier_name="Surya Electricals",
                        is_demo=True,
                    ),
                    Product(
                        workspace_id=retail_ws.id,
                        sku="KVR-MTR-25A",
                        name="Modular Surge Protector Strip 25A",
                        category="Electrical",
                        unit_price_inr=Decimal("1290.00"),
                        stock_qty=6,
                        reorder_level=12,
                        unit="pcs",
                        supplier_name="Deccan Power Corp",
                        is_demo=True,
                    ),
                    Product(
                        workspace_id=retail_ws.id,
                        sku="KVR-COF-BR1",
                        name="Commercial Thermal Carafe 2L",
                        category="Hospitality",
                        unit_price_inr=Decimal("2450.00"),
                        stock_qty=3,
                        reorder_level=8,
                        unit="units",
                        supplier_name="Coastal Warehousing",
                        is_demo=True,
                    ),
                    Product(
                        workspace_id=retail_ws.id,
                        sku="KVR-SNR-PIR",
                        name="Occupancy Motion Sensor Switch",
                        category="Automation",
                        unit_price_inr=Decimal("675.00"),
                        stock_qty=28,
                        reorder_level=10,
                        unit="pcs",
                        supplier_name="Surya Electricals",
                        is_demo=True,
                    ),
                ]
            )

            lead1 = Lead(
                workspace_id=retail_ws.id,
                customer_id=cust1.id,
                title="Bulk Smart LED quote for 3 Pune showrooms",
                contact_name="Rohan Deshmukh",
                contact_email="rohan@deshmukh-homes.example",
                source="demo_inbound_call",
                status="qualified",
                value_inr=Decimal("145000.00"),
                owner_user_id=retail_user.id,
                notes="Requested delivery ETA before 15 January.",
                is_demo=True,
            )
            lead2 = Lead(
                workspace_id=retail_ws.id,
                title="Hospitality carafe restock enquiry",
                contact_name="Vikram Kulkarni",
                contact_email="vikram@banyan-bistro.example",
                source="web_form",
                status="new",
                value_inr=Decimal("39200.00"),
                owner_user_id=retail_user.id,
                is_demo=True,
            )
            db.add_all([lead1, lead2])
            db.flush()

            ticket1 = SupportTicket(
                workspace_id=retail_ws.id,
                customer_id=cust2.id,
                subject="Delayed dispatch update for thermal carafe order",
                description="Demo ticket: customer asked for expected arrival window.",
                status="open",
                priority="high",
                channel="phone_demo",
                is_demo=True,
            )
            db.add(ticket1)
            db.flush()

            db.add(
                Activity(
                    workspace_id=retail_ws.id,
                    customer_id=cust1.id,
                    lead_id=lead1.id,
                    activity_type="stock_check_logged",
                    summary="Demo seed: verified 42 pcs of KVR-LED-12W available for quote.",
                    status="verified",
                    source_agent="operations_inventory",
                    created_by_user_id=retail_user.id,
                )
            )

            db.add_all(
                [
                    Approval(
                        workspace_id=retail_ws.id,
                        action_type="send_email",
                        permission_tier=3,
                        title="Send restock quote email to Deshmukh Interiors",
                        summary=(
                            "Draft email ready for 150x KVR-LED-12W. Blocked until owner approves "
                            "and Gmail OAuth is connected."
                        ),
                        payload_json={
                            "to": "rohan@deshmukh-homes.example",
                            "subject": "Quote: Warm White Smart LED Panel 12W (Demo)",
                            "delivery_mode": "draft_only_no_provider",
                        },
                        status="awaiting_approval",
                        requested_by_agent="sales_crm",
                    ),
                    Approval(
                        workspace_id=retail_ws.id,
                        action_type="send_supplier_reminder",
                        permission_tier=3,
                        title="Notify Coastal Warehousing about low KVR-COF-BR1 stock",
                        summary=(
                            "Stock is 3/8 reorder level. Requires explicit approval before "
                            "outbound reminder."
                        ),
                        payload_json={
                            "supplier": "Coastal Warehousing",
                            "sku": "KVR-COF-BR1",
                            "current_qty": 3,
                            "reorder_level": 8,
                        },
                        status="awaiting_approval",
                        requested_by_agent="operations_inventory",
                    ),
                ]
            )

            db.add_all(
                [
                    AgentWorkLedger(
                        workspace_id=retail_ws.id,
                        run_id="demo-seed-run-001",
                        agent_name="core_orchestrator",
                        action="workspace_bootstrap",
                        permission_tier=1,
                        status="verified",
                        input_summary="Seed Kaveri Retail demo workspace foundation",
                        result_summary=(
                            "Created 4 products (2 low-stock), 2 customers, 2 leads, "
                            "1 ticket, 2 pending approvals."
                        ),
                        result_payload_json={"is_demo": True, "phase": 1},
                        verification_ref="seed:kaveri-retail-demo:v1",
                    ),
                    AgentWorkLedger(
                        workspace_id=retail_ws.id,
                        run_id="demo-seed-run-002",
                        agent_name="sales_crm",
                        action="draft_outbound_email",
                        permission_tier=3,
                        status="awaiting_approval",
                        input_summary="Prepare quote email for Deshmukh Interiors",
                        result_summary="Draft queued in Approval Inbox — external send blocked.",
                        result_payload_json={
                            "delivery_blocked": True,
                            "reason": "approval_required",
                        },
                        verification_ref="policy:tier3-gate",
                    ),
                ]
            )

            db.add(
                AuditLog(
                    workspace_id=retail_ws.id,
                    actor_user_id=retail_user.id,
                    event_type="workspace.seeded",
                    entity_type="workspace",
                    entity_id=retail_ws.id,
                    request_id="seed",
                    metadata_json={"is_demo": True},
                )
            )

        # Workspace 2: Creator / Agency Demo (proves cross-tenant isolation)
        creator_user, creator_ws, creator_created = _ensure_org_user_ws(
            db,
            org_slug="apex-studio-org",
            org_name="Apex Creator Studio (Demo)",
            ws_slug="apex-studio-demo",
            ws_name="Apex Creator Studio",
            ws_type="creator",
            email=CREATOR_DEMO_EMAIL,
            full_name="Kabir Mehta (Demo Creator)",
        )
        _sync_integrations(db, creator_ws.id)

        if creator_created:
            db.add(
                Product(
                    workspace_id=creator_ws.id,
                    sku="APX-CRSE-01",
                    name="Short-Form Video Scripting Playbook",
                    category="Digital Product",
                    unit_price_inr=Decimal("1999.00"),
                    stock_qty=999,
                    reorder_level=0,
                    unit="licenses",
                    supplier_name="Internal",
                    is_demo=True,
                )
            )
            db.add(
                Lead(
                    workspace_id=creator_ws.id,
                    title="Q1 brand sponsorship pack enquiry",
                    contact_name="Neha Joshi",
                    contact_email="neha@northstar-brand.example",
                    source="instagram_dm_demo",
                    status="new",
                    value_inr=Decimal("85000.00"),
                    owner_user_id=creator_user.id,
                    is_demo=True,
                )
            )
            db.add(
                AgentWorkLedger(
                    workspace_id=creator_ws.id,
                    run_id="demo-creator-run-001",
                    agent_name="core_orchestrator",
                    action="workspace_bootstrap",
                    permission_tier=1,
                    status="verified",
                    input_summary="Seed Apex Creator Studio isolated demo workspace",
                    result_summary=(
                        "Created isolated creator workspace records for "
                        "tenant boundary verification."
                    ),
                    result_payload_json={"is_demo": True, "phase": 1},
                    verification_ref="seed:apex-studio-demo:v1",
                )
            )

        db.commit()
    print("Seed complete: Kaveri Retail Co. (retail) & Apex Creator Studio (creator).")


if __name__ == "__main__":
    seed_database()
