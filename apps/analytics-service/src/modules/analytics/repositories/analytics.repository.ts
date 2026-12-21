import { QueryTypes } from "sequelize";

import { sequelize } from "../../../infrastructure/database/connection";

interface DateRangeFilter {
  from?: string;
  to?: string;
}

interface PaginationOptions {
  page?: number;
  limit?: number;
}

export interface DailyClicksOptions extends DateRangeFilter, PaginationOptions {
  order?: "asc" | "desc";
  excludeBots?: boolean;
}

export interface ReferrerStatsOptions
  extends DateRangeFilter,
    PaginationOptions {
  search?: string;
  sortBy?: "clicks" | "referrer";
  order?: "asc" | "desc";
  excludeBots?: boolean;
}

export interface ClickOverview {
  totalClicks: number;
  uniqueReferrers: number;
  botClicks: number;
}

export interface DailyClickStat {
  date: string;
  clicks: number;
}

export interface ReferrerStat {
  referrer: string;
  clicks: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface CountRow {
  total: number | string;
}

interface OverviewRow {
  totalClicks: number | string;
  uniqueReferrers: number | string;
  botClicks: number | string;
}

interface DailyClickRow {
  date: string;
  clicks: number | string;
}

interface ReferrerRow {
  referrer: string;
  clicks: number | string;
}

export interface DashboardOverview {
  totalUrls: number;
  activeUrls: number;
  expiredUrls: number;
  deletedUrls: number;
  totalClicks: number;
  botClicks: number;
  urlsWithClicks: number;
}

export interface DashboardOverviewOptions {
  userId: string;
  fromUtc: Date;
  toUtcExclusive: Date;
  excludeBots?: boolean;
}

interface DashboardOverviewRow {
  totalUrls: number | string;
  activeUrls: number | string;
  expiredUrls: number | string;
  deletedUrls: number | string;
  totalClicks: number | string;
  botClicks: number | string;
  urlsWithClicks: number | string;
}

export interface UserTrafficDay {
  date: string;
  fromUtc: Date;
  toUtcExclusive: Date;
}

export interface UserTrafficOptions {
  userId: string;
  days: UserTrafficDay[];
  excludeBots?: boolean;
}

export interface UserTrafficStat {
  date: string;
  clicks: number;
}

export interface TopUrlOptions {
  userId: string;
  fromUtc: Date;
  toUtcExclusive: Date;
  page?: number;
  limit?: number;
  excludeBots?: boolean;
}

export interface TopUrlStat {
  shortCode: string;
  clicks: number;
}

interface TopUrlRow {
  shortCode: string;
  clicks: number | string;
}

export interface BulkUrlClickCountsOptions {
  userId: string;
  shortCodes: string[];
}

export interface UrlClickCount {
  shortCode: string;
  clicks: number;
}

interface UrlClickCountRow {
  shortCode: string;
  clicks: number | string;
}

export interface BreakdownStat {
  name: string;
  clicks: number;
}

export interface DeviceBreakdownResult {
  devices: BreakdownStat[];
  browsers: BreakdownStat[];
  operatingSystems: BreakdownStat[];
}

export interface CountryStat {
  countryCode: string;
  clicks: number;
}

export interface RecentClickItem {
  id: string;
  shortCode: string;
  referrer: string | null;
  deviceType: string;
  browser: string;
  os: string;
  countryCode: string | null;
  region: string | null;
  isBot: boolean;
  clickedAt: string;
}

export interface ScopedClickFilterOptions {
  userId?: string;
  shortCode?: string;
  fromUtc?: Date;
  toUtcExclusive?: Date;
  from?: string;
  to?: string;
  excludeBots?: boolean;
}

function buildDateConditions(filters: DateRangeFilter): {
  conditions: string[];
  replacements: Record<string, string>;
} {
  const conditions: string[] = [];
  const replacements: Record<string, string> = {};

  if (filters.from) {
    conditions.push("clicked_at >= :from");
    replacements.from = filters.from;
  }

  if (filters.to) {
    conditions.push("clicked_at < DATE_ADD(:to, INTERVAL 1 DAY)");
    replacements.to = filters.to;
  }

  return { conditions, replacements };
}

function buildScopedClickWhere(options: ScopedClickFilterOptions): {
  joinClause: string;
  whereSql: string;
  replacements: Record<string, string | Date>;
} {
  const conditions: string[] = [];
  const replacements: Record<string, string | Date> = {};

  const joinClause = options.userId
    ? "INNER JOIN url_dimensions d ON d.short_code = c.short_code"
    : "";

  if (options.userId) {
    conditions.push("d.user_id = :userId");
    replacements.userId = options.userId;
  }

  if (options.shortCode) {
    conditions.push("c.short_code = :shortCode");
    replacements.shortCode = options.shortCode;
  }

  if (options.fromUtc && options.toUtcExclusive) {
    conditions.push("c.clicked_at >= :fromUtc");
    conditions.push("c.clicked_at < :toUtcExclusive");
    replacements.fromUtc = options.fromUtc;
    replacements.toUtcExclusive = options.toUtcExclusive;
  } else {
    if (options.from) {
      conditions.push("c.clicked_at >= :from");
      replacements.from = options.from;
    }
    if (options.to) {
      conditions.push("c.clicked_at < DATE_ADD(:to, INTERVAL 1 DAY)");
      replacements.to = options.to;
    }
  }

  if (options.excludeBots) {
    conditions.push("c.is_bot = false");
  }

  return {
    joinClause,
    whereSql: conditions.length > 0 ? conditions.join(" AND ") : "1 = 1",
    replacements,
  };
}

function buildPagination(options: PaginationOptions) {
  const page = options.page ?? 1;
  const limit = options.limit ?? 20;

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

function createPaginatedResult<T>(
  data: T[],
  page: number,
  limit: number,
  total: number,
): PaginatedResult<T> {
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getClickOverview(
  shortCode: string,
  excludeBots = false,
): Promise<ClickOverview> {
  const botFilter = excludeBots ? "AND is_bot = false" : "";

  const rows = await sequelize.query<OverviewRow>(
    `
      SELECT
        COUNT(*) AS totalClicks,
        COUNT(
          DISTINCT COALESCE(
            NULLIF(referrer, ''),
            'Direct / None'
          )
        ) AS uniqueReferrers,
        SUM(CASE WHEN is_bot = true THEN 1 ELSE 0 END) AS botClicks
      FROM click_events
      WHERE short_code = :shortCode ${botFilter}
    `,
    {
      replacements: { shortCode },
      type: QueryTypes.SELECT,
    },
  );

  const result = rows[0];

  return {
    totalClicks: Number(result?.totalClicks ?? 0),
    uniqueReferrers: Number(result?.uniqueReferrers ?? 0),
    botClicks: Number(result?.botClicks ?? 0),
  };
}

export async function getDailyClicks(
  shortCode: string,
  options: DailyClicksOptions = {},
): Promise<PaginatedResult<DailyClickStat>> {
  const { page, limit, offset } = buildPagination(options);
  const { conditions, replacements } = buildDateConditions(options);

  if (options.excludeBots) {
    conditions.push("is_bot = false");
  }

  const whereClause = ["short_code = :shortCode", ...conditions].join(" AND ");
  const order = options.order === "asc" ? "ASC" : "DESC";

  const queryReplacements = {
    ...replacements,
    shortCode,
    limit,
    offset,
  };

  const [rows, countRows] = await Promise.all([
    sequelize.query<DailyClickRow>(
      `
        SELECT
          DATE_FORMAT(clicked_at, '%Y-%m-%d') AS date,
          COUNT(*) AS clicks
        FROM click_events
        WHERE ${whereClause}
        GROUP BY DATE_FORMAT(clicked_at, '%Y-%m-%d')
        ORDER BY date ${order}
        LIMIT :limit OFFSET :offset
      `,
      {
        replacements: queryReplacements,
        type: QueryTypes.SELECT,
      },
    ),

    sequelize.query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM (
          SELECT DATE(clicked_at)
          FROM click_events
          WHERE ${whereClause}
          GROUP BY DATE(clicked_at)
        ) AS daily_groups
      `,
      {
        replacements: {
          ...replacements,
          shortCode,
        },
        type: QueryTypes.SELECT,
      },
    ),
  ]);

  const data = rows.map((row) => ({
    date: row.date,
    clicks: Number(row.clicks),
  }));

  return createPaginatedResult(
    data,
    page,
    limit,
    Number(countRows[0]?.total ?? 0),
  );
}

export async function getReferrerStats(
  shortCode: string,
  options: ReferrerStatsOptions = {},
): Promise<PaginatedResult<ReferrerStat>> {
  const { page, limit, offset } = buildPagination(options);
  const { conditions, replacements } = buildDateConditions(options);

  const whereClause = ["short_code = :shortCode", ...conditions];

  if (options.excludeBots) {
    whereClause.push("is_bot = false");
  }

  if (options.search?.trim()) {
    whereClause.push(
      `
        COALESCE(
          NULLIF(referrer, ''),
          'Direct / None'
        ) LIKE :search
      `,
    );

    replacements.search = `%${options.search.trim()}%`;
  }

  const where = whereClause.join(" AND ");
  const sortBy = options.sortBy === "referrer" ? "referrer" : "clicks";
  const order = options.order === "asc" ? "ASC" : "DESC";

  const rows = await sequelize.query<ReferrerRow>(
    `
      SELECT
        COALESCE(
          NULLIF(referrer, ''),
          'Direct / None'
        ) AS referrer,
        COUNT(*) AS clicks
      FROM click_events
      WHERE ${where}
      GROUP BY COALESCE(
        NULLIF(referrer, ''),
        'Direct / None'
      )
      ORDER BY ${sortBy} ${order}
      LIMIT :limit OFFSET :offset
    `,
    {
      replacements: {
        ...replacements,
        shortCode,
        limit,
        offset,
      },
      type: QueryTypes.SELECT,
    },
  );

  const countRows = await sequelize.query<CountRow>(
    `
      SELECT COUNT(*) AS total
      FROM (
        SELECT
          COALESCE(
            NULLIF(referrer, ''),
            'Direct / None'
          )
        FROM click_events
        WHERE ${where}
        GROUP BY COALESCE(
          NULLIF(referrer, ''),
          'Direct / None'
        )
      ) AS referrer_groups
    `,
    {
      replacements: {
        ...replacements,
        shortCode,
      },
      type: QueryTypes.SELECT,
    },
  );

  const data = rows.map((row) => ({
    referrer: row.referrer,
    clicks: Number(row.clicks),
  }));

  return createPaginatedResult(
    data,
    page,
    limit,
    Number(countRows[0]?.total ?? 0),
  );
}

interface UrlCountSummaryRow {
  totalUrls: number | string;
  activeUrls: number | string;
  expiredUrls: number | string;
  deletedUrls: number | string;
}

interface ClickCountSummaryRow {
  totalClicks: number | string;
  botClicks: number | string | null;
  urlsWithClicks: number | string;
}

export async function getUserDashboardOverview(
  options: DashboardOverviewOptions,
): Promise<DashboardOverview> {
  const botJoinFilter = options.excludeBots ? "AND c.is_bot = false" : "";

  const [[urlResult], [clickResult]] = await Promise.all([
    sequelize.query<UrlCountSummaryRow>(
      `
        SELECT
          COUNT(*) AS totalUrls,

          COALESCE(SUM(CASE
            WHEN d.deleted_at IS NULL
              AND (
                d.expires_at IS NULL
                OR d.expires_at > UTC_TIMESTAMP(3)
              )
            THEN 1 ELSE 0
          END), 0) AS activeUrls,

          COALESCE(SUM(CASE
            WHEN d.deleted_at IS NULL
              AND d.expires_at IS NOT NULL
              AND d.expires_at <= UTC_TIMESTAMP(3)
            THEN 1 ELSE 0
          END), 0) AS expiredUrls,

          COALESCE(SUM(CASE
            WHEN d.deleted_at IS NOT NULL
            THEN 1 ELSE 0
          END), 0) AS deletedUrls

        FROM url_dimensions d
        WHERE d.user_id = :userId
      `,
      {
        replacements: { userId: options.userId },
        type: QueryTypes.SELECT,
      },
    ),
    sequelize.query<ClickCountSummaryRow>(
      `
        SELECT
          COUNT(c.event_id) AS totalClicks,

          COALESCE(SUM(CASE
            WHEN c.is_bot = true
            THEN 1 ELSE 0
          END), 0) AS botClicks,

          COUNT(DISTINCT d.url_id) AS urlsWithClicks

        FROM url_dimensions d
        INNER JOIN click_events c
          ON c.short_code = d.short_code
        WHERE d.user_id = :userId
          AND c.clicked_at >= :fromUtc
          AND c.clicked_at < :toUtcExclusive
          ${botJoinFilter}
      `,
      {
        replacements: {
          userId: options.userId,
          fromUtc: options.fromUtc,
          toUtcExclusive: options.toUtcExclusive,
        },
        type: QueryTypes.SELECT,
      },
    ),
  ]);

  return {
    totalUrls: Number(urlResult?.totalUrls ?? 0),
    activeUrls: Number(urlResult?.activeUrls ?? 0),
    expiredUrls: Number(urlResult?.expiredUrls ?? 0),
    deletedUrls: Number(urlResult?.deletedUrls ?? 0),
    totalClicks: Number(clickResult?.totalClicks ?? 0),
    botClicks: Number(clickResult?.botClicks ?? 0),
    urlsWithClicks: Number(clickResult?.urlsWithClicks ?? 0),
  };
}

export async function getUserTraffic(
  options: UserTrafficOptions,
): Promise<UserTrafficStat[]> {
  if (options.days.length === 0) {
    return [];
  }

  const botJoinFilter = options.excludeBots ? "AND c.is_bot = false" : "";
  const replacements: Record<string, string | Date> = {
    userId: options.userId,
  };

  const dateBuckets = options.days.map((day, index) => {
    replacements[`date${index}`] = day.date;
    replacements[`fromUtc${index}`] = day.fromUtc;
    replacements[`toUtc${index}`] = day.toUtcExclusive;

    return `
      SELECT
        :date${index} AS date,
        :fromUtc${index} AS fromUtc,
        :toUtc${index} AS toUtcExclusive
    `;
  });

  const rows = await sequelize.query<{
    date: string;
    clicks: number | string;
  }>(
    `
      WITH date_buckets AS (
        ${dateBuckets.join("\nUNION ALL\n")}
      )

      SELECT
        buckets.date,
        COUNT(c.event_id) AS clicks

      FROM date_buckets buckets

      LEFT JOIN url_dimensions d
        ON d.user_id = :userId

      LEFT JOIN click_events c
        ON c.short_code = d.short_code
        AND c.clicked_at >= buckets.fromUtc
        AND c.clicked_at < buckets.toUtcExclusive
        ${botJoinFilter}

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

export async function getUserTopUrls(
  options: TopUrlOptions,
): Promise<PaginatedResult<TopUrlStat>> {
  const { page, limit, offset } = buildPagination(options);
  const botFilter = options.excludeBots ? "AND c.is_bot = false" : "";

  const replacements = {
    userId: options.userId,
    fromUtc: options.fromUtc,
    toUtcExclusive: options.toUtcExclusive,
    limit,
    offset,
  };

  const [rows, countRows] = await Promise.all([
    sequelize.query<TopUrlRow>(
      `
        SELECT
          d.short_code AS shortCode,
          COUNT(c.event_id) AS clicks
        FROM url_dimensions d
        INNER JOIN click_events c
          ON c.short_code = d.short_code
          AND c.clicked_at >= :fromUtc
          AND c.clicked_at < :toUtcExclusive
          ${botFilter}
        WHERE d.user_id = :userId
        GROUP BY d.url_id, d.short_code
        ORDER BY clicks DESC, d.short_code ASC
        LIMIT :limit OFFSET :offset
      `,
      {
        replacements,
        type: QueryTypes.SELECT,
      },
    ),

    sequelize.query<CountRow>(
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
          WHERE d.user_id = :userId
          GROUP BY d.url_id
        ) AS top_urls
      `,
      {
        replacements: {
          userId: options.userId,
          fromUtc: options.fromUtc,
          toUtcExclusive: options.toUtcExclusive,
        },
        type: QueryTypes.SELECT,
      },
    ),
  ]);

  const data = rows.map((row) => ({
    shortCode: row.shortCode,
    clicks: Number(row.clicks),
  }));

  return createPaginatedResult(
    data,
    page,
    limit,
    Number(countRows[0]?.total ?? 0),
  );
}

export async function getBulkUrlClickCounts(
  options: BulkUrlClickCountsOptions,
): Promise<UrlClickCount[]> {
  if (options.shortCodes.length === 0) {
    return [];
  }

  const rows = await sequelize.query<UrlClickCountRow>(
    `
      SELECT
        d.short_code AS shortCode,
        COUNT(c.event_id) AS clicks
      FROM url_dimensions d
      LEFT JOIN click_events c
        ON c.short_code = d.short_code
      WHERE d.user_id = :userId
        AND d.short_code IN (:shortCodes)
      GROUP BY d.short_code
      ORDER BY d.short_code ASC
    `,
    {
      replacements: {
        userId: options.userId,
        shortCodes: options.shortCodes,
      },
      type: QueryTypes.SELECT,
    },
  );

  return rows.map((row) => ({
    shortCode: row.shortCode,
    clicks: Number(row.clicks),
  }));
}

async function queryBreakdownDimension(
  columnExpr: string,
  options: ScopedClickFilterOptions,
): Promise<BreakdownStat[]> {
  const { joinClause, whereSql, replacements } = buildScopedClickWhere(options);

  const rows = await sequelize.query<{ name: string; clicks: number | string }>(
    `
      SELECT
        ${columnExpr} AS name,
        COUNT(*) AS clicks
      FROM click_events c
      ${joinClause}
      WHERE ${whereSql}
      GROUP BY ${columnExpr}
      ORDER BY clicks DESC, name ASC
      LIMIT 25
    `,
    {
      replacements,
      type: QueryTypes.SELECT,
    },
  );

  return rows.map((row) => ({
    name: row.name,
    clicks: Number(row.clicks),
  }));
}

export async function getDeviceBreakdown(
  options: ScopedClickFilterOptions,
): Promise<DeviceBreakdownResult> {
  const [devices, browsers, operatingSystems] = await Promise.all([
    queryBreakdownDimension("COALESCE(NULLIF(c.device_type, ''), 'Unknown')", options),
    queryBreakdownDimension("COALESCE(NULLIF(c.browser, ''), 'Unknown')", options),
    queryBreakdownDimension("COALESCE(NULLIF(c.os, ''), 'Unknown')", options),
  ]);

  return {
    devices,
    browsers,
    operatingSystems,
  };
}

export async function getCountryStats(
  options: ScopedClickFilterOptions & PaginationOptions,
): Promise<PaginatedResult<CountryStat>> {
  const { page, limit, offset } = buildPagination(options);
  const { joinClause, whereSql, replacements } = buildScopedClickWhere(options);

  const [rows, countRows] = await Promise.all([
    sequelize.query<{ countryCode: string; clicks: number | string }>(
      `
        SELECT
          COALESCE(NULLIF(c.country_code, ''), 'Unknown') AS countryCode,
          COUNT(*) AS clicks
        FROM click_events c
        ${joinClause}
        WHERE ${whereSql}
        GROUP BY COALESCE(NULLIF(c.country_code, ''), 'Unknown')
        ORDER BY clicks DESC, countryCode ASC
        LIMIT :limit OFFSET :offset
      `,
      {
        replacements: { ...replacements, limit, offset },
        type: QueryTypes.SELECT,
      },
    ),

    sequelize.query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM (
          SELECT COALESCE(NULLIF(c.country_code, ''), 'Unknown')
          FROM click_events c
          ${joinClause}
          WHERE ${whereSql}
          GROUP BY COALESCE(NULLIF(c.country_code, ''), 'Unknown')
        ) AS country_groups
      `,
      {
        replacements,
        type: QueryTypes.SELECT,
      },
    ),
  ]);

  return createPaginatedResult(
    rows.map((row) => ({
      countryCode: row.countryCode,
      clicks: Number(row.clicks),
    })),
    page,
    limit,
    Number(countRows[0]?.total ?? 0),
  );
}

export async function getRecentClicks(
  options: ScopedClickFilterOptions & PaginationOptions,
): Promise<PaginatedResult<RecentClickItem>> {
  const { page, limit, offset } = buildPagination(options);
  const { joinClause, whereSql, replacements } = buildScopedClickWhere(options);

  const [rows, countRows] = await Promise.all([
    sequelize.query<{
      id: string;
      shortCode: string;
      referrer: string | null;
      deviceType: string;
      browser: string;
      os: string;
      countryCode: string | null;
      region: string | null;
      isBot: number | boolean;
      clickedAt: Date | string;
    }>(
      `
        SELECT
          c.id AS id,
          c.short_code AS shortCode,
          c.referrer AS referrer,
          c.device_type AS deviceType,
          c.browser AS browser,
          c.os AS os,
          c.country_code AS countryCode,
          c.region AS region,
          c.is_bot AS isBot,
          c.clicked_at AS clickedAt
        FROM click_events c
        ${joinClause}
        WHERE ${whereSql}
        ORDER BY c.clicked_at DESC, c.id DESC
        LIMIT :limit OFFSET :offset
      `,
      {
        replacements: { ...replacements, limit, offset },
        type: QueryTypes.SELECT,
      },
    ),

    sequelize.query<CountRow>(
      `
        SELECT COUNT(*) AS total
        FROM click_events c
        ${joinClause}
        WHERE ${whereSql}
      `,
      {
        replacements,
        type: QueryTypes.SELECT,
      },
    ),
  ]);

  const data: RecentClickItem[] = rows.map((row) => ({
    id: row.id,
    shortCode: row.shortCode,
    referrer: row.referrer,
    deviceType: row.deviceType,
    browser: row.browser,
    os: row.os,
    countryCode: row.countryCode,
    region: row.region,
    isBot: Boolean(row.isBot),
    clickedAt:
      row.clickedAt instanceof Date
        ? row.clickedAt.toISOString()
        : new Date(row.clickedAt).toISOString(),
  }));

  return createPaginatedResult(
    data,
    page,
    limit,
    Number(countRows[0]?.total ?? 0),
  );
}

export async function getClickEventsForExport(
  options: ScopedClickFilterOptions,
  limit = 5000,
): Promise<RecentClickItem[]> {
  const { joinClause, whereSql, replacements } = buildScopedClickWhere(options);

  const rows = await sequelize.query<{
    id: string;
    shortCode: string;
    referrer: string | null;
    deviceType: string;
    browser: string;
    os: string;
    countryCode: string | null;
    region: string | null;
    isBot: number | boolean;
    clickedAt: Date | string;
  }>(
    `
      SELECT
        c.id AS id,
        c.short_code AS shortCode,
        c.referrer AS referrer,
        c.device_type AS deviceType,
        c.browser AS browser,
        c.os AS os,
        c.country_code AS countryCode,
        c.region AS region,
        c.is_bot AS isBot,
        c.clicked_at AS clickedAt
      FROM click_events c
      ${joinClause}
      WHERE ${whereSql}
      ORDER BY c.clicked_at DESC, c.id DESC
      LIMIT :limit
    `,
    {
      replacements: { ...replacements, limit },
      type: QueryTypes.SELECT,
    },
  );

  return rows.map((row) => ({
    id: row.id,
    shortCode: row.shortCode,
    referrer: row.referrer,
    deviceType: row.deviceType,
    browser: row.browser,
    os: row.os,
    countryCode: row.countryCode,
    region: row.region,
    isBot: Boolean(row.isBot),
    clickedAt:
      row.clickedAt instanceof Date
        ? row.clickedAt.toISOString()
        : new Date(row.clickedAt).toISOString(),
  }));
}
