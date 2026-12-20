import type { UserRole } from "@/services/auth.service";
import type {
  AnalyticsDateMeta,
  AnalyticsRangeQuery,
  TopUrlsMeta,
} from "./analytics";
import type { UrlPagination, UrlStatus } from "./url";

export interface AdminPaginationMeta {
  pagination: UrlPagination;
}

export interface AdminTrendPoint {
  date: string;
  count: number;
}

export interface AdminOverview {
  totalUsers: number;
  activeUsers?: number;
  totalUrls: number;
  activeUrls: number;
  expiredUrls: number;
  deletedUrls: number;
  totalClicks: number;
  urlCreationTrends?: AdminTrendPoint[];
  userRegistrationTrends?: AdminTrendPoint[];
  dailyClickTrends?: Array<{ date: string; clicks: number }>;
  recentActivity?: AdminActivityItem[];
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  emailVerifiedAt: string | null;
  urlCount?: number;
  totalClicks?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminUserDetail extends AdminUser {
  activeUrlCount?: number;
  expiredUrlCount?: number;
  deletedUrlCount?: number;
  lastActiveAt?: string | null;
}

export interface AdminUsersQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | "active" | "inactive";
  sortBy?: "createdAt" | "name" | "email" | "urlCount";
  order?: "asc" | "desc";
}

export interface AdminUrlOwnerSummary {
  id: string;
  name: string;
  email: string;
}

export interface AdminUrlItem {
  id: string;
  shortCode: string;
  originalUrl: string;
  userId: string | null;
  owner?: AdminUrlOwnerSummary | null;
  expiresAt: string | null;
  isActive: boolean;
  customAlias: boolean;
  status: UrlStatus;
  clicks?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUrlsQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: "all" | UrlStatus;
  userId?: string;
  from?: string;
  to?: string;
  sortBy?: "createdAt" | "expiresAt" | "shortCode" | "clicks";
  order?: "asc" | "desc";
}

export interface AdminAnalyticsOverview {
  totalClicks: number;
  totalUrls: number;
  activeUrls: number;
  expiredUrls: number;
  deletedUrls: number;
  totalUsers?: number;
  urlsWithClicks?: number;
  botClicks?: number;
}

export interface AdminTrafficPoint {
  date: string;
  clicks: number;
  urlsCreated?: number;
  usersRegistered?: number;
}

export interface AdminTopUrlStat {
  shortCode: string;
  originalUrl?: string;
  ownerName?: string | null;
  ownerEmail?: string | null;
  clicks: number;
}

export interface AdminTopUserStat {
  userId: string;
  name: string;
  email: string;
  urlCount: number;
  totalClicks: number;
}

export type AdminAnalyticsQuery = AnalyticsRangeQuery & {
  page?: number;
  limit?: number;
};

export type AdminActivityResult = "success" | "failure" | string;

export interface AdminActivityItem {
  id: string;
  actorId: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel?: string | null;
  result?: AdminActivityResult;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminActivityQuery {
  page?: number;
  limit?: number;
  action?: string;
  from?: string;
  to?: string;
}

export interface ServiceHealthCheck {
  service: string;
  status: "healthy" | "ready" | "degraded" | "not_ready" | "unavailable" | string;
  latencyMs?: number | null;
  dependencies?: Record<string, string | boolean>;
  timestamp?: string;
}

export interface AdminSystemHealth {
  overallStatus: "healthy" | "degraded" | "unavailable" | string;
  services: ServiceHealthCheck[];
  checkedAt: string;
}

export interface GatewayHealthProbe {
  service: string;
  status: string;
  dependencies?: Record<string, string | boolean>;
  timestamp?: string;
}

export type AdminAnalyticsMeta = AnalyticsDateMeta | TopUrlsMeta;
