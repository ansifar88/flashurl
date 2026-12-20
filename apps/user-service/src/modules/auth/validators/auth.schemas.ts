import { z } from "zod";

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .max(254, "Email must not exceed 254 characters"),
});

export const resetPasswordSchema = z.object({
  token: z
    .string()
    .trim()
    .min(16, "Invalid reset token")
    .max(256, "Invalid reset token"),
  newPassword: z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .max(128, "Password must not exceed 128 characters"),
});

export const verifyEmailSchema = z.object({
  token: z
    .string()
    .trim()
    .min(16, "Invalid verification token")
    .max(256, "Invalid verification token"),
});
