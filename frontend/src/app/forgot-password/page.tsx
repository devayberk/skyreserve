import type { Metadata } from "next";
import { AccountPage } from "@/components/auth/account-page";
import { ForgotPasswordForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Forgot your password? | SkyReserve" };

export default function ForgotPasswordPage() {
  return (
    <AccountPage title="Forgot your password?" description="Enter the email address associated with your account." icon="email">
      <ForgotPasswordForm />
    </AccountPage>
  );
}
