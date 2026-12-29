import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { FlightSearch } from "@/components/flight-search";
import { FlightResults } from "@/components/flights/flight-results";
import { buildFlightSearchParams, parseFlightCriteria } from "@/lib/flights";
import { searchFlightOptions } from "@/lib/server/flight-search";
import { FlightPageHeader, FlightResultsSkeleton } from "../flight-page-ui";
import { flightPageQuery, type FlightPageSearchParams } from "../flight-query";
import { FlightSearchRetry } from "./flight-search-retry";

export const metadata: Metadata = { title: "Flight results | SkyReserve" };

async function SearchResults({ query }: { query: URLSearchParams }) {
  const search = await searchFlightOptions(query);

  if (!search.ok) {
    return (
      <section aria-labelledby="search-feedback-title" className="rounded-2xl border border-border bg-white p-6 sm:p-8">
        <SearchX aria-hidden="true" className="mb-4 size-7 text-primary" />
        <h2 id="search-feedback-title" className="text-xl font-extrabold tracking-tight">
          {search.status === 400 ? "Check your search" : "Flights temporarily unavailable"}
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{search.message}</p>
        <div className="mt-4">
          {search.status === 400
            ? <a href="#flight-search" className="inline-flex min-h-10 items-center rounded-md text-sm font-bold text-primary hover:underline">Edit search</a>
            : <FlightSearchRetry />}
        </div>
      </section>
    );
  }

  const sort = query.get("sort");
  const priceLimit = Number(query.get("maxPriceMinor"));
  const maxPriceMinor = search.criteria.trip === "one-way" && Number.isInteger(priceLimit) && priceLimit > 0
    ? priceLimit
    : undefined;

  return (
    <FlightResults
      key={query.toString()}
      options={search.options}
      criteria={search.criteria}
      sort={sort === "price" || sort === "departure" ? sort : undefined}
      maxPriceMinor={maxPriceMinor}
    />
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<FlightPageSearchParams> }) {
  const query = flightPageQuery(await searchParams);
  const parsed = parseFlightCriteria(query);
  const criteria = parsed.ok ? parsed.criteria : undefined;

  return (
    <main id="main-content" tabIndex={-1} className="min-h-[65vh]">
      <FlightPageHeader title={criteria ? `Flights from ${criteria.from} to ${criteria.to}` : "Find flights"} criteria={criteria} />
      <div className="site-container space-y-6 py-6 sm:space-y-8 sm:py-8">
        <FlightSearch key={criteria ? buildFlightSearchParams(criteria).toString() : "new"} initialCriteria={criteria} />
        {query.size > 0 ? (
          <Suspense key={query.toString()} fallback={<FlightResultsSkeleton />}>
            <SearchResults query={query} />
          </Suspense>
        ) : (
          <p className="rounded-2xl border border-border bg-white px-5 py-4 text-sm text-muted-foreground">
            Choose your route and dates to see available flights.
          </p>
        )}
      </div>
    </main>
  );
}
