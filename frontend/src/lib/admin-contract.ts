import { z } from "@/lib/zod";

const count = z.number().int().nonnegative();
const dateTime = z.iso.datetime({ offset: true });
const currency = z.string().regex(/^[A-Z]{3}$/);
const role = z.enum(["ADMIN", "USER"]);
const airportCode = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const flightPrice = z.number().int().positive().max(100_000_000);

export const adminDashboardSchema = z.object({
  users: count,
  flights: count,
  airports: count,
  airlines: count,
  reservations: count,
  confirmed: count,
  cancelled: count,
  bookedSeats: count,
  totalSeats: count,
  availableSeats: count,
  tickets: count,
  roundTrips: count,
  occupancyRate: z.number().min(0).max(100),
  demoBookingValues: z.array(z.object({
    currency,
    _sum: z.object({ totalPriceMinor: count.nullable() }),
  })),
});

export const adminAirportSchema = z.object({
  id: z.uuid(),
  iataCode: airportCode,
  name: z.string(),
  city: z.string(),
  country: z.string(),
  timezone: z.string(),
});

export const adminAirlineSchema = z.object({
  id: z.uuid(),
  iataCode: z.string(),
  name: z.string(),
  country: z.string(),
});

export const adminAircraftSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  manufacturer: z.string(),
  model: z.string(),
  economySeats: count,
  businessSeats: count,
});

export const adminFlightRecordSchema = z.object({
  id: z.uuid(),
  flightNumber: z.string(),
  airlineId: z.uuid(),
  aircraftId: z.uuid(),
  departureAirportId: z.uuid(),
  arrivalAirportId: z.uuid(),
  departureDate: dateTime,
  departureAt: dateTime,
  arrivalAt: dateTime,
  economyPriceMinor: count,
  businessPriceMinor: count,
  availableEconomy: count,
  availableBusiness: count,
  currency,
  status: z.enum(["SCHEDULED", "CANCELLED", "DEPARTED", "ARRIVED"]),
});

export const adminFlightSchema = adminFlightRecordSchema.extend({
  airline: adminAirlineSchema,
  aircraft: adminAircraftSchema,
  departureAirport: adminAirportSchema,
  arrivalAirport: adminAirportSchema,
});

const adminUserStatusRecordSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  role,
  disabledAt: dateTime.nullable(),
});

export const adminUserSchema = adminUserStatusRecordSchema.extend({
  firstName: z.string(),
  lastName: z.string(),
  emailVerifiedAt: dateTime.nullable(),
  lastLoginAt: dateTime.nullable(),
  createdAt: dateTime,
});

export const adminReservationSchema = z.object({
  id: z.uuid(),
  pnr: z.string(),
  userId: z.uuid(),
  flightId: z.uuid(),
  roundTripId: z.uuid().nullable(),
  tripLeg: z.enum(["OUTBOUND", "RETURN"]).nullable(),
  cabin: z.enum(["ECONOMY", "BUSINESS"]),
  passengerCount: count,
  totalPriceMinor: count,
  currency,
  status: z.enum(["CONFIRMED", "CANCELLED"]),
  createdAt: dateTime,
  cancelledAt: dateTime.nullable(),
  user: z.object({ firstName: z.string(), lastName: z.string(), email: z.string() }),
  flight: z.object({ flightNumber: z.string(), departureAt: dateTime }),
});

export const createAdminFlightSchema = z.object({
  flightNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2}[0-9]{1,4}$/),
  airlineCode: z.string().trim().toUpperCase().length(2),
  aircraftCode: z.string().trim().toUpperCase().min(2).max(8),
  from: airportCode,
  to: airportCode,
  departureAt: dateTime,
  arrivalAt: dateTime,
  economyPriceMinor: flightPrice,
  businessPriceMinor: flightPrice,
}).strict().superRefine((flight, context) => {
  if (flight.from === flight.to) {
    context.addIssue({ code: "custom", path: ["to"], message: "Choose a different arrival airport." });
  }
  if (!flight.flightNumber.startsWith(flight.airlineCode)) {
    context.addIssue({ code: "custom", path: ["flightNumber"], message: "Use the selected airline code at the start of the flight number." });
  }
  const departure = Date.parse(flight.departureAt);
  const arrival = Date.parse(flight.arrivalAt);
  if (!Number.isFinite(departure) || departure <= Date.now()) {
    context.addIssue({ code: "custom", path: ["departureAt"], message: "Choose a departure in the future." });
  }
  if (!Number.isFinite(arrival) || arrival <= departure) {
    context.addIssue({ code: "custom", path: ["arrivalAt"], message: "Choose an arrival after departure." });
  }
});

export const adminFlightPriceSchema = z.object({
  flightId: z.uuid(),
  economyPriceMinor: flightPrice.optional(),
  businessPriceMinor: flightPrice.optional(),
}).strict().refine(prices => prices.economyPriceMinor !== undefined || prices.businessPriceMinor !== undefined, {
  message: "Enter at least one fare.",
});

export const adminFlightCancelSchema = z.object({ flightId: z.uuid() }).strict();
export const adminUserStatusSchema = z.object({ userId: z.uuid(), disabled: z.boolean() }).strict();

export const adminCreatedFlightSchema = adminFlightRecordSchema.extend({ createdSeats: count });
export const adminChangedUserSchema = z.object({ user: adminUserStatusRecordSchema, revokedSessions: count });

export type AdminDashboard = z.infer<typeof adminDashboardSchema>;
export type AdminAirport = z.infer<typeof adminAirportSchema>;
export type AdminAirline = z.infer<typeof adminAirlineSchema>;
export type AdminAircraft = z.infer<typeof adminAircraftSchema>;
export type AdminFlight = z.infer<typeof adminFlightSchema>;
export type AdminUser = z.infer<typeof adminUserSchema>;
export type AdminReservation = z.infer<typeof adminReservationSchema>;
export type AdminCreatedFlight = z.infer<typeof adminCreatedFlightSchema>;
export type AdminChangedUser = z.infer<typeof adminChangedUserSchema>;
export type AdminFailure = { ok: false; status: number; message: string };
export type AdminResult<T> = { ok: true; data: T } | AdminFailure;
