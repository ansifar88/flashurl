import type { UrlPagination } from "./url";

export interface DateRangeMeta {
  from: string;
  to: string;
  timezone: string;
}

export interface AnalyticsDateMeta {
  dateRange: DateRangeMeta;
}

export interface DashboardOverview {
  totalUrls: number;
  activeUrls: number;
  expiredUrls: number;
  deletedUrls: number;
  totalClicks: number;
  urlsWithClicks: number;
}

export interface UserTrafficPoint {
  date: string;
  clicks: number;
}

export interface TopUrlStat {
  shortCode: string;
  clicks: number;
}

export interface TopUrlsMeta {
  pagination: UrlPagination;
  dateRange: DateRangeMeta;
}

export interface BulkClickCount {
  shortCode: string;
  clicks: number;
}

export interface UrlAnalyticsOverview {
  totalClicks: number;
  uniqueReferrers: number;
}

export interface DailyClickStat {
  date: string;
  clicks: number;
}

export interface ReferrerStat {
  referrer: string;
  clicks: number;
}

export interface AnalyticsRangeQuery {
  from?: string;
  to?: string;
  timezone?: string;
}

export interface TopUrlsQuery extends AnalyticsRangeQuery {
  page?: number;
  limit?: number;
}

export interface UrlDailyClicksQuery {
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  order?: "asc" | "desc";
}

export interface UrlReferrersQuery {
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: "clicks" | "referrer";
  order?: "asc" | "desc";
}
