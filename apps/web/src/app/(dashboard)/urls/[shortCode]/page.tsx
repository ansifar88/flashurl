"use client";

import { use, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Bot,
  Clock,
  ExternalLink,
  Globe,
  Laptop,
  MonitorSmartphone,
  MousePointerClick,
  Pencil,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Trash2,
} from "lucide-react";

import { useDashboard } from "@/contexts/dashboard-context";
import { notify, notifyApiError } from "@/lib/notifications";
import { getUserUrls } from "@/services/url.service";
import {
  getUrlAnalyticsOverview,
  getUrlCountryAnalytics,
  getUrlDailyClicks,
  getUrlDeviceAnalytics,
  getUrlRecentClicks,
  getUrlReferrers,
} from "@/services/analytics.service";
import type { UrlInventoryItem, UrlPagination } from "@/types/url";
import type {
  CountryStat,
  DailyClickStat,
  DeviceBreakdown,
  RecentClickItem,
  ReferrerStat,
  UrlAnalyticsOverview,
} from "@/types/analytics";
import {
  buildShortUrl,
  formatCountryLabel,
  formatDateTime,
  formatNumber,
  isValidShortCode,
} from "@/lib/utils/url";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CopyButton } from "@/components/ui/CopyButton";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { Skeleton } from "@/components/ui/Skeleton";
import { EditUrlModal } from "@/components/urls/EditUrlModal";
import { DeleteUrlModal } from "@/components/urls/DeleteUrlModal";
import { RestoreUrlModal } from "@/components/urls/RestoreUrlModal";
import { QrCodeModal } from "@/components/urls/QrCodeModal";
import { BreakdownCard } from "@/components/analytics/BreakdownCard";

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

