import "server-only";

import { z } from "zod";
import {
  bookingCancellationSchema,
  bookingPnrSchema,
  bookingPricesSchema,
  bookingReservationSchema,
  bookingSeatSchema,
  canCancelReservation,
  type BookingCancellationResult,
  type BookingConfirmation,
  type BookingCreateResult,
  type BookingDetailResult,
  type BookingFailure,
  type BookingFailureCode,
  type BookingListResult,
  type BookingQuoteResult,
  type BookingRequest,
  type CabinSeatMap,
} from "@/lib/booking-contract";
import { canonicalBookingSelection } from "@/lib/booking-navigation";
import type { Cabin } from "@/lib/flights";
import { rateLimitMessage, readRetryAfter } from "@/lib/rate-limit";
import { readSessionCookies } from "@/lib/session-cookies";
import { readAuthSession } from "./auth-session";
import { verifyFlightSelection } from "./flight-search";
import { setTrustedClientHeaders } from "./trusted-ingress";

type BookingPath =
  | `/api/flights/${string}/seats`
  | "/api/reservations"
  | `/api/reservations/${string}`
  | `/api/reservations/round-trip/${string}`;

const mapSchema = z.object({
  success: z.literal(true),
  data: z.object({
    flightId: z.uuid(),
    flightNumber: z.string(),
    aircraft: z.string(),
    economy: z.object({
      priceMinor: z.number().int().nonnegative(),
      availableSeats: z.number().int().nonnegative(),
      seats: z.array(bookingSeatSchema),
    }),
    business: z.object({
      priceMinor: z.number().int().nonnegative(),
      availableSeats: z.number().int().nonnegative(),
      seats: z.array(bookingSeatSchema),
    }),
  }),
});
const reservationResponseSchema = z.object({ success: z.literal(true), data: bookingReservationSchema });
const tripResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ id: z.uuid(), reservations: z.array(bookingReservationSchema).length(2) }),
});
const reservationsResponseSchema = z.object({ success: z.literal(true), data: z.array(bookingReservationSchema) });
const cancellationResponseSchema = z.object({
  success: z.literal(true),
  emailSent: z.boolean(),
  data: bookingCancellationSchema,
});
const createResponseSchema = z.object({
  success: z.literal(true),
  replayed: z.boolean(),
  emailSent: z.boolean().optional(),
  data: z.object({ pnr: bookingPnrSchema }),
});
const createTripResponseSchema = z.object({
  success: z.literal(true),
  replayed: z.boolean(),
  emailSent: z.boolean().optional(),
  data: z.object({ roundTripId: z.uuid() }),
});
const attemptResponseSchema = z.object({
  success: z.literal(true),
  data: z.union([z.strictObject({ pnr: bookingPnrSchema }), z.strictObject({ roundTripId: z.uuid() })]),
});
const conflictResponseSchema = z.object({
  code: z.string().optional(),
  currentPrices: bookingPricesSchema.optional(),
});

const unknownOutcomeMessage = "We couldn’t confirm the result yet. Check the booking status before submitting again.";

function failure(status: number, code: BookingFailureCode, message: string): BookingFailure {
  return { ok: false, status, code, message };
}

function limitedBooking(message: string, retryAfter?: number): BookingFailure {
  return { ...failure(429, "RATE_LIMIT", rateLimitMessage(message, retryAfter)), retryAfter };
}

async function bookingBackend(path: BookingPath, accessToken?: string, body?: object, idempotencyKey?: string) {
  try {
    const headers = new Headers({ Accept: "application/json" });
    if (body) await setTrustedClientHeaders(headers);
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    if (body) headers.set("Content-Type", "application/json");
    if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
    const url = new URL(path, process.env.BACKEND_API_URL ?? "http://backend:3000");
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(body ? 25_000 : 8_000),
    });
    const payload: unknown = response.ok || response.status === 409 ? await response.json() : undefined;
    return { status: response.status, payload, retryAfter: readRetryAfter(response) };
  } catch {
    return { status: 502, payload: undefined };
  }
}

