import { z } from "zod";

export const flightSearchSchema = z.object({
  from: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),

  to: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),

  date: z.iso.date(),

  passengers: z.coerce.number()
    .int().min(1).max(9).default(1),

  cabin: z.enum([
    "ECONOMY",
    "BUSINESS"
  ]).default("ECONOMY"),

  sort: z.enum([
    "price",
    "departure"
  ]).default("departure"),

  maxPriceMinor: z.coerce.number()
    .int().positive().max(2000000000).optional()

}).refine(
  (data) => data.from !== data.to,
  {
    message: "Departure and arrival airports must be different",
    path: ["to"]
  }
);
