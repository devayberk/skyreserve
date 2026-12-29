import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { sendBookingConfirmation } from "../services/booking-mail.service";
import { z } from "zod";
import { reservationSchema } from "../validators/reservation.validator";

import {
  BookingError,
  createReservation,
  getBookingAttempt,
  getUserReservations,
  getReservation
} from "../services/reservation.service";

export async function createBooking(req: Request, res: Response) {
  try {
    if (!res.locals.user.emailVerifiedAt) {
      res.status(403).json({
        success: false,
        message: "Please verify your email before booking"
      });

      return;
    }

    const result = reservationSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid reservation data",
        errors: result.error.issues
      });

      return;
    }

    const { data: reservation, replayed } = await createReservation(
      res.locals.user.id,
      res.locals.idempotencyKey,
      result.data
    );

    if (replayed) {
      res.status(200).json({
        success: true,
        message: "Existing reservation retrieved",
        replayed: true,
        data: reservation
      });
      return;
    }

    const emailSent = await sendBookingConfirmation(res.locals.user.email, reservation);

    res.status(201).json({
      success: true,
      message: "Reservation created successfully",
      replayed: false,
      emailSent,
      data: reservation
    });

  } catch (error) {
    if (error instanceof BookingError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
        ...error.details
      });

      return;
    }

    logger.error("booking.creation_failed");

    res.status(500).json({
      success: false,
      message: "Unable to create reservation"
    });
  }
}

export async function bookingAttemptDetails(_req: Request, res: Response) {
  try {
    const attempt = await getBookingAttempt(
      res.locals.user.id,
      res.locals.idempotencyKey
    );

    if (!attempt) {
      res.status(404).json({
        success: false,
        message: "Booking attempt not found"
      });
      return;
    }

    res.json({ success: true, data: attempt });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve booking attempt"
    });
  }
}

export async function myReservations(_req: Request, res: Response) {
  try {
    const reservations = await getUserReservations(
      res.locals.user.id
    );

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      count: reservations.length,
      data: reservations
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve reservations"
    });
  }
}

export async function bookingDetails(req: Request, res: Response) {
  try {
    const pnr = z.string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{6}$/)
      .safeParse(req.params.pnr);

    if (!pnr.success) {
      res.status(400).json({
        success: false,
        message: "Invalid PNR"
      });

      return;
    }

    const reservation = await getReservation(
      res.locals.user.id,
      pnr.data
    );

    if (!reservation) {
      res.status(404).json({
        success: false,
        message: "Reservation not found"
      });

      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.json({
      success: true,
      data: reservation
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve reservation"
    });
  }
}
