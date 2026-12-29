"""Run the booking regression and smoke suites in disposable Docker services.

Usage: python3 scripts/booking-idempotency-test.py skyreserve-backend:latest
The backend image must be built from the code under test.
"""

import concurrent.futures
import datetime
import json
import os
from pathlib import Path
import re
import secrets
import selectors
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid


REPO = Path(__file__).resolve().parents[1]
RESERVATIONS = "/api/reservations"
ADMIN_EMAIL = "admin@skyreserve.example"
USER_EMAIL = "test@example.com"
OTHER_EMAIL = "booking-other@example.com"


class TestFailure(Exception):
    pass


def require(condition, message):
    if not condition:
        raise TestFailure(message)


def request(base, path, *, token=None, key=None, body=None, method="GET"):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if key:
        headers["Idempotency-Key"] = key
    if body is not None:
        headers["Content-Type"] = "application/json"
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        response = opener.open(urllib.request.Request(
            base + path, headers=headers, method=method,
            data=json.dumps(body).encode() if body is not None else None,
        ), timeout=12)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        payload = response.read()
        return response.status, json.loads(payload) if payload else {}


class Cluster:
    def __init__(self, folder, image):
        self.folder = Path(folder)
        self.environment = {key: value for key, value in os.environ.items() if not key.startswith("COMPOSE_")}
        self.environment.update({
            "COMPOSE_PROJECT_NAME": "skyreserve7b_" + secrets.token_hex(8),
            "COMPOSE_FILE": str(self.folder / "compose.json"),
            "NO_PROXY": "127.0.0.1,localhost",
            "no_proxy": "127.0.0.1,localhost",
            "TEST_EMAIL": USER_EMAIL,
            "TEST_PASSWORD": secrets.token_urlsafe(32),
        })
        self.admin_password = secrets.token_urlsafe(32)
        db_password = secrets.token_urlsafe(32)
        (self.folder / ".env").touch(mode=0o600)
        (self.folder / ".env").write_text("DEV_ADMIN_PASSWORD=" + self.admin_password + "\n")
        backend_env = {
            "DATABASE_URL": f"postgresql://smoke:{db_password}@db:5432/smoke",
            "NODE_ENV": "development", "PORT": "3000", "FRONTEND_URL": "http://localhost:5173",
            "JWT_ACCESS_SECRET": secrets.token_urlsafe(64), "DEV_ADMIN_PASSWORD": self.admin_password,
            "TEST_PASSWORD": self.environment["TEST_PASSWORD"], "SMTP_HOST": "mailpit", "SMTP_PORT": "1025",
        }
        seed_users = '''
import bcrypt from "bcryptjs";
import { prisma } from "./src/config/database.ts";
try {
  const passwordHash = await bcrypt.hash(process.env.TEST_PASSWORD, 12);
  for (const email of ["test@example.com", "booking-other@example.com"]) {
    await prisma.user.upsert({ where: { email }, update: {}, create: {
      email, firstName: "Booking", lastName: "Fixture", passwordHash, emailVerifiedAt: new Date()
    }});
  }
} finally { await prisma.$disconnect(); }
'''
        # Compose treats $$ as a literal dollar. The command never contains credentials.
        script = "\n".join([
            "echo STAGE_GENERATE", "npm run db:generate", "echo STAGE_TYPECHECK", "npm run typecheck",
            "echo STAGE_MIGRATE", "./node_modules/.bin/prisma migrate deploy", "echo STAGE_FIXTURES",
            "./node_modules/.bin/tsx prisma/seed.ts", "./node_modules/.bin/tsx prisma/seed-dev-admin.ts",
            f"node --import tsx --input-type=module <<'JS'\n{seed_users}\nJS", "echo STAGE_START", "exec npm run start",
        ]).replace("$", "$$")
        configuration = {"services": {
            "db": {"image": "postgres:17", "tmpfs": ["/var/lib/postgresql/data"],
                   "environment": {"POSTGRES_DB": "smoke", "POSTGRES_USER": "smoke", "POSTGRES_PASSWORD": db_password},
                   "healthcheck": {"test": ["CMD", "pg_isready", "-U", "smoke", "-d", "smoke"],
                                   "interval": "1s", "timeout": "2s", "retries": 30}},
            "mailpit": {"image": "axllent/mailpit:latest", "ports": ["127.0.0.1::8025"]},
            "backend": {"image": image, "ports": ["127.0.0.1::3000"], "command": ["sh", "-ec", script],
                        "environment": backend_env, "depends_on": {"db": {"condition": "service_healthy"}}},
        }}
        (self.folder / "compose.json").write_text(json.dumps(configuration))

    def command(self, *args, data=None):
        return subprocess.run(args, cwd=self.folder, env=self.environment, text=True,
                              input=data, capture_output=True, check=False, timeout=80)

    def compose(self, *args, data=None):
        return self.command("docker", "compose", *args, data=data)

    def origin(self, service, port):
        result = self.compose("port", service, str(port))
        address = result.stdout.strip()
        require(result.returncode == 0 and re.fullmatch(r"127\.0\.0\.1:[0-9]+", address), "loopback port exposure")
        return "http://" + address

    def wait_backend(self):
        for attempt in range(60):
            try:
                self.api = self.origin("backend", 3000)
                if request(self.api, "/api/health")[0] == 200:
                    return
            except (OSError, TestFailure):
                pass
            if attempt % 3 == 0 and self.compose("ps", "--all", "--status", "exited", "--services", "backend").stdout.strip() == "backend":
                logs = self.compose("logs", "--no-color", "--no-log-prefix", "backend").stdout
                stages = re.findall(r"(?m)^STAGE_(GENERATE|TYPECHECK|MIGRATE|FIXTURES|START)$", logs)
                codes = sorted(set(re.findall(r"\b(?:TS[0-9]{4,5}|P[0-9]{4})\b", logs)))
                raise TestFailure("backend startup " + " ".join([*stages[-1:], *codes]))
            time.sleep(0.5)
        raise TestFailure("backend health timeout")

    def sql(self, query):
        result = self.compose("exec", "-T", "db", "psql", "-XqAt", "-U", "smoke", "-d", "smoke", "-v", "ON_ERROR_STOP=1", data=query)
        require(result.returncode == 0, "fixture SQL query")
        return result.stdout.strip()

    def recreate_backend(self):
        db = self.compose("ps", "-q", "db").stdout.strip()
        backend = self.compose("ps", "-q", "backend").stdout.strip()
        result = self.compose("up", "-d", "--no-deps", "--no-build", "--pull", "never", "--force-recreate", "backend")
        require(result.returncode == 0 and db and backend, "backend container recreation")
        self.wait_backend()
        require(self.compose("ps", "-q", "db").stdout.strip() == db, "same isolated database after recreation")
        require(self.compose("ps", "-q", "backend").stdout.strip() != backend, "new backend container after recreation")

    def smoke(self):
        (self.folder / "scripts").mkdir()
        script = self.folder / "scripts" / "smoke-test.sh"
        shutil.copyfile(REPO / "scripts" / "smoke-test.sh", script)
        result = self.command("bash", "+x", str(script))
        passed = re.findall(r"(?m)^PASS \| [A-Za-z ]+(?: \| HTTP [0-9]{3})?$", result.stdout)
        require(result.returncode == 0 and len(passed) == 25, f"existing backend smoke suite ({len(passed)}/25)")
        print("PASS | Existing backend smoke tests (25/25)", flush=True)


