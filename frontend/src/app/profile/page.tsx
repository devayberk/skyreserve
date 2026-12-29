import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock3, LockKeyhole, Ticket } from "lucide-react";
import { AccountPage, UnavailableAccount } from "@/components/auth/account-page";
import { ResendVerification } from "@/components/auth/auth-form";
import { Button } from "@/components/ui/button";
import { requirePageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Your profile | SkyReserve" };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(value));
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const [session, { notice }] = await Promise.all([requirePageSession("/profile"), searchParams]);
  if (session.status !== "authenticated") {
    return <UnavailableAccount restoring={session.status === "refresh-required"} path="/profile" />;
  }

  const { user } = session;
  const fullName = `${user.firstName} ${user.lastName}`;
  const initials = `${Array.from(user.firstName)[0] ?? ""}${Array.from(user.lastName)[0] ?? ""}`.toUpperCase();
  const verified = Boolean(user.emailVerifiedAt);

  return (
    <AccountPage title="Your profile" description="Review your account details, email status, and password settings." wide>
      {notice === "admin-required" && (
        <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
          This area requires a verified administrator account.
        </p>
      )}
      <div className="flex min-w-0 items-center gap-4 rounded-2xl border border-border bg-[#f5f9ff] p-4 sm:p-5">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#165de2] text-base font-extrabold text-white">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="break-words text-lg font-extrabold">{fullName}</p>
          <p className="break-all text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <dl className="my-5 grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-xl border border-border p-4">
          <dt className="text-xs font-bold text-muted-foreground">Account role</dt>
          <dd className="mt-1 font-extrabold">{user.role === "ADMIN" ? "Administrator" : "User"}</dd>
        </div>
        <div className="rounded-xl border border-border p-4">
          <dt className="text-xs font-bold text-muted-foreground">Email status</dt>
          <dd className="mt-1 flex items-center gap-2 font-extrabold">
            {verified ? <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-700" /> : <Clock3 aria-hidden="true" className="size-4 text-amber-700" />}
            {verified ? "Verified" : "Verification pending"}
          </dd>
        </div>
        {user.createdAt && (
          <div className="sm:col-span-2">
            <dt className="inline font-bold text-muted-foreground">Member since</dt>{" "}
            <dd className="inline font-semibold"><time dateTime={user.createdAt}>{formatDate(user.createdAt)}</time></dd>
          </div>
        )}
      </dl>
      {!verified && <div className="mb-5 rounded-xl border border-[#d5e1f5] bg-[#f4f8ff] p-4"><ResendVerification /></div>}
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href="/bookings" prefetch={false}>
            <Ticket aria-hidden="true" /> My Bookings <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/profile/change-password" prefetch={false}>
            <LockKeyhole aria-hidden="true" /> Change password <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </AccountPage>
  );
}
