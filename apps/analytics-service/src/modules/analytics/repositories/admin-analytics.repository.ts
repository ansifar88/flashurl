import { QueryTypes } from "sequelize";
import { sequelize } from "../../../infrastructure/database/connection";
import type { UserTrafficDay } from "./analytics.repository";

export interface PlatformOverviewResult {
  totalClicks: number;
  totalUrls: number;
  activeUrls: number;
  expiredUrls: number;
  deletedUrls: number;
  urlsWithClicks: number;
  botClicks: number;
}

export async function getPlatformAnalyticsOverview(options: {
  fromUtc: Date;
  toUtcExclusive: Date;
  excludeBots?: boolean;
}): Promise<PlatformOverviewResult> {
  const botJoinFilter = options.excludeBots ? "AND c.is_bot = false" : "";

  const [row] = await sequelize.query<{
    totalUrls: number | string;
    activeUrls: number | string;
    expiredUrls: number | string;
    deletedUrls: number | string;
    totalClicks: number | string;
    botClicks: number | string;
    urlsWithClicks: number | string;
  }>(
    `
      SELECT
        COUNT(DISTINCT d.url_id) AS totalUrls,
        COUNT(DISTINCT CASE
          WHEN d.deleted_at IS NULL
            AND (d.expires_at IS NULL OR d.expires_at > UTC_TIMESTAMP(3))
          THEN d.url_id
        END) AS activeUrls,
        COUNT(DISTINCT CASE
          WHEN d.deleted_at IS NULL
            AND d.expires_at IS NOT NULL
            AND d.expires_at <= UTC_TIMESTAMP(3)
          THEN d.url_id
        END) AS expiredUrls,
        COUNT(DISTINCT CASE
          WHEN d.deleted_at IS NOT NULL
          THEN d.url_id
        END) AS deletedUrls,
        COUNT(c.event_id) AS totalClicks,
        SUM(CASE WHEN c.event_id IS NOT NULL AND c.is_bot = true THEN 1 ELSE 0 END) AS botClicks,
        COUNT(DISTINCT CASE
          WHEN c.event_id IS NOT NULL
          THEN d.url_id
        END) AS urlsWithClicks
      FROM url_dimensions d
      LEFT JOIN click_events c
        ON c.short_code = d.short_code
        AND c.clicked_at >= :fromUtc
        AND c.clicked_at < :toUtcExclusive
        ${botJoinFilter}
    `,
    {
      replacements: {
        fromUtc: options.fromUtc,
        toUtcExclusive: options.toUtcExclusive,
      },
      type: QueryTypes.SELECT,
    },
  );

  return {
    totalClicks: Number(row?.totalClicks ?? 0),
    totalUrls: Number(row?.totalUrls ?? 0),
    activeUrls: Number(row?.activeUrls ?? 0),
    expiredUrls: Number(row?.expiredUrls ?? 0),
    deletedUrls: Number(row?.deletedUrls ?? 0),
    urlsWithClicks: Number(row?.urlsWithClicks ?? 0),
    botClicks: Number(row?.botClicks ?? 0),
  };
}

export async function getPlatformTraffic(options: {
  days: UserTrafficDay[];
  excludeBots?: boolean;
}) {
  if (options.days.length === 0) return [];

  const botFilter = options.excludeBots ? "AND c.is_bot = false" : "";
  const replacements: Record<string, string | Date> = {};

  const buckets = options.days.map((day, idx) => {
    replacements[`date${idx}`] = day.date;
    replacements[`fromUtc${idx}`] = day.fromUtc;
    replacements[`toUtc${idx}`] = day.toUtcExclusive;
    return `SELECT :date${idx} AS date, :fromUtc${idx} AS fromUtc, :toUtc${idx} AS toUtcExclusive`;
  });

  const rows = await sequelize.query<{ date: string; clicks: number | string }>(
    `
      WITH date_buckets AS (
        ${buckets.join("\nUNION ALL\n")}
      )
      SELECT
        buckets.date,
        COUNT(c.event_id) AS clicks
      FROM date_buckets buckets
      LEFT JOIN click_events c
        ON c.clicked_at >= buckets.fromUtc
        AND c.clicked_at < buckets.toUtcExclusive
        ${botFilter}
      GROUP BY buckets.date
      ORDER BY buckets.date ASC
    `,
    {
      replacements,
      type: QueryTypes.SELECT,
    },
  );

  return rows.map((row) => ({
    date: row.date,
    clicks: Number(row.clicks),
  }));
}

export async function getPlatformTopUrls(options: {
  fromUtc: Date;
  toUtcExclusive: Date;
  page: number;
  limit: number;
  excludeBots?: boolean;
}) {
  const botFilter = options.excludeBots ? "AND c.is_bot = false" : "";
  const offset = (options.page - 1) * options.limit;

  const [rows, countRows] = await Promise.all([
    sequelize.query<{
      shortCode: string;
      userId: string | null;
      clicks: number | string;
    }>(
      `
        SELECT
          d.short_code AS shortCode,
          d.user_id AS userId,
          COUNT(c.event_id) AS clicks
        FROM url_dimensions d
        INNER JOIN click_events c
          ON c.short_code = d.short_code
          AND c.clicked_at >= :fromUtc
          AND c.clicked_at < :toUtcExclusive
          ${botFilter}
        GROUP BY d.url_id, d.short_code, d.user_id
        ORDER BY clicks DESC, d.short_code ASC
        LIMIT :limit OFFSET :offset
      `,
      {
        replacements: {
          fromUtc: options.fromUtc,
          toUtcExclusive: options.toUtcExclusive,
          limit: options.limit,
          offset,
        },
        type: QueryTypes.SELECT,
      },
    ),
    sequelize.query<{ total: number | string }>(
      `
        SELECT COUNT(*) AS total
        FROM (
          SELECT d.url_id
          FROM url_dimensions d
          INNER JOIN click_events c
            ON c.short_code = d.short_code
            AND c.clicked_at >= :fromUtc
            AND c.clicked_at < :toUtcExclusive
            ${botFilter}
          GROUP BY d.url_id
        ) AS grouped_urls
      `,
      {
        replacements: {
          fromUtc: options.fromUtc,
          toUtcExclusive: options.toUtcExclusive,
        },
        type: QueryTypes.SELECT,
      },
    ),
  ]);

  const total = Number(countRows[0]?.total ?? 0);
  return {
    data: rows.map((row) => ({
      shortCode: row.shortCode,
      userId: row.userId,
      clicks: Number(row.clicks),
    })),
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: Math.ceil(total / options.limit),
    },
  };
}

