import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { z } from "zod";
import { getFlightSeats } from "../services/seat.service";

export async function getSeats(req: Request, res: Response) {
  try {
    const result = z.string().uuid().safeParse(
      req.params.flightId
    );

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid flight ID"
      });

      return;
    }

    const seats = await getFlightSeats(result.data);

    if (!seats) {
      res.status(404).json({
        success: false,
        message: "Flight not found"
      });

      return;
    }

    res.status(200).json({
      success: true,
      data: seats
    });

  } catch {
    logger.error("flight.seat_map_failed");

    res.status(500).json({
      success: false,
      message: "Unable to retrieve seats"
    });
  }
}
