import { z } from "zod";

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(100, "Name must not exceed 100 characters")
      .optional(),
    email: z
      .string()
      .trim()
      .email("Invalid email address")
      .max(254, "Email must not exceed 254 characters")
      .optional(),
  })
  .strict()
  .refine((data) => data.name !== undefined || data.email !== undefined, {
    message: "At least one field must be provided",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required")
      .max(128, "Password must not exceed 128 characters"),
    newPassword: z
      .string()
      .min(8, "New password must contain at least 8 characters")
      .max(128, "New password must not exceed 128 characters"),
  })
  .strict()
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must be different from current password",
    path: ["newPassword"],
  });

export const deleteAccountSchema = z
  .object({
    password: z
      .string()
      .min(1, "Password confirmation is required")
      .max(128, "Password must not exceed 128 characters"),
  })
  .strict();
