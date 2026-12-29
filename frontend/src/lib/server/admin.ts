import "server-only";

import { z } from "zod";
import {
  adminAircraftSchema,
  adminAirlineSchema,
  adminAirportSchema,
  adminChangedUserSchema,
  adminCreatedFlightSchema,
  adminDashboardSchema,
  adminFlightCancelSchema,
  adminFlightPriceSchema,
  adminFlightRecordSchema,
  adminFlightSchema,
  adminReservationSchema,
  adminUserSchema,
  adminUserStatusSchema,
  createAdminFlightSchema,
  type AdminFailure,
  type AdminResult,
} from "@/lib/admin-contract";
import { readSessionCookies } from "@/lib/session-cookies";
import { readAuthSession } from "./auth-session";

type AdminPath =
  | "/api/admin/dashboard"
  | "/api/admin/flights"
  | "/api/admin/users"
  | "/api/admin/reservations"
  | "/api/airports"
  | "/api/airlines"
  | "/api/aircraft"
  | `/api/admin/flights/${string}/prices`
  | `/api/admin/flights/${string}/cancel`
  | `/api/admin/users/${string}/status`;

type Write = {
  path: AdminPath;
  method: "POST" | "PATCH";
  body?: object;
  messages: Partial<Record<number, string>>;
};

function failure(status: number, message: string): AdminFailure {
  return { ok: false, status, message };
}

async function adminAccess() {
  const session = await readAuthSession();
  if (session.status === "unavailable") {
    return failure(502, "The sign-in service is temporarily unavailable. Try again shortly.");
  }
  if (session.status !== "authenticated") return failure(401, "Sign in to continue.");
  if (session.user.role !== "ADMIN" || !session.user.emailVerifiedAt) {
    return failure(403, "A verified administrator account is required.");
  }

  const { accessToken } = await readSessionCookies();
  if (!accessToken) return failure(401, "Sign in to continue.");
  return { ok: true as const, accessToken };
}

export async function checkAdminAccess() {
  const access = await adminAccess();
  return access.ok ? { ok: true as const } : access;
}

function upstreamFailure(status: number, write?: Write): AdminFailure {
  const supplied = write?.messages[status];
  if (supplied) return failure(status, supplied);

  if (status === 400) return failure(400, "Check the submitted values and try again.");
  if (status === 401) return failure(401, "Your session has ended. Sign in to continue.");
  if (status === 403) return failure(403, "A verified administrator account is required.");
  if (status === 404) return failure(404, "This record is no longer available.");
  if (status === 409) return failure(409, "The record changed. Refresh the page and review it before retrying.");
  if (status === 429) return failure(429, "There were too many requests. Try again shortly.");
  return write
    ? failure(502, "The administration service did not confirm the change. Refresh the list to check the current state before retrying.")
    : failure(502, "This administration data is temporarily unavailable. Try again shortly.");
}

async function adminRequest<T>(
  path: AdminPath,
  accessToken: string,
  responseSchema: z.ZodType<T>,
  write?: Write,
): Promise<AdminResult<T>> {
  try {
    const target = new URL(path, process.env.BACKEND_API_URL ?? "http://backend:3000");
    const headers = new Headers({ Accept: "application/json", Authorization: `Bearer ${accessToken}` });
    if (write?.body !== undefined) headers.set("Content-Type", "application/json");
    const response = await fetch(target, {
      method: write?.method ?? "GET",
      headers,
      body: write?.body === undefined ? undefined : JSON.stringify(write.body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(write ? 12_000 : 8_000),
    });
    if (!response.ok) return upstreamFailure(response.status, write);
    const raw: unknown = await response.json();
    const parsed = responseSchema.safeParse(raw);
    return parsed.success ? { ok: true, data: parsed.data } : upstreamFailure(502, write);
  } catch {
    return upstreamFailure(502, write);
  }
}

function envelope<T>(schema: z.ZodType<T>) {
  return z.object({ success: z.literal(true), data: schema }).transform(({ data }) => data);
}

async function readAdmin<T>(path: AdminPath, schema: z.ZodType<T>): Promise<AdminResult<T>> {
  const access = await adminAccess();
  if (!access.ok) return access;
  return adminRequest(path, access.accessToken, envelope(schema));
}

export const getAdminDashboard = () => readAdmin("/api/admin/dashboard", adminDashboardSchema);
export const getAdminFlights = () => readAdmin("/api/admin/flights", z.array(adminFlightSchema));
export const getAdminUsers = () => readAdmin("/api/admin/users", z.array(adminUserSchema));
export const getAdminReservations = () => readAdmin("/api/admin/reservations", z.array(adminReservationSchema));
export const getAdminAirports = () => readAdmin("/api/airports", z.array(adminAirportSchema));
export const getAdminAirlines = () => readAdmin("/api/airlines", z.array(adminAirlineSchema));
export const getAdminAircraft = () => readAdmin("/api/aircraft", z.array(adminAircraftSchema));

async function writeAdmin<Input, Output>(
  raw: unknown,
  schema: z.ZodType<Input>,
  prepare: (input: Input) => Write,
  responseSchema: z.ZodType<Output>,
): Promise<AdminResult<Output>> {
  const access = await adminAccess();
  if (!access.ok) return access;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return failure(400, "Check the submitted values and try again.");
  const write = prepare(parsed.data);
  return adminRequest(write.path, access.accessToken, responseSchema, write);
}

export function createAdminFlight(raw: unknown) {
  return writeAdmin(raw, createAdminFlightSchema, (body) => ({
    path: "/api/admin/flights",
    method: "POST",
    body,
    messages: {
      400: "Check the flight number, route, departure, arrival, and fares.",
      404: "A selected airport, airline, or aircraft is no longer available. Refresh the form and try again.",
      409: "A flight already exists for this flight number and departure time.",
    },
  }), envelope(adminCreatedFlightSchema));
}

export function updateAdminFlightPrices(raw: unknown) {
  return writeAdmin(raw, adminFlightPriceSchema, ({ flightId, ...body }) => ({
    path: `/api/admin/flights/${flightId}/prices`,
    method: "PATCH",
    body,
    messages: { 409: "Fares can be changed for scheduled future flights. Refresh for the current flight status." },
  }), envelope(adminFlightRecordSchema));
}

export function cancelAdminFlight(raw: unknown) {
  const reply = z.object({ success: z.literal(true) }).transform(() => ({ message: "Flight cancelled." }));
  return writeAdmin(raw, adminFlightCancelSchema, ({ flightId }) => ({
    path: `/api/admin/flights/${flightId}/cancel`,
    method: "POST",
    messages: { 409: "The flight could not be cancelled. Cancellation requires a scheduled future flight without active reservations or booked seats." },
  }), reply);
}

export function updateAdminUserStatus(raw: unknown) {
  return writeAdmin(raw, adminUserStatusSchema, ({ userId, disabled }) => ({
    path: `/api/admin/users/${userId}/status`,
    method: "PATCH",
    body: { disabled },
    messages: {
      403: "This action is restricted to standard user accounts.",
      409: "The account status changed. Refresh the user list to see its current state.",
    },
  }), envelope(adminChangedUserSchema));
}
