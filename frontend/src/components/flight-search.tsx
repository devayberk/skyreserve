"use client";

import {
  ArrowLeftRight,
  Armchair,
  ChevronDown,
  LoaderCircle,
  PlaneLanding,
  PlaneTakeoff,
  Search,
  UsersRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { AirportCombobox } from "@/components/airport-combobox";
import { Button } from "@/components/ui/button";
import type { Airport } from "@/lib/airports";
import {
  buildFlightSearchParams,
  getAirportCalendarDate,
  parseFlightCriteria,
  validateFlightCriteriaDates,
  type FlightCriteria,
} from "@/lib/flights";

type Catalog =
  | { status: "loading" | "error" }
  | { status: "ready"; airports: Airport[] };

type FormError = { message: string; airport?: "from" | "to" };

const fieldClass =
  "flex min-w-0 min-h-[3.625rem] flex-col justify-center rounded-xl border border-[#d8e2ee] bg-white px-3.5 py-2 transition focus-within:border-[#165de2] focus-within:ring-2 focus-within:ring-[#165de2]/25";
const labelClass = "mb-0.5 text-xs font-semibold text-[#425773]";
const selectClass =
  "w-full min-w-0 appearance-none bg-transparent pr-4 text-sm font-semibold text-[#102446] outline-none";

function DateField({
  id,
  label,
  value,
  min,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  min?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label htmlFor={id} className={fieldClass}>
      <span id={`${id}-label`} className={labelClass}>{label}</span>
      <span className="relative block min-w-0">
        <input
          id={id}
          type="date"
          aria-labelledby={`${id}-label`}
          lang="en-GB"
          className={`peer block min-h-6 w-full min-w-0 bg-transparent text-sm font-semibold leading-6 outline-none ${value ? "text-[#102446]" : "text-transparent focus:text-[#102446]"}`}
          value={value}
          min={min}
          onChange={(event) => onChange(event.currentTarget.value)}
          required
        />
        {!value && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 text-sm leading-6 font-semibold text-[#425773] peer-focus:invisible">
            Select date
          </span>
        )}
      </span>
    </label>
  );
}

export function FlightSearch({
  initialDestination = "",
  initialCriteria,
}: {
  initialDestination?: string;
  initialCriteria?: FlightCriteria;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [trip, setTrip] = useState(initialCriteria?.trip ?? "round-trip");
  const [catalog, setCatalog] = useState<Catalog>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [from, setFrom] = useState(initialCriteria?.from ?? "");
  const [to, setTo] = useState(initialCriteria?.to ?? initialDestination);
  const [departure, setDeparture] = useState(initialCriteria?.departure ?? "");
  const [returnDate, setReturnDate] = useState(initialCriteria?.returnDate ?? "");
  const [cabin, setCabin] = useState(initialCriteria?.cabin ?? "ECONOMY");
  const [passengers, setPassengers] = useState(initialCriteria?.passengers ?? 1);
  const [error, setError] = useState<FormError>();
  const [airportInputVersion, setAirportInputVersion] = useState(0);

  const airports = catalog.status === "ready" ? catalog.airports : [];
  const departureAirport = airports.find((airport) => airport.iataCode === from);
  const arrivalAirport = airports.find((airport) => airport.iataCode === to);
  const earliestDeparture = getAirportCalendarDate(departureAirport?.timezone ?? "UTC");
  const returnToday = getAirportCalendarDate(arrivalAirport?.timezone ?? "UTC");
  const earliestReturn = departure > returnToday ? departure : returnToday;
  const emptyCatalog = catalog.status === "ready" && airports.length === 0;

  useEffect(() => {
    const controller = new AbortController();

    async function loadAirports() {
      try {
        const response = await fetch("/api/airports", { signal: controller.signal });
        if (!response.ok) throw new Error("Airport catalog could not be loaded");

        const payload: { data: Airport[] } = await response.json();
        if (!Array.isArray(payload.data)) throw new Error("Invalid airport catalog");
        if (!controller.signal.aborted) setCatalog({ status: "ready", airports: payload.data });
      } catch {
        if (!controller.signal.aborted) setCatalog({ status: "error" });
      }
    }

    void loadAirports();
    return () => controller.abort();
  }, [attempt]);

  function searchFlights(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);

    if (!departureAirport || !arrivalAirport) {
      const airport = departureAirport ? "to" : "from";
      setError({
        message: airport === "from" ? "Choose a departure airport from the list." : "Choose an arrival airport from the list.",
        airport,
      });
      document.getElementById(airport === "from" ? "flight-origin" : "flight-destination")?.focus();
      return;
    }

    const params = new URLSearchParams({ trip, from, to, departure, cabin, passengers: String(passengers) });
    if (trip === "round-trip") params.set("return", returnDate);
    const search = parseFlightCriteria(params);
    if (!search.ok) {
      setError({ message: search.message });
      return;
    }

    const dateError = validateFlightCriteriaDates(search.criteria, departureAirport.timezone, arrivalAirport.timezone);
    if (dateError) {
      setError({ message: dateError });
      return;
    }

    const url = `/flights/search?${buildFlightSearchParams(search.criteria)}`;
    startTransition(() => {
      if (`${window.location.pathname}${window.location.search}` === url) {
        router.refresh();
      } else {
        router.push(url);
      }
    });
  }

  function swapAirports() {
    setFrom(to);
    setTo(from);
    setError(undefined);
    setAirportInputVersion((current) => current + 1);
  }

  return (
    <section id="flight-search" aria-label="Flight search" className="scroll-mt-24">
      <form
        onSubmit={searchFlights}
        onChange={() => setError(undefined)}
        aria-busy={pending}
        noValidate
        className="rounded-2xl border border-[#dce5f0] bg-white p-4 text-[#102446] shadow-[0_18px_48px_-28px_#173b74a6] sm:rounded-3xl sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <fieldset className="flex items-center gap-1 rounded-full bg-[#eff4fb] p-1">
            <legend className="sr-only">Trip type</legend>
            {(["round-trip", "one-way"] as const).map((option) => (
              <label key={option} className="cursor-pointer">
                <input
                  type="radio"
                  name="trip"
                  value={option}
                  checked={trip === option}
                  onChange={() => setTrip(option)}
                  className="peer sr-only"
                />
                <span className="block whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold text-[#425773] peer-checked:bg-white peer-checked:text-[#143767] peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-[#165de2]">
                  {option === "round-trip" ? "Round trip" : "One way"}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="relative inline-flex min-h-8 items-center gap-1.5 rounded-md px-0.5 focus-within:ring-2 focus-within:ring-[#165de2]">
              <UsersRound aria-hidden="true" className="size-4 text-[#526780]" />
              <span className="sr-only">Travelers</span>
              <select
                value={passengers}
                onChange={(event) => setPassengers(Number(event.currentTarget.value))}
                className={selectClass}
              >
                {Array.from({ length: 9 }, (_, index) => index + 1).map((count) => (
                  <option key={count} value={count}>
                    {count} {count === 1 ? "traveler" : "travelers"}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-0 size-3 text-[#526780]" />
            </label>
            <label className="relative inline-flex min-h-8 items-center gap-1.5 rounded-md px-0.5 focus-within:ring-2 focus-within:ring-[#165de2]">
              <Armchair aria-hidden="true" className="size-4 text-[#526780]" />
              <span className="sr-only">Cabin class</span>
              <select
                value={cabin}
                onChange={(event) => setCabin(event.currentTarget.value === "BUSINESS" ? "BUSINESS" : "ECONOMY")}
                className={selectClass}
              >
                <option value="ECONOMY">Economy</option>
                <option value="BUSINESS">Business</option>
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-0 size-3 text-[#526780]" />
            </label>
          </div>
        </div>

        <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
          <div className="relative grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-5">
            <AirportCombobox
              key={`from-${airportInputVersion}`}
              id="flight-origin"
              label="From"
              selected={from}
              excludedAirport={to}
              airports={airports}
              invalid={error?.airport === "from"}
              onChange={(code) => {
                setFrom(code);
                setError(undefined);
              }}
              fieldClassName={fieldClass}
              labelClassName={labelClass}
              icon={<PlaneTakeoff aria-hidden="true" className="size-4 shrink-0 text-[#526780]" />}
            />
            <Button
              type="button"
              variant="outline"
              aria-label="Swap departure and arrival airports"
              onClick={swapAirports}
              disabled={!from && !to}
              className="absolute right-7 top-1/2 z-10 size-10 -translate-y-1/2 rounded-full border-[#d8e2ee] bg-white p-0 text-[#165de2] shadow-sm sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
            >
              <ArrowLeftRight aria-hidden="true" className="size-4 max-sm:rotate-90" />
            </Button>
            <AirportCombobox
              key={`to-${airportInputVersion}`}
              id="flight-destination"
              label="To"
              selected={to}
              excludedAirport={from}
              airports={airports}
              invalid={error?.airport === "to"}
              onChange={(code) => {
                setTo(code);
                setError(undefined);
              }}
              fieldClassName={fieldClass}
              labelClassName={labelClass}
              icon={<PlaneLanding aria-hidden="true" className="size-4 shrink-0 text-[#526780]" />}
            />
          </div>
          <div className={trip === "round-trip" ? "grid min-w-0 gap-3 min-[380px]:grid-cols-2" : "grid min-w-0"}>
            <DateField
              id="flight-departure"
              label="Departure"
              value={departure}
              min={earliestDeparture}
              onChange={(date) => {
                setDeparture(date);
                if (returnDate && returnDate < date) setReturnDate("");
              }}
            />
            {trip === "round-trip" && (
              <DateField
                id="flight-return"
                label="Return"
                value={returnDate}
                min={earliestReturn}
                onChange={setReturnDate}
              />
            )}
          </div>
          <Button
            type="submit"
            disabled={airports.length === 0 || pending}
            className="h-14 w-full gap-2 rounded-xl bg-[#165de2] px-5 text-sm font-semibold text-white hover:bg-[#0e4dc5] disabled:opacity-70 lg:h-full lg:w-auto"
          >
            {pending ? (
              <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
            ) : (
              <Search aria-hidden="true" className="size-4" />
            )}
            {pending ? "Searching…" : "Search flights"}
          </Button>
        </div>
        {error && (
          <p id="flight-form-error" role="alert" className="mt-3 text-sm font-semibold text-red-800">{error.message}</p>
        )}
        {catalog.status === "loading" && (
          <p role="status" className="mt-3 text-sm text-[#425773]">Loading airports…</p>
        )}
        {(catalog.status === "error" || emptyCatalog) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#425773]">
            <p role="status">
              {emptyCatalog ? "No airports are currently available." : "We couldn’t load the airport list."}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-9 rounded-lg font-semibold text-[#165de2]"
              onClick={() => {
                setCatalog({ status: "loading" });
                setAttempt((current) => current + 1);
              }}
            >
              Try again
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
