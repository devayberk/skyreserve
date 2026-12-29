import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { UnavailableAccount } from "@/components/auth/account-page";
import { BookingList } from "@/components/bookings/booking-list";
import { BookingsHeader, BookingsIssue } from "@/components/bookings/reservation-ui";
import { listMyBookings } from "@/lib/server/booking";
import { getPageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = {
  title: "My Bookings | SkyReserve",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function BookingsPage() {
  const path = "/bookings";
  const login = `/login?${new URLSearchParams({ next: path })}`;
  const session = await getPageSession();
  if (session.status === "anonymous") redirect(login);
  if (session.status !== "authenticated") {
    return <UnavailableAccount path={path} restoring={session.status === "refresh-required"} />;
  }

  const result = await listMyBookings();
  if (!result.ok) {
    if (result.status === 401) redirect(login);
    return <BookingsIssue title="Bookings temporarily unavailable" description="We couldn’t load your bookings. Try again in a moment." retryHref={path} />;
  }

  return (
    <main id="main-content" tabIndex={-1} className="min-h-[65vh]">
      <BookingsHeader title="My Bookings" description="View and manage your demo flight reservations." />
      <div className="site-container py-6 sm:py-8">
        <BookingList reservations={result.reservations} now={result.observedAt} />
      </div>
    </main>
  );
}
