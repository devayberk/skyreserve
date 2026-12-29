import { FlightPageHeader, FlightResultsSkeleton } from "../flight-page-ui";

export default function Loading() {
  return (
    <main id="main-content" tabIndex={-1}>
      <FlightPageHeader title="Reservation checkout" />
      <div className="site-container py-8"><FlightResultsSkeleton /></div>
    </main>
  );
}
