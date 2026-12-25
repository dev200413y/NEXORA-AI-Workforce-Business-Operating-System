"""API v1 router aggregation."""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import agent, approvals, auth, crm, integrations, inventory, overview

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(auth.router)
api_v1_router.include_router(overview.router)
api_v1_router.include_router(inventory.router)
api_v1_router.include_router(crm.router)
api_v1_router.include_router(approvals.router)
api_v1_router.include_router(integrations.router)
api_v1_router.include_router(agent.router)
