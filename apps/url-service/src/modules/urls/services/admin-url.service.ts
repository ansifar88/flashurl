import { z } from "zod";
import { UrlEventType } from "@flashurl/contracts";
import { AppError, ErrorCode } from "@flashurl/errors";
import { env } from "../../../config/env";
import { sequelize } from "../../../infrastructure/database/connection";
import { createOutboxEvent } from "../repositories/outbox.repository";
import {
  findPlatformUrlByIdOrShortCode,
  getPlatformUrlOverviewStats,
  getUserUrlCountsBatch,
  listPlatformUrls,
  serializeAdminUrl,
  updatePlatformUrlActive,
} from "../repositories/admin-url.repository";

const adminUrlListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(255).optional(),
  status: z.enum(["all", "active", "expired", "deleted"]).default("all"),
  userId: z.string().trim().max(64).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sortBy: z
    .enum(["createdAt", "expiresAt", "shortCode", "clicks"])
    .default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const adminUpdateUrlStatusSchema = z.object({
  isActive: z.boolean(),
});

async function recordAuditBestEffort(
  accessToken: string | undefined,
  event: {
    action: string;
    targetType: string;
    targetId: string;
    targetLabel: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  if (!accessToken) return;
  try {
    const baseUrl = env.USER_SERVICE_INTERNAL_URL.replace(/\/+$/, "");
    await fetch(`${baseUrl}/internal/admin/audit-logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${env.ACCESS_TOKEN_COOKIE_NAME}=${accessToken}`,
      },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(4_000),
    });
  } catch (error) {
    console.error("[AdminURL] Failed to record audit log:", error);
  }
}

export async function getAdminUrlsList(query: unknown) {
  const parsed = adminUrlListQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      parsed.error.issues[0]?.message,
    );
  }

  const sortBy =
    parsed.data.sortBy === "clicks" ? "createdAt" : parsed.data.sortBy;

  return listPlatformUrls({
    page: parsed.data.page,
    limit: parsed.data.limit,
    search: parsed.data.search,
    status: parsed.data.status,
    userId: parsed.data.userId,
    from: parsed.data.from,
    to: parsed.data.to,
    sortBy,
    order: parsed.data.order,
  });
}

export async function getAdminUrlDetail(idOrShortCode: string) {
  const url = await findPlatformUrlByIdOrShortCode(idOrShortCode);
  if (!url) {
    throw new AppError(ErrorCode.URL_NOT_FOUND);
  }
  return serializeAdminUrl(url);
}

export async function setAdminUrlStatus(
  idOrShortCode: string,
  isActive: boolean,
  accessToken?: string,
) {
  const updated = await sequelize.transaction(async (transaction) => {
    const existing = await findPlatformUrlByIdOrShortCode(
      idOrShortCode,
      transaction,
    );
    if (!existing) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    await updatePlatformUrlActive(existing.id, isActive, transaction);
    const reloaded = await findPlatformUrlByIdOrShortCode(
      existing.id,
      transaction,
    );
    if (!reloaded) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    await createOutboxEvent(
      {
        aggregateId: reloaded.id,
        aggregateVersion: reloaded.aggregateVersion,
        eventType: isActive ? UrlEventType.RESTORED : UrlEventType.DELETED,
        payload: isActive
          ? {
              id: reloaded.id,
              shortCode: reloaded.shortCode,
              originalUrl: reloaded.originalUrl,
              userId: reloaded.userId,
              createdAt: reloaded.createdAt.toISOString(),
              expiresAt: reloaded.expiresAt?.toISOString() ?? null,
            }
          : {
              id: reloaded.id,
              shortCode: reloaded.shortCode,
            },
      },
      transaction,
    );

    return serializeAdminUrl(reloaded);
  });

  await recordAuditBestEffort(accessToken, {
    action: "url.status.updated",
    targetType: "url",
    targetId: updated.id,
    targetLabel: `/${updated.shortCode}`,
    metadata: { isActive },
  });

  return updated;
}

export async function softDeleteAdminUrl(
  idOrShortCode: string,
  accessToken?: string,
) {
  const deleted = await sequelize.transaction(async (transaction) => {
    const existing = await findPlatformUrlByIdOrShortCode(
      idOrShortCode,
      transaction,
    );
    if (!existing) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }
    if (!existing.isActive) {
      throw new AppError(ErrorCode.URL_INACTIVE);
    }

    await updatePlatformUrlActive(existing.id, false, transaction);
    const reloaded = await findPlatformUrlByIdOrShortCode(
      existing.id,
      transaction,
    );
    if (!reloaded) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    await createOutboxEvent(
      {
        aggregateId: reloaded.id,
        aggregateVersion: reloaded.aggregateVersion,
        eventType: UrlEventType.DELETED,
        payload: {
          id: reloaded.id,
          shortCode: reloaded.shortCode,
        },
      },
      transaction,
    );

    return reloaded;
  });

  await recordAuditBestEffort(accessToken, {
    action: "url.deleted",
    targetType: "url",
    targetId: deleted.id,
    targetLabel: `/${deleted.shortCode}`,
  });

  return {
    id: deleted.id,
    isActive: false as const,
  };
}

export async function getAdminUrlOverview() {
  return getPlatformUrlOverviewStats();
}

export async function getAdminUserUrlCounts(rawUserIds: string) {
  const ids = [
    ...new Set(
      rawUserIds
        .split(",")
        .map((id) => id.trim())
        .filter((id) => /^[0-9a-f-]{36}$/i.test(id)),
    ),
  ].slice(0, 100);

  return getUserUrlCountsBatch(ids);
}
