import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MailCheck } from "lucide-react";
import { UnavailableAccount } from "@/components/auth/account-page";
import { ResendVerification } from "@/components/auth/auth-form";
import { BookingCheckout } from "@/components/booking/booking-checkout";
import { UnavailableBookingRecovery } from "@/components/booking/booking-recovery";
import { Button } from "@/components/ui/button";
import { canonicalBookingSelection } from "@/lib/booking-navigation";
import { getBookingQuote } from "@/lib/server/booking";
import { getPageSession } from "@/lib/server/page-auth";
import { FlightPageHeader } from "../flight-page-ui";
import { flightPageQuery, type FlightPageSearchParams } from "../flight-query";
import { FlightSearchRetry } from "../search/flight-search-retry";

export const metadata: Metadata = { title: "Reservation checkout | SkyReserve", robots: { index: false } };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<FlightPageSearchParams> }) {
  const raw = await searchParams;
  const searchQuery = flightPageQuery(raw);
  for (const key of ["outboundId", "returnId"] as const) {
    const value = raw[key];
    if (typeof value === "string") searchQuery.set(key, value);
    else if (value) for (const item of value) searchQuery.append(key, item);
  }
  const selection = canonicalBookingSelection(searchQuery);
  if (!selection) redirect("/flights/search");

  const checkoutHref = `/flights/checkout?${selection}`;
  const backHref = `/flights/selection?${selection}`;
  const signInHref = `/login?${new URLSearchParams({ next: checkoutHref })}`;
  const session = await getPageSession();
  if (session.status === "anonymous") redirect(signInHref);
  if (session.status !== "authenticated") {
    return <UnavailableAccount restoring={session.status === "refresh-required"} path={checkoutHref} />;
  }

  if (!session.user.emailVerifiedAt) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-[65vh]">
        <FlightPageHeader title="Verify your email to continue" backHref={backHref} backLabel="Back to selected itinerary" />
        <div className="site-container max-w-3xl py-6 sm:py-8">
          <section className="space-y-4 rounded-2xl border border-border bg-white p-5 sm:p-7" aria-labelledby="checkout-email-title">
            <MailCheck aria-hidden="true" className="size-7 text-primary" />
            <h2 id="checkout-email-title" className="text-xl font-extrabold tracking-tight">Confirm your email address</h2>
            <p className="max-w-lg text-sm leading-6 text-muted-foreground">
              Open the verification link in your email, then return here to continue with the same itinerary.
            </p>
            <ResendVerification />
            <FlightSearchRetry label="Check verification status" pendingLabel="Checking…" />
          </section>
        </div>
      </main>
    );
  }

  const attemptScope = [session.user.id, selection.get("outboundId"), selection.get("returnId"),
    selection.get("cabin"), selection.get("passengers")].join(":");
  const result = await getBookingQuote(selection);
  return (
    <main id="main-content" tabIndex={-1} className="min-h-[65vh]">
      <FlightPageHeader
        title="Reservation checkout"
        criteria={result.ok ? result.quote.criteria : undefined}
        backHref={backHref}
        backLabel="Back to selected itinerary"
      />
      <div className="site-container py-6 sm:py-8">
        {result.ok ? (
          <BookingCheckout
            key={attemptScope}
            attemptScope={attemptScope}
            initialQuote={result.quote}
            selection={selection.toString()}
            signInHref={signInHref}
            verificationHref={`${checkoutHref}&verify=1`}
          />
        ) : (
          <section aria-labelledby="checkout-unavailable-title" className="rounded-2xl border border-border bg-white p-5 sm:p-7">
            <h2 id="checkout-unavailable-title" className="text-xl font-extrabold tracking-tight">Itinerary unavailable</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{result.message}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button asChild><Link href={backHref} prefetch={false}>Review itinerary</Link></Button>
              {result.status >= 500 && <FlightSearchRetry />}
            </div>
            <UnavailableBookingRecovery attemptScope={attemptScope} signInHref={signInHref} />
          </section>
        )}
      </div>
    </main>
  );
}
