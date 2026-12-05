#!/usr/bin/env bash
# Tests for scripts/backup.sh and scripts/restore.sh.
#
# Uses a scratch database (fenix_backup_test) and an rclone remote of
# `type = local` in a temp dir, so it never touches the real data or Drive.
#
#   native (default): a local Postgres (dev: localhost:5433, user fenix/fenix)
#   BACKUP_TEST_MODE=docker: the running compose stack on the server; the
#     scratch database lives inside the db container, the app is not stopped.
#
# Prints "ALL BACKUP TESTS PASSED" and exits 0 only if every check passes.
# shellcheck disable=SC2016  # single-quoted snippets run in a child shell on purpose
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

MODE=${BACKUP_TEST_MODE:-native}
TEST_DB=fenix_backup_test
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

export RCLONE_CONFIG="$WORK/rclone.conf"
printf '[testremote]\ntype = local\n' > "$RCLONE_CONFIG"
mkdir -p "$WORK/remote" "$WORK/state"
REMOTE="testremote:$WORK/remote"
MARKER="$WORK/state/last-backup"
export BACKUP_LOG="$WORK/backup.log"

if [ "$MODE" = docker ]; then
  DB_UP="docker compose exec -T -e POSTGRES_DB=$TEST_DB db"
  # Same container, wrong port: pg_dump cannot reach the server, as when db is down.
  DB_DOWN="docker compose exec -T -e POSTGRES_DB=$TEST_DB -e PGPORT=5999 db"
else
  PG_DUMP=$(command -v pg_dump || echo /opt/homebrew/opt/postgresql@16/bin/pg_dump)
  PGBIN=${PGBIN:-$(dirname "$PG_DUMP")}
  BASE="env PATH=$PGBIN:/usr/bin:/bin PGHOST=${PGHOST:-localhost} PGPASSWORD=${PGPASSWORD:-fenix} POSTGRES_USER=${PGUSER:-fenix} POSTGRES_DB=$TEST_DB"
  DB_UP="$BASE PGPORT=${PGPORT:-5433}"
  DB_DOWN="$BASE PGPORT=5999"
fi

failures=0
ok() { echo "  ok   $*"; }
ko() { echo "  FAIL $*"; failures=$((failures + 1)); }
check() { local label=$1; shift; if "$@"; then ok "$label"; else ko "$label"; fi; }

# Runs SQL (stdin) in the scratch database, or in the database given as $1.
sql() {
  local cmd
  read -r -a cmd <<< "$DB_UP"
  "${cmd[@]}" sh -c 'psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "${1:-$POSTGRES_DB}"' _ "${1:-}"
}

reset_scratch_db() {
  sql postgres <<SQL
drop database if exists $TEST_DB with (force);
create database $TEST_DB;
SQL
}

backup() {
  RCLONE_REMOTE=${RCLONE_REMOTE_OVERRIDE:-$REMOTE} BACKUP_MARKER_PATH=$MARKER DB_EXEC=${DB_EXEC_OVERRIDE:-$DB_UP} \
    BACKUP_DB_WAIT=${BACKUP_DB_WAIT_OVERRIDE:-2} BACKUP_DB_POLL=1 \
    bash scripts/backup.sh >> "$WORK/run.log" 2>&1
}

restore() {
  RCLONE_REMOTE=$REMOTE DB_EXEC=$DB_UP APP_STOP_CMD=true APP_START_CMD=${APP_START_OVERRIDE:-true} \
    bash scripts/restore.sh "$@" >> "$WORK/run.log" 2>&1
}

# A database that refuses its first two commands, like Postgres still starting
# while the server boots (the catch-up backup after a power cut runs then).
cat > "$WORK/starting-db.sh" <<EOF
#!/usr/bin/env bash
n=\$(cat "$WORK/starting-count" 2>/dev/null || echo 0)
echo \$((n + 1)) > "$WORK/starting-count"
if [ "\$n" -lt 2 ]; then echo "the database system is starting up" >&2; exit 1; fi
exec $DB_UP "\$@"
EOF

remote_dumps() { find "$WORK/remote" -name 'fenix-*.sql.gz' | sort; }
user_count() { echo 'select count(*) from "user";' | sql; }

echo "backup tests (mode: $MODE)"

# --- fixture: a scratch database with three users
reset_scratch_db
sql <<'SQL'
create table "user" (id int primary key, email text not null);
insert into "user" values (1, 'davi@fenix'), (2, 'loja@fenix'), (3, 'inv@fenix');
SQL
before=$(user_count)

