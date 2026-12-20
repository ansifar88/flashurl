import { apiRequest } from "@/lib/api/client";
import type { UrlInventoryMeta } from "@/types/url";
import type {
  AnalyticsDateMeta,
  AnalyticsRangeQuery,
  BulkClickCount,
  DailyClickStat,
  DashboardOverview,
  ReferrerStat,
  TopUrlsMeta,
  TopUrlsQuery,
  TopUrlStat,
  UrlAnalyticsOverview,
  UrlDailyClicksQuery,
  UrlReferrersQuery,
  UserTrafficPoint,
} from "@/types/analytics";

function buildRangeParams(query: AnalyticsRangeQuery = {}): URLSearchParams {
  const params = new URLSearchParams();

  if (query.from && query.to) {
    params.set("from", query.from);
    params.set("to", query.to);
  }
  if (query.timezone) {
    params.set("timezone", query.timezone);
  }

  return params;
}

export async function getAnalyticsOverview(
  query: AnalyticsRangeQuery = {},
  signal?: AbortSignal,
) {
  const qs = buildRangeParams(query).toString();
  return apiRequest<DashboardOverview, AnalyticsDateMeta>(
    `/api/v1/analytics/overview${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getUserTraffic(
  query: AnalyticsRangeQuery = {},
  signal?: AbortSignal,
) {
  const qs = buildRangeParams(query).toString();
  return apiRequest<UserTrafficPoint[], AnalyticsDateMeta>(
    `/api/v1/analytics/traffic${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getTopUrls(
  query: TopUrlsQuery = {},
  signal?: AbortSignal,
) {
  const params = buildRangeParams(query);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));

  const qs = params.toString();
  return apiRequest<TopUrlStat[], TopUrlsMeta>(
    `/api/v1/analytics/top-urls${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getBulkClickCounts(
  shortCodes: string[],
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    shortCodes: shortCodes.join(","),
  });
  return apiRequest<BulkClickCount[]>(
    `/api/v1/analytics/bulk-click-counts?${params.toString()}`,
    { signal },
  );
}

export async function getUrlAnalyticsOverview(
  shortCode: string,
  signal?: AbortSignal,
) {
  return apiRequest<UrlAnalyticsOverview>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}`,
    { signal },
  );
}

export async function getUrlDailyClicks(
  shortCode: string,
  query: UrlDailyClicksQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.order) params.set("order", query.order);

  const qs = params.toString();
  return apiRequest<DailyClickStat[], UrlInventoryMeta>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}/daily${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getUrlReferrers(
  shortCode: string,
  query: UrlReferrersQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.search) params.set("search", query.search);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.order) params.set("order", query.order);

  const qs = params.toString();
  return apiRequest<ReferrerStat[], UrlInventoryMeta>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}/referrers${qs ? `?${qs}` : ""}`,
    { signal },
  );
}
