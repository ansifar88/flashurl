"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  Bot,
  ExternalLink,
  Link2,
  MousePointerClick,
  RefreshCw,
  Users,
} from "lucide-react";

import {
  getAdminAnalyticsOverview,
  getAdminTopUrls,
  getAdminTopUsers,
  getAdminTraffic,
} from "@/services/admin.service";
import { notifyApiError } from "@/lib/notifications";
import type {
  AdminAnalyticsOverview,
  AdminTopUrlStat,
  AdminTopUserStat,
  AdminTrafficPoint,
} from "@/types/admin";
import {
  buildShortUrl,
  formatNumber,
  getBrowserTimezone,
  getPresetDateRange,
} from "@/lib/utils/url";
import { AdminCapabilityBanner } from "@/components/admin/AdminCapabilityBanner";
import { EmptyState } from "@/components/ui/EmptyState";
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

export default function AdminAnalyticsPage() {
  const initialTz = getBrowserTimezone();
  const initialRange = getPresetDateRange(30, initialTz);

  const [preset, setPreset] = useState<7 | 30 | 90>(30);
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [excludeBots, setExcludeBots] = useState(false);

  const [overview, setOverview] = useState<AdminAnalyticsOverview | null>(null);
  const [traffic, setTraffic] = useState<AdminTrafficPoint[]>([]);
  const [topUrls, setTopUrls] = useState<AdminTopUrlStat[]>([]);
  const [topUsers, setTopUsers] = useState<AdminTopUserStat[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  function selectPreset(days: 7 | 30 | 90) {
    const next = getPresetDateRange(days, getBrowserTimezone());
    setPreset(days);
    setFromDate(next.from);
    setToDate(next.to);
  }

  useEffect(() => {
    const controller = new AbortController();
    const tz = getBrowserTimezone();

    async function loadAnalytics() {
      setIsLoading(true);
      setError(null);

      try {
        const query = {
          from: fromDate,
          to: toDate,
          timezone: tz,
          excludeBots,
        };

        const [ovRes, trRes, urlsRes, usersRes] = await Promise.allSettled([
          getAdminAnalyticsOverview(query, controller.signal),
          getAdminTraffic(query, controller.signal),
          getAdminTopUrls({ ...query, page: 1, limit: 10 }, controller.signal),
          getAdminTopUsers(
            { ...query, page: 1, limit: 10 },
            controller.signal,
          ),
        ]);

        if (controller.signal.aborted) return;

        if (ovRes.status === "fulfilled") {
          setOverview(ovRes.value.data);
        } else {
          setOverview(null);
          setError(ovRes.reason);
          notifyApiError(
            ovRes.reason,
            "Unable to load platform analytics overview.",
            "admin-analytics-error",
          );
        }

        setTraffic(trRes.status === "fulfilled" ? trRes.value.data : []);
        setTopUrls(urlsRes.status === "fulfilled" ? urlsRes.value.data : []);
        setTopUsers(usersRes.status === "fulfilled" ? usersRes.value.data : []);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadAnalytics();
    return () => controller.abort();
  }, [fromDate, toDate, excludeBots, reloadKey]);

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">PLATFORM ANALYTICS</p>
          <h1>Global Traffic &amp; Growth</h1>
          <p className="welcome-description">
            Platform-wide click trends, top-performing URLs, and most active
            accounts.
          </p>
        </div>

        <div className="page-header-actions">
          <div className="preset-group" role="group" aria-label="Date presets">
            <button
              type="button"
              className={`preset-btn ${preset === 7 ? "active" : ""}`}
              onClick={() => selectPreset(7)}
            >
              7 days
            </button>
            <button
              type="button"
              className={`preset-btn ${preset === 30 ? "active" : ""}`}
              onClick={() => selectPreset(30)}
            >
              30 days
            </button>
            <button
              type="button"
              className={`preset-btn ${preset === 90 ? "active" : ""}`}
              onClick={() => selectPreset(90)}
            >
              90 days
            </button>
          </div>

          <label className="bot-filter-toggle">
            <input
              type="checkbox"
              checked={excludeBots}
              onChange={(e) => setExcludeBots(e.target.checked)}
            />
            <Bot size={14} />
            Exclude bots
          </label>

          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={isLoading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      {error !== null && (
        <AdminCapabilityBanner
          error={error}
          endpoint="GET /api/v1/admin/analytics/*"
          featureName="Platform-wide analytics"
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}

      <section className="kpi-grid-4" aria-label="Platform analytics KPIs">
        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Total clicks</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 80 }} />
                ) : overview ? (
                  formatNumber(overview.totalClicks)
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <span className="stat-icon-box teal">
              <MousePointerClick size={18} />
            </span>
          </div>
          <div className="stat-bottom">
            <span className="stat-note">
              {fromDate} to {toDate}
            </span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Total URLs</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 70 }} />
                ) : overview ? (
                  formatNumber(overview.totalUrls)
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <span className="stat-icon-box teal">
              <Link2 size={18} />
            </span>
          </div>
          <div className="stat-bottom">
            <span className="stat-note">
              {overview
                ? `${formatNumber(overview.activeUrls)} active`
                : "Platform URL inventory"}
            </span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">URLs with clicks</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 70 }} />
                ) : overview?.urlsWithClicks !== undefined ? (
                  formatNumber(overview.urlsWithClicks)
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <span className="stat-icon-box teal">
              <Activity size={18} />
            </span>
          </div>
          <div className="stat-bottom">
            <span className="stat-note">Active traffic engagement</span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Platform users</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 70 }} />
                ) : overview?.totalUsers !== undefined ? (
                  formatNumber(overview.totalUsers)
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <span className="stat-icon-box teal">
              <Users size={18} />
            </span>
          </div>
          <div className="stat-bottom">
            <span className="stat-note">Registered accounts</span>
          </div>
        </article>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">TRAFFIC TIMELINE</p>
            <h2>Platform daily clicks</h2>
          </div>
        </div>

        {isLoading ? (
          <Skeleton style={{ height: 240, width: "100%" }} />
        ) : traffic.length > 0 ? (
          <TrafficChart data={traffic} height={250} />
        ) : (
          <EmptyState
            icon={<BarChart3 size={24} />}
            title="No traffic timeline available"
            description={
              error
                ? "Requires GET /api/v1/admin/analytics/traffic route registration on analytics-service."
                : "No clicks recorded in the selected date window."
            }
          />
        )}
      </section>

      <div className="admin-two-col">
        <section className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">TOP LINKS</p>
              <h2>Top-performing URLs</h2>
            </div>
          </div>

          {isLoading ? (
            <Skeleton style={{ height: 140, width: "100%" }} />
          ) : topUrls.length === 0 ? (
            <EmptyState
              icon={<Link2 size={22} />}
              title="No top URLs available"
              description="Top links populate from GET /api/v1/admin/analytics/top-urls."
            />
          ) : (
            <>
              <div className="url-table-wrapper">
                <table className="url-table">
                  <thead>
                    <tr>
                      <th>Short link</th>
                      <th>Owner</th>
                      <th>Clicks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topUrls.map((row) => {
                      const url = buildShortUrl(row.shortCode);
                      return (
                        <tr key={row.shortCode}>
                          <td>
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="url-short-code"
                            >
                              /{row.shortCode} <ExternalLink size={12} />
                            </a>
                          </td>
                          <td>{row.ownerEmail ?? row.ownerName ?? "—"}</td>
                          <td>
                            <strong>{formatNumber(row.clicks)}</strong>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="url-mobile-list">
                {topUrls.map((row) => {
                  const url = buildShortUrl(row.shortCode);
                  return (
                    <article key={row.shortCode} className="url-mobile-card">
                      <div className="url-mobile-card-head">
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="url-short-code"
                        >
                          /{row.shortCode} <ExternalLink size={12} />
                        </a>
                        <strong>{formatNumber(row.clicks)} clicks</strong>
                      </div>
                      <p className="table-subtext">
                        Owner: {row.ownerEmail ?? row.ownerName ?? "—"}
                      </p>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">ACTIVE ACCOUNTS</p>
              <h2>Most active users</h2>
            </div>
          </div>

          {isLoading ? (
            <Skeleton style={{ height: 140, width: "100%" }} />
          ) : topUsers.length === 0 ? (
            <EmptyState
              icon={<Users size={22} />}
              title="No user ranking available"
              description="Top accounts populate from GET /api/v1/admin/analytics/top-users."
            />
          ) : (
            <>
              <div className="url-table-wrapper">
                <table className="url-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>URLs</th>
                      <th>Total clicks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topUsers.map((row) => (
                      <tr key={row.userId}>
                        <td>
                          <Link
                            href={`/admin/urls?userId=${encodeURIComponent(row.userId)}`}
                            className="text-action"
                          >
                            {row.name}
                          </Link>
                          <div className="table-subtext">{row.email}</div>
                        </td>
                        <td>{formatNumber(row.urlCount)}</td>
                        <td>
                          <strong>{formatNumber(row.totalClicks)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="url-mobile-list">
                {topUsers.map((row) => (
                  <article key={row.userId} className="url-mobile-card">
                    <div className="url-mobile-card-head">
                      <Link
                        href={`/admin/urls?userId=${encodeURIComponent(row.userId)}`}
                        className="text-action"
                      >
                        {row.name}
                      </Link>
                      <strong>{formatNumber(row.totalClicks)} clicks</strong>
                    </div>
                    <div className="url-mobile-meta">
                      <span>{row.email}</span>
                      <span>{formatNumber(row.urlCount)} URLs</span>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
