-- CreateEnum
CREATE TYPE "TripLeg" AS ENUM ('OUTBOUND', 'RETURN');

-- AlterTable
ALTER TABLE "Reservation" ADD COLUMN     "roundTripId" TEXT,
ADD COLUMN     "tripLeg" "TripLeg";

-- CreateTable
CREATE TABLE "RoundTrip" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoundTrip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RoundTrip_userId_idx" ON "RoundTrip"("userId");

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_roundTripId_fkey" FOREIGN KEY ("roundTripId") REFERENCES "RoundTrip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoundTrip" ADD CONSTRAINT "RoundTrip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
