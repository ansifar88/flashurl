import { z } from "zod";
import { SHORT_CODE_REGEX } from "@flashurl/contracts";

import {
  getBulkUrlClickCounts,
  getClickEventsForExport,
  getClickOverview,
  getCountryStats,
  getDailyClicks,
  getDeviceBreakdown,
  getRecentClicks,
  getReferrerStats,
  getUserDashboardOverview,
  getUserTopUrls,
  getUserTraffic,
} from "../repositories/analytics.repository";

import {
  dashboardOverviewQuerySchema,
  excludeBotsSchema,
} from "../validators/dashboard.validator";
import {
  resolveDailyBuckets,
  resolveDateRange,
} from "../../../utils/date-range";
import { env } from "../../../config/env";
import { analyticsRedis } from "../../../infrastructure/cache/redis";

const shortCodeSchema = z
  .string()
  .regex(SHORT_CODE_REGEX, "Invalid short code.");

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Invalid calendar date.");

const timezoneSchema = z.string().refine(
  (timezone) => {
    try {
      Intl.DateTimeFormat("en-US", { timeZone: timezone });
      return true;
    } catch {
      return false;
    }
  },
  {
    message: "Invalid timezone.",
  },
);

const dateRangeFields = {
  from: dateSchema.optional(),
  to: dateSchema.optional(),
};

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const perUrlOverviewQuerySchema = z
  .object({
    excludeBots: excludeBotsSchema,
  })
  .strict();

const perUrlDateRangeQuerySchema = z
  .object({
    ...dateRangeFields,
    excludeBots: excludeBotsSchema,
  })
  .strict()
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: "custom",
        path: ["from"],
        message: "Start date must be before or equal to end date.",
      });
    }
  });

const dailyClicksQuerySchema = z
  .object({
    ...dateRangeFields,
    ...paginationFields,
    order: z.enum(["asc", "desc"]).default("desc"),
    excludeBots: excludeBotsSchema,
  })
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: "custom",
        path: ["from"],
        message: "Start date must be before or equal to end date.",
      });
    }
  });

const referrerStatsQuerySchema = z
  .object({
    ...dateRangeFields,
    ...paginationFields,
    search: z.string().trim().max(255).optional(),
    sortBy: z.enum(["clicks", "referrer"]).default("clicks"),
    order: z.enum(["asc", "desc"]).default("desc"),
    excludeBots: excludeBotsSchema,
  })
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: "custom",
        path: ["from"],
        message: "Start date must be before or equal to end date.",
      });
    }
  });

const perUrlPaginatedQuerySchema = z
  .object({
    ...dateRangeFields,
    ...paginationFields,
    excludeBots: excludeBotsSchema,
  })
  .strict()
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: "custom",
        path: ["from"],
        message: "Start date must be before or equal to end date.",
      });
    }
  });

const bulkUrlClickCountsQuerySchema = z
  .object({
    shortCodes: z
      .string()
      .transform((value) => [
        ...new Set(
          value
            .split(",")
            .map((code) => code.trim())
            .filter(Boolean),
        ),
      ])
      .pipe(z.array(z.string().regex(SHORT_CODE_REGEX)).min(1).max(100)),
  })
  .strict();

const userRangePaginationQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    timezone: timezoneSchema.default("UTC"),
    ...paginationFields,
    excludeBots: excludeBotsSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((data.from && !data.to) || (!data.from && data.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Both from and to dates must be provided together.",
      });
    }

    if (data.from && data.to && data.from > data.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "From date must be before or equal to to date.",
        path: ["from"],
      });
    }
  });

const userRecentClicksQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    timezone: timezoneSchema.default("UTC"),
    shortCode: shortCodeSchema.optional(),
    ...paginationFields,
    excludeBots: excludeBotsSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((data.from && !data.to) || (!data.from && data.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Both from and to dates must be provided together.",
      });
    }

    if (data.from && data.to && data.from > data.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "From date must be before or equal to to date.",
        path: ["from"],
      });
    }
  });

const analyticsExportQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    timezone: timezoneSchema.default("UTC"),
    shortCode: shortCodeSchema.optional(),
    excludeBots: excludeBotsSchema,
    format: z.enum(["csv", "json"]).default("csv"),
  })
  .strict()
  .superRefine((data, ctx) => {
    if ((data.from && !data.to) || (!data.from && data.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Both from and to dates must be provided together.",
      });
    }

    if (data.from && data.to && data.from > data.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "From date must be before or equal to to date.",
        path: ["from"],
      });
    }
  });

