import "server-only";

import { cache } from "react";
import { readAirport } from "@/lib/airports";
import { getBackendData } from "@/lib/backend";
import {
  getAirportCalendarDate,
  parseFlightCriteria,
  readOneWayOption,
  readRoundTripOption,
  validateFlightCriteriaDates,
  type FlightCriteria,
  type FlightLeg,
  type FlightOption,
} from "@/lib/flights";

type SearchFailure = { ok: false; status: 400 | 502; message: string };
type SearchResult = { ok: true; criteria: FlightCriteria; options: FlightOption[] } | SearchFailure;
type SelectionResult =
  | { ok: true; criteria: FlightCriteria; option: FlightOption }
  | SearchFailure
  | { ok: false; status: 404; message: string };

const unavailableMessage = "Flight search is temporarily unavailable. Please try again.";
const flightIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export const getFlightAirports = cache(async () =>
  (await getBackendData("/api/airports")).map(readAirport),
);

export async function searchFlightOptions(params: URLSearchParams): Promise<SearchResult> {
  const input = parseFlightCriteria(params);
  if (!input.ok) return { ok: false, status: 400, message: input.message };

  const { criteria } = input;
  const { trip, from, to, departure, returnDate, passengers, cabin } = criteria;
  const roundTrip = trip === "round-trip";
  const sort = params.get("sort");
  const maxPriceMinor = params.get("maxPriceMinor");
  const query = new URLSearchParams({ from, to, passengers: String(passengers), cabin });
  if (sort === "price" || sort === "departure") query.set("sort", sort);
  if (!roundTrip && maxPriceMinor !== null) {
    if (!/^[1-9]\d{0,9}$/.test(maxPriceMinor) || Number(maxPriceMinor) > 2_000_000_000) {
      return { ok: false, status: 400, message: "Choose a valid maximum price per traveler." };
    }
    query.set("maxPriceMinor", maxPriceMinor);
  }
  query.set(roundTrip ? "departureDate" : "date", departure);
  if (roundTrip && returnDate) query.set("returnDate", returnDate);

  try {
    const airports = await getFlightAirports();
    const fromAirport = airports.find((airport) => airport.iataCode === from);
    const toAirport = airports.find((airport) => airport.iataCode === to);
    if (!fromAirport || !toAirport) {
      return { ok: false, status: 400, message: "Choose departure and arrival airports from the airport list." };
    }
    const dateError = validateFlightCriteriaDates(criteria, fromAirport.timezone, toAirport.timezone);
    if (dateError) return { ok: false, status: 400, message: dateError };

    const data = await getBackendData(roundTrip ? "/api/flights/round-trip" : "/api/flights/search", query);
    const options = roundTrip ? data.map(readRoundTripOption) : data.map((value) => readOneWayOption(value, cabin, passengers));
    return { ok: true, criteria, options };
  } catch {
    return { ok: false, status: 502, message: unavailableMessage };
  }
}

function legMatches(leg: FlightLeg, from: string, to: string, date: string, passengers: number, now: Date) {
  const departure = new Date(leg.departureAt);
  return leg.departureAirport.iataCode === from
    && leg.arrivalAirport.iataCode === to
    && departure > now
    && leg.availableSeats >= passengers
    && getAirportCalendarDate(leg.departureAirport.timezone, departure) === date;
}

export async function verifyFlightSelection(
  params: URLSearchParams,
  outboundFlightId: string,
  returnFlightId?: string,
): Promise<SelectionResult> {
  if (!flightIdPattern.test(outboundFlightId) || (returnFlightId && !flightIdPattern.test(returnFlightId))) {
    return { ok: false, status: 400, message: "Choose a valid flight from the search results." };
  }

  const result = await searchFlightOptions(params);
  if (!result.ok) return result;
  const { criteria, options } = result;
  const now = new Date();
  const option = options.find((item) => item.outbound.id === outboundFlightId && item.returnFlight?.id === returnFlightId);
  if (
    !option ||
    option.cabin !== criteria.cabin ||
    option.passengers !== criteria.passengers ||
    !legMatches(option.outbound, criteria.from, criteria.to, criteria.departure, criteria.passengers, now) ||
    (criteria.trip === "round-trip" && (
      !option.returnFlight ||
      !criteria.returnDate ||
      !legMatches(option.returnFlight, criteria.to, criteria.from, criteria.returnDate, criteria.passengers, now)
    ))
  ) {
    return { ok: false, status: 404, message: "This flight selection is no longer available for your search." };
  }
  return { ok: true, criteria, option };
}
