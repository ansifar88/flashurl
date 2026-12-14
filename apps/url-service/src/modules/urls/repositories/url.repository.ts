import { Url } from "../models/url.model";
import type { Transaction } from "sequelize";
import { Op, literal } from "sequelize";
interface CreateUrlRecord {
  shortCode: string;
  originalUrl: string;
  expiresAt: Date | null;
  userId: string | null;
}
export interface UrlStatistics {
  totalUrls: number;
  guestUrls: number;
  registeredUserUrls: number;
}

export type UrlInventoryStatus = "all" | "active" | "expired" | "deleted";

export type UrlInventorySortBy = "createdAt" | "expiresAt" | "shortCode";

export interface UrlInventoryOptions {
  userId: string;
  page: number;
  limit: number;
  status: UrlInventoryStatus;
  search?: string;
  sortBy: UrlInventorySortBy;
  order: "asc" | "desc";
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
      customAlias: false,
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

  const conditions = [];

  // Filter by URL lifecycle status.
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

  // Search by short code or original URL.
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

  // Only allow explicitly supported sort fields.
  const sortFields: Record<UrlInventorySortBy, string> = {
    createdAt: "createdAt",
    expiresAt: "expiresAt",
    shortCode: "shortCode",
  };

  const sortField = sortFields[options.sortBy];
  const sortOrder = options.order === "asc" ? "ASC" : "DESC";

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

  const data: UrlInventoryItem[] = rows.map((url) => {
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
  });

  return {
    data,
    pagination: {
      page: options.page,
      limit: options.limit,
      total: count,
      totalPages: Math.ceil(count / options.limit),
    },
  };
}
