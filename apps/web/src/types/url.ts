export type UrlStatus = "active" | "expired" | "deleted";

export interface UrlInventoryItem {
  id: string;
  shortCode: string;
  originalUrl: string;
  expiresAt: string | null;
  isActive: boolean;
  customAlias: boolean;
  createdAt: string;
  updatedAt: string;
  status: UrlStatus;
}

export interface DashboardUrl extends UrlInventoryItem {
  clicks: number;
}

export interface UrlPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UrlInventoryMeta {
  pagination: UrlPagination;
}

export interface UrlInventoryQuery {
  page?: number;
  limit?: number;
  status?: "all" | UrlStatus;
  search?: string;
  sortBy?: "createdAt" | "expiresAt" | "shortCode";
  order?: "asc" | "desc";
}

export interface CreateUrlPayload {
  originalUrl: string;
  expiresAt?: string | null;
  customAlias?: string | null;
}

export interface CreateUrlResponse {
  id: string;
  shortCode: string;
  shortUrl: string;
  originalUrl: string;
  expiresAt: string | null;
  customAlias: boolean;
}

export interface UrlDetailResponse {
  id: string;
  shortCode: string;
  originalUrl: string;
  expiresAt: string | null;
  isActive: boolean;
  customAlias?: boolean;
}

export interface UpdateUrlPayload {
  originalUrl?: string;
  expiresAt?: string | null;
}

export interface RestoreUrlPayload {
  expiresAt?: string | null;
}

export interface DeleteUrlResponse {
  id: string;
  shortCode: string;
  isActive: false;
}

export interface AliasAvailabilityResponse {
  alias: string;
  available: boolean;
  reason: "invalid_format" | "reserved" | "taken" | null;
}

export interface BulkDeleteResponse {
  deactivatedCount: number;
  shortCodes: string[];
}
