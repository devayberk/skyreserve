import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { sendAuthRequest } from "./auth-request";
import { AuthNotice, SubmitButton } from "./form-controls";

type VerificationResult =
  | { state: "idle" | "sending" }
  | { state: "error" | "success"; message: string };

export function ResendVerification() {
  const [result, setResult] = useState<VerificationResult>({ state: "idle" });
  const busy = result.state === "sending";

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult({ state: "sending" });
    const response = await sendAuthRequest("resend-verification");
    if (!response.success) {
      setResult({ state: "error", message: response.message });
      return;
    }

    setResult({ state: "success", message: response.message ?? "A verification email has been sent." });
  }

  return (
    <form method="post" onSubmit={resend} aria-busy={busy} className="space-y-3">
      {(result.state === "success" || result.state === "error") && (
        <AuthNotice kind={result.state}>{result.message}</AuthNotice>
      )}
      <Button type="submit" variant="outline" size="lg" disabled={busy} className="max-w-full whitespace-normal">
        {busy ? "Sending verification email…" : "Resend verification email"}
      </Button>
    </form>
  );
}

export function VerifyEmailForm({
  flow,
  invalidLink = false,
  registered = false,
  deliveryFailed = false,
  signedIn = false,
  verified = false,
}: {
  flow?: string;
  invalidLink?: boolean;
  registered?: boolean;
  deliveryFailed?: boolean;
  signedIn?: boolean;
  verified?: boolean;
}) {
  const router = useRouter();
  const [result, setResult] = useState<VerificationResult>({ state: "idle" });
  const busy = result.state === "sending";
  const hasLink = Boolean(flow);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!flow) return;

    setResult({ state: "sending" });
    const response = await sendAuthRequest("verify-email", { flow });
    if (!response.success) {
      setResult({ state: "error", message: response.message });
      return;
    }

    setResult({ state: "success", message: "Your email address has been verified." });
    router.refresh();
  }

  if (result.state === "success" || (verified && !hasLink && !invalidLink)) {
    return (
      <div className="space-y-4">
        <AuthNotice kind="success">
          {result.state === "success" ? result.message : "Your email address is already verified."}
        </AuthNotice>
        <Button asChild size="lg" className="w-full">
          <Link href={signedIn ? "/profile" : "/login"}>{signedIn ? "Go to profile" : "Sign in"}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {result.state === "error" && <AuthNotice kind="error">{result.message}</AuthNotice>}
      {invalidLink && result.state !== "error" && (
        <AuthNotice kind="error">This verification link is invalid or has expired.</AuthNotice>
      )}
      {hasLink && (
        <form method="post" aria-busy={busy} onSubmit={verify}>
          <SubmitButton busy={busy} busyLabel="Verifying email…">Verify email</SubmitButton>
        </form>
      )}
      {!hasLink && !invalidLink && registered && (
        <AuthNotice kind={deliveryFailed ? "info" : "success"}>
          {deliveryFailed
            ? "Your account is ready. Sign in to request a new verification email."
            : "Your account is ready. We sent a verification link to your email address."}
        </AuthNotice>
      )}
      {!hasLink && !invalidLink && !registered && (
        <AuthNotice kind="info">Open the verification link in your email to confirm your address.</AuthNotice>
      )}
      {(!hasLink || result.state === "error") && (signedIn
        ? !verified && <ResendVerification />
        : (
          <Button asChild size="lg" variant={hasLink ? "outline" : "default"} className="w-full">
            <Link href="/login?next=%2Fverify-email">Sign in</Link>
          </Button>
        )
      )}
    </div>
  );
}
