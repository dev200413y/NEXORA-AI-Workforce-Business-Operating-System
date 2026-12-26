<div align="center">

# NEXORA — Voice-First AI Workforce & Business OS

**One voice. One camera. Your entire business operating system.**

Built for **Startups, E-Commerce Sellers, Small Teams, Creators & Indian Retailers** — **#SarvamYearEndHackathon** (Dec 25–30, 2026) · **Track 5: Stop Procrastinating**

**[Live App](https://nexora-ai-workforce-business-operating-s.amplify.app)** · **[Voice & Camera Studio](https://nexora-ai-workforce-business-operating-s.amplify.app/studio)** · **[Live Storefront Demo](https://nexora-ai-workforce-business-operating-s.amplify.app/store/kaveri-retail-demo)** · **[Backend API](https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws/health)**

![Track](https://img.shields.io/badge/Hackathon-Sarvam%20Year--End%20%7C%20Track%205-973311?style=flat-square)
![AWS Live](https://img.shields.io/badge/Deployed-AWS%20Amplify%20%2B%20ECS%20Express%20Mode-16A34A?style=flat-square)
![Sarvam AI](https://img.shields.io/badge/Sarvam%20AI-Samvaad%20%7C%20Saaras%20v4%20%7C%20Bulbul%20v4--flash%20%7C%20gemma4-005C7A?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.13-0284C7?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20TypeScript-0F172A?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-25%2F25%20Passed-16A34A?style=flat-square)

</div>

---

## Why NEXORA?

Modern **startups, e-commerce sellers, small businesses, and retail shops** waste hours switching between complex CRMs, website builders, spreadsheets, email tools, and support tickets.

**NEXORA puts your entire business workforce behind one multilingual voice & camera interface:**

1. **Zero-CRM Execution (Startups & Small Teams)** — Speak tasks, meeting reminders, customer follow-ups, or Gmail drafts in **11 Indian languages**. NEXORA fills the form live, edits specific fields **in place** (*"Make it high priority and 5 PM"*), and gates external sends behind human approval.
2. **E-Commerce & Order Support Automation** — Customers or founders log order issues with trackable tickets, priority triage, AI-drafted replies (Approval Inbox gated), and callback scheduling — even from basic keypad phones via **Sarvam Samvaad**.
3. **Instant Voice-to-Storefront (`/store/[slug]`)** — Go from a spoken product description to a live mobile-first catalogue with shop hours, city, phone link, and real-time stock/clearance badges.
4. **Camera-to-Catalog & Expiry Tracking (Retail & Quick-Commerce)** — Snap any product packet with the ChatGPT-style camera button inside `/studio` or `/inventory`. **Sarvam `gemma4` Vision** extracts Name, Brand, Category, MRP, Unit, MFD, Expiry, and Batch No, flags `expired` / `expiring_soon` (`≤ 7 days`) batches, and suggests transparent low-stock reorder quantities (`3 × reorder_level − stock_qty`).

> **Honest by design:** Every integration and action reports its true state (`Live`, `Demo`, `Awaiting approval`, `Verified`, `Setup needed`, `Not configured`). NEXORA never fakes live OAuth, sent emails, payments, or unreadable OCR dates.

---

## Live Architecture (Deployed on AWS)

```mermaid
flowchart LR
    User["Founders / Sellers / Shop Owners\n(Phone Browser · Desktop · Keypad Call)"] --> Amplify["AWS Amplify Gen 3\nNext.js 15 Mobile & Desktop App"]
    User --> Samvaad["Sarvam Samvaad (NEXORA v2)\n11 Languages · Native Barge-in"]
    Amplify -->|"HTTPS REST + Bearer JWT"| ECS["AWS ECS Express Mode\nFastAPI Backend (Always-On)"]
    Samvaad -->|"HTTPS Tool Webhooks"| ECS
    Amplify -->|"Chunked MP3 Stream"| Stream["GET /api/v1/voice/stream-tts\nBulbul v4-flash"]
    ECS --> Sarvam["Sarvam AI Stack\nSaaras v4 • sarvam-105b-conversations\nsarvam-105b • gemma4 Vision • sarvam-vision-v1"]
    ECS --> DB[("PostgreSQL 16 + pgvector\n(SQLite fallback in demo container)")]
    DB --> Store["Live Public Storefront\n/store/[slug]"]
```

### Production Endpoints
| Service | Live URL |
| :--- | :--- |
| **Web App (opens directly into `/studio`)** | https://nexora-ai-workforce-business-operating-s.amplify.app |
| **Voice & Camera Studio** | https://nexora-ai-workforce-business-operating-s.amplify.app/studio |
| **Public Storefront Demo** | https://nexora-ai-workforce-business-operating-s.amplify.app/store/kaveri-retail-demo |
| **Inventory & Packet Scanner** | https://nexora-ai-workforce-business-operating-s.amplify.app/inventory |
| **FastAPI Backend (Health Check)** | https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws/health |

---

## Core Experience

### 1. ChatGPT-Style Mobile & Desktop Voice + Camera Studio (`/studio`)
- **Phone (`< lg`):** Full-screen `100dvh` app shell with compact header (`NEXORA`, language dropdown, `Chat | Form• | Tasks`), live conversation thread, and a floating bottom composer pill with **Camera** (left) + **Text** + **Voice/Call Mic** (right).
- **Desktop (`lg:`):** 3-column *Tactile Warm Desk* layout (`Voice Orb | Smart Action Form + Queue | Perforated Execution Receipt`).
- **Low-latency voice engineering:**
  - **`sarvam-105b-conversations`** fast intent & form extraction (~1.1s vs ~14s default reasoning).
  - Non-blocking **`GET /api/v1/voice/stream-tts`** chunked `audio/mpeg` playback from **Bulbul v4-flash**.
  - Adaptive RMS noise-floor calibration (`450ms`), sustained speech onset (`>=180ms`), echo-safe barge-in (`650ms` grace, `>=320ms` sustained speech), and clean mic track cleanup.
  - **`is_action` guard:** Casual remarks (*"Okay sir"*, *"Haan"*) reply naturally without overwriting your form.
  - **In-place form updates (`current_form`):** Saying *"Make it high priority and 5 PM"* edits **only** those fields and logs the change in the receipt.
  - **Missing-photo smart guard (`has_photo`):** Asking to update stock from a photo before uploading one immediately prompts you verbally with an inline **`Upload Product Photo`** button.
  - **Direct entry (zero upfront login wall):** Opens straight into `/studio` in a demo workspace; saying *"Save this for later"* opens the warm-editorial **Save to Account** modal while preserving your draft.

### 2. Full Multi-Tenant Workspace Modules
- **Live API-backed:** `/studio`, `/store/[slug]`, `/login`, `/overview` (Daily Business Pulse + Bulbul audio), `/ask` (LangGraph + Sarvam V2 + mic STT/TTS), `/voice`, `/creator` (Brand Voice Profiles + 5-channel content packs), `/finance` (GST invoices + `sarvam-vision-v1` Document AI), `/inventory` (`gemma4` Packet Scanner + MFD/EXP/Batch + mobile cards), `/crm`, `/support` (AI Draft Reply + approval queue), `/approvals`, `/integrations`, `/settings`.
- **Planned shells:** `/workforce`, `/inbox`, `/automations`.

---

## Sarvam AI Stack (100% Server-Side)

| Capability | Endpoint / Platform | Model / Agent | Where Used |
| :--- | :--- | :--- | :--- |
| **Inbound Voice Agent** | Sarvam Samvaad (`indus.sarvam.ai`) | `NEXORA v2` | Phone calls + tool webhooks |
| **Speech-to-Text** | `POST /speech-to-text` | `saaras:v4` (`codemix`) | `/studio`, `/ask`, `/voice` |
| **Fast Conversational LLM** | `POST /v2/chat/completions` | `sarvam-105b-conversations` | `/studio` extraction, in-place edits, intent guards |
| **Reasoning LLM** | `POST /v2/chat/completions` | `sarvam-105b` | LangGraph orchestrator, Creator Studio, Support drafts |
| **Streaming TTS** | `POST /text-to-speech/stream` & `/text-to-speech` | `bulbul:v4-flash` | Spoken replies in `/studio`, `/voice`, `/overview` |
| **Product Vision Scanner** | `POST /v2/chat/completions` (`image_url` base64) | `gemma4` | Camera button in `/studio` & `/inventory` |
| **Invoice Document AI** | `POST /doc-ai/v1/job/...` | `sarvam-vision-v1` | `/finance` invoice extractor |

---

## Sarvam Samvaad Webhook Tools

Base URL: `https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws`  
Optional header: `X-Nexora-Webhook-Key: <SAMVAAD_WEBHOOK_SECRET>`

| Tool | Method | Endpoint | Action |
| :--- | :--- | :--- | :--- |
| **Capture Task / Follow-up** | `POST` | `/api/v1/samvaad/tools/capture-task` | Saves to `action_tasks` |
| **Create Support Ticket** | `POST` | `/api/v1/samvaad/tools/create-ticket` | Opens `support_tickets` with order ref & priority |
| **Add Storefront Product** | `POST` | `/api/v1/samvaad/tools/add-product` | Publishes live `/store/[slug]` item + expiry + hours |
| **Update Stock by Voice** | `POST` | `/api/v1/samvaad/tools/update-stock` | `add` / `subtract` / `set` qty + expiry/price + low-stock alert |
| **Check Kirana Alerts** | `GET` | `/api/v1/samvaad/kirana-alerts/{workspace_slug}` | Returns low-stock reorder & expiring/expired items |
| **Public Storefront Feed** | `GET` | `/api/v1/storefront/{workspace_slug}` | Powers `/store/[slug]` |

Every webhook returns a crisp `"spoken_reply"` for Samvaad to read back live to the caller.

---

## Repository Structure

```text
NEXORA-AI-Workforce-Business-Operating-System/
├── amplify.jsonc & amplify.yml    # AWS Amplify Gen 3 & Gen 2 configs (apps/web)
├── docker-compose.yml             # Local PostgreSQL 16 (pgvector) + Redis 7
├── .env.example                   # Environment template (no real secrets)
├── backend/
│   ├── Dockerfile                 # Production container (python:3.13-slim + uv)
│   ├── entrypoint.sh              # Auto alembic upgrade head + optional seed + uvicorn
│   ├── apprunner.yaml             # Optional App Runner config + locked requirements.txt
│   ├── alembic/versions/          # Migrations 0001 -> 0007 (PostgreSQL + SQLite fallback)
│   ├── app/
│   │   ├── adapters/              # Sarvam AI (V2 Chat, STT, TTS, Doc AI) & connector protocol
│   │   ├── agents/                # LangGraph orchestrator + typed tool registry + sanitizer
│   │   ├── api/v1/                # auth, studio, samvaad, inventory, voice, creator, finance, crm
│   │   ├── core/                  # Config, JWT/bcrypt security, DB, tenant deps, errors
│   │   ├── models/                # Tenancy, business, tasks, creator, finance, governance
│   │   └── schemas/               # Pydantic v2 request/response contracts
│   └── tests/                     # 25 pytest tests (isolation, studio, vision, samvaad, finance)
└── apps/web/
    ├── amplify.jsonc              # Amplify Gen 3 Next.js adapter config
    └── src/
        ├── app/studio/            # Mobile ChatGPT-style + Desktop 3-col Voice & Camera Studio
        ├── app/store/[slug]/      # Public zero-app storefront
        ├── app/(app)/             # Full workspace routes (inventory, finance, creator, etc.)
        └── components/            # VoiceOrb, StudioLoginModal, StudioProductScanCard, AuthProvider
```

---

## Quick Start (Local)

```powershell
# 1. Clone & configure
git clone https://github.com/dev200413y/NEXORA-AI-Workforce-Business-Operating-System.git
cd NEXORA-AI-Workforce-Business-Operating-System
Copy-Item .env.example .env
# Add your real SARVAM_API_KEY inside .env (never commit .env!)

# 2. Backend (:8000)
cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.db.seed
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# 3. Frontend (:3000)
cd ../apps/web
npm install
npm run dev
```

### Seeded Demo Workspaces (Strictly Isolated)

| Account | Email | Password | Workspace |
| :--- | :--- | :--- | :--- |
| **Retail Demo** | `owner@kaveri-retail.demo` | `nexora-demo-2026` | **Kaveri Retail Co.** (`/store/kaveri-retail-demo`) |
| **Creator Demo** | `mehta@apex-studio.demo` | `nexora-demo-2026` | **Apex Creator Studio** |

---

## Verification & Quality Gates

```powershell
cd backend
uv run ruff check .       # All checks passed!
uv run mypy app           # Success: no issues found in 40 source files
uv run pytest -v          # 25 passed

cd ../apps/web
npm run typecheck         # 0 errors
npm run lint              # eslint . --max-warnings 0
npm run build             # 20 static routes + dynamic /store/[slug]
```

---

## Security & Governance

- Server-derived `workspace_id` from signed JWT + DB membership check on every protected route.
- Cross-tenant isolation tested across auth, tasks, inventory, tickets, and invoices.
- Tier 3 external actions (`send_email`, `publish_post`, `send_payment_reminder`) stay gated in the Approval Inbox; Tier 4 transfers/refunds are excluded from autonomous execution.
- Optional HMAC-comparable `X-Nexora-Webhook-Key` protects Samvaad webhook tools.
- All secrets remain strictly server-side; `.env` and local `.db` files are ignored by `.gitignore`.
- *Pre-GA hardening note:* Add auth/rate limiting to `GET /api/v1/voice/stream-tts` and attach persistent managed PostgreSQL (`DATABASE_URL`) for durable production storage.
