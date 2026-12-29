import type { Request, Response } from "express";

export function getProfile(_req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");

  res.status(200).json({
    success: true,
    user: res.locals.user
  });
}
