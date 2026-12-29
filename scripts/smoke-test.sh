#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

API_URL="http://$(docker compose port backend 3000)"

TEST_PASSWORD="${TEST_PASSWORD:?Test password is required}"
ADMIN_PASSWORD=$(sed -n 's/^DEV_ADMIN_PASSWORD=//p' .env | head -n 1)

check() {
  local name="$1"
  local expected="$2"
  shift 2

  local actual
  actual=$(curl -sS -o /dev/null -w '%{http_code}' "$@")

  if [ "$actual" = "$expected" ]; then
    echo "PASS | $name | HTTP $actual"
  else
    echo "FAIL | $name | Expected $expected, received $actual"
    exit 1
  fi
}

field() {
  docker compose exec -T backend node -e '
    const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const value = data[process.argv[1]];
    if (typeof value !== "string" || !value) process.exit(1);
    process.stdout.write(value);
  ' "$1"
}

login() {
  local payload
  payload=$(docker compose exec -T \
    -e SMOKE_EMAIL="$1" \
    -e SMOKE_PASSWORD="$2" \
    backend node -e '
      process.stdout.write(JSON.stringify({
        email: process.env.SMOKE_EMAIL,
        password: process.env.SMOKE_PASSWORD
      }));
    ')

  curl -fsS -X POST "$API_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d "$payload"
}

echo "=============================="
echo "SkyReserve API Smoke Tests"
echo "=============================="

check "API health" 200 "$API_URL/api/health"
check "Swagger UI" 200 "$API_URL/api/docs/"
check "OpenAPI JSON" 200 "$API_URL/api/openapi.json"
check "Airports" 200 "$API_URL/api/airports"
check "Airlines" 200 "$API_URL/api/airlines"
check "Aircraft" 200 "$API_URL/api/aircraft"

check "Unauthenticated profile" 401 "$API_URL/api/auth/me"
check "Invalid token" 401 "$API_URL/api/auth/me" \
  -H "Authorization: Bearer fake-token"

check "Invalid login" 401 \
  -X POST "$API_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"WrongPassword"}'

LOGIN_RESPONSE=$(login "${TEST_EMAIL:-test@example.com}" "$TEST_PASSWORD")

ACCESS_TOKEN=$(printf '%s' "$LOGIN_RESPONSE" | field accessToken)
REFRESH_TOKEN=$(printf '%s' "$LOGIN_RESPONSE" | field refreshToken)

echo "PASS | User login"

check "Authenticated profile" 200 "$API_URL/api/auth/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

check "My reservations" 200 "$API_URL/api/reservations" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

check "User blocked from admin" 403 "$API_URL/api/admin/dashboard" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

REFRESH_RESPONSE=$(curl -fsS \
  -X POST "$API_URL/api/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}")

NEW_ACCESS_TOKEN=$(printf '%s' "$REFRESH_RESPONSE" | field accessToken)
NEW_REFRESH_TOKEN=$(printf '%s' "$REFRESH_RESPONSE" | field refreshToken)

if [ "$REFRESH_TOKEN" = "$NEW_REFRESH_TOKEN" ]; then
  echo "FAIL | Refresh token rotation"
  exit 1
fi

echo "PASS | Refresh token rotation"

check "Old refresh token rejected" 401 \
  -X POST "$API_URL/api/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN\"}"

check "Refreshed access token" 200 "$API_URL/api/auth/me" \
  -H "Authorization: Bearer $NEW_ACCESS_TOKEN"

check "Logout" 200 \
  -X POST "$API_URL/api/auth/logout" \
  -H "Authorization: Bearer $NEW_ACCESS_TOKEN"

check "Revoked access token" 401 "$API_URL/api/auth/me" \
  -H "Authorization: Bearer $NEW_ACCESS_TOKEN"

check "Revoked refresh token" 401 \
  -X POST "$API_URL/api/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$NEW_REFRESH_TOKEN\"}"

ADMIN_RESPONSE=$(login "admin@skyreserve.example" "$ADMIN_PASSWORD")
ADMIN_TOKEN=$(printf '%s' "$ADMIN_RESPONSE" | field accessToken)

echo "PASS | Admin login"

check "Admin dashboard" 200 "$API_URL/api/admin/dashboard" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

check "Admin users" 200 "$API_URL/api/admin/users" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

check "Admin flights" 200 "$API_URL/api/admin/flights" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

check "Admin reservations" 200 "$API_URL/api/admin/reservations" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

check "Admin logout" 200 \
  -X POST "$API_URL/api/auth/logout" \
  -H "Authorization: Bearer $ADMIN_TOKEN"

echo "=============================="
echo "ALL SMOKE TESTS PASSED"
echo "=============================="
