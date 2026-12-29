import type { Metadata } from "next";
import { AccountPage } from "@/components/auth/account-page";
import { RegisterForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Create an account | SkyReserve" };

export default function RegisterPage() {
  return (
    <AccountPage title="Create an account" description="Set up your SkyReserve account with an email address you can access.">
      <RegisterForm />
    </AccountPage>
  );
}
