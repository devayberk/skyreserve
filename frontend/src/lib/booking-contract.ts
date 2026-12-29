import { z } from "@/lib/zod";
import type { FlightCriteria, FlightOption } from "@/lib/flights";

export const bookingPnrSchema = z.string().regex(/^[A-Z0-9]{6}$/);
export const bookingCurrencySchema = z.string().regex(/^[A-Z]{3}$/);
export const bookingIdempotencyKeySchema = z.uuidv4();
const moneyMinorSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const seatNumberSchema = z.string().trim().toUpperCase().regex(/^[1-9][0-9]{0,2}[A-Z]$/);
const passengerNameSchema = z.string().trim().min(2, "Use at least 2 characters.").max(50, "Use no more than 50 characters.");

export const passengerNamesSchema = z.object({
  firstName: passengerNameSchema,
  lastName: passengerNameSchema,
});

export const bookingPassengerSchema = passengerNamesSchema.extend({
  outboundSeatNumber: seatNumberSchema,
  returnSeatNumber: seatNumberSchema.optional(),
});

const bookingFareSchema = z.object({ currency: bookingCurrencySchema, amountMinor: moneyMinorSchema });
export const bookingPricesSchema = z.object({ outbound: bookingFareSchema, return: bookingFareSchema.optional() });
export type BookingPrices = z.infer<typeof bookingPricesSchema>;

export const createBookingRequestSchema = z.object({
  selection: z.string().min(1).max(1_500),
  acceptedPrices: bookingPricesSchema,
  passengers: z.array(bookingPassengerSchema).min(1).max(9),
});

export type BookingRequest = z.infer<typeof createBookingRequestSchema>;
export type BookingPassenger = z.infer<typeof bookingPassengerSchema>;

export const bookingSeatSchema = z.object({
  id: z.uuid(),
  seatNumber: seatNumberSchema,
  rowNumber: z.number().int().min(1).max(999),
  seatLetter: z.string().regex(/^[A-Z]$/),
  status: z.enum(["AVAILABLE", "BOOKED"]),
});

export type BookingSeat = z.infer<typeof bookingSeatSchema>;

export type CabinSeatMap = {
  flightId: string;
  flightNumber: string;
  aircraft: string;
  priceMinor: number;
  availableSeats: number;
  seats: BookingSeat[];
};

export type BookingQuote = {
  criteria: FlightCriteria;
  option: FlightOption;
  outbound: CabinSeatMap;
  inbound?: CabinSeatMap;
};

export type BookingReceipt = ({ pnr: string; tripId?: never } | { tripId: string; pnr?: never }) & {
  emailSent?: boolean;
};

export function bookingReceiptHref(receipt: BookingReceipt) {
  if (!receipt) return null;
  const query = receipt.tripId === undefined && bookingPnrSchema.safeParse(receipt.pnr).success
    ? new URLSearchParams({ pnr: receipt.pnr ?? "" })
    : receipt.pnr === undefined && z.uuid().safeParse(receipt.tripId).success
      ? new URLSearchParams({ tripId: receipt.tripId ?? "" })
      : null;
  if (!query) return null;
  if (typeof receipt.emailSent === "boolean") query.set("email", receipt.emailSent ? "sent" : "failed");
  return `/flights/confirmed?${query}`;
}

const airportSchema = z.object({
  iataCode: z.string().regex(/^[A-Z]{3}$/),
  name: z.string(),
  city: z.string(),
  country: z.string(),
  timezone: z.string(),
});

export const bookingReservationSchema = z.object({
  pnr: bookingPnrSchema,
  flightId: z.uuid(),
  roundTripId: z.uuid().nullish().transform(value => value ?? undefined),
  tripLeg: z.enum(["OUTBOUND", "RETURN"]).nullish().transform(value => value ?? undefined),
  cabin: z.enum(["ECONOMY", "BUSINESS"]),
  passengerCount: z.number().int().min(1).max(9),
  totalPriceMinor: moneyMinorSchema,
  currency: bookingCurrencySchema,
  status: z.enum(["CONFIRMED", "CANCELLED"]),
  createdAt: z.iso.datetime(),
  cancelledAt: z.iso.datetime().nullish().transform(value => value ?? undefined),
  passengers: z.array(passengerNamesSchema.extend({
    seat: z.object({ seatNumber: seatNumberSchema }),
    ticket: z.object({ ticketNumber: z.string().min(1) }).nullish().transform(value => value ?? null),
  })),
  flight: z.object({
    flightNumber: z.string(),
    status: z.enum(["SCHEDULED", "CANCELLED", "DEPARTED", "ARRIVED"]).optional(),
    airline: z.object({ name: z.string() }),
    departureAt: z.iso.datetime(),
    arrivalAt: z.iso.datetime(),
    departureAirport: airportSchema,
    arrivalAirport: airportSchema,
  }),
});

export type BookingReservation = z.infer<typeof bookingReservationSchema>;

export function canCancelReservation(reservation: BookingReservation, now = Date.now()) {
  return reservation.status === "CONFIRMED"
    && reservation.flight.status === "SCHEDULED"
    && Date.parse(reservation.flight.departureAt) > now;
}

export const bookingCancellationRequestSchema = z.strictObject({ pnr: bookingPnrSchema });

export const bookingCancellationSchema = z.object({
  pnr: bookingPnrSchema,
  status: z.literal("CANCELLED"),
  cancelledAt: z.iso.datetime(),
  releasedSeats: z.number().int().min(1).max(9),
  totalPriceMinor: moneyMinorSchema,
  currency: bookingCurrencySchema,
});

export type BookingCancellation = z.infer<typeof bookingCancellationSchema> & {
  emailSent: boolean;
  seatAvailability: "confirmed" | "unchecked";
};

export type BookingConfirmation = {
  tripId?: string;
  reservations: BookingReservation[];
  currency: string;
  totalPriceMinor: number;
};

export type BookingFailureCode =
  | "AUTH_REQUIRED"
  | "VERIFICATION_REQUIRED"
  | "INVALID_REQUEST"
  | "FLIGHT_UNAVAILABLE"
  | "SEAT_CONFLICT"
  | "PRICE_CHANGED"
  | "IDEMPOTENCY_CONFLICT"
  | "NO_CONFIRMATION"
  | "RATE_LIMIT"
  | "CANCEL_CONFLICT"
  | "UNKNOWN_OUTCOME"
  | "NOT_FOUND"
  | "UNAVAILABLE";

export type BookingFailure = { ok: false; status: number; code: BookingFailureCode; message: string; currentPrices?: BookingPrices; retryAfter?: number };
export type BookingQuoteResult = { ok: true; quote: BookingQuote } | BookingFailure;
export type BookingCreateResult = { ok: true; receipt: BookingReceipt; replayed?: boolean } | BookingFailure;
export type BookingCancellationResult = { ok: true; cancellation: BookingCancellation } | BookingFailure;

export type BookingListResult = { ok: true; reservations: BookingReservation[]; observedAt: number } | BookingFailure;
export type BookingDetailResult = {
  ok: true;
  reservation: BookingReservation;
  related: BookingReservation[];
} | BookingFailure;
