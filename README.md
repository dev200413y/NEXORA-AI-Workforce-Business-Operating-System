<div align="center">

# NEXORA — Dukan on Call

**AI Workforce & Voice-First Operating System for Indian Kirana Stores, Retailers & SMBs**

*Built for **#SarvamYearEndHackathon** (Dec 25–30, 2026) · **Track 5: Stop Procrastinating***

Say it once — or snap a product packet photo — and watch NEXORA schedule follow-ups, draft emails behind human approval, scan expiry dates with **Sarvam `gemma4` Vision**, update stock by voice, and publish a live zero-app storefront (`/store/[slug]`).

![Track](https://img.shields.io/badge/Hackathon-Sarvam%20Year--End%20%7C%20Track%205-973311?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.13-0284C7?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20TypeScript-0F172A?style=flat-square)
![AI](https://img.shields.io/badge/Sarvam%20AI-Samvaad%20%7C%20Saaras%20v4%20%7C%20Bulbul%20v4--flash%20%7C%20gemma4-005C7A?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-25%2F25%20Passed-16A34A?style=flat-square)

</div>

---

## Why NEXORA? (4 Real India-First SMB Pain Points)

Most small shops, kiranas, and micro-businesses cannot spend hours filling complex CRMs, building websites, or typing SKUs and expiry dates. **NEXORA turns one voice call or packet photo into working business operations:**

1. **Zero-CRM Voice Follow-ups & Tasks** — Speak reminders, tasks, customer follow-ups, or Gmail drafts in **11 Indian languages**; NEXORA fills the form live, updates individual fields **in place** when you say a change, and gates external sends behind human approval.
2. **Voice-to-Website Storefront (`/store/[slug]`)** — Keypad-phone and small retail owners call **Sarvam Samvaad (`NEXORA v2`)** to instantly publish shop name, city, phone, hours, and live products to a mobile-first catalogue page.
3. **Zero-Typing Stock + Low-Stock Reorder Alerts** — Update stock by voice (`add` / `subtract` / `set`) or camera scan, with transparent reorder quantity suggestions (`3 × reorder_level − stock_qty`).
4. **Quick-Commerce Batch Expiry & `gemma4` Packet Scanner** — Snap any product packet with the ChatGPT-style camera button inside `/studio` or `/inventory`. **Sarvam `gemma4` Vision** reads Name, Brand, Category, MRP, Unit, MFD, Expiry, and Batch No. Flagged `expired` / `expiring_soon` (`≤ 7 days`) items surface as **Clearance Deals** on `/store/[slug]`.

> **Honest by design:** Every integration and action reports its true state (`Live`, `Demo`, `Awaiting approval`, `Verified`, `Setup needed`, `Not configured`). NEXORA never fakes live Google OAuth, sent emails, payments, or unreadable OCR dates.

---

## Live Architecture

```mermaid
flowchart LR
    Caller["Keypad / Phone / Web Caller"] --> Samvaad["Sarvam Samvaad (NEXORA v2)\n11 Languages · Native Barge-in"]
    User["Shop Owner / Mobile Browser"] --> Studio["Next.js 15 Mobile & Desktop App\n(/studio · /store/[slug] · /inventory)"]
    Samvaad -->|"HTTPS Tool Webhooks"| API["FastAPI Backend (/api/v1)\nStrict Server-Side Tenancy"]
    Studio -->|"REST + Bearer JWT / Cookie"| API
    Studio -->|"Chunked Audio Stream"| Stream["GET /api/v1/voice/stream-tts\nBulbul v4-flash"]
    API --> Sarvam["Sarvam AI APIs\nSaaras v4 • sarvam-105b-conversations\ngemma4 Vision • sarvam-vision-v1"]
    API --> DB[("PostgreSQL 16 + pgvector\n(SQLite fallback for local dev)")]
    DB --> Store["Live Public Storefront\n/store/[slug]"]
```

---

## Core User Experience

### 1. Mobile-First ChatGPT-Style Voice & Camera Studio (`/studio`)
- **Phone (`< lg`):** Full-screen `100dvh` app shell with compact header (`NEXORA`, language dropdown, `Chat | Form• | Tasks`), live conversation thread, floating bottom composer pill with **Camera** (left) + **Text** + **Voice/Call Mic** (right).
- **Desktop (`lg:`):** 3-column *Tactile Warm Desk* layout (`Voice Orb | Smart Action Form + Queue | Perforated Execution Receipt`).
- **Real-time Voice Engineering:**
  - Fast **`sarvam-105b-conversations`** extraction (~1.1s vs ~14s default reasoning).
  - Non-blocking **`GET /api/v1/voice/stream-tts`** chunked `audio/mpeg` playback from **Bulbul v4-flash**.
  - Adaptive RMS noise-floor calibration (`450ms`), sustained onset (`>=180ms`), echo-safe barge-in (`650ms` grace, `>=320ms` sustained speech), and clean mic track release between turns.
  - **`is_action` guard:** Casual remarks (*"Okay sir"*, *"Haan"*) reply naturally without overwriting your Smart Form.
  - **In-place form updates (`current_form`):** Saying *"Make it high priority and 5 PM"* updates **only** those fields and highlights them in the receipt.
  - **Missing-photo smart guard (`has_photo`):** Asking to update stock from a photo before uploading one immediately prompts you verbally and renders an inline **`Upload Product Photo`** button.
  - **Voice-guided Save / Login popup:** Saying *"Save this for later"* opens the warm-editorial account modal while preserving your current draft. Google OAuth honestly reports setup status via `GET /api/v1/auth/providers`; email Create Account / Sign In works immediately.

### 2. Zero-App Public Kirana Storefront (`/store/[slug]`)
- Mobile-first catalogue with shop hours, city, clickable phone link, owner alert banner, **`Clearance Deal`** / **`Expired`** / **`Low stock`** badges, and suggested restock quantities.

### 3. Full Modular Platform (`apps/web` + `backend`)
- **Live API-backed routes:** `/studio`, `/store/[slug]`, `/login`, `/overview` (Daily Business Pulse + Bulbul audio), `/ask` (LangGraph + Sarvam V2 + mic STT/TTS), `/voice`, `/creator` (Brand Voice Profiles + 5-channel content packs), `/finance` (GST invoices + `sarvam-vision-v1` Document AI), `/inventory` (Packet Photo Scanner + MFD/EXP/Batch + mobile cards), `/crm`, `/support` (AI Draft Reply + approval queue), `/approvals`, `/integrations`, `/settings`.
- **Planned shells:** `/workforce`, `/inbox`, `/automations`.

---

## Sarvam AI Stack (All Server-Side)

| Capability | Endpoint / Platform | Model / Agent | Where Used |
| :--- | :--- | :--- | :--- |
| **Phone Voice Agent** | Sarvam Samvaad (`indus.sarvam.ai`) | `NEXORA v2` | Inbound multilingual calls + tool webhooks |
| **Speech-to-Text** | `POST /speech-to-text` | `saaras:v4` (`codemix`) | `/studio`, `/ask`, `/voice` |
| **Fast Conversational LLM** | `POST /v2/chat/completions` | `sarvam-105b-conversations` | `/studio` extraction, in-place edits, intent guards |
| **Reasoning LLM** | `POST /v2/chat/completions` | `sarvam-105b` | LangGraph orchestrator, Creator Studio, Support drafts |
| **Streaming Text-to-Speech** | `POST /text-to-speech/stream` & `/text-to-speech` | `bulbul:v4-flash` | Low-latency spoken replies in `/studio`, `/voice`, `/overview` |
| **Packet Vision Scanner** | `POST /v2/chat/completions` (`image_url` base64) | `gemma4` | Camera button in `/studio` & `/inventory` |
| **Invoice Document AI** | `POST /doc-ai/v1/job/...` | `sarvam-vision-v1` | `/finance` invoice parser |

---

## Sarvam Samvaad Webhook Tools (`backend/app/api/v1/samvaad.py`)

Point your **Sarvam Samvaad → `NEXORA v2` → Tools** at your deployed HTTPS backend URL (optional header: `X-Nexora-Webhook-Key: <SAMVAAD_WEBHOOK_SECRET>`):

| Tool | Method | Endpoint | Action |
| :--- | :--- | :--- | :--- |
| **Capture Task / Follow-up** | `POST` | `/api/v1/samvaad/tools/capture-task` | Saves to `action_tasks` (`task_type`, `due_label`, `priority`, `contact_name`) |
| **Create Support Ticket** | `POST` | `/api/v1/samvaad/tools/create-ticket` | Opens `support_tickets` with order ref & priority |
| **Add Storefront Product** | `POST` | `/api/v1/samvaad/tools/add-product` | Publishes live `/store/[slug]` item + expiry + shop hours/phone/city |
| **Update Stock by Voice** | `POST` | `/api/v1/samvaad/tools/update-stock` | `add` / `subtract` / `set` qty + expiry/price + low-stock alert |
| **Check Kirana Alerts** | `GET` | `/api/v1/samvaad/kirana-alerts/{workspace_slug}` | Returns low-stock reorder & expiring/expired items |
| **Public Storefront Feed** | `GET` | `/api/v1/storefront/{workspace_slug}` | Powers `/store/[slug]` |

Every webhook returns a crisp `"spoken_reply"` string for Samvaad to read back live to the caller.

---

## Repository Structure

```text
NEXORA-AI-Workforce-Business-Operating-System/
├── amplify.yml                    # AWS Amplify Hosting config (appRoot: apps/web)
├── docker-compose.yml             # Local PostgreSQL 16 (pgvector) + Redis 7
├── .env.example                   # Environment template (no real secrets)
├── backend/
│   ├── Dockerfile                 # Production container (python:3.13-slim + uv)
│   ├── entrypoint.sh              # Auto alembic upgrade head + optional seed + uvicorn
│   ├── alembic/versions/          # Migrations 0001 -> 0007 (PostgreSQL + SQLite fallback)
│   ├── app/
│   │   ├── adapters/              # Sarvam AI (V2 Chat, STT, TTS, Doc AI) & connector protocol
│   │   ├── agents/                # LangGraph orchestrator + typed tool registry + sanitizer
│   │   ├── api/v1/                # auth, studio, samvaad, inventory, voice, creator, finance, crm
│   │   ├── core/                  # Config, JWT/bcrypt security, DB, tenant deps, errors
│   │   ├── models/                # Tenancy, business, tasks, creator, finance, governance
│   │   └── schemas/               # Pydantic v2 request/response contracts
│   └── tests/                     # 25 pytest tests (isolation, studio, vision, samvaad, finance)
├── apps/web/                      # Next.js 15 App Router, TypeScript, Tailwind CSS
│   └── src/
│       ├── app/studio/            # Mobile ChatGPT-style + Desktop 3-column Voice & Camera Studio
│       ├── app/store/[slug]/      # Public zero-app kirana storefront
│       ├── app/(app)/             # Full workspace routes (inventory, finance, creator, etc.)
│       └── components/            # VoiceOrb, StudioLoginModal, StudioProductScanCard, AuthProvider
└── *.md                           # Product, architecture, schema, API, security & deployment docs
```

---

## Quick Start (Local)

### Prerequisites
- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/)
- **Node.js 20+** and `npm`
- Optional: **Docker Desktop** (PostgreSQL 16 + `pgvector` + Redis 7)

### 1. Environment Setup
```powershell
git clone https://github.com/dev200413y/NEXORA-AI-Workforce-Business-Operating-System.git
cd NEXORA-AI-Workforce-Business-Operating-System
Copy-Item .env.example .env
# Add your real SARVAM_API_KEY inside .env (never commit .env!)
```

Without Docker, the backend automatically uses a local SQLite database (`sqlite:///./data/nexora.db`), transparently reported by `/health`.

### 2. Backend (`:8000`)
```powershell
cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.db.seed
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Swagger UI: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`

### 3. Frontend (`:3000`)
```powershell
cd apps/web
npm install
npm run dev
```
- Voice & Camera Studio: `http://localhost:3000/studio`
- Public Kirana Storefront: `http://localhost:3000/store/kaveri-retail-demo`

### Seeded Demo Workspaces (Strictly Isolated)

| Account | Email | Password | Workspace |
| :--- | :--- | :--- | :--- |
| **Retail Demo** | `owner@kaveri-retail.demo` | `nexora-demo-2026` | **Kaveri Retail Co.** (`/store/kaveri-retail-demo`) |
| **Creator Demo** | `mehta@apex-studio.demo` | `nexora-demo-2026` | **Apex Creator Studio** |

---

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the full guide:
- **Frontend:** **AWS Amplify Hosting** via [amplify.yml](./amplify.yml) — set **only** `NEXT_PUBLIC_API_BASE_URL`.
- **Backend:** **AWS App Runner / Render / Railway / Cloud Run** via [backend/Dockerfile](./backend/Dockerfile) with managed PostgreSQL (`DATABASE_URL`), `SARVAM_API_KEY`, `JWT_SECRET`, `CORS_ORIGINS`, and optional `SAMVAAD_WEBHOOK_SECRET`.

---

## Verification & Quality Gates

All checks pass on `main`:

```powershell
# Backend
cd backend
uv run ruff check .       # All checks passed!
uv run mypy app           # Success: no issues found in 40 source files
uv run pytest -v          # 25 passed

# Frontend
cd apps/web
npm run typecheck         # 0 errors
npm run lint              # eslint . --max-warnings 0
npm run build             # 20 static routes + dynamic /store/[slug]
```

---

## Security & Governance

- Server-derived `workspace_id` from signed JWT + DB membership check on every protected route (client-supplied tenant IDs are never trusted).
- Cross-tenant isolation verified across auth, tasks, inventory, tickets, and invoices.
- Tier 3 external actions (`send_email`, `publish_post`, `send_payment_reminder`) stay gated in the Approval Inbox; Tier 4 transfers/refunds are excluded from autonomous execution.
- Optional HMAC-comparable `X-Nexora-Webhook-Key` protects Samvaad webhook tools when `SAMVAAD_WEBHOOK_SECRET` is configured.
- All secrets remain strictly server-side; `.env` and local `.db` files are ignored by `.gitignore`.
- *Note:* `GET /api/v1/voice/stream-tts` is currently unauthenticated for local `<audio src>` streaming convenience — add auth/signed tokens and rate limiting before public production launch.

---

## Documentation

| Doc | Contents |
| :--- | :--- |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | AWS Amplify + Docker backend + Samvaad HTTPS webhook setup |
| [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) | Product vision, audiences & principles |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Modular monolith topology & decisions |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Schema & Alembic migrations |
| [API_REFERENCE.md](./API_REFERENCE.md) | REST `/api/v1` contract |
| [AGENT_DESIGN.md](./AGENT_DESIGN.md) | Agents, permission tiers & prompt-injection defense |
| [INTEGRATIONS.md](./INTEGRATIONS.md) | Verified Sarvam docs mapping & connector contract |
| [SECURITY.md](./SECURITY.md) | Security controls & hardening checklist |
| [DEMO_GUIDE.md](./DEMO_GUIDE.md) | Demo walkthrough |
| [.env.example](./.env.example) | Complete environment template |
