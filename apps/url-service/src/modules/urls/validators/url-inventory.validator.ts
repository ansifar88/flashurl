import { z } from "zod";

export const urlInventoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(["all", "active", "expired", "deleted"]).default("all"),
    search: z.string().trim().max(2048).optional(),
    sortBy: z
      .enum(["createdAt", "expiresAt", "shortCode"])
      .default("createdAt"),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export const urlExportQuerySchema = z
  .object({
    status: z.enum(["all", "active", "expired", "deleted"]).default("all"),
    search: z.string().trim().max(2048).optional(),
    sortBy: z
      .enum(["createdAt", "expiresAt", "shortCode"])
      .default("createdAt"),
    order: z.enum(["asc", "desc"]).default("desc"),
    format: z.enum(["csv", "json"]).default("csv"),
  })
  .strict();
