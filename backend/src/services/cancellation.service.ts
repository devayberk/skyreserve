import { prisma } from "../config/database";
import { BookingError } from "./reservation.service";

export async function cancelReservation(
  userId: string,
  pnr: string
) {
  return prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.findFirst({
      where: {
        userId,
        pnr
      },
      include: {
        flight: true,
        passengers: true
      }
    });

    if (!reservation) {
      throw new BookingError(
        404, "Reservation not found"
      );
    }

    if (reservation.status === "CANCELLED") {
      throw new BookingError(
        409, "Reservation is already cancelled"
      );
    }

    if (reservation.flight.departureAt <= new Date()) {
      throw new BookingError(
        400, "Departed flights cannot be cancelled"
      );
    }

    const cancelledAt = new Date();

    const updated = await tx.reservation.updateMany({
      where: {
        id: reservation.id,
        userId,
        status: "CONFIRMED"
      },
      data: {
        status: "CANCELLED",
        cancelledAt
      }
    });

    if (updated.count !== 1) {
      throw new BookingError(
        409, "Reservation is already cancelled"
      );
    }

    const availabilityField =
      reservation.cabin === "BUSINESS"
        ? "availableBusiness"
        : "availableEconomy";

    const inventory = await tx.flight.updateMany({
      where: {
        id: reservation.flightId,
        departureAt: { gt: new Date() },
        status: "SCHEDULED"
      },
      data: {
        [availabilityField]: {
          increment: reservation.passengerCount
        }
      }
    });

    if (inventory.count !== 1) {
      throw new BookingError(
        409, "Flight is no longer available for cancellation"
      );
    }

    const released = await tx.seat.updateMany({
      where: {
        id: {
          in: reservation.passengers.map(
            (passenger) => passenger.seatId
          )
        },
        flightId: reservation.flightId,
        cabin: reservation.cabin,
        status: "BOOKED"
      },
      data: {
        status: "AVAILABLE"
      }
    });

    if (released.count !== reservation.passengerCount) {
      throw new BookingError(
        409, "Unable to release reserved seats"
      );
    }

    return {
      pnr: reservation.pnr,
      status: "CANCELLED",
      cancelledAt,
      releasedSeats: released.count,
      totalPriceMinor: reservation.totalPriceMinor,
      currency: reservation.currency
    };
  });
}
