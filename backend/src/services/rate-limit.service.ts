import { createHmac } from "node:crypto";
import { prisma } from "../config/database";
import { logger } from "../utils/logger";

const windowSeconds = 15 * 60;
const jwtSecret = process.env.JWT_ACCESS_SECRET;
if (!jwtSecret || jwtSecret.length < 64) {
  throw new Error("JWT_ACCESS_SECRET is missing or too short");
}
const keySecret = createHmac("sha256", jwtSecret)
  .update("SkyReserve rate limit keys v1")
  .digest();

export class RateLimitedError extends Error {
  constructor(public readonly retryAfter: number) {
    super("Rate limit exceeded");
  }
}

export async function consumeRateLimit(bucket: string, identity: string, limit: number) {
  const keyHash = createHmac("sha256", keySecret)
    .update(JSON.stringify([bucket, identity]))
    .digest("hex");

  // Every replica uses the same database clock and an atomic, capped increment.
  const [result] = await prisma.$queryRaw<{ retryAfter: number }[]>`
    WITH timing AS (
      SELECT
        statement_timestamp() AT TIME ZONE 'UTC' AS now,
        ${windowSeconds}::integer * interval '1 second' AS duration
    ), bucket AS (
      SELECT now, date_bin(duration, now, timestamp '2000-01-01') + duration AS expires
      FROM timing
    ), hit AS (
      INSERT INTO "RateLimitBucket" ("keyHash", "expiresAt", "count")
      SELECT ${keyHash}, expires, 1 FROM bucket
      ON CONFLICT ("keyHash", "expiresAt") DO UPDATE SET
        "count" = "RateLimitBucket"."count" + 1
      WHERE "RateLimitBucket"."count" < ${limit}::integer
      RETURNING 1
    )
    SELECT CASE WHEN EXISTS(SELECT 1 FROM hit) THEN 0
      ELSE greatest(1, ceil(extract(epoch FROM expires - now)))::integer
    END AS "retryAfter"
    FROM bucket
  `;

  if (result.retryAfter > 0) throw new RateLimitedError(result.retryAfter);
}

export function startRateLimitCleanup() {
  const timer = setInterval(async () => {
    try {
      // Skip locked rows so cleanup jobs on multiple instances can run concurrently.
      await prisma.$executeRaw`
        DELETE FROM "RateLimitBucket" AS expired
        USING (
          SELECT "keyHash", "expiresAt"
          FROM "RateLimitBucket"
          WHERE "expiresAt" < (statement_timestamp() AT TIME ZONE 'UTC') - interval '15 minutes'
          ORDER BY "expiresAt"
          LIMIT 5000
          FOR UPDATE SKIP LOCKED
        ) AS batch
        WHERE expired."keyHash" = batch."keyHash" AND expired."expiresAt" = batch."expiresAt"
      `;
    } catch {
      logger.error("rate_limit.cleanup_failed");
    }
  }, 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
