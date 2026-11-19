#!/usr/bin/env bash
# Build the production (standalone) server and run it, the same artifact the
# Docker image ships. Used by the e2e suite; PORT and the app env come from
# the caller.
set -euo pipefail
cd "$(dirname "$0")/.."

pnpm build
# Standalone output does not include static assets or public/; copy them in,
# exactly as the Dockerfile does.
rm -rf .next/standalone/.next/static .next/standalone/public
cp -R .next/static .next/standalone/.next/static
cp -R public .next/standalone/public
exec node .next/standalone/server.js
