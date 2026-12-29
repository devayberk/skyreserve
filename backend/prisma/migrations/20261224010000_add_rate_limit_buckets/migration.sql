CREATE TABLE "RateLimitBucket" (
    "keyHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL CHECK ("count" > 0),

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("keyHash", "expiresAt")
);

CREATE INDEX "RateLimitBucket_expiresAt_idx" ON "RateLimitBucket"("expiresAt");
