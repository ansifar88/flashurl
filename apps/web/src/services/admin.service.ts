import { ApiError, apiRequest, getApiBaseUrl } from "@/lib/api/client";
import type {
  AdminActivityItem,
  AdminActivityQuery,
  AdminAnalyticsOverview,
  AdminAnalyticsQuery,
  AdminOverview,
  AdminPaginationMeta,
  AdminSystemHealth,
  AdminTopUrlStat,
  AdminTopUserStat,
  AdminTrafficPoint,
  AdminUrlItem,
  AdminUrlsQuery,
  AdminUser,
  AdminUserDetail,
  AdminUsersQuery,
  GatewayHealthProbe,
} from "@/types/admin";
import type { AnalyticsDateMeta, TopUrlsMeta } from "@/types/analytics";
import type { UrlInventoryItem, UrlInventoryMeta } from "@/types/url";

export function isMissingBackendEndpoint(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return (
    error.status === 404 ||
    error.status === 501 ||
    error.code === "API_ROUTE_NOT_FOUND"
  );
}

export function isForbiddenAdminError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

export async function getAdminOverview(signal?: AbortSignal) {
  return apiRequest<AdminOverview>("/api/v1/admin/overview", { signal });
}

export async function getAdminUsers(
  query: AdminUsersQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.search) params.set("search", query.search);
  if (query.status && query.status !== "all") params.set("status", query.status);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.order) params.set("order", query.order);

  const qs = params.toString();
  return apiRequest<AdminUser[], AdminPaginationMeta>(
    `/api/v1/admin/users${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminUserDetail(
  userId: string,
  signal?: AbortSignal,
) {
  return apiRequest<AdminUserDetail>(
    `/api/v1/admin/users/${encodeURIComponent(userId)}`,
    { signal },
  );
}

export async function updateAdminUserStatus(
  userId: string,
  isActive: boolean,
) {
  return apiRequest<AdminUser>(
    `/api/v1/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ isActive }),
    },
  );
}

export async function getAdminUserUrls(
  userId: string,
  query: { page?: number; limit?: number } = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));

  const qs = params.toString();
  return apiRequest<UrlInventoryItem[], UrlInventoryMeta>(
    `/api/v1/admin/users/${encodeURIComponent(userId)}/urls${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminUserAnalytics(
  userId: string,
  signal?: AbortSignal,
) {
  return apiRequest<{
    totalUrls: number;
    activeUrls: number;
    totalClicks: number;
  }>(`/api/v1/admin/users/${encodeURIComponent(userId)}/analytics`, { signal });
}

export async function getAdminUrls(
  query: AdminUrlsQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.search) params.set("search", query.search);
  if (query.status && query.status !== "all") params.set("status", query.status);
  if (query.userId) params.set("userId", query.userId);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.order) params.set("order", query.order);

  const qs = params.toString();
  return apiRequest<AdminUrlItem[], AdminPaginationMeta>(
    `/api/v1/admin/urls${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminUrlDetail(
  urlId: string,
  signal?: AbortSignal,
) {
  return apiRequest<AdminUrlItem>(
    `/api/v1/admin/urls/${encodeURIComponent(urlId)}`,
    { signal },
  );
}

export async function updateAdminUrlStatus(
  urlId: string,
  isActive: boolean,
) {
  return apiRequest<AdminUrlItem>(
    `/api/v1/admin/urls/${encodeURIComponent(urlId)}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ isActive }),
    },
  );
}

export async function deleteAdminUrl(urlId: string) {
  return apiRequest<{ id: string; isActive: false }>(
    `/api/v1/admin/urls/${encodeURIComponent(urlId)}`,
    {
      method: "DELETE",
    },
  );
}

function buildAdminAnalyticsParams(query: AdminAnalyticsQuery = {}): URLSearchParams {
  const params = new URLSearchParams();
  if (query.from && query.to) {
    params.set("from", query.from);
    params.set("to", query.to);
  }
  if (query.timezone) params.set("timezone", query.timezone);
  if (query.excludeBots) params.set("excludeBots", "true");
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  return params;
}

export async function getAdminAnalyticsOverview(
  query: AdminAnalyticsQuery = {},
  signal?: AbortSignal,
) {
  const qs = buildAdminAnalyticsParams(query).toString();
  return apiRequest<AdminAnalyticsOverview, AnalyticsDateMeta>(
    `/api/v1/admin/analytics/overview${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminTraffic(
  query: AdminAnalyticsQuery = {},
  signal?: AbortSignal,
) {
  const qs = buildAdminAnalyticsParams(query).toString();
  return apiRequest<AdminTrafficPoint[], AnalyticsDateMeta>(
    `/api/v1/admin/analytics/traffic${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminTopUrls(
  query: AdminAnalyticsQuery = {},
  signal?: AbortSignal,
) {
  const qs = buildAdminAnalyticsParams(query).toString();
  return apiRequest<AdminTopUrlStat[], TopUrlsMeta>(
    `/api/v1/admin/analytics/top-urls${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminTopUsers(
  query: AdminAnalyticsQuery = {},
  signal?: AbortSignal,
) {
  const qs = buildAdminAnalyticsParams(query).toString();
  return apiRequest<AdminTopUserStat[], TopUrlsMeta>(
    `/api/v1/admin/analytics/top-users${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminActivity(
  query: AdminActivityQuery = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.action) params.set("action", query.action);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);

  const qs = params.toString();
  return apiRequest<AdminActivityItem[], AdminPaginationMeta>(
    `/api/v1/admin/activity${qs ? `?${qs}` : ""}`,
    { signal },
  );
}

export async function getAdminSystemHealth(signal?: AbortSignal) {
  return apiRequest<AdminSystemHealth>("/api/v1/admin/system/health", {
    signal,
  });
}

async function fetchGatewayProbe(
  path: "/health" | "/ready",
  signal?: AbortSignal,
): Promise<GatewayHealthProbe> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });

  const body = (await response.json()) as GatewayHealthProbe;
  return body;
}

export async function getGatewayHealthProbe(signal?: AbortSignal) {
  return fetchGatewayProbe("/health", signal);
}

export async function getGatewayReadinessProbe(signal?: AbortSignal) {
  return fetchGatewayProbe("/ready", signal);
}
