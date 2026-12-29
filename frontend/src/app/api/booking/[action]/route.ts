import { NextRequest, NextResponse } from "next/server";
import {
  bookingCancellationRequestSchema,
  bookingIdempotencyKeySchema,
  createBookingRequestSchema,
  type BookingCancellationResult,
  type BookingCreateResult,
  type BookingFailure,
  type BookingQuoteResult,
} from "@/lib/booking-contract";
import { cancelMyBooking, checkBookingAccess, createBooking, getBookingQuote, reconcileBooking } from "@/lib/server/booking";
import { hasTrustedSessionOrigin } from "@/lib/session-cookies";

const MAX_BODY_BYTES = 16_384;
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const invalidRequest: BookingFailure = {
  ok: false,
  status: 400,
  code: "INVALID_REQUEST",
  message: "Check the traveler details and seat selections.",
};

async function readBookingInput(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim();
  if (type !== "application/json" || !request.body) return undefined;
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return undefined;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode()) as unknown;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return undefined;
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

function send(result: BookingCreateResult | BookingQuoteResult | BookingCancellationResult, status = 200) {
  const responseHeaders = new Headers(headers);
  if (!result.ok && result.retryAfter !== undefined) responseHeaders.set("Retry-After", String(result.retryAfter));
  return NextResponse.json(result, { status: result.ok ? status : result.status, headers: responseHeaders });
}

function unsupported() {
  return send({ ok: false, status: 404, code: "NOT_FOUND", message: "This booking route was not found." });
}

type Context = { params: Promise<{ action: string }> };

export async function GET(request: NextRequest, context: Context) {
  const { action } = await context.params;
  if (action !== "quote") return unsupported();

  const access = await checkBookingAccess();
  if (!access.ok) return send(access);
  return send(await getBookingQuote(request.nextUrl.searchParams));
}

export async function POST(request: NextRequest, context: Context) {
  const { action } = await context.params;
  if (action !== "create" && action !== "reconcile" && action !== "cancel") return unsupported();
  if (!hasTrustedSessionOrigin(request)) {
    return send({ ok: false, status: 403, code: "INVALID_REQUEST", message: "Open the booking page and try again." });
  }

  if (action === "cancel") {
    const cancellation = bookingCancellationRequestSchema.safeParse(await readBookingInput(request));
    if (!cancellation.success) {
      return send({ ok: false, status: 400, code: "INVALID_REQUEST", message: "Enter a valid booking reference." });
    }
    return send(await cancelMyBooking(cancellation.data.pnr));
  }

  const key = bookingIdempotencyKeySchema.safeParse(request.headers.get("Idempotency-Key"));
  if (!key.success) {
    return send({ ok: false, status: 400, code: "INVALID_REQUEST", message: "Open the checkout page to start a booking request." });
  }
  if (action === "reconcile") return send(await reconcileBooking(key.data));

  const input = createBookingRequestSchema.safeParse(await readBookingInput(request));
  if (!input.success) return send(invalidRequest);
  const result = await createBooking(input.data, key.data);
  return send(result, result.ok && result.replayed ? 200 : 201);
}
