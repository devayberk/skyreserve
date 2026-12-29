"use client";

import { LockKeyhole, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { formatBookingDateTime } from "@/components/bookings/booking-time";
import type { AdminChangedUser, AdminResult, AdminUser } from "@/lib/admin-contract";
import { Button } from "@/components/ui/button";
import { ManagementEmpty, ManagementSearch, ManagementTable, managementCellClass, managementInputClass } from "./catalog-table";

type ChangeFeedback = { kind: "success" | "error"; message: string };

function userName(user: AdminUser) {
  return `${user.firstName} ${user.lastName}`;
}

function UserDate({ value }: { value: string | null }) {
  if (!value) return <span className="text-muted-foreground"><span aria-hidden="true">—</span><span className="sr-only">No recorded sign-in</span></span>;
  return <time dateTime={value} className="whitespace-nowrap">{formatBookingDateTime(value, "UTC")}</time>;
}

export function UserManagement({ users }: { users: AdminUser[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const changing = useRef(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [role, setRole] = useState("all");
  const [selected, setSelected] = useState<AdminUser>();
  const [feedback, setFeedback] = useState<ChangeFeedback>();
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const query = search.trim().toLowerCase();
  const filtered = users.filter((user) => (
    (userName(user).toLowerCase().includes(query) || user.email.toLowerCase().includes(query))
    && (status === "all" || (status === "disabled") === Boolean(user.disabledAt))
    && (role === "all" || role === user.role)
  ));

  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selected]);

  function openConfirmation(user: AdminUser) {
    if (user.role !== "USER" || changing.current || refreshing) return;
    setSelected(user);
  }

  async function updateStatus() {
    if (!selected || selected.role !== "USER" || changing.current) return;
    changing.current = true;
    setSubmitting(true);
    setFeedback(undefined);
    const disabled = !selected.disabledAt;
    try {
      const response = await fetch("/api/admin/user-status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selected.id, disabled }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      const result: AdminResult<AdminChangedUser> = await response.json();
      if (!response.ok || !result.ok) {
        setFeedback({ kind: "error", message: result.ok ? "The account update could not be confirmed." : result.message });
      } else {
        const sessions = result.data.revokedSessions;
        setFeedback({
          kind: "success",
          message: result.data.user.disabledAt
            ? `${userName(selected)}’s account was disabled. ${sessions} active ${sessions === 1 ? "session was" : "sessions were"} revoked.`
            : `${userName(selected)}’s account was enabled.`,
        });
      }
    } catch {
      setFeedback({ kind: "error", message: "The update could not be confirmed. Check the refreshed account status before trying again." });
    } finally {
      dialog.current?.close();
      startRefresh(() => router.refresh());
      setSubmitting(false);
      changing.current = false;
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid items-end gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_1fr_1fr]">
        <ManagementSearch label="Search by name or email" value={search} onChange={setSearch} />
        <label className="block min-w-0 space-y-1.5 text-sm font-bold">
          <span>Account status</span>
          <select className={managementInputClass} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </select>
        </label>
        <label className="block min-w-0 space-y-1.5 text-sm font-bold">
          <span>Role</span>
          <select className={managementInputClass} value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="all">All roles</option>
            <option value="USER">User</option>
            <option value="ADMIN">Administrator</option>
          </select>
        </label>
      </div>
      <p role="status" className="text-sm font-semibold text-muted-foreground">{filtered.length} of {users.length} users shown. The API returns up to 50 recent users.</p>
      {feedback && (
        <p role={feedback.kind === "success" ? "status" : "alert"}
          className={`rounded-xl border p-3 text-sm font-semibold ${feedback.kind === "success" ? "border-[#b9dbc7] bg-[#eef8f2] text-[#18563a]" : "border-[#e1b3af] bg-[#fdf0ef] text-[#84231e]"}`}>
          {feedback.message}
        </p>
      )}
      {filtered.length ? (
        <ManagementTable caption="Users" columns={["Account", "Role", "Access", "Email", "Joined (UTC)", "Last sign-in (UTC)", "Actions"]}>
          {filtered.map((user) => (
            <tr key={user.id}>
              <th scope="row" className={`${managementCellClass} min-w-48`}>
                <p className="break-words font-extrabold">{userName(user)}</p>
                <p className="mt-0.5 break-all text-xs font-semibold text-muted-foreground">{user.email}</p>
              </th>
              <td className={managementCellClass}>
                {user.role === "ADMIN" ? <span className="inline-flex items-center gap-1.5 font-bold text-[#184778]"><ShieldCheck aria-hidden="true" className="size-4 shrink-0" />Administrator</span> : "User"}
              </td>
              <td className={managementCellClass}>
                <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${user.disabledAt ? "bg-[#ffeded] text-[#8c201c]" : "bg-[#e6f5ed] text-[#1a5a3e]"}`}>
                  {user.disabledAt ? "Disabled" : "Active"}
                </span>
              </td>
              <td className={managementCellClass}>{user.emailVerifiedAt ? "Verified" : "Unverified"}</td>
              <td className={managementCellClass}><UserDate value={user.createdAt} /></td>
              <td className={managementCellClass}><UserDate value={user.lastLoginAt} /></td>
              <td className={managementCellClass}>
                {user.role === "ADMIN" ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <LockKeyhole aria-hidden="true" className="size-3.5" /> Protected
                  </span>
                ) : (
                  <Button type="button" variant="outline" size="sm" disabled={submitting || refreshing} onClick={() => openConfirmation(user)}>
                    {user.disabledAt ? "Enable account" : "Disable account"} <span className="sr-only">for {userName(user)}</span>
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </ManagementTable>
      ) : (
        <ManagementEmpty title={users.length ? "No matching users" : "No users available"}
          description={users.length ? "Change your search or filters to see more results." : "The user list returned no records."} />
      )}
      <dialog ref={dialog} aria-labelledby="user-status-title" aria-describedby="user-status-description"
        onCancel={(event) => { if (changing.current) event.preventDefault(); }}
        onClose={() => setSelected(undefined)}
        className="fixed inset-0 m-auto w-[min(28rem,calc(100%_-_2rem))] rounded-2xl border border-border bg-white p-5 text-foreground shadow-xl backdrop:bg-slate-950/45 sm:p-6">
        <h2 id="user-status-title" className="text-xl font-extrabold tracking-tight">{selected?.disabledAt ? "Enable this account?" : "Disable this account?"}</h2>
        <p id="user-status-description" className="mt-2 text-sm leading-6 text-muted-foreground">
          {selected?.disabledAt
            ? `Allow ${userName(selected)} to sign in again.`
            : selected ? `Disabling ${userName(selected)} prevents sign-in and revokes active sessions.` : "Choose whether to change account access."}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="button" variant="outline" disabled={submitting} onClick={() => dialog.current?.close()}>Keep current status</Button>
          <Button type="button" disabled={submitting || !selected} onClick={updateStatus}
            className={selected?.disabledAt ? undefined : "bg-[#ab3029] hover:bg-[#902623]"}>
            {submitting ? "Updating…" : selected?.disabledAt ? "Enable account" : "Disable account"}
          </Button>
        </div>
      </dialog>
    </div>
  );
}
