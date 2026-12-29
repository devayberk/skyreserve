import { buildFlightSeats, flightDepartureDate } from "../src/utils/flight-inventory";
import { aircraft, airlines, airports, routes } from "./demo-data";
import { OperatorInputError, reportOperatorFailure, requireProduction } from "./production-command";
import type { PrismaClient } from "../src/generated/prisma/client";

function parseDays(args: string[]) {
  if (args.length === 1 && args[0] === "--confirm-demo") return 30;
  if (args.length === 3 && args[0] === "--confirm-demo" && args[1] === "--days" && /^\d{1,2}$/.test(args[2])) {
    const days = Number(args[2]);
    if (days >= 1 && days <= 90) return days;
  }
  throw new OperatorInputError("Usage: seed-production-flights --confirm-demo [--days 1-90]");
}

async function loadCatalog(prisma: PrismaClient) {
  await prisma.$transaction([
    prisma.airport.createMany({ data: airports, skipDuplicates: true }),
    prisma.airline.createMany({ data: airlines, skipDuplicates: true }),
    prisma.aircraft.createMany({ data: aircraft, skipDuplicates: true })
  ]);
  const [airportRows, airlineRows, aircraftRows] = await Promise.all([
    prisma.airport.findMany({ where: { iataCode: { in: airports.map(airport => airport.iataCode) } } }),
    prisma.airline.findMany({ where: { iataCode: { in: airlines.map(airline => airline.iataCode) } } }),
    prisma.aircraft.findMany({ where: { code: { in: aircraft.map(plane => plane.code) } } })
  ]);

  return {
    airportByCode: new Map(airportRows.map(airport => [airport.iataCode, airport])),
    airlineByCode: new Map(airlineRows.map(airline => [airline.iataCode, airline])),
    aircraftByCode: new Map(aircraftRows.map(plane => [plane.code, plane]))
  };
}

function flightDrafts(day: Date, { airportByCode, airlineByCode, aircraftByCode }: Awaited<ReturnType<typeof loadCatalog>>) {
  return routes.flatMap(route => [false, true].map(reverse => {
    const departure = airportByCode.get(reverse ? route.to : "IST");
    const arrival = airportByCode.get(reverse ? "IST" : route.to);
    const airline = airlineByCode.get(route.airline);
    const plane = aircraftByCode.get(route.aircraft);
    if (!departure || !arrival || !airline || !plane) {
      throw new OperatorInputError("The demo catalog is incomplete.");
    }

    const departureAt = new Date(day);
    departureAt.setUTCHours(reverse ? 16 : route.airline === "BA" ? 11 : 7, 0, 0, 0);

    return {
      flightNumber: `${route.airline}${route.number + (reverse ? 1 : 0)}`,
      airlineId: airline.id,
      aircraftId: plane.id,
      departureAirportId: departure.id,
      arrivalAirportId: arrival.id,
      departureDate: flightDepartureDate(departureAt, departure.timezone),
      departureAt,
      arrivalAt: new Date(departureAt.getTime() + route.duration * 60_000),
      economyPriceMinor: route.economy,
      businessPriceMinor: route.business,
      availableEconomy: plane.economySeats,
      availableBusiness: plane.businessSeats,
      currency: "TRY"
    };
  }));
}

async function createFlights(prisma: PrismaClient, drafts: ReturnType<typeof flightDrafts>) {
  return prisma.$transaction(async tx => {
    const existing = await tx.flight.findMany({
      where: { OR: drafts.map(({ flightNumber, departureDate }) => ({ flightNumber, departureDate })) },
      select: { flightNumber: true, departureDate: true }
    });
    const missing = drafts.filter(draft =>
      !existing.some(flight => flight.flightNumber === draft.flightNumber
        && flight.departureDate.getTime() === draft.departureDate.getTime())
    );
    if (missing.length === 0) return 0;

    // The database's unique schedule key also handles overlapping operator runs.
    const inserted = await tx.flight.createManyAndReturn({
      data: missing,
      skipDuplicates: true,
      select: { id: true, availableBusiness: true, availableEconomy: true }
    });
    if (inserted.length > 0) {
      await tx.seat.createMany({
        data: inserted.flatMap(flight => buildFlightSeats(flight.id, flight.availableBusiness, flight.availableEconomy))
      });
    }
    return inserted.length;
  });
}

async function main() {
  requireProduction();
  const days = parseDays(process.argv.slice(2));
  const { prisma } = await import("../src/config/database");
  try {
    const catalog = await loadCatalog(prisma);
    const start = new Date();
    let created = 0;
    for (let offset = 1; offset <= days; offset++) {
      const day = new Date(start);
      day.setUTCDate(start.getUTCDate() + offset);
      created += await createFlights(prisma, flightDrafts(day, catalog));
    }

    console.log(`Future demo flights created: ${created}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => reportOperatorFailure(error, "Future demo flight creation failed."));