export default function UrlDetailPage({
  params,
}: {
  params: Promise<{ shortCode: string }>;
}) {
  const { shortCode } = use(params);
  const { mutationVersion, notifyUrlMutated } = useDashboard();

  const isValidCode = isValidShortCode(shortCode);

  const [urlItem, setUrlItem] = useState<UrlInventoryItem | null>(null);
  const [excludeBots, setExcludeBots] = useState(false);
  const [overview, setOverview] = useState<UrlAnalyticsOverview | null>(null);
  const [daily, setDaily] = useState<DailyClickStat[]>([]);
  const [devices, setDevices] = useState<DeviceBreakdown | null>(null);
  const [countries, setCountries] = useState<CountryStat[]>([]);
  const [recentClicks, setRecentClicks] = useState<RecentClickItem[]>([]);
  const [clicksPagination, setClicksPagination] =
    useState<UrlPagination | null>(null);
  const [clicksPage, setClicksPage] = useState(1);

  const [referrers, setReferrers] = useState<ReferrerStat[]>([]);
  const [refPagination, setRefPagination] = useState<UrlPagination | null>(null);

  const [refSearch, setRefSearch] = useState("");
  const [debouncedRefSearch, setDebouncedRefSearch] = useState("");
  const [refSortBy, setRefSortBy] = useState<"clicks" | "referrer">("clicks");
  const [refOrder, setRefOrder] = useState<"asc" | "desc">("desc");
  const [refPage, setRefPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingRefs, setIsLoadingRefs] = useState(true);
  const [isLoadingClicks, setIsLoadingClicks] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [dailyError, setDailyError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [editingOpen, setEditingOpen] = useState(false);
  const [deletingOpen, setDeletingOpen] = useState(false);
  const [restoringOpen, setRestoringOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedRefSearch(refSearch.trim());
      setRefPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [refSearch]);

  useEffect(() => {
    if (!isValidCode) {
      setIsLoading(false);
      const msg = "Invalid short code format.";
      setError(msg);
      notify.error(msg, "url-detail-error");
      return;
    }

    const controller = new AbortController();

    async function loadDetails() {
      setIsLoading(true);
      setError(null);
      setOverviewError(null);
      setDailyError(null);

      try {
        const inventoryRes = await getUserUrls(
          { search: shortCode, status: "all", limit: 25 },
          controller.signal,
        );
        if (controller.signal.aborted) return;

        const match = inventoryRes.data.find(
          (item) => item.shortCode === shortCode,
        );

        if (!match) {
          setUrlItem(null);
          const msg = "Short URL not found in your account.";
          setError(msg);
          notify.error(msg, "url-detail-error");
          return;
        }

        setUrlItem(match);

        const [overviewResult, dailyResult, deviceResult, countryResult] =
          await Promise.allSettled([
            getUrlAnalyticsOverview(
              shortCode,
              controller.signal,
              excludeBots,
            ),
            getUrlDailyClicks(
              shortCode,
              { page: 1, limit: 30, order: "asc", excludeBots },
              controller.signal,
            ),
            getUrlDeviceAnalytics(
              shortCode,
              { excludeBots },
              controller.signal,
            ),
            getUrlCountryAnalytics(
              shortCode,
              { page: 1, limit: 10, excludeBots },
              controller.signal,
            ),
          ]);
        if (controller.signal.aborted) return;

        if (overviewResult.status === "fulfilled") {
          setOverview(overviewResult.value.data);
        } else {
          const err = overviewResult.reason;
          if (!(err instanceof DOMException && err.name === "AbortError")) {
            setOverviewError(
              notifyApiError(
                err,
                "Unable to load click overview for this URL.",
                "url-detail-analytics-error",
              ),
            );
          }
        }

        if (dailyResult.status === "fulfilled") {
          setDaily(dailyResult.value.data);
        } else {
          const err = dailyResult.reason;
          if (!(err instanceof DOMException && err.name === "AbortError")) {
            setDailyError(
              "Daily click breakdown is currently unavailable from the analytics service.",
            );
            notifyApiError(
              err,
              "Daily click breakdown is currently unavailable.",
              "url-detail-analytics-error",
            );
          }
        }

        if (deviceResult.status === "fulfilled") {
          setDevices(deviceResult.value.data);
        } else {
          setDevices(null);
          if (
            !(
              deviceResult.reason instanceof DOMException &&
              deviceResult.reason.name === "AbortError"
            )
          ) {
            notifyApiError(
              deviceResult.reason,
              "Unable to load device breakdown.",
              "url-detail-analytics-error",
            );
          }
        }

        if (countryResult.status === "fulfilled") {
          setCountries(countryResult.value.data);
        } else {
          setCountries([]);
          if (
            !(
              countryResult.reason instanceof DOMException &&
              countryResult.reason.name === "AbortError"
            )
          ) {
            notifyApiError(
              countryResult.reason,
              "Unable to load country breakdown.",
              "url-detail-analytics-error",
            );
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setError(
            notifyApiError(
              err,
              "Unable to load URL details.",
              "url-detail-error",
            ),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadDetails();
    return () => controller.abort();
  }, [shortCode, isValidCode, excludeBots, mutationVersion, reloadKey]);

  useEffect(() => {
    if (!isValidCode || !urlItem) return;

    const controller = new AbortController();

    async function loadReferrers() {
      setIsLoadingRefs(true);
      try {
        const res = await getUrlReferrers(
          shortCode,
          {
            page: refPage,
            limit: 10,
            search: debouncedRefSearch || undefined,
            sortBy: refSortBy,
            order: refOrder,
            excludeBots,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setReferrers(res.data);
        setRefPagination(res.meta.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          notifyApiError(
            err,
            "Unable to load referrer statistics.",
            "url-detail-referrers-error",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingRefs(false);
        }
      }
    }

    void loadReferrers();
    return () => controller.abort();
  }, [
    shortCode,
    isValidCode,
    urlItem,
    refPage,
    debouncedRefSearch,
    refSortBy,
    refOrder,
    excludeBots,
    reloadKey,
  ]);

  useEffect(() => {
    if (!isValidCode || !urlItem) return;

    const controller = new AbortController();

    async function loadRecentClicks() {
      setIsLoadingClicks(true);
      try {
        const res = await getUrlRecentClicks(
          shortCode,
          {
            page: clicksPage,
            limit: 10,
            excludeBots,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setRecentClicks(res.data);
        setClicksPagination(res.meta.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          notifyApiError(
            err,
            "Unable to load recent clicks.",
            "url-detail-clicks-error",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingClicks(false);
        }
      }
    }

    void loadRecentClicks();
    return () => controller.abort();
  }, [
    shortCode,
    isValidCode,
    urlItem,
    clicksPage,
    excludeBots,
    reloadKey,
  ]);

  const shortUrl = buildShortUrl(shortCode);

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <Link href="/urls" className="text-action" style={{ marginBottom: 6 }}>
            <ArrowLeft size={14} />
            Back to My URLs
          </Link>
          <h1>Link Details · {shortCode}</h1>
        </div>

        <div className="page-header-actions">
          <label className="bot-filter-toggle">
            <input
              type="checkbox"
              checked={excludeBots}
              onChange={(e) => {
                setExcludeBots(e.target.checked);
                setRefPage(1);
                setClicksPage(1);
              }}
            />
            <span>Exclude bots</span>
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

          {urlItem && (
            <>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setQrOpen(true)}
              >
                <QrCode size={14} />
                QR Code
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={urlItem.status === "deleted"}
                onClick={() => setEditingOpen(true)}
              >
                <Pencil size={14} />
                {urlItem.status === "expired" ? "Renew / Edit" : "Edit"}
              </button>
              {urlItem.status === "deleted" ? (
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => setRestoringOpen(true)}
                >
                  <RotateCcw size={14} />
                  Restore
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  style={{ color: "var(--danger)" }}
                  onClick={() => setDeletingOpen(true)}
                >
                  <Trash2 size={14} />
                  Deactivate
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isLoading && (
        <div style={{ display: "grid", gap: 16 }}>
          <Skeleton style={{ height: 150, width: "100%" }} />
          <Skeleton style={{ height: 240, width: "100%" }} />
        </div>
      )}

      {!isLoading && error && (
        <ErrorBanner
          message={error}
          onRetry={isValidCode ? () => setReloadKey((k) => k + 1) : undefined}
        />
      )}

      {!isLoading && !error && urlItem && (
        <>
          <section className="content-card detail-hero-card">
            <div className="section-heading">
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <StatusBadge status={urlItem.status} />
                  {urlItem.customAlias && (
                    <span className="url-custom-badge">Custom alias</span>
                  )}
                </div>
                <h2
                  style={{
                    marginTop: 10,
                    fontSize: 18,
                    wordBreak: "break-all",
                    color: "var(--accent-dark)",
                  }}
                >
                  {shortUrl}
                </h2>
                <p
                  className="welcome-description"
                  style={{ wordBreak: "break-all", marginTop: 4 }}
                >
                  Destination: {urlItem.originalUrl}
                </p>
              </div>

              <div className="page-header-actions">
                <CopyButton
                  value={shortUrl}
                  variant="pill"
                  label="Copy short URL"
                />
                {urlItem.status === "active" && (
                  <a
                    href={shortUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary btn-sm"
                  >
                    <ExternalLink size={14} />
                    Open short URL
                  </a>
                )}
                <a
                  href={urlItem.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary btn-sm"
                >
                  <Globe size={14} />
                  Open destination
                </a>
              </div>
            </div>

            <div className="detail-url-meta">
              <div className="detail-meta-item">
                <span className="eyebrow">TOTAL CLICKS</span>
                <span>
                  {overview ? formatNumber(overview.totalClicks) : "—"}
                  {!excludeBots &&
                  overview?.botClicks &&
                  overview.botClicks > 0
                    ? ` (${formatNumber(overview.botClicks)} bot)`
                    : ""}
                </span>
              </div>
              <div className="detail-meta-item">
                <span className="eyebrow">UNIQUE REFERRERS</span>
                <span>
                  {overview ? formatNumber(overview.uniqueReferrers) : "—"}
                </span>
              </div>
              <div className="detail-meta-item">
                <span className="eyebrow">CREATED</span>
                <span>{formatDateTime(urlItem.createdAt)}</span>
              </div>
              <div className="detail-meta-item">
                <span className="eyebrow">EXPIRES</span>
                <span>{formatDateTime(urlItem.expiresAt)}</span>
              </div>
            </div>
          </section>

          {overviewError && <ErrorBanner message={overviewError} />}

          <section className="content-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">DAILY PERFORMANCE</p>
                <h2>Clicks by day</h2>
              </div>
              <span className="period-label">
                {daily.length} active {daily.length === 1 ? "day" : "days"}
              </span>
            </div>

            <div style={{ marginTop: 16 }}>
              {dailyError ? (
                <ErrorBanner
                  message={dailyError}
                  onRetry={() => setReloadKey((k) => k + 1)}
                />
              ) : daily.length === 0 ? (
                <EmptyState
                  compact
                  icon={<MousePointerClick size={20} />}
                  title="No daily clicks recorded yet"
                  description="Clicks are recorded asynchronously via Kafka when visitors open this shortened link."
                />
              ) : (
                <TrafficChart data={daily} height={230} />
              )}
            </div>
          </section>

          <section className="analytics-breakdown-grid">
            <BreakdownCard
              eyebrow="HARDWARE"
              title="Devices"
              icon={<MonitorSmartphone size={18} />}
              items={(devices?.devices ?? []).map((d) => ({
                label: d.name,
                clicks: d.clicks,
              }))}
            />
            <BreakdownCard
              eyebrow="CLIENT"
              title="Browsers"
              icon={<Laptop size={18} />}
              items={(devices?.browsers ?? []).map((b) => ({
                label: b.name,
                clicks: b.clicks,
              }))}
            />
            <BreakdownCard
              eyebrow="GEOGRAPHY"
              title="Countries"
              icon={<Globe size={18} />}
              items={countries.map((c) => ({
                label: formatCountryLabel(c.countryCode),
                clicks: c.clicks,
              }))}
            />
          </section>

          <section className="content-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">TRAFFIC SOURCES</p>
                <h2>Referrer breakdown</h2>
              </div>
            </div>

            <div className="url-toolbar">
              <div className="header-search url-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Filter referrers..."
                  aria-label="Filter referrers"
                  value={refSearch}
                  onChange={(e) => setRefSearch(e.target.value)}
                />
              </div>

              <select
                className="url-toolbar-select"
                value={refSortBy}
                onChange={(e) => {
                  setRefSortBy(e.target.value as "clicks" | "referrer");
                  setRefPage(1);
                }}
                aria-label="Sort referrers by"
              >
                <option value="clicks">Clicks</option>
                <option value="referrer">Referrer</option>
              </select>

              <select
                className="url-toolbar-select"
                value={refOrder}
                onChange={(e) => {
                  setRefOrder(e.target.value as "asc" | "desc");
                  setRefPage(1);
                }}
                aria-label="Referrer sort order"
              >
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </div>

            {isLoadingRefs ? (
              <div style={{ display: "grid", gap: 8 }}>
                <Skeleton style={{ height: 42, width: "100%" }} />
                <Skeleton style={{ height: 42, width: "100%" }} />
              </div>
            ) : referrers.length === 0 ? (
              <EmptyState
                compact
                icon={<Share2 size={20} />}
                title="No referrer data yet"
                description={
                  debouncedRefSearch
                    ? "No referrers matched your search filter."
                    : "Referrer sources appear here once clicks are recorded."
                }
              />
            ) : (
              <>
                <div className="url-table-wrapper" style={{ display: "block" }}>
                  <table className="url-table">
                    <thead>
                      <tr>
                        <th>Referrer</th>
                        <th style={{ textAlign: "right" }}>Clicks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {referrers.map((item) => (
                        <tr key={item.referrer}>
                          <td style={{ wordBreak: "break-all" }}>
                            {item.referrer}
                          </td>
                          <td style={{ textAlign: "right", fontWeight: 600 }}>
                            {formatNumber(item.clicks)}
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
                    visibleCount={referrers.length}
                    itemLabel="referrers"
                    isLoading={isLoadingRefs}
                    onPageChange={setRefPage}
                  />
                )}
              </>
            )}
          </section>

          <section className="content-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">ACTIVITY LOG</p>
                <h2>Recent clicks</h2>
              </div>
              <span className="period-label">
                {clicksPagination
                  ? `${formatNumber(clicksPagination.total)} events`
                  : "Latest"}
              </span>
            </div>

            <div style={{ marginTop: 14 }}>
              {isLoadingClicks ? (
                <div style={{ display: "grid", gap: 8 }}>
                  <Skeleton style={{ height: 42, width: "100%" }} />
                  <Skeleton style={{ height: 42, width: "100%" }} />
                </div>
              ) : recentClicks.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Clock size={20} />}
                  title="No click events recorded"
                  description="Recent hits on this shortened link will appear here."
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
                          <th>Time</th>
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
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  flexWrap: "wrap",
                                }}
                              >
                                <span>
                                  {click.deviceType} · {click.browser} (
                                  {click.os})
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
                              {formatCountryLabel(
                                click.countryCode,
                                click.region,
                              )}
                            </td>
                            <td style={{ wordBreak: "break-all" }}>
                              {click.referrer || "Direct / None"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {clicksPagination && (
                    <Pagination
                      page={clicksPage}
                      totalPages={clicksPagination.totalPages}
                      totalItems={clicksPagination.total}
                      visibleCount={recentClicks.length}
                      itemLabel="click events"
                      isLoading={isLoadingClicks}
                      onPageChange={setClicksPage}
                    />
                  )}
                </>
              )}
            </div>
          </section>

          <EditUrlModal
            url={editingOpen ? urlItem : null}
            onClose={() => setEditingOpen(false)}
            onUpdated={() => {
              notifyUrlMutated();
              setReloadKey((k) => k + 1);
            }}
          />

          <DeleteUrlModal
            url={deletingOpen ? urlItem : null}
            onClose={() => setDeletingOpen(false)}
            onDeleted={() => {
              notifyUrlMutated();
              setReloadKey((k) => k + 1);
            }}
          />

          <RestoreUrlModal
            url={restoringOpen ? urlItem : null}
            onClose={() => setRestoringOpen(false)}
            onRestored={() => {
              notifyUrlMutated();
              setReloadKey((k) => k + 1);
            }}
          />

          <QrCodeModal
            shortCode={qrOpen ? urlItem.shortCode : null}
            onClose={() => setQrOpen(false)}
          />
        </>
      )}
    </div>
  );
}
