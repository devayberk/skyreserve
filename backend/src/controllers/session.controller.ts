import type { Request, Response } from "express";
import { z } from "zod";
import { sendRateLimited } from "../middlewares/rate-limit.middleware";
import { RateLimitedError } from "../services/rate-limit.service";
import { logger } from "../utils/logger";

import {
  refreshSession,
  revokeSession
} from "../services/session.service";

const refreshSchema = z.object({
  refreshToken: z.string().regex(/^[a-f0-9]{64}$/)
});

export async function refresh(req: Request, res: Response) {
  try {
    const result = refreshSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid refresh token"
      });

      return;
    }

    const tokens = await refreshSession(
      result.data.refreshToken
    );

    if (!tokens) {
      res.status(401).json({
        success: false,
        message: "Invalid or expired refresh token"
      });

      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      ...tokens
    });

  } catch (error) {
    if (error instanceof RateLimitedError) {
      sendRateLimited(res, error.retryAfter);
      return;
    }

    logger.error("auth.session_refresh_failed");

    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function logout(_req: Request, res: Response) {
  try {
    await revokeSession(res.locals.sessionId);

    res.status(200).json({
      success: true,
      message: "Logout successful"
    });

  } catch {
    logger.error("auth.logout_failed");

    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
