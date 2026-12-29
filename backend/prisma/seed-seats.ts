import { prisma } from "../src/config/database";
import { logger } from "../src/utils/logger";

type Cabin = "ECONOMY" | "BUSINESS";

function createSeats(
  flightId: string,
  cabin: Cabin,
  capacity: number,
  startRow: number,
  letters: string[]
) {
  return Array.from({ length: capacity }, (_, index) => {
    const rowNumber =
      startRow + Math.floor(index / letters.length);

    const seatLetter =
      letters[index % letters.length];

    return {
      flightId,
      seatNumber: `${rowNumber}${seatLetter}`,
      rowNumber,
      seatLetter,
      cabin
    };
  });
}

async function main() {
  const flights = await prisma.flight.findMany({
    include: {
      aircraft: true
    }
  });

  let created = 0;

  for (const flight of flights) {
    const businessSeats = createSeats(
      flight.id,
      "BUSINESS",
      flight.aircraft.businessSeats,
      1,
      ["A", "C", "D", "F"]
    );

    const economySeats = createSeats(
      flight.id,
      "ECONOMY",
      flight.aircraft.economySeats,
      10,
      ["A", "B", "C", "D", "E", "F"]
    );

    const result = await prisma.seat.createMany({
      data: [
        ...businessSeats,
        ...economySeats
      ],
      skipDuplicates: true
    });

    created += result.count;
  }

  console.log("Flights:", flights.length);
  console.log("New seats:", created);
  console.log("Total seats:", await prisma.seat.count());
  console.log("Seat seed completed successfully");
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(() => {
    logger.error("seed.seats_failed");
    process.exitCode = 1;
  });