async function bookingAccess(verified: boolean) {
  const session = await readAuthSession();
  if (session.status === "unavailable") {
    return failure(502, "UNAVAILABLE", "Your account could not be checked. Please try again.");
  }
  if (session.status !== "authenticated") {
    return failure(401, "AUTH_REQUIRED", "Sign in to continue with this booking.");
  }
  if (verified && !session.user.emailVerifiedAt) {
    return failure(403, "VERIFICATION_REQUIRED", "Verify your email before submitting a booking.");
  }
  const { accessToken } = await readSessionCookies();
  if (!accessToken) return failure(401, "AUTH_REQUIRED", "Sign in to continue with this booking.");
  return { ok: true as const, accessToken };
}

export async function checkBookingAccess() {
  const access = await bookingAccess(true);
  return access.ok ? { ok: true as const } : access;
}

async function readCabinMap(flightId: string, cabin: Cabin): Promise<CabinSeatMap | null> {
  const { payload } = await bookingBackend(`/api/flights/${flightId}/seats`);
  const parsed = mapSchema.safeParse(payload);
  if (!parsed.success || parsed.data.data.flightId !== flightId) return null;
  const { flightNumber, aircraft, economy, business } = parsed.data.data;
  return { flightId, flightNumber, aircraft, ...(cabin === "BUSINESS" ? business : economy) };
}

export async function getBookingQuote(params: URLSearchParams): Promise<BookingQuoteResult> {
  const selection = canonicalBookingSelection(params);
  if (!selection) return failure(400, "INVALID_REQUEST", "Choose an itinerary from the flight results.");
  const outboundId = selection.get("outboundId") ?? "";
  const returnId = selection.get("returnId") ?? undefined;

  let itinerary = await verifyFlightSelection(selection, outboundId, returnId);
  if (!itinerary.ok && itinerary.status === 404 && selection.has("maxPriceMinor")) {
    // A search filter must not hide a new price from the checkout price review.
    selection.delete("maxPriceMinor");
    itinerary = await verifyFlightSelection(selection, outboundId, returnId);
  }
  if (!itinerary.ok) {
    return itinerary.status === 502
      ? failure(502, "UNAVAILABLE", "This itinerary could not be checked. Please try again.")
      : failure(409, "FLIGHT_UNAVAILABLE", "This itinerary is no longer available for these travelers. Search for another flight.");
  }

  const { criteria, option } = itinerary;
  const [outbound, inbound] = await Promise.all([
    readCabinMap(outboundId, criteria.cabin),
    returnId ? readCabinMap(returnId, criteria.cabin) : undefined,
  ]);
  if (!outbound || (returnId && !inbound)) {
    return failure(502, "UNAVAILABLE", "The seat map could not be loaded. Please try again.");
  }
  const totalPriceMinor = (outbound.priceMinor + (inbound?.priceMinor ?? 0)) * criteria.passengers;
  return {
    ok: true,
    quote: {
      criteria,
      option: { ...option, totalPriceMinor },
      outbound,
      inbound: inbound ?? undefined,
    },
  };
}

function upstreamReadFailure(status: number) {
  if (status === 401) return failure(401, "AUTH_REQUIRED", "Sign in to view this booking.");
  if (status === 404) return failure(404, "NOT_FOUND", "This booking could not be found in your account.");
  return failure(502, "UNAVAILABLE", "Your booking could not be loaded. Please try again.");
}

async function readOwnedReservation(pnr: string, accessToken: string) {
  if (!bookingPnrSchema.safeParse(pnr).success) return upstreamReadFailure(404);
  const response = await bookingBackend(`/api/reservations/${pnr}`, accessToken);
  const parsed = reservationResponseSchema.safeParse(response.payload);
  if (!parsed.success) return upstreamReadFailure(response.status);
  const reservation = parsed.data.data;
  if (reservation.pnr !== pnr) return upstreamReadFailure(502);
  return { ok: true as const, reservation };
}

