import { apiRawRequest, apiRequest } from "@/lib/api/client";
import type { UrlInventoryMeta } from "@/types/url";
import type {
  AnalyticsDateMeta,
  AnalyticsRangeQuery,
  BulkClickCount,
  CountryStat,
  DailyClickStat,
  DashboardOverview,
  DeviceBreakdown,
  RecentClickItem,
  RecentClicksQuery,
  ReferrerStat,
  TopUrlsMeta,
  TopUrlsQuery,
  TopUrlStat,
  UrlAnalyticsOverview,
  UrlDailyClicksQuery,
  UrlReferrersQuery,
  UrlScopedAnalyticsQuery,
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
  if (query.excludeBots) {
    params.set("excludeBots", "true");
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

export async function getUserDeviceAnalytics(
  query: AnalyticsRangeQuery = {},
  signal?: AbortSignal,
) {
  const qs = buildRangeParams(query).toString();
  return apiRequest<DeviceBreakdown, AnalyticsDateMeta>(
    `/api/v1/analytics/devices${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getUserCountryAnalytics(
  query: TopUrlsQuery = {},
  signal?: AbortSignal,
) {
  const params = buildRangeParams(query);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));

  const qs = params.toString();
  return apiRequest<CountryStat[], TopUrlsMeta>(
    `/api/v1/analytics/countries${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getUserRecentClicks(
  query: RecentClicksQuery = {},
  signal?: AbortSignal,
) {
  const params = buildRangeParams(query);
  if (query.shortCode) params.set("shortCode", query.shortCode);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));

  const qs = params.toString();
  return apiRequest<RecentClickItem[], TopUrlsMeta>(
    `/api/v1/analytics/recent-clicks${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function exportAnalyticsCsv(
  query: AnalyticsRangeQuery & { shortCode?: string } = {},
): Promise<Blob> {
  const params = buildRangeParams(query);
  if (query.shortCode) params.set("shortCode", query.shortCode);
  params.set("format", "csv");

  const response = await apiRawRequest(
    `/api/v1/analytics/export?${params.toString()}`,
  );
  return response.blob();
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
  excludeBots = false,
) {
  const qs = excludeBots ? "?excludeBots=true" : "";
  return apiRequest<UrlAnalyticsOverview>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}${qs}`,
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
  if (query.excludeBots) params.set("excludeBots", "true");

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
  if (query.excludeBots) params.set("excludeBots", "true");

  const qs = params.toString();
  return apiRequest<ReferrerStat[], UrlInventoryMeta>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}/referrers${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getUrlDeviceAnalytics(
  shortCode: string,
  query: UrlScopedAnalyticsQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.excludeBots) params.set("excludeBots", "true");

  const qs = params.toString();
  return apiRequest<DeviceBreakdown>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}/devices${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getUrlCountryAnalytics(
  shortCode: string,
  query: UrlScopedAnalyticsQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.excludeBots) params.set("excludeBots", "true");

  const qs = params.toString();
  return apiRequest<CountryStat[], UrlInventoryMeta>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}/countries${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getUrlRecentClicks(
  shortCode: string,
  query: UrlScopedAnalyticsQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.excludeBots) params.set("excludeBots", "true");

  const qs = params.toString();
  return apiRequest<RecentClickItem[], UrlInventoryMeta>(
    `/api/v1/analytics/${encodeURIComponent(shortCode)}/clicks${qs ? `?${qs}` : ""}`,
    { signal },
  );
}
