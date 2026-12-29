import type { Metadata } from "next";
import { AdminDataIssue, AdminPageHeading } from "@/components/admin/admin-page";
import { UserManagement } from "@/components/admin/user-management";
import { getAdminUsers } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Users | SkyReserve Admin" };
export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const result = await getAdminUsers();
  if (!result.ok) return <AdminDataIssue path="/admin/users" title="Users unavailable" error={result} />;

  return (
    <main id="main-content" tabIndex={-1} className="min-w-0 space-y-5">
      <AdminPageHeading title="Users" description="Review account access, email verification, and the latest sign-in." />
      <UserManagement users={result.data} />
    </main>
  );
}
