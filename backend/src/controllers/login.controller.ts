import { logger } from "../utils/logger";
import type { Request, Response } from "express";
import { loginSchema } from "../validators/login.validator";
import { loginUser } from "../services/login.service";

export async function login(req: Request, res: Response) {
  try {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid login data"
      });

      return;
    }

    const session = await loginUser(
      result.data.email,
      result.data.password
    );

    if (!session) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });

      return;
    }

    res.setHeader("Cache-Control", "no-store");

    res.status(200).json({
      success: true,
      message: "Login successful",
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      user: session.user
    });

  } catch {
    logger.error("auth.login_failed");

    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