def expect(result, status, label, code=None):
    actual, payload = result
    require(actual == status and (code is None or payload.get("code") == code), f"{label} (HTTP {actual}, expected {status})")
    return payload


def price(amount, currency="TRY"):
    return {"amountMinor": amount, "currency": currency}


def one_way(flight, seat, amount, currency="TRY"):
    return {"flightId": flight, "cabin": "ECONOMY", "acceptedPrice": price(amount, currency),
            "passengers": [{"firstName": "Booking", "lastName": "Fixture", "seatNumber": seat}]}


def exercise(cluster):
    def api(path, **kwargs):
        return request(cluster.api, path, **kwargs)

    def login(email, password):
        payload = expect(api("/api/auth/login", body={"email": email, "password": password}, method="POST"), 200, "fixture login")
        return payload["accessToken"], str(uuid.UUID(payload["user"]["id"]))

    def confirm(token, key, body, *, round_trip=False):
        path = RESERVATIONS + ("/round-trip" if round_trip else "")
        return api(path, token=token, key=key, body=body, method="POST")

    def lookup(token, key):
        return api(RESERVATIONS + "/idempotency", token=token, key=key)

    def records(user_id):
        return cluster.sql(f'''SELECT json_build_array(
            (SELECT count(*) FROM "BookingIdempotency" WHERE "userId" = '{user_id}'),
            (SELECT count(*) FROM "RoundTrip" WHERE "userId" = '{user_id}'),
            (SELECT count(*) FROM "Reservation" WHERE "userId" = '{user_id}'),
            (SELECT count(*) FROM "Ticket" t JOIN "Passenger" p ON p.id = t."passengerId"
              JOIN "Reservation" r ON r.id = p."reservationId" WHERE r."userId" = '{user_id}'));''')

    def seat_state(flight, seat):
        return cluster.sql(f'''SELECT "availableEconomy", s.status FROM "Flight" f
            JOIN "Seat" s ON s."flightId" = f.id WHERE f.id = '{flight}' AND s."seatNumber" = '{seat}';''')

    def create_flight(token, number, origin, destination, days, amount):
        depart = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=days)
        body = {"flightNumber": number, "airlineCode": "TK", "aircraftCode": "A320", "from": origin, "to": destination,
                "departureAt": depart.isoformat(timespec="seconds"),
                "arrivalAt": (depart + datetime.timedelta(hours=3)).isoformat(timespec="seconds"),
                "economyPriceMinor": amount, "businessPriceMinor": amount * 2}
        payload = expect(api("/api/admin/flights", token=token, body=body, method="POST"), 201, "fixture flight")
        return str(uuid.UUID(payload["data"]["id"]))

    admin, _ = login(ADMIN_EMAIL, cluster.admin_password)
    user, user_id = login(USER_EMAIL, cluster.environment["TEST_PASSWORD"])
    other, other_id = login(OTHER_EMAIL, cluster.environment["TEST_PASSWORD"])
    outbound = create_flight(admin, "TK9611", "IST", "LHR", 20, 30_000)
    inbound = create_flight(admin, "TK9612", "LHR", "IST", 23, 42_000)
    key = str(uuid.uuid4())
    original = one_way(outbound, "10A", 30_000)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        submissions = [pool.submit(confirm, user, key, original) for _ in range(2)]
        replay, created = sorted((submission.result() for submission in submissions), key=lambda result: result[0])
    created = expect(created, 201, "initial concurrent request")
    replay = expect(replay, 200, "concurrent replay")
    booking = created["data"]
    require(created["replayed"] is False and created["emailSent"] is True and replay["replayed"] is True
            and "emailSent" not in replay and replay["data"] == booking, "concurrent replay returns same booking and ticket")
    require(json.loads(records(user_id)) == [1, 0, 1, 1], "one claim, one reservation and one ticket")
    print("PASS | Concurrent identical booking requests create one booking and ticket", flush=True)

    cluster.recreate_backend()
    admin, _ = login(ADMIN_EMAIL, cluster.admin_password)
    expect(api(f"/api/admin/flights/{outbound}/prices", token=admin, body={"economyPriceMinor": 31_000}, method="PATCH"), 200, "admin price update")
    replay = expect(confirm(user, key, original), 200, "replay after backend recreation and changed price")
    owner = expect(lookup(user, key), 200, "owner lookup")
    require(replay["data"]["pnr"] == booking["pnr"] and replay["data"]["totalPriceMinor"] == 30_000
            and owner["data"] == {"pnr": booking["pnr"]}, "persistent reference to confirmed price")
    mailpit = cluster.origin("mailpit", 8025)
    messages = expect(request(mailpit, "/api/v1/messages"), 200, "Mailpit inbox")["messages"]
    require(sum(message.get("Subject") == "Booking confirmed - " + booking["pnr"] for message in messages) == 1,
            "Mailpit confirmation must be emitted once even after replay")
    print("PASS | Replay and lookup survive Docker recreation without duplicate mail", flush=True)

    expect(lookup(other, key), 404, "cross-user attempt lookup")
    expect(api(RESERVATIONS + "/" + booking["pnr"], token=other), 404, "cross-user booking detail")
    expect(confirm(user, key, one_way(outbound, "10B", 31_000)), 409, "same key with different body", "IDEMPOTENCY_CONFLICT")
    other_booking = expect(confirm(other, key, one_way(outbound, "10B", 31_000)), 201, "same UUID scoped to another user")["data"]
    require(other_booking["pnr"] != booking["pnr"] and json.loads(records(other_id)) == [1, 0, 1, 1], "isolated owner result")
    print("PASS | Different payload conflict and user-scoped keys and booking access", flush=True)

    stale_key = str(uuid.uuid4())
    initial = records(user_id), seat_state(outbound, "10C")
    for stale in [price(30_000), price(31_000, "EUR")]:
        stale_response = expect(confirm(user, stale_key, {**one_way(outbound, "10C", 31_000), "acceptedPrice": stale}),
                                409, "stale confirmed fare", "PRICE_CHANGED")
        require(stale_response["currentPrices"] == {"outbound": price(31_000)}, "fresh one-way quote")
    require((records(user_id), seat_state(outbound, "10C")) == initial, "stale fare leaves no side effects")
    expect(lookup(user, stale_key), 404, "stale fare rolled back its key")
    expect(confirm(user, str(uuid.uuid4()), one_way(outbound, "10C", 31_000)), 201, "updated price accepted explicitly")
    print("PASS | Stale amount or currency requires fresh confirmation without a reservation", flush=True)

    # Both users target the same seat on whichever leg is processed second.
    blocked_flight = max(outbound, inbound)
    blocked_price = 31_000 if blocked_flight == outbound else 42_000
    competing = one_way(blocked_flight, "10D", blocked_price)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        submissions = [pool.submit(confirm, token, str(uuid.uuid4()), competing) for token in (user, other)]
        winner, loser = sorted((submission.result() for submission in submissions), key=lambda result: result[0])
    expect(winner, 201, "seat collision winner")
    expect(loser, 409, "seat collision loser", "SEAT_UNAVAILABLE")
    print("PASS | Two users cannot book the same seat with independent keys", flush=True)

    round_key = str(uuid.uuid4())
    round_prices = {"outbound": price(31_000), "return": price(42_000)}
    free_flight = min(outbound, inbound)
    before_round = records(user_id), seat_state(free_flight, "10D")
    round_body = {"outboundFlightId": outbound, "returnFlightId": inbound, "cabin": "ECONOMY",
                  "acceptedPrices": round_prices, "passengers": [{"firstName": "Booking", "lastName": "Fixture",
                  "outboundSeatNumber": "10D", "returnSeatNumber": "10D"}]}
    stale_round = {**round_body, "acceptedPrices": {**round_prices, "return": price(41_000)}}
    quote = expect(confirm(user, round_key, stale_round, round_trip=True), 409, "round-trip stale fare", "PRICE_CHANGED")
    require(quote["currentPrices"] == round_prices, "updated fare for both legs")
    expect(confirm(user, round_key, round_body, round_trip=True), 409, "second-leg seat unavailable", "SEAT_UNAVAILABLE")
    require((records(user_id), seat_state(free_flight, "10D")) == before_round, "first leg and claim rolled back")
    expect(lookup(user, round_key), 404, "round-trip failed attempt not found")
    passenger_key = "outboundSeatNumber" if blocked_flight == outbound else "returnSeatNumber"
    round_body["passengers"][0][passenger_key] = "10E"
    round_data = expect(confirm(user, round_key, round_body, round_trip=True), 201, "successful round-trip")["data"]
    replay = expect(confirm(user, round_key, round_body, round_trip=True), 200, "round-trip replay")
    require(round_data == replay["data"] and round_data["totalPriceMinor"] == 73_000 and replay["replayed"] is True,
            "round-trip replays same two tickets at accepted prices")
    require(expect(lookup(user, round_key), 200, "round-trip owner lookup")["data"] == {"roundTripId": round_data["roundTripId"]},
            "owner lookup returns original round trip")
    expect(lookup(other, round_key), 404, "cross-user round-trip attempt")
    print("PASS | Round-trip price validation, second-leg rollback, reconfirmation and replay", flush=True)

    return outbound, user, user_id, confirm, records, seat_state


