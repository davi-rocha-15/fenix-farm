#!/bin/sh
# Container entrypoint: apply pending migrations, then start the app.
# Drizzle records applied migrations in drizzle.__drizzle_migrations, so
# running this on every start (after a reboot, a restart, a redeploy) is safe.
set -eu

cd "$(dirname "$0")"

node scripts/migrate.mjs

# Docker sets HOSTNAME to the container id; the server must listen on all
# interfaces inside the container (the host only publishes 127.0.0.1:3000).
export HOSTNAME=0.0.0.0
exec node server.js
