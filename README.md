<div align="center">

# NEXORA — Voice-First AI Workforce & Business OS

**Stuck on anything? Just call NEXORA on video — or say it once and watch it run.**

Built for **Startups, E-Commerce Sellers, Small Teams, Creators & Indian Retailers** — **#SarvamYearEndHackathon** (Dec 25–30, 2026) · **Track 5: Stop Procrastinating**

**[Live App](https://nexora-ai-workforce-business-operating-s.amplify.app)** · **[Voice Studio](https://nexora-ai-workforce-business-operating-s.amplify.app/studio)** · **[Unified /ask](https://nexora-ai-workforce-business-operating-s.amplify.app/ask)** · **[Connectors](https://nexora-ai-workforce-business-operating-s.amplify.app/integrations)** · **[Admin Access](https://nexora-ai-workforce-business-operating-s.amplify.app/vyapar)** · **[Live Storefront](https://nexora-ai-workforce-business-operating-s.amplify.app/store/kaveri-retail-demo)** · **[Backend Health](https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws/health)**

![Track](https://img.shields.io/badge/Hackathon-Sarvam%20Year--End%20%7C%20Track%205-973311?style=flat-square)
![AWS Live](https://img.shields.io/badge/Deployed-AWS%20Amplify%20%2B%20ECS%20Canary-16A34A?style=flat-square)
![Sarvam AI](https://img.shields.io/badge/Sarvam%20AI-11%2F11%20Products%20Wired-005C7A?style=flat-square)
![Telephony](https://img.shields.io/badge/Samvaad%20Line-%2B91%2079658%2065417-22C55E?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-38%2F38%20Passed-16A34A?style=flat-square)
![Frontend](https://img.shields.io/badge/Next.js%2015-TypeScript-0F172A?style=flat-square)

</div>

---

## Why NEXORA?

Most AI tools stay trapped inside a chat box — built mostly for technical users typing English prompts. **Startups, distributors, retailers, and e-commerce sellers** lose hours jumping between CRMs, Google Calendar, Gmail, spreadsheets, billing apps, inventory sheets, and storefront builders.

**NEXORA puts your entire business workforce behind one multilingual voice, live video/screen, and phone-call OS:**

1. **Hands-Free Google Calendar & Gmail** — Say *"Schedule a meeting tomorrow 11 AM on Google Calendar and mail me"* in Hindi, Hinglish, or English. Hinglish IST times are parsed into real **Google Calendar API** events automatically (zero clicks), self-confirmation emails auto-send to your own inbox, and third-party emails stay **human-gated** behind `Send via Gmail` / Approval Inbox.
2. **Real Indian Phone Line (`Sarvam Samvaad`, `+91 79658 65417`)** — Say *"Schedule a call on my number `<10-digit>`"* (when signed in) and NEXORA places a **real instant outbound call** from `+91 79658 65417` paired with an **On-Start context hook** (`/api/v1/samvaad/call-context`) so the agent greets you with the exact reminder — plus **5 inbound webhook tools** for tasks, SKUs, stock updates, tickets, and expiry alerts.
3. **Live Camera & Screen Share Over ANY App (`gemma4` Vision)** — Share any browser tab, app, or entire screen (Docs, Gmail, X, Zoom, YouTube, LeetCode) with an optional always-on-top **`Pop Out` PiP** window (and a clean frosted overlay when navigating inside NEXORA). Verified live on AWS solving **LeetCode #3 (`Accepted · Runtime: 0 ms`, 3/3 test cases)**.
4. **Snap-to-Inventory, GST Billing & Live Storefronts** — Snap any product packet to extract Name, MRP, MFD, Expiry & Batch straight into inventory (`expired` / `expiring_soon ≤ 7d` alerts + reorder hints), speak a GST bill, and publish a themed mobile storefront (`/store/[slug]`) with **WhatsApp Order Bag**, **Mayura** translation, **Indic Soundbox AI**, live charts, **4-sheet `.xlsx`**, and **16:9 `.pptx` pitch decks**.

> **Honest by design:** Every connector and action reports its true live state (`Live`, `Demo`, `Awaiting approval`, `Verified`, `Setup needed`). NEXORA never fakes OAuth connections, sent emails, phone calls, or unreadable OCR dates. Short-lived Google OAuth tokens stay strictly in browser `sessionStorage` — never stored unencrypted in the database.

---

## Live Architecture (AWS Production)

```mermaid
flowchart LR
    User["Founders / Sellers / Teams\n(Voice · Video · Screen · Phone Call)"] --> Amplify["AWS Amplify Gen 3\nNext.js 15 (Runtime Fonts)"]
    User --> Samvaad["Sarvam Samvaad\n+91 79658 65417 (Inbound & Outbound)"]
    Amplify -->|"HTTPS REST + Bearer JWT"| ECS["AWS ECS Express Mode\nFastAPI · ap-southeast-2 (3-min Canary)"]
    Samvaad <-->|"On-Start Hook + Tool Webhooks"| ECS
    Amplify -->|"Chunked MP3 Stream"| Stream["GET /api/v1/voice/stream-tts\nBulbul v4-flash"]
    ECS --> Sarvam["All 11 Sarvam AI Products\nSaaras v4 • Bulbul v4-flash • 105B\nglm5.3-flash • gemma4 • Document AI"]
    ECS --> Google["Google Workspace REST APIs\nGmail • Calendar • Drive • Sheets"]
    ECS --> DB[("PostgreSQL / Aurora Ready\n(SQLite fallback on container)")]
    DB --> Store["Live Public Storefront\n/store/[slug]"]
```

### Live Endpoints
| Service | URL |
| :--- | :--- |
| **3D Showcase Homepage** | https://nexora-ai-workforce-business-operating-s.amplify.app |
| **Pure Voice Studio (Zero Login Wall)** | https://nexora-ai-workforce-business-operating-s.amplify.app/studio |
| **Unified `/ask` (Chat + Voice + Vision)** | https://nexora-ai-workforce-business-operating-s.amplify.app/ask |
| **Connectors Marketplace (Gmail / Calendar / Sheets)** | https://nexora-ai-workforce-business-operating-s.amplify.app/integrations |
| **Admin Access (GST, Khata, Soundbox, `.xlsx`, `.pptx`)** | https://nexora-ai-workforce-business-operating-s.amplify.app/vyapar |
| **Knowledge Base (`embeddinggemma-2` RAG)** | https://nexora-ai-workforce-business-operating-s.amplify.app/knowledge |
| **Public Storefront Demo (`glm5.3-flash`)** | https://nexora-ai-workforce-business-operating-s.amplify.app/store/kaveri-retail-demo |
| **Unified Warm Login (Firebase Google + Email)** | https://nexora-ai-workforce-business-operating-s.amplify.app/login |
| **Backend Health Check (AWS ECS)** | https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws/health |
| **Samvaad Outbound Status** | https://ne-fe5e9036f71a4bf9813f7df7ce00873e.ecs.ap-southeast-2.on.aws/api/v1/samvaad/status |

---

## Key Features Shipped

### 1. Pure Voice `/studio`, Unified `/ask` & Minimal Homepage
- **Minimal Landing `/`:** Ultra-clean top bar featuring only the **NEXORA** logo and a single **`Open Studio →`** CTA, plus GST Billing & Khata highlight card and `icon.jpg` app favicon.
- **`/studio` (Zero Chat Box):** Spatial warm terracotta design with glossy 3D `VoiceOrb`, 24-bar waveform, continuous barge-in listening across **11 Indian languages**, zero client-side guest cap, crisp **`₹` Rupee rendering** (`Noto Sans Devanagari` stack), and spotless stage (no auto popup covering the hero!).
- **Inline Interactive Cards (Both `/studio` & `/ask`):** Editable **GST Bill Card** (`StudioBillCard` with deterministic Python math — zero LLM total hallucinations), **Product Packet / Bill Scan Card** (`StudioProductScanCard`), **Live Storefront Preview** (`StudioStoreArtifact`), **Khata Ledger Saved** pill, and captured frame thumbnails render right inside the page.
- **Smart Action Buttons (`LiveActionButtons`):** Automatically shows **only** `Call me` for phone-call requests (respecting negations like *"calendar pe nahi, call karo"*), **only** `Add to Google Calendar` for meetings/reminders (with an optional *"Also ring my phone?"* toggle), and `Send via Gmail` for email drafts.
- **Private Saved History (`GET/DELETE /api/v1/studio/history`):** Signed-in users get persistent per-user conversation history (voice, text & video/screen turns stored in `VoiceInteraction`) with a **`History`** slide-over drawer on `/studio` (audio replay + clear), auto-hydrated thread on `/ask`, and reloaded conversational context.
- **Smart Overlay & `Pop Out` PiP:** Transparent frosted glass overlay appears automatically only when navigating away from `/studio` or `/ask` (`/inventory`, `/store/[slug]`, `/vyapar`). Optional **`Pop Out`** button launches Chrome/Edge Document Picture-in-Picture (`360 × 340` borderless window with **captured image preview**, `Copy` code button, and `Open Calendar ↗` link) while offscreen decoding keeps frame capture uninterrupted.
- **`/ask` (Chat + Voice Together):** Shares the exact same `useLiveAssistant()` engine — text input, voice turns, camera, screen share, `Photo / Bill`, `Upload Doc`, inline action cards, and copyable code blocks synced live in one thread.

### 2. Real Google Workspace Connectors (`/integrations`) & Auto-Heal Auth
- **Claude / Cowork-Style Connectors UI:** Brand-color icon tiles, category filters, slide-over drawer, and `+ Add custom connector` modal.
- **Single Unified Google Sign-In (`POST /api/v1/auth/firebase`):** One click on **Continue with Google** (on `/login`, `/studio` modal, or Admin gate) authenticates NEXORA **and** requests Gmail (`readonly`, `compose`, `send`), Calendar (`readonly`, `events`), Drive & Sheets scopes in a single popup — immediately showing **Connected** on `/integrations` (zero double login!) and auto-healing stale Owner workspace sessions via verified Firebase ID tokens.
- **Real REST Endpoints:**
  - `GET  /api/v1/integrations/gmail/inbox` — live inbox messages
  - `POST /api/v1/integrations/gmail/send` — RFC 2822 real send (human-gated for third-party recipients; auto-copy to your own inbox when asked!)
  - `POST /api/v1/integrations/calendar/event` — real Google Calendar events with Hinglish IST parser (`parseDueLabelToIso`)
  - `POST /api/v1/integrations/sheets/export` — exports real Invoices, Inventory & Party Khata into a new Google Sheet

### 3. Live Sarvam Samvaad Telephony (`+91 79658 65417`)
- **Voice Auto-Dial & Instant Outbound (`POST /api/v1/samvaad/call-me`):** Matches Hindi/English phrases (`"call me"`, `"schedule a call on my number"`, `"call कर"`), normalizes Indian mobile numbers, blocks demo accounts honestly, and calls Sarvam's official Outbounds API (`/api/outbounds/v1/...`, `X-API-Key: SAMVAAD_API_KEY`).
- **On-Start Reminder Context Hook (`GET/POST /api/v1/samvaad/call-context`):** Privacy-scoped to exact phone match within **15 minutes** of an outbound call so the agent greets you with the exact reminder text (and gives a clean general inbound greeting to everyone else).
- **5 Inbound Webhook Tools:**
  - `POST /api/v1/samvaad/tools/capture-task` — tasks & payment reminders
  - `POST /api/v1/samvaad/tools/create-ticket` — customer support tickets
  - `POST /api/v1/samvaad/tools/add-product` — live storefront SKU + expiry + shop hours
  - `POST /api/v1/samvaad/tools/update-stock` — `add` / `subtract` / `set` qty + low-stock alerts
  - `GET  /api/v1/samvaad/kirana-alerts/{workspace_slug}` — low-stock & expiring/expired items

### 4. Storefront v2 (`/store/[slug]`) & Sarvam Cookbook Toolkit (`/vyapar`)
- **Storefront v2 (`glm5.3-flash`, Alembic `0010`):** Custom `store_name`, categories, showcase products, fixed `₹` typography, WhatsApp Order Bag, and Mayura multilingual translation.
- **Sarvam Cookbook Toolkit (`backend/app/api/v1/toolkit.py`):**
  - **Indic Soundbox AI** (`Bulbul v4-flash` live payment announcements)
  - **Live Analytics Charts** (`GET /api/v1/toolkit/charts`)
  - **4-Sheet Excel Export** (`GET /api/v1/toolkit/workbook.xlsx`)
  - **Downloadable 16:9 PowerPoint Deck** (`POST /api/v1/toolkit/deck.pptx`, `python-pptx`)

### 5. Deterministic 1080p Launch Film (HyperFrames + FFmpeg)
- `video/nexora-v3/index.html` — 60.4s **dual-voice** flagship launch video (`shubh_enhi_ads` + `simran_enhi_customer` + `shubh_hi_ads`), original 120 BPM electronic beat & SFX, sweeping 3D silk ribbons, 3D tilted tablet with approve click ripple, halftone dot-matrix sound wave, rapid-fire 5-language montage (**Hindi · Tamil · Bengali · Marathi · Telugu**), and halftone cream end card rendered via `npx hyperframes render` + FFmpeg 9.1.

---

## Sarvam AI Stack (11 / 11 Products Wired Server-Side)

| # | Product | Model / Platform | Role in NEXORA |
| :-: | :--- | :--- | :--- |
| 1 | **Sarvam 105B** | `sarvam-105b` / `sarvam-105b-conversations` | ~1.1s JSON routing, in-place form edits, email drafts, GST bills, RAG chat |
| 2 | **Token Factory** | `gemma4` Vision & `glm5.3-flash` | Packet OCR, live screen-share Q&A/code, themed storefront generation |
| 3 | **Sarvam Prism** | `sarvam-prism` | Calibrated fast intent & priority triage |
| 4 | **Saaras** | `saaras:v4` (`codemix`) | 11-language STT in `/studio`, `/ask`, camera & screen turns |
| 5 | **Bulbul** | `bulbul:v4-flash` | Streaming TTS replies, barge-in, Indic Soundbox AI, launch film dual-voice |
| 6 | **Dictate** | `sarvam-dictate-v2` | Dictation endpoint with custom vocabulary |
| 7 | **Mayura / Translate** | `mayura:v1` | Multilingual storefront translation bar |
| 8 | **Document AI** | `sarvam-vision-v1` | GST invoice & document extraction |
| 9 | **Voice Agents** | Sarvam Samvaad (`+91 79658 65417`) | Outbound reminder calls, On-Start hook & 5 inbound webhook tools |
| 10 | **Content Studio** | `sarvam-voice-clone-v1` | Instant voice profile & clone synthesis |
| 11 | **Cowork** | Managed Agent Companion | Multi-agent workspace companion & ledger integration |

---

## Verification & Quality Gates

```powershell
cd backend
uv run ruff check .       # All checks passed!
uv run mypy app           # Success: no issues found in 48 source files
uv run pytest -q          # 38 passed

cd ../apps/web
npm run typecheck         # 0 errors
npm run lint              # eslint . --max-warnings 0
npm run build             # 23 static routes + dynamic /store/[slug] (runtime Google Fonts)
```

---

## Quick Start (Local)

```powershell
git clone https://github.com/dev200413y/NEXORA-AI-Workforce-Business-Operating-System.git
cd NEXORA-AI-Workforce-Business-Operating-System
Copy-Item .env.example .env
# Add SARVAM_API_KEY (and optional SAMVAAD_API_KEY / SAMVAAD_WEBHOOK_SECRET) in .env

# Backend (:8000)
cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.db.seed
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Frontend (:3000)
cd ../apps/web
# Set NEXT_PUBLIC_FIREBASE_* in apps/web/.env.local (never commit .env.local!)
npm install
npm run dev
```

---

## Security & Honest Pre-GA Notes

- **Multi-tenant JWT isolation:** `workspace_id` is always derived server-side from signed JWT + DB membership.
- **No leaked secrets:** `.env`, `.env.local`, `SAMVAAD_API_KEY`, `SAMVAAD_WEBHOOK_SECRET`, and `SARVAM_API_KEY` stay strictly server-side/gitignored; Firebase web config loads exclusively from `NEXT_PUBLIC_FIREBASE_*` env vars (restricted via HTTP referrers).
- **Short-lived Google OAuth tokens:** Kept only in `sessionStorage` on the client and never persisted unencrypted in the database.
- **Human safety gates:** Third-party email sends remain behind explicit human approval; Tier 4 money transfers are excluded from autonomous execution.
- **Rate limits & auditability:** Per-IP sliding-window protection (`backend/app/core/rate_limit.py`), Audit Log, and Agent Work Ledger.
- **Deployment honesty:** AWS ECS Express Mode (`ap-southeast-2`, 3-min Canary rollout) currently runs ephemeral SQLite fallback; **Aurora PostgreSQL 17 Serverless v2** is provisioned and ready to attach via `DATABASE_URL` for durable multi-seller persistence across container restarts. Post-hackathon: rotate all API keys and secrets.
