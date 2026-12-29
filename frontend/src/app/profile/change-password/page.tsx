import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage, UnavailableAccount } from "@/components/auth/account-page";
import { ChangePasswordForm } from "@/components/auth/auth-form";
import { requirePageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Change your password | SkyReserve" };

export default async function ChangePasswordPage() {
  const session = await requirePageSession("/profile/change-password");
  if (session.status !== "authenticated") {
    return <UnavailableAccount restoring={session.status === "refresh-required"} path="/profile/change-password" />;
  }

  return (
    <AccountPage title="Change your password" description="You’ll be asked to sign in again after changing your password." icon="security">
      <ChangePasswordForm />
      <Link href="/profile" prefetch={false} className="mt-5 inline-flex min-h-10 items-center rounded-md text-sm font-bold text-[#154497] hover:underline">Back to profile</Link>
    </AccountPage>
  );
}
