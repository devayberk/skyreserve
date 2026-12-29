import { NextResponse } from "next/server";
import type { AdminResult } from "@/lib/admin-contract";
import {
  cancelAdminFlight,
  checkAdminAccess,
  createAdminFlight,
  getAdminAircraft,
  getAdminAirlines,
  getAdminAirports,
  getAdminDashboard,
  getAdminFlights,
  getAdminReservations,
  getAdminUsers,
  updateAdminFlightPrices,
  updateAdminUserStatus,
} from "@/lib/server/admin";
import { hasTrustedSessionOrigin } from "@/lib/session-cookies";

const MAX_BODY_BYTES = 4_096;
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

const readers = {
  dashboard: getAdminDashboard,
  flights: getAdminFlights,
  users: getAdminUsers,
  reservations: getAdminReservations,
  airports: getAdminAirports,
  airlines: getAdminAirlines,
  aircraft: getAdminAircraft,
};

function send(result: AdminResult<unknown>, status = 200) {
  return NextResponse.json(result, { status: result.ok ? status : result.status, headers });
}

async function unknownAction() {
  const access = await checkAdminAccess();
  return send(access.ok ? { ok: false, status: 404, message: "This administration endpoint was not found." } : access);
}

async function readInput(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json" || !request.body) return undefined;
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return undefined;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode()) as unknown;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return undefined;
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

type Context = { params: Promise<{ action: string }> };

export async function GET(_request: Request, context: Context) {
  const { action } = await context.params;
  if (!Object.hasOwn(readers, action)) return unknownAction();
  return send(await readers[action as keyof typeof readers]());
}

export async function POST(request: Request, context: Context) {
  if (!hasTrustedSessionOrigin(request)) {
    return send({ ok: false, status: 403, message: "Open the administration page and try again." });
  }
  const { action } = await context.params;
  if (action === "flights") return send(await createAdminFlight(await readInput(request)), 201);
  if (action === "flight-cancel") return send(await cancelAdminFlight(await readInput(request)));
  return unknownAction();
}

export async function PATCH(request: Request, context: Context) {
  if (!hasTrustedSessionOrigin(request)) {
    return send({ ok: false, status: 403, message: "Open the administration page and try again." });
  }
  const { action } = await context.params;
  if (action === "flight-prices") return send(await updateAdminFlightPrices(await readInput(request)));
  if (action === "user-status") return send(await updateAdminUserStatus(await readInput(request)));
  return unknownAction();
}
