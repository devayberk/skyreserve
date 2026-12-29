import type { RequestHandler, Response } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import { isIP } from "node:net";
import { z } from "zod";
import { consumeRateLimit, RateLimitedError } from "../services/rate-limit.service";
import { logger } from "../utils/logger";

const selectors = {
  email: z.string().trim().toLowerCase().email().max(254),
  token: z.string().regex(/^[a-f0-9]{64}$/)
};

const addressPolicies = {
  login: { limit: 40, target: { field: "email", limit: 10 } },
  register: { limit: 20, target: { field: "email", limit: 5 } },
  "forgot-password": { limit: 20, target: { field: "email", limit: 5 } },
  "reset-password": { limit: 25, target: { field: "token", limit: 10 } },
  "verify-email": { limit: 25, target: { field: "token", limit: 10 } },
  refresh: { limit: 120 },
} as const;

const userPolicies = {
  "resend-verification": 5,
  "change-password": 5,
  booking: 15,
  cancellation: 10,
} as const;

export function sendRateLimited(res: Response, retryAfter: number) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Retry-After", String(retryAfter));
  res.status(429).json({
    success: false,
    code: "RATE_LIMITED",
    message: "Too many requests. Wait before trying again.",
    retryAfter
  });
}

function rateLimitFailure(res: Response, error: unknown) {
  if (error instanceof RateLimitedError) {
    sendRateLimited(res, error.retryAfter);
    return;
  }

  logger.error("rate_limit.store_failed");
  res.setHeader("Cache-Control", "no-store");
  res.status(503).json({
    success: false,
    message: "This service is temporarily unavailable. Try again later."
  });
}

export function rateLimitByAddress(operation: keyof typeof addressPolicies): RequestHandler {
  const policy = addressPolicies[operation];

  return async (req, res, next) => {
    // Only the trusted frontend middleware can populate this local value.
    const forwarded = res.locals.rateLimitAddress;
    const address = typeof forwarded === "string" && isIP(forwarded)
      ? forwarded
      : req.socket.remoteAddress;

    try {
      const source = address && isIP(address) ? ipKeyGenerator(address) : "unknown";
      await consumeRateLimit(`${operation}:address`, source, policy.limit);

      if ("target" in policy) {
        const { field, limit } = policy.target;
        const identity = selectors[field].safeParse(req.body?.[field]);
        if (identity.success) {
          await consumeRateLimit(`${operation}:${field}`, identity.data, limit);
        }
      }
    } catch (error) {
      rateLimitFailure(res, error);
      return;
    }

    next();
  };
}

export function rateLimitByUser(operation: keyof typeof userPolicies): RequestHandler {
  return async (_req, res, next) => {
    try {
      await consumeRateLimit(`${operation}:user`, res.locals.user.id, userPolicies[operation]);
    } catch (error) {
      rateLimitFailure(res, error);
      return;
    }

    next();
  };
}
