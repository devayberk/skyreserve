import type { Metadata } from "next";
import { AccountPage } from "@/components/auth/account-page";
import { ResetPasswordForm } from "@/components/auth/auth-form";
import { hasEmailActionCookie } from "@/lib/session-cookies";

export const metadata: Metadata = { title: "Reset your password | SkyReserve" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ link?: string | string[] }>;
}) {
  const { link } = await searchParams;
  const flow = typeof link === "string" && await hasEmailActionCookie("reset-password", link) ? link : undefined;

  return (
    <AccountPage title="Reset your password" description="Choose a new password for your SkyReserve account." icon="security">
      <ResetPasswordForm flow={flow} />
    </AccountPage>
  );
}