async function readOwnedRoundTrip(tripId: string, accessToken: string) {
  if (!z.uuid().safeParse(tripId).success) return upstreamReadFailure(404);
  const response = await bookingBackend(`/api/reservations/round-trip/${tripId}`, accessToken);
  const parsed = tripResponseSchema.safeParse(response.payload);
  if (!parsed.success) return upstreamReadFailure(response.status);
  const itinerary = parsed.data.data;
  const outbound = itinerary.reservations.find(reservation => reservation.tripLeg === "OUTBOUND");
  const inbound = itinerary.reservations.find(reservation => reservation.tripLeg === "RETURN");
  if (!outbound || !inbound || itinerary.id !== tripId
    || outbound.roundTripId !== tripId || inbound.roundTripId !== tripId
    || outbound.currency !== inbound.currency) return upstreamReadFailure(502);
  return { ok: true as const, outbound, inbound };
}

export async function readBookingConfirmation(
  reference: { pnr: string } | { tripId: string },
): Promise<{ ok: true; confirmation: BookingConfirmation } | BookingFailure> {
  const access = await bookingAccess(false);
  if (!access.ok) return access;

  if ("tripId" in reference) {
    const itinerary = await readOwnedRoundTrip(reference.tripId, access.accessToken);
    if (!itinerary.ok) return itinerary;
    const { outbound, inbound } = itinerary;
    return {
      ok: true,
      confirmation: {
        tripId: reference.tripId,
        reservations: [outbound, inbound],
        currency: outbound.currency,
        totalPriceMinor: outbound.totalPriceMinor + inbound.totalPriceMinor,
      },
    };
  }

  const result = await readOwnedReservation(reference.pnr, access.accessToken);
  if (!result.ok) return result;
  const { reservation } = result;
  return {
    ok: true,
    confirmation: {
      reservations: [reservation],
      totalPriceMinor: reservation.totalPriceMinor,
      currency: reservation.currency,
    },
  };
}

