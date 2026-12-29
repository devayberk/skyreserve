export const dynamic = "force-dynamic";

export async function GET() {
  const backend = new URL("/api/ready", process.env.BACKEND_API_URL ?? "http://backend:3000");
  let ready = false;
  try {
    const response = await fetch(backend, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2_000),
    });
    ready = response.ok;
  } catch {
    // An unavailable upstream makes this instance unready.
  }

  return new Response(null, {
    status: ready ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
