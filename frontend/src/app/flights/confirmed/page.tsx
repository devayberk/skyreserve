import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, CircleAlert, PlaneTakeoff } from "lucide-react";
import { UnavailableAccount } from "@/components/auth/account-page";
import { formatBookingDateTime } from "@/components/bookings/booking-time";
import { Button } from "@/components/ui/button";
import { bookingPnrSchema, type BookingReservation } from "@/lib/booking-contract";
import { formatFlightPrice } from "@/lib/flights";
import { readBookingConfirmation } from "@/lib/server/booking";
import { getPageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "Booking confirmation | SkyReserve",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type ConfirmationQuery = {
  pnr?: string | string[];
  tripId?: string | string[];
  email?: string | string[];
};

function readLookup({ pnr, tripId }: ConfirmationQuery): { pnr: string } | { tripId: string } | undefined {
  const bookingReference = bookingPnrSchema.safeParse(pnr);
  if (tripId === undefined && bookingReference.success) return { pnr: bookingReference.data };
  if (pnr === undefined && typeof tripId === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(tripId)) {
    return { tripId };
  }
}

function ReservationCard({ reservation }: { reservation: BookingReservation }) {
  const { flight } = reservation;
  const details = `/bookings/${reservation.pnr}`;
  const label = reservation.tripLeg === "OUTBOUND" ? "Outbound flight" : reservation.tripLeg === "RETURN" ? "Return flight" : "Flight";

  return (
    <section aria-label={label} className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-[#f8fbff] p-5 sm:p-6">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-[#154497]"><PlaneTakeoff aria-hidden="true" className="size-4" /> {label}</p>
          <h2 className="mt-2 text-xl font-extrabold tracking-tight">
            {flight.departureAirport.iataCode} <span aria-hidden="true">→</span><span className="sr-only">to</span> {flight.arrivalAirport.iataCode}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {flight.airline.name} · {flight.flightNumber} · {reservation.cabin === "BUSINESS" ? "Business" : "Economy"}
          </p>
        </div>
        <dl className="space-y-1 rounded-xl border border-[#cedcf1] bg-white px-4 py-2 text-left">
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Booking reference (PNR)</dt>
            <dd className="font-mono text-xl font-bold tracking-[0.08em]">{reservation.pnr}</dd>
          </div>
          {reservation.status === "CANCELLED" && <div><dt className="sr-only">Status</dt><dd className="text-xs font-bold text-red-800">Cancelled</dd></div>}
        </dl>
      </header>
      <div className="space-y-5 p-5 sm:p-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Departure · {flight.departureAirport.iataCode} local time</dt>
            <dd className="mt-1 text-sm font-bold"><time dateTime={flight.departureAt}>{formatBookingDateTime(flight.departureAt, flight.departureAirport.timezone)}</time></dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Arrival · {flight.arrivalAirport.iataCode} local time</dt>
            <dd className="mt-1 text-sm font-bold"><time dateTime={flight.arrivalAt}>{formatBookingDateTime(flight.arrivalAt, flight.arrivalAirport.timezone)}</time></dd>
          </div>
        </dl>
        <div>
          <h3 className="mb-2 text-sm font-extrabold">Passengers and tickets</h3>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {reservation.passengers.map((passenger) => (
              <li key={passenger.seat.seatNumber} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_4rem_minmax(0,1fr)] sm:items-center sm:gap-4 sm:px-4">
                <p className="break-words text-sm font-bold">{passenger.firstName} {passenger.lastName}</p>
                <p className="text-sm"><span className="text-muted-foreground">Seat </span><strong>{passenger.seat.seatNumber}</strong></p>
                <p className="break-words text-sm">
                  <span className="text-muted-foreground">Ticket </span>
                  <strong>{passenger.ticket ? passenger.ticket.ticketNumber : "Not issued"}</strong>
                </p>
              </li>
            ))}
          </ul>
        </div>
        <dl className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <dt className="font-bold text-muted-foreground">Flight total</dt>
          <dd className="font-extrabold">{formatFlightPrice(reservation.totalPriceMinor, reservation.currency)}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href={details} prefetch={false}>Booking details</Link></Button>
          <Button asChild variant="outline"><Link href={`${details}/ticket`} prefetch={false}>View tickets</Link></Button>
        </div>
      </div>
    </section>
  );
}

function ConfirmationUnavailable({ title, description, retry }: { title: string; description: string; retry?: string }) {
  return (
    <main id="main-content" tabIndex={-1} className="site-container min-h-[65vh] py-12">
      <section className="mx-auto max-w-lg rounded-2xl border border-border bg-white p-6 sm:p-8">
        <CircleAlert aria-hidden="true" className="mb-4 size-8 text-primary" />
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {retry && <Button asChild><a href={retry}>Try again</a></Button>}
          <Button asChild variant={retry ? "outline" : "default"}><Link href="/flights/search">Search flights</Link></Button>
        </div>
      </section>
    </main>
  );
}

export default async function BookingConfirmedPage({ searchParams }: { searchParams: Promise<ConfirmationQuery> }) {
  const query = await searchParams;
  const lookup = readLookup(query);
  if (!lookup) {
    return <ConfirmationUnavailable title="Reservation reference needed" description="Open the confirmation link from your completed reservation." />;
  }

  const canonical = new URLSearchParams(lookup);
  const emailFailed = query.email === "failed" || query.email === "unavailable";
  if (emailFailed) canonical.set("email", "failed");
  const current = `/flights/confirmed?${canonical}`;
  const login = `/login?${new URLSearchParams({ next: current })}`;
  const session = await getPageSession();
  if (session.status === "anonymous") redirect(login);
  if (session.status === "refresh-required" || session.status === "unavailable") {
    return <UnavailableAccount path={current} restoring={session.status === "refresh-required"} />;
  }

  const result = await readBookingConfirmation(lookup);
  if (!result.ok) {
    if (result.status === 401) redirect(login);
    if (result.status >= 500) {
      return <ConfirmationUnavailable title="Reservation temporarily unavailable" description="Try retrieving your reservation again in a moment." retry={current} />;
    }
    return <ConfirmationUnavailable title="Reservation unavailable" description="Check your confirmation link and make sure you are signed in to the account used to book." />;
  }

  const { confirmation } = result;
  const confirmed = confirmation.reservations.every(({ status }) => status === "CONFIRMED");

  return (
    <main id="main-content" tabIndex={-1} className="site-container min-h-[65vh] max-w-4xl space-y-6 py-8 sm:py-12">
      <header className="rounded-2xl border border-[#bcd4f2] bg-[#e9f3ff] p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <BadgeCheck aria-hidden="true" className="mt-0.5 size-8 shrink-0 text-[#154497]" />
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">{confirmed ? "Booking confirmed" : "Reservation details"}</h1>
            <p className="mt-2 text-sm leading-6 text-[#173d71]">This is a SkyReserve demo reservation. No payment was collected.</p>
          </div>
        </div>
        {confirmed && emailFailed && (
          <p role="status" className="mt-4 rounded-xl border border-[#bcd4f2] bg-white p-3 text-sm text-[#173d71]">
            We couldn’t send the confirmation email. Your reservation is confirmed and its details are available below.
          </p>
        )}
      </header>

      {confirmation.reservations.map((reservation) => <ReservationCard key={reservation.pnr} reservation={reservation} />)}

      <section aria-label="Reservation total" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white p-5">
        <div>
          <h2 className="font-extrabold">Total reservation value</h2>
          <p className="text-sm text-muted-foreground">{confirmation.reservations.length === 2 ? "Both flights included" : "All passengers included"}</p>
        </div>
        <strong className="break-words text-2xl tracking-tight">{formatFlightPrice(confirmation.totalPriceMinor, confirmation.currency)}</strong>
      </section>

      <Button asChild variant="outline"><Link href="/flights/search">Search more flights</Link></Button>
    </main>
  );
}
