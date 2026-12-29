"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Info, LoaderCircle, RefreshCw, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "@/lib/zod";
import { AuthNotice, TextField } from "@/components/auth/form-controls";
import { Button } from "@/components/ui/button";
import {
  bookingReceiptHref,
  passengerNamesSchema,
  type BookingFailure,
  type BookingPrices,
  type BookingQuote,
  type BookingQuoteResult,
  type BookingReceipt,
  type BookingRequest,
  type CabinSeatMap,
} from "@/lib/booking-contract";
import { formatFlightPrice, type FlightLeg } from "@/lib/flights";
import { clearBookingAttempt, postBooking, readBookingAttempt, rememberBookingAttempt, useBookingAttempt } from "./booking-attempt";
import { BookingRecovery } from "./booking-recovery";
import { SeatMap } from "./seat-map";

type Leg = "outbound" | "inbound";
type Assignments = Record<Leg, string[]>;
type Phase = "ready" | "updating" | "submitting" | "confirmed";
type Feedback = { message: string; action?: "login" | "verify" | "refresh" | "search" };

function remainingSeats(seats: string[], map?: CabinSeatMap) {
  const available = new Set(map?.seats.filter((seat) => seat.status === "AVAILABLE").map((seat) => seat.seatNumber));
  return seats.map((seat) => available.has(seat) ? seat : "");
}

function feedbackFor(failure: BookingFailure): Feedback {
  if (failure.code === "AUTH_REQUIRED") return { message: failure.message, action: "login" };
  if (failure.code === "VERIFICATION_REQUIRED") return { message: failure.message, action: "verify" };
  if (failure.code === "FLIGHT_UNAVAILABLE") return { message: failure.message, action: "search" };
  return { message: failure.message };
}

function quotePrices(quote: BookingQuote): BookingPrices {
  const { currency } = quote.option;
  const { passengers } = quote.criteria;
  return {
    outbound: { currency, amountMinor: quote.outbound.priceMinor * passengers },
    ...(quote.inbound && { return: { currency, amountMinor: quote.inbound.priceMinor * passengers } }),
  };
}

function pricesDiffer(current: BookingPrices, next: BookingPrices) {
  return current.outbound.currency !== next.outbound.currency || current.outbound.amountMinor !== next.outbound.amountMinor
    || current.return?.currency !== next.return?.currency || current.return?.amountMinor !== next.return?.amountMinor;
}

function legTime(leg: FlightLeg) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23", timeZone: leg.departureAirport.timezone,
  }).format(new Date(leg.departureAt));
}

function ItineraryLeg({ label, leg, price }: { label: string; leg: FlightLeg; price: BookingPrices["outbound"] }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-bold text-muted-foreground">{label} · {leg.flightNumber}</p>
        <p className="mt-1 font-extrabold">
          {leg.departureAirport.iataCode} <ArrowRight aria-hidden="true" className="mx-1 inline size-3.5 text-primary" /> {leg.arrivalAirport.iataCode}
        </p>
      </div>
      <div className="text-right text-xs font-bold leading-5">
        <time dateTime={leg.departureAt} className="text-muted-foreground">{legTime(leg)}</time>
        <p>{formatFlightPrice(price.amountMinor, price.currency)}</p>
      </div>
    </div>
  );
}

