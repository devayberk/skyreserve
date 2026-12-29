import type { Request, Response, NextFunction } from "express";

export function requireAdmin(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (
    res.locals.user?.role !== "ADMIN" ||
    !res.locals.user?.emailVerifiedAt
  ) {
    res.status(403).json({
      success: false,
      message: "Admin access required"
    });

    return;
  }

  next();
}