def concurrent_price(cluster, result):
    flight, user, user_id, confirm, records, seat_state = result
    before = records(user_id), seat_state(flight, "10F")
    args = ["docker", "compose", "exec", "-T", "db", "psql", "-XqAt", "-U", "smoke", "-d", "smoke", "-v", "ON_ERROR_STOP=1"]
    with subprocess.Popen(args, cwd=cluster.folder, env=cluster.environment, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True) as writer:
        try:
            writer.stdin.write(f'''BEGIN; UPDATE "Flight" SET "economyPriceMinor" = 32000 WHERE id = '{flight}';
                SELECT pg_backend_pid();\n''')
            writer.stdin.flush()
            with selectors.DefaultSelector() as readiness:
                readiness.register(writer.stdout, selectors.EVENT_READ)
                require(bool(readiness.select(8)), "price writer acquired row")
            pid = int(writer.stdout.readline().strip())
            key = str(uuid.uuid4())
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                pending = pool.submit(confirm, user, key, one_way(flight, "10F", 31_000))
                deadline = time.monotonic() + 3.0
                waiting = False
                while time.monotonic() < deadline and not pending.done():
                    waiting = cluster.sql(f"SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE {pid} = ANY(pg_blocking_pids(pid)));\n") == "t"
                    if waiting:
                        break
                    time.sleep(0.05)
                writer.stdin.write("COMMIT;\n\\q\n")
                writer.stdin.flush()
                require(writer.wait(timeout=5) == 0 and waiting, "booking was blocked on concurrent price transaction")
                response = expect(pending.result(), 409, "price changed during row lock", "PRICE_CHANGED")
                require(response["currentPrices"] == {"outbound": price(32_000)}, "post-lock price is current")
        finally:
            if writer.poll() is None:
                writer.kill()
                writer.wait(timeout=5)
    require((records(user_id), seat_state(flight, "10F")) == before, "concurrent price conflict left no booking or inventory change")
    print("PASS | Concurrent price writer commits before booking and stale fare is rejected", flush=True)


def main(image):
    with tempfile.TemporaryDirectory(prefix="skyreserve-7b-tests-") as folder:
        cluster = Cluster(folder, image)
        try:
            require(cluster.compose("up", "-d", "--no-build", "--pull", "never").returncode == 0, "start disposable Compose project")
            cluster.wait_backend()
            print("PASS | Prisma generate, backend TypeScript and migration in isolated PostgreSQL", flush=True)
            cluster.smoke()
            concurrent_price(cluster, exercise(cluster))
        finally:
            require(cluster.compose("down").returncode == 0, "clean disposable Compose project")


if __name__ == "__main__":
    try:
        require(len(sys.argv) == 2, "provide the prebuilt backend image tag")
        main(sys.argv[1])
    except TestFailure as error:
        print("FAIL | " + str(error), file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
        print("FAIL | Test runner error (" + type(error).__name__ + ")", file=sys.stderr)
        sys.exit(1)
