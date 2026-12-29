import type { Metadata } from "next";
import { AccountPage } from "@/components/auth/account-page";
import { VerifyEmailForm } from "@/components/auth/auth-form";
import { hasEmailActionCookie } from "@/lib/session-cookies";
import { getPageSession } from "@/lib/server/page-auth";

export const metadata: Metadata = { title: "Verify your email | SkyReserve" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ link?: string | string[]; registered?: string | string[]; delivery?: string | string[] }>;
}) {
  const [{ link, registered, delivery }, session] = await Promise.all([searchParams, getPageSession()]);
  const flow = typeof link === "string" && await hasEmailActionCookie("verify-email", link) ? link : undefined;

  return (
    <AccountPage title="Verify your email" description="Confirm your email address to activate the features that require verification." icon="email">
      <VerifyEmailForm
        flow={flow}
        invalidLink={link !== undefined && !flow}
        registered={registered === "1"}
        deliveryFailed={delivery === "failed"}
        signedIn={session.status === "authenticated"}
        verified={session.status === "authenticated" && Boolean(session.user.emailVerifiedAt)}
      />
    </AccountPage>
  );
}
