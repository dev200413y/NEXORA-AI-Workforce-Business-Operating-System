# NEXORA — Deployment Guide

## Recommended Topology (AWS Amplify + Backend Container)

> **Important:** AWS Amplify Hosting deploys the **Next.js 15 frontend (`apps/web`)**. Because FastAPI requires a persistent Python container (and `SARVAM_API_KEY` / `JWT_SECRET` must stay strictly server-side), deploy `backend/` separately to **AWS App Runner**, **ECS Fargate**, **Google Cloud Run**, **Render**, or **Railway**.

---

## 1. Frontend — AWS Amplify Hosting (`apps/web`)

The monorepo root includes [amplify.yml](./amplify.yml) pre-configured with `appRoot: apps/web`.

1. Open **AWS Amplify Console** → **Create new app** → Connect GitHub repo `NEXORA-AI-Workforce-Business-Operating-System` (`main`).
2. Amplify auto-detects `amplify.yml` (Next.js SSR build).
3. Add **only** this public environment variable in Amplify:
   - `NEXT_PUBLIC_API_BASE_URL=https://<your-backend-url>`
4. **NEVER** put `SARVAM_API_KEY`, `DATABASE_URL`, or `JWT_SECRET` in Amplify Hosting environment variables.
5. Deploy and copy your generated URL (`https://main.<app-id>.amplifyapp.com`) — add it to the backend's `CORS_ORIGINS`.

---

## 2. Backend — Container Host (`backend/Dockerfile`)

Works out-of-the-box on **AWS App Runner**, **ECS Fargate**, **Google Cloud Run**, **Render**, or **Railway** using [backend/Dockerfile](./backend/Dockerfile) and [backend/entrypoint.sh](./backend/entrypoint.sh).

### Startup behavior
On container boot, `entrypoint.sh` automatically:
1. Runs `alembic upgrade head` (applies migrations `0001` → `0007`).
2. Optionally runs `python -m app.db.seed` when `ENABLE_DEMO_SEED=true` (idempotent).
3. Starts `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`.

### Required Backend Environment Variables (set in host Secret Manager, NEVER in Git)
```text
APP_ENV=production
CORS_ORIGINS=https://main.<app-id>.amplifyapp.com
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/nexora
JWT_SECRET=<generate 48+ random chars>
SARVAM_API_KEY=<your key from indus.sarvam.ai>
SARVAM_CHAT_MODEL=sarvam-105b
SARVAM_STT_MODEL=saaras:v4
SARVAM_TTS_MODEL=bulbul:v4-flash
SARVAM_DOC_MODEL=sarvam-vision-v1
SAMVAAD_WEBHOOK_SECRET=<optional shared secret for Samvaad X-Nexora-Webhook-Key header>
ENABLE_DEMO_LOGIN=true        # set false after hackathon demo
ENABLE_DEMO_SEED=true         # optional: seeds Kaveri Retail & Apex Creator demo workspaces
```

### Health Check Endpoint
- Path: `/health`
- Returns DB connectivity, dialect (`postgresql` vs `sqlite` fallback), and boolean integration flags (never exposes secret values).

---

## 3. Managed Database & Local Parity

- **Production:** Managed **PostgreSQL 16** with `pgvector` (AWS RDS PostgreSQL, Supabase, or Neon).
- **Local parity:**
  ```powershell
  docker compose up -d
  ```
- Note: Without `DATABASE_URL`, the container falls back to local SQLite (`/app/data/nexora.db`) which is ephemeral on redeploy — always attach managed PostgreSQL for persistent production data!

---

## 4. Pre-Launch Security Checklist
- [ ] Verify `.env` is NOT committed to Git (`git ls-files | findstr .env`).
- [ ] Set a strong random `JWT_SECRET` (min 32 bytes).
- [ ] Restrict `CORS_ORIGINS` strictly to your Amplify domain (no `*`).
- [ ] Verify `GET https://<backend>/health` returns `status: "ok"` and `"sarvam": true`.
- [ ] Confirm cross-origin login from Amplify uses `Authorization: Bearer` (works even when browsers block third-party cookies).
- [ ] Add auth/rate-limiting on `GET /api/v1/voice/stream-tts` before public traffic so Sarvam TTS credits stay protected.
- [ ] Wire the 5 Samvaad tool URLs (`capture-task`, `create-ticket`, `add-product`, `update-stock`, `kirana-alerts/{slug}`) inside Sarvam Samvaad → `NEXORA v2` → `Tools` with header `X-Nexora-Webhook-Key`.
