import { z } from "@/lib/zod";

const email = z.string().trim().toLowerCase()
  .max(254, "Enter an email address with no more than 254 characters.")
  .pipe(z.email("Enter a valid email address."));

const fitsPasswordLimit = (value: string) => new TextEncoder().encode(value).length <= 72;
const currentPassword = z.string()
  .min(1, "Enter your password.")
  .refine(fitsPasswordLimit, "Use no more than 72 bytes.");
const newPassword = z.string()
  .min(15, "Use at least 15 characters.")
  .refine(fitsPasswordLimit, "Use no more than 72 bytes. Some characters take more than one byte.");
const confirmation = z.string().min(1, "Confirm your password.");

export const loginSchema = z.object({ email, password: currentPassword });

export const registerSchema = z.object({
  firstName: z.string().trim().min(2, "Enter at least 2 characters.").max(50, "Enter no more than 50 characters."),
  lastName: z.string().trim().min(2, "Enter at least 2 characters.").max(50, "Enter no more than 50 characters."),
  email,
  password: newPassword,
  confirmPassword: confirmation,
}).refine((values) => values.password === values.confirmPassword, {
  path: ["confirmPassword"],
  message: "The passwords must match.",
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  newPassword,
  confirmPassword: confirmation,
}).refine((values) => values.newPassword === values.confirmPassword, {
  path: ["confirmPassword"],
  message: "The passwords must match.",
});

export const changePasswordSchema = resetPasswordSchema.safeExtend({
  currentPassword,
}).refine((values) => values.currentPassword !== values.newPassword, {
  path: ["newPassword"],
  message: "Choose a password different from your current password.",
});
