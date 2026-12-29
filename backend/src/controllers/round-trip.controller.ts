import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { flightSearchSchema } from "../validators/flight.validator";
import { searchFlights } from "../services/flight.service";

export async function searchRoundTrip(
  req: Request,
  res: Response
) {
  try {
    const outbound = flightSearchSchema.safeParse({
      from: req.query.from,
      to: req.query.to,
      date: req.query.departureDate,
      passengers: req.query.passengers,
      cabin: req.query.cabin,
      sort: req.query.sort
    });

    const inbound = flightSearchSchema.safeParse({
      from: req.query.to,
      to: req.query.from,
      date: req.query.returnDate,
      passengers: req.query.passengers,
      cabin: req.query.cabin,
      sort: req.query.sort
    });

    if (!outbound.success || !inbound.success) {
      res.status(400).json({
        success: false,
        message: "Invalid round trip parameters"
      });
      return;
    }

    if (inbound.data.date < outbound.data.date) {
      res.status(400).json({
        success: false,
        message: "Return date cannot be before departure date"
      });
      return;
    }

    const [outboundFlights, returnFlights] =
      await Promise.all([
        searchFlights(outbound.data),
        searchFlights(inbound.data)
      ]);

    const options = outboundFlights.flatMap((departure) =>
      returnFlights
        .filter((arrival) =>
          arrival.departureAt.getTime() >
            departure.arrivalAt.getTime() &&
          arrival.currency === departure.currency
        )
        .map((arrival) => {
          const business = outbound.data.cabin === "BUSINESS";

          const outboundPrice = business
            ? departure.businessPriceMinor
            : departure.economyPriceMinor;

          const returnPrice = business
            ? arrival.businessPriceMinor
            : arrival.economyPriceMinor;

          const totalPriceMinor =
            (outboundPrice + returnPrice) *
            outbound.data.passengers;

          return {
            outbound: departure,
            returnFlight: arrival,
            cabin: outbound.data.cabin,
            passengers: outbound.data.passengers,
            currency: departure.currency,
            totalPriceMinor,
            totalPrice: totalPriceMinor / 100
          };
        })
    );

    options.sort((a, b) =>
      outbound.data.sort === "price"
        ? a.totalPriceMinor - b.totalPriceMinor
        : a.outbound.departureAt.getTime() -
          b.outbound.departureAt.getTime()
    );

    const data = options.slice(0, 100);

    res.status(200).json({
      success: true,
      count: data.length,
      data
    });

  } catch {
    logger.error("flight.round_trip_search_failed");

    res.status(500).json({
      success: false,
      message: "Unable to search round trip flights"
    });
  }
}
