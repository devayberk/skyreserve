import { prisma } from "../config/database";
import { z } from "zod";
import { flightSearchSchema } from "../validators/flight.validator";

type FlightSearchInput = z.infer<typeof flightSearchSchema>;

export async function searchFlights(data: FlightSearchInput) {
  const isBusiness = data.cabin === "BUSINESS";

  const priceField = isBusiness
    ? "businessPriceMinor"
    : "economyPriceMinor";

  const availabilityField = isBusiness
    ? "availableBusiness"
    : "availableEconomy";

  const flights = await prisma.flight.findMany({
    where: {
      departureAirport: {
        iataCode: data.from
      },

      arrivalAirport: {
        iataCode: data.to
      },

      departureDate: new Date(
        `${data.date}T00:00:00Z`
      ),

      departureAt: {
        gt: new Date()
      },

      status: "SCHEDULED",

      [availabilityField]: {
        gte: data.passengers
      },

      ...(data.maxPriceMinor !== undefined
        ? {
            [priceField]: {
              lte: data.maxPriceMinor
            }
          }
        : {})
    },

    include: {
      airline: true,
      aircraft: true,
      departureAirport: true,
      arrivalAirport: true
    },

    orderBy: data.sort === "price"
      ? { [priceField]: "asc" }
      : { departureAt: "asc" },

    take: 100
  });

  return flights.map((flight) => {
    const price = flight[priceField];

    return {
      ...flight,
      selectedCabin: data.cabin,
      passengers: data.passengers,
      pricePerPassenger: price / 100,
      totalPrice: price * data.passengers / 100,
      availableSeats: flight[availabilityField],
      durationMinutes: Math.round(
        (flight.arrivalAt.getTime() -
          flight.departureAt.getTime()) / 60000
      )
    };
  });
}
