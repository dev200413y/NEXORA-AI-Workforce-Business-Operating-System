#!/usr/bin/env sh
set -eu

# Run Alembic database migrations cleanly before starting Uvicorn.
/app/.venv/bin/alembic upgrade head

# Optional idempotent demo seed when ENABLE_DEMO_SEED=true (default false in prod).
if [ "${ENABLE_DEMO_SEED:-false}" = "true" ]; then
  /app/.venv/bin/python -m app.db.seed
fi

exec /app/.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
