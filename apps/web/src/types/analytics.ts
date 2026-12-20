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
  botClicks?: number;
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
  botClicks?: number;
}

export interface DailyClickStat {
  date: string;
  clicks: number;
}

export interface ReferrerStat {
  referrer: string;
  clicks: number;
}

export interface BreakdownStat {
  name: string;
  clicks: number;
}

export interface DeviceBreakdown {
  devices: BreakdownStat[];
  browsers: BreakdownStat[];
  operatingSystems: BreakdownStat[];
}

export interface CountryStat {
  countryCode: string;
  clicks: number;
}

export interface RecentClickItem {
  id: string;
  shortCode: string;
  referrer: string | null;
  deviceType: string;
  browser: string;
  os: string;
  countryCode: string | null;
  region: string | null;
  isBot: boolean;
  clickedAt: string;
}

export interface AnalyticsRangeQuery {
  from?: string;
  to?: string;
  timezone?: string;
  excludeBots?: boolean;
}

export interface TopUrlsQuery extends AnalyticsRangeQuery {
  page?: number;
  limit?: number;
}

export interface RecentClicksQuery extends AnalyticsRangeQuery {
  shortCode?: string;
  page?: number;
  limit?: number;
}

export interface UrlDailyClicksQuery {
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  order?: "asc" | "desc";
  excludeBots?: boolean;
}

export interface UrlReferrersQuery {
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: "clicks" | "referrer";
  order?: "asc" | "desc";
  excludeBots?: boolean;
}

export interface UrlScopedAnalyticsQuery {
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  excludeBots?: boolean;
}
