import type { Metadata } from "next";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { CatalogTable } from "@/components/admin/catalog-table";
import { getAdminAirports } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Airports | SkyReserve Admin" };
export const dynamic = "force-dynamic";

export default async function AdminAirportsPage() {
  const result = await getAdminAirports();
  if (!result.ok) return <AdminDataIssue path="/admin/airports" title="Airports unavailable" error={result} />;

  return (
    <main id="main-content" tabIndex={-1} className="min-w-0 space-y-5">
      <AdminPageHeading title="Airports" description="Look up airport codes, locations, and time zones for flight scheduling." />
      <CatalogTable kind="airports" records={result.data} />
    </main>
  );
}
