import { buildFlightSearchParams, parseFlightCriteria } from "@/lib/flights";

const flightIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export function canonicalBookingSelection(input: URLSearchParams) {
  const keys = ["trip", "from", "to", "departure", "return", "cabin", "passengers",
    "outboundId", "returnId", "sort", "maxPriceMinor"];
  if (keys.some((key) => input.getAll(key).length > 1)) return null;

  const parsed = parseFlightCriteria(input);
  const outboundId = input.get("outboundId");
  const returnId = input.get("returnId");
  if (!parsed.ok || !outboundId || !flightIdPattern.test(outboundId)) return null;
  if (parsed.criteria.trip === "round-trip") {
    if (!returnId || !flightIdPattern.test(returnId) || outboundId === returnId) return null;
  } else if (returnId !== null) {
    return null;
  }

  const query = buildFlightSearchParams(parsed.criteria);
  const sort = input.get("sort");
  if (sort === "price" || sort === "departure") query.set("sort", sort);
  const limit = input.get("maxPriceMinor");
  if (parsed.criteria.trip === "one-way" && limit !== null) {
    if (!/^[1-9]\d{0,9}$/.test(limit) || Number(limit) > 2_000_000_000) return null;
    query.set("maxPriceMinor", limit);
  }
  query.set("outboundId", outboundId);
  if (returnId) query.set("returnId", returnId);
  return query;
}

export function safeBookingRedirect(value: string) {
  if (value.length > 1024 || value.includes("#")) return null;
  const [path, search, extra] = value.split("?");
  if (!search || extra !== undefined) return null;
  const input = new URLSearchParams(search);
  if (path === "/flights/checkout") {
    const selection = canonicalBookingSelection(input);
    return selection ? `${path}?${selection}` : null;
  }
  if (path === "/flights/confirmed") {
    if (input.getAll("pnr").length > 1 || input.getAll("tripId").length > 1) return null;
    const pnr = input.get("pnr");
    const tripId = input.get("tripId");
    const query = pnr && /^[A-Z0-9]{6}$/.test(pnr) && tripId === null
      ? new URLSearchParams({ pnr })
      : tripId && flightIdPattern.test(tripId) && pnr === null
        ? new URLSearchParams({ tripId })
        : null;
    if (!query) return null;
    if (input.get("email") === "failed") query.set("email", "failed");
    return `${path}?${query}`;
  }
  return null;
}
