import type { Request, Response } from "express";
import { z } from "zod";

import {
  sendVerificationEmail,
  verifyEmail
} from "../services/verification.service";

const verificationSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/)
});

export async function verify(req: Request, res: Response) {
  try {
    const result = verificationSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid verification token"
      });

      return;
    }

    const verified = await verifyEmail(result.data.token);

    if (!verified) {
      res.status(400).json({
        success: false,
        message: "Invalid or expired verification token"
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Email verified successfully"
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function resend(_req: Request, res: Response) {
  try {
    if (res.locals.user.emailVerifiedAt) {
      res.status(200).json({
        success: true,
        message: "Email is already verified"
      });

      return;
    }

    await sendVerificationEmail(res.locals.user.id);

    res.status(200).json({
      success: true,
      message: "Verification email sent"
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to send verification email"
    });
  }
}
