CREATE TABLE "BookingIdempotency" (
    "userId" TEXT NOT NULL,
    "key" UUID NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "reservationId" TEXT,
    "roundTripId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingIdempotency_pkey" PRIMARY KEY ("userId", "key"),
    CONSTRAINT "BookingIdempotency_at_most_one_result_check"
        CHECK ("reservationId" IS NULL OR "roundTripId" IS NULL)
);

CREATE UNIQUE INDEX "BookingIdempotency_reservationId_key" ON "BookingIdempotency"("reservationId");
CREATE UNIQUE INDEX "BookingIdempotency_roundTripId_key" ON "BookingIdempotency"("roundTripId");

ALTER TABLE "BookingIdempotency" ADD CONSTRAINT "BookingIdempotency_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookingIdempotency" ADD CONSTRAINT "BookingIdempotency_reservationId_fkey"
    FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BookingIdempotency" ADD CONSTRAINT "BookingIdempotency_roundTripId_fkey"
    FOREIGN KEY ("roundTripId") REFERENCES "RoundTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
