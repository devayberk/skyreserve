import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { FlightCreateForm } from "@/components/admin/flight-create-form";
import { Button } from "@/components/ui/button";
import { getAdminAircraft, getAdminAirlines, getAdminAirports } from "@/lib/server/admin";

export const metadata: Metadata = { title: "New flight | SkyReserve Administration" };

export default async function AdminNewFlightPage() {
  const [airports, airlines, aircraft] = await Promise.all([getAdminAirports(), getAdminAirlines(), getAdminAircraft()]);
  const path = "/admin/flights/new";
  if (!airports.ok) return <AdminDataIssue path={path} title="Airports unavailable" error={airports} />;
  if (!airlines.ok) return <AdminDataIssue path={path} title="Airlines unavailable" error={airlines} />;
  if (!aircraft.ok) return <AdminDataIssue path={path} title="Aircraft unavailable" error={aircraft} />;

  return (
    <main id="main-content" tabIndex={-1} className="min-w-0 space-y-5">
      <AdminPageHeading title="New flight" description="Choose an aircraft, route and schedule for a demo flight."
        actions={<Button asChild variant="outline"><Link href="/admin/flights" prefetch={false}><ArrowLeft aria-hidden="true" /> Back to flights</Link></Button>} />
      {airports.data.length >= 2 && airlines.data.length > 0 && aircraft.data.length > 0 ? (
        <FlightCreateForm airports={airports.data} airlines={airlines.data} aircraft={aircraft.data} />
      ) : (
        <section aria-labelledby="flight-catalog-empty" className="rounded-2xl border border-border bg-white p-6">
          <h2 id="flight-catalog-empty" className="text-lg font-extrabold">Flight catalog incomplete</h2>
          <p className="mt-1 text-sm text-muted-foreground">A flight requires at least two airports, an airline and an aircraft.</p>
        </section>
      )}
    </main>
  );
}
