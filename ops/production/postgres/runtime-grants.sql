-- Apply after each Prisma migration as the role that owns the application tables.
BEGIN;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM skyreserve_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM skyreserve_app;

GRANT SELECT ON
  public."Airport", public."Airline", public."Aircraft"
  TO skyreserve_app;

GRANT SELECT, INSERT ON
  public."RoundTrip", public."Passenger", public."Ticket"
  TO skyreserve_app;

GRANT SELECT, INSERT, UPDATE ON public."Session"
  TO skyreserve_app;

GRANT SELECT ON public."User" TO skyreserve_app;
-- Prisma includes the default role in INSERT. Restrict registration to USER at the database boundary.
GRANT INSERT (id, "firstName", "lastName", email, "passwordHash", role, "createdAt", "updatedAt"),
      UPDATE ("passwordHash", "emailVerifiedAt", "lastLoginAt", "disabledAt", "updatedAt")
  ON public."User" TO skyreserve_app;

ALTER TABLE public."User" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS skyreserve_app_read_users ON public."User";
DROP POLICY IF EXISTS skyreserve_app_register_users ON public."User";
DROP POLICY IF EXISTS skyreserve_app_update_users ON public."User";
CREATE POLICY skyreserve_app_read_users ON public."User"
  FOR SELECT TO skyreserve_app USING (true);
CREATE POLICY skyreserve_app_register_users ON public."User"
  FOR INSERT TO skyreserve_app WITH CHECK (role = 'USER');
CREATE POLICY skyreserve_app_update_users ON public."User"
  FOR UPDATE TO skyreserve_app USING (true) WITH CHECK (true);

GRANT SELECT, INSERT ON public."Flight", public."Seat", public."Reservation", public."BookingIdempotency"
  TO skyreserve_app;
GRANT UPDATE ("economyPriceMinor", "businessPriceMinor", "availableEconomy", "availableBusiness", status, "updatedAt")
  ON public."Flight" TO skyreserve_app;
GRANT UPDATE (status, "updatedAt") ON public."Seat" TO skyreserve_app;
GRANT UPDATE (status, "cancelledAt", "updatedAt") ON public."Reservation" TO skyreserve_app;
GRANT UPDATE ("reservationId", "roundTripId") ON public."BookingIdempotency" TO skyreserve_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public."PasswordResetToken", public."EmailVerificationToken", public."RateLimitBucket"
  TO skyreserve_app;

GRANT USAGE ON TYPE
  public."Role", public."FlightStatus", public."CabinClass", public."SeatStatus",
  public."ReservationStatus", public."TripLeg"
  TO skyreserve_app;

COMMIT;
