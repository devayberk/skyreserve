"use client";

import Link from "next/link";
import { CalendarDays, Search, TicketsPlane } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { BookingReservation } from "@/lib/booking-contract";
import { formatFlightPrice } from "@/lib/flights";
import { Button } from "@/components/ui/button";
import { formatBookingDateTime } from "./booking-time";
import { reservationLegLabel, ReservationRoute, ReservationStatus } from "./reservation-ui";

type BookingCategory = "upcoming" | "past" | "cancelled";

const categories: { key: BookingCategory; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "cancelled", label: "Cancelled" },
];

function categoryFor(reservation: BookingReservation, now: number): BookingCategory {
  if (reservation.status === "CANCELLED") return "cancelled";
  return Date.parse(reservation.flight.departureAt) > now ? "upcoming" : "past";
}

function createGroups(reservations: BookingReservation[]) {
  const groups = new Map<string, BookingReservation[]>();

  for (const reservation of reservations) {
    const key = reservation.roundTripId ?? reservation.pnr;
    const existing = groups.get(key);
    if (existing) existing.push(reservation);
    else groups.set(key, [reservation]);
  }

  return [...groups.entries()].map(([key, legs]) => ({
    key,
    legs: legs.sort((a, b) => Date.parse(a.flight.departureAt) - Date.parse(b.flight.departureAt)),
  }));
}

function matchesSearch(booking: BookingReservation, query: string) {
  return !query
    || booking.pnr.includes(query)
    || booking.flight.flightNumber.replace(/\s+/g, "").toUpperCase().includes(query);
}

function BookingLeg({ reservation, category }: { reservation: BookingReservation; category: BookingCategory }) {
  const { flight, currency, totalPriceMinor } = reservation;
  const href = `/bookings/${reservation.pnr}`;
  return (
    <li className="grid min-w-0 gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6 sm:py-5">
      <div className="min-w-0 space-y-2">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-muted-foreground">
          <span>{reservationLegLabel(reservation)}</span>
          <ReservationStatus reservation={reservation} />
          {category === "past" && <span>Past flight</span>}
        </p>
        <p className="text-xl font-extrabold tracking-tight"><ReservationRoute reservation={reservation} /></p>
        <p className="text-sm font-semibold">{flight.airline.name} · {flight.flightNumber}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
          <time dateTime={flight.departureAt}>
            {formatBookingDateTime(flight.departureAt, flight.departureAirport.timezone)} local time
          </time>
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
        <div className="space-y-0.5 sm:text-right">
          <p className="text-xs font-bold text-muted-foreground">PNR <strong className="font-mono text-sm tracking-wider text-foreground">{reservation.pnr}</strong></p>
          <p className="text-sm font-extrabold">{formatFlightPrice(totalPriceMinor, currency)}</p>
        </div>
        <Button asChild variant="outline">
          <Link href={href} prefetch={false}>
            View booking <span className="sr-only">{reservation.pnr}</span>
          </Link>
        </Button>
      </div>
    </li>
  );
}

function ListEmpty({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-white p-6 text-center sm:p-9">
      <TicketsPlane aria-hidden="true" className="mx-auto mb-3 size-8 text-primary" />
      <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}

export function BookingList({ reservations, now }: { reservations: BookingReservation[]; now: number }) {
  const [category, setCategory] = useState<BookingCategory>("upcoming");
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().replace(/\s+/g, "").toUpperCase();
  const groups = createGroups(reservations);
  const matches = groups.filter(({ legs }) => legs.some((leg) => matchesSearch(leg, normalizedQuery)));
  const sections = categories.map((item) => ({
    ...item,
    groups: matches.filter(({ legs }) => legs.some((leg) => categoryFor(leg, now) === item.key)),
  }));
  const selected = sections.find((item) => item.key === category);

  if (!reservations.length) {
    return <ListEmpty title="No bookings yet" message="Your demo reservations will appear here after you book a flight."
      action={<Button asChild><Link href="/flights/search">Search flights</Link></Button>} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-white p-4 lg:flex-row lg:items-end lg:justify-between">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Booking status</legend>
          {sections.map(({ key, label, groups: items }) => (
            <button type="button" key={key} aria-pressed={category === key} onClick={() => setCategory(key)}
              className={cn(
                "inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                category === key ? "border-primary bg-primary text-white" : "border-border text-foreground hover:bg-[#edf5ff]",
              )}>
              {label} <span className="rounded bg-black/10 px-1.5 py-0.5 text-xs tabular-nums">{items.length}</span>
            </button>
          ))}
        </fieldset>
        <div className="w-full lg:max-w-sm">
          <label htmlFor="booking-query" className="mb-1 block text-sm font-bold">Search by PNR or flight number</label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
            <input id="booking-query" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              autoComplete="off" placeholder="e.g. ABC123 or TK1985"
              className="h-10 w-full rounded-lg border border-border bg-white pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">{selected?.groups.length ?? 0} {category} bookings</p>
      {selected?.groups.length ? (
        <div className="space-y-4">
          {selected.groups.map(({ key, legs }) => (
            <section key={key} aria-label={legs[0].roundTripId ? "Round-trip booking" : "One-way booking"} className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
              {legs[0].roundTripId && <h2 className="border-b border-border bg-[#f4f8fd] px-4 py-3 text-sm font-extrabold sm:px-6">Round trip</h2>}
              <ul className="divide-y divide-border">{legs.map((leg) => <BookingLeg key={leg.pnr} reservation={leg} category={categoryFor(leg, now)} />)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <ListEmpty
          title={normalizedQuery ? "No matching bookings" : `No ${category} bookings`}
          message={normalizedQuery ? "Try a different reference, flight number, or booking status." : "Choose another status to view the rest of your bookings."}
          action={normalizedQuery && <Button variant="outline" onClick={() => setQuery("")}>Clear search</Button>}
        />
      )}
    </div>
  );
}
