# NEXORA — Deployment Guide

## Target Topology
- **Frontend:** Vercel (Next.js App Router, `apps/web`)
- **Backend:** Google Cloud Run or equivalent container host (`backend/`, FastAPI + Uvicorn)
- **Database:** Managed PostgreSQL 16 with `pgvector` extension enabled and automated backups
- **Queue / Scheduler (Phase 5):** Managed Redis + Celery worker/beat
- **Object Storage (Phase 4+):** Private S3-compatible bucket with signed URLs
- **Secrets:** Cloud Secret Manager (never commit `.env` or embed keys in frontend builds)

## Local Parity Services
`docker-compose.yml` provides `pgvector/pgvector:pg16` and `redis:7-alpine`:
```powershell
docker compose up -d
```

## Production Environment Checklist
- Set `APP_ENV=production`, `ENABLE_DEMO_LOGIN=false` (unless running a dedicated public sandbox).
- Set strong `JWT_SECRET` (min 32 random chars).
- Point `DATABASE_URL` to managed PostgreSQL (`postgresql+psycopg://...`).
- Run `alembic upgrade head` as a release job prior to shifting traffic.
- Configure `CORS_ORIGINS` strictly to your deployed frontend domain(s).
- Set `SARVAM_API_KEY` and verified model IDs in backend secret manager.
- Configure structured logging, request-ID forwarding, `/health` readiness checks, and error alerting.
