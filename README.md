<div align="center">

# NEXORA — AI Workforce & Business Operating System

**One intelligence. Every team. Every workflow.**

A multi-tenant, permission-aware AI Workforce Platform built as a modular monolith with **FastAPI**, **SQLAlchemy 2 + Alembic**, **PostgreSQL 16 + pgvector**, and **Next.js App Router (TypeScript + Tailwind CSS)**.

![Phase](https://img.shields.io/badge/Phase-1%20Foundation%20Verified-0D9488?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.12%2B-0284C7?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20TypeScript-0F172A?style=flat-square)
![AI Provider](https://img.shields.io/badge/AI-Sarvam%20Token%20Factory%20V2-14B8A6?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-7%2F7%20Passed-16A34A?style=flat-square)

</div>

---

## Why NEXORA?

NEXORA is **not another chatbot**. It is a permission-aware AI workforce designed to:

- Understand **shared, workspace-scoped context** across CRM, inventory, support, governance, and operations.
- Route requests through **one central front door** (`Ask NEXORA`) to specialist agents.
- Execute **typed, auditable tools** instead of returning unverified advice.
- Gate external actions behind a **human Approval Inbox** (Tier 3) and block restricted financial actions (Tier 4).
- Report **honest integration & execution states** (`Live`, `Demo`, `Draft`, `Awaiting approval`, `Verified`, `Failed`, `Partially completed`, `Disconnected`, `Not configured`) — never faking live calls, emails, posts, or AI outputs.

---

## Architecture

```mermaid
flowchart TD
    U["User / Creator / Business Owner"] --> W["Next.js App Router Web App\n(apps/web — Dark Navy & Light Theme)"]
    W -->|"REST /api/v1 + HttpOnly Cookie / Bearer JWT"| A["FastAPI API Gateway\n(Auth, Server-Derived Tenant Context, Request IDs)"]
    A --> C["NEXORA Core Orchestrator (Phases 2–3)\nIntent → Plan → Permission Check → Routing"]
    C --> T["Typed Tool Registry (Phase 3)\nPydantic Schemas + Tiers + Idempotency"]
    T --> D["Provider Adapters\n(backend/app/adapters/)"]
    A --> R["Tenant-Scoped Repositories\n(backend/app/repositories/)"]
    D --> S["Sarvam AI (V2 Chat / Saaras v4 / Bulbul v4-flash / Vision)\nGmail • Calendar • Telephony • WhatsApp"]
    R --> DB[("PostgreSQL 16 + pgvector\n(SQLite fallback for local dev)")]
    R --> Q[("Redis + Celery\n(Phase 5 Scheduled Jobs)")]
```

### Key Architectural Decisions

- **Strict server-side tenancy:** `workspace_id` is always derived from the signed JWT and verified against `workspace_members`. Client-supplied `tenant_id` / `workspace_id` query parameters or headers are never trusted.
- **Modular monolith:** Clean domain separation without premature microservice overhead.
- **Provider isolation:** All external/AI API logic lives in `backend/app/adapters/`, never inside prompts or route handlers.
- **Portable database layer:** SQLAlchemy 2 + Alembic migrations target **PostgreSQL 16 + `pgvector`** (`docker-compose.yml`) and seamlessly run on a local **SQLite fallback** when Docker is unavailable (explicitly surfaced in `/health` and the UI).

---

## Current Build Status

| Phase | Scope | Status |
| :--- | :--- | :--- |
| **Phase 1** | App skeleton, Alembic migrations, JWT auth, 2 isolated demo workspaces, tenant-scoped APIs, Approval Inbox, Integration Health, dark/light Next.js shell with all 14 routes, full docs | **Completed & Verified** |
| **Phase 2** | Central `Ask NEXORA` chat workflow, persisted conversations/messages, context scope selector, support ticket create/resolve CRUD | **Completed & Verified** |
| **Phase 3** | Live Sarvam Token Factory V2 adapter (`POST /v2/chat/completions`), LangGraph orchestrator, typed Tool Registry, prompt-injection sanitization, first vertical slice (product lookup → CRM activity → Tier 3 approval gate → verified ledger) | **Completed & Verified** *(deterministic fallback when `SARVAM_API_KEY` is unset)* |
| **Phase 4** | Support ticket AI reply drafting (Sarvam V2) + Tier 3 approval queue, Universal Creator Studio (Brand Voice Profiles + 5-channel content packs + approval queue) | **Completed & Verified** |
| **Phase 5** | Multilingual Voice-First (`Saaras v4` STT + `Bulbul v4-flash` TTS + full `/api/v1/voice/ask` loop), mic input & spoken replies in `Ask NEXORA`, evidence-backed Daily Business Pulse | **Completed & Verified** *(Redis + Celery scheduled jobs optional via `docker-compose.yml`)* |
| **Phase 6** | Finance & Billing (`invoices` + server-verified GST arithmetic + Sarvam Document AI `sarvam-vision-v1` extractor + Tier 3 reminder queue) | **Completed & Verified** *(deployment & demo video pending)* |

### Implemented Screens (`apps/web`)

- **Live API-backed:** `/login`, `/overview` (+ Daily Business Pulse audio), `/ask` (LangGraph + live Sarvam V2 + mic STT & TTS playback), `/voice` (multilingual voice command center + history), `/creator` (Brand Voice Profiles + 5-channel content packs + Tier 3 approval queue), `/finance` (invoices + GST verification + Sarvam Document AI `sarvam-vision-v1` + Tier 3 reminder queue), `/inventory`, `/crm`, `/support` (+ AI Draft Reply & approval queue), `/approvals`, `/integrations`, `/settings`.
- **Honest planned-phase shells:** `/workforce`, `/inbox`, `/automations`.

---

## Sarvam AI Integration Mapping

Verified directly against [`docs.sarvam.ai`](https://docs.sarvam.ai/). All calls run **strictly server-side** using `api-subscription-key` (keys are never exposed to the frontend).

| Capability | Verified Endpoint | Verified Model ID(s) | Status (without API key) |
| :--- | :--- | :--- | :--- |
| **Chat Completions V2** | `POST /v2/chat/completions` (`GET /v2/models`) | `sarvam-105b`, `sarvam-105b-conversations`, `glm5.3`, `glm5.3-flash`, `gemma4` | `not_configured` (Phase 3) |
| **Saaras STT** | `POST /speech-to-text`, WS `/speech-to-text-realtime/ws`, Batch `/speech-to-text/job/v1` | `saaras:v4` (default), `saaras:v3` | `not_configured` (Phase 5) |
| **Bulbul TTS** | `POST /text-to-speech`, `/text-to-speech/stream`, WS `/text-to-speech/ws` | `bulbul:v4-flash` (latest), `bulbul:v3` | `not_configured` (Phase 5) |
| **Document AI** | `POST /doc-ai/v1/job/{parse\|extract\|split\|classify}` | `sarvam-vision-v1` | `not_configured` (Later) |

> Sarvam provides AI capabilities only. Gmail, Google Calendar, telephony, WhatsApp, social publishing, and accounting require separate provider credentials, OAuth scopes, and approval checks.

---

## Repository Structure

```text
NEXORA-AI-Workforce-Business-Operating-System/
├── backend/              # Python 3.12+ (uv), FastAPI, Pydantic v2, SQLAlchemy 2, Alembic
│   ├── alembic/          # Portable database migrations (PostgreSQL + SQLite fallback)
│   ├── app/
│   │   ├── adapters/     # Connector protocol + Sarvam & external provider adapters
│   │   ├── agents/       # Placeholder package for Phase 3 LangGraph orchestrator
│   │   ├── api/v1/       # Versioned REST endpoints (/api/v1/...)
│   │   ├── core/         # Config, security (JWT/bcrypt), DB session, tenant context, errors
│   │   ├── db/           # Idempotent demo seed (2 isolated workspaces)
│   │   ├── models/       # SQLAlchemy 2 ORM models
│   │   ├── repositories/ # Tenant-scoped repositories
│   │   └── schemas/      # Pydantic request/response schemas
│   └── tests/            # pytest unit, integration, and cross-tenant isolation tests
├── apps/web/             # Next.js 15 App Router, TypeScript, Tailwind CSS
├── docker-compose.yml    # PostgreSQL 16 (pgvector) + Redis 7
├── .env.example          # Environment variable template (no real secrets)
└── *.md                  # Full product, architecture, schema, API, agent, security & demo docs
```

---

## Quick Start

### Prerequisites

- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/)
- **Node.js 20+** and `npm`
- Optional: **Docker Desktop** (for PostgreSQL 16 with `pgvector` + Redis 7)

### 1. Clone & Configure Environment

```powershell
git clone https://github.com/dev200413y/NEXORA-AI-Workforce-Business-Operating-System.git
cd NEXORA-AI-Workforce-Business-Operating-System
Copy-Item .env.example .env
```

Optional — start PostgreSQL (`pgvector`) + Redis and update `DATABASE_URL` in `.env`:

```powershell
docker compose up -d
```

Without Docker, the backend automatically uses a local SQLite fallback (`sqlite:///./data/nexora.db`), clearly indicated in `/health` and on `/overview`.

### 2. Run Backend

```powershell
cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.db.seed
uv run uvicorn app.main:app --reload --port 8000
```

- API docs (Swagger): `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`

### 3. Run Frontend

```powershell
cd apps/web
npm install
npm run dev
```

Open `http://localhost:3000`.

### Demo Workspaces (Seeded, Strictly Isolated)

| Account | Email | Password | Workspace | Type |
| :--- | :--- | :--- | :--- | :--- |
| **Retail Demo** | `owner@kaveri-retail.demo` | `nexora-demo-2026` | **Kaveri Retail Co.** | `business` |
| **Creator Demo** | `mehta@apex-studio.demo` | `nexora-demo-2026` | **Apex Creator Studio** | `creator` |

All seeded rows carry `is_demo = true` and are clearly badged **Demo** in the UI.

---

## Verification & Quality Gates

All checks pass on Phase 1:

```powershell
# Backend
cd backend
uv run ruff check .       # All checks passed
uv run mypy app           # Success: no issues found in 28 source files
uv run pytest -v          # 7 passed (auth, cross-tenant isolation, RBAC, CRUD, ledger, adapters)

# Frontend
cd apps/web
npm run typecheck         # 0 errors
npm run lint              # 0 errors, 0 warnings
npm run build             # All 19 routes built & prerendered
```

---

## Security Baseline

- Server-derived `workspace_id` from signed JWT + DB membership check on every protected route.
- Cross-tenant access explicitly tested in `backend/tests/test_phase1.py`.
- Passwords hashed with salted `bcrypt`; session cookies set `HttpOnly` + `SameSite=Lax` (`Secure` in production).
- Tier 3 external actions require explicit Approval Inbox decision (owner/admin role check + ledger + audit trail).
- Tier 4 financial transfers/refunds excluded from autonomous execution.
- Secrets strictly server-side; `.env` and local DB files excluded via `.gitignore`.

---

## Documentation Map

| Document | Contents |
| :--- | :--- |
| [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) | Vision, audiences, principles, signature features, MVP non-goals |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Modular monolith topology & key technical decisions |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Phase 1 implemented tables & planned Phases 2–5 entities |
| [API_REFERENCE.md](./API_REFERENCE.md) | REST `/api/v1` endpoints, auth conventions & planned routes |
| [AGENT_DESIGN.md](./AGENT_DESIGN.md) | Specialist agent catalogue, permission tiers & prompt-injection defense |
| [INTEGRATIONS.md](./INTEGRATIONS.md) | Verified Sarvam docs mapping, connector contract & priority matrix |
| [SECURITY.md](./SECURITY.md) | Enforced Phase 1 controls & production hardening checklist |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Vercel + Cloud Run + managed Postgres/Redis topology |
| [DEMO_GUIDE.md](./DEMO_GUIDE.md) | Step-by-step Phase 1 demo walkthrough |
| [.env.example](./.env.example) | Complete backend/frontend environment template |

---

## Required Credentials for Upcoming Phases

- `SARVAM_API_KEY` — Phase 3 (Chat V2) & Phase 5 (Saaras v4 STT / Bulbul v4-flash TTS / Doc AI). Obtain from [Sarvam Key Management](https://indus.sarvam.ai/key-management).
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` — optional Gmail/Calendar OAuth.
- `TELEPHONY_*`, `WHATSAPP_*`, `OBJECT_STORAGE_*` — optional later phases.
