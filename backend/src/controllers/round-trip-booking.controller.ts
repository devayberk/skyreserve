import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { z } from "zod";
import { roundTripBookingSchema } from "../validators/round-trip.validator";
import {
  BookingError,
  createRoundTrip,
  getRoundTrip
} from "../services/reservation.service";
import { sendBookingConfirmation } from "../services/booking-mail.service";

export async function createRoundTripBooking(
  req: Request,
  res: Response
) {
  try {
    if (!res.locals.user.emailVerifiedAt) {
      res.status(403).json({
        success: false,
        message: "Please verify your email before booking"
      });
      return;
    }

    const result = roundTripBookingSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid round trip reservation",
        errors: result.error.issues
      });
      return;
    }

    const { data: booking, replayed } = await createRoundTrip(
      res.locals.user.id,
      res.locals.idempotencyKey,
      result.data
    );

    if (replayed) {
      res.status(200).json({
        success: true,
        message: "Existing round-trip reservation retrieved",
        replayed: true,
        data: booking
      });
      return;
    }

    const [outboundEmail, returnEmail] = await Promise.all([
      sendBookingConfirmation(
        res.locals.user.email,
        booking.outbound
      ),
      sendBookingConfirmation(
        res.locals.user.email,
        booking.returnFlight
      )
    ]);

    res.status(201).json({
      success: true,
      message: "Round trip reserved successfully",
      replayed: false,
      emailSent: outboundEmail && returnEmail,
      emailsSent: {
        outbound: outboundEmail,
        return: returnEmail
      },
      data: booking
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

    logger.error("booking.round_trip_creation_failed");

    res.status(500).json({
      success: false,
      message: "Unable to create round trip reservation"
    });
  }
}

export async function roundTripDetails(req: Request, res: Response) {
  const result = z.string().uuid().safeParse(req.params.tripId);

  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Invalid round trip ID"
    });
    return;
  }

  const booking = await getRoundTrip(
    res.locals.user.id,
    result.data
  );

  if (!booking) {
    res.status(404).json({
      success: false,
      message: "Round trip not found"
    });
    return;
  }

  res.setHeader("Cache-Control", "no-store");

  res.json({
    success: true,
    data: booking
  });
}
