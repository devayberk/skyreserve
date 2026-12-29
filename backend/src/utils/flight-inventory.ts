import type { CabinClass } from "../generated/prisma/client";

export function flightDepartureDate(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const get = (type: string) => parts.find(part => part.type === type)?.value;

  return new Date(`${get("year")}-${get("month")}-${get("day")}T00:00:00Z`);
}

function buildCabinSeats(
  flightId: string,
  cabin: CabinClass,
  capacity: number,
  startRow: number,
  letters: readonly string[]
) {
  return Array.from({ length: capacity }, (_, index) => {
    const rowNumber = startRow + Math.floor(index / letters.length);
    const seatLetter = letters[index % letters.length];

    return {
      flightId,
      seatNumber: `${rowNumber}${seatLetter}`,
      rowNumber,
      seatLetter,
      cabin
    };
  });
}

export function buildFlightSeats(flightId: string, business: number, economy: number) {
  return [
    ...buildCabinSeats(flightId, "BUSINESS", business, 1, ["A", "C", "D", "F"]),
    ...buildCabinSeats(flightId, "ECONOMY", economy, 10, ["A", "B", "C", "D", "E", "F"])
  ];
}
