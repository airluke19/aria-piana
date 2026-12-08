FROM python:3.13-slim AS base
COPY --from=ghcr.io/astral-sh/uv:0.9.30 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_PROJECT_ENVIRONMENT=/venv UV_COMPILE_BYTECODE=1 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

FROM base AS test
RUN uv sync --frozen
COPY . .
CMD ["/venv/bin/pytest", "-q", "-p", "no:cacheprovider"]

FROM base AS run
COPY aria ./aria
RUN useradd -r -u 10001 aria
USER aria
CMD ["/venv/bin/python", "-m", "aria.main"]
