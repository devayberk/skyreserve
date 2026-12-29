# SkyReserve

SkyReserve is a full-stack flight reservation demo. Travelers can search a seeded schedule, select seats, confirm a quoted fare, and manage their own reservations. An admin interface supports flight and user operations. The project uses simulated inventory and fares and does not process payments or issue tickets valid for travel.

![SkyReserve home page with a flight search form](docs/screenshots/home.webp)

## Features

- **Flight search** with one-way and round-trip itineraries, cabin selection, availability, and sortable results.
- **Reservation checkout** with passenger details, seat selection, a server-validated price, and atomic round-trip booking. A PostgreSQL-backed idempotency key makes a repeated confirmation safe across restarts.
- **Booking management** with reservation history, cancellation, and printable demo e-tickets.
- **Account flows** for email verification, password reset, and session renewal through HTTP-only cookies.
- **Administration** with booking and inventory metrics, flight creation and pricing, and user status management.

| Area | Technology |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, Lucide, Recharts |
| API | Node.js 24, Express, TypeScript, Zod, Prisma, OpenAPI |
| Data | PostgreSQL 17 |
| Runtime | Docker Compose, Nginx, Mailpit for local email, authenticated TLS SMTP for production |

## Architecture

```mermaid
flowchart LR
    Browser["Traveler or admin browser"] --> Gateway["Nginx gateway"]
    Gateway --> Next["Next.js pages and route handlers"]
    Next --> API["Express API"]
    API --> DB[("PostgreSQL")]
    API --> Mail["Mailpit locally or TLS SMTP in production"]
    Migrate["Prisma migration job"] --> DB
    Ops["Production operator commands"] --> DB
```

The Next.js route handlers keep backend credentials out of client JavaScript. The gateway replaces untrusted forwarding headers, and the API validates the proxy identity before using the forwarded address for rate limits. The production Compose configuration uses private networks for the frontend, API, and data services and exposes only the HTTPS gateway. See the [proxy configuration](infra/nginx/README.md) and [production readiness report](docs/production-readiness.md).

## Run locally with Docker

Install Docker Engine with the Compose plugin, Bash, and OpenSSL. Docker Desktop can also run this setup for personal use under its applicable terms. [Docker Desktop terms](https://docs.docker.com/subscription-billing/desktop-license/)

Run these commands from the repository root. The environment helper creates a private local `.env` from [the example](.env.example) with generated credentials. If you already have a local `.env`, begin with the Compose build step.

```bash
bash scripts/init-local-env.sh
docker compose build backend
docker compose run --rm backend sh -ec '
  npm run db:generate
  ./node_modules/.bin/prisma migrate deploy
  ./node_modules/.bin/tsx prisma/seed.ts
'
docker compose up -d --build
```

Open [http://localhost:5173](http://localhost:5173). Change `SKYRESERVE_FRONTEND_PORT` in your local environment if you need a different port. Use `docker compose ps` to check service state or `docker compose stop` to stop services while keeping the database volume.

To add a demo flight schedule and seat inventory, run the following. Try Istanbul (IST) to London Heathrow (LHR) tomorrow or another date within the seeded period.

```bash
docker compose exec -T backend sh -ec '
  ./node_modules/.bin/tsx prisma/seed-flights.ts
  ./node_modules/.bin/tsx prisma/seed-seats.ts
'
```

Register a traveler in the browser. Run `docker compose port mailpit 8025` to find the local inbox and open the verification email. For an optional local admin account, run this in Bash and enter a unique password of at least 24 characters and no more than 72 bytes. The account email is `admin@skyreserve.example`. Running the command again rotates that local account’s password and revokes its sessions.

```bash
IFS= read -rs -p 'Development admin password: ' DEV_ADMIN_PASSWORD
printf '\n'
export DEV_ADMIN_PASSWORD
docker compose exec -T -e DEV_ADMIN_PASSWORD backend ./node_modules/.bin/tsx prisma/seed-dev-admin.ts
unset DEV_ADMIN_PASSWORD
```

## API documentation

Run `docker compose port backend 3000` to find the loopback address, then open `/api/docs/` for Swagger UI or `/api/openapi.json` for the OpenAPI document. The [versioned API specification](backend/openapi.json) is also available in the repository. Swagger UI is enabled in development.

## Quality checks

Use Node.js 24 and npm with the committed lockfiles for source checks.

```bash
(cd frontend && npm ci && ./node_modules/.bin/next typegen && npm run typecheck && npm run lint && npm run build)
(cd backend && npm ci && npm run db:generate && npm run typecheck && npm run build)
(cd frontend && npm audit)
(cd backend && npm audit)
```

The integration scripts require Docker Compose and Python 3. They create temporary database and mail containers. The booking suite also runs all 25 backend smoke checks.

```bash
docker build --target development --tag skyreserve-backend:qa backend
docker pull postgres:17
docker pull axllent/mailpit:latest
python3 scripts/booking-idempotency-test.py skyreserve-backend:qa
python3 scripts/rate-limit-test.py skyreserve-backend:qa
```

The [GitHub Actions workflow](.github/workflows/ci.yml) runs the source checks and the isolated integration suites.

## Screenshots

Screenshots were captured with synthetic demo data.

[View the mobile home page](docs/screenshots/home-mobile.webp).

![Flight search results with an itinerary and fare](docs/screenshots/flight-search.webp)

![Admin dashboard showing demo inventory and reservation metrics](docs/screenshots/admin-dashboard.webp)

## Production and licensing

The [production Compose file](docker-compose.production.yml) and [environment example](.env.production.example) are separate from local development. The [production readiness report](docs/production-readiness.md) records release checks and outstanding live-environment tests. See [asset and dependency attribution](docs/licenses.md) for license and provenance details.