# An expired backup and an unrelated old file already sit in the remote.
touch -t 202001010000 "$WORK/remote/fenix-2020-01-01T0000.sql.gz" "$WORK/remote/outro-arquivo.txt"

echo "1. successful backup"
backup; rc=$?
check "exits 0" test "$rc" -eq 0
new_dump=$(remote_dumps | grep -v 2020-01-01 | head -1)
check "a fenix-YYYY-MM-DDTHHMM.sql.gz reached the remote" test -n "$new_dump"
check "file name matches the pattern" bash -c '[[ "$(basename "$1")" =~ ^fenix-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}\.sql\.gz$ ]]' _ "$new_dump"
check "dump is valid gzip" gzip -t "$new_dump"
check "dump is complete" bash -c 'gzip -dc "$1" | grep -q "PostgreSQL database dump complete"' _ "$new_dump"
check "marker written" test -s "$MARKER"
check "marker is an ISO-8601 timestamp" grep -Eq '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([+-][0-9]{2}:?[0-9]{2}|Z)$' "$MARKER"
check "backups older than 30 days are pruned" test ! -e "$WORK/remote/fenix-2020-01-01T0000.sql.gz"
check "files that are not backups are kept" test -e "$WORK/remote/outro-arquivo.txt"

KNOWN="2026-01-01T00:00:00-03:00"
dumps_before=$(remote_dumps | wc -l)

echo "2. remote does not exist"
echo "$KNOWN" > "$MARKER"
RCLONE_REMOTE_OVERRIDE="naoexiste:" backup; rc=$?
check "exits non-zero" test "$rc" -ne 0
check "marker unchanged" test "$(cat "$MARKER")" = "$KNOWN"

echo "3. database is down"
echo "$KNOWN" > "$MARKER"
DB_EXEC_OVERRIDE=$DB_DOWN backup; rc=$?
check "exits non-zero" test "$rc" -ne 0
check "marker unchanged" test "$(cat "$MARKER")" = "$KNOWN"
check "nothing new uploaded" test "$(remote_dumps | wc -l)" -eq "$dumps_before"

echo "4. temp space unusable (stands in for a full disk)"
echo "$KNOWN" > "$MARKER"
BACKUP_TMPDIR="$WORK/does-not-exist" backup; rc=$?
check "exits non-zero" test "$rc" -ne 0
check "marker unchanged" test "$(cat "$MARKER")" = "$KNOWN"

echo "4b. database still starting (catch-up backup right after a reboot)"
echo "$KNOWN" > "$MARKER"
rm -f "$WORK/starting-count"
BACKUP_DB_WAIT_OVERRIDE=10 DB_EXEC_OVERRIDE="bash $WORK/starting-db.sh" backup; rc=$?
check "waits for the database and exits 0" test "$rc" -eq 0
check "marker updated" test "$(cat "$MARKER")" != "$KNOWN"

echo "5. restore asks for confirmation"
echo "nao" | restore "$(basename "$new_dump")"; rc=$?
check "refuses without typing RESTAURAR" test "$rc" -ne 0
check "database untouched" test "$(user_count)" = "$before"

echo "6. restore into an empty database"
reset_scratch_db
APP_START_OVERRIDE="touch $WORK/app-started-ok" restore "$(basename "$new_dump")" --yes; rc=$?
check "exits 0" test "$rc" -eq 0
check "user count equals the count before the backup ($before)" test "$(user_count 2>/dev/null)" = "$before"
check "app started again" test -e "$WORK/app-started-ok"

echo "7. a restore that fails midway leaves the app stopped"
# Passes the integrity checks (valid gzip, completion trailer) but breaks while loading.
printf 'create table partial (id int);\nselect no_such_function();\n-- PostgreSQL database dump complete\n' \
  | gzip > "$WORK/remote/fenix-2026-01-01T0000.sql.gz"
APP_START_OVERRIDE="touch $WORK/app-started-bad" restore fenix-2026-01-01T0000.sql.gz --yes; rc=$?
check "exits non-zero" test "$rc" -ne 0
check "app is not started on a half-loaded database" test ! -e "$WORK/app-started-bad"

sql postgres <<< "drop database if exists $TEST_DB with (force);" >/dev/null

if [ "$failures" -ne 0 ]; then
  echo "$failures check(s) failed. Script output:"
  cat "$WORK/run.log"
  exit 1
fi
echo "ALL BACKUP TESTS PASSED"
