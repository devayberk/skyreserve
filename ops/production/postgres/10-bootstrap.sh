#!/bin/sh
set -eu

valid_key() {
  case "$1" in
    *[!0123456789abcdef]*) return 1 ;;
  esac
  [ "${#1}" -eq 64 ]
}

if ! valid_key "${POSTGRES_PASSWORD:-}" ||
   ! valid_key "${SKYRESERVE_MIGRATION_PASSWORD:-}" ||
   ! valid_key "${SKYRESERVE_APP_PASSWORD:-}" ||
   [ "$POSTGRES_PASSWORD" = "$SKYRESERVE_MIGRATION_PASSWORD" ] ||
   [ "$POSTGRES_PASSWORD" = "$SKYRESERVE_APP_PASSWORD" ] ||
   [ "$SKYRESERVE_MIGRATION_PASSWORD" = "$SKYRESERVE_APP_PASSWORD" ]; then
  printf '%s\n' 'Configure three distinct lowercase 64-character hexadecimal database passwords.' >&2
  exit 1
fi

case "${POSTGRES_DB:-}" in
  ''|*[!abcdefghijklmnopqrstuvwxyz0123456789_]*|postgres|template0|template1)
    printf '%s\n' 'Set POSTGRES_DB to a dedicated application database name.' >&2
    exit 1
    ;;
esac

case "${POSTGRES_USER:-}" in
  ''|*[!abcdefghijklmnopqrstuvwxyz0123456789_]*|skyreserve_migrator|skyreserve_app)
    printf '%s\n' 'Set POSTGRES_USER to a separate bootstrap role.' >&2
    exit 1
    ;;
esac

if ! PGPASSWORD="$POSTGRES_PASSWORD" psql -Xq \
    --host=/var/run/postgresql --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" \
    --set=ON_ERROR_STOP=1 >/dev/null 2>&1 <<'SQL'
\getenv database POSTGRES_DB
\getenv migration_password SKYRESERVE_MIGRATION_PASSWORD
\getenv app_password SKYRESERVE_APP_PASSWORD

BEGIN;
SET LOCAL log_statement = 'none';
SET LOCAL log_min_error_statement = 'panic';
SET LOCAL password_encryption = 'scram-sha-256';

CREATE ROLE skyreserve_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEROLE NOCREATEDB
  NOREPLICATION NOBYPASSRLS PASSWORD :'migration_password';
CREATE ROLE skyreserve_app LOGIN NOINHERIT NOSUPERUSER NOCREATEROLE NOCREATEDB
  NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';

REVOKE ALL ON DATABASE :"database" FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;
GRANT CONNECT ON DATABASE :"database" TO skyreserve_migrator, skyreserve_app;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO skyreserve_migrator;
GRANT USAGE ON SCHEMA public TO skyreserve_app;
ALTER DEFAULT PRIVILEGES FOR ROLE skyreserve_migrator REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE skyreserve_migrator REVOKE USAGE ON TYPES FROM PUBLIC;
COMMIT;
SQL
then
  printf '%s\n' 'PostgreSQL role provisioning failed.' >&2
  exit 1
fi
