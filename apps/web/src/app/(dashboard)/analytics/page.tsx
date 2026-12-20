"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  Globe,
  Info,
  Laptop,
  Link2,
  MonitorSmartphone,
  MousePointerClick,
  RefreshCw,
  Search,
  Share2,
} from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";
import {
  exportAnalyticsCsv,
  getAnalyticsOverview,
  getTopUrls,
  getUrlAnalyticsOverview,
  getUrlCountryAnalytics,
  getUrlDailyClicks,
  getUrlDeviceAnalytics,
  getUrlReferrers,
  getUserCountryAnalytics,
  getUserDeviceAnalytics,
  getUserRecentClicks,
  getUserTraffic,
} from "@/services/analytics.service";
import { getUserUrls } from "@/services/url.service";
import type {
  CountryStat,
  DailyClickStat,
  DashboardOverview,
  DeviceBreakdown,
  RecentClickItem,
  ReferrerStat,
  TopUrlStat,
  UrlAnalyticsOverview,
  UserTrafficPoint,
} from "@/types/analytics";
import type { UrlInventoryItem, UrlPagination } from "@/types/url";
import {
  formatCountryLabel,
  formatDateTime,
  formatNumber,
  getBrowserTimezone,
  getPresetDateRange,
} from "@/lib/utils/url";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { Skeleton } from "@/components/ui/Skeleton";
import { BreakdownCard } from "@/components/analytics/BreakdownCard";

const TrafficChart = dynamic(
  () =>
    import("@/components/charts/TrafficChart").then(
      (mod) => mod.TrafficChart,
    ),
  {
    ssr: false,
    loading: () => <Skeleton style={{ height: 260, width: "100%" }} />,
  },
);

type PresetDays = 7 | 30 | 90 | "custom";

