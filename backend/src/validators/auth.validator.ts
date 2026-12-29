import { z } from "zod";
import bcrypt from "bcryptjs";

export const registerSchema = z.object({
  firstName: z.string().trim().min(2).max(50),

  lastName: z.string().trim().min(2).max(50),

  email: z.string().trim().toLowerCase().email().max(254),

  password: z.string().min(15).refine(
    (password) => !bcrypt.truncates(password),
    "Password must not exceed 72 bytes"
  )
});
