# Plain Dockerfile syntax on purpose: no BuildKit-only features, so it builds
# with whatever builder a stock Ubuntu Docker install provides.

# ---- base: Node 22 LTS with the pnpm version pinned in package.json
FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
# pnpm straight from npm, not corepack: corepack's bundled signing keys can lag
# behind new pnpm releases and fail the build.
COPY package.json /tmp/package.json
RUN npm install -g "$(node -p 'require("/tmp/package.json").packageManager')" \
 && rm /tmp/package.json

# ---- deps: install from the lockfile only
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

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
COPY --chown=fenix:fenix scripts/entrypoint.sh ./entrypoint.sh
RUN chmod 0755 ./entrypoint.sh

USER fenix
EXPOSE 3000
ENTRYPOINT ["./entrypoint.sh"]