function AnalyticsContent() {
  const searchParams = useSearchParams();
  const initialShortCode = searchParams.get("shortCode") ?? "";

  const [timezone] = useState(() => getBrowserTimezone());
  const [preset, setPreset] = useState<PresetDays>(30);
  const initialRange = getPresetDateRange(30, timezone);
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [excludeBots, setExcludeBots] = useState(false);
  const [rangeError, setRangeError] = useState<string | null>(null);

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [traffic, setTraffic] = useState<UserTrafficPoint[]>([]);
  const [topUrls, setTopUrls] = useState<TopUrlStat[]>([]);
  const [topPagination, setTopPagination] = useState<UrlPagination | null>(
    null,
  );
  const [topPage, setTopPage] = useState(1);

  const [deviceBreakdown, setDeviceBreakdown] =
    useState<DeviceBreakdown | null>(null);
  const [countries, setCountries] = useState<CountryStat[]>([]);
  const [recentClicks, setRecentClicks] = useState<RecentClickItem[]>([]);
  const [recentPagination, setRecentPagination] =
    useState<UrlPagination | null>(null);
  const [recentPage, setRecentPage] = useState(1);

  const [userUrls, setUserUrls] = useState<UrlInventoryItem[]>([]);
  const [selectedShortCode, setSelectedShortCode] = useState(initialShortCode);

  const [urlOverview, setUrlOverview] = useState<UrlAnalyticsOverview | null>(
    null,
  );
  const [urlDaily, setUrlDaily] = useState<DailyClickStat[]>([]);
  const [urlDevices, setUrlDevices] = useState<DeviceBreakdown | null>(null);
  const [urlCountries, setUrlCountries] = useState<CountryStat[]>([]);
  const [urlReferrers, setUrlReferrers] = useState<ReferrerStat[]>([]);
  const [refPagination, setRefPagination] = useState<UrlPagination | null>(null);
  const [refPage, setRefPage] = useState(1);
  const [refSearch, setRefSearch] = useState("");
  const [debouncedRefSearch, setDebouncedRefSearch] = useState("");

  const [isLoadingMain, setIsLoadingMain] = useState(true);
  const [isLoadingPerUrl, setIsLoadingPerUrl] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [mainError, setMainError] = useState<string | null>(null);
  const [perUrlError, setPerUrlError] = useState<string | null>(null);
  const [perUrlDailyError, setPerUrlDailyError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedRefSearch(refSearch.trim());
      setRefPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [refSearch]);

  function handlePreset(days: 7 | 30 | 90) {
    const next = getPresetDateRange(days, timezone);
    setPreset(days);
    setFromDate(next.from);
    setToDate(next.to);
    setRangeError(null);
    setTopPage(1);
    setRecentPage(1);
  }

  function handleCustomDateChange(nextFrom: string, nextTo: string) {
    setPreset("custom");
    setFromDate(nextFrom);
    setToDate(nextTo);
    if (nextFrom && nextTo && nextFrom > nextTo) {
      const msg = "Start date must be before or equal to end date.";
      setRangeError(msg);
      notify.error(msg, "analytics-range-error");
    } else {
      setRangeError(null);
      setTopPage(1);
      setRecentPage(1);
    }
  }

  async function handleExportCsv() {
    if (isExporting || rangeError) return;
    try {
      setIsExporting(true);
      const blob = await exportAnalyticsCsv({
        from: fromDate,
        to: toDate,
        timezone,
        excludeBots,
      });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `flashurl-analytics-${fromDate}-to-${toDate}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(objectUrl);
      notify.success("Analytics exported as CSV.", "analytics-export-success");
    } catch (err) {
      notifyApiError(
        err,
        "Unable to export analytics right now.",
        "analytics-export-error",
      );
    } finally {
      setIsExporting(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadUserInventoryForPicker() {
      try {
        const res = await getUserUrls(
          {
            page: 1,
            limit: 100,
            status: "all",
            sortBy: "createdAt",
            order: "desc",
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setUserUrls(res.data);
        setSelectedShortCode((current) => {
          if (current && res.data.some((u) => u.shortCode === current)) {
            return current;
          }
          return res.data[0]?.shortCode ?? "";
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          notifyApiError(
            err,
            "Unable to load URL list for per-link analytics.",
            "analytics-picker-error",
          );
        }
      }
    }

    void loadUserInventoryForPicker();
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    if (rangeError || !fromDate || !toDate) return;

    const controller = new AbortController();

    async function loadAnalytics() {
      setIsLoadingMain(true);
      setMainError(null);

      try {
        const [
          overviewRes,
          trafficRes,
          topRes,
          devicesRes,
          countriesRes,
          recentRes,
        ] = await Promise.all([
          getAnalyticsOverview(
            { from: fromDate, to: toDate, timezone, excludeBots },
            controller.signal,
          ),
          getUserTraffic(
            { from: fromDate, to: toDate, timezone, excludeBots },
            controller.signal,
          ),
          getTopUrls(
            {
              from: fromDate,
              to: toDate,
              timezone,
              page: topPage,
              limit: 10,
              excludeBots,
            },
            controller.signal,
          ),
          getUserDeviceAnalytics(
            { from: fromDate, to: toDate, timezone, excludeBots },
            controller.signal,
          ),
          getUserCountryAnalytics(
            {
              from: fromDate,
              to: toDate,
              timezone,
              page: 1,
              limit: 10,
              excludeBots,
            },
            controller.signal,
          ),
          getUserRecentClicks(
            {
              from: fromDate,
              to: toDate,
              timezone,
              page: recentPage,
              limit: 10,
              excludeBots,
            },
            controller.signal,
          ),
        ]);

        if (controller.signal.aborted) return;

        setOverview(overviewRes.data);
        setTraffic(trafficRes.data);
        setTopUrls(topRes.data);
        setTopPagination(topRes.meta.pagination);
        setDeviceBreakdown(devicesRes.data);
        setCountries(countriesRes.data);
        setRecentClicks(recentRes.data);
        setRecentPagination(recentRes.meta.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setMainError(
            notifyApiError(
              err,
              "Unable to load analytics data.",
              "analytics-main-error",
            ),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingMain(false);
        }
      }
    }

    void loadAnalytics();
    return () => controller.abort();
  }, [
    fromDate,
    toDate,
    timezone,
    topPage,
    recentPage,
    excludeBots,
    rangeError,
    reloadKey,
  ]);

  useEffect(() => {
    if (!selectedShortCode || rangeError || !fromDate || !toDate) {
      setUrlOverview(null);
      setUrlDaily([]);
      setUrlDevices(null);
      setUrlCountries([]);
      setUrlReferrers([]);
      setRefPagination(null);
      return;
    }

    const controller = new AbortController();

    async function loadPerUrlAnalytics() {
      setIsLoadingPerUrl(true);
      setPerUrlError(null);
      setPerUrlDailyError(null);

      try {
        const [ovResult, dailyResult, refResult, devResult, geoResult] =
          await Promise.allSettled([
            getUrlAnalyticsOverview(
              selectedShortCode,
              controller.signal,
              excludeBots,
            ),
            getUrlDailyClicks(
              selectedShortCode,
              {
                from: fromDate,
                to: toDate,
                page: 1,
                limit: 90,
                order: "asc",
                excludeBots,
              },
              controller.signal,
            ),
            getUrlReferrers(
              selectedShortCode,
              {
                from: fromDate,
                to: toDate,
                page: refPage,
                limit: 10,
                search: debouncedRefSearch || undefined,
                sortBy: "clicks",
                order: "desc",
                excludeBots,
              },
              controller.signal,
            ),
            getUrlDeviceAnalytics(
              selectedShortCode,
              { from: fromDate, to: toDate, excludeBots },
              controller.signal,
            ),
            getUrlCountryAnalytics(
              selectedShortCode,
              { from: fromDate, to: toDate, page: 1, limit: 8, excludeBots },
              controller.signal,
            ),
          ]);

        if (controller.signal.aborted) return;

        if (ovResult.status === "fulfilled") {
          setUrlOverview(ovResult.value.data);
        } else {
          const err = ovResult.reason;
          if (!(err instanceof DOMException && err.name === "AbortError")) {
            setUrlOverview(null);
            setPerUrlError(
              notifyApiError(
                err,
                "Unable to load per-URL overview.",
                "analytics-per-url-error",
              ),
            );
          }
        }

        if (dailyResult.status === "fulfilled") {
          setUrlDaily(dailyResult.value.data);
        } else {
          const err = dailyResult.reason;
          if (!(err instanceof DOMException && err.name === "AbortError")) {
            setUrlDaily([]);
            setPerUrlDailyError(
              "Daily click breakdown is currently unavailable from the analytics service.",
            );
            notifyApiError(
              err,
              "Daily click breakdown is currently unavailable.",
              "analytics-per-url-error",
            );
          }
        }

        if (refResult.status === "fulfilled") {
          setUrlReferrers(refResult.value.data);
          setRefPagination(refResult.value.meta.pagination);
        } else {
          const err = refResult.reason;
          if (!(err instanceof DOMException && err.name === "AbortError")) {
            setUrlReferrers([]);
            setRefPagination(null);
            notifyApiError(
              err,
              "Unable to load referrer stats.",
              "analytics-per-url-error",
            );
          }
        }

        if (devResult.status === "fulfilled") {
          setUrlDevices(devResult.value.data);
        } else {
          setUrlDevices(null);
        }

        if (geoResult.status === "fulfilled") {
          setUrlCountries(geoResult.value.data);
        } else {
          setUrlCountries([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingPerUrl(false);
        }
      }
    }

    void loadPerUrlAnalytics();
    return () => controller.abort();
  }, [
    selectedShortCode,
    fromDate,
    toDate,
    refPage,
    debouncedRefSearch,
    excludeBots,
    rangeError,
    reloadKey,
  ]);

  const hasTraffic = traffic.some((point) => point.clicks > 0);

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">ANALYTICS</p>
          <h1>Traffic &amp; Engagement</h1>
          <p className="welcome-description">
            Click trends, device &amp; geo breakdowns, bot filtering, and recent
            activity ({timezone}).
          </p>
        </div>

        <div className="analytics-filters">
          <div className="preset-group" role="group" aria-label="Date presets">
            <button
              type="button"
              className={`preset-btn ${preset === 7 ? "active" : ""}`}
              onClick={() => handlePreset(7)}
            >
              7D
            </button>
            <button
              type="button"
              className={`preset-btn ${preset === 30 ? "active" : ""}`}
              onClick={() => handlePreset(30)}
            >
              30D
            </button>
            <button
              type="button"
              className={`preset-btn ${preset === 90 ? "active" : ""}`}
              onClick={() => handlePreset(90)}
            >
              90D
            </button>
          </div>

          <div className="date-input-group">
            <input
              type="date"
              aria-label="From date"
              value={fromDate}
              max={toDate}
              onChange={(e) => handleCustomDateChange(e.target.value, toDate)}
            />
            <span style={{ color: "var(--text-muted)", fontSize: 12 }}>to</span>
            <input
              type="date"
              aria-label="To date"
              value={toDate}
              min={fromDate}
              onChange={(e) => handleCustomDateChange(fromDate, e.target.value)}
            />
          </div>

          <label className="bot-filter-toggle">
            <input
              type="checkbox"
              checked={excludeBots}
              onChange={(e) => {
                setExcludeBots(e.target.checked);
                setTopPage(1);
                setRecentPage(1);
                setRefPage(1);
              }}
            />
            <span>Exclude bots</span>
          </label>

          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={handleExportCsv}
            disabled={isLoadingMain || isExporting || Boolean(rangeError)}
          >
            <Download size={14} />
            {isExporting ? "Exporting..." : "Export CSV"}
          </button>

          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={isLoadingMain}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      {rangeError && <ErrorBanner message={rangeError} />}
      {mainError && (
        <ErrorBanner
          message={mainError}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}

      <div className="info-notice-banner" role="status">
        <Info size={16} />
        <span>
          Redirect clicks are ingested asynchronously via Kafka. Geographic
          country data is resolved via GeoIP lookup and proxy headers without
          storing raw IP PII.
        </span>
      </div>

      <section className="kpi-grid-4">
        <div className="stat-card">
          <div className="stat-top">
            <p className="eyebrow">CLICKS IN RANGE</p>
            <span className="stat-icon teal">
              <MousePointerClick size={17} />
            </span>
          </div>
          {isLoadingMain ? (
            <Skeleton style={{ height: 30, width: 70 }} />
          ) : (
            <h2>{overview ? formatNumber(overview.totalClicks) : "—"}</h2>
          )}
          <div className="stat-bottom">
            <span>
              {excludeBots
                ? "Human clicks only"
                : overview?.botClicks
                  ? `${formatNumber(overview.botClicks)} bot clicks included`
                  : `${fromDate} – ${toDate}`}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <p className="eyebrow">LINKS WITH CLICKS</p>
            <span className="stat-icon emerald">
              <BarChart3 size={17} />
            </span>
          </div>
          {isLoadingMain ? (
            <Skeleton style={{ height: 30, width: 70 }} />
          ) : (
            <h2>{overview ? formatNumber(overview.urlsWithClicks) : "—"}</h2>
          )}
          <div className="stat-bottom">
            <span>Received traffic in period</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <p className="eyebrow">ACTIVE LINKS</p>
            <span className="stat-icon amber">
              <CheckCircle2 size={17} />
            </span>
          </div>
          {isLoadingMain ? (
            <Skeleton style={{ height: 30, width: 70 }} />
          ) : (
            <h2>{overview ? formatNumber(overview.activeUrls) : "—"}</h2>
          )}
          <div className="stat-bottom">
            <span>
              {overview
                ? `${formatNumber(overview.expiredUrls)} expired`
                : "Tracked status"}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <p className="eyebrow">TRACKED URLS</p>
            <span className="stat-icon slate">
              <Activity size={17} />
            </span>
          </div>
          {isLoadingMain ? (
            <Skeleton style={{ height: 30, width: 70 }} />
          ) : (
            <h2>{overview ? formatNumber(overview.totalUrls) : "—"}</h2>
          )}
          <div className="stat-bottom">
            <span>
              {overview
                ? `${formatNumber(overview.deletedUrls)} deactivated`
                : "Analytics index"}
            </span>
          </div>
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">TIME SERIES</p>
            <h2>Daily clicks</h2>
          </div>
          <span className="period-label">
            {fromDate} to {toDate}
          </span>
        </div>

        <div style={{ marginTop: 16 }}>
          {isLoadingMain ? (
            <Skeleton style={{ height: 260, width: "100%" }} />
          ) : !hasTraffic ? (
            <EmptyState
              compact
              icon={<BarChart3 size={22} />}
              title="No click events in this date range"
              description="Try selecting a wider date range or open one of your shortened links to record clicks."
            />
          ) : (
            <TrafficChart data={traffic} height={260} />
          )}
        </div>
      </section>

      <section className="analytics-breakdown-grid">
        <BreakdownCard
          eyebrow="HARDWARE"
          title="Devices"
          icon={<MonitorSmartphone size={20} />}
          items={(deviceBreakdown?.devices ?? []).map((d) => ({
            label: d.name,
            clicks: d.clicks,
          }))}
          isLoading={isLoadingMain}
        />

        <BreakdownCard
          eyebrow="CLIENT"
          title="Browsers"
          icon={<Laptop size={20} />}
          items={(deviceBreakdown?.browsers ?? []).map((b) => ({
            label: b.name,
            clicks: b.clicks,
          }))}
          isLoading={isLoadingMain}
        />

        <BreakdownCard
          eyebrow="PLATFORM"
          title="Operating systems"
          icon={<Laptop size={20} />}
          items={(deviceBreakdown?.operatingSystems ?? []).map((o) => ({
            label: o.name,
            clicks: o.clicks,
          }))}
          isLoading={isLoadingMain}
        />
      </section>

      <section className="dashboard-bottom-grid">
        <BreakdownCard
          eyebrow="GEOGRAPHY"
          title="Countries"
          icon={<Globe size={20} />}
          items={countries.map((c) => ({
            label: formatCountryLabel(c.countryCode),
            clicks: c.clicks,
          }))}
          isLoading={isLoadingMain}
          emptyTitle="No geographic clicks yet"
          emptyDescription="Country breakdown is resolved from client IP GeoIP lookup and proxy geo headers."
        />

        <div className="content-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LEADERBOARD</p>
              <h2>Top performing URLs</h2>
            </div>
            <span className="period-label">
              {topPagination
                ? `${formatNumber(topPagination.total)} clicked links`
                : "By clicks"}
            </span>
          </div>

          <div style={{ marginTop: 14 }}>
            {isLoadingMain ? (
              <div style={{ display: "grid", gap: 8 }}>
                <Skeleton style={{ height: 42, width: "100%" }} />
                <Skeleton style={{ height: 42, width: "100%" }} />
              </div>
            ) : topUrls.length === 0 ? (
              <EmptyState
                compact
                icon={<Link2 size={20} />}
                title="No top URLs for this range"
                description="Once links receive clicks during the selected dates, they will rank here."
              />
            ) : (
              <>
                <div className="url-table-wrapper" style={{ display: "block" }}>
                  <table className="url-table">
                    <thead>
                      <tr>
                        <th>Short code</th>
                        <th>Clicks</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topUrls.map((item) => (
                        <tr key={item.shortCode}>
                          <td>
                            <Link
                              href={`/urls/${item.shortCode}`}
                              className="url-short-code"
                            >
                              {item.shortCode}
                            </Link>
                          </td>
                          <td style={{ fontWeight: 650 }}>
                            {formatNumber(item.clicks)}
                          </td>
                          <td>
                            <div className="url-actions-cell">
                              <button
                                type="button"
                                className="btn-secondary btn-sm"
                                onClick={() => {
                                  setSelectedShortCode(item.shortCode);
                                  setRefPage(1);
                                }}
                              >
                                Inspect
                              </button>
                              <Link
                                href={`/urls/${item.shortCode}`}
                                className="btn-secondary btn-sm"
                              >
                                Details
                                <ArrowUpRight size={13} />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {topPagination && (
                  <Pagination
                    page={topPage}
                    totalPages={topPagination.totalPages}
                    totalItems={topPagination.total}
                    visibleCount={topUrls.length}
                    itemLabel="ranked URLs"
                    isLoading={isLoadingMain}
                    onPageChange={setTopPage}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ACTIVITY FEED</p>
            <h2>Recent clicks</h2>
          </div>
          <span className="period-label">
            {recentPagination
              ? `${formatNumber(recentPagination.total)} events`
              : "Latest"}
          </span>
        </div>

        <div style={{ marginTop: 14 }}>
          {isLoadingMain ? (
            <div style={{ display: "grid", gap: 8 }}>
              <Skeleton style={{ height: 42, width: "100%" }} />
              <Skeleton style={{ height: 42, width: "100%" }} />
            </div>
          ) : recentClicks.length === 0 ? (
            <EmptyState
              compact
              icon={<Clock size={20} />}
              title="No recent click events"
              description="Recent redirect hits across your links will appear here."
            />
          ) : (
            <>
              <div className="url-table-wrapper" style={{ display: "block" }}>
                <table className="url-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Link</th>
                      <th>Device &amp; Client</th>
                      <th>Country</th>
                      <th>Referrer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentClicks.map((click) => (
                      <tr key={click.id}>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {formatDateTime(click.clickedAt)}
                        </td>
                        <td>
                          <Link
                            href={`/urls/${click.shortCode}`}
                            className="url-short-code"
                          >
                            {click.shortCode}
                          </Link>
                        </td>
                        <td>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            <span>
                              {click.deviceType} · {click.browser} ({click.os})
                            </span>
                            {click.isBot && (
                              <span className="bot-badge">
                                <Bot size={11} />
                                Bot
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          {formatCountryLabel(click.countryCode, click.region)}
                        </td>
                        <td style={{ wordBreak: "break-all" }}>
                          {click.referrer || "Direct / None"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {recentPagination && (
                <Pagination
                  page={recentPage}
                  totalPages={recentPagination.totalPages}
                  totalItems={recentPagination.total}
                  visibleCount={recentClicks.length}
                  itemLabel="click events"
                  isLoading={isLoadingMain}
                  onPageChange={setRecentPage}
                />
              )}
            </>
          )}
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PER-URL EXPLORER</p>
            <h2>Individual link breakdown</h2>
          </div>

          <div className="page-header-actions">
            <select
              className="url-toolbar-select"
              value={selectedShortCode}
              onChange={(e) => {
                setSelectedShortCode(e.target.value);
                setRefPage(1);
              }}
              aria-label="Select a URL to inspect"
              disabled={userUrls.length === 0}
            >
              {userUrls.length === 0 ? (
                <option value="">No URLs available</option>
              ) : (
                userUrls.map((item) => (
                  <option key={item.id} value={item.shortCode}>
                    {item.shortCode} — {item.originalUrl.slice(0, 48)}
                    {item.originalUrl.length > 48 ? "..." : ""}
                  </option>
                ))
              )}
            </select>

            {selectedShortCode && (
              <Link
                href={`/urls/${selectedShortCode}`}
                className="text-action"
              >
                Open link page <ArrowUpRight size={14} />
              </Link>
            )}
          </div>
        </div>

        {perUrlError && (
          <div style={{ marginTop: 14 }}>
            <ErrorBanner message={perUrlError} />
          </div>
        )}

        {!selectedShortCode ? (
          <EmptyState
            compact
            icon={<Link2 size={20} />}
            title="No URL selected"
            description="Create a shortened link to inspect its daily clicks, devices, and referrer breakdown."
          />
        ) : isLoadingPerUrl ? (
          <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
            <Skeleton style={{ height: 220, width: "100%" }} />
          </div>
        ) : (
          <div style={{ display: "grid", gap: 18, marginTop: 16 }}>
            <div className="dashboard-bottom-grid">
              <div className="account-detail-row">
                <span>All-time clicks ({selectedShortCode})</span>
                <strong>
                  {urlOverview ? formatNumber(urlOverview.totalClicks) : "—"}
                </strong>
              </div>
              <div className="account-detail-row">
                <span>Unique referrers</span>
                <strong>
                  {urlOverview
                    ? formatNumber(urlOverview.uniqueReferrers)
                    : "—"}
                </strong>
              </div>
            </div>

            {perUrlDailyError ? (
              <ErrorBanner
                message={perUrlDailyError}
                onRetry={() => setReloadKey((k) => k + 1)}
              />
            ) : urlDaily.length === 0 ? (
              <EmptyState
                compact
                icon={<MousePointerClick size={20} />}
                title="No daily clicks for this link in range"
                description="Select another date range or share this link to record clicks."
              />
            ) : (
              <TrafficChart data={urlDaily} height={210} />
            )}

            <div className="dashboard-bottom-grid">
              <BreakdownCard
                eyebrow="LINK DEVICES"
                title="Top devices"
                icon={<MonitorSmartphone size={18} />}
                items={(urlDevices?.devices ?? []).map((d) => ({
                  label: d.name,
                  clicks: d.clicks,
                }))}
              />

              <BreakdownCard
                eyebrow="LINK GEOGRAPHY"
                title="Top countries"
                icon={<Globe size={18} />}
                items={urlCountries.map((c) => ({
                  label: formatCountryLabel(c.countryCode),
                  clicks: c.clicks,
                }))}
              />
            </div>

            <div>
              <div className="url-toolbar" style={{ margin: "6px 0 12px" }}>
                <div className="header-search url-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Search referrers for this link..."
                    aria-label="Search referrers"
                    value={refSearch}
                    onChange={(e) => setRefSearch(e.target.value)}
                  />
                </div>
              </div>

              {urlReferrers.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Share2 size={20} />}
                  title="No referrers found"
                  description="Referrer statistics for this URL will appear once clicks are recorded."
                />
              ) : (
                <>
                  <div
                    className="url-table-wrapper"
                    style={{ display: "block" }}
                  >
                    <table className="url-table">
                      <thead>
                        <tr>
                          <th>Referrer source</th>
                          <th style={{ textAlign: "right" }}>Clicks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {urlReferrers.map((ref) => (
                          <tr key={ref.referrer}>
                            <td style={{ wordBreak: "break-all" }}>
                              {ref.referrer}
                            </td>
                            <td style={{ textAlign: "right", fontWeight: 600 }}>
                              {formatNumber(ref.clicks)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {refPagination && (
                    <Pagination
                      page={refPage}
                      totalPages={refPagination.totalPages}
                      totalItems={refPagination.total}
                      visibleCount={urlReferrers.length}
                      itemLabel="referrers"
                      isLoading={isLoadingPerUrl}
                      onPageChange={setRefPage}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense
      fallback={
        <div className="dashboard-page">
          <Skeleton style={{ height: 48, width: 260 }} />
          <Skeleton style={{ height: 280, width: "100%" }} />
        </div>
      }
    >
      <AnalyticsContent />
    </Suspense>
  );
}
