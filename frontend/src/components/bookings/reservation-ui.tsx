import Link from "next/link";
import { ArrowLeft, ArrowRight, CircleAlert, PlaneTakeoff } from "lucide-react";
import type { BookingReservation } from "@/lib/booking-contract";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function formatReservationDate(value: string, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: timezone }).format(new Date(value));
}

export function reservationLegLabel(reservation: BookingReservation) {
  if (reservation.tripLeg === "OUTBOUND") return "Outbound flight";
  if (reservation.tripLeg === "RETURN") return "Return flight";
  return reservation.roundTripId ? "Flight leg" : "One-way flight";
}

export function ReservationStatus({ reservation }: { reservation: BookingReservation }) {
  const cancelled = reservation.status === "CANCELLED";
  return (
    <span className={cn(
      "inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-bold",
      cancelled ? "bg-[#ffeded] text-[#912222]" : "bg-[#e9f5ef] text-[#176045]",
    )}>
      {cancelled ? "Cancelled" : "Confirmed"}
    </span>
  );
}

export function ReservationRoute({ reservation }: { reservation: BookingReservation }) {
  const { departureAirport, arrivalAirport } = reservation.flight;
  return (
    <span className="inline-flex items-center gap-2">
      {departureAirport.iataCode}
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-primary" />
      <span className="sr-only">to</span>
      {arrivalAirport.iataCode}
    </span>
  );
}

export function BookingsHeader({ title, description, showBackLink = false }: {
  title: string;
  description?: string;
  showBackLink?: boolean;
}) {
  return (
    <header className="bg-[#e9f3ff]">
      <div className="site-container space-y-3 py-7 sm:py-9">
        {showBackLink && (
          <Link href="/bookings" prefetch={false} className="inline-flex min-h-9 items-center gap-2 rounded text-sm font-bold text-[#154497] hover:underline">
            <ArrowLeft aria-hidden="true" className="size-4" /> My Bookings
          </Link>
        )}
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#c5defa] bg-white text-[#154497]">
            <PlaneTakeoff aria-hidden="true" className="size-6" />
          </span>
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        </div>
        {description && <p className="max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">{description}</p>}
      </div>
    </header>
  );
}

export function BookingsIssue({ title, description, retryHref }: { title: string; description: string; retryHref?: string }) {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-[65vh]">
      <BookingsHeader title={title} showBackLink={retryHref !== "/bookings"} />
      <div className="site-container py-7 sm:py-9">
        <section aria-label={title} className="max-w-lg rounded-2xl border border-border bg-white p-5 sm:p-7">
          <CircleAlert aria-hidden="true" className="mb-3 size-6 text-primary" />
          <p className="text-sm leading-6 text-muted-foreground">{description}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {retryHref && <Button asChild><a href={retryHref}>Try again</a></Button>}
            <Button asChild variant={retryHref ? "outline" : "default"}>
              <Link href={retryHref === "/bookings" ? "/flights/search" : "/bookings"} prefetch={false}>
                {retryHref === "/bookings" ? "Search flights" : "View My Bookings"}
              </Link>
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
