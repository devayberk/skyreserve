"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { AuthNotice } from "@/components/auth/form-controls";
import { Button } from "@/components/ui/button";
import { bookingReceiptHref, type BookingFailure } from "@/lib/booking-contract";
import { postBooking, useBookingAttempt } from "./booking-attempt";

type RecoveryProps = {
  attemptId: string;
  signInHref: string;
  onRetry?: () => void;
  onStartSeparate?: () => void;
};

export function BookingRecovery({ attemptId, signInHref, onRetry, onStartSeparate }: RecoveryProps) {
  const checking = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<BookingFailure>();
  const [confirmationHref, setConfirmationHref] = useState<string>();

  async function checkConfirmation() {
    if (checking.current) return;
    checking.current = true;
    setBusy(true);
    setFailure(undefined);
    try {
      const result = await postBooking(attemptId);
      if (!result.ok) {
        setFailure(result);
        return;
      }
      const href = bookingReceiptHref(result.receipt);
      if (!href) throw new Error("Invalid booking receipt");
      setConfirmationHref(href);
    } catch {
      setFailure({ ok: false, code: "UNAVAILABLE", status: 502, message: "We couldn’t check for a confirmation. Try again when your connection is restored." });
    } finally {
      checking.current = false;
      setBusy(false);
    }
  }

  if (confirmationHref) {
    return (
      <div className="space-y-3">
        <AuthNotice kind="success">Your reservation is confirmed.</AuthNotice>
        <Button asChild className="w-full"><Link href={confirmationHref} prefetch={false}>View confirmation</Link></Button>
        {onStartSeparate && <Button type="button" variant="outline" className="w-full whitespace-normal" onClick={onStartSeparate}>Start a separate reservation</Button>}
      </div>
    );
  }

  const canRetry = failure?.code === "NO_CONFIRMATION" && onRetry;
  return (
    <div className="space-y-3">
      <AuthNotice kind="info">This itinerary has an earlier booking request. Check its confirmation before making another reservation.</AuthNotice>
      {failure && <AuthNotice kind={canRetry ? "info" : "error"}>{failure.message}</AuthNotice>}
      <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={checkConfirmation}>
        {busy && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
        {busy ? "Checking…" : "Check for confirmation"}
      </Button>
      {failure?.code === "AUTH_REQUIRED" && <Button asChild variant="outline"><Link href={signInHref} prefetch={false}>Sign in</Link></Button>}
      {canRetry && (
        <Button type="button" className="w-full" onClick={onRetry}>Retry this reservation</Button>
      )}
    </div>
  );
}

export function UnavailableBookingRecovery({ attemptScope, signInHref }: { attemptScope: string; signInHref: string }) {
  const attemptId = useBookingAttempt(attemptScope);
  if (!attemptId) return null;
  return (
    <div className="mt-5 max-w-lg border-t border-border pt-5">
      <BookingRecovery key={attemptId} attemptId={attemptId} signInHref={signInHref} />
    </div>
  );
}
