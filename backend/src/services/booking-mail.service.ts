import { logger } from "../utils/logger";
import { messageSender, transporter } from "../config/mail";
import type { createReservation } from "./reservation.service";
import type { cancelReservation } from "./cancellation.service";

type Booking = Awaited<ReturnType<typeof createReservation>>["data"];
type Cancellation = Awaited<ReturnType<typeof cancelReservation>>;

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatPrice(amount: number, currency: string) {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency
  }).format(amount / 100);
}

async function sendNotice(
  email: string,
  subject: string,
  text: string
) {
  const info = await transporter.sendMail({
    from: messageSender,
    to: email,
    subject,
    text,
    html: `
      <div style="font-family:Arial;max-width:600px;margin:auto;padding:30px;">
        <h1 style="color:#2563eb">SkyReserve</h1>
        <p>Your journey starts here.</p>
        <hr>
        <h2>${escapeHtml(subject)}</h2>
        <div style="background:#f3f4f6;padding:20px;border-radius:10px;white-space:pre-wrap;line-height:1.7;">
          ${escapeHtml(text)}
        </div>
        <hr>
        <small>SkyReserve - Demo Flight Reservation System</small>
      </div>
    `
  });

  return info.accepted.length > 0;
}

export async function sendBookingConfirmation(
  email: string,
  booking: Booking
) {
  try {
    const flight = booking.flight;

    const passengers = booking.passengers.map((p) =>
      `${p.firstName} ${p.lastName}
Seat: ${p.seat.seatNumber}
Ticket: ${p.ticket?.ticketNumber || "Not issued"}`
    ).join("\n\n");

    const text = `
Your booking is confirmed!

PNR: ${booking.pnr}
Flight: ${flight.flightNumber}
Airline: ${flight.airline.name}
Route: ${flight.departureAirport.iataCode} - ${flight.arrivalAirport.iataCode}
Departure (UTC): ${flight.departureAt.toISOString()}
Arrival (UTC): ${flight.arrivalAt.toISOString()}
Cabin: ${booking.cabin}

Passengers:
${passengers}

Total: ${formatPrice(booking.totalPriceMinor, booking.currency)}

Thank you for choosing SkyReserve.

This is a demo reservation, not a real flight ticket.
`;

    return await sendNotice(
      email,
      `Booking confirmed - ${booking.pnr}`,
      text
    );

  } catch {
    logger.warn("mail.booking_confirmation_failed");
    return false;
  }
}

export async function sendBookingCancellation(
  email: string,
  booking: Cancellation
) {
  try {
    const text = `
Your reservation has been cancelled.

PNR: ${booking.pnr}
Status: CANCELLED
Released seats: ${booking.releasedSeats}
Cancellation date: ${booking.cancelledAt.toISOString()}

Your electronic tickets are no longer valid.

This is a demo reservation. No real payment or refund was processed.
`;

    return await sendNotice(
      email,
      `Booking cancelled - ${booking.pnr}`,
      text
    );

  } catch {
    logger.warn("mail.booking_cancellation_failed");
    return false;
  }
}
