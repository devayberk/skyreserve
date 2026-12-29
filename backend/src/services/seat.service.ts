import { prisma } from "../config/database";

export async function getFlightSeats(flightId: string) {
  const flight = await prisma.flight.findUnique({
    where: {
      id: flightId
    },
    include: {
      aircraft: true,
      seats: {
        orderBy: [
          { rowNumber: "asc" },
          { seatLetter: "asc" }
        ]
      }
    }
  });

  if (!flight) {
    return null;
  }

  const economy = flight.seats.filter(
    (seat) => seat.cabin === "ECONOMY"
  );

  const business = flight.seats.filter(
    (seat) => seat.cabin === "BUSINESS"
  );

  return {
    flightId: flight.id,
    flightNumber: flight.flightNumber,
    aircraft: flight.aircraft.model,

    totalSeats: flight.seats.length,

    economy: {
      priceMinor: flight.economyPriceMinor,
      totalSeats: economy.length,
      availableSeats: economy.filter(
        (seat) => seat.status === "AVAILABLE"
      ).length,
      seats: economy
    },

    business: {
      priceMinor: flight.businessPriceMinor,
      totalSeats: business.length,
      availableSeats: business.filter(
        (seat) => seat.status === "AVAILABLE"
      ).length,
      seats: business
    }
  };
}
