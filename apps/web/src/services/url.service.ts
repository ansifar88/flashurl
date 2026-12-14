
import { apiRequest } from "@/lib/api/client";

import type {
  UrlInventoryItem,
  UrlInventoryMeta,
  UrlInventoryQuery,
} from "@/types/url";

export async function getUserUrls(
  query: UrlInventoryQuery = {},
) {
  const params = new URLSearchParams();

  if (query.page !== undefined) params.set("page", String(query.page));
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.order) params.set("order", query.order);

  const queryString = params.toString();

  return apiRequest<UrlInventoryItem[], UrlInventoryMeta>(
    `/api/v1/urls${queryString ? `?${queryString}` : ""}`,
  );
}
