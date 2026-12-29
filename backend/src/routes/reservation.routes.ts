import { Router, type RequestHandler } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { rateLimitByUser } from "../middlewares/rate-limit.middleware";
import { idempotencyKeySchema } from "../validators/reservation.validator";

import {
  createBooking,
  bookingAttemptDetails,
  myReservations,
  bookingDetails
} from "../controllers/reservation.controller";

import { cancelBooking } from "../controllers/cancellation.controller";

import {
  createRoundTripBooking,
  roundTripDetails
} from "../controllers/round-trip-booking.controller";

const router = Router();

const bookingLimiter = rateLimitByUser("booking");
const cancellationLimiter = rateLimitByUser("cancellation");

const requireBookingKey: RequestHandler = (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");

  const result = idempotencyKeySchema.safeParse(req.get("Idempotency-Key"));
  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "A valid UUID Idempotency-Key header is required"
    });
    return;
  }

  res.locals.idempotencyKey = result.data;
  next();
};

router.post("/", authenticate, bookingLimiter, requireBookingKey, createBooking);
router.get("/", authenticate, myReservations);
router.get("/idempotency", authenticate, requireBookingKey, bookingAttemptDetails);

router.post("/round-trip", authenticate, bookingLimiter, requireBookingKey, createRoundTripBooking);
router.get("/round-trip/:tripId", authenticate, roundTripDetails);

router.get("/:pnr", authenticate, bookingDetails);
router.post("/:pnr/cancel", authenticate, cancellationLimiter, cancelBooking);

export default router;
