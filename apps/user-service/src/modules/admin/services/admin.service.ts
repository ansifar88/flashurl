import { z } from "zod";
import { AppError, ErrorCode } from "@flashurl/errors";
import { sequelize } from "../../../infrastructure/database/connection";
import {
  findUserById,
  incrementUserTokenVersion,
} from "../../users/repositories/user.repository";
import { revokeAllUserSessions } from "../../auth/repositories/session.repository";
import {
  createAdminAuditLog,
  findSafeUserById,
  findUsersSummaryByIds,
  getUserOverviewStats,
  listAdminAuditLogs,
  listPlatformUsers,
  updateUserActiveStatus,
} from "../repositories/admin.repository";

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  sortBy: z.enum(["createdAt", "name", "email", "urlCount"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const updateUserStatusBodySchema = z.object({
  isActive: z.boolean(),
});

const listActivityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().max(80).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const createAuditLogBodySchema = z.object({
  action: z.string().trim().min(1).max(80),
  targetType: z.string().trim().min(1).max(40),
  targetId: z.string().trim().max(64).nullable().default(null),
  targetLabel: z.string().trim().max(255).nullable().default(null),
  result: z.string().trim().max(20).optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export interface AdminActor {
  id: string;
  name: string;
  email: string;
}

export async function getAdminUsersList(query: unknown) {
  const parsed = listUsersQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      parsed.error.issues[0]?.message,
    );
  }

  const sortBy =
    parsed.data.sortBy === "urlCount" ? "createdAt" : parsed.data.sortBy;

  return listPlatformUsers({
    page: parsed.data.page,
    limit: parsed.data.limit,
    search: parsed.data.search,
    status: parsed.data.status,
    sortBy,
    order: parsed.data.order,
  });
}

export async function getAdminUserById(userId: string) {
  const user = await findSafeUserById(userId);
  if (!user) {
    throw new AppError(ErrorCode.USER_NOT_FOUND);
  }
  return user;
}

export async function setAdminUserStatus(
  targetUserId: string,
  isActive: boolean,
  actor: AdminActor,
) {
  if (targetUserId === actor.id) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      "Administrators cannot change their own active status",
    );
  }

  return sequelize.transaction(async (transaction) => {
    const target = await findUserById(targetUserId, transaction);
    if (!target) {
      throw new AppError(ErrorCode.USER_NOT_FOUND);
    }

    await updateUserActiveStatus(target.id, isActive, transaction);

    if (!isActive) {
      await revokeAllUserSessions(target.id, undefined, transaction);
      await incrementUserTokenVersion(target.id, transaction);
    }

    await createAdminAuditLog(
      {
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        action: "user.status.updated",
        targetType: "user",
        targetId: target.id,
        targetLabel: target.email,
        result: "success",
        metadata: { isActive },
      },
      transaction,
    );

    const updated = await findSafeUserById(target.id);
    if (!updated) {
      throw new AppError(ErrorCode.USER_NOT_FOUND);
    }
    return updated;
  });
}

export async function getUsersOverview() {
  return getUserOverviewStats();
}

export async function getAdminActivityLogs(query: unknown) {
  const parsed = listActivityQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      parsed.error.issues[0]?.message,
    );
  }

  return listAdminAuditLogs(parsed.data);
}

export async function recordAdminAuditEvent(
  actor: AdminActor,
  body: unknown,
) {
  const parsed = createAuditLogBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      parsed.error.issues[0]?.message,
    );
  }

  return createAdminAuditLog({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: parsed.data.action,
    targetType: parsed.data.targetType,
    targetId: parsed.data.targetId,
    targetLabel: parsed.data.targetLabel,
    result: parsed.data.result ?? "success",
    metadata: parsed.data.metadata ?? null,
  });
}

export async function getUsersBatchSummary(rawIds: string) {
  const ids = [
    ...new Set(
      rawIds
        .split(",")
        .map((id) => id.trim())
        .filter((id) => /^[0-9a-f-]{36}$/i.test(id)),
    ),
  ].slice(0, 100);

  return findUsersSummaryByIds(ids);
}
