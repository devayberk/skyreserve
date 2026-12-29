import Link from "next/link";
import { ArrowRight, Armchair, Clock3, Plane } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFlightPrice, type FlightLeg, type FlightOption } from "@/lib/flights";

function flightDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}h ${remainder}m` : `${remainder}m`;
}

function LocalTime({ timestamp, timezone, airport }: {
  timestamp: string;
  timezone: string;
  airport: string;
}) {
  const date = new Date(timestamp);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date);
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, day: "numeric", month: "short",
  }).format(date);

  return (
    <time dateTime={timestamp} className="block" aria-label={`${time} on ${day}, ${airport} local time`}>
      <span className="block text-2xl font-extrabold tracking-tight text-foreground sm:text-[1.75rem]">{time}</span>
      <span className="block text-sm font-bold text-foreground">{airport}</span>
      <span className="mt-0.5 block text-xs text-muted-foreground">{day}</span>
    </time>
  );
}

function FlightSegment({ leg, label }: { leg: FlightLeg; label: string }) {
  return (
    <div className="min-w-0 px-4 py-4 sm:px-6 sm:py-5">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
          <Plane className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-extrabold text-foreground">{leg.airlineName}</p>
          <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{leg.flightNumber} · {leg.aircraftModel}</p>
        </div>
        <span className="ml-auto self-start rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground">{label}</span>
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 sm:gap-5">
        <LocalTime timestamp={leg.departureAt} timezone={leg.departureAirport.timezone} airport={leg.departureAirport.iataCode} />
        <div className="mt-2 flex min-w-0 flex-col items-center gap-2 text-xs font-bold text-muted-foreground">
          <div className="inline-flex items-center gap-1 whitespace-nowrap">
            <Clock3 className="hidden size-3.5 min-[380px]:block" aria-hidden="true" />
            <span>{flightDuration(leg.durationMinutes)}</span>
          </div>
          <div className="flex w-full max-w-36 items-center" aria-hidden="true">
            <span className="size-1.5 rounded-full border border-primary" />
            <span className="h-px flex-1 bg-[#a9c3ee]" />
            <Plane className="size-4 text-primary" />
            <span className="h-px flex-1 bg-[#a9c3ee]" />
            <span className="size-1.5 rounded-full bg-primary" />
          </div>
        </div>
        <div className="text-right">
          <LocalTime timestamp={leg.arrivalAt} timezone={leg.arrivalAirport.timezone} airport={leg.arrivalAirport.iataCode} />
        </div>
      </div>
      <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Armchair className="size-4 text-primary" aria-hidden="true" />
        {leg.availableSeats} {leg.availableSeats === 1 ? "seat" : "seats"} available
      </p>
    </div>
  );
}

export function FlightOptionCard({ option, selectionHref }: { option: FlightOption; selectionHref?: string }) {
  const roundTrip = Boolean(option.returnFlight);
  return (
    <article className="grid min-w-0 overflow-hidden rounded-2xl border border-border bg-white shadow-[0_12px_30px_-24px_#173b7480] sm:grid-cols-[minmax(0,1fr)_11.5rem]">
      <div className="min-w-0 divide-y divide-border">
        <FlightSegment leg={option.outbound} label={roundTrip ? "Outbound" : "One way"} />
        {option.returnFlight && <FlightSegment leg={option.returnFlight} label="Return" />}
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-4 border-t border-border bg-[#f8fbff] p-4 sm:border-t-0 sm:border-l sm:p-5">
        <div>
          <p className="text-xs font-bold text-muted-foreground">{option.cabin === "BUSINESS" ? "Business" : "Economy"}</p>
          <p className="mt-1 break-words text-[1.4rem] leading-tight font-extrabold tracking-tight text-foreground">
            {formatFlightPrice(option.totalPriceMinor, option.currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Total for {option.passengers} {option.passengers === 1 ? "traveler" : "travelers"}
          </p>
        </div>
        {selectionHref && (
          <Button asChild className="h-11 w-full">
            <Link href={selectionHref} prefetch={false}>
              {roundTrip ? "Select itinerary" : "Select flight"}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )}
      </div>
    </article>
  );
}
