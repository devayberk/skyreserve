import type { Metadata } from "next";
import { AccountPage } from "@/components/auth/account-page";
import { LoginForm } from "@/components/auth/auth-form";
import { safeAuthRedirect } from "@/lib/auth-contract";

export const metadata: Metadata = { title: "Sign in | SkyReserve" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; notice?: string | string[] }>;
}) {
  const { next, notice } = await searchParams;
  const redirectTo = safeAuthRedirect(typeof next === "string" ? next : undefined);
  return (
    <AccountPage title="Sign in" description="Access your SkyReserve account and manage your travel details.">
      <LoginForm redirectTo={redirectTo} notice={notice === "password-changed" ? notice : undefined} />
    </AccountPage>
  );
}
