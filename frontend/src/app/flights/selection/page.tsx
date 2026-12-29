import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CircleAlert } from "lucide-react";
import { FlightOptionCard } from "@/components/flights/flight-option-card";
import { Button } from "@/components/ui/button";
import { canonicalBookingSelection } from "@/lib/booking-navigation";
import { verifyFlightSelection } from "@/lib/server/flight-search";
import { FlightPageHeader } from "../flight-page-ui";
import { flightPageQuery, type FlightPageSearchParams } from "../flight-query";
import { FlightSearchRetry } from "../search/flight-search-retry";

export const metadata: Metadata = { title: "Selected flight | SkyReserve" };

export default async function FlightSelectionPage({ searchParams }: { searchParams: Promise<FlightPageSearchParams> }) {
  const raw = await searchParams;
  const query = flightPageQuery(raw);
  const backHref = `/flights/search${query.size ? `?${query}` : ""}`;
  const outboundId = typeof raw.outboundId === "string" ? raw.outboundId : "";
  const returnId = typeof raw.returnId === "string" ? raw.returnId : undefined;
  const selected = await verifyFlightSelection(query, outboundId, returnId);
  const checkoutQuery = new URLSearchParams(query);
  checkoutQuery.set("outboundId", outboundId);
  if (returnId) checkoutQuery.set("returnId", returnId);
  const checkout = selected.ok ? canonicalBookingSelection(checkoutQuery) : null;

  return (
    <main id="main-content" tabIndex={-1} className="min-h-[65vh]">
      <FlightPageHeader
        title={selected.ok ? "Selected itinerary" : "Flight selection"}
        criteria={selected.ok ? selected.criteria : undefined}
        backHref={backHref}
      />
      <div className="site-container max-w-4xl space-y-5 py-6 sm:py-8">
        {selected.ok ? (
          <>
            <div className="flex items-start gap-3 rounded-xl border border-[#bcd4f2] bg-[#e9f3ff] p-4 text-sm leading-6 text-[#154497]">
              <BadgeCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <p><strong className="block font-extrabold">Itinerary verified</strong> Availability and prices may change before booking.</p>
            </div>
            <FlightOptionCard option={selected.option} />
            {checkout && (
              <div className="flex justify-end">
                <Button asChild size="lg" className="w-full sm:w-auto">
                  <Link href={`/flights/checkout?${checkout}`} prefetch={false}>
                    Continue to seat selection <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            )}
          </>
        ) : (
          <section aria-labelledby="selection-error-title" className="rounded-2xl border border-border bg-white p-6 sm:p-8">
            <CircleAlert aria-hidden="true" className="mb-4 size-7 text-primary" />
            <h2 id="selection-error-title" className="text-xl font-extrabold tracking-tight">
              {selected.status === 502 ? "Flight check temporarily unavailable" : "This selection is unavailable"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{selected.message}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button asChild><Link href={backHref} prefetch={false}>View search results</Link></Button>
              {selected.status === 502 && <FlightSearchRetry />}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
