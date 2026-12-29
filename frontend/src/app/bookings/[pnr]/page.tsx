import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Ticket, UsersRound } from "lucide-react";
import { UnavailableAccount } from "@/components/auth/account-page";
import { CancelBooking } from "@/components/bookings/cancel-booking";
import { formatBookingDateTime } from "@/components/bookings/booking-time";
import { BookingsHeader, BookingsIssue, formatReservationDate, reservationLegLabel, ReservationRoute, ReservationStatus } from "@/components/bookings/reservation-ui";
import { Button } from "@/components/ui/button";
import { bookingPnrSchema, canCancelReservation, type BookingReservation } from "@/lib/booking-contract";
import { formatFlightPrice } from "@/lib/flights";
import { readBookingDetail } from "@/lib/server/booking";
import { getPageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "Booking details | SkyReserve",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

function FlightTime({ label, value, airport }: {
  label: string;
  value: string;
  airport: BookingReservation["flight"]["departureAirport"];
}) {
  return (
    <div>
      <dt className="text-xs font-bold text-muted-foreground">{label} · local time</dt>
      <dd className="mt-1 text-sm leading-6">
        <span className="block font-extrabold">{airport.name} ({airport.iataCode})</span>
        <time dateTime={value} className="block">{formatBookingDateTime(value, airport.timezone)}</time>
      </dd>
    </div>
  );
}

function RelatedFlights({ reservation, related }: { reservation: BookingReservation; related: BookingReservation[] }) {
  if (!related.length) return null;
  const legs = [reservation, ...related].sort((a, b) => Date.parse(a.flight.departureAt) - Date.parse(b.flight.departureAt));

  return (
    <section aria-labelledby="related-bookings" className="overflow-hidden rounded-2xl border border-border bg-white">
      <div className="space-y-1 border-b border-border bg-[#f4f8fd] p-4 sm:px-6">
        <h2 id="related-bookings" className="text-lg font-extrabold tracking-tight">Round-trip flights</h2>
        <p className="text-sm text-muted-foreground">Each flight has its own booking reference and cancellation.</p>
      </div>
      <ul className="divide-y divide-border">
        {legs.map((leg) => (
          <li key={leg.pnr} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
            <div className="space-y-1">
              <p className="text-xs font-bold text-muted-foreground">{reservationLegLabel(leg)}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-sm font-bold">
                <ReservationRoute reservation={leg} /> · {leg.flight.flightNumber}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <ReservationStatus reservation={leg} />
              {leg.pnr === reservation.pnr ? (
                <span className="font-mono text-sm font-bold" aria-current="page">{leg.pnr}</span>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/bookings/${leg.pnr}`} prefetch={false}>View {leg.pnr}</Link>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function BookingDetailPage({ params }: { params: Promise<{ pnr: string }> }) {
  const parsed = bookingPnrSchema.safeParse((await params).pnr.trim().toUpperCase());
  if (!parsed.success) return <BookingsIssue title="Reservation unavailable" description="Check your booking reference or open a reservation from My Bookings." />;
  const path = `/bookings/${parsed.data}`;
  const login = `/login?${new URLSearchParams({ next: path })}`;
  const session = await getPageSession();
  if (session.status === "anonymous") redirect(login);
  if (session.status !== "authenticated") {
    return <UnavailableAccount path={path} restoring={session.status === "refresh-required"} />;
  }

  const result = await readBookingDetail(parsed.data);
  if (!result.ok) {
    if (result.status === 401) redirect(login);
    if (result.status >= 500) return <BookingsIssue title="Reservation temporarily unavailable" description="We couldn’t load this reservation. Try again in a moment." retryHref={path} />;
    return <BookingsIssue title="Reservation unavailable" description="Check the booking reference and make sure you are signed in to the account used to book." />;
  }

  const { reservation, related } = result;
  const { flight } = reservation;
  return (
    <main id="main-content" tabIndex={-1} className="min-h-[65vh]">
      <BookingsHeader title="Booking details" showBackLink />
      <div className="site-container grid items-start gap-5 py-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-7">
        <div className="min-w-0 space-y-5">
          <section aria-labelledby="booked-flight" className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
            <header className="flex flex-wrap justify-between gap-3 border-b border-border bg-[#f4f8fd] p-4 sm:p-6">
              <div>
                <p className="text-xs font-bold text-muted-foreground">{reservationLegLabel(reservation)}</p>
                <h2 id="booked-flight" className="mt-1 text-2xl font-extrabold tracking-tight"><ReservationRoute reservation={reservation} /></h2>
                <p className="mt-1 text-sm font-semibold">{flight.airline.name} · {flight.flightNumber}</p>
              </div>
              <ReservationStatus reservation={reservation} />
            </header>
            <dl className="grid gap-5 p-4 sm:grid-cols-2 sm:p-6">
              <FlightTime label="Departure" value={flight.departureAt} airport={flight.departureAirport} />
              <FlightTime label="Arrival" value={flight.arrivalAt} airport={flight.arrivalAirport} />
            </dl>
          </section>
          <section aria-labelledby="booking-passengers" className="rounded-2xl border border-border bg-white p-4 sm:p-6">
            <h2 id="booking-passengers" className="mb-3 flex items-center gap-2 text-lg font-extrabold tracking-tight">
              <UsersRound aria-hidden="true" className="size-5 text-primary" /> Passengers and seats
            </h2>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {reservation.passengers.map((person) => (
                <li key={person.seat.seatNumber} className="grid gap-2 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-4">
                  <span className="break-words font-extrabold">{person.firstName} {person.lastName}</span>
                  <span>Seat <strong>{person.seat.seatNumber}</strong></span>
                </li>
              ))}
            </ul>
          </section>
          <RelatedFlights reservation={reservation} related={related} />
        </div>
        <div className="min-w-0 space-y-5">
          <section aria-labelledby="booking-summary" className="rounded-2xl border border-border bg-white p-5 sm:p-6">
            <h2 id="booking-summary" className="text-lg font-extrabold tracking-tight">Reservation summary</h2>
            <dl className="my-4 space-y-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <dt className="font-bold text-muted-foreground">Booking reference (PNR)</dt>
                <dd className="font-mono text-base font-extrabold tracking-wider">{reservation.pnr}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <dt className="font-bold text-muted-foreground">Cabin</dt>
                <dd className="font-extrabold">{reservation.cabin === "BUSINESS" ? "Business" : "Economy"}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <dt className="font-bold text-muted-foreground">Demo reservation value</dt>
                <dd className="font-extrabold">{formatFlightPrice(reservation.totalPriceMinor, reservation.currency)}</dd>
              </div>
              {reservation.cancelledAt && (
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                  <dt className="font-bold text-muted-foreground">Cancelled on</dt>
                  <dd className="font-extrabold"><time dateTime={reservation.cancelledAt}>{formatReservationDate(reservation.cancelledAt, flight.departureAirport.timezone)}</time></dd>
                </div>
              )}
            </dl>
            <Button asChild className="w-full">
              <Link href={`${path}/ticket`} prefetch={false}><Ticket aria-hidden="true" /> View e-ticket</Link>
            </Button>
          </section>
          <CancelBooking pnr={reservation.pnr} roundTrip={Boolean(reservation.roundTripId)}
            canCancel={canCancelReservation(reservation)} cancelled={reservation.status === "CANCELLED"} loginHref={login} />
        </div>
      </div>
    </main>
  );
}
