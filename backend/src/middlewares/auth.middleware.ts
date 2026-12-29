import { logger } from "../utils/logger";
import type {
  Request,
  Response,
  NextFunction
} from "express";

import { verifyAccessToken } from "../utils/jwt";
import { prisma } from "../config/database";

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Authentication required"
    });

    return;
  }

  let payload: ReturnType<typeof verifyAccessToken>;

  try {
    payload = verifyAccessToken(authorization.slice(7));
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token"
    });

    return;
  }

  try {
    const session = await prisma.session.findFirst({
      where: {
        id: payload.sessionId,
        userId: payload.userId,
        user: { disabledAt: null },
        revokedAt: null,
        expiresAt: {
          gt: new Date()
        }
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
            emailVerifiedAt: true,
            createdAt: true
          }
        }
      }
    });

    if (!session) {
      res.status(401).json({
        success: false,
        message: "Session expired or revoked"
      });

      return;
    }

    res.locals.user = session.user;
    res.locals.sessionId = session.id;

    next();

  } catch {
    logger.error("auth.session_lookup_failed");

    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
