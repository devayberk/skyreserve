import { z } from "zod";
import bcrypt from "bcryptjs";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),

  password: z.string().min(1).refine(
    (password) => !bcrypt.truncates(password),
    "Invalid password"
  )
});
