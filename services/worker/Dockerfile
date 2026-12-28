# syntax=docker/dockerfile:1.7

FROM ghcr.io/astral-sh/uv:python3.12-alpine AS builder
WORKDIR /app/services/worker

ENV UV_COMPILE_BYTECODE=1
ENV UV_LINK_MODE=copy

COPY services/worker/pyproject.toml services/worker/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY services/worker/src ./src
RUN uv sync --frozen --no-dev

FROM python:3.12-alpine AS runtime

RUN apk upgrade --no-cache \
  && adduser -D -u 10001 worker \
  && rm -rf /usr/local/lib/python3.12/site-packages/pip* /usr/local/bin/pip*
WORKDIR /app/services/worker

# Preserve /app/services/worker/src layout so scenarios.py resolves parents[4]/packages/scenarios
COPY --chown=worker:worker --from=builder /app/services/worker/.venv ./.venv
COPY --chown=worker:worker --from=builder /app/services/worker/src ./src
COPY --chown=worker:worker packages/scenarios/rules.json /app/packages/scenarios/rules.json
COPY --chown=worker:worker packages/scenarios/spend.json /app/packages/scenarios/spend.json
COPY --chown=worker:worker packages/scenarios/deck /app/packages/scenarios/deck
COPY --chown=worker:worker packages/scenarios/stages /app/packages/scenarios/stages

ENV PATH="/app/services/worker/.venv/bin:$PATH"
ENV PYTHONUNBUFFERED=1

USER worker
CMD ["ep-worker"]