export async function listMyBookings(): Promise<BookingListResult> {
  const access = await bookingAccess(false);
  if (!access.ok) return access;
  const response = await bookingBackend("/api/reservations", access.accessToken);
  const parsed = reservationsResponseSchema.safeParse(response.payload);
  if (!parsed.success) return upstreamReadFailure(response.status);

  const reservations = new Map(parsed.data.data.map(reservation => [reservation.pnr, reservation]));
  const trips = new Map<string, string[]>();
  for (const { pnr, roundTripId } of reservations.values()) {
    if (!roundTripId) continue;
    const references = trips.get(roundTripId) ?? [];
    references.push(pnr);
    trips.set(roundTripId, references);
  }

  // The upstream 50-leg window can leave a round trip with only one leg in the list.
  const incomplete = [...trips.entries()].filter(([, references]) => references.length === 1).slice(0, 4);
  const siblings = await Promise.all(incomplete.map(async ([tripId, [pnr]]) => {
    const trip = await readOwnedRoundTrip(tripId, access.accessToken);
    if (!trip.ok) return;
    if (trip.outbound.pnr === pnr) return trip.inbound;
    if (trip.inbound.pnr === pnr) return trip.outbound;
  }));
  for (const sibling of siblings) {
    if (sibling && !reservations.has(sibling.pnr)) reservations.set(sibling.pnr, sibling);
  }
  return {
    ok: true,
    reservations: [...reservations.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    observedAt: Date.now(),
  };
}

export async function readBookingDetail(pnr: string): Promise<BookingDetailResult> {
  const access = await bookingAccess(false);
  if (!access.ok) return access;
  const result = await readOwnedReservation(pnr, access.accessToken);
  if (!result.ok) return result;
  const { reservation } = result;
  if (!reservation.roundTripId) return { ok: true, reservation, related: [] };

  const trip = await readOwnedRoundTrip(reservation.roundTripId, access.accessToken);
  if (!trip.ok) return { ok: true, reservation, related: [] };
  const { outbound, inbound } = trip;
  const related = outbound.pnr === pnr ? [inbound] : inbound.pnr === pnr ? [outbound] : [];
  return { ok: true, reservation, related };
}

function upstreamCancellationFailure(status: number, retryAfter?: number) {
  if (status === 401 || status === 404) return upstreamReadFailure(status);
  if (status === 400) return failure(400, "INVALID_REQUEST", "Departed flights cannot be cancelled.");
  if (status === 409) {
    return failure(409, "CANCEL_CONFLICT", "This reservation could not be cancelled. Refresh for its current status.");
  }
  if (status === 429) return limitedBooking("Too many cancellation requests.", retryAfter);
  return failure(502, "UNKNOWN_OUTCOME", "We couldn’t confirm the cancellation result. Check the reservation status before trying again.");
}

export async function cancelMyBooking(pnr: string): Promise<BookingCancellationResult> {
  const access = await bookingAccess(false);
  if (!access.ok) return access;
  const result = await readOwnedReservation(pnr, access.accessToken);
  if (!result.ok) return result;
  const { reservation } = result;
  if (reservation.status === "CANCELLED") {
    return failure(409, "CANCEL_CONFLICT", "This reservation is already cancelled.");
  }
  if (!canCancelReservation(reservation)) {
    return Date.parse(reservation.flight.departureAt) <= Date.now()
      ? upstreamCancellationFailure(400)
      : failure(409, "CANCEL_CONFLICT", "Only reservations on scheduled flights can be cancelled.");
  }

  const response = await bookingBackend(`/api/reservations/${pnr}/cancel`, access.accessToken, {});
  const parsed = cancellationResponseSchema.safeParse(response.payload);
  if (response.status !== 200 || !parsed.success || parsed.data.data.pnr !== reservation.pnr) {
    return upstreamCancellationFailure(response.status, response.retryAfter);
  }

  const { data, emailSent } = parsed.data;
  const cabin = await readCabinMap(reservation.flightId, reservation.cabin);
  const reservedSeats = reservation.passengers.map(passenger => passenger.seat.seatNumber);
  const seatAvailability = cabin && reservedSeats.length === data.releasedSeats && allSeatsAvailable(cabin, reservedSeats)
    ? "confirmed"
    : "unchecked";
  return { ok: true, cancellation: { ...data, emailSent, seatAvailability } };
}

function allSeatsAvailable(map: CabinSeatMap, seats: string[]) {
  const available = new Set(map.seats.filter(seat => seat.status === "AVAILABLE").map(seat => seat.seatNumber));
  return seats.length <= map.availableSeats && seats.every(seat => available.has(seat));
}

function validPassengerSeats(input: BookingRequest, selection: URLSearchParams) {
  const roundTrip = selection.get("trip") === "round-trip";
  const outbound = new Set(input.passengers.map(person => person.outboundSeatNumber));
  const inbound = new Set(input.passengers.map(person => person.returnSeatNumber));
  return input.passengers.length === Number(selection.get("passengers"))
    && outbound.size === input.passengers.length
    && (roundTrip ? !inbound.has(undefined) && inbound.size === input.passengers.length : inbound.size === 1 && inbound.has(undefined));
}

export async function createBooking(input: BookingRequest, idempotencyKey: string): Promise<BookingCreateResult> {
  const access = await bookingAccess(true);
  if (!access.ok) return access;
  const selection = canonicalBookingSelection(new URLSearchParams(input.selection));
  const outboundId = selection?.get("outboundId");
  const returnId = selection?.get("returnId");
  const cabin = selection?.get("cabin");
  const acceptedReturn = input.acceptedPrices.return;
  if (!selection || !outboundId || !cabin || Boolean(returnId) !== Boolean(acceptedReturn) || !validPassengerSeats(input, selection)) {
    return failure(400, "INVALID_REQUEST", "Enter details and a different seat for every traveler on each flight.");
  }

  const passengers = input.passengers.map(({ firstName, lastName, outboundSeatNumber, returnSeatNumber }) =>
    returnId
      ? { firstName, lastName, outboundSeatNumber, returnSeatNumber }
      : { firstName, lastName, seatNumber: outboundSeatNumber });
  const response = returnId && acceptedReturn
    ? await bookingBackend("/api/reservations/round-trip", access.accessToken, {
      outboundFlightId: outboundId,
      returnFlightId: returnId,
      cabin,
      acceptedPrices: { outbound: input.acceptedPrices.outbound, return: acceptedReturn },
      passengers,
    }, idempotencyKey)
    : await bookingBackend("/api/reservations", access.accessToken, {
      flightId: outboundId, cabin, acceptedPrice: input.acceptedPrices.outbound, passengers,
    }, idempotencyKey);

  if (response.status === 200 || response.status === 201) {
    const confirmation = returnId
      ? createTripResponseSchema.safeParse(response.payload)
      : createResponseSchema.safeParse(response.payload);
    if (confirmation.success) {
      const { data, emailSent, replayed } = confirmation.data;
      const receipt = "roundTripId" in data ? { tripId: data.roundTripId, emailSent } : { pnr: data.pnr, emailSent };
      return { ok: true, receipt, replayed };
    }
  }

  if (response.status === 401) return failure(401, "AUTH_REQUIRED", "Your session expired. Sign in to continue.");
  if (response.status === 403) return failure(403, "VERIFICATION_REQUIRED", "Verify your email before booking.");
  if (response.status === 429) return limitedBooking("Too many booking requests.", response.retryAfter);
  if (response.status === 400) return failure(400, "INVALID_REQUEST", "Check the itinerary, traveler details, and seat selections.");
  if (response.status === 409) {
    const conflict = conflictResponseSchema.safeParse(response.payload);
    if (conflict.success) {
      const { code, currentPrices } = conflict.data;
      if (code === "PRICE_CHANGED") {
        return {
          ...failure(409, "PRICE_CHANGED", "The price changed. Review the updated fare before confirming."),
          currentPrices,
        };
      }
      if (code === "IDEMPOTENCY_CONFLICT") {
        return failure(409, "IDEMPOTENCY_CONFLICT", "This booking request already has different details. Check its confirmation before making changes.");
      }
      if (code === "SEAT_UNAVAILABLE") {
        return failure(409, "SEAT_CONFLICT", "One or more seats are no longer available. Choose seats from the updated map.");
      }
    }
  }

  if (response.status === 404 || response.status === 409) {
    return failure(409, "FLIGHT_UNAVAILABLE", "This itinerary is no longer available. Search for another flight.");
  }
  return failure(502, "UNKNOWN_OUTCOME", unknownOutcomeMessage);
}

export async function reconcileBooking(idempotencyKey: string): Promise<BookingCreateResult> {
  const access = await bookingAccess(false);
  if (!access.ok) return access;
  const response = await bookingBackend("/api/reservations/idempotency", access.accessToken, undefined, idempotencyKey);
  if (response.status === 401) return upstreamReadFailure(401);
  if (response.status === 404) {
    return failure(404, "NO_CONFIRMATION", "No completed booking was found for this request.");
  }

  const parsed = attemptResponseSchema.safeParse(response.payload);
  if (!parsed.success) return failure(502, "UNKNOWN_OUTCOME", unknownOutcomeMessage);
  const { data } = parsed.data;
  return { ok: true, receipt: "roundTripId" in data ? { tripId: data.roundTripId } : { pnr: data.pnr } };
}
