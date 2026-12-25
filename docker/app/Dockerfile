# What each stage is for: docs/system/design.md, "Image".
FROM python:3.12-slim AS base

LABEL org.opencontainers.image.description="Keeps every backlog in one place and helps you rotate through them. Self-hosted."
LABEL org.opencontainers.image.source=https://github.com/TheBitBanger/gulgrir
# The publish workflow overrides this with the release number.
LABEL org.opencontainers.image.version=local

ENV PATH=/opt/venv/bin:$PATH PYTHONPATH=/app/src
WORKDIR /app

ENTRYPOINT ["/app/docker/app/entrypoint.sh"]
HEALTHCHECK --start-period=60s CMD ["node", "-e", "fetch('http://127.0.0.1:8765/healthz').then(r => { if (!r.ok) throw r.status })"]


FROM base AS tools

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    gnupg \
    && rm -rf /var/lib/apt/lists/*

ARG NODE_MAJOR=26
ARG PNPM_VERSION=12.19.0
RUN mkdir -p /etc/apt/keyrings \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" > /etc/apt/sources.list.d/nodesource.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends nodejs \
    && npm install -g "pnpm@${PNPM_VERSION}" \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir "poetry==2.5.1" && python -m venv --without-pip /opt/venv

# Only copy these files for better layer caching, when only the application code changes
COPY pyproject.toml poetry.lock ./
COPY ./app/package.json ./app/pnpm-lock.yaml ./app/pnpm-workspace.yaml ./app/tsconfig.json ./app/


FROM tools AS python-deps
RUN VIRTUAL_ENV=/opt/venv poetry install --no-root --only main --no-interaction --no-ansi


FROM tools AS node-deps
RUN pnpm -C app install --prod --frozen-lockfile


FROM tools AS web
RUN pnpm -C app install --frozen-lockfile
COPY ./app/web ./app/web
RUN pnpm -C app exec vite build web


FROM base AS runtime

# Node needs it, and the base lacks it.
RUN apt-get update && apt-get install -y --no-install-recommends libatomic1 && rm -rf /var/lib/apt/lists/*
COPY --from=web /usr/bin/node /usr/local/bin/node
COPY --from=python-deps /opt/venv /opt/venv
COPY --from=node-deps /app/app/node_modules ./app/node_modules
COPY --from=web /app/app/dist/web ./app/dist/web
COPY ./app/package.json ./app/
COPY ./app/src ./app/src
COPY ./src ./src
COPY --chmod=755 ./docker/app/entrypoint.sh ./docker/app/entrypoint.sh
RUN python src/manage.py collectstatic --noinput


FROM tools AS qa

RUN VIRTUAL_ENV=/opt/venv poetry install --no-root --with dev --no-interaction --no-ansi
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
# Change both together: the checksum is from gitleaks' published checksums file for the version.
ARG GITLEAKS_VERSION=8.24.2
ARG GITLEAKS_SHA256=fa0500f6b7e41d28791ebc680f5dd9899cd42b58629218a5f041efa899151a8e
RUN curl -sSfL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz" -o /tmp/gitleaks.tar.gz \
    && echo "${GITLEAKS_SHA256}  /tmp/gitleaks.tar.gz" | sha256sum -c - \
    && tar -xzf /tmp/gitleaks.tar.gz -C /tmp && mv /tmp/gitleaks /usr/local/bin/gitleaks && chmod +x /usr/local/bin/gitleaks && rm -f /tmp/gitleaks.tar.gz
RUN npm install -g stylelint@16.10.0 stylelint-config-standard@36.0.1 postcss@8.5.12 postcss-html@1.8.1
RUN pnpm -C app install --frozen-lockfile

COPY ./app/src ./app/src
COPY ./app/web ./app/web
COPY ./src ./src
COPY --chmod=755 ./docker/app/entrypoint.sh ./docker/app/entrypoint.sh
RUN python src/manage.py collectstatic --noinput
