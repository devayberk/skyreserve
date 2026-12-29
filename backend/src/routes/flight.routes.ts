import { Router } from "express";
import { search } from "../controllers/flight.controller";
import { getSeats } from "../controllers/seat.controller";
import { searchRoundTrip } from "../controllers/round-trip.controller";

const router = Router();

router.get("/search", search);
router.get("/round-trip", searchRoundTrip);
router.get("/:flightId/seats", getSeats);

export default router;
