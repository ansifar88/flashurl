import { z } from "zod";
import { SHORT_CODE_REGEX } from "@flashurl/contracts";
import { AppError, ErrorCode } from "@flashurl/errors";
import {
  resolveDailyBuckets,
  resolveDateRange,
} from "../../../utils/date-range";
import {
  dashboardOverviewQuerySchema,
  excludeBotsSchema,
} from "../validators/dashboard.validator";
import {
  getAdminBulkUrlClickCounts,
  getAdminBulkUserClickCounts,
  getPlatformAnalyticsOverview,
  getPlatformTopUrls,
  getPlatformTopUsers,
  getPlatformTraffic,
  getUserSummaryMetrics,
} from "../repositories/admin-analytics.repository";

const adminRangePaginationSchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    timezone: z.string().trim().min(1).max(100).default("UTC"),
    excludeBots: excludeBotsSchema,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict();

export async function getAdminAnalyticsOverviewService(query: unknown) {
  const validated = dashboardOverviewQuerySchema.parse(query);
  const dateRange = resolveDateRange(validated);

  const data = await getPlatformAnalyticsOverview({
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    excludeBots: validated.excludeBots,
  });

  return {
    data,
    meta: {
      dateRange: {
        from: dateRange.from,
        to: dateRange.to,
        timezone: dateRange.timezone,
      },
    },
  };
}

export async function getAdminTrafficService(query: unknown) {
  const validated = dashboardOverviewQuerySchema.parse(query);
  const dateRange = resolveDateRange(validated);
  const days = resolveDailyBuckets(dateRange);

  const traffic = await getPlatformTraffic({
    days,
    excludeBots: validated.excludeBots,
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

export async function getAdminTopUrlsService(query: unknown) {
  const validated = adminRangePaginationSchema.parse(query);
  const dateRange = resolveDateRange({
    from: validated.from,
    to: validated.to,
    timezone: validated.timezone,
  });

  const result = await getPlatformTopUrls({
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    page: validated.page,
    limit: validated.limit,
    excludeBots: validated.excludeBots,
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

export async function getAdminTopUsersService(query: unknown) {
  const validated = adminRangePaginationSchema.parse(query);
  const dateRange = resolveDateRange({
    from: validated.from,
    to: validated.to,
    timezone: validated.timezone,
  });

  const result = await getPlatformTopUsers({
    fromUtc: dateRange.fromUtc,
    toUtcExclusive: dateRange.toUtcExclusive,
    page: validated.page,
    limit: validated.limit,
    excludeBots: validated.excludeBots,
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

export async function getAdminSingleUserAnalyticsService(userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, "Invalid user ID");
  }
  return getUserSummaryMetrics(userId);
}

export async function getAdminBulkUrlClicksService(rawShortCodes: string) {
  const codes = [
    ...new Set(
      rawShortCodes
        .split(",")
        .map((c) => c.trim())
        .filter((c) => SHORT_CODE_REGEX.test(c)),
    ),
  ].slice(0, 100);

  return getAdminBulkUrlClickCounts(codes);
}

export async function getAdminBulkUserClicksService(rawUserIds: string) {
  const ids = [
    ...new Set(
      rawUserIds
        .split(",")
        .map((id) => id.trim())
        .filter((id) => /^[0-9a-f-]{36}$/i.test(id)),
    ),
  ].slice(0, 100);

  return getAdminBulkUserClickCounts(ids);
}
