"use client";

import { AlertCircle, CheckCircle2, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { BookingCancellation, BookingCancellationResult } from "@/lib/booking-contract";
import { Button } from "@/components/ui/button";

type Feedback =
  | { kind: "success"; cancellation: BookingCancellation }
  | { kind: "error" | "check" | "signin"; message: string };

const unknownResult = "We couldn’t confirm the cancellation. Refresh this booking to check its current status before trying again.";

export function CancelBooking({
  pnr,
  roundTrip,
  canCancel,
  cancelled,
  loginHref,
}: {
  pnr: string;
  roundTrip: boolean;
  canCancel: boolean;
  cancelled: boolean;
  loginHref: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const processing = useRef(false);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [feedback, setFeedback] = useState<Feedback>();
  const success = feedback?.kind === "success" ? feedback.cancellation : undefined;
  const blocked = feedback?.kind === "check" || feedback?.kind === "signin";

  async function submitCancellation() {
    if (processing.current || !canCancel || cancelled || success || blocked) return;
    processing.current = true;
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api/booking/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pnr }),
        cache: "no-store",
        signal: AbortSignal.timeout(35_000),
      });
      const result: BookingCancellationResult = await response.json();
      if (result.ok) {
        setFeedback({ kind: "success", cancellation: result.cancellation });
        startRefresh(() => router.refresh());
      } else if (result.code === "UNKNOWN_OUTCOME") {
        setFeedback({ kind: "check", message: result.message });
      } else if (result.code === "AUTH_REQUIRED") {
        setFeedback({ kind: "signin", message: result.message });
      } else {
        setFeedback({ kind: "error", message: result.message });
        if (result.status === 409 || result.status === 400) startRefresh(() => router.refresh());
      }
    } catch {
      setFeedback({ kind: "check", message: unknownResult });
    } finally {
      dialog.current?.close();
      setPending(false);
      processing.current = false;
    }
  }

  if (!canCancel && !feedback) return null;

  return (
    <section aria-labelledby="cancel-booking-title" className="space-y-4 rounded-2xl border border-border bg-white p-5 sm:p-6">
      <h2 id="cancel-booking-title" className="text-lg font-extrabold tracking-tight">Manage reservation</h2>
      {success && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-[#b7ddc8] bg-[#edf8f1] p-4 text-sm leading-6 text-[#155638]">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-bold">Reservation cancelled.</p>
            <p>{success.releasedSeats} {success.releasedSeats === 1 ? "seat released." : "seats released."}</p>
            {success.seatAvailability === "confirmed" && <p>Seat availability was checked after cancellation.</p>}
            {!success.emailSent && <p>The cancellation email could not be sent. This page records the confirmed cancellation.</p>}
          </div>
        </div>
      )}
      {feedback && feedback.kind !== "success" && (
        <div role={feedback.kind === "check" ? "status" : "alert"} className="flex items-start gap-2 rounded-lg border border-[#e7c1be] bg-[#fef2f2] p-4 text-sm leading-6 text-[#832622]">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <p>{feedback.message}</p>
        </div>
      )}
      {feedback?.kind === "check" && (
        <Button type="button" variant="outline" disabled={refreshing}
          onClick={() => startRefresh(() => { router.refresh(); setFeedback(undefined); })}>
          {refreshing ? "Refreshing…" : "Refresh booking status"}
        </Button>
      )}
      {feedback?.kind === "signin" && <Button asChild><Link href={loginHref} prefetch={false}>Sign in</Link></Button>}
      {canCancel && !cancelled && !success && !blocked && (
        <Button type="button" variant="outline" disabled={pending || refreshing} onClick={() => dialog.current?.showModal()}
          className="border-[#d3a09a] text-[#902623] hover:bg-[#fef1ef] hover:text-[#902623]">
          Cancel reservation
        </Button>
      )}
      <dialog ref={dialog} aria-labelledby="cancel-dialog-title" aria-describedby="cancel-dialog-description"
        onCancel={(event) => { if (processing.current) event.preventDefault(); }}
        className="fixed inset-0 m-auto w-[min(28rem,calc(100%_-_2rem))] rounded-2xl border border-border bg-white p-5 text-foreground shadow-xl backdrop:bg-slate-950/45 sm:p-6">
        <h3 id="cancel-dialog-title" className="text-xl font-extrabold tracking-tight">Cancel this reservation?</h3>
        <p id="cancel-dialog-description" className="mt-2 text-sm leading-6 text-muted-foreground">
          Cancelling booking {pnr} releases its seats.
          {roundTrip && " The other flight in this round trip is managed separately."} This records a demo cancellation only.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>Keep booking</Button>
          <Button type="button" disabled={pending} onClick={submitCancellation} className="bg-[#ab3029] text-white hover:bg-[#902623]">
            {pending && <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />}
            {pending ? "Cancelling…" : "Cancel this reservation"}
          </Button>
        </div>
      </dialog>
    </section>
  );
}
