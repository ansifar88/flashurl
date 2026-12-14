
export type UrlStatus = "active" | "expired" | "deleted";

export interface DashboardUrl {
  id: string;
  shortCode: string;
  originalUrl: string;
  expiresAt: string | null;
  isActive: boolean;
  customAlias: boolean;
  createdAt: string;
  updatedAt: string;
  status: UrlStatus;
  clicks: number;
}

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

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UrlInventoryResponse {
  success: true;
  message: string;
  data: UrlInventoryItem[];
  meta: {
    pagination: Pagination;
  };
}

export interface BulkClickCountResponse {
  success: true;
  message: string;
  data: Array<{
    shortCode: string;
    clicks: number;
  }>;
  meta: unknown;
}
