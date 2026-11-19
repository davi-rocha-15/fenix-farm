# syntax=docker/dockerfile:1

# ---- base: Node 22 LTS with pnpm from corepack (version pinned in package.json)
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

# ---- deps: install from the lockfile only
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile

# ---- build: Next standalone output + bundled ops scripts
FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Throwaway values so modules that validate the environment on import can load
# during `next build`. They exist only in this stage; the runner gets the real
# values from .env at start-up and validates them again.
ENV DATABASE_URL=postgres://build:build@localhost:5432/build \
    BETTER_AUTH_SECRET=build-time-placeholder-never-used-at-runtime \
    BETTER_AUTH_URL=http://localhost:3000
RUN pnpm build && pnpm build:scripts

# ---- runner: only what the server needs, as a non-root user
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    TZ=America/Bahia
RUN apk add --no-cache tzdata \
 && addgroup -S -g 1001 fenix \
 && adduser -S -u 1001 -G fenix fenix

COPY --from=build --chown=fenix:fenix /app/.next/standalone ./
COPY --from=build --chown=fenix:fenix /app/.next/static ./.next/static
COPY --from=build --chown=fenix:fenix /app/public ./public
COPY --from=build --chown=fenix:fenix /app/drizzle ./drizzle
COPY --from=build --chown=fenix:fenix /app/dist-scripts ./scripts
COPY --chown=fenix:fenix --chmod=755 scripts/entrypoint.sh ./entrypoint.sh

USER fenix
EXPOSE 3000
ENTRYPOINT ["./entrypoint.sh"]
