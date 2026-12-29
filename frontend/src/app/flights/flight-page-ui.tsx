import Link from "next/link";
import { ArrowLeft, CalendarDays, PlaneTakeoff, UsersRound } from "lucide-react";
import type { FlightCriteria } from "@/lib/flights";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function displayDate(value: string) {
  return dateLabel.format(new Date(`${value}T00:00:00Z`));
}

export function FlightPageHeader({
  title,
  description,
  criteria,
  backHref,
  backLabel = "Back to search results",
}: {
  title: string;
  description?: string;
  criteria?: FlightCriteria;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className="bg-[linear-gradient(115deg,#0b2146_18%,#123b74_100%)] text-white">
      <div className="site-container relative py-8 sm:py-10">
        {backHref && (
          <Link href={backHref} prefetch={false} className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-bold text-[#d7e9ff] hover:underline focus-visible:outline-[#c6eaff]">
            <ArrowLeft aria-hidden="true" className="size-4" /> {backLabel}
          </Link>
        )}
        <div className="flex items-start gap-3 sm:items-center sm:gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15 text-[#c9e9ff] sm:size-12">
            <PlaneTakeoff aria-hidden="true" className="size-5 sm:size-6" />
          </span>
          <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.055em] sm:text-5xl">{title}</h1>
        </div>
        {criteria && (
          <ul className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-[#e0edff]">
            <li>{criteria.trip === "round-trip" ? "Round trip" : "One way"}</li>
            <li className="inline-flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="size-4" />
              <span>{displayDate(criteria.departure)}{criteria.returnDate && ` – ${displayDate(criteria.returnDate)}`}</span>
            </li>
            <li className="inline-flex items-center gap-2">
              <UsersRound aria-hidden="true" className="size-4" />
              {criteria.passengers} {criteria.passengers === 1 ? "traveler" : "travelers"}
            </li>
            <li>{criteria.cabin === "BUSINESS" ? "Business" : "Economy"}</li>
          </ul>
        )}
        {description && <p className="mt-3 max-w-xl text-sm leading-6 text-[#d7e9ff] sm:text-base">{description}</p>}
      </div>
    </header>
  );
}

export function FlightResultsSkeleton() {
  return (
    <section aria-busy="true" aria-label="Loading flights" className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <p role="status" className="sr-only">Loading flights…</p>
      <div aria-hidden="true" className="hidden h-72 rounded-2xl border border-border bg-white p-5 lg:block">
        <div className="h-5 w-24 rounded bg-[#d9e7f8] motion-safe:animate-pulse" />
        <div className="mt-7 h-32 rounded-xl bg-[#edf3fc] motion-safe:animate-pulse" />
      </div>
      <div aria-hidden="true" className="space-y-4">
        {[0, 1].map((index) => (
          <div key={index} className="space-y-5 rounded-2xl border border-border bg-white p-5">
            <div className="h-4 w-32 rounded bg-[#d9e7f8] motion-safe:animate-pulse" />
            <div className="h-14 rounded-xl bg-[#edf3fc] motion-safe:animate-pulse" />
            <div className="h-4 w-2/5 rounded bg-[#d9e7f8] motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
    </section>
  );
}
