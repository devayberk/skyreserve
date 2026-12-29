import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { flightSearchSchema } from "../validators/flight.validator";
import { searchFlights } from "../services/flight.service";

export async function search(req: Request, res: Response) {
  try {
    const result = flightSearchSchema.safeParse(req.query);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid flight search parameters",
        errors: result.error.issues
      });

      return;
    }

    const flights = await searchFlights(result.data);

    res.status(200).json({
      success: true,
      count: flights.length,
      data: flights
    });

  } catch {
    logger.error("flight.search_failed");

    res.status(500).json({
      success: false,
      message: "Unable to search flights"
    });
  }
}
