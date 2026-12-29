import { logger } from "../utils/logger";
import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database";
import { Prisma } from "../generated/prisma/client";
import { BookingError } from "../services/reservation.service";
import { buildFlightSeats, flightDepartureDate } from "../utils/flight-inventory";

const router = Router();

const airportCode = z.string()
  .trim().toUpperCase().regex(/^[A-Z]{3}$/);

const price = z.number()
  .int().positive().max(100000000);

const flightSchema = z.object({
  flightNumber: z.string()
    .trim().toUpperCase().regex(/^[A-Z0-9]{2}[0-9]{1,4}$/),

  airlineCode: z.string().trim().toUpperCase().length(2),
  aircraftCode: z.string().trim().toUpperCase().min(2).max(8),

  from: airportCode,
  to: airportCode,

  departureAt: z.iso.datetime({ offset: true }),
  arrivalAt: z.iso.datetime({ offset: true }),

  economyPriceMinor: price,
  businessPriceMinor: price
}).strict();

const priceSchema = z.object({
  economyPriceMinor: price.optional(),
  businessPriceMinor: price.optional()
}).strict().refine(
  data =>
    data.economyPriceMinor !== undefined ||
    data.businessPriceMinor !== undefined,
  "At least one price is required"
);

function handleError(error: unknown, res: Response) {
  if (error instanceof BookingError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message
    });
    return;
  }

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    res.status(409).json({
      success: false,
      message: "Flight or seat already exists"
    });
    return;
  }

  logger.error("admin.flight_management_failed");

  res.status(500).json({
    success: false,
    message: "Flight management operation failed"
  });
}

router.post("/", async (req, res) => {
  const result = flightSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Invalid flight data",
      errors: result.error.issues
    });
    return;
  }

  const data = result.data;
  const departureAt = new Date(data.departureAt);
  const arrivalAt = new Date(data.arrivalAt);

  if (
    data.from === data.to ||
    !data.flightNumber.startsWith(data.airlineCode) ||
    !Number.isFinite(departureAt.getTime()) ||
    !Number.isFinite(arrivalAt.getTime()) ||
    departureAt <= new Date() ||
    arrivalAt <= departureAt
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid flight route or schedule"
    });
    return;
  }

  try {
    const created = await prisma.$transaction(async tx => {
      const [airline, aircraft, from, to] = await Promise.all([
        tx.airline.findUnique({
          where: { iataCode: data.airlineCode }
        }),
        tx.aircraft.findUnique({
          where: { code: data.aircraftCode }
        }),
        tx.airport.findUnique({
          where: { iataCode: data.from }
        }),
        tx.airport.findUnique({
          where: { iataCode: data.to }
        })
      ]);

      if (!airline || !aircraft || !from || !to) {
        throw new BookingError(404, "Catalog record not found");
      }

      const flight = await tx.flight.create({
        data: {
          flightNumber: data.flightNumber,
          airlineId: airline.id,
          aircraftId: aircraft.id,
          departureAirportId: from.id,
          arrivalAirportId: to.id,
          departureDate: flightDepartureDate(departureAt, from.timezone),
          departureAt,
          arrivalAt,
          economyPriceMinor: data.economyPriceMinor,
          businessPriceMinor: data.businessPriceMinor,
          availableEconomy: aircraft.economySeats,
          availableBusiness: aircraft.businessSeats,
          currency: "TRY",
          status: "SCHEDULED"
        }
      });

      const seats = await tx.seat.createMany({
        data: buildFlightSeats(flight.id, aircraft.businessSeats, aircraft.economySeats)
      });

      return {
        ...flight,
        createdSeats: seats.count
      };
    });

    res.status(201).json({
      success: true,
      message: "Flight created successfully",
      data: created
    });

  } catch (error) {
    handleError(error, res);
  }
});

router.patch("/:flightId/prices", async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.flightId);
  const result = priceSchema.safeParse(req.body);

  if (!id.success || !result.success) {
    res.status(400).json({
      success: false,
      message: "Invalid flight price data"
    });
    return;
  }

  try {
    const flight = await prisma.$transaction(async tx => {
      const updated = await tx.flight.updateMany({
        where: {
          id: id.data,
          status: "SCHEDULED",
          departureAt: { gt: new Date() }
        },
        data: result.data
      });

      if (updated.count !== 1) {
        throw new BookingError(409, "Flight cannot be updated");
      }

      return tx.flight.findUniqueOrThrow({
        where: { id: id.data }
      });
    });

    res.json({
      success: true,
      message: "Flight prices updated successfully",
      data: flight
    });

  } catch (error) {
    handleError(error, res);
  }
});

router.post("/:flightId/cancel", async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.flightId);

  if (!id.success) {
    res.status(400).json({
      success: false,
      message: "Invalid flight ID"
    });
    return;
  }

  try {
    await prisma.$transaction(async tx => {
      const flight = await tx.flight.findUnique({
        where: { id: id.data },
        include: { aircraft: true }
      });

      if (!flight) {
        throw new BookingError(404, "Flight not found");
      }

      const updated = await tx.flight.updateMany({
        where: {
          id: flight.id,
          status: "SCHEDULED",
          departureAt: { gt: new Date() },
          availableEconomy: flight.aircraft.economySeats,
          availableBusiness: flight.aircraft.businessSeats,
          reservations: {
            none: { status: "CONFIRMED" }
          },
          seats: {
            none: { status: "BOOKED" }
          }
        },
        data: { status: "CANCELLED" }
      });

      if (updated.count !== 1) {
        throw new BookingError(
          409,
          "Flight cannot be cancelled or has active reservations"
        );
      }
    });

    res.json({
      success: true,
      message: "Flight cancelled successfully"
    });

  } catch (error) {
    handleError(error, res);
  }
});

export default router;
