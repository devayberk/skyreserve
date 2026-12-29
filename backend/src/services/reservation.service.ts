import { createHash } from "node:crypto";
import type { z } from "zod";
import { prisma } from "../config/database";
import { Prisma, type Flight } from "../generated/prisma/client";
import type { reservationSchema } from "../validators/reservation.validator";
import type { roundTripBookingSchema } from "../validators/round-trip.validator";
import { generatePNR } from "../utils/pnr";
import { generateTicketNumber } from "../utils/ticket";

type ReservationInput = z.infer<typeof reservationSchema>;
type RoundTripInput = z.infer<typeof roundTripBookingSchema>;
type BookingInput = ReservationInput | RoundTripInput;
type LegInput = Pick<ReservationInput, "cabin" | "passengers">;
type LegPrice = ReservationInput["acceptedPrice"];
type BookingConflict =
  | { code: "PRICE_CHANGED"; currentPrices: { outbound: LegPrice; return?: LegPrice } }
  | { code: "IDEMPOTENCY_CONFLICT" }
  | { code: "SEAT_UNAVAILABLE" };

type TripGroup = {
  id: string;
  leg: "OUTBOUND" | "RETURN";
};

export class BookingError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: BookingConflict
  ) {
    super(message);
  }
}

const reservationInclude = {
  passengers: {
    include: {
      seat: true,
      ticket: true
    }
  },
  flight: {
    include: {
      airline: true,
      departureAirport: true,
      arrivalAirport: true
    }
  }
} as const;

const roundTripInclude = {
  reservations: { include: reservationInclude }
} as const;

export type Booking = Prisma.ReservationGetPayload<{ include: typeof reservationInclude }>;

async function runBookingTransaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2034"].includes(error.code) &&
        attempt < 4
      ) {
        continue;
      }
      throw error;
    }
  }

  throw new BookingError(503, "Unable to create reservation");
}

