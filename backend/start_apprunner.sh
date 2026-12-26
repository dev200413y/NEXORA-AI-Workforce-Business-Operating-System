#!/usr/bin/env sh
set -eu

mkdir -p data
alembic upgrade head

if [ "${ENABLE_DEMO_SEED:-false}" = "true" ]; then
  python3 -m app.db.seed
fi

exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
