"""Sarvam Cowork (Managed Agents API) routes for persistent stateful multi-step sessions."""

from __future__ import annotations

import time
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.adapters.sarvam import SarvamManagedAgentsAdapter
from app.core.config import get_settings
from app.core.deps import TenantContext, get_tenant_context

router = APIRouter(prefix="/cowork", tags=["cowork"])


class CoworkMessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = Field(default=None, max_length=80)
    agent_id: str | None = Field(default=None, max_length=80)


@router.post("/setup")
def setup_cowork_agent(
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, Any]:
    """Ensure the NEXORA Managed Agent exists and is deployed live on Sarvam Cowork."""
    del ctx
    return SarvamManagedAgentsAdapter(get_settings()).ensure_deployed_agent()


@router.post("/message")
def send_cowork_message(
    payload: CoworkMessageIn,
    ctx: TenantContext = Depends(get_tenant_context),
) -> dict[str, Any]:
    """Send a stateful turn to the live Sarvam Cowork / Managed Agent (SSE collected)."""
    del ctx
    started = time.perf_counter()
    adapter = SarvamManagedAgentsAdapter(get_settings())
    agent_id = (payload.agent_id or "").strip()
    if not agent_id:
        ensured = adapter.ensure_deployed_agent()
        agent_id = str(ensured["agent_id"])

    session_id = (payload.session_id or "").strip()
    if not session_id:
        session_id = adapter.create_session(agent_id=agent_id)

    res = adapter.send_message(session_id=session_id, text=payload.message)
    return {
        **res,
        "agent_id": agent_id,
        "latency_ms": int((time.perf_counter() - started) * 1000),
        "provider_mode": "live_sarvam_cowork",
    }
