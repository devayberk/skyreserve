"""Exercise the backend's rate limits against disposable Docker services.

Usage: python3 scripts/rate-limit-test.py skyreserve-backend:latest
"""

from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
from pathlib import Path
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid


def load_isolation_helpers():
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location(
        "skyreserve_booking_tests",
        Path(__file__).resolve().with_name("booking-idempotency-test.py"),
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


isolation = load_isolation_helpers()


def post(cluster, path, body, *, token=None, test_address=None, key=None):
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if test_address:
        headers["X-Forwarded-For"] = test_address
    if key:
        headers["Idempotency-Key"] = key

    request = urllib.request.Request(
        cluster.api + path, data=json.dumps(body).encode(), headers=headers, method="POST"
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        response = opener.open(request, timeout=20)
    except urllib.error.HTTPError as error:
        response = error

    with response:
        payload = json.load(response)
        if response.status == 429:
            retry_after = response.headers.get("Retry-After", "")
            isolation.require(
                payload.get("code") == "RATE_LIMITED"
                and re.fullmatch(r"[1-9][0-9]{0,2}", retry_after)
                and 1 <= int(retry_after) <= 900
                and payload.get("retryAfter") == int(retry_after),
                "rate-limited response has structured error and valid Retry-After",
            )
        return response.status, payload


def expect(result, status, name):
    isolation.require(result[0] == status, f"{name} (HTTP {result[0]}, expected {status})")
    return result[1]


def login(cluster, email, password):
    return post(cluster, "/api/auth/login", {"email": email, "password": password})


def exercise(cluster):
    # Keep the capacity assertions inside one fixed window.
    seconds_to_reset = int(cluster.sql(
        "SELECT 900 - floor(extract(epoch FROM now()))::bigint % 900;"
    ))
    if seconds_to_reset < 35:
        time.sleep(seconds_to_reset + 1)

    password = cluster.environment["TEST_PASSWORD"]
    user = expect(login(cluster, isolation.USER_EMAIL, password), 200, "first fixture login")
    other = expect(login(cluster, isolation.OTHER_EMAIL, password), 200, "second fixture login")

    with ThreadPoolExecutor(max_workers=6) as workers:
        attempts = list(workers.map(
            lambda index: login(
                cluster,
                " LIMIT-FIXTURE@EXAMPLE.COM " if index % 2 else "limit-fixture@example.com",
                "invalid-test-password",
            )[0],
            range(14),
        ))
    isolation.require(attempts.count(401) == 10 and attempts.count(429) == 4,
                      "concurrent normalized account quota admits exactly 10 requests")
    expect(login(cluster, "separate-fixture@example.com", "invalid-test-password"), 401,
           "different account retains its allowance")
    print("PASS | Concurrent login quota and normalized account isolation", flush=True)

    def refresh(refresh_token):
        return post(cluster, "/api/auth/refresh", {"refreshToken": refresh_token})

    rotating_token = user["refreshToken"]
    for _ in range(30):
        rotating_token = expect(refresh(rotating_token), 200, "per-user refresh allowance")["refreshToken"]
    expect(refresh(rotating_token), 429, "refresh rate limit survives token rotation")
    expect(refresh(other["refreshToken"]), 200, "different user retains refresh allowance")
    print("PASS | Per-user refresh quota survives refresh token rotation", flush=True)

    # Re-authenticate to ensure booking rate limits follow the user, not one access token.
    booking_token = expect(login(cluster, isolation.USER_EMAIL, password), 200, "booking fixture login")["accessToken"]
    other_token = expect(login(cluster, isolation.OTHER_EMAIL, password), 200, "other booking login")["accessToken"]
    for index in range(15):
        path = "/api/reservations/round-trip" if index % 2 else "/api/reservations"
        expect(post(cluster, path, {}, token=booking_token, key=str(uuid.uuid4())), 400, "booking allowance")
    expect(post(cluster, "/api/reservations", {}, token=booking_token, key=str(uuid.uuid4())), 429,
           "one-way and round-trip share the user booking quota")
    expect(post(cluster, "/api/reservations", {}, token=other_token, key=str(uuid.uuid4())), 400,
           "different user retains booking allowance")
    print("PASS | Booking quota is isolated by authenticated user", flush=True)

    # Nineteen prior login requests consumed the same address quota.
    for index in range(21):
        expect(post(cluster, "/api/auth/login", {}, test_address=f"192.0.2.{index + 1}"), 400,
               "requests within address quota")
    expect(post(cluster, "/api/auth/login", {}, test_address="198.51.100.1"), 429,
           "untrusted forwarding header does not change address bucket")

    cluster.recreate_backend()
    expect(post(cluster, "/api/auth/login", {}, test_address="203.0.113.1"), 429,
           "address quota remains after backend recreation")
    expect(refresh(rotating_token), 429, "per-user quota remains after backend recreation")
    print("PASS | Untrusted forwarding ignored and throttling survives Docker recreation", flush=True)


def main(image):
    with tempfile.TemporaryDirectory(prefix="skyreserve-7c-rates-") as folder:
        cluster = isolation.Cluster(folder, image)
        try:
            isolation.require(cluster.compose("up", "-d", "--no-build", "--pull", "never").returncode == 0,
                              "start disposable rate limit cluster")
            cluster.wait_backend()
            exercise(cluster)
        finally:
            isolation.require(cluster.compose("down").returncode == 0, "remove disposable rate limit cluster")


if __name__ == "__main__":
    try:
        isolation.require(len(sys.argv) == 2, "provide the prebuilt backend image tag")
        main(sys.argv[1])
    except isolation.TestFailure as error:
        print("FAIL | " + str(error), file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError, KeyError) as error:
        print("FAIL | Test runner error (" + type(error).__name__ + ")", file=sys.stderr)
        sys.exit(1)
