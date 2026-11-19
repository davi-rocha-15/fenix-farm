#!/usr/bin/env bash
# Restores the Fenix database from a backup. DESTROYS the current database.
#
#   scripts/restore.sh <backup> [--yes]
#
# <backup> is a file name in $RCLONE_REMOTE (e.g. fenix-2026-11-20T0317.sql.gz),
# a full rclone path (remote:dir/file.sql.gz) or a local .sql.gz file.
# Without --yes it asks you to type RESTAURAR.
#
# Settings (environment): RCLONE_REMOTE (default gdrive:fenix-backups),
# DB_EXEC (default "docker compose exec -T db"),
# APP_STOP_CMD / APP_START_CMD (default stop/start the app container).
# shellcheck disable=SC2016  # the sh -c snippets expand inside the container
set -euo pipefail
cd "$(dirname "$0")/.."

usage() { echo "uso: scripts/restore.sh <arquivo-de-backup> [--yes]" >&2; exit 2; }

SOURCE=""
ASSUME_YES=false
for arg in "$@"; do
  case "$arg" in
    --yes) ASSUME_YES=true ;;
    -*) usage ;;
    *) if [ -z "$SOURCE" ]; then SOURCE=$arg; else usage; fi ;;
  esac
done
[ -n "$SOURCE" ] || usage

RCLONE_REMOTE=${RCLONE_REMOTE:-gdrive:fenix-backups}
read -r -a DB_EXEC_CMD <<< "${DB_EXEC:-docker compose exec -T db}"
read -r -a APP_STOP <<< "${APP_STOP_CMD:-docker compose stop app}"
read -r -a APP_START <<< "${APP_START_CMD:-docker compose start app}"

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
FILE="$STAGE/restore.sql.gz"

# 1. Fetch and check the backup before touching anything.
if [ -f "$SOURCE" ]; then
  cp "$SOURCE" "$FILE"
elif [[ "$SOURCE" == *:* ]]; then
  rclone copyto "$SOURCE" "$FILE"
else
  rclone copyto "$RCLONE_REMOTE/$SOURCE" "$FILE"
fi
gzip -t "$FILE"
gzip -dc "$FILE" | tail -n 5 | grep -q "PostgreSQL database dump complete" || {
  echo "o backup está incompleto; nada foi alterado" >&2
  exit 1
}

# 2. Confirm.
if [ "$ASSUME_YES" != true ]; then
  echo "Isto APAGA o banco atual e coloca no lugar o conteúdo de $SOURCE."
  printf 'Digite RESTAURAR para continuar: '
  read -r answer || answer=""
  if [ "$answer" != "RESTAURAR" ]; then
    echo "cancelado; nada foi alterado" >&2
    exit 1
  fi
fi

# 3. Stop the app, recreate the database, load the dump, start the app
#    (its entrypoint re-applies any newer migrations).
#    If anything fails from here on, the app stays STOPPED: starting it on a
#    half-loaded database would let people write into it and the nightly
#    backup would copy that broken state.
"${APP_STOP[@]}"
trap 'rm -rf "$STAGE"; echo "A RESTAURAÇÃO FALHOU: o app ficou parado para não rodar sobre um banco incompleto. Rode o restore de novo (ou com outro backup). Para religar mesmo assim: docker compose start app" >&2' EXIT

"${DB_EXEC_CMD[@]}" sh -c '
  dropdb -U "$POSTGRES_USER" --if-exists --force "$POSTGRES_DB" &&
  createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
gzip -dc "$FILE" | "${DB_EXEC_CMD[@]}" sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > /dev/null

trap 'rm -rf "$STAGE"' EXIT
"${APP_START[@]}"
echo "restaurado: $SOURCE"
