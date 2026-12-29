#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

if [[ -e .env || -L .env ]]; then
  printf '%s\n' '.env already exists. Keep it to continue using the existing development database.' >&2
  exit 1
fi

umask 077
draft=$(mktemp .env.local.XXXXXXXX)
trap 'rm -f -- "$draft"' EXIT

while IFS= read -r line; do
  case "$line" in
    POSTGRES_PASSWORD=|JWT_ACCESS_SECRET=|SKYRESERVE_INGRESS_KEY=|SKYRESERVE_BFF_KEY=)
      value=$(openssl rand -hex 32)
      printf '%s%s\n' "$line" "$value"
      ;;
    *)
      printf '%s\n' "$line"
      ;;
  esac
done < .env.example > "$draft"

ln -- "$draft" .env
printf '%s\n' 'Created the local .env file with private permissions.'
