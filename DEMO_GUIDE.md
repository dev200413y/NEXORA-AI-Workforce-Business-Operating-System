# NEXORA — Demo Guide (Phase 1 Foundation)

## Seeded Isolated Demo Workspaces

Running `uv run python -m app.db.seed` creates two **completely isolated**, clearly labelled demo workspaces:

| Account | Email | Password | Workspace | Type | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Demo Retail Owner** | `owner@kaveri-retail.demo` | `nexora-demo-2026` | **Kaveri Retail Co.** | `business` | Products, low-stock alerts, leads, tickets, pending approvals, sample ledger entries |
| **Demo Creator Owner** | `mehta@apex-studio.demo` | `nexora-demo-2026` | **Apex Creator Studio** | `creator` | Separate workspace proving strict tenant isolation (different inventory, leads, tickets) |

> **Demo Disclaimer:** All seeded records carry `is_demo = true` and are clearly badged **Demo** in the UI. No real emails, phone calls, social posts, or payments are executed.

## Phase 1 Walkthrough
1. Open `http://localhost:3000`.
2. Click **Enter Kaveri Retail (Demo)** (or register a brand-new account).
3. Inspect **Overview**: workspace KPIs, exception queue, pending approvals, integration health (showing honest `Not configured` / `Disconnected` / `Demo` / `Live` states), and recent Activity Ledger.
4. Open **Products & Inventory**: filter low-stock items, add a new SKU, or adjust stock quantity — changes persist to the DB and record an `audit_logs` entry.
5. Open **CRM & Sales**: view customers, leads, tickets, and create a new lead.
6. Open **Approvals**: inspect a Tier 3 `Awaiting approval` item and approve or reject it — updates status, reviewer metadata, and writes a verified governance event to the ledger.
7. Open **Integrations**: confirm Sarvam LLM, Saaras v4, Bulbul v4-flash, Doc AI, Gmail, Calendar, Telephony, and WhatsApp report real adapter health states.
8. Toggle **Light / Dark theme** from the top bar.
9. Click **Workspace Switcher** (or sign in as `mehta@apex-studio.demo`) to confirm zero data leaks between workspaces.
