"use client";

import { useSyncExternalStore } from "react";
import { bookingIdempotencyKeySchema, type BookingCreateResult, type BookingRequest } from "@/lib/booking-contract";

const changeEvent = "skyreserve:booking-attempt";

function storageKey(scope: string) {
  return `skyreserve:booking-attempt:${scope}`;
}

export function readBookingAttempt(scope: string): string | null {
  try {
    const result = bookingIdempotencyKeySchema.safeParse(window.sessionStorage.getItem(storageKey(scope)));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function rememberBookingAttempt(scope: string, key: string) {
  try {
    window.sessionStorage.setItem(storageKey(scope), key);
    window.dispatchEvent(new Event(changeEvent));
    return true;
  } catch {
    return false;
  }
}

export function clearBookingAttempt(scope: string, key: string) {
  if (readBookingAttempt(scope) !== key) return false;
  try {
    window.sessionStorage.removeItem(storageKey(scope));
    window.dispatchEvent(new Event(changeEvent));
    return true;
  } catch {
    return false;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener("storage", notify);
  };
}

export function useBookingAttempt(scope: string) {
  return useSyncExternalStore(subscribe, () => readBookingAttempt(scope), () => null);
}

export async function postBooking(key: string, request?: BookingRequest): Promise<BookingCreateResult> {
  const action = request ? "create" : "reconcile";
  const headers = new Headers({ "Idempotency-Key": key });
  if (request) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api/booking/${action}`, {
    method: "POST",
    headers,
    body: request ? JSON.stringify(request) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(request ? 30_000 : 15_000),
  });
  const result = await response.json() as BookingCreateResult | null;
  if (!result || typeof result.ok !== "boolean") throw new Error("Invalid booking response");
  return result;
}
