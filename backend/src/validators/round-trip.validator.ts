import { z } from "zod";
import { acceptedPriceSchema } from "./reservation.validator";

const seatNumber = z.string()
  .trim()
  .toUpperCase()
  .regex(/^[1-9][0-9]{0,2}[A-Z]$/);

export const roundTripBookingSchema = z.object({
  outboundFlightId: z.uuid().toLowerCase(),
  returnFlightId: z.uuid().toLowerCase(),
  cabin: z.enum(["ECONOMY", "BUSINESS"]),
  acceptedPrices: z.object({
    outbound: acceptedPriceSchema,
    return: acceptedPriceSchema
  }).strict(),

  passengers: z.array(z.object({
    firstName: z.string().trim().min(2).max(50),
    lastName: z.string().trim().min(2).max(50),
    outboundSeatNumber: seatNumber,
    returnSeatNumber: seatNumber
  })).min(1).max(9)

}).refine(
  (data) => data.outboundFlightId !== data.returnFlightId,
  "Flights must be different"
).refine(
  (data) => new Set(data.passengers.map(
    p => p.outboundSeatNumber
  )).size === data.passengers.length,
  "Duplicate outbound seats"
).refine(
  (data) => new Set(data.passengers.map(
    p => p.returnSeatNumber
  )).size === data.passengers.length,
  "Duplicate return seats"
);
