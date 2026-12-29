import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { FlightManagement } from "@/components/admin/flight-management";
import { Button } from "@/components/ui/button";
import { getAdminFlights } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Flights | SkyReserve Administration" };

async function loadFlights() {
  return { result: await getAdminFlights(), observedAt: Date.now() };
}

export default async function AdminFlightsPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const [{ result, observedAt }, { created }] = await Promise.all([loadFlights(), searchParams]);
  if (!result.ok) return <AdminDataIssue path="/admin/flights" title="Flights unavailable" error={result} />;

  const createdNumber = typeof created === "string" && /^[A-Z0-9]{2}[0-9]{1,4}$/.test(created) ? created : undefined;
  return (
    <main id="main-content" tabIndex={-1} className="min-w-0 space-y-5">
      <AdminPageHeading title="Flights" description="Manage schedules, cabin prices and eligible cancellations."
        actions={<Button asChild><Link href="/admin/flights/new" prefetch={false}><Plus aria-hidden="true" /> New flight</Link></Button>} />
      <FlightManagement key={createdNumber ?? "flights"} flights={result.data} observedAt={observedAt} created={createdNumber} />
    </main>
  );
}
