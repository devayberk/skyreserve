import type { Request, Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { changePassword } from "../services/change-password.service";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).refine(
    (password) => !bcrypt.truncates(password)
  ),

  newPassword: z.string().min(15).refine(
    (password) => !bcrypt.truncates(password)
  )
}).refine(
  (data) => data.currentPassword !== data.newPassword,
  {
    message: "New password must be different",
    path: ["newPassword"]
  }
);

export async function change(req: Request, res: Response) {
  try {
    const result = changePasswordSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid password data"
      });

      return;
    }

    const success = await changePassword(
      res.locals.user.id,
      result.data.currentPassword,
      result.data.newPassword
    );

    if (!success) {
      res.status(400).json({
        success: false,
        message: "Current password is incorrect or has changed"
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Password changed successfully. Please log in again."
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
