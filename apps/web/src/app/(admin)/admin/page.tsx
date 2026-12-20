"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  Link2,
  MousePointerClick,
  PieChart,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";

import { getAdminOverview } from "@/services/admin.service";
import { notifyApiError } from "@/lib/notifications";
import type { AdminOverview } from "@/types/admin";
import { formatDateTime, formatNumber } from "@/lib/utils/url";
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
    loading: () => <Skeleton style={{ height: 220, width: "100%" }} />,
  },
);

export default function AdminOverviewPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setIsLoading(true);
      setError(null);

      try {
        const res = await getAdminOverview(controller.signal);
        if (!controller.signal.aborted) {
          setOverview(res.data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setOverview(null);
          setError(err);
          notifyApiError(
            err,
            "Unable to load platform overview metrics.",
            "admin-overview-error",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [reloadKey]);

  const totalUrls = overview?.totalUrls ?? 0;
  const activePct =
    totalUrls > 0 && overview
      ? Math.round((overview.activeUrls / totalUrls) * 100)
      : 0;
  const expiredPct =
    totalUrls > 0 && overview
      ? Math.round((overview.expiredUrls / totalUrls) * 100)
      : 0;
  const deletedPct =
    totalUrls > 0 && overview
      ? Math.round((overview.deletedUrls / totalUrls) * 100)
      : 0;

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">PLATFORM OVERVIEW</p>
          <h1>Administrator Control Center</h1>
          <p className="welcome-description">
            Platform-wide metrics across registered users, link lifecycle,
            clicks, and recent governance activity.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={isLoading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
          <Link href="/admin/users" className="btn-primary btn-sm">
            Manage Users
          </Link>
        </div>
      </div>

      {error !== null && (
        <AdminCapabilityBanner
          error={error}
          endpoint="GET /api/v1/admin/overview"
          featureName="Platform overview metrics"
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}

      <section className="kpi-grid-3" aria-label="Platform KPIs">
        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Registered users</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 72 }} />
                ) : overview ? (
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
            <span className="stat-note">
              {overview?.activeUsers !== undefined
                ? `${formatNumber(overview.activeUsers)} active accounts`
                : "Total platform accounts"}
            </span>
            <Link href="/admin/users" className="stat-pill">
              Users <ArrowUpRight size={12} />
            </Link>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Platform URLs</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 72 }} />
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
            <span className="stat-note">Across all accounts &amp; guests</span>
            <Link href="/admin/urls" className="stat-pill">
              Inspect <ArrowUpRight size={12} />
            </Link>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Total platform clicks</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 84 }} />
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
            <span className="stat-note">All recorded redirect events</span>
            <Link href="/admin/analytics" className="stat-pill">
              Analytics <ArrowUpRight size={12} />
            </Link>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Active URLs</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 72 }} />
                ) : overview ? (
                  formatNumber(overview.activeUrls)
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <span className="stat-icon-box teal">
              <CheckCircle2 size={18} />
            </span>
          </div>
          <div className="stat-bottom">
            <span className="stat-note">Currently resolving redirects</span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Expired URLs</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 72 }} />
                ) : overview ? (
                  formatNumber(overview.expiredUrls)
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <span className="stat-icon-box amber">
              <Clock3 size={18} />
            </span>
          </div>
          <div className="stat-bottom">
            <span className="stat-note">Past configured TTL</span>
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div>
              <p className="stat-title">Deleted URLs</p>
              <strong className="stat-value">
                {isLoading ? (
                  <Skeleton style={{ height: 30, width: 72 }} />
                ) : overview ? (
                  formatNumber(overview.deletedUrls)
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <span className="stat-icon-box red">
              <Trash2 size={18} />
            </span>
          </div>
          <div className="stat-bottom">
            <span className="stat-note">Soft-deleted &amp; deactivated</span>
          </div>
        </article>
      </section>

      <div className="admin-two-col">
        <section className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">TRAFFIC TREND</p>
              <h2>Daily click activity</h2>
            </div>
            <Link href="/admin/analytics" className="text-action">
              Full analytics <ArrowUpRight size={14} />
            </Link>
          </div>

          {isLoading ? (
            <Skeleton style={{ height: 220, width: "100%" }} />
          ) : overview?.dailyClickTrends && overview.dailyClickTrends.length > 0 ? (
            <TrafficChart data={overview.dailyClickTrends} height={220} />
          ) : (
            <EmptyState
              icon={<MousePointerClick size={22} />}
              title="No click trend data available"
              description={
                error
                  ? "Waiting for GET /api/v1/admin/overview backend endpoint."
                  : "Platform daily click trends will appear once redirect traffic is recorded."
              }
            />
          )}
        </section>

        <section className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">INVENTORY HEALTH</p>
              <h2>URL status distribution</h2>
            </div>
            <Link href="/admin/urls" className="text-action">
              All URLs <ArrowUpRight size={14} />
            </Link>
          </div>

          {isLoading ? (
            <div className="breakdown-list">
              <Skeleton style={{ height: 28, width: "100%" }} />
              <Skeleton style={{ height: 28, width: "100%" }} />
              <Skeleton style={{ height: 28, width: "100%" }} />
            </div>
          ) : overview && totalUrls > 0 ? (
            <div className="health-bars">
              <div className="health-row">
                <div className="health-row-meta">
                  <span>Active URLs</span>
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
                  <span>Expired URLs</span>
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
                  <span>Deleted URLs</span>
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
          ) : (
            <EmptyState
              icon={<PieChart size={22} />}
              title="No distribution data yet"
              description={
                error
                  ? "Status breakdown requires the admin overview backend API."
                  : "No shortened URLs have been created on the platform yet."
              }
            />
          )}
        </section>
      </div>

      <div className="admin-two-col">
        <section className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LINK GROWTH</p>
              <h2>URL creation trends</h2>
            </div>
          </div>

          {isLoading ? (
            <Skeleton style={{ height: 200, width: "100%" }} />
          ) : overview?.urlCreationTrends &&
            overview.urlCreationTrends.length > 0 ? (
            <TrafficChart
              data={overview.urlCreationTrends.map((p) => ({
                date: p.date,
                clicks: p.count,
              }))}
              height={200}
              seriesLabel="URLs created"
              unitLabel="URLs"
            />
          ) : (
            <EmptyState
              icon={<Link2 size={22} />}
              title="No URL creation trend data"
              description={
                error
                  ? "Requires GET /api/v1/admin/overview backend support."
                  : "URL creation series will appear as links are generated."
              }
            />
          )}
        </section>

        <section className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">USER GROWTH</p>
              <h2>User registration trends</h2>
            </div>
          </div>

          {isLoading ? (
            <Skeleton style={{ height: 200, width: "100%" }} />
          ) : overview?.userRegistrationTrends &&
            overview.userRegistrationTrends.length > 0 ? (
            <TrafficChart
              data={overview.userRegistrationTrends.map((p) => ({
                date: p.date,
                clicks: p.count,
              }))}
              height={200}
              seriesLabel="Registrations"
              unitLabel="users"
            />
          ) : (
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="No user registration trend data"
              description={
                error
                  ? "Requires GET /api/v1/admin/overview backend support."
                  : "User registration series will appear as accounts are created."
              }
            />
          )}
        </section>
      </div>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">RECENT ACTIVITY</p>
            <h2>Latest platform &amp; audit events</h2>
          </div>
          <Link href="/admin/activity" className="text-action">
            View activity log <ArrowUpRight size={14} />
          </Link>
        </div>

        {isLoading ? (
          <div style={{ display: "grid", gap: 10 }}>
            <Skeleton style={{ height: 36, width: "100%" }} />
            <Skeleton style={{ height: 36, width: "100%" }} />
          </div>
        ) : overview?.recentActivity && overview.recentActivity.length > 0 ? (
          <div className="url-table-wrapper">
            <table className="url-table">
              <thead>
                <tr>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Result</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {overview.recentActivity.map((item) => (
                  <tr key={item.id}>
                    <td>{item.actorEmail ?? item.actorName ?? "System"}</td>
                    <td>
                      <code>{item.action}</code>
                    </td>
                    <td>{item.targetLabel ?? item.targetId ?? item.targetType}</td>
                    <td>
                      <span className="status-pill-neutral">
                        {item.result ?? "recorded"}
                      </span>
                    </td>
                    <td>{formatDateTime(item.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Activity size={24} />}
            title="No recent activity available"
            description={
              error
                ? "Platform events require GET /api/v1/admin/overview or GET /api/v1/admin/activity."
                : "No recent administrative or lifecycle events have been recorded."
            }
          />
        )}
      </section>
    </div>
  );
}
