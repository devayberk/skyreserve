import { z } from "zod";

export const idempotencyKeySchema = z.uuid().toLowerCase();

export const acceptedPriceSchema = z.object({
  amountMinor: z.int().min(0).max(2_147_483_647),
  currency: z.string().regex(/^[A-Z]{3}$/)
}).strict();

export const reservationSchema = z.object({
  flightId: z.uuid().toLowerCase(),

  cabin: z.enum(["ECONOMY", "BUSINESS"]),

  acceptedPrice: acceptedPriceSchema,

  passengers: z.array(
    z.object({
      firstName: z.string().trim().min(2).max(50),
      lastName: z.string().trim().min(2).max(50),
      seatNumber: z.string()
        .trim()
        .toUpperCase()
        .regex(/^[1-9][0-9]{0,2}[A-Z]$/)
    })
  ).min(1).max(9)

}).refine(
  (data) => {
    const seats = data.passengers.map(
      (passenger) => passenger.seatNumber
    );

    return new Set(seats).size === seats.length;
  },
  {
    message: "Duplicate seat selection is not allowed",
    path: ["passengers"]
  }
);
