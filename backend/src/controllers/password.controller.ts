import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";

import {
  forgotPassword,
  resetPassword
} from "../services/password.service";

const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254)
});

const resetSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),

  newPassword: z.string().min(15).refine(
    (password) => !bcrypt.truncates(password),
    "Password must not exceed 72 bytes"
  )
});

export async function forgot(req: Request, res: Response) {
  const result = forgotSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({
      success: false,
      message: "Invalid email address"
    });

    return;
  }

  try {
    await forgotPassword(result.data.email);
  } catch {
    logger.warn("mail.password_reset_failed");
  }

  res.setHeader("Cache-Control", "no-store");

  res.status(200).json({
    success: true,
    message: "If the email exists, a reset link has been sent"
  });
}

export async function reset(req: Request, res: Response) {
  try {
    const result = resetSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid reset data"
      });

      return;
    }

    const success = await resetPassword(
      result.data.token,
      result.data.newPassword
    );

    if (!success) {
      res.status(400).json({
        success: false,
        message: "Invalid or expired reset token"
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Password reset successfully"
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
