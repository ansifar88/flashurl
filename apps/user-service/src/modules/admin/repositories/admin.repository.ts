import { Op, QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../../../infrastructure/database/connection";
import { User, type UserRole } from "../../users/models/user.model";
import { AdminAuditLog } from "../models/admin-audit-log.model";

export interface PublicAdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListUsersParams {
  page: number;
  limit: number;
  search?: string;
  status?: "all" | "active" | "inactive";
  sortBy: "createdAt" | "name" | "email";
  order: "asc" | "desc";
}

function mapSafeUser(user: User): PublicAdminUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function listPlatformUsers(params: ListUsersParams) {
  const conditions = [];

  if (params.status === "active") {
    conditions.push({ isActive: true });
  } else if (params.status === "inactive") {
    conditions.push({ isActive: false });
  }

  if (params.search?.trim()) {
    const q = `%${params.search.trim()}%`;
    conditions.push({
      [Op.or]: [
        { name: { [Op.like]: q } },
        { email: { [Op.like]: q } },
      ],
    });
  }

  const where = conditions.length > 0 ? { [Op.and]: conditions } : {};
  const sortMap: Record<ListUsersParams["sortBy"], string> = {
    createdAt: "createdAt",
    name: "name",
    email: "email",
  };
  const offset = (params.page - 1) * params.limit;

  const { rows, count } = await User.findAndCountAll({
    where,
    attributes: [
      "id",
      "name",
      "email",
      "role",
      "isActive",
      "emailVerifiedAt",
      "createdAt",
      "updatedAt",
    ],
    order: [
      [sortMap[params.sortBy], params.order === "asc" ? "ASC" : "DESC"],
      ["id", "ASC"],
    ],
    limit: params.limit,
    offset,
  });

  return {
    data: rows.map(mapSafeUser),
    pagination: {
      page: params.page,
      limit: params.limit,
      total: count,
      totalPages: Math.ceil(count / params.limit),
    },
  };
}

export async function findSafeUserById(
  id: string,
): Promise<PublicAdminUser | null> {
  const user = await User.findByPk(id, {
    attributes: [
      "id",
      "name",
      "email",
      "role",
      "isActive",
      "emailVerifiedAt",
      "createdAt",
      "updatedAt",
    ],
  });

  return user ? mapSafeUser(user) : null;
}

export async function findUsersSummaryByIds(
  ids: string[],
): Promise<Record<string, { id: string; name: string; email: string }>> {
  if (ids.length === 0) return {};

  const rows = await User.findAll({
    where: { id: { [Op.in]: ids } },
    attributes: ["id", "name", "email"],
  });

  const map: Record<string, { id: string; name: string; email: string }> = {};
  for (const row of rows) {
    map[row.id] = { id: row.id, name: row.name, email: row.email };
  }
  return map;
}

export async function updateUserActiveStatus(
  userId: string,
  isActive: boolean,
  transaction: Transaction,
): Promise<void> {
  await User.update(
    { isActive },
    {
      where: { id: userId },
      transaction,
    },
  );
}

export async function getUserOverviewStats() {
  const [totalUsers, activeUsers, trendRows] = await Promise.all([
    User.count(),
    User.count({ where: { isActive: true } }),
    sequelize.query<{ date: string; count: number | string }>(
      `
        SELECT
          DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
          COUNT(*) AS count
        FROM users
        WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)
        GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
        ORDER BY date ASC
      `,
      { type: QueryTypes.SELECT },
    ),
  ]);

  return {
    totalUsers,
    activeUsers,
    userRegistrationTrends: trendRows.map((row) => ({
      date: row.date,
      count: Number(row.count),
    })),
  };
}

export interface CreateAuditLogInput {
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string | null;
  result?: string;
  metadata?: Record<string, unknown> | null;
}

export async function createAdminAuditLog(
  input: CreateAuditLogInput,
  transaction?: Transaction,
): Promise<AdminAuditLog> {
  return AdminAuditLog.create(
    {
      actorId: input.actorId,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: input.targetLabel,
      result: input.result ?? "success",
      metadata: input.metadata ?? null,
    },
    ...(transaction ? [{ transaction }] : []),
  );
}

export interface ListActivityParams {
  page: number;
  limit: number;
  action?: string;
  from?: string;
  to?: string;
}

export async function listAdminAuditLogs(params: ListActivityParams) {
  const conditions = [];

  if (params.action?.trim()) {
    conditions.push({ action: params.action.trim() });
  }
  if (params.from) {
    conditions.push({ createdAt: { [Op.gte]: new Date(`${params.from}T00:00:00.000Z`) } });
  }
  if (params.to) {
    const end = new Date(`${params.to}T23:59:59.999Z`);
    conditions.push({ createdAt: { [Op.lte]: end } });
  }

  const where = conditions.length > 0 ? { [Op.and]: conditions } : {};
  const offset = (params.page - 1) * params.limit;

  const { rows, count } = await AdminAuditLog.findAndCountAll({
    where,
    order: [["createdAt", "DESC"]],
    limit: params.limit,
    offset,
  });

  return {
    data: rows.map((row) => ({
      id: row.id,
      actorId: row.actorId,
      actorName: row.actorName,
      actorEmail: row.actorEmail,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      targetLabel: row.targetLabel,
      result: row.result,
      metadata: row.metadata,
      createdAt: row.createdAt,
    })),
    pagination: {
      page: params.page,
      limit: params.limit,
      total: count,
      totalPages: Math.ceil(count / params.limit),
    },
  };
}
