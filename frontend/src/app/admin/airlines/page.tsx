import type { Metadata } from "next";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { CatalogTable } from "@/components/admin/catalog-table";
import { getAdminAirlines } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Airlines | SkyReserve Admin" };
export const dynamic = "force-dynamic";

export default async function AdminAirlinesPage() {
  const result = await getAdminAirlines();
  if (!result.ok) return <AdminDataIssue path="/admin/airlines" title="Airlines unavailable" error={result} />;

  return (
    <main id="main-content" tabIndex={-1} className="min-w-0 space-y-5">
      <AdminPageHeading title="Airlines" description="Look up airline codes and countries for the carriers in your flight catalog." />
      <CatalogTable kind="airlines" records={result.data} />
    </main>
  );
}
