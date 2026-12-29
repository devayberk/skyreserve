#!/usr/bin/env bash
set -euo pipefail

postgres_scripts="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
source "$postgres_scripts/archive-common.sh"

[[ "$#" = 3 ]] || abort 'Usage: restore.sh ENV_FILE EMPTY_PRODUCTION_PROJECT INPUT_ARCHIVE'
production_project "$1" "$2"

archive="$3"
[[ -f "$archive" && -s "$archive" && -r "$archive" ]] || abort 'The backup archive is not readable.'

services="$("${compose[@]}" ps --services --status running)"
[[ "$services" = db ]] || abort 'Start only the database service in the recovery project before restoring.'

empty_schema_sql="$(cat <<'SQL'
SELECT NOT EXISTS (
  SELECT FROM pg_namespace
  WHERE nspname NOT IN ('public', 'information_schema')
    AND nspname NOT LIKE 'pg\_%'
) AND NOT EXISTS (
  SELECT FROM pg_depend
  WHERE refclassid = 'pg_namespace'::regclass AND refobjid = 'public'::regnamespace
);
SQL
)"

"${compose[@]}" exec -T db sh -eu -c '
  umask 077
  work="$(mktemp -d)"
  trap '"'"'rm -rf -- "$work"'"'"' EXIT
  export PGPASSWORD="$SKYRESERVE_MIGRATION_PASSWORD"
  connect() {
    "$@" --host=127.0.0.1 --username=skyreserve_migrator --dbname="$POSTGRES_DB"
  }

  cat > "$work/backup.dump"
  pg_restore --list "$work/backup.dump" > "$work/all.list"
  # The bootstrap role owns the destination schema and its metadata.
  sed -E '"'"'/^[0-9]+; [0-9]+ [0-9]+ (SCHEMA - public|COMMENT - SCHEMA public) /d'"'"' "$work/all.list" > "$work/restore.list"

  empty="$(connect psql -XAt -v ON_ERROR_STOP=1 -c "$1")"
  if [ "$empty" != t ]; then
    printf "%s\n" "Refusing to restore over existing application objects." >&2
    exit 1
  fi

  connect pg_restore --no-owner --no-privileges --single-transaction \
    --use-list="$work/restore.list" "$work/backup.dump" 2> /dev/null
' restore "$empty_schema_sql" < "$archive" || abort 'Restore failed. Use an empty recovery database and an archive from backup.sh.'

"${compose[@]}" exec -T db sh -eu -c '
  export PGPASSWORD="$SKYRESERVE_MIGRATION_PASSWORD"
  exec psql -Xq --host=127.0.0.1 --username=skyreserve_migrator --dbname="$POSTGRES_DB" \
    --set=ON_ERROR_STOP=1
' < "$postgres_scripts/runtime-grants.sql" || abort 'Data was restored. Apply runtime-grants.sql before starting the application.'

printf 'Restore and runtime grants verified for project %s.\n' "$2"
