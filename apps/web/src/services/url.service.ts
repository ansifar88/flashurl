import { apiRawRequest, apiRequest } from "@/lib/api/client";

import type {
  AliasAvailabilityResponse,
  BulkDeleteResponse,
  CreateUrlPayload,
  CreateUrlResponse,
  DashboardUrl,
  DeleteUrlResponse,
  RestoreUrlPayload,
  UpdateUrlPayload,
  UrlDetailResponse,
  UrlInventoryItem,
  UrlInventoryMeta,
  UrlInventoryQuery,
} from "@/types/url";

function buildInventoryParams(
  query: Omit<UrlInventoryQuery, "page" | "limit"> & {
    page?: number;
    limit?: number;
  } = {},
): string {
  const params = new URLSearchParams();

  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.order) params.set("order", query.order);

  const queryString = params.toString();
  return queryString ? `?${queryString}` : "";
}

export async function getUserUrls(
  query: UrlInventoryQuery = {},
  signal?: AbortSignal,
) {
  return apiRequest<UrlInventoryItem[], UrlInventoryMeta>(
    `/api/v1/urls${buildInventoryParams(query)}`,
    { signal },
  );
}

export async function getDashboardUrls(
  query: UrlInventoryQuery = {},
  signal?: AbortSignal,
) {
  return apiRequest<DashboardUrl[], UrlInventoryMeta>(
    `/api/v1/dashboard/urls${buildInventoryParams(query)}`,
    { signal },
  );
}

export async function createUrl(payload: CreateUrlPayload) {
  return apiRequest<CreateUrlResponse>("/api/v1/urls", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function checkAliasAvailability(
  alias: string,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ alias });
  return apiRequest<AliasAvailabilityResponse>(
    `/api/v1/urls/availability?${params.toString()}`,
    { signal },
  );
}

export async function getUrlByShortCode(
  shortCode: string,
  signal?: AbortSignal,
) {
  return apiRequest<UrlDetailResponse>(
    `/api/v1/urls/${encodeURIComponent(shortCode)}`,
    { signal },
  );
}

export async function updateUrl(shortCode: string, payload: UpdateUrlPayload) {
  return apiRequest<UrlDetailResponse>(
    `/api/v1/urls/${encodeURIComponent(shortCode)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteUrl(shortCode: string) {
  return apiRequest<DeleteUrlResponse>(
    `/api/v1/urls/${encodeURIComponent(shortCode)}`,
    {
      method: "DELETE",
    },
  );
}

export async function restoreUrl(
  shortCode: string,
  payload: RestoreUrlPayload = {},
) {
  return apiRequest<UrlDetailResponse>(
    `/api/v1/urls/${encodeURIComponent(shortCode)}/restore`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
}

export async function bulkDeleteUrls(shortCodes: string[]) {
  return apiRequest<BulkDeleteResponse>("/api/v1/urls/bulk-delete", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ shortCodes }),
  });
}

export async function exportUrlsCsv(
  query: Omit<UrlInventoryQuery, "page" | "limit"> = {},
): Promise<Blob> {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.order) params.set("order", query.order);
  params.set("format", "csv");

  const response = await apiRawRequest(
    `/api/v1/urls/export?${params.toString()}`,
  );
  return response.blob();
}

export async function fetchUrlQrSvg(
  shortCode: string,
  size = 256,
  signal?: AbortSignal,
): Promise<string> {
  const response = await apiRawRequest(
    `/api/v1/urls/${encodeURIComponent(shortCode)}/qr?format=svg&size=${size}`,
    { signal },
  );
  return response.text();
}

export async function fetchUrlQrPng(
  shortCode: string,
  size = 512,
): Promise<Blob> {
  const response = await apiRawRequest(
    `/api/v1/urls/${encodeURIComponent(shortCode)}/qr?format=png&size=${size}`,
  );
  return response.blob();
}
