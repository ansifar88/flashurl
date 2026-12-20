import { Url } from "../models/url.model";
import type { Transaction } from "sequelize";
import { Op, literal } from "sequelize";

interface CreateUrlRecord {
  shortCode: string;
  originalUrl: string;
  expiresAt: Date | null;
  userId: string | null;
  customAlias?: boolean;
}

export interface UrlStatistics {
  totalUrls: number;
  guestUrls: number;
  registeredUserUrls: number;
}

export type UrlInventoryStatus = "all" | "active" | "expired" | "deleted";

export type UrlInventorySortBy = "createdAt" | "expiresAt" | "shortCode";

export interface UrlInventoryFilterOptions {
  userId: string;
  status: UrlInventoryStatus;
  search?: string;
  sortBy: UrlInventorySortBy;
  order: "asc" | "desc";
}

export interface UrlInventoryOptions extends UrlInventoryFilterOptions {
  page: number;
  limit: number;
}

export interface UrlInventoryItem {
  id: string;
  shortCode: string;
  originalUrl: string;
  expiresAt: Date | null;
  isActive: boolean;
  customAlias: boolean;
  createdAt: Date;
  updatedAt: Date;
  status: "active" | "expired" | "deleted";
}

export interface UrlInventoryResult {
  data: UrlInventoryItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function buildInventoryQueryParts(
  options: UrlInventoryFilterOptions,
  now: Date,
) {
  const conditions = [];

  if (options.status === "active") {
    conditions.push({
      isActive: true,
      [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }],
    });
  }

  if (options.status === "expired") {
    conditions.push({
      isActive: true,
      expiresAt: { [Op.lte]: now },
    });
  }

  if (options.status === "deleted") {
    conditions.push({
      isActive: false,
    });
  }

  if (options.search?.trim()) {
    const search = options.search.trim();

    conditions.push({
      [Op.or]: [
        { shortCode: { [Op.like]: `%${search}%` } },
        { originalUrl: { [Op.like]: `%${search}%` } },
      ],
    });
  }

  const where = {
    userId: options.userId,
    ...(conditions.length > 0 ? { [Op.and]: conditions } : {}),
  };

  const sortFields: Record<UrlInventorySortBy, string> = {
    createdAt: "createdAt",
    expiresAt: "expiresAt",
    shortCode: "shortCode",
  };

  return {
    where,
    sortField: sortFields[options.sortBy],
    sortOrder: options.order === "asc" ? "ASC" : "DESC",
  } as const;
}

function mapUrlToInventoryItem(url: Url, now: Date): UrlInventoryItem {
  let status: UrlInventoryItem["status"];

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
    expiresAt: url.expiresAt,
    isActive: url.isActive,
    customAlias: url.customAlias,
    createdAt: url.createdAt,
    updatedAt: url.updatedAt,
    status,
  };
}

export async function createUrlRecord(
  data: CreateUrlRecord,
  transaction: Transaction,
): Promise<Url> {
  return Url.create(
    {
      shortCode: data.shortCode,
      originalUrl: data.originalUrl,
      expiresAt: data.expiresAt,
      userId: data.userId,
      customAlias: Boolean(data.customAlias),
      isActive: true,
    },
    { transaction },
  );
}

export async function findUrlByShortCode(
  shortCode: string,
  transaction?: Transaction,
): Promise<Url | null> {
  return Url.findOne({
    where: { shortCode },
    ...(transaction ? { transaction } : {}),
  });
}

export async function updateUrlRecord(
  shortCode: string,
  userId: string,
  data: {
    originalUrl?: string;
    expiresAt?: Date | null;
  },
  transaction: Transaction,
): Promise<number> {
  const [affectedRows] = await Url.update(
    {
      ...data,
      aggregateVersion: literal("aggregate_version + 1"),
    },
    {
      where: {
        shortCode,
        userId,
        isActive: true,
      },
      transaction,
    },
  );

  return affectedRows;
}

