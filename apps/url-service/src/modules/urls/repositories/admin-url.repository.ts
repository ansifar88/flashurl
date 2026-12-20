import { literal, Op, QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../../../infrastructure/database/connection";
import { Url } from "../models/url.model";
import type { UrlInventoryStatus } from "./url.repository";

export interface AdminUrlRecord {
  id: string;
  shortCode: string;
  originalUrl: string;
  userId: string | null;
  expiresAt: Date | null;
  isActive: boolean;
  customAlias: boolean;
  status: "active" | "expired" | "deleted";
  createdAt: Date;
  updatedAt: Date;
}

export interface ListAdminUrlsParams {
  page: number;
  limit: number;
  search?: string;
  status: UrlInventoryStatus;
  userId?: string;
  from?: string;
  to?: string;
  sortBy: "createdAt" | "expiresAt" | "shortCode";
  order: "asc" | "desc";
}

function mapAdminUrl(url: Url, now: Date): AdminUrlRecord {
  let status: AdminUrlRecord["status"];
  if (!url.isActive) {
    status = "deleted";
  } else if (url.expiresAt && url.expiresAt.getTime() <= now.getTime()) {
    status = "expired";
  } else {
    status = "active";
  }

  return {
    id: url.id,
    shortCode: url.shortCode,
    originalUrl: url.originalUrl,
    userId: url.userId,
    expiresAt: url.expiresAt,
    isActive: url.isActive,
    customAlias: url.customAlias,
    status,
    createdAt: url.createdAt,
    updatedAt: url.updatedAt,
  };
}

export async function listPlatformUrls(params: ListAdminUrlsParams) {
  const now = new Date();
  const conditions = [];

  if (params.userId?.trim()) {
    conditions.push({ userId: params.userId.trim() });
  }

  if (params.status === "active") {
    conditions.push({
      isActive: true,
      [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }],
    });
  } else if (params.status === "expired") {
    conditions.push({
      isActive: true,
      expiresAt: { [Op.lte]: now },
    });
  } else if (params.status === "deleted") {
    conditions.push({ isActive: false });
  }

  if (params.search?.trim()) {
    const q = `%${params.search.trim()}%`;
    conditions.push({
      [Op.or]: [
        { shortCode: { [Op.like]: q } },
        { originalUrl: { [Op.like]: q } },
      ],
    });
  }

  if (params.from) {
    conditions.push({
      createdAt: { [Op.gte]: new Date(`${params.from}T00:00:00.000Z`) },
    });
  }

  if (params.to) {
    conditions.push({
      createdAt: { [Op.lte]: new Date(`${params.to}T23:59:59.999Z`) },
    });
  }

  const where = conditions.length > 0 ? { [Op.and]: conditions } : {};
  const sortMap: Record<ListAdminUrlsParams["sortBy"], string> = {
    createdAt: "createdAt",
    expiresAt: "expiresAt",
    shortCode: "shortCode",
  };
  const offset = (params.page - 1) * params.limit;

  const { rows, count } = await Url.findAndCountAll({
    where,
    order: [
      [sortMap[params.sortBy], params.order === "asc" ? "ASC" : "DESC"],
      ["id", "ASC"],
    ],
    limit: params.limit,
    offset,
  });

  return {
    data: rows.map((url) => mapAdminUrl(url, now)),
    pagination: {
      page: params.page,
      limit: params.limit,
      total: count,
      totalPages: Math.ceil(count / params.limit),
    },
  };
}

export async function findPlatformUrlByIdOrShortCode(
  idOrShortCode: string,
  transaction?: Transaction,
): Promise<Url | null> {
  return Url.findOne({
    where: {
      [Op.or]: [{ id: idOrShortCode }, { shortCode: idOrShortCode }],
    },
    ...(transaction
      ? {
          transaction,
          lock: transaction.LOCK.UPDATE,
        }
      : {}),
  });
}

export function serializeAdminUrl(url: Url): AdminUrlRecord {
  return mapAdminUrl(url, new Date());
}

export async function updatePlatformUrlActive(
  id: string,
  isActive: boolean,
  transaction: Transaction,
): Promise<void> {
  await Url.update(
    {
      isActive,
      aggregateVersion: literal("aggregate_version + 1"),
    },
    {
      where: { id },
      transaction,
    },
  );
}

export async function getPlatformUrlOverviewStats() {
  const [countsRows, trendRows] = await Promise.all([
    sequelize.query<{
      totalUrls: number | string;
      activeUrls: number | string;
      expiredUrls: number | string;
      deletedUrls: number | string;
      guestUrls: number | string;
      registeredUserUrls: number | string;
    }>(
      `
        SELECT
          COUNT(*) AS totalUrls,
          SUM(CASE WHEN is_active = true AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP(3)) THEN 1 ELSE 0 END) AS activeUrls,
          SUM(CASE WHEN is_active = true AND expires_at IS NOT NULL AND expires_at <= UTC_TIMESTAMP(3) THEN 1 ELSE 0 END) AS expiredUrls,
          SUM(CASE WHEN is_active = false THEN 1 ELSE 0 END) AS deletedUrls,
          SUM(CASE WHEN user_id IS NULL THEN 1 ELSE 0 END) AS guestUrls,
          SUM(CASE WHEN user_id IS NOT NULL THEN 1 ELSE 0 END) AS registeredUserUrls
        FROM urls
      `,
      { type: QueryTypes.SELECT },
    ),
    sequelize.query<{ date: string; count: number | string }>(
      `
        SELECT
          DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
          COUNT(*) AS count
        FROM urls
        WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)
        GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
        ORDER BY date ASC
      `,
      { type: QueryTypes.SELECT },
    ),
  ]);

  const counts = countsRows[0];
  return {
    totalUrls: Number(counts?.totalUrls ?? 0),
    activeUrls: Number(counts?.activeUrls ?? 0),
    expiredUrls: Number(counts?.expiredUrls ?? 0),
    deletedUrls: Number(counts?.deletedUrls ?? 0),
    guestUrls: Number(counts?.guestUrls ?? 0),
    registeredUserUrls: Number(counts?.registeredUserUrls ?? 0),
    urlCreationTrends: trendRows.map((row) => ({
      date: row.date,
      count: Number(row.count),
    })),
  };
}

export async function getUserUrlCountsBatch(
  userIds: string[],
): Promise<Record<string, number>> {
  if (userIds.length === 0) return {};

  const rows = await sequelize.query<{
    userId: string;
    urlCount: number | string;
  }>(
    `
      SELECT
        user_id AS userId,
        COUNT(*) AS urlCount
      FROM urls
      WHERE user_id IN (:userIds)
      GROUP BY user_id
    `,
    {
      replacements: { userIds },
      type: QueryTypes.SELECT,
    },
  );

  const result: Record<string, number> = {};
  for (const row of rows) {
    result[row.userId] = Number(row.urlCount);
  }
  return result;
}
