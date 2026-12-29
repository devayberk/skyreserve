import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CircleAlert, PlaneTakeoff } from "lucide-react";
import { UnavailableAccount } from "@/components/auth/account-page";
import { formatBookingDateTime } from "@/components/bookings/booking-time";
import { PrintTicketsButton } from "@/components/bookings/print-tickets-button";
import { Button } from "@/components/ui/button";
import { bookingPnrSchema, type BookingReservation } from "@/lib/booking-contract";
import { readBookingConfirmation } from "@/lib/server/booking";
import { getPageSession } from "@/lib/server/page-auth";
import styles from "./ticket.module.css";

export const metadata: Metadata = {
  title: "Demo tickets | SkyReserve",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

function TicketCard({
  reservation,
  passenger,
  index,
}: {
  reservation: BookingReservation;
  passenger: BookingReservation["passengers"][number];
  index: number;
}) {
  const { flight, pnr, cabin, status } = reservation;
  const cancelled = status === "CANCELLED";
  const title = `passenger-ticket-${index + 1}`;

  return (
    <article aria-labelledby={title} className={`${styles.ticket} overflow-hidden rounded-2xl border border-border bg-white shadow-sm`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#eef5ff] px-5 py-3 text-sm text-[#153f82] sm:px-6">
        <p className="inline-flex items-center gap-2 font-extrabold"><PlaneTakeoff aria-hidden="true" className="size-4 shrink-0" /> SkyReserve</p>
        <p className="font-extrabold">Demo Ticket — Not valid for travel</p>
      </div>
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={title} className="break-words text-xl font-extrabold tracking-tight">{passenger.firstName} {passenger.lastName}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{flight.airline.name} · {flight.flightNumber}</p>
          </div>
          <div className={`rounded-full border px-3 py-1 text-xs font-bold ${cancelled ? "border-[#f1c2c2] bg-[#fff1f1] text-[#8c2222]" : "border-[#cce2d8] bg-[#eef9f3] text-[#1d6146]"}`}>
            {cancelled ? "Cancelled" : "Confirmed"}
          </div>
        </div>

        <dl className="grid gap-4 rounded-xl border border-border bg-[#f8fbff] p-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Departure · {flight.departureAirport.iataCode} local time</dt>
            <dd className="mt-1 text-sm font-bold"><time dateTime={flight.departureAt}>{formatBookingDateTime(flight.departureAt, flight.departureAirport.timezone)}</time></dd>
            <dd className="mt-0.5 text-xs text-muted-foreground">{flight.departureAirport.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Arrival · {flight.arrivalAirport.iataCode} local time</dt>
            <dd className="mt-1 text-sm font-bold"><time dateTime={flight.arrivalAt}>{formatBookingDateTime(flight.arrivalAt, flight.arrivalAirport.timezone)}</time></dd>
            <dd className="mt-0.5 text-xs text-muted-foreground">{flight.arrivalAirport.name}</dd>
          </div>
        </dl>

        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-[minmax(0,1.5fr)_1fr_1fr_1fr]">
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <dt className="text-xs font-bold text-muted-foreground">Ticket number</dt>
            <dd className="mt-1 break-words text-sm font-bold">{passenger.ticket?.ticketNumber ?? "No ticket number on record"}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Booking reference (PNR)</dt>
            <dd className="mt-1 text-sm font-bold">{pnr}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Cabin</dt>
            <dd className="mt-1 text-sm font-bold">{cabin === "BUSINESS" ? "Business" : "Economy"}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted-foreground">Seat</dt>
            <dd className="mt-1 text-sm font-bold">{passenger.seat.seatNumber}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}

export default async function TicketPage({ params }: { params: Promise<{ pnr: string }> }) {
  const { pnr: reference } = await params;
  const parsed = bookingPnrSchema.safeParse(reference);
  if (!parsed.success) notFound();

  const pnr = parsed.data;
  const details = `/bookings/${pnr}`;
  const current = `${details}/ticket`;
  const login = `/login?${new URLSearchParams({ next: current })}`;
  const session = await getPageSession();
  if (session.status === "anonymous") redirect(login);
  if (session.status !== "authenticated") {
    return <UnavailableAccount path={current} restoring={session.status === "refresh-required"} />;
  }

  const result = await readBookingConfirmation({ pnr });
  if (!result.ok) {
    if (result.status === 401) redirect(login);
    if (result.status === 404) notFound();

    return (
      <main id="main-content" tabIndex={-1} className="site-container min-h-[65vh] max-w-3xl py-10">
        <section className="rounded-2xl border border-border bg-white p-6">
          <CircleAlert aria-hidden="true" className="mb-3 size-6 text-primary" />
          <h1 className="text-2xl font-extrabold">Tickets temporarily unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">Try retrieving your tickets again in a moment.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild><a href={current}>Try again</a></Button>
            <Button asChild variant="outline"><Link href={details} prefetch={false}>Booking details</Link></Button>
          </div>
        </section>
      </main>
    );
  }

  const [reservation] = result.confirmation.reservations;
  if (!reservation) notFound();
  const hasTicket = reservation.passengers.some(({ ticket }) => ticket !== null);

  return (
    <main id="main-content" tabIndex={-1} data-ticket-print className={`${styles.page} site-container min-h-[65vh] max-w-4xl space-y-5 py-8 sm:py-12`}>
      <div className={`${styles.controls} flex flex-wrap items-center justify-between gap-3`}>
        <Button asChild variant="outline">
          <Link href={details} prefetch={false}><ArrowLeft aria-hidden="true" /> Booking details</Link>
        </Button>
        {hasTicket && <PrintTicketsButton />}
      </div>
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Passenger tickets</h1>
      {reservation.passengers.map((passenger, index) => (
        <TicketCard key={passenger.seat.seatNumber} reservation={reservation} passenger={passenger} index={index} />
      ))}
    </main>
  );
}
