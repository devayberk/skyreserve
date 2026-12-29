import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { sendBookingCancellation } from "../services/booking-mail.service";
import { z } from "zod";
import { cancelReservation } from "../services/cancellation.service";
import { BookingError } from "../services/reservation.service";

export async function cancelBooking(
  req: Request,
  res: Response
) {
  try {
    const result = z.string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{6}$/)
      .safeParse(req.params.pnr);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid PNR"
      });

      return;
    }

    const reservation = await cancelReservation(
      res.locals.user.id,
      result.data
    );

    res.setHeader("Cache-Control", "no-store");

    const emailSent = await sendBookingCancellation(res.locals.user.email, reservation);

    res.status(200).json({
      success: true,
      message: "Reservation cancelled successfully",
      emailSent,
      data: reservation
    });

  } catch (error) {
    if (error instanceof BookingError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message
      });

      return;
    }

    logger.error("booking.cancellation_failed");

    res.status(500).json({
      success: false,
      message: "Unable to cancel reservation"
    });
  }
}
