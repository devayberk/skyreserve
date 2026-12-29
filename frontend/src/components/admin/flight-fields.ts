import { getCurrencyMinorUnitFactor } from "@/lib/flights";

export const fieldClass = "min-h-11 w-full min-w-0 rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 disabled:opacity-60";

export function priceMinor(value: string, currency: string) {
  const raw = value.trim();
  if (!/^\d{1,10}(?:\.\d{1,4})?$/.test(raw)) return null;

  const factor = getCurrencyMinorUnitFactor(currency);
  const decimals = String(factor).length - 1;
  const [whole, fraction = ""] = raw.split(".");
  if (fraction.length > decimals) return null;

  const amount = Number(whole) * factor + Number(fraction.padEnd(decimals, "0"));
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 100_000_000 ? amount : null;
}

export function priceInput(minor: number, currency: string) {
  const factor = getCurrencyMinorUnitFactor(currency);
  return (minor / factor).toFixed(String(factor).length - 1);
}

export function localTimeOptions(value: string, timezone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return [];
  const wallClock = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(wallClock) || new Date(wallClock).toISOString().slice(0, 16) !== value) return [];

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "longOffset",
  });
  function partsAt(timestamp: number) {
    const parts = Object.fromEntries(formatter.formatToParts(timestamp).map(part => [part.type, part.value]));
    return { wall: `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`, offset: parts.timeZoneName };
  }

  // Sample both sides of the local date so both offsets at a DST overlap can be tried.
  const candidates = new Map<string, string>();
  const hour = 60 * 60 * 1000;
  for (const hoursAway of [-36, -12, 0, 12, 36]) {
    const sample = wallClock + hoursAway * hour;
    const offset = Date.parse(`${partsAt(sample).wall}:00Z`) - sample;
    const match = new Date(wallClock - offset);
    const local = partsAt(match.getTime());
    if (local.wall === value) candidates.set(match.toISOString(), local.offset);
  }

  return [...candidates].sort(([a], [b]) => a.localeCompare(b)).map(([iso, offset]) => ({ iso, offset }));
}

export async function submitFlightAction(path: string, method: "POST" | "PATCH", body: object) {
  try {
    const response = await fetch(path, {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const result: unknown = await response.json();
    if (response.ok && result && typeof result === "object" && "ok" in result && result.ok === true) {
      return { ok: true as const };
    }
    const message = result && typeof result === "object" && "message" in result && typeof result.message === "string"
      ? result.message
      : "This flight operation could not be completed.";
    return { ok: false as const, status: response.status, message };
  } catch {
    return { ok: false as const, status: 0, message: "We couldn’t confirm the result. Check the flight list before trying again." };
  }
}