export function BookingCheckout({
  attemptScope,
  initialQuote,
  selection,
  signInHref,
  verificationHref,
}: {
  attemptScope: string;
  initialQuote: BookingQuote;
  selection: string;
  signInHref: string;
  verificationHref: string;
}) {
  const router = useRouter();
  const [quote, setQuote] = useState(initialQuote);
  const [prices, setPrices] = useState(() => quotePrices(initialQuote));
  const [assignments, setAssignments] = useState<Assignments>(() => ({
    outbound: Array.from({ length: initialQuote.criteria.passengers }, () => ""),
    inbound: initialQuote.inbound ? Array.from({ length: initialQuote.criteria.passengers }, () => "") : [],
  }));
  const [phase, setPhase] = useState<Phase>("ready");
  const operation = useRef(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const [quoteStale, setQuoteStale] = useState(false);
  const [priceRevised, setPriceRevised] = useState(false);
  const attemptId = useBookingAttempt(attemptScope);
  const [retryKey, setRetryKey] = useState<string>();
  const recovering = attemptId && attemptId !== retryKey;

  const formSchema = z.object({ passengers: z.array(passengerNamesSchema).length(initialQuote.criteria.passengers) });
  const { register, handleSubmit, reset, control, formState: { errors } } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      passengers: Array.from({ length: initialQuote.criteria.passengers }, () => ({ firstName: "", lastName: "" })),
    },
  });
  const people = useWatch({ control, name: "passengers" });
  const needsSeats = [...assignments.outbound, ...assignments.inbound].some((seat) => !seat);
  const checkoutLocked = phase !== "ready" || Boolean(recovering);
  const price = formatFlightPrice(prices.outbound.amountMinor + (prices.return?.amountMinor ?? 0), prices.outbound.currency);
  const searchQuery = new URLSearchParams(selection);
  searchQuery.delete("outboundId");
  searchQuery.delete("returnId");

  function assign(leg: Leg, passenger: number, seat: string) {
    setAssignments((current) => {
      if (seat && current[leg].some((assigned, index) => index !== passenger && assigned === seat)) return current;
      return { ...current, [leg]: current[leg].map((assigned, index) => index === passenger ? seat : assigned) };
    });
  }

  async function refreshQuote(conflict?: BookingFailure) {
    setPhase("updating");
    setQuoteStale(true);
    try {
      const response = await fetch(`/api/booking/quote?${selection}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json() as BookingQuoteResult;
      if (!result.ok) {
        const notice = feedbackFor(result);
        setFeedback({ ...notice, action: notice.action ?? "refresh" });
        return;
      }
      setQuote(result.quote);
      const nextPrices = quotePrices(result.quote);
      setPrices(nextPrices);
      setAssignments((current) => ({
        outbound: remainingSeats(current.outbound, result.quote.outbound),
        inbound: remainingSeats(current.inbound, result.quote.inbound),
      }));
      setQuoteStale(false);
      if (conflict?.code === "PRICE_CHANGED" || pricesDiffer(prices, nextPrices)) {
        setPriceRevised(true);
        setFeedback({ message: "The price changed. Review the updated total before confirming." });
      } else if (conflict) {
        setFeedback({ message: "Seat availability changed. The map is up to date. Choose replacements for any cleared seats." });
      } else {
        setFeedback(undefined);
      }
    } catch {
      setFeedback({ message: "We couldn’t update seat availability. Try refreshing before confirming.", action: "refresh" });
    } finally {
      setPhase("ready");
    }
  }

  async function refreshSeats() {
    if (operation.current) return;
    operation.current = true;
    try {
      await refreshQuote();
    } finally {
      operation.current = false;
    }
  }

  function openReceipt(receipt: BookingReceipt) {
    if (!receipt) return false;
    const href = bookingReceiptHref(receipt);
    if (!href) return false;
    setPhase("confirmed");
    router.replace(href);
    return true;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    await handleSubmit(submitReservation)(event);
  }

  async function submitReservation({ passengers }: z.infer<typeof formSchema>) {
    if (operation.current || checkoutLocked || needsSeats || quoteStale) return;
    const previousAttempt = readBookingAttempt(attemptScope);
    if (previousAttempt && previousAttempt !== retryKey) return;
    const key = previousAttempt ?? crypto.randomUUID();
    if (!previousAttempt && !rememberBookingAttempt(attemptScope, key)) {
      setFeedback({ message: "Enable session storage to confirm and recover your reservation safely in this tab." });
      return;
    }
    operation.current = true;
    setPhase("submitting");
    setRetryKey(undefined);
    setFeedback(undefined);
    const request: BookingRequest = {
      selection,
      acceptedPrices: prices,
      passengers: passengers.map((person, index) => ({
        ...person,
        outboundSeatNumber: assignments.outbound[index],
        ...(quote.inbound && { returnSeatNumber: assignments.inbound[index] }),
      })),
    };
    let confirmed = false;
    try {
      const result = await postBooking(key, request);
      if (result.ok) {
        confirmed = openReceipt(result.receipt);
      } else if (result.code === "PRICE_CHANGED") {
        clearBookingAttempt(attemptScope, key);
        const updated = result.currentPrices;
        if (updated && (quote.inbound
          ? updated.return?.currency === updated.outbound.currency
          : !updated.return)) {
          setPrices(updated);
          setPriceRevised(true);
          setFeedback(feedbackFor(result));
        } else {
          await refreshQuote(result);
        }
      } else if (result.code === "SEAT_CONFLICT" || result.code === "FLIGHT_UNAVAILABLE") {
        clearBookingAttempt(attemptScope, key);
        await refreshQuote(result);
      } else {
        if (!previousAttempt && (result.code === "INVALID_REQUEST" || result.code === "RATE_LIMIT")) {
          clearBookingAttempt(attemptScope, key);
        }
        setFeedback(feedbackFor(result));
      }
    } catch {
      setFeedback({ message: "We couldn’t confirm the result of your request." });
    } finally {
      operation.current = false;
      if (!confirmed) setPhase("ready");
    }
  }

  function retryReservation() {
    if (!attemptId) return;
    setRetryKey(attemptId);
    setFeedback({ message: "Use the original passenger details, seats, and fare to retry your existing request." });
  }

  async function startSeparateReservation() {
    if (!attemptId || operation.current || !clearBookingAttempt(attemptScope, attemptId)) return;
    operation.current = true;
    try {
      reset();
      setAssignments(current => ({ outbound: current.outbound.map(() => ""), inbound: current.inbound.map(() => "") }));
      setRetryKey(undefined);
      setPriceRevised(false);
      await refreshQuote();
    } finally {
      operation.current = false;
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-7">
      <div className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Choose your seats</h2>
            <p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">Seats are only secured when your reservation is confirmed.</p>
          </div>
          <Button type="button" variant="outline" size="sm" disabled={checkoutLocked} onClick={refreshSeats} className="bg-white">
            <RefreshCw aria-hidden="true" className={phase === "updating" ? "motion-safe:animate-spin" : undefined} />
            {phase === "updating" ? "Refreshing…" : "Refresh availability"}
          </Button>
        </div>
        <SeatMap label="Outbound" cabin={quote.criteria.cabin} map={quote.outbound} assignments={assignments.outbound}
          onChange={(passenger, seat) => assign("outbound", passenger, seat)} disabled={checkoutLocked || quoteStale} />
        {quote.inbound && (
          <SeatMap label="Return" cabin={quote.criteria.cabin} map={quote.inbound} assignments={assignments.inbound}
            onChange={(passenger, seat) => assign("inbound", passenger, seat)} disabled={checkoutLocked || quoteStale} />
        )}
        <section aria-labelledby="passenger-details" className="rounded-2xl border border-border bg-white p-4 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <UsersRound aria-hidden="true" className="size-5 text-primary" />
            <h2 id="passenger-details" className="text-xl font-extrabold tracking-tight">Passenger details</h2>
          </div>
          <div className="space-y-4">
            {assignments.outbound.map((outboundSeat, index) => (
              <fieldset key={index} disabled={checkoutLocked} className="min-w-0 rounded-xl border border-border px-3 py-3 sm:px-4 sm:py-4">
                <legend className="px-1.5 text-sm font-extrabold">Passenger {index + 1}</legend>
                <p className="mb-3 text-xs font-semibold text-muted-foreground">
                  Outbound seat {outboundSeat || "pending"}
                  {quote.inbound && ` · Return seat ${assignments.inbound[index] || "pending"}`}
                </p>
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                  <TextField label="First name" type="text" autoComplete={`section-passenger${index + 1} given-name`}
                    autoCapitalize="words" registration={register(`passengers.${index}.firstName`)}
                    error={errors.passengers?.[index]?.firstName?.message} />
                  <TextField label="Last name" type="text" autoComplete={`section-passenger${index + 1} family-name`}
                    autoCapitalize="words" registration={register(`passengers.${index}.lastName`)}
                    error={errors.passengers?.[index]?.lastName?.message} />
                </div>
              </fieldset>
            ))}
          </div>
        </section>
      </div>
      <section aria-labelledby="checkout-summary" className="min-w-0 space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-6 lg:sticky lg:top-5">
        <h2 id="checkout-summary" className="text-xl font-extrabold tracking-tight">Review and confirm</h2>
        <div className="rounded-xl border border-[#d5e4fb] bg-[#eef5ff] p-3">
          <div className="flex items-center gap-2 font-extrabold text-[#1f497d]">
            <Info aria-hidden="true" className="size-4 shrink-0" /> Demo reservation
          </div>
          <p className="mt-1 text-xs leading-5 font-semibold text-[#244777]">Your reservation will be recorded. No payment will be collected.</p>
        </div>
        <div className="space-y-3 border-b border-border pb-3">
          <ItineraryLeg label="Outbound" leg={quote.option.outbound} price={prices.outbound} />
          {quote.option.returnFlight && prices.return && <ItineraryLeg label="Return" leg={quote.option.returnFlight} price={prices.return} />}
        </div>
        <ul className="max-h-48 space-y-2 overflow-auto border-b border-border pb-3 text-sm" aria-label="Passengers and seats">
          {assignments.outbound.map((outboundSeat, index) => {
            const name = [people?.[index]?.firstName, people?.[index]?.lastName].filter(Boolean).join(" ").trim();
            return (
              <li key={index} className="space-y-0.5">
                <p className="break-words font-extrabold">{name || `Passenger ${index + 1}`}</p>
                <p className="text-xs font-semibold text-muted-foreground">
                  Outbound {outboundSeat || "—"}{quote.inbound && ` · Return ${assignments.inbound[index] || "—"}`}
                </p>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm font-bold">Total</p>
            <p className="text-xs text-muted-foreground">{quote.criteria.passengers} {quote.criteria.passengers === 1 ? "traveler" : "travelers"} · {quote.criteria.cabin === "BUSINESS" ? "Business" : "Economy"}</p>
          </div>
          <p className="break-words text-xl font-extrabold tracking-tight" aria-live="polite">{price}</p>
        </div>
        {feedback && (
          <div className="space-y-2">
            <AuthNotice kind="error">{feedback.message}</AuthNotice>
            {feedback.action === "login" && <Button asChild variant="outline"><Link href={signInHref} prefetch={false}>Sign in</Link></Button>}
            {feedback.action === "verify" && <Button asChild variant="outline"><Link href={verificationHref} prefetch={false}>Verify email</Link></Button>}
            {feedback.action === "refresh" && <Button type="button" variant="outline" onClick={refreshSeats} disabled={checkoutLocked}>Try refreshing seats</Button>}
            {feedback.action === "search" && <Button asChild variant="outline"><Link href={`/flights/search?${searchQuery}`} prefetch={false}>Choose another flight</Link></Button>}
          </div>
        )}
        {phase === "ready" && recovering ? (
          <BookingRecovery key={attemptId} attemptId={attemptId} signInHref={signInHref}
            onRetry={retryReservation} onStartSeparate={startSeparateReservation} />
        ) : (
          <div className="space-y-2">
            {needsSeats && <p className="text-xs font-semibold text-muted-foreground">Choose a seat for each passenger on every flight.</p>}
            <Button type="submit" size="lg" className="h-auto min-h-12 w-full whitespace-normal px-3 py-3"
              disabled={checkoutLocked || needsSeats || quoteStale}>
              {(phase === "submitting" || phase === "confirmed") && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
              {phase === "submitting" || phase === "confirmed" ? "Confirming reservation…" : priceRevised ? "Confirm updated price" : "Confirm demo reservation"}
            </Button>
            {retryKey && <Button type="button" variant="outline" className="w-full" onClick={() => setRetryKey(undefined)}>Back to confirmation check</Button>}
          </div>
        )}
      </section>
    </form>
  );
}