function escapeCsvCell(value: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export async function getAnalyticsOverview(shortCode: string, query: unknown) {
  const validatedShortCode = shortCodeSchema.parse(shortCode);
  const { excludeBots } = perUrlOverviewQuerySchema.parse(query);

  return getClickOverview(validatedShortCode, excludeBots);
}

export async function getDailyClickAnalytics(
  shortCode: string,
  query: unknown,
) {
  const validatedShortCode = shortCodeSchema.parse(shortCode);
  const filters = dailyClicksQuerySchema.parse(query);

  return getDailyClicks(validatedShortCode, filters);
}

export async function getReferrerAnalytics(shortCode: string, query: unknown) {
  const validatedShortCode = shortCodeSchema.parse(shortCode);
  const filters = referrerStatsQuerySchema.parse(query);

  return getReferrerStats(validatedShortCode, filters);
}

export async function getUrlDeviceAnalytics(shortCode: string, query: unknown) {
  const validatedShortCode = shortCodeSchema.parse(shortCode);
  const filters = perUrlDateRangeQuerySchema.parse(query);

  return getDeviceBreakdown({
    shortCode: validatedShortCode,
    from: filters.from,
    to: filters.to,
    excludeBots: filters.excludeBots,
  });
}

export async function getUrlCountryAnalytics(
  shortCode: string,
  query: unknown,
) {
  const validatedShortCode = shortCodeSchema.parse(shortCode);
  const filters = perUrlPaginatedQuerySchema.parse(query);

  return getCountryStats({
    shortCode: validatedShortCode,
    from: filters.from,
    to: filters.to,
    page: filters.page,
    limit: filters.limit,
    excludeBots: filters.excludeBots,
  });
}

export async function getUrlRecentClickAnalytics(
  shortCode: string,
  query: unknown,
) {
  const validatedShortCode = shortCodeSchema.parse(shortCode);
  const filters = perUrlPaginatedQuerySchema.parse(query);

  return getRecentClicks({
    shortCode: validatedShortCode,
    from: filters.from,
    to: filters.to,
    page: filters.page,
    limit: filters.limit,
    excludeBots: filters.excludeBots,
  });
}

type DashboardOverviewData = Awaited<
  ReturnType<typeof getUserDashboardOverview>
>;

interface CachedDashboardOverviewEntry {
  overview: DashboardOverviewData;
  refreshedAt: number;
}

const inFlightOverviewQueries = new Map<string, Promise<DashboardOverviewData>>();

function fetchAndCacheDashboardOverview(
  cacheKey: string,
  options: Parameters<typeof getUserDashboardOverview>[0],
  hardTtlSeconds: number,
): Promise<DashboardOverviewData> {
  const existing = inFlightOverviewQueries.get(cacheKey);
  if (existing) {
    return existing;
  }

  const task = getUserDashboardOverview(options)
    .then(async (overview) => {
      if (hardTtlSeconds > 0) {
        try {
          const entry: CachedDashboardOverviewEntry = {
            overview,
            refreshedAt: Date.now(),
          };
          await analyticsRedis.set(
            cacheKey,
            JSON.stringify(entry),
            "EX",
            hardTtlSeconds,
          );
        } catch {
          // Ignore cache write failures so reads remain resilient.
        }
      }
      return overview;
    })
    .finally(() => {
      inFlightOverviewQueries.delete(cacheKey);
    });

  inFlightOverviewQueries.set(cacheKey, task);
  return task;
}

export async function getUserDashboardAnalytics(
  userId: string,
  query: unknown,
) {
  const validatedQuery = dashboardOverviewQuerySchema.parse(query);
  const dateRange = resolveDateRange(validatedQuery);
  const softTtlSeconds = env.OVERVIEW_CACHE_TTL_SECONDS;
  const hardTtlSeconds = softTtlSeconds > 0 ? Math.max(softTtlSeconds * 4, 60) : 0;
  const cacheKey = `overview:${userId}:${dateRange.from}:${dateRange.to}:${validatedQuery.excludeBots}`;
  const queryOptions = {
    userId,
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    excludeBots: validatedQuery.excludeBots,
  };

  if (hardTtlSeconds > 0) {
    try {
      const raw = await analyticsRedis.get(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as
          | CachedDashboardOverviewEntry
          | DashboardOverviewData;
        const entry: CachedDashboardOverviewEntry =
          "overview" in parsed && typeof parsed.refreshedAt === "number"
            ? parsed
            : { overview: parsed as DashboardOverviewData, refreshedAt: 0 };

        // Stale-while-revalidate: serve immediately and refresh once in background when soft TTL elapses.
        if (Date.now() - entry.refreshedAt >= softTtlSeconds * 1000) {
          void fetchAndCacheDashboardOverview(
            cacheKey,
            queryOptions,
            hardTtlSeconds,
          ).catch(() => {});
        }

        return {
          data: entry.overview,
          meta: {
            dateRange: {
              from: dateRange.from,
              to: dateRange.to,
              timezone: dateRange.timezone,
            },
          },
        };
      }
    } catch {
      // Fall back to coalesced MySQL query if Redis is unavailable.
    }
  }

  const overview = await fetchAndCacheDashboardOverview(
    cacheKey,
    queryOptions,
    hardTtlSeconds,
  );

  return {
    data: overview,
    meta: {
      dateRange: {
        from: dateRange.from,
        to: dateRange.to,
        timezone: dateRange.timezone,
      },
    },
  };
}

export async function getUserTrafficAnalytics(userId: string, query: unknown) {
  const validatedQuery = dashboardOverviewQuerySchema.parse(query);
  const dateRange = resolveDateRange(validatedQuery);
  const days = resolveDailyBuckets(dateRange);

  const traffic = await getUserTraffic({
    userId,
    days,
    excludeBots: validatedQuery.excludeBots,
  });

  return {
    data: traffic,
    meta: {
      dateRange: {
        from: dateRange.from,
        to: dateRange.to,
        timezone: dateRange.timezone,
      },
    },
  };
}

export async function getUserTopUrlsAnalytics(userId: string, query: unknown) {
  const validatedQuery = userRangePaginationQuerySchema.parse(query);

  const dateRange = resolveDateRange({
    from: validatedQuery.from,
    to: validatedQuery.to,
    timezone: validatedQuery.timezone,
  });

  const result = await getUserTopUrls({
    userId,
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    page: validatedQuery.page,
    limit: validatedQuery.limit,
    excludeBots: validatedQuery.excludeBots,
  });

  return {
    ...result,
    dateRange: {
      from: dateRange.from,
      to: dateRange.to,
      timezone: dateRange.timezone,
    },
  };
}

export async function getUserDeviceAnalytics(userId: string, query: unknown) {
  const validatedQuery = dashboardOverviewQuerySchema.parse(query);
  const dateRange = resolveDateRange(validatedQuery);

  const breakdown = await getDeviceBreakdown({
    userId,
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    excludeBots: validatedQuery.excludeBots,
  });

  return {
    data: breakdown,
    meta: {
      dateRange: {
        from: dateRange.from,
        to: dateRange.to,
        timezone: dateRange.timezone,
      },
    },
  };
}

export async function getUserCountryAnalytics(userId: string, query: unknown) {
  const validatedQuery = userRangePaginationQuerySchema.parse(query);
  const dateRange = resolveDateRange({
    from: validatedQuery.from,
    to: validatedQuery.to,
    timezone: validatedQuery.timezone,
  });

  const result = await getCountryStats({
    userId,
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    page: validatedQuery.page,
    limit: validatedQuery.limit,
    excludeBots: validatedQuery.excludeBots,
  });

  return {
    ...result,
    dateRange: {
      from: dateRange.from,
      to: dateRange.to,
      timezone: dateRange.timezone,
    },
  };
}

export async function getUserRecentClicksAnalytics(
  userId: string,
  query: unknown,
) {
  const validatedQuery = userRecentClicksQuerySchema.parse(query);
  const dateRange = resolveDateRange({
    from: validatedQuery.from,
    to: validatedQuery.to,
    timezone: validatedQuery.timezone,
  });

  const result = await getRecentClicks({
    userId,
    shortCode: validatedQuery.shortCode,
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    page: validatedQuery.page,
    limit: validatedQuery.limit,
    excludeBots: validatedQuery.excludeBots,
  });

  return {
    ...result,
    dateRange: {
      from: dateRange.from,
      to: dateRange.to,
      timezone: dateRange.timezone,
    },
  };
}

export async function exportUserAnalytics(userId: string, query: unknown) {
  const validatedQuery = analyticsExportQuerySchema.parse(query);
  const dateRange = resolveDateRange({
    from: validatedQuery.from,
    to: validatedQuery.to,
    timezone: validatedQuery.timezone,
  });

  const clicks = await getClickEventsForExport({
    userId,
    shortCode: validatedQuery.shortCode,
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    excludeBots: validatedQuery.excludeBots,
  });

  if (validatedQuery.format === "json") {
    return {
      format: "json" as const,
      data: clicks,
      dateRange: {
        from: dateRange.from,
        to: dateRange.to,
        timezone: dateRange.timezone,
      },
    };
  }

  const header = [
    "clickedAt",
    "shortCode",
    "referrer",
    "deviceType",
    "browser",
    "os",
    "countryCode",
    "region",
    "isBot",
  ].join(",");

  const rows = clicks.map((click) =>
    [
      escapeCsvCell(click.clickedAt),
      escapeCsvCell(click.shortCode),
      escapeCsvCell(click.referrer ?? "Direct / None"),
      escapeCsvCell(click.deviceType),
      escapeCsvCell(click.browser),
      escapeCsvCell(click.os),
      escapeCsvCell(click.countryCode ?? "Unknown"),
      escapeCsvCell(click.region ?? ""),
      escapeCsvCell(click.isBot ? "true" : "false"),
    ].join(","),
  );

  return {
    format: "csv" as const,
    csv: [header, ...rows].join("\n"),
  };
}

export async function getBulkUrlClickCountsAnalytics(
  userId: string,
  query: unknown,
) {
  const validatedQuery = bulkUrlClickCountsQuerySchema.parse(query);

  return getBulkUrlClickCounts({
    userId,
    shortCodes: validatedQuery.shortCodes,
  });
}
