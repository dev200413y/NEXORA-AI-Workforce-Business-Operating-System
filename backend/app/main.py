"""NEXORA FastAPI application entrypoint."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1.router import api_v1_router
from app.core import db as db_module
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging, request_id_ctx
from app.core.rate_limit import check_request_rate_limit


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.app_env)

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def attach_request_id(request: Request, call_next: Any) -> Response:
        req_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        token = request_id_ctx.set(req_id)
        try:
            limited = check_request_rate_limit(request)
            if limited is not None:
                limited.headers["X-Request-ID"] = req_id
                return limited
            response: Response = await call_next(request)
            response.headers["X-Request-ID"] = req_id
            return response
        finally:
            request_id_ctx.reset(token)

    register_exception_handlers(app)
    app.include_router(api_v1_router)

    @app.get("/health", tags=["system"])
    def health() -> dict[str, Any]:
        db_ok = False
        try:
            with db_module.engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            db_ok = True
        except Exception:
            db_ok = False

        return {
            "status": "ok" if db_ok else "degraded",
            "service": settings.app_name,
            "version": settings.app_version,
            "environment": settings.app_env,
            "database": {
                "connected": db_ok,
                "dialect": settings.database_dialect,
                "is_sqlite_fallback": settings.is_sqlite_fallback,
            },
            "integrations_configured": {
                "sarvam": settings.sarvam_configured,
                "google_oauth": settings.google_oauth_configured,
                "telephony": settings.telephony_configured,
                "whatsapp": settings.whatsapp_configured,
            },
        }

    return app


app = create_app()
