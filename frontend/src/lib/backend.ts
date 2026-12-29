import "server-only";

type PublicBackendPath =
  | "/api/airports"
  | "/api/flights/search"
  | "/api/flights/round-trip";

export async function getBackendData(
  path: PublicBackendPath,
  query?: URLSearchParams,
): Promise<unknown[]> {
  const url = new URL(path, process.env.BACKEND_API_URL ?? "http://backend:3000");
  url.search = query?.toString() ?? "";

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });

  if (!response.ok) {
    throw new Error("Backend request failed");
  }

  const payload: unknown = await response.json();
  if (
    !payload ||
    typeof payload !== "object" ||
    !("success" in payload) ||
    payload.success !== true ||
    !("data" in payload) ||
    !Array.isArray(payload.data)
  ) {
    throw new Error("Invalid backend response");
  }

  return payload.data;
}
