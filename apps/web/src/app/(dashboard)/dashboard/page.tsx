"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Info,
  Link2,
  MousePointerClick,
  Plus,
  RefreshCw,
  TrendingUp,
} from "lucide-react";

import { useAuth } from "@/contexts/auth-context";
import { useDashboard } from "@/contexts/dashboard-context";
import { notifyApiError } from "@/lib/notifications";
import {
  getAnalyticsOverview,
  getTopUrls,
  getUserTraffic,
} from "@/services/analytics.service";
import { getDashboardUrls, getUserUrls } from "@/services/url.service";
import type {
  DashboardOverview,
  TopUrlStat,
  UserTrafficPoint,
} from "@/types/analytics";
import type { DashboardUrl, UrlInventoryItem } from "@/types/url";
import {
  buildShortUrl,
  formatDate,
  formatNumber,
  getBrowserTimezone,
  getPresetDateRange,
} from "@/lib/utils/url";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CopyButton } from "@/components/ui/CopyButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { Skeleton } from "@/components/ui/Skeleton";

const TrafficChart = dynamic(
  () =>
    import("@/components/charts/TrafficChart").then(
      (mod) => mod.TrafficChart,
    ),
  {
    ssr: false,
    loading: () => <Skeleton style={{ height: 240, width: "100%" }} />,
  },
);

type RecentUrlRow = (DashboardUrl | UrlInventoryItem) & {
  clicks?: number;
};

