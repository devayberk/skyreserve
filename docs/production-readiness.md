# Production readiness report

SkyReserve is a reservation demo with seeded inventory, simulated fares, and printable demo e-tickets.

## Implemented

- Traveler registration, email verification, password reset, session renewal, flight search, checkout, reservations, cancellation, and e-tickets.
- Admin access with role checks, dashboard metrics, flight management, and user activation controls.
- Persistent booking idempotency, authoritative fare validation, atomic seat allocation, and database-backed rate limits.
- Trusted ingress, nonce-based content security policy, HTTPS session cookies, and structured application logs that omit raw request data.
- Separate production images and Compose configuration, Prisma migration job, recoverable database archives, least-privileged application role, and separate commands for admin creation and future demo seed data.

## Final security and QA recheck

| Earlier finding | Verification |
| --- | --- |
| Dependency advisories and duplicated generated TypeScript types | `npm audit` reported zero advisories for both full dependency trees and production subsets. Frontend type checking, ESLint, and production build passed. Backend type checking and the production image build passed. |
| Duplicate or stale-price reservations | All 25 backend smoke checks and the booking regression suite passed, including concurrent replay, price changes, and round-trip rollback. |
| Shared rate limits and untrusted forwarding headers | The rate limit regression passed, including user isolation, rejected forwarded addresses, and state after container recreation. Isolated log and browser tests checked secret redaction and nonce-based CSP. |
| Production privileges and recovery | Isolated tests verified unprivileged runtime processes, an HTTPS-only gateway, graceful backend shutdown, fresh migrations, restricted application grants, and restoration into a second PostgreSQL instance. |

In the isolated HTTPS environment, registration, verification, login, session renewal, reservation replay, and ticket access worked with Secure cookies. Authenticated implicit TLS email worked against a local SMTP test server. The operator commands created a verified admin and populated missing future flights.

Final browser QA covered flight search and sorting, the checkout sign-in gate, reservation cancellation, ticket printing, admin navigation, and editing flight prices. The local TLS fixture also verified password reset and rejection of the old password and reused reset link. The four portfolio screenshots use synthetic data. The local secret scan reported no findings in publishable paths or stored Git blobs. The CI workflow has been validated locally and awaits its first run on GitHub.

## Outstanding checks and limitations

| Area | Current status |
| --- | --- |
| Public HTTPS | Local HTTPS was tested with a test certificate. Public DNS, a publicly trusted certificate, and its renewal procedure still need verification on the target host. |
| Email provider | Real SMTP delivery and end-to-end STARTTLS remain unverified. Choose a provider, validate certificate checks and authentication on the actual SMTP connection, and test verification and password reset delivery. |
| Booking notification | The database commits before the email is sent. A backend outage in that interval can leave the reservation confirmed with no confirmation email. The booking remains available in the traveler’s account. The current system has no durable email outbox or delivery retry queue. |
| Inventory | The app uses seeded demo flights and fares. Keep future inventory populated for walkthroughs. Real airline feeds and payment processing are outside the demo’s scope. |

## Before a live release

- [ ] Confirm the project-wide license and preserve the upstream notices in the [attribution notes](licenses.md).
- [ ] Provision the actual host, DNS, certificates, and certificate renewal. Verify TLS access and cookie, HSTS, and CSP behavior on the public origin.
- [ ] Prepare a private production environment from [the application configuration example](../.env.production.example). Generate distinct credentials and mount the TLS key with restrictive permissions.
- [ ] Verify that PostgreSQL, the API, and the frontend stay on private networks and that only the gateway is reachable from the internet.
- [ ] Back up the target database before applying an update. Rehearse the restore with the production privileges against a separate recovery database.
- [ ] Create a production administrator through the operator command. Maintain an explicit process for creating, rotating, and revoking privileged credentials.
- [ ] Validate live SMTP delivery and STARTTLS, including bounce handling for authentication email. Decide whether missed booking notifications are acceptable or require durable email retries before release.
- [ ] Review npm advisory results, run regressions, and confirm gateway and service health monitoring on the target host.
- [ ] Seed future flights only if the target is a demo environment.

## Operator commands

The following example assumes an existing production environment file and a production database with completed migrations. Run it in Bash. Keep archives outside the repository and protect them as database records.

```bash
prod=(docker compose --env-file .env.production -f docker-compose.production.yml -p skyreserve-production)

IFS= read -rs -p 'Production admin password: ' admin_password
printf '\n'
printf '%s\n' "$admin_password" | "${prod[@]}" run --rm -T operations \
  node dist/prisma/create-production-admin.js ADMIN_EMAIL GIVEN_NAME FAMILY_NAME
unset admin_password

"${prod[@]}" run --rm -T operations \
  node dist/prisma/seed-production-flights.js --confirm-demo --days 30

bash ops/production/postgres/backup.sh .env.production skyreserve-production /path/to/private/backup.dump
```

Create a private recovery environment file with fresh database credentials. Start only the `db` service in a distinct recovery Compose project before restoring. The restore script requires an empty application schema.

```bash
docker compose --env-file .env.recovery -f docker-compose.production.yml \
  -p skyreserve-production-recovery up -d --wait db
bash ops/production/postgres/restore.sh .env.recovery skyreserve-production-recovery \
  /path/to/private/backup.dump
```
