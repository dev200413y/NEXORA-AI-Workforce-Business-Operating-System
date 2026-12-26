"""Authentication & workspace session endpoints."""

from __future__ import annotations

import re
import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.registry import collect_integration_health
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.core.security import create_access_token, hash_password, verify_password
from app.db.seed import CREATOR_DEMO_EMAIL, RETAIL_DEMO_EMAIL
from app.models.governance import AuditLog, Integration
from app.models.tenancy import Organization, User, Workspace, WorkspaceMember
from app.schemas.api import (
    AuthSessionOut,
    DemoLoginRequest,
    LoginRequest,
    MeOut,
    RegisterRequest,
    SwitchWorkspaceRequest,
    UserOut,
    WorkspaceMembershipOut,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _slugify(value: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "workspace"
    return f"{base[:48]}-{uuid.uuid4().hex[:6]}"


def _list_memberships(db: Session, user_id: str) -> list[WorkspaceMembershipOut]:
    rows = db.execute(
        select(Workspace, WorkspaceMember)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user_id)
        .order_by(Workspace.created_at.asc())
    ).all()
    return [
        WorkspaceMembershipOut(
            workspace_id=ws.id,
            workspace_name=ws.name,
            workspace_slug=ws.slug,
            workspace_type=ws.workspace_type,
            is_demo=ws.is_demo,
            role=mem.role,
        )
        for ws, mem in rows
    ]


def _set_session_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
        max_age=settings.jwt_access_token_expire_minutes * 60,
        path="/",
    )


def _issue_session(
    *,
    db: Session,
    response: Response,
    user: User,
    active_workspace_id: str | None = None,
) -> AuthSessionOut:
    memberships = _list_memberships(db, user.id)
    if not memberships:
        raise NexoraError(
            "User has no accessible workspaces.",
            status_code=403,
            code="no_workspace_membership",
        )
    active = next(
        (m for m in memberships if m.workspace_id == active_workspace_id),
        memberships[0],
    )
    token = create_access_token(
        user_id=user.id,
        email=user.email,
        workspace_id=active.workspace_id,
        role=active.role,
    )
    _set_session_cookie(response, token)
    return AuthSessionOut(
        access_token=token,
        user=UserOut.model_validate(user),
        active_workspace=active,
        memberships=memberships,
    )


@router.post("/register", response_model=AuthSessionOut, status_code=201)
def register(
    payload: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthSessionOut:
    email = payload.email.lower().strip()
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        raise NexoraError(
            "An account with this email already exists.",
            status_code=409,
            code="email_already_exists",
        )

    org = Organization(name=payload.workspace_name.strip(), slug=_slugify(payload.workspace_name))
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        is_active=True,
        is_demo=False,
    )
    db.add_all([org, user])
    db.flush()

    workspace = Workspace(
        organization_id=org.id,
        name=payload.workspace_name.strip(),
        slug=_slugify(payload.workspace_name),
        workspace_type=payload.workspace_type,
        is_demo=False,
    )
    db.add(workspace)
    db.flush()

    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))

    settings = get_settings()
    for health in collect_integration_health(settings):
        db.add(
            Integration(
                workspace_id=workspace.id,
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

    db.add(
        AuditLog(
            workspace_id=workspace.id,
            actor_user_id=user.id,
            event_type="auth.registered",
            entity_type="workspace",
            entity_id=workspace.id,
            metadata_json={"workspace_type": payload.workspace_type},
        )
    )
    db.commit()
    return _issue_session(db=db, response=response, user=user, active_workspace_id=workspace.id)


@router.post("/login", response_model=AuthSessionOut)
def login(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthSessionOut:
    email = payload.email.lower().strip()
    user = db.scalar(select(User).where(User.email == email))
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise NexoraError(
            "Invalid email or password.",
            status_code=401,
            code="invalid_credentials",
        )
    return _issue_session(db=db, response=response, user=user)


@router.post("/demo", response_model=AuthSessionOut)
def demo_login(
    payload: DemoLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthSessionOut:
    settings = get_settings()
    if not settings.enable_demo_login:
        raise NexoraError(
            "Demo login is disabled in this environment.",
            status_code=403,
            code="demo_disabled",
        )
    target_email = RETAIL_DEMO_EMAIL if payload.account == "retail" else CREATOR_DEMO_EMAIL
    user = db.scalar(select(User).where(User.email == target_email, User.is_demo.is_(True)))
    if not user:
        raise NexoraError(
            "Demo workspace is not seeded yet. Run `python -m app.db.seed` on the backend.",
            status_code=404,
            code="demo_not_seeded",
        )
    return _issue_session(db=db, response=response, user=user)


@router.post("/logout")
def logout(response: Response) -> dict[str, bool]:
    settings = get_settings()
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    return {"ok": True}


@router.get("/providers")
def auth_providers() -> dict[str, bool]:
    """Honestly report which sign-in methods are live in this environment."""
    settings = get_settings()
    return {
        "google_oauth_configured": settings.google_oauth_configured,
        "demo_login_enabled": settings.enable_demo_login,
    }


@router.get("/me", response_model=MeOut)
def me(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> MeOut:
    memberships = _list_memberships(db, ctx.user.id)
    active = WorkspaceMembershipOut(
        workspace_id=ctx.workspace.id,
        workspace_name=ctx.workspace.name,
        workspace_slug=ctx.workspace.slug,
        workspace_type=ctx.workspace.workspace_type,
        is_demo=ctx.workspace.is_demo,
        role=ctx.role,
    )
    return MeOut(
        user=UserOut.model_validate(ctx.user),
        active_workspace=active,
        memberships=memberships,
    )


@router.post("/switch-workspace", response_model=AuthSessionOut)
def switch_workspace(
    payload: SwitchWorkspaceRequest,
    response: Response,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> AuthSessionOut:
    # Always verify membership on the server before issuing a token for another workspace.
    membership = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.user_id == ctx.user.id,
            WorkspaceMember.workspace_id == payload.workspace_id,
        )
    )
    if not membership:
        raise NexoraError(
            "You do not have access to the requested workspace.",
            status_code=403,
            code="workspace_forbidden",
        )
    return _issue_session(
        db=db,
        response=response,
        user=ctx.user,
        active_workspace_id=payload.workspace_id,
    )
