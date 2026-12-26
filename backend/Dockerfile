# Production container for NEXORA FastAPI backend
# Works cleanly on AWS App Runner, AWS ECS Fargate, Google Cloud Run, Render, or Railway.

FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

# Install uv for deterministic lockfile installs
COPY --from=ghcr.io/astral-sh/uv:0.10.9 /uv /usr/local/bin/uv

# Copy dependency manifests first for better layer caching
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# Copy application source and migrations
COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x /app/entrypoint.sh

# Create non-root user and writable local fallback data dir
RUN useradd --create-home --shell /bin/bash nexora \
    && mkdir -p /app/data \
    && chown -R nexora:nexora /app

USER nexora

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import os, urllib.request; port=os.environ.get('PORT','8000'); urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=4)"

ENTRYPOINT ["/app/entrypoint.sh"]
