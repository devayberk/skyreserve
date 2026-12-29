import { readAirport, type Airport } from "@/lib/airports";

export type TripType = "round-trip" | "one-way";
export type Cabin = "ECONOMY" | "BUSINESS";

export interface FlightCriteria {
  trip: TripType;
  from: string;
  to: string;
  departure: string;
  returnDate?: string;
  cabin: Cabin;
  passengers: number;
}

export interface FlightLeg {
  id: string;
  flightNumber: string;
  airlineName: string;
  airlineCode: string;
  aircraftModel: string;
  durationMinutes: number;
  availableSeats: number;
  priceMinor: number;
  departureAt: string;
  arrivalAt: string;
  departureAirport: Airport;
  arrivalAirport: Airport;
}

export interface FlightOption {
  outbound: FlightLeg;
  returnFlight?: FlightLeg;
  totalPriceMinor: number;
  currency: string;
  cabin: Cabin;
  passengers: number;
}

type ParsedCriteria =
  | { ok: true; criteria: FlightCriteria }
  | { ok: false; message: string };

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseFlightCriteria(params: URLSearchParams): ParsedCriteria {
  const trip = params.get("trip");
  const from = params.get("from")?.trim().toUpperCase() ?? "";
  const to = params.get("to")?.trim().toUpperCase() ?? "";
  const departure = params.get("departure") ?? "";
  const returnDate = params.get("return") ?? "";
  const passengers = params.get("passengers") ?? "";
  const cabin = params.get("cabin");

  if (trip !== "one-way" && trip !== "round-trip") {
    return { ok: false, message: "Choose a one-way or round-trip search." };
  }
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to) {
    return { ok: false, message: "Choose two different airports." };
  }
  if (!isCalendarDate(departure)) {
    return { ok: false, message: "Choose a valid departure date." };
  }
  if (trip === "round-trip" && (!isCalendarDate(returnDate) || returnDate < departure)) {
    return { ok: false, message: "Choose a return date on or after your departure date." };
  }
  if (!/^[1-9]$/.test(passengers)) {
    return { ok: false, message: "Choose between 1 and 9 travelers." };
  }
  if (cabin !== "ECONOMY" && cabin !== "BUSINESS") {
    return { ok: false, message: "Choose an Economy or Business cabin." };
  }

  return {
    ok: true,
    criteria: {
      trip,
      from,
      to,
      departure,
      ...(trip === "round-trip" && { returnDate }),
      cabin,
      passengers: Number(passengers),
    },
  };
}

export function buildFlightSearchParams(criteria: FlightCriteria): URLSearchParams {
  const params = new URLSearchParams({
    trip: criteria.trip,
    from: criteria.from,
    to: criteria.to,
    departure: criteria.departure,
    cabin: criteria.cabin,
    passengers: String(criteria.passengers),
  });
  if (criteria.trip === "round-trip" && criteria.returnDate) params.set("return", criteria.returnDate);
  return params;
}

export function getAirportCalendarDate(timezone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
}

export function validateFlightCriteriaDates(
  criteria: FlightCriteria,
  departureZone: string,
  returnZone: string,
  now = new Date(),
): string | null {
  if (criteria.departure < getAirportCalendarDate(departureZone, now)) {
    return "Your departure date has already passed at the departure airport.";
  }
  if (criteria.returnDate && criteria.returnDate < getAirportCalendarDate(returnZone, now)) {
    return "Your return date has already passed at the return airport.";
  }
  return null;
}

function currencyFormatter(currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency });
}

export function getCurrencyMinorUnitFactor(currency: string): number {
  return 10 ** (currencyFormatter(currency).resolvedOptions().maximumFractionDigits ?? 2);
}

export function formatFlightPrice(priceMinor: number, currency: string): string {
  return currencyFormatter(currency).format(priceMinor / getCurrencyMinorUnitFactor(currency));
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid flight data");
  }

  return value as Record<string, unknown>;
}

function readLeg(value: unknown, cabin: Cabin): FlightLeg {
  const flight = record(value);
  const { id, flightNumber, departureAt, arrivalAt } = flight;
  const { name: airlineName, iataCode: airlineCode } = record(flight.airline);
  const { model: aircraftModel } = record(flight.aircraft);

  if (
    typeof id !== "string" ||
    typeof flightNumber !== "string" ||
    typeof airlineName !== "string" ||
    typeof airlineCode !== "string" ||
    typeof aircraftModel !== "string" ||
    flight.selectedCabin !== cabin ||
    typeof departureAt !== "string" ||
    !Number.isFinite(Date.parse(departureAt)) ||
    typeof arrivalAt !== "string" ||
    !Number.isFinite(Date.parse(arrivalAt))
  ) {
    throw new Error("Invalid flight data");
  }

  return {
    id,
    flightNumber,
    airlineName,
    airlineCode,
    aircraftModel,
    durationMinutes: readNonNegativeInteger(flight.durationMinutes),
    availableSeats: readNonNegativeInteger(flight.availableSeats),
    priceMinor: readNonNegativeInteger(cabin === "BUSINESS" ? flight.businessPriceMinor : flight.economyPriceMinor),
    departureAt,
    arrivalAt,
    departureAirport: readAirport(flight.departureAirport),
    arrivalAirport: readAirport(flight.arrivalAirport),
  };
}

function readNonNegativeInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Invalid flight data");
  }

  return value;
}

function readCurrency(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) {
    throw new Error("Invalid flight currency");
  }

  return value;
}

export function readOneWayOption(
  value: unknown,
  cabin: Cabin,
  passengers: number,
): FlightOption {
  const flight = record(value);
  const outbound = readLeg(flight, cabin);

  return {
    outbound,
    totalPriceMinor: outbound.priceMinor * passengers,
    currency: readCurrency(flight.currency),
    cabin,
    passengers,
  };
}

export function readRoundTripOption(value: unknown): FlightOption {
  const option = record(value);
  const { cabin } = option;
  const passengers = readNonNegativeInteger(option.passengers);
  if ((cabin !== "ECONOMY" && cabin !== "BUSINESS") || passengers < 1 || passengers > 9) {
    throw new Error("Invalid flight data");
  }

  return {
    outbound: readLeg(option.outbound, cabin),
    returnFlight: readLeg(option.returnFlight, cabin),
    totalPriceMinor: readNonNegativeInteger(option.totalPriceMinor),
    currency: readCurrency(option.currency),
    cabin,
    passengers,
  };
}
