import { BookingsHeader } from "@/components/bookings/reservation-ui";

export default function LoadingBookings() {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-[65vh]" aria-busy="true">
      <BookingsHeader title="My Bookings" />
      <div className="site-container space-y-4 py-6 sm:py-8">
        <p role="status" className="sr-only">Loading booking information…</p>
        {[0, 1].map((index) => (
          <div key={index} aria-hidden="true" className="space-y-3 rounded-2xl border border-border bg-white p-5 motion-safe:animate-pulse">
            <div className="h-5 w-40 rounded bg-[#d9e7f8]" />
            <div className="h-4 w-52 max-w-full rounded bg-[#edf3fc]" />
          </div>
        ))}
      </div>
    </main>
  );
}
