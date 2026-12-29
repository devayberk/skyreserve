import { logger } from "../utils/logger";
import { Router } from "express";
import adminUserRoutes from "./admin-user.routes";
import adminFlightRoutes from "./admin-flight.routes";
import { prisma } from "../config/database";
import { authenticate } from "../middlewares/auth.middleware";
import { requireAdmin } from "../middlewares/admin.middleware";

const router = Router();

router.use(authenticate, requireAdmin);

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.use("/flights", adminFlightRoutes);

router.use("/users", adminUserRoutes);

router.get("/dashboard", async (_req, res) => {
  try {
    const [
      users,
      flights,
      airports,
      airlines,
      reservations,
      confirmed,
      cancelled,
      bookedSeats,
      totalSeats,
      tickets,
      roundTrips,
      bookingValues
    ] = await Promise.all([
      prisma.user.count(),
      prisma.flight.count(),
      prisma.airport.count(),
      prisma.airline.count(),
      prisma.reservation.count(),
      prisma.reservation.count({
        where: { status: "CONFIRMED" }
      }),
      prisma.reservation.count({
        where: { status: "CANCELLED" }
      }),
      prisma.seat.count({
        where: { status: "BOOKED" }
      }),
      prisma.seat.count(),
      prisma.ticket.count(),
      prisma.roundTrip.count(),
      prisma.reservation.groupBy({
        by: ["currency"],
        where: { status: "CONFIRMED" },
        _sum: { totalPriceMinor: true }
      })
    ]);

    res.json({
      success: true,
      data: {
        users,
        flights,
        airports,
        airlines,
        reservations,
        confirmed,
        cancelled,
        bookedSeats,
        totalSeats,
        availableSeats: totalSeats - bookedSeats,
        tickets,
        roundTrips,
        demoBookingValues: bookingValues,
        occupancyRate: totalSeats
          ? Math.round(bookedSeats / totalSeats * 10000) / 100
          : 0
      }
    });

  } catch {
    logger.error("admin.dashboard_failed");

    res.status(500).json({
      success: false,
      message: "Unable to load dashboard"
    });
  }
});

router.get("/users", async (_req, res) => {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      emailVerifiedAt: true,
      disabledAt: true,
      lastLoginAt: true,
      createdAt: true
    },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  res.json({
    success: true,
    count: users.length,
    data: users
  });
});

router.get("/flights", async (_req, res) => {
  const flights = await prisma.flight.findMany({
    include: {
      airline: true,
      aircraft: true,
      departureAirport: true,
      arrivalAirport: true
    },
    orderBy: { departureAt: "desc" },
    take: 100
  });

  res.json({
    success: true,
    count: flights.length,
    data: flights
  });
});

router.get("/reservations", async (_req, res) => {
  const reservations = await prisma.reservation.findMany({
    include: {
      user: {
        select: {
          firstName: true,
          lastName: true,
          email: true
        }
      },
      flight: {
        select: {
          flightNumber: true,
          departureAt: true
        }
      }
    },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  res.json({
    success: true,
    count: reservations.length,
    data: reservations
  });
});

export default router;
