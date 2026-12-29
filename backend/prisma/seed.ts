import { prisma } from "../src/config/database";
import { logger } from "../src/utils/logger";
import { airports, airlines, aircraft } from "./demo-data";

async function main() {
  for (const airport of airports) {
    await prisma.airport.upsert({
      where: { iataCode: airport.iataCode },
      update: airport,
      create: airport
    });
  }

  for (const airline of airlines) {
    await prisma.airline.upsert({
      where: { iataCode: airline.iataCode },
      update: airline,
      create: airline
    });
  }

  for (const plane of aircraft) {
    await prisma.aircraft.upsert({
      where: { code: plane.code },
      update: plane,
      create: plane
    });
  }

  console.log("Airports:", await prisma.airport.count());
  console.log("Airlines:", await prisma.airline.count());
  console.log("Aircraft:", await prisma.aircraft.count());
  console.log("Seed completed successfully");
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(() => {
    logger.error("seed.catalog_failed");
    process.exitCode = 1;
  });
