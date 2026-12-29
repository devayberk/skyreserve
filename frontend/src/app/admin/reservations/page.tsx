import type { Metadata } from "next";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { ReservationMonitor } from "@/components/admin/reservation-monitor";
import { getAdminReservations } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Reservations | SkyReserve Admin" };
export const dynamic = "force-dynamic";

export default async function AdminReservationsPage() {
  const result = await getAdminReservations();
  if (!result.ok) return <AdminDataIssue path="/admin/reservations" title="Reservations unavailable" error={result} />;

  return (
    <main id="main-content" tabIndex={-1} className="min-w-0 space-y-5">
      <AdminPageHeading title="Reservations" description="Review recent demo reservations, customer names, and flight references." />
      <ReservationMonitor reservations={result.data} />
    </main>
  );
}