function requestHash(data: BookingInput) {
  // Keep the fingerprint independent of JSON property order and include the operation.
  const canonical = "flightId" in data
    ? [
        "one-way", data.flightId, data.cabin,
        data.acceptedPrice.amountMinor, data.acceptedPrice.currency,
        data.passengers.map(p => [p.firstName, p.lastName, p.seatNumber])
      ]
    : [
        "round-trip", data.outboundFlightId, data.returnFlightId, data.cabin,
        data.acceptedPrices.outbound.amountMinor, data.acceptedPrices.outbound.currency,
        data.acceptedPrices.return.amountMinor, data.acceptedPrices.return.currency,
        data.passengers.map(p => [p.firstName, p.lastName, p.outboundSeatNumber, p.returnSeatNumber])
      ];

  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

async function claimBooking(
  tx: Prisma.TransactionClient,
  userId: string,
  key: string,
  hash: string
) {
  // A conflicting insert waits for the other transaction. At READ COMMITTED
  // the following read sees its result, or this insert succeeds after rollback.
  const inserted = await tx.$executeRaw`
    INSERT INTO "BookingIdempotency" ("userId", "key", "requestHash")
    VALUES (${userId}, ${key}::uuid, ${hash})
    ON CONFLICT ("userId", "key") DO NOTHING
  `;

  if (inserted === 1) return null;

  const existing = await tx.bookingIdempotency.findUniqueOrThrow({
    where: { userId_key: { userId, key } }
  });

  if (existing.requestHash !== hash) {
    throw new BookingError(409, "Idempotency key was already used for a different booking", {
      code: "IDEMPOTENCY_CONFLICT"
    });
  }

  return existing;
}

async function lockFlights(tx: Prisma.TransactionClient, flightIds: string[]) {
  // Bookings lock all involved flights in one order. Price changes, cancellation,
  // and inventory updates must then wait for these locks before changing the rows.
  return tx.$queryRaw<Flight[]>`
    SELECT * FROM "Flight"
    WHERE "id" IN (${Prisma.join(flightIds)})
    ORDER BY "id" FOR NO KEY UPDATE
  `;
}

function bookableFlight(flight: Flight | undefined) {
  if (!flight) {
    throw new BookingError(404, "Flight not found");
  }

  if (
    flight.status !== "SCHEDULED" ||
    flight.departureAt <= new Date()
  ) {
    throw new BookingError(400, "Flight is not available for booking");
  }

  return flight;
}

function unitPrice(flight: Flight, cabin: LegInput["cabin"]) {
  return cabin === "BUSINESS" ? flight.businessPriceMinor : flight.economyPriceMinor;
}

function validatePrices(
  outbound: { flight: Flight; accepted: LegPrice },
  cabin: LegInput["cabin"],
  passengerCount: number,
  returning?: { flight: Flight; accepted: LegPrice }
) {
  const total = (flight: Flight): LegPrice => ({
    amountMinor: unitPrice(flight, cabin) * passengerCount,
    currency: flight.currency
  });
  const changed = (accepted: LegPrice, current: LegPrice) =>
    accepted.amountMinor !== current.amountMinor || accepted.currency !== current.currency;

  const currentPrices = {
    outbound: total(outbound.flight),
    ...(returning ? { return: total(returning.flight) } : {})
  };

  if (
    changed(outbound.accepted, currentPrices.outbound) ||
    (returning && currentPrices.return && changed(returning.accepted, currentPrices.return))
  ) {
    throw new BookingError(409, "Flight price changed. Review the updated total before booking.", {
      code: "PRICE_CHANGED",
      currentPrices
    });
  }
}

async function reserveFlight(
  tx: Prisma.TransactionClient,
  userId: string,
  flight: Flight,
  data: LegInput,
  group?: TripGroup
) {
  const passengerCount = data.passengers.length;
  const price = unitPrice(flight, data.cabin);
  const availabilityField = data.cabin === "BUSINESS"
    ? "availableBusiness"
    : "availableEconomy";

  const inventory = await tx.flight.updateMany({
    where: {
      id: flight.id,
      status: "SCHEDULED",
      departureAt: { gt: new Date() },
      [availabilityField]: { gte: passengerCount }
    },
    data: {
      [availabilityField]: {
        decrement: passengerCount
      }
    }
  });

  if (inventory.count !== 1) {
    throw new BookingError(409, "Flight availability has changed", { code: "SEAT_UNAVAILABLE" });
  }

  const seats = await tx.seat.findMany({
    where: {
      flightId: flight.id,
      cabin: data.cabin,
      seatNumber: {
        in: data.passengers.map(p => p.seatNumber)
      },
      status: "AVAILABLE"
    }
  });

  if (seats.length !== passengerCount) {
    throw new BookingError(409, "One or more selected seats are unavailable", { code: "SEAT_UNAVAILABLE" });
  }

  const booked = await tx.seat.updateMany({
    where: {
      id: { in: seats.map(s => s.id) },
      status: "AVAILABLE"
    },
    data: { status: "BOOKED" }
  });

  if (booked.count !== passengerCount) {
    throw new BookingError(409, "Selected seats are no longer available", { code: "SEAT_UNAVAILABLE" });
  }

  return tx.reservation.create({
    data: {
      pnr: generatePNR(),
      user: { connect: { id: userId } },
      flight: { connect: { id: flight.id } },
      cabin: data.cabin,
      passengerCount,
      totalPriceMinor: price * passengerCount,
      currency: flight.currency,
      status: "CONFIRMED",

      ...(group ? {
        roundTrip: { connect: { id: group.id } },
        tripLeg: group.leg
      } : {}),

      passengers: {
        create: data.passengers.map(p => ({
          firstName: p.firstName,
          lastName: p.lastName,
          priceMinor: price,
          seat: {
            connect: {
              id: seats.find(s => s.seatNumber === p.seatNumber)!.id
            }
          },
          ticket: {
            create: {
              ticketNumber: generateTicketNumber()
            }
          }
        }))
      }
    },
    include: reservationInclude
  });
}

export async function createReservation(
  userId: string,
  key: string,
  data: ReservationInput
) {
  const hash = requestHash(data);

  return runBookingTransaction(async tx => {
    const existing = await claimBooking(tx, userId, key, hash);
    if (existing) {
      if (!existing.reservationId) throw new Error("Missing one-way booking result");

      const reservation = await tx.reservation.findUniqueOrThrow({
        where: { id: existing.reservationId, userId },
        include: reservationInclude
      });
      return { data: reservation, replayed: true };
    }

    const [flight] = await lockFlights(tx, [data.flightId]);
    const available = bookableFlight(flight);
    validatePrices({ flight: available, accepted: data.acceptedPrice }, data.cabin, data.passengers.length);

    const reservation = await reserveFlight(tx, userId, available, data);
    await tx.bookingIdempotency.update({
      where: { userId_key: { userId, key } },
      data: { reservationId: reservation.id }
    });
    return { data: reservation, replayed: false };
  });
}

function formatRoundTrip(roundTripId: string, outbound: Booking, returnFlight: Booking) {
  return {
    roundTripId,
    outbound,
    returnFlight,
    totalPriceMinor: outbound.totalPriceMinor + returnFlight.totalPriceMinor,
    currency: outbound.currency
  };
}

export async function createRoundTrip(
  userId: string,
  key: string,
  data: RoundTripInput
) {
  const hash = requestHash(data);

  return runBookingTransaction(async (tx) => {
    const existing = await claimBooking(tx, userId, key, hash);
    if (existing) {
      if (!existing.roundTripId) throw new Error("Missing round trip booking result");

      const trip = await tx.roundTrip.findUniqueOrThrow({
        where: { id: existing.roundTripId, userId },
        include: roundTripInclude
      });
      const outbound = trip.reservations.find(booking => booking.tripLeg === "OUTBOUND");
      const returning = trip.reservations.find(booking => booking.tripLeg === "RETURN");
      if (!outbound || !returning) throw new Error("Missing round trip reservation leg");

      return { data: formatRoundTrip(trip.id, outbound, returning), replayed: true };
    }

    const flights = await lockFlights(tx, [data.outboundFlightId, data.returnFlightId]);
    const outbound = bookableFlight(flights.find(flight => flight.id === data.outboundFlightId));
    const returning = bookableFlight(flights.find(flight => flight.id === data.returnFlightId));

    if (
      outbound.departureAirportId !== returning.arrivalAirportId ||
      outbound.arrivalAirportId !== returning.departureAirportId ||
      returning.departureAt <= outbound.arrivalAt
    ) {
      throw new BookingError(400, "Invalid round trip flights");
    }

    validatePrices(
      { flight: outbound, accepted: data.acceptedPrices.outbound },
      data.cabin,
      data.passengers.length,
      { flight: returning, accepted: data.acceptedPrices.return }
    );

    if (outbound.currency !== returning.currency) {
      throw new BookingError(400, "Round trip flights must use the same currency");
    }

    const group = await tx.roundTrip.create({
      data: { userId }
    });

    const outboundInput: LegInput = {
      cabin: data.cabin,
      passengers: data.passengers.map(p => ({
        firstName: p.firstName,
        lastName: p.lastName,
        seatNumber: p.outboundSeatNumber
      }))
    };

    const returnInput: LegInput = {
      cabin: data.cabin,
      passengers: data.passengers.map(p => ({
        firstName: p.firstName,
        lastName: p.lastName,
        seatNumber: p.returnSeatNumber
      }))
    };

    const departure = await reserveFlight(tx, userId, outbound, outboundInput, {
      id: group.id,
      leg: "OUTBOUND"
    });
    const returnFlight = await reserveFlight(tx, userId, returning, returnInput, {
      id: group.id,
      leg: "RETURN"
    });
    await tx.bookingIdempotency.update({
      where: { userId_key: { userId, key } },
      data: { roundTripId: group.id }
    });

    return { data: formatRoundTrip(group.id, departure, returnFlight), replayed: false };
  });
}

export async function getBookingAttempt(userId: string, key: string) {
  const existing = await prisma.bookingIdempotency.findUnique({
    where: { userId_key: { userId, key } },
    select: {
      reservation: { select: { userId: true, pnr: true } },
      roundTrip: { select: { userId: true, id: true } }
    }
  });

  if (existing?.reservation?.userId === userId) return { pnr: existing.reservation.pnr };
  if (existing?.roundTrip?.userId === userId) return { roundTripId: existing.roundTrip.id };
  return null;
}

export async function getUserReservations(userId: string) {
  return prisma.reservation.findMany({
    where: { userId },
    include: reservationInclude,
    orderBy: { createdAt: "desc" },
    take: 50
  });
}

export async function getReservation(userId: string, pnr: string) {
  return prisma.reservation.findFirst({
    where: { userId, pnr: pnr.toUpperCase() },
    include: reservationInclude
  });
}

export async function getRoundTrip(userId: string, id: string) {
  return prisma.roundTrip.findFirst({
    where: { id, userId },
    include: roundTripInclude
  });
}
