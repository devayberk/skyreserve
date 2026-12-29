"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, SearchX, SlidersHorizontal } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FlightOptionCard } from "./flight-option-card";
import {
  buildFlightSearchParams,
  getCurrencyMinorUnitFactor,
  type Cabin,
  type FlightCriteria,
  type FlightOption,
} from "@/lib/flights";

type BackendSort = "price" | "departure";

type Props = {
  criteria: FlightCriteria;
  options: FlightOption[];
  sort?: BackendSort;
  maxPriceMinor?: number;
};

const fieldClass = "h-10 w-full min-w-0 rounded-lg border border-border bg-white px-2.5 text-sm text-foreground";
const sortLabels = {
  departure: "Earliest departure",
  price: "Lowest price",
  duration: "Shortest duration",
};
const departureWindows = {
  morning: { label: "Morning (06:00–11:59)", from: 6, to: 12 },
  afternoon: { label: "Afternoon (12:00–17:59)", from: 12, to: 18 },
  evening: { label: "Evening (18:00–23:59)", from: 18, to: 24 },
  night: { label: "Night (00:00–05:59)", from: 0, to: 6 },
};

function getDepartureHour(option: FlightOption) {
  return Number(new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit", hourCycle: "h23", timeZone: option.outbound.departureAirport.timezone,
  }).format(new Date(option.outbound.departureAt)));
}

function getDuration(option: FlightOption) {
  return option.outbound.durationMinutes + (option.returnFlight?.durationMinutes ?? 0);
}

function readAmount(value: string | null) {
  const amount = Number(value);
  return value !== null && /^\d+$/.test(value) && Number.isSafeInteger(amount) ? amount : undefined;
}

function parseAmount(value: string, factor: number) {
  if (!value) return undefined;
  const decimals = String(factor).length - 1;
  if (!/^\d+(?:\.\d+)?$/.test(value)) return Number.NaN;
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > decimals) return Number.NaN;
  const amount = Number(whole + fraction.padEnd(decimals, "0"));
  return Number.isSafeInteger(amount) ? amount : Number.NaN;
}

