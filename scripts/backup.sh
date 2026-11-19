#!/usr/bin/env bash
# Daily offsite backup of the Fenix database.
#
#   pg_dump (inside the db container) | gzip → temp file → verify
#   → rclone to $RCLONE_REMOTE → prune backups older than 30 days
#   → only then write the success marker read by /api/health.
#
# Any failure exits non-zero and leaves the marker untouched, so a silent
# failure shows up as "backup atrasado" in /api/health after 26 h.
#
# Settings (environment):
#   RCLONE_REMOTE       destination, default gdrive:fenix-backups
#   BACKUP_MARKER_PATH  success marker, default /var/lib/fenix/last-backup
#   BACKUP_LOG          log file, default /var/log/fenix-backup.log
#   BACKUP_TMPDIR       where the dump is staged, default /var/tmp
#   BACKUP_DB_WAIT      seconds to wait for Postgres to accept connections, default 300
#   DB_EXEC             how to run a command next to Postgres,
#                       default "docker compose exec -T db" (tests override it)
# shellcheck disable=SC2016  # the sh -c snippets expand inside the container
set -euo pipefail
cd "$(dirname "$0")/.."

RCLONE_REMOTE=${RCLONE_REMOTE:-gdrive:fenix-backups}
MARKER=${BACKUP_MARKER_PATH:-/var/lib/fenix/last-backup}
LOG=${BACKUP_LOG:-/var/log/fenix-backup.log}
TMP_ROOT=${BACKUP_TMPDIR:-/var/tmp}
DB_WAIT=${BACKUP_DB_WAIT:-300}
DB_POLL=${BACKUP_DB_POLL:-5}
RETENTION=30d
read -r -a DB_EXEC_CMD <<< "${DB_EXEC:-docker compose exec -T db}"

log() { printf '%s %s\n' "$(date -Iseconds)" "$*" | tee -a "$LOG" >&2; }

STAGE=""
cleanup() { [ -n "$STAGE" ] && rm -rf "$STAGE"; return 0; }
trap cleanup EXIT
trap 'log "FAILED (line $LINENO): backup not completed; marker left unchanged"' ERR

NAME="fenix-$(date +%Y-%m-%dT%H%M).sql.gz"
log "start $NAME → $RCLONE_REMOTE"

# 0. After a power cut this runs while Docker is still bringing Postgres up:
#    wait for it (bounded) instead of failing the catch-up backup.
waited=0
until "${DB_EXEC_CMD[@]}" sh -c 'pg_isready -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > /dev/null 2>&1; do
  if [ "$waited" -ge "$DB_WAIT" ]; then
    log "FAILED: database not ready after ${DB_WAIT}s; marker left unchanged"
    exit 1
  fi
  sleep "$DB_POLL"
  waited=$((waited + DB_POLL))
done
[ "$waited" -gt 0 ] && log "database ready after ${waited}s"

STAGE=$(mktemp -d "$TMP_ROOT/fenix-backup.XXXXXX")
FILE="$STAGE/$NAME"

# 1. Dump. pipefail makes a pg_dump failure fail the pipeline even though gzip succeeds.
"${DB_EXEC_CMD[@]}" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges' | gzip -9 > "$FILE"

# 2. Verify before shipping: valid gzip and pg_dump's own completion trailer.
gzip -t "$FILE"
gzip -dc "$FILE" | tail -n 5 | grep -q "PostgreSQL database dump complete"
log "dump ok ($(du -h "$FILE" | cut -f1))"

# 3. Offsite copy (rclone verifies size/checksum after the transfer).
rclone copyto "$FILE" "$RCLONE_REMOTE/$NAME" 2>> "$LOG"
log "uploaded"

# 4. Retention: only our own backup files, only older than 30 days.
rclone delete "$RCLONE_REMOTE" --min-age "$RETENTION" --include "fenix-*.sql.gz" 2>> "$LOG"
log "pruned backups older than $RETENTION"

# 5. Success marker, written atomically.
mkdir -p "$(dirname "$MARKER")"
date -Iseconds > "$MARKER.tmp"
mv "$MARKER.tmp" "$MARKER"
log "done; marker $(cat "$MARKER")"
