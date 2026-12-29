import type { Metadata } from "next";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { CatalogTable } from "@/components/admin/catalog-table";
import { getAdminAircraft } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Aircraft | SkyReserve Admin" };
export const dynamic = "force-dynamic";

export default async function AdminAircraftPage() {
  const result = await getAdminAircraft();
  if (!result.ok) return <AdminDataIssue path="/admin/aircraft" title="Aircraft unavailable" error={result} />;

  return (
    <main id="main-content" tabIndex={-1} className="min-w-0 space-y-5">
      <AdminPageHeading title="Aircraft" description="Look up aircraft models and seat capacity by cabin." />
      <CatalogTable kind="aircraft" records={result.data} />
    </main>
  );
}
