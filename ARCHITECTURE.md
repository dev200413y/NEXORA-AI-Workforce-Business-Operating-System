# NEXORA — Architecture

## Pattern
**Modular monolith** (do not split into microservices during MVP). Provider-specific code stays strictly inside `backend/app/adapters/`, never inside agent prompts or route handlers.

## Logical Stack

```text
User / Creator / Business Owner
        │
        ▼
Next.js App Router Web App (apps/web) — TypeScript, Tailwind CSS, dark navy + light theme
        │ REST (/api/v1) + HttpOnly session cookie / Bearer JWT
        ▼
FastAPI API Gateway (backend/app/api/v1) — auth, server-derived tenant context, validation, request IDs
        │
        ▼
NEXORA Core (Phases 2–3) — intent → plan → permission check → LangGraph agent routing
        │
        ▼
Tool Registry (Phase 3) — typed Pydantic schemas, scopes, approval tiers, idempotency
        │
        ▼
Provider Adapters (backend/app/adapters) — Sarvam V2, Saaras v4, Bulbul v4-flash, Doc AI, Gmail, Calendar, Telephony
        │
        ▼
Tenant-Scoped Repositories (backend/app/repositories)
        │
        ▼
PostgreSQL 16 + pgvector (SQLite fallback for zero-Docker local dev) | Redis + Celery (Phase 5) | Private S3 storage
```

## Key Architectural Decisions
1. **Strict server-side tenancy:** `workspace_id` is resolved strictly from the verified JWT session and `workspace_members` table. Client-supplied `tenant_id` or `workspace_id` query/body fields are never trusted as proof of access.
2. **Orchestration separated from execution:** The LLM (Sarvam Chat Completions V2) proposes structured tool calls; backend policy code validates permissions, executes typed tools, and verifies the persisted result.
3. **Portable database layer:** SQLAlchemy 2 + Alembic migrations use dialect-safe types so migrations and tests run cleanly on both PostgreSQL 16 (production target, with `pgvector`) and SQLite (local fallback when Docker is unavailable).
4. **Honest adapter states:** Every connector implements the standard `ConnectorAdapter` protocol and reports `live`, `demo`, `disconnected`, `expired`, `not_configured`, or `error`.
5. **Auditability:** Mutations and workflow steps record structured events in `audit_logs` and `agent_work_ledger` with actor, agent, action, permission tier, status, timestamp, and verified result payload.
