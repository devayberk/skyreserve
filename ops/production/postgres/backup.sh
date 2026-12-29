#!/usr/bin/env bash
set -euo pipefail
umask 077

postgres_scripts="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
source "$postgres_scripts/archive-common.sh"

[[ "$#" = 3 ]] || abort 'Usage: backup.sh ENV_FILE PROJECT OUTPUT_ARCHIVE'
production_project "$1" "$2"

archive="$3"
[[ "$archive" = /* ]] || archive="$PWD/$archive"
[[ ! -e "$archive" && ! -L "$archive" ]] || abort 'The backup destination already exists.'
temporary="$(mktemp "$archive.tmp.XXXXXXXX")"
trap 'rm -f -- "$temporary"' EXIT

"${compose[@]}" exec -T db sh -eu -c '
  export PGPASSWORD="$SKYRESERVE_MIGRATION_PASSWORD"
  exec pg_dump --host=127.0.0.1 --username=skyreserve_migrator --dbname="$POSTGRES_DB" \
    --format=custom --schema=public --no-owner --no-privileges
' > "$temporary" || abort 'Could not create the database archive.'
[[ -s "$temporary" ]] || abort 'The database archive is empty.'
"${compose[@]}" exec -T db pg_restore --list < "$temporary" > /dev/null ||
  abort 'The database archive catalog is not readable.'
"${compose[@]}" exec -T db pg_restore --exit-on-error --file=/dev/null < "$temporary" ||
  abort 'The database archive payload is not readable.'
ln -- "$temporary" "$archive" || abort 'Could not publish the archive destination.'
printf 'Backup verified: %s\n' "$archive"
