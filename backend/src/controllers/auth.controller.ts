import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client";
import { registerSchema } from "../validators/auth.validator";
import { registerUser } from "../services/auth.service";
import { sendVerificationEmail } from "../services/verification.service";

export async function register(req: Request, res: Response) {
  try {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid registration data",
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      });

      return;
    }

    const user = await registerUser(result.data);

    let verificationEmailSent = false;

    try {
      await sendVerificationEmail(user.id);
      verificationEmailSent = true;
    } catch {
      logger.warn("mail.verification_failed");
    }

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      verificationEmailSent,
      user
    });

  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      res.status(409).json({
        success: false,
        message: "Email is already registered"
      });

      return;
    }

    logger.error("auth.register_failed");

    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
