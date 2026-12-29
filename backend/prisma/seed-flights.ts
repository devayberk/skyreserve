import { prisma } from "../src/config/database";
import { logger } from "../src/utils/logger";
import { routes } from "./demo-data";

function localDate(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value;

  return new Date(
    `${get("year")}-${get("month")}-${get("day")}T00:00:00Z`
  );
}

async function main() {
  for (let day = 1; day <= 30; day++) {
    for (const route of routes) {
      const airline = await prisma.airline.findUniqueOrThrow({
        where: { iataCode: route.airline }
      });

      const aircraft = await prisma.aircraft.findUniqueOrThrow({
        where: { code: route.aircraft }
      });

      for (const reverse of [false, true]) {
        const fromCode = reverse ? route.to : "IST";
        const toCode = reverse ? "IST" : route.to;

        const departureAirport =
          await prisma.airport.findUniqueOrThrow({
            where: { iataCode: fromCode }
          });

        const arrivalAirport =
          await prisma.airport.findUniqueOrThrow({
            where: { iataCode: toCode }
          });

        const departureAt = new Date();
        departureAt.setUTCDate(
          departureAt.getUTCDate() + day
        );

        const hour = reverse
          ? 16
          : route.airline === "BA" ? 11 : 7;

        departureAt.setUTCHours(hour, 0, 0, 0);

        const arrivalAt = new Date(
          departureAt.getTime() + route.duration * 60000
        );

        const flightNumber =
          `${route.airline}${route.number + (reverse ? 1 : 0)}`;

        const data = {
          flightNumber,
          airlineId: airline.id,
          aircraftId: aircraft.id,
          departureAirportId: departureAirport.id,
          arrivalAirportId: arrivalAirport.id,
          departureDate: localDate(
            departureAt,
            departureAirport.timezone
          ),
          departureAt,
          arrivalAt,
          economyPriceMinor: route.economy,
          businessPriceMinor: route.business,
          availableEconomy: aircraft.economySeats,
          availableBusiness: aircraft.businessSeats,
          currency: "TRY"
        };

        await prisma.flight.upsert({
          where: {
            flightNumber_departureAt: {
              flightNumber,
              departureAt
            }
          },
          update: {},
          create: data
        });
      }
    }
  }

  console.log("Total flights:", await prisma.flight.count());
  console.log("Flight seed completed successfully");
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(() => {
    logger.error("seed.flights_failed");
    process.exitCode = 1;
  });
