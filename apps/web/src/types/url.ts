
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
