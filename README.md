<div align="center">

# NEXORA — Voice-First AI Workforce & Business OS

**One voice. One camera. Your entire business operating system.**

Built for **Startups, E-Commerce Sellers, Small Teams, Creators & Indian Retailers** — **#SarvamYearEndHackathon** (Dec 25–30, 2026) · **Track 5: Stop Procrastinating**

**[Live App](https://nexora-ai-workforce-business-operating-s.amplify.app)** · **[Unified Studio](https://nexora-ai-workforce-business-operating-s.amplify.app/studio)** · **[Admin Access](https://nexora-ai-workforce-business-operating-s.amplify.app/vyapar)** · **[Knowledge Base](https://nexora-ai-workforce-business-operating-s.amplify.app/knowledge)** · **[16s Launch Reel](https://nexora-ai-workforce-business-operating-s.amplify.app/reel)** · **[Live Storefront](https://nexora-ai-workforce-business-operating-s.amplify.app/store/kaveri-retail-demo)** · **[Backend API](https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws/health)**

![Track](https://img.shields.io/badge/Hackathon-Sarvam%20Year--End%20%7C%20Track%205-973311?style=flat-square)
![AWS Live](https://img.shields.io/badge/Deployed-AWS%20Amplify%20%2B%20ECS%20Express%20Mode-16A34A?style=flat-square)
![Sarvam AI](https://img.shields.io/badge/Sarvam%20AI-11%2F11%20Products%20Wired-005C7A?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.13-0284C7?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20TypeScript-0F172A?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-32%2F32%20Passed-16A34A?style=flat-square)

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
| **Web App (3D Showcase Homepage)** | https://nexora-ai-workforce-business-operating-s.amplify.app |
| **Unified Voice, Camera & Live Video Studio** | https://nexora-ai-workforce-business-operating-s.amplify.app/studio |
| **Admin Access (GST, Khata, Store Builder, CA CSV)** | https://nexora-ai-workforce-business-operating-s.amplify.app/vyapar |
| **Knowledge Base (`embeddinggemma-2` RAG)** | https://nexora-ai-workforce-business-operating-s.amplify.app/knowledge |
| **16s Animated Launch Reel (Bulbul v4-flash)** | https://nexora-ai-workforce-business-operating-s.amplify.app/reel |
| **Public Storefront Demo (`glm5.3` themed)** | https://nexora-ai-workforce-business-operating-s.amplify.app/store/kaveri-retail-demo |
| **Inventory & Packet Scanner** | https://nexora-ai-workforce-business-operating-s.amplify.app/inventory |
| **FastAPI Backend (Health Check)** | https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws/health |

---

## Core Experience

### 1. Unified ChatGPT / Claude-Style Studio (`/studio`)
- **Identical clean interface on Mobile & Desktop** — minimal header (`NEXORA`, language selector, `Tasks (N)` drawer, `Admin Access`, `Shop`, `Workspace`), centered conversation stream with **inline Artifact Cards** (Task/Gmail Draft, Bill Rates / Voice Bill Builder, Product Scan, Live Storefront Preview, Khata confirmation, WhatsApp/App Launch Card), and a floating bottom composer (**`+` Attach Menu** | Text | **Blue Live Video Call** | **Voice Mic**).
- **Gemini Live-style Video Call (`POST /api/v1/studio/live-video-turn`):** Full-screen rear/front camera viewfinder with hands-free voice, **`Snap & Ask`**, echo-safe barge-in, **live `gemma4` Vision frame analysis + `Saaras v4` STT + `Bulbul v4-flash` streaming audio**, and auto-sync to the chat thread.
- **Non-blocking Half-Screen Camera Sheet:** Saying natural Hindi/English phrases like *"Is bill mein dekh kis rate pe saman aaya"* opens the camera sheet cleanly at the bottom without interrupting your voice conversation.
- **ChatGPT-style `+` Attach Menu:** Upload images (`gemma4` Vision), upload **`.txt`/`.md`/`.csv`** directly into **Knowledge Base** (`embeddinggemma-2` RAG), open half-screen camera, or start a live video call.
- **Smart Voice App Launcher:** Say *"video call chalu karo"*, *"WhatsApp kholo aur message likho..."*, *"Google Drive kholo"*, *"YouTube pe..."*, or *"Admin Access kholo"* — returns pre-filled launch cards honestly (*browsers never auto-send WhatsApp without your tap*).
- **Voice-to-Storefront (`glm5.3-flash` / `glm5.3`):** Describe your shop once → live themed `/store/[slug]` published immediately with real inventory, expiry deals, WhatsApp order button & Mayura 11-lang translate.
- **Free Explore Mode:** Opens directly as neutral **`NEXORA — How can we help you?`** (no hardcoded sample shop name!) with **10 free guest turns**, clear counter pill, and warm sign-in modal.
- **Live Web Lookup (`web_lookup.py`):** Weather (Open-Meteo), FX (`open.er-api.com`), search (DuckDuckGo HTML), India news (Google News RSS) with clickable source links.

### 2. Admin Access (`/vyapar`) & Knowledge Base (`/knowledge`)
- **Admin Access (`/vyapar`):** GST & Tax Summary (**CGST / SGST auto-split**, ITC estimate from scanned supplier bills, **1-click CA-ready CSV export**), **Party Khata** (customer udhaar & supplier dues, voice-enabled), **1-click Bill-to-Stock**, and `glm5.3` Store Builder.
- **Knowledge Base (`/knowledge`):** Bulk upload (`.txt`, `.md`, `.csv` auto-FAQ) or paste text → indexed via Sarvam **`embeddinggemma-2`** (with fast lexical fallback) → **`Test a question`** preview box → **auto-RAG grounded directly inside `/studio`**!
- **Launch Reel (`/reel`):** 16s animated `16:9 / 9:16` teaser synced to a real Sarvam **`bulbul:v4-flash`** (`ishita_enhi_customer`) voiceover MP3 (`apps/web/public/nexora-launch-vo.mp3`).

### 3. Full Multi-Tenant Workspace Modules
- **Live API-backed:** `/studio`, `/vyapar`, `/knowledge`, `/reel`, `/store/[slug]`, `/login`, `/overview`, `/ask`, `/voice`, `/creator`, `/finance`, `/inventory`, `/crm`, `/support`, `/approvals`, `/integrations`, `/settings`.
- **Planned shells:** `/workforce`, `/inbox`, `/automations`.

---

## Sarvam AI Stack (All 11 / 11 Products Wired Server-Side)

| # | Sarvam Product | Endpoint / Platform | Model / Agent | Where Used in NEXORA |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Sarvam 105B** | `POST /v2/chat/completions` | `sarvam-105b` & `sarvam-105b-conversations` | `/studio` fast intent & form edits, LangGraph orchestrator, Creator Studio, Support drafts |
| 2 | **Token Factory** | `POST /v2/chat/completions` (`image_url` base64) | `gemma4` Vision | Camera button in `/studio` & `/inventory` packet scan (MRP/MFD/EXP/Batch) |
| 3 | **Sarvam Prism** | `POST /v2/systemone` | `sarvam-prism` | `POST /api/v1/voice/triage` fast calibrated intent & priority decisions |
| 4 | **Saaras** | `POST /speech-to-text` | `saaras:v4` (`codemix`) | 11-language STT in `/studio`, `/ask`, `/voice` |
| 5 | **Bulbul** | `POST /text-to-speech/stream` & `/text-to-speech` | `bulbul:v4-flash` | Streaming spoken replies in `/studio`, `/voice`, `/overview` |
| 6 | **Dictate** | `POST /v2/dictate` | `sarvam-dictate-v2` | `POST /api/v1/voice/dictate` clip dictation with custom vocabulary |
| 7 | **Mayura / Sarvam Translate** | `POST /translate` | `mayura:v1` | `POST /api/v1/voice/translate` + 1-click language bar on `/store/[slug]` |
| 8 | **Document AI** | `POST /doc-ai/v1/job/...` | `sarvam-vision-v1` | `/finance` invoice & GST extractor |
| 9 | **Voice Agents** | Sarvam Samvaad (`indus.sarvam.ai`) | `NEXORA v2` | Inbound phone calls + 5 live webhook tools |
| 10 | **Content Studio** | `POST /voices/create` & `/voices/clone` | `sarvam-voice-clone-v1` | `POST /api/v1/voice/clone-profile` & `/clone-speak` instant voice cloning |
| 11 | **Cowork (Managed Agents)** | `https://chat.sarvamclaw.sarvam.ai` | `NEXORA Business Companion` (`01MAV0FQ5BZ4YS25QS4WKXJ7E0`) | `POST /api/v1/cowork/setup`, `/message` + `/studio` `Cowork Agent` toggle |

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
│   ├── alembic/versions/          # Migrations 0001 -> 0009 (PostgreSQL + SQLite fallback)
│   ├── app/
│   │   ├── adapters/              # Sarvam AI (V2 Chat, STT, TTS, Doc AI) & connector protocol
│   │   ├── agents/                # LangGraph orchestrator + typed tool registry + sanitizer
│   │   ├── api/v1/                # auth, studio, builder, vyapar, knowledge, cowork, samvaad, etc.
│   │   ├── core/                  # Config, JWT/bcrypt security, DB, rate_limit, tenant deps
│   │   ├── models/                # Tenancy, business, tasks, creator, finance, vyapar, knowledge
│   │   └── schemas/               # Pydantic v2 request/response contracts
│   └── tests/                     # 32 pytest tests (isolation, studio, vision, vyapar, knowledge)
└── apps/web/
    ├── amplify.jsonc              # Amplify Gen 3 Next.js adapter config
    └── src/
        ├── app/studio/            # Unified ChatGPT/Claude Voice, Camera & Live Video Studio
        ├── app/reel/              # 16s animated launch reel synced to Bulbul v4-flash MP3
        ├── app/store/[slug]/      # Public zero-app storefront (glm5.3 themed + Mayura translate)
        ├── app/(app)/             # Full workspace (vyapar/Admin Access, knowledge, finance, etc.)
        └── components/            # LiveVideoCallModal, HalfScreenCameraSheet, StoreArtifact, BillCard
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
uv run mypy app           # Success: no issues found in 47 source files
uv run pytest -v          # 32 passed

cd ../apps/web
npm run typecheck         # 0 errors
npm run lint              # eslint . --max-warnings 0
npm run build             # 23 static routes + dynamic /store/[slug]
```

---

## Security & Governance

- Server-derived `workspace_id` from signed JWT + DB membership check on every protected route.
- Cross-tenant isolation tested across auth, tasks, inventory, tickets, and invoices.
- Tier 3 external actions (`send_email`, `publish_post`, `send_payment_reminder`) stay gated in the Approval Inbox; Tier 4 transfers/refunds are excluded from autonomous execution.
- Optional HMAC-comparable `X-Nexora-Webhook-Key` protects Samvaad webhook tools.
- All secrets remain strictly server-side; `.env` and local `.db` files are ignored by `.gitignore`.
- Per-IP sliding-window rate limiting (`backend/app/core/rate_limit.py`, anti-spoof rightmost `X-Forwarded-For` behind ALB) protects AI, STT/TTS, Cowork, and voice-clone routes from traffic spikes and bots.
- *Pre-GA hardening note:* Attach persistent managed PostgreSQL (`DATABASE_URL`) for durable production storage and rotate `SARVAM_API_KEY` post-hackathon.