function PriceRange({ currencies, currency, min, max, onApply }: {
  currencies: string[];
  currency: string;
  min?: number;
  max?: number;
  onApply: (currency: string, min?: number, max?: number) => void;
}) {
  const [draftCurrency, setDraftCurrency] = useState(currency);
  const initialFactor = getCurrencyMinorUnitFactor(currency);
  const [draftMin, setDraftMin] = useState(min === undefined ? "" : String(min / initialFactor));
  const [draftMax, setDraftMax] = useState(max === undefined ? "" : String(max / initialFactor));
  const [error, setError] = useState("");
  const factor = getCurrencyMinorUnitFactor(draftCurrency);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextMin = parseAmount(draftMin, factor);
    const nextMax = parseAmount(draftMax, factor);
    if (
      Number.isNaN(nextMin) || Number.isNaN(nextMax)
      || (nextMin !== undefined && nextMax !== undefined && nextMax < nextMin)
    ) {
      setError("Enter a valid price range with a maximum at or above the minimum.");
      return;
    }
    setError("");
    onApply(draftCurrency, nextMin, nextMax);
  }

  return (
    <form onSubmit={apply} className="space-y-2.5" aria-label="Price range">
      <p className="text-sm font-extrabold">Total price <span className="font-semibold text-muted-foreground">({draftCurrency})</span></p>
      {currencies.length > 1 && (
        <label className="block space-y-1.5 text-xs font-semibold text-muted-foreground">
          <span>Currency</span>
          <select className={fieldClass} value={draftCurrency} onChange={(event) => {
            setDraftCurrency(event.target.value);
            setDraftMin("");
            setDraftMax("");
            setError("");
          }}>
            {currencies.map((code) => <option key={code}>{code}</option>)}
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0 space-y-1.5 text-xs font-semibold text-muted-foreground">
          <span>Min price</span>
          <input type="number" min="0" step={1 / factor} placeholder="Any" className={fieldClass} value={draftMin} onChange={(event) => setDraftMin(event.target.value)} />
        </label>
        <label className="min-w-0 space-y-1.5 text-xs font-semibold text-muted-foreground">
          <span>Max price</span>
          <input type="number" min="0" step={1 / factor} placeholder="Any" className={fieldClass} value={draftMax} onChange={(event) => setDraftMax(event.target.value)} />
        </label>
      </div>
      {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      <Button type="submit" variant="outline" size="sm" className="w-full bg-white">Apply price range</Button>
    </form>
  );
}

export function FlightResults({ criteria, options, sort, maxPriceMinor }: Props) {
  const router = useRouter();
  const query = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const airlineFilters = new Set(query.getAll("airline").filter((code) => /^[A-Z0-9]{2}$/.test(code)));
  const departure = query.get("departTime");
  const departureWindow = departure && Object.hasOwn(departureWindows, departure)
    ? departureWindows[departure as keyof typeof departureWindows]
    : undefined;
  const requestedSeats = readAmount(query.get("minSeats"));
  const seatFilter = requestedSeats !== undefined && requestedSeats <= 2_147_483_647
    ? Math.max(criteria.passengers, requestedSeats) : criteria.passengers;
  const minPrice = readAmount(query.get("priceMin"));
  const maxPrice = readAmount(query.get("priceMax"));
  const priceFilter = minPrice !== undefined || maxPrice !== undefined;
  const requestedCurrency = query.get("filterCurrency");
  const currencyFilter = requestedCurrency && /^[A-Z]{3}$/.test(requestedCurrency) ? requestedCurrency : undefined;
  const defaultCabin = query.get("baseCabin") === "BUSINESS"
    ? "BUSINESS" : query.get("baseCabin") === "ECONOMY" ? "ECONOMY" : criteria.cabin;
  const order = query.get("order") === "duration" ? "duration" : sort ?? "departure";
  const filtersActive = airlineFilters.size > 0 || Boolean(departureWindow) || seatFilter > criteria.passengers
    || priceFilter || maxPriceMinor !== undefined || criteria.cabin !== defaultCabin;

  const airlines = new Map<string, string>();
  const optionCurrencies = new Set<string>();
  let seatMaximum = Math.max(criteria.passengers, seatFilter);
  for (const option of options) {
    for (const leg of option.returnFlight ? [option.outbound, option.returnFlight] : [option.outbound]) {
      airlines.set(leg.airlineCode, leg.airlineName);
      seatMaximum = Math.max(seatMaximum, leg.availableSeats);
    }
    optionCurrencies.add(option.currency);
  }
  const currencies = Array.from(optionCurrencies).sort();
  if (currencyFilter && !optionCurrencies.has(currencyFilter)) {
    currencies.push(currencyFilter);
  }
  const priceCurrency = currencies.find((currency) => currency === currencyFilter) ?? currencies[0];

  const results = options.filter((option) => {
    if (airlineFilters.size && (
      !airlineFilters.has(option.outbound.airlineCode)
      || (option.returnFlight && !airlineFilters.has(option.returnFlight.airlineCode))
    )) return false;
    if (departureWindow) {
      const hour = getDepartureHour(option);
      if (hour < departureWindow.from || hour >= departureWindow.to) return false;
    }
    if (option.outbound.availableSeats < seatFilter || (option.returnFlight && option.returnFlight.availableSeats < seatFilter)) return false;
    return !priceFilter || (option.currency === priceCurrency
      && (minPrice === undefined || minPrice <= option.totalPriceMinor)
      && (maxPrice === undefined || option.totalPriceMinor <= maxPrice));
  });
  if (order === "duration") results.sort((first, second) => getDuration(first) - getDuration(second));
  if (order === "price" && optionCurrencies.size > 1) {
    results.sort((first, second) => first.currency.localeCompare(second.currency) || first.totalPriceMinor - second.totalPriceMinor);
  }

  function updateParams(edit: (next: URLSearchParams) => void, searchBackend = false) {
    const next = new URLSearchParams(window.location.search);
    edit(next);
    const path = `/flights/search?${next.toString()}`;
    if (searchBackend) {
      startTransition(() => router.replace(path, { scroll: false }));
    } else {
      window.history.replaceState(null, "", path);
    }
  }

  function toggleAirline(code: string) {
    updateParams((params) => {
      if (params.getAll("airline").includes(code)) params.delete("airline", code);
      else params.append("airline", code);
    });
  }

  function changeCabin(cabin: Cabin) {
    updateParams((params) => {
      params.set("cabin", cabin);
      if (cabin === defaultCabin) params.delete("baseCabin");
      else params.set("baseCabin", defaultCabin);
    }, true);
  }

  function changeSort(value: string) {
    const nextSort = value === "price" ? "price" : "departure";
    updateParams((params) => {
      params.set("sort", nextSort);
      if (value === "duration") params.set("order", "duration");
      else params.delete("order");
    }, nextSort !== (sort ?? "departure"));
  }

  function changePrice(currency: string, min?: number, max?: number) {
    const cap = max === undefined ? undefined : Math.floor(max / criteria.passengers);
    const useBackendCap = criteria.trip === "one-way" && currencies.length === 1
      && cap !== undefined && cap > 0 && cap <= 2_000_000_000;
    updateParams((params) => {
      if (min === undefined) params.delete("priceMin"); else params.set("priceMin", String(min));
      if (max === undefined) params.delete("priceMax"); else params.set("priceMax", String(max));
      if (min === undefined && max === undefined) params.delete("filterCurrency"); else params.set("filterCurrency", currency);
      if (useBackendCap) params.set("maxPriceMinor", String(cap)); else params.delete("maxPriceMinor");
    }, (useBackendCap ? cap : undefined) !== maxPriceMinor);
  }

  function clearFilters() {
    updateParams((params) => {
      for (const key of ["airline", "departTime", "minSeats", "priceMin", "priceMax", "filterCurrency", "maxPriceMinor", "baseCabin"]) {
        params.delete(key);
      }
      params.set("cabin", defaultCabin);
    }, criteria.cabin !== defaultCabin || maxPriceMinor !== undefined);
  }

  function selectionHref(option: FlightOption) {
    const params = buildFlightSearchParams(criteria);
    if (sort) params.set("sort", sort);
    if (maxPriceMinor !== undefined) params.set("maxPriceMinor", String(maxPriceMinor));
    for (const airline of airlineFilters) params.append("airline", airline);
    if (departureWindow && departure) params.set("departTime", departure);
    if (seatFilter > criteria.passengers) params.set("minSeats", String(seatFilter));
    if (minPrice !== undefined) params.set("priceMin", String(minPrice));
    if (maxPrice !== undefined) params.set("priceMax", String(maxPrice));
    if (priceFilter && priceCurrency) params.set("filterCurrency", priceCurrency);
    if (criteria.cabin !== defaultCabin) params.set("baseCabin", defaultCabin);
    if (order === "duration") params.set("order", "duration");
    params.set("outboundId", option.outbound.id);
    if (option.returnFlight) params.set("returnId", option.returnFlight.id);
    return `/flights/selection?${params.toString()}`;
  }

  const allAirlineCodes = new Set([...airlines.keys(), ...airlineFilters]);
  const seatOptions = [...new Set([criteria.passengers, seatFilter, 2, 4, 6, 9, 15, 30, 50, 100])]
    .filter((seats) => seats >= criteria.passengers && seats <= seatMaximum)
    .sort((first, second) => first - second);

  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[16.5rem_minmax(0,1fr)] lg:gap-7">
      <Button type="button" variant="outline" aria-expanded={filtersOpen} aria-controls="flight-filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
        className="h-11 justify-between bg-white lg:hidden">
        <span className="flex items-center gap-2"><SlidersHorizontal aria-hidden="true" /> Filters</span>
        <ChevronDown aria-hidden="true" className={filtersOpen ? "rotate-180" : undefined} />
      </Button>
      <aside id="flight-filters" aria-label="Flight filters"
        className={`rounded-2xl border border-border bg-white p-4 lg:sticky lg:top-4 lg:block lg:p-5 ${filtersOpen ? "block" : "hidden"}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">Filters</h2>
          <Button type="button" variant="link" className="h-auto p-0" onClick={clearFilters} disabled={!filtersActive}>Clear filters</Button>
        </div>
        <div className="mt-4 space-y-4 divide-y divide-border [&>*]:pt-4">
          {allAirlineCodes.size > 0 && (
            <fieldset className="space-y-2.5 border-t border-border" aria-label="Airline">
              <p className="text-sm font-extrabold">Airline</p>
              {Array.from(allAirlineCodes).sort((a, b) => (airlines.get(a) ?? a).localeCompare(airlines.get(b) ?? b)).map((code) => (
                <label key={code} className="flex min-h-8 items-center gap-2.5 text-sm">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={airlineFilters.has(code)} onChange={() => toggleAirline(code)} />
                  <span>{airlines.get(code) ?? code}</span>
                </label>
              ))}
            </fieldset>
          )}
          {priceCurrency && (
            <PriceRange key={`${priceCurrency}-${minPrice}-${maxPrice}`} currencies={currencies} currency={priceCurrency}
              min={minPrice} max={maxPrice} onApply={changePrice} />
          )}
          <label className="block space-y-2 text-sm">
            <span className="block font-extrabold">{criteria.trip === "round-trip" ? "Outbound departure time" : "Departure time"}</span>
            <select className={fieldClass} value={departureWindow ? departure ?? "" : ""} onChange={(event) => {
              const value = event.target.value;
              updateParams((params) => { if (value) params.set("departTime", value); else params.delete("departTime"); });
            }}>
              <option value="">Any time</option>
              {Object.entries(departureWindows).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}
            </select>
          </label>
          <label className="block space-y-2 text-sm">
            <span className="block font-extrabold">Cabin class</span>
            <select className={fieldClass} value={criteria.cabin} onChange={(event) => changeCabin(event.target.value as Cabin)}>
              <option value="ECONOMY">Economy</option>
              <option value="BUSINESS">Business</option>
            </select>
          </label>
          <label className="block space-y-2 text-sm">
            <span className="block font-extrabold">Available seats</span>
            <select className={fieldClass} value={Math.max(seatFilter, criteria.passengers)} onChange={(event) => {
              const value = event.target.value;
              updateParams((params) => {
                if (Number(value) === criteria.passengers) params.delete("minSeats");
                else params.set("minSeats", value);
              });
            }}>
              {seatOptions.map((seats) => <option key={seats} value={seats}>
                {seats === criteria.passengers ? "Enough for my party" : `At least ${seats} seats`}
              </option>)}
            </select>
          </label>
        </div>
      </aside>
      <section aria-labelledby="flight-options" aria-busy={pending} className="min-w-0">
        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <h2 id="flight-options" className="text-xl font-extrabold tracking-tight">Flight options</h2>
            <p role="status" className="mt-0.5 text-xs text-muted-foreground">
              {pending ? "Updating flights…" : `${results.length} ${results.length === 1 ? "option" : "options"} · All times local`}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="font-semibold whitespace-nowrap text-muted-foreground">Sort by</span>
            <select className={`${fieldClass} w-auto`} value={order} onChange={(event) => changeSort(event.target.value)}>
              {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {results.length ? (
          <ul className="space-y-3.5">
            {results.map((option) => (
              <li key={`${option.outbound.id}-${option.returnFlight?.id ?? ""}`}>
                <FlightOptionCard option={option} selectionHref={selectionHref(option)} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-border bg-white px-5 py-10 text-center sm:py-14">
            <span className="mx-auto inline-flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
              <SearchX className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-3 text-lg font-extrabold">{filtersActive ? "No flights match your filters" : "No flights found"}</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              {filtersActive ? "Clear your filters to see more options." : "Try another date or change your airports."}
            </p>
            {filtersActive ? (
              <Button type="button" variant="outline" className="mt-4 bg-white" onClick={clearFilters}>Clear filters</Button>
            ) : (
              <Button asChild variant="outline" className="mt-4 bg-white"><a href="#flight-search">Edit search</a></Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