export async function deactivateUrlRecord(
  shortCode: string,
  userId: string,
  transaction: Transaction,
): Promise<number> {
  const [affectedRows] = await Url.update(
    {
      isActive: false,
      aggregateVersion: literal("aggregate_version + 1"),
    },
    {
      where: {
        shortCode,
        userId,
        isActive: true,
      },
      transaction,
    },
  );

  return affectedRows;
}

export async function restoreUrlRecord(
  shortCode: string,
  userId: string,
  data: {
    expiresAt?: Date | null;
  },
  transaction: Transaction,
): Promise<number> {
  const [affectedRows] = await Url.update(
    {
      isActive: true,
      ...data,
      aggregateVersion: literal("aggregate_version + 1"),
    },
    {
      where: {
        shortCode,
        userId,
        isActive: false,
      },
      transaction,
    },
  );

  return affectedRows;
}

export async function findActiveUrlsByShortCodesAndUserId(
  shortCodes: string[],
  userId: string,
  transaction: Transaction,
): Promise<Url[]> {
  if (shortCodes.length === 0) return [];

  return Url.findAll({
    where: {
      shortCode: { [Op.in]: shortCodes },
      userId,
      isActive: true,
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
}

export async function findAllActiveUrlsByUserId(
  userId: string,
  transaction: Transaction,
): Promise<Url[]> {
  return Url.findAll({
    where: {
      userId,
      isActive: true,
    },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
}

export async function bulkDeactivateUrlRecords(
  shortCodes: string[],
  userId: string,
  transaction: Transaction,
): Promise<number> {
  if (shortCodes.length === 0) return 0;

  const [affectedRows] = await Url.update(
    {
      isActive: false,
      aggregateVersion: literal("aggregate_version + 1"),
    },
    {
      where: {
        shortCode: { [Op.in]: shortCodes },
        userId,
        isActive: true,
      },
      transaction,
    },
  );

  return affectedRows;
}

export async function findUrlByShortCodeAndUserId(
  shortCode: string,
  userId: string,
  transaction?: Transaction,
): Promise<Url | null> {
  return Url.findOne({
    where: {
      shortCode,
      userId,
    },
    ...(transaction
      ? {
          transaction,
          lock: transaction.LOCK.UPDATE,
        }
      : {}),
  });
}

export async function getUrlStatistics(): Promise<UrlStatistics> {
  const [guestUrls, registeredUserUrls] = await Promise.all([
    Url.count({
      where: { userId: null },
    }),
    Url.count({
      where: {
        userId: {
          [Op.not]: null,
        },
      },
    }),
  ]);

  return {
    totalUrls: guestUrls + registeredUserUrls,
    guestUrls,
    registeredUserUrls,
  };
}

export async function getUserUrlInventory(
  options: UrlInventoryOptions,
): Promise<UrlInventoryResult> {
  const now = new Date();
  const { where, sortField, sortOrder } = buildInventoryQueryParts(options, now);
  const offset = (options.page - 1) * options.limit;

  const { rows, count } = await Url.findAndCountAll({
    where,
    order: [
      [sortField, sortOrder],
      ["id", "ASC"],
    ],
    limit: options.limit,
    offset,
  });

  return {
    data: rows.map((url) => mapUrlToInventoryItem(url, now)),
    pagination: {
      page: options.page,
      limit: options.limit,
      total: count,
      totalPages: Math.ceil(count / options.limit),
    },
  };
}

export async function getUserUrlsForExport(
  options: UrlInventoryFilterOptions,
  limit = 1000,
): Promise<UrlInventoryItem[]> {
  const now = new Date();
  const { where, sortField, sortOrder } = buildInventoryQueryParts(options, now);

  const rows = await Url.findAll({
    where,
    order: [
      [sortField, sortOrder],
      ["id", "ASC"],
    ],
    limit,
  });

  return rows.map((url) => mapUrlToInventoryItem(url, now));
}