export default function DashboardPage() {
  const { user } = useAuth();
  const { mutationVersion, openCreateModal } = useDashboard();

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [traffic, setTraffic] = useState<UserTrafficPoint[]>([]);
  const [topUrls, setTopUrls] = useState<TopUrlStat[]>([]);
  const [recentUrls, setRecentUrls] = useState<RecentUrlRow[]>([]);
  const [inventoryTotal, setInventoryTotal] = useState<number>(0);

  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(true);
  const [isLoadingUrls, setIsLoadingUrls] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [urlsError, setUrlsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeZone = getBrowserTimezone();
    const range30 = getPresetDateRange(30, timeZone);
    const range7 = getPresetDateRange(7, timeZone);

    async function loadAnalytics() {
      setIsLoadingAnalytics(true);
      setAnalyticsError(null);

      try {
        const [overviewRes, trafficRes, topRes] = await Promise.all([
          getAnalyticsOverview(
            { from: range30.from, to: range30.to, timezone: timeZone },
            controller.signal,
          ),
          getUserTraffic(
            { from: range7.from, to: range7.to, timezone: timeZone },
            controller.signal,
          ),
          getTopUrls(
            {
              from: range30.from,
              to: range30.to,
              timezone: timeZone,
              limit: 5,
            },
            controller.signal,
          ),
        ]);

        if (controller.signal.aborted) return;

        setOverview(overviewRes.data);
        setTraffic(trafficRes.data);
        setTopUrls(topRes.data);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setAnalyticsError(
            notifyApiError(
              error,
              "Unable to load analytics overview.",
              "dashboard-analytics-error",
            ),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingAnalytics(false);
        }
      }
    }

    async function loadRecentUrls() {
      setIsLoadingUrls(true);
      setUrlsError(null);

      try {
        const dashboardRes = await getDashboardUrls(
          { page: 1, limit: 5, sortBy: "createdAt", order: "desc" },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setRecentUrls(dashboardRes.data);
        setInventoryTotal(dashboardRes.meta.pagination.total);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        // Fallback to URL inventory if analytics bulk click lookup is unavailable.
        try {
          const fallbackRes = await getUserUrls(
            { page: 1, limit: 5, sortBy: "createdAt", order: "desc" },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setRecentUrls(fallbackRes.data);
          setInventoryTotal(fallbackRes.meta.pagination.total);
        } catch (fallbackErr) {
          if (
            fallbackErr instanceof DOMException &&
            fallbackErr.name === "AbortError"
          ) {
            return;
          }
          if (!controller.signal.aborted) {
            setUrlsError(
              notifyApiError(
                fallbackErr,
                "Unable to load recent URLs.",
                "dashboard-urls-error",
              ),
            );
          }
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingUrls(false);
        }
      }
    }

    void loadAnalytics();
    void loadRecentUrls();

    return () => controller.abort();
  }, [mutationVersion, reloadKey]);

  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";
  const initial = firstName.charAt(0).toUpperCase();
  const hasTrafficData = traffic.some((point) => point.clicks > 0);
  const totalTracked = overview?.totalUrls ?? 0;
  const activePct =
    totalTracked > 0
      ? Math.round(((overview?.activeUrls ?? 0) / totalTracked) * 100)
      : 0;
  const expiredPct =
    totalTracked > 0
      ? Math.round(((overview?.expiredUrls ?? 0) / totalTracked) * 100)
      : 0;
  const deletedPct =
    totalTracked > 0
      ? Math.round(((overview?.deletedUrls ?? 0) / totalTracked) * 100)
      : 0;

  const showSyncNotice =
    !isLoadingAnalytics &&
    !isLoadingUrls &&
    overview !== null &&
    inventoryTotal > overview.totalUrls;

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Workspace Dashboard</h1>
          <p className="welcome-description">
            Real-time URL inventory paired with 30-day click analytics.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={isLoadingAnalytics || isLoadingUrls}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={openCreateModal}
          >
            <Plus size={15} />
            Create URL
          </button>
        </div>
      </div>

      {analyticsError && (
        <ErrorBanner
          message={analyticsError}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}

      {showSyncNotice && (
        <div className="info-notice-banner" role="status">
          <Info size={16} />
          <span>
            You have {formatNumber(inventoryTotal)} links in your inventory, and{" "}
            {formatNumber(overview.totalUrls)} synced to analytics so far. Newly
            created links sync asynchronously via Kafka.
          </span>
        </div>
      )}

      <section className="welcome-grid">
        <div className="welcome-card">
          <div className="welcome-card-top">
            <div className="welcome-avatar">{initial}</div>
            <Link href="/urls" className="text-action">
              Manage URLs <ArrowUpRight size={14} />
            </Link>
          </div>
          <div>
            <p className="eyebrow">WELCOME BACK</p>
            <h1>Hello, {firstName}.</h1>
            <p className="welcome-description">
              Monitor your shortened links, expiration status, and click trends.
            </p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <p className="eyebrow">TOTAL LINKS</p>
            <span className="stat-icon teal">
              <Link2 size={17} />
            </span>
          </div>
          {isLoadingUrls && isLoadingAnalytics ? (
            <Skeleton style={{ height: 32, width: 72 }} />
          ) : (
            <h2>
              {formatNumber(
                Math.max(inventoryTotal, overview?.totalUrls ?? 0),
              )}
            </h2>
          )}
          <div className="stat-bottom">
            <span>
              {overview
                ? `${formatNumber(overview.activeUrls)} active · ${formatNumber(overview.expiredUrls)} expired`
                : "Your shortened URLs"}
            </span>
            <CheckCircle2 size={15} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <p className="eyebrow">30-DAY CLICKS</p>
            <span className="stat-icon emerald">
              <MousePointerClick size={17} />
            </span>
          </div>
          {isLoadingAnalytics ? (
            <Skeleton style={{ height: 32, width: 72 }} />
          ) : (
            <h2>{overview ? formatNumber(overview.totalClicks) : "—"}</h2>
          )}
          <div className="stat-bottom">
            <span>
              {overview
                ? `${formatNumber(overview.urlsWithClicks)} links clicked`
                : "Last 30 days"}
            </span>
            <TrendingUp size={15} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <p className="eyebrow">ACTIVE LINKS</p>
            <span className="stat-icon amber">
              <Activity size={17} />
            </span>
          </div>
          {isLoadingAnalytics ? (
            <Skeleton style={{ height: 32, width: 72 }} />
          ) : (
            <h2>{overview ? formatNumber(overview.activeUrls) : "—"}</h2>
          )}
          <div className="stat-bottom">
            <span>
              {overview
                ? `${formatNumber(overview.deletedUrls)} deactivated`
                : "Ready for redirect"}
            </span>
            <Clock3 size={15} />
          </div>
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PERFORMANCE</p>
            <h2>Click activity</h2>
          </div>
          <div className="page-header-actions">
            <span className="period-label">Last 7 days</span>
            <Link href="/analytics" className="text-action">
              Full analytics <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          {isLoadingAnalytics ? (
            <Skeleton style={{ height: 240, width: "100%" }} />
          ) : analyticsError ? (
            <EmptyState
              compact
              icon={<TrendingUp size={22} />}
              title="Traffic chart unavailable"
              description="We couldn't fetch your recent click activity right now."
            />
          ) : !hasTrafficData ? (
            <EmptyState
              compact
              icon={<TrendingUp size={22} />}
              title="No clicks recorded in the last 7 days"
              description="Share your shortened links to start seeing daily click trends here."
            />
          ) : (
            <TrafficChart data={traffic} height={240} />
          )}
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">RECENT INVENTORY</p>
            <h2>Recent URLs</h2>
          </div>

          <Link href="/urls" className="text-action">
            Full list <ArrowUpRight size={14} />
          </Link>
        </div>

        <div style={{ marginTop: 14 }}>
          {urlsError && (
            <ErrorBanner
              message={urlsError}
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          )}

          {isLoadingUrls && (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton style={{ height: 48, width: "100%" }} />
              <Skeleton style={{ height: 48, width: "100%" }} />
              <Skeleton style={{ height: 48, width: "100%" }} />
            </div>
          )}

          {!isLoadingUrls && !urlsError && recentUrls.length === 0 && (
            <EmptyState
              icon={<Link2 size={22} />}
              title="No shortened URLs yet"
              description="Create your first short link to start managing destinations and tracking clicks."
              action={
                <button
                  type="button"
                  className="btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={16} />
                  Create URL
                </button>
              }
            />
          )}

          {!isLoadingUrls && !urlsError && recentUrls.length > 0 && (
            <>
              <div className="url-table-wrapper">
                <table className="url-table">
                  <thead>
                    <tr>
                      <th>Short code</th>
                      <th>Destination</th>
                      <th>Status</th>
                      <th>Clicks</th>
                      <th>Created</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentUrls.map((item) => {
                      const shortUrl = buildShortUrl(item.shortCode);
                      return (
                        <tr key={item.id}>
                          <td>
                            <div className="url-short-cell">
                              <Link
                                href={`/urls/${item.shortCode}`}
                                className="url-short-code"
                              >
                                {item.shortCode}
                              </Link>
                              <CopyButton value={shortUrl} />
                            </div>
                          </td>
                          <td className="url-original-cell">
                            <span
                              className="url-original"
                              title={item.originalUrl}
                            >
                              {item.originalUrl}
                            </span>
                          </td>
                          <td>
                            <StatusBadge status={item.status} />
                          </td>
                          <td>
                            {"clicks" in item &&
                            typeof item.clicks === "number"
                              ? formatNumber(item.clicks)
                              : "—"}
                          </td>
                          <td>{formatDate(item.createdAt)}</td>
                          <td>
                            <div className="url-actions-cell">
                              <a
                                href={shortUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="icon-action-btn"
                                title="Open shortened URL"
                                aria-label={`Open ${item.shortCode}`}
                              >
                                <ExternalLink size={14} />
                              </a>
                              <Link
                                href={`/urls/${item.shortCode}`}
                                className="btn-secondary btn-sm"
                              >
                                Details
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="url-mobile-list">
                {recentUrls.map((item) => {
                  const shortUrl = buildShortUrl(item.shortCode);
                  return (
                    <div className="url-mobile-card" key={item.id}>
                      <div className="url-mobile-card-head">
                        <Link
                          href={`/urls/${item.shortCode}`}
                          className="url-short-code"
                        >
                          {item.shortCode}
                        </Link>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="url-mobile-dest">{item.originalUrl}</p>
                      <div className="url-mobile-meta">
                        <span>
                          Clicks:{" "}
                          {"clicks" in item && typeof item.clicks === "number"
                            ? formatNumber(item.clicks)
                            : "—"}
                        </span>
                        <span>Created: {formatDate(item.createdAt)}</span>
                      </div>
                      <div className="url-mobile-actions">
                        <CopyButton
                          value={shortUrl}
                          variant="pill"
                          label="Copy"
                        />
                        <Link
                          href={`/urls/${item.shortCode}`}
                          className="btn-secondary btn-sm"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      <section className="dashboard-bottom-grid">
        <div className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">ENGAGEMENT (30 DAYS)</p>
              <h2>Top performing links</h2>
            </div>
            <Link href="/analytics" className="text-action">
              View all <ArrowUpRight size={14} />
            </Link>
          </div>

          {isLoadingAnalytics ? (
            <div className="compact-list">
              <Skeleton style={{ height: 46, width: "100%" }} />
              <Skeleton style={{ height: 46, width: "100%" }} />
            </div>
          ) : topUrls.length === 0 ? (
            <EmptyState
              compact
              icon={<MousePointerClick size={20} />}
              title="No link clicks yet"
              description="Your most clicked URLs over the past 30 days will appear here."
            />
          ) : (
            <div className="compact-list">
              {topUrls.map((item, idx) => (
                <Link
                  key={item.shortCode}
                  href={`/urls/${item.shortCode}`}
                  className="compact-list-row"
                >
                  <div className="compact-list-primary">
                    <span className="compact-list-code">
                      #{idx + 1} · {item.shortCode}
                    </span>
                    <span className="compact-list-sub">
                      Click to inspect daily &amp; referrer stats
                    </span>
                  </div>
                  <span className="compact-list-metric">
                    {formatNumber(item.clicks)}{" "}
                    {item.clicks === 1 ? "click" : "clicks"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LIFECYCLE</p>
              <h2>Link health</h2>
            </div>
            <span className="period-label">
              {overview ? `${formatNumber(totalTracked)} tracked` : "—"}
            </span>
          </div>

          {isLoadingAnalytics ? (
            <div className="compact-list">
              <Skeleton style={{ height: 34, width: "100%" }} />
              <Skeleton style={{ height: 34, width: "100%" }} />
              <Skeleton style={{ height: 34, width: "100%" }} />
            </div>
          ) : !overview || totalTracked === 0 ? (
            <EmptyState
              compact
              icon={<Activity size={20} />}
              title="No tracked links yet"
              description="Active, expired, and deactivated URL counts will appear here."
            />
          ) : (
            <div className="health-bars">
              <div className="health-row">
                <div className="health-row-meta">
                  <span>Active</span>
                  <strong>
                    {formatNumber(overview.activeUrls)} ({activePct}%)
                  </strong>
                </div>
                <div className="health-track">
                  <div
                    className="health-fill health-fill-active"
                    style={{ width: `${activePct}%` }}
                  />
                </div>
              </div>

              <div className="health-row">
                <div className="health-row-meta">
                  <span>Expired</span>
                  <strong>
                    {formatNumber(overview.expiredUrls)} ({expiredPct}%)
                  </strong>
                </div>
                <div className="health-track">
                  <div
                    className="health-fill health-fill-expired"
                    style={{ width: `${expiredPct}%` }}
                  />
                </div>
              </div>

              <div className="health-row">
                <div className="health-row-meta">
                  <span>Deactivated (soft deleted)</span>
                  <strong>
                    {formatNumber(overview.deletedUrls)} ({deletedPct}%)
                  </strong>
                </div>
                <div className="health-track">
                  <div
                    className="health-fill health-fill-deleted"
                    style={{ width: `${deletedPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