export async function getPlatformTopUsers(options: {
  fromUtc: Date;
  toUtcExclusive: Date;
  page: number;
  limit: number;
  excludeBots?: boolean;
}) {
  const botFilter = options.excludeBots ? "AND c.is_bot = false" : "";
  const offset = (options.page - 1) * options.limit;

  const [rows, countRows] = await Promise.all([
    sequelize.query<{
      userId: string;
      urlCount: number | string;
      totalClicks: number | string;
    }>(
      `
        SELECT
          d.user_id AS userId,
          COUNT(DISTINCT d.url_id) AS urlCount,
          COUNT(c.event_id) AS totalClicks
        FROM url_dimensions d
        LEFT JOIN click_events c
          ON c.short_code = d.short_code
          AND c.clicked_at >= :fromUtc
          AND c.clicked_at < :toUtcExclusive
          ${botFilter}
        WHERE d.user_id IS NOT NULL
        GROUP BY d.user_id
        ORDER BY totalClicks DESC, urlCount DESC
        LIMIT :limit OFFSET :offset
      `,
      {
        replacements: {
          fromUtc: options.fromUtc,
          toUtcExclusive: options.toUtcExclusive,
          limit: options.limit,
          offset,
        },
        type: QueryTypes.SELECT,
      },
    ),
    sequelize.query<{ total: number | string }>(
      `
        SELECT COUNT(DISTINCT user_id) AS total
        FROM url_dimensions
        WHERE user_id IS NOT NULL
      `,
      { type: QueryTypes.SELECT },
    ),
  ]);

  const total = Number(countRows[0]?.total ?? 0);
  return {
    data: rows.map((row) => ({
      userId: row.userId,
      urlCount: Number(row.urlCount),
      totalClicks: Number(row.totalClicks),
    })),
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: Math.ceil(total / options.limit),
    },
  };
}

export async function getUserSummaryMetrics(userId: string) {
  const [row] = await sequelize.query<{
    totalUrls: number | string;
    activeUrls: number | string;
    totalClicks: number | string;
  }>(
    `
      SELECT
        COUNT(DISTINCT d.url_id) AS totalUrls,
        COUNT(DISTINCT CASE
          WHEN d.deleted_at IS NULL
            AND (d.expires_at IS NULL OR d.expires_at > UTC_TIMESTAMP(3))
          THEN d.url_id
        END) AS activeUrls,
        COUNT(c.event_id) AS totalClicks
      FROM url_dimensions d
      LEFT JOIN click_events c ON c.short_code = d.short_code
      WHERE d.user_id = :userId
    `,
    {
      replacements: { userId },
      type: QueryTypes.SELECT,
    },
  );

  return {
    totalUrls: Number(row?.totalUrls ?? 0),
    activeUrls: Number(row?.activeUrls ?? 0),
    totalClicks: Number(row?.totalClicks ?? 0),
  };
}

export async function getAdminBulkUrlClickCounts(
  shortCodes: string[],
): Promise<Array<{ shortCode: string; clicks: number }>> {
  if (shortCodes.length === 0) return [];

  const rows = await sequelize.query<{
    shortCode: string;
    clicks: number | string;
  }>(
    `
      SELECT
        short_code AS shortCode,
        COUNT(event_id) AS clicks
      FROM click_events
      WHERE short_code IN (:shortCodes)
      GROUP BY short_code
    `,
    {
      replacements: { shortCodes },
      type: QueryTypes.SELECT,
    },
  );

  const countMap = new Map<string, number>();
  for (const row of rows) {
    countMap.set(row.shortCode, Number(row.clicks));
  }

  return shortCodes.map((shortCode) => ({
    shortCode,
    clicks: countMap.get(shortCode) ?? 0,
  }));
}

export async function getAdminBulkUserClickCounts(
  userIds: string[],
): Promise<Record<string, number>> {
  if (userIds.length === 0) return {};

  const rows = await sequelize.query<{
    userId: string;
    totalClicks: number | string;
  }>(
    `
      SELECT
        d.user_id AS userId,
        COUNT(c.event_id) AS totalClicks
      FROM url_dimensions d
      INNER JOIN click_events c ON c.short_code = d.short_code
      WHERE d.user_id IN (:userIds)
      GROUP BY d.user_id
    `,
    {
      replacements: { userIds },
      type: QueryTypes.SELECT,
    },
  );

  const map: Record<string, number> = {};
  for (const row of rows) {
    map[row.userId] = Number(row.totalClicks);
  }
  return map;
}
