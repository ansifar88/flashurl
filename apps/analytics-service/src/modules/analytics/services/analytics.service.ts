import { z } from "zod";
import { SHORT_CODE_REGEX } from "@flashurl/contracts";

import {
  getClickOverview,
  getDailyClicks,
  getReferrerStats,
  getUserDashboardOverview,
  getUserTraffic,
  getUserTopUrls,
  type TopUrlOptions,
  getBulkUrlClickCounts,
} from "../repositories/analytics.repository";

import { dashboardOverviewQuerySchema } from "../validators/dashboard.validator";
import {
  resolveDateRange,
  resolveDailyBuckets,
} from "../../../utils/date-range";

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

const dateRangeSchema = z
  .object(dateRangeFields)
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to) {
      context.addIssue({
        code: "custom",
        path: ["from"],
        message: "Start date must be before or equal to end date.",
      });
    }
  });

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const dailyClicksQuerySchema = z
  .object({
    ...dateRangeFields,
    ...paginationFields,
    order: z.enum(["asc", "desc"]).default("desc"),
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
      .pipe(
        z
          .array(z.string().regex(SHORT_CODE_REGEX))
          .min(1)
          .max(100),
      ),
  })
  .strict();

export async function getAnalyticsOverview(shortCode: string) {
  const validatedShortCode = shortCodeSchema.parse(shortCode);

  return getClickOverview(validatedShortCode);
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
export async function getUserDashboardAnalytics(
  userId: string,
  query: unknown,
) {
  const validatedQuery = dashboardOverviewQuerySchema.parse(query);

  const dateRange = resolveDateRange(validatedQuery);

  const overview = await getUserDashboardOverview({
    userId,
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
  });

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

const topUrlsQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    timezone: timezoneSchema.default("UTC"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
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

export async function getUserTopUrlsAnalytics(userId: string, query: unknown) {
  const validatedQuery = topUrlsQuerySchema.parse(query) as {
    from?: string;
    to?: string;
    timezone: string;
    page: number;
    limit: number;
  };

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