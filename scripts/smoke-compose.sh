#!/usr/bin/env bash
# Smoke test of the production stack: it must come back by itself after a
# restart and after down/up, keep its data, and tolerate migrations re-running.
#
# Run on the server, from the repository, AFTER seeding the admin
# (docs/ops/deploy.md). Prints "SMOKE OK"; exits non-zero on any failure.
set -euo pipefail
cd "$(dirname "$0")/.."

HEALTH_URL=http://127.0.0.1:3000/api/health

fail() { echo "SMOKE FAIL: $*" >&2; exit 1; }
step() { echo "== $*"; }

wait_health() {
  for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null "$HEALTH_URL"; then echo "health 200"; return 0; fi
    sleep 2
  done
  docker compose ps
  docker compose logs --tail 50 app
  fail "health did not return 200 after $1"
}

admin_count() {
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA' <<'SQL' | tr -d '[:space:]'
select count(*) from "user" where role = 'admin';
SQL
}

restart_policy() {
  docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$(docker compose ps -q "$1")"
}

command -v docker >/dev/null || fail "docker is not installed on this machine"
docker compose version >/dev/null 2>&1 || fail "the docker compose plugin is missing"
[ -f .env ] || fail ".env not found (see docs/ops/deploy.md)"

step "compose file is valid"
docker compose config -q || fail "docker-compose.yml is invalid"

step "build and start"
docker compose up -d --build
wait_health "first start"

step "seeded admin present"
before=$(admin_count)
[ "${before:-0}" -ge 1 ] 2>/dev/null || fail "no admin user — seed it first (docs/ops/deploy.md), then rerun"
echo "admins: $before"

step "restart policy survives reboots and crashes"
for service in app db; do
  policy=$(restart_policy "$service")
  [ "$policy" = "unless-stopped" ] || fail "$service restart policy is '$policy'"
  echo "$service: $policy"
done

step "postgres is not published on the host"
if docker compose port db 5432 >/dev/null 2>&1; then fail "db port 5432 is published"; fi
echo "db: internal only"

step "docker compose restart"
docker compose restart
wait_health "restart"

step "docker compose down && up (volume must keep the data)"
docker compose down
docker compose up -d
wait_health "down/up"

after=$(admin_count)
[ "$after" = "$before" ] || fail "admin count changed: before=$before after=$after"
echo "admins: $after"

step "migrations re-run without error"
docker compose exec -T app node scripts/migrate.mjs || fail "re-running migrations failed"

echo "SMOKE OK"
