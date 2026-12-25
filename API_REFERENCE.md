# NEXORA — API Reference

Base path: `/api/v1` (except `/health`). Every response includes an `X-Request-ID` header. Protected routes require a valid JWT via `Authorization: Bearer <token>` or the `nexora_session` HttpOnly cookie. The active `workspace_id` is always derived from the verified token and confirmed against `workspace_members`.

## Phase 1 Implemented Endpoints

### System
- `GET /health` — Service status, database dialect (`postgresql` or `sqlite` fallback), database connectivity, and configured integration flags (never exposes secret values).

### Authentication & Workspaces
- `POST /api/v1/auth/register` — Create user, personal organization, workspace, owner membership, and issue session JWT + cookie.
- `POST /api/v1/auth/login` — Authenticate with email/password.
- `POST /api/v1/auth/demo` — Sign in to a seeded demo workspace (`account`: `"retail"` or `"creator"`, gated by `ENABLE_DEMO_LOGIN=true`).
- `POST /api/v1/auth/logout` — Clear session cookie.
- `GET /api/v1/auth/me` — Return current user, active workspace, role, and all server-verified workspace memberships.
- `POST /api/v1/auth/switch-workspace` — Switch active workspace after verifying membership in DB; re-issues JWT.

### Overview & Governance
- `GET /api/v1/overview/summary` — Tenant-scoped KPIs (products, low-stock count, customers, leads, open tickets, pending approvals, integration states) + recent ledger items + exception items.
- `GET /api/v1/ledger` — Paginated `agent_work_ledger` entries for the active workspace.
- `GET /api/v1/approvals` — List approval requests (`?status=` optional filter).
- `POST /api/v1/approvals/{approval_id}/approve` — Approve a Tier 3 action (owner/admin role check, writes audit + ledger entry).
- `POST /api/v1/approvals/{approval_id}/reject` — Reject an approval request with optional note.

### Products & Inventory
- `GET /api/v1/inventory/products` — List products (`?q=` search, `?low_stock_only=true`).
- `POST /api/v1/inventory/products` — Create a product (SKU unique per workspace).
- `GET /api/v1/inventory/products/{product_id}` — Fetch single workspace-scoped product (404 across tenants).
- `PATCH /api/v1/inventory/products/{product_id}` — Update stock/price/reorder fields; records audit log.

### CRM & Sales
- `GET /api/v1/crm/customers` — List customers.
- `GET /api/v1/crm/leads` — List leads.
- `POST /api/v1/crm/leads` — Create a lead; records audit log & activity.
- `GET /api/v1/crm/tickets` — List support tickets.
- `GET /api/v1/crm/activities` — List CRM activities timeline.

### Integrations
- `GET /api/v1/integrations` — Return live health check results for all registered adapters (`sarvam_llm`, `sarvam_stt`, `sarvam_tts`, `sarvam_doc_ai`, `google_gmail`, `google_calendar`, `telephony`, `whatsapp`).

## Planned Endpoints (Phases 2–5)
- `POST /api/v1/agent/chat`, `GET /api/v1/agent/runs`, `GET /api/v1/agent/runs/{run_id}`
- `POST /api/v1/support/tickets`, `POST /api/v1/finance/invoices`
- `POST /api/v1/marketing/content/generate`
- `GET /api/v1/automations`, `POST /api/v1/automations/{automation_id}/run`
- `GET /api/v1/dashboard/daily-briefing`
- `POST /api/v1/voice/transcribe`, `POST /api/v1/voice/synthesize`
