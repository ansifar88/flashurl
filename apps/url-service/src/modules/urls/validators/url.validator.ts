import { z } from "zod";
import { SHORT_CODE_REGEX } from "@flashurl/contracts";

export const createUrlSchema = z
  .object({
    originalUrl: z
      .string()
      .trim()
      .url()
      .max(2048)
      .refine(
        (value) => ["http:", "https:"].includes(new URL(value).protocol),
        "Only HTTP and HTTPS URLs are allowed",
      ),

    expiresAt: z
      .string()
      .datetime({ offset: true })
      .nullable()
      .optional(),

    customAlias: z
      .string()
      .trim()
      .min(3, "Custom alias must be at least 3 characters")
      .max(16, "Custom alias must not exceed 16 characters")
      .regex(
        SHORT_CODE_REGEX,
        "Custom alias may contain letters, numbers, hyphens, and underscores, and must start and end with a letter or number",
      )
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      !data.expiresAt || new Date(data.expiresAt).getTime() > Date.now(),
    {
      message: "Expiry date must be in the future",
      path: ["expiresAt"],
    },
  );

export const restoreUrlSchema = z
  .object({
    expiresAt: z
      .string()
      .datetime({ offset: true })
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      !data.expiresAt || new Date(data.expiresAt).getTime() > Date.now(),
    {
      message: "Expiry date must be in the future",
      path: ["expiresAt"],
    },
  );

export const bulkDeleteSchema = z
  .object({
    shortCodes: z
      .array(z.string().trim().regex(SHORT_CODE_REGEX, "Invalid short code"))
      .min(1, "Select at least one URL")
      .max(50, "Cannot deactivate more than 50 URLs at once")
      .transform((codes) => [...new Set(codes)]),
  })
  .strict();

export const aliasAvailabilityQuerySchema = z
  .object({
    alias: z.string().trim().min(1).max(64),
  })
  .strict();

export const qrCodeQuerySchema = z
  .object({
    format: z.enum(["svg", "png"]).default("svg"),
    size: z.coerce.number().int().min(128).max(1024).default(256),
  })
  .strict();

export type CreateUrlInput = z.infer<typeof createUrlSchema>;
export type RestoreUrlInput = z.infer<typeof restoreUrlSchema>;
export type BulkDeleteInput = z.infer<typeof bulkDeleteSchema>;
