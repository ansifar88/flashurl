"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  Download,
  ExternalLink,
  Globe,
  Info,
  Link2,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { useDashboard } from "@/contexts/dashboard-context";
import { ApiError } from "@/lib/api/client";
import {
  exportUrlsCsv,
  getDashboardUrls,
  getUserUrls,
} from "@/services/url.service";
import type {
  DashboardUrl,
  UrlInventoryItem,
  UrlPagination,
  UrlStatus,
} from "@/types/url";
import {
  buildShortUrl,
  formatDate,
  formatNumber,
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
import { BulkDeleteModal } from "@/components/urls/BulkDeleteModal";

type StatusFilter = "all" | UrlStatus;
type SortField = "createdAt" | "expiresAt" | "shortCode";
type SortOrder = "asc" | "desc";
type InventoryRow = (DashboardUrl | UrlInventoryItem) & { clicks?: number };

const PAGE_SIZE = 10;

function UrlsContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") ?? "";
  const { mutationVersion, notifyUrlMutated, openCreateModal } =
    useDashboard();

  const [urls, setUrls] = useState<InventoryRow[]>([]);
  const [pagination, setPagination] = useState<UrlPagination | null>(null);
  const [clicksUnavailable, setClicksUnavailable] = useState(false);

  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch.trim());

  const [status, setStatus] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortField>("createdAt");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const [editingUrl, setEditingUrl] = useState<UrlInventoryItem | null>(null);
  const [deletingUrl, setDeletingUrl] = useState<UrlInventoryItem | null>(null);
  const [restoringUrl, setRestoringUrl] = useState<UrlInventoryItem | null>(
    null,
  );
  const [qrShortCode, setQrShortCode] = useState<string | null>(null);

  const requestId = useRef(0);

  useEffect(() => {
    const paramSearch = searchParams.get("search") ?? "";
    setSearch(paramSearch);
    setDebouncedSearch(paramSearch.trim());
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const next = search.trim();
      setDebouncedSearch((prev) => {
        if (prev !== next) {
          setPage(1);
        }
        return next;
      });
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const currentRequestId = ++requestId.current;
    const controller = new AbortController();

    async function loadUrls() {
      setIsLoading(true);
      setError(null);
      setClicksUnavailable(false);
      setSelectedCodes([]);

      const query = {
        page,
        limit: PAGE_SIZE,
        status,
        search: debouncedSearch || undefined,
        sortBy,
        order,
      };

      try {
        const response = await getDashboardUrls(query, controller.signal);

        if (currentRequestId !== requestId.current) return;

        setUrls(response.data);
        setPagination(response.meta.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (currentRequestId !== requestId.current) return;

        if (err instanceof ApiError && [502, 503, 504].includes(err.status)) {
          try {
            const fallback = await getUserUrls(query, controller.signal);
            if (currentRequestId !== requestId.current) return;
            setUrls(fallback.data);
            setPagination(fallback.meta.pagination);
            setClicksUnavailable(true);
            return;
          } catch (fallbackErr) {
            if (
              fallbackErr instanceof DOMException &&
              fallbackErr.name === "AbortError"
            ) {
              return;
            }
            if (currentRequestId !== requestId.current) return;
            setError(
              notifyApiError(
                fallbackErr,
                "Unable to load your URLs. Please try again.",
                "urls-load-error",
              ),
            );
            return;
          }
        }

        setError(
          notifyApiError(
            err,
            "Unable to load your URLs. Please try again.",
            "urls-load-error",
          ),
        );
      } finally {
        if (currentRequestId === requestId.current) {
          setIsLoading(false);
        }
      }
    }

    void loadUrls();

    return () => {
      controller.abort();
      if (requestId.current === currentRequestId) {
        requestId.current++;
      }
    };
  }, [page, status, debouncedSearch, sortBy, order, reloadKey, mutationVersion]);

  function handleStatusChange(value: StatusFilter) {
    setStatus(value);
    setPage(1);
  }

  function handleSortChange(value: SortField) {
    setSortBy(value);
    setPage(1);
  }

  function handleOrderChange(value: SortOrder) {
    setOrder(value);
    setPage(1);
  }

  async function handleExportCsv() {
    if (isExporting) return;
    try {
      setIsExporting(true);
      const blob = await exportUrlsCsv({
        status,
        search: debouncedSearch || undefined,
        sortBy,
        order,
      });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = "flashurl-links.csv";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(objectUrl);
      notify.success("Links exported as CSV.", "urls-export-success");
    } catch (err) {
      notifyApiError(
        err,
        "Unable to export links right now.",
        "urls-export-error",
      );
    } finally {
      setIsExporting(false);
    }
  }

  const selectableCodes = urls
    .filter((item) => item.status !== "deleted")
    .map((item) => item.shortCode);

  const allSelectableChecked =
    selectableCodes.length > 0 &&
    selectableCodes.every((code) => selectedCodes.includes(code));

  function toggleSelectAll() {
    if (allSelectableChecked) {
      setSelectedCodes([]);
    } else {
      setSelectedCodes(selectableCodes);
    }
  }

  function toggleSelectOne(shortCode: string) {
    setSelectedCodes((prev) =>
      prev.includes(shortCode)
        ? prev.filter((code) => code !== shortCode)
        : [...prev, shortCode],
    );
  }

  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 0;

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">URL MANAGEMENT</p>
          <h1>My URLs</h1>
          <p className="welcome-description">
            Create custom aliases, renew expired links, restore deactivated
            URLs, generate QR codes, and export your inventory.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            className="btn-secondary btn-sm"
            type="button"
            onClick={handleExportCsv}
            disabled={isLoading || isExporting || total === 0}
          >
            <Download size={14} />
            {isExporting ? "Exporting..." : "Export CSV"}
          </button>

          <button
            className="btn-secondary btn-sm"
            type="button"
            onClick={() => setReloadKey((current) => current + 1)}
            disabled={isLoading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>

          <button
            className="btn-primary btn-sm"
            type="button"
            onClick={openCreateModal}
          >
            <Plus size={15} />
            Create URL
          </button>
        </div>
      </div>

      {clicksUnavailable && (
        <div className="info-notice-banner" role="status">
          <Info size={16} />
          <span>
            Analytics click counts are temporarily unavailable. Showing live URL
            inventory from the URL service.
          </span>
        </div>
      )}

      <section className="content-card">
        <div className="section-heading">
          <div>
            <h2>Link inventory</h2>
            <p className="welcome-description">
              {isLoading
                ? "Loading your links..."
                : `${formatNumber(total)} ${total === 1 ? "link" : "links"} found`}
            </p>
          </div>

          {selectedCodes.length > 0 && (
            <div className="bulk-action-bar" role="region" aria-label="Bulk actions">
              <span>
                <strong>{selectedCodes.length}</strong> selected
              </span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setSelectedCodes([])}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn-danger btn-sm"
                onClick={() => setBulkDeleteOpen(true)}
              >
                <Trash2 size={14} />
                Deactivate selected
              </button>
            </div>
          )}
        </div>

        <div className="url-toolbar">
          <div className="header-search url-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by short code or original URL..."
              aria-label="Search URLs"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            className="url-toolbar-select"
            value={status}
            onChange={(event) =>
              handleStatusChange(event.target.value as StatusFilter)
            }
            aria-label="Filter URLs by status"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="deleted">Deleted</option>
          </select>

          <select
            className="url-toolbar-select"
            value={sortBy}
            onChange={(event) =>
              handleSortChange(event.target.value as SortField)
            }
            aria-label="Sort URLs by"
          >
            <option value="createdAt">Date created</option>
            <option value="expiresAt">Expiry date</option>
            <option value="shortCode">Short code</option>
          </select>

          <select
            className="url-toolbar-select"
            value={order}
            onChange={(event) =>
              handleOrderChange(event.target.value as SortOrder)
            }
            aria-label="Sort direction"
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </div>

        {error && (
          <ErrorBanner
            message={error}
            onRetry={() => setReloadKey((current) => current + 1)}
          />
        )}

        {isLoading && (
          <div style={{ display: "grid", gap: 10, padding: "8px 0" }}>
            <Skeleton style={{ height: 52, width: "100%" }} />
            <Skeleton style={{ height: 52, width: "100%" }} />
            <Skeleton style={{ height: 52, width: "100%" }} />
            <Skeleton style={{ height: 52, width: "100%" }} />
          </div>
        )}

        {!isLoading && !error && urls.length === 0 && (
          <EmptyState
            icon={<Link2 size={22} />}
            title={
              debouncedSearch || status !== "all"
                ? "No matching URLs"
                : "No URLs yet"
            }
            description={
              debouncedSearch || status !== "all"
                ? "Try adjusting your search term or status filter."
                : "Create your first short link to start sharing and tracking clicks."
            }
            action={
              debouncedSearch || status !== "all" ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setSearch("");
                    setDebouncedSearch("");
                    setStatus("all");
                    setPage(1);
                  }}
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={16} />
                  Create URL
                </button>
              )
            }
          />
        )}

        {!isLoading && !error && urls.length > 0 && (
          <>
            <div className="url-table-wrapper">
              <table className="url-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>
                      <input
                        type="checkbox"
                        className="url-checkbox"
                        checked={allSelectableChecked}
                        disabled={selectableCodes.length === 0}
                        onChange={toggleSelectAll}
                        aria-label="Select all active and expired URLs on this page"
                      />
                    </th>
                    <th>Short URL</th>
                    <th>Original URL</th>
                    <th>Status</th>
                    <th>Clicks</th>
                    <th>Created</th>
                    <th>Expires</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {urls.map((url) => {
                    const shortUrl = buildShortUrl(url.shortCode);
                    const isActive = url.status === "active";
                    const isDeleted = url.status === "deleted";
                    const canEdit = url.status === "active" || url.status === "expired";
                    const isSelected = selectedCodes.includes(url.shortCode);

                    return (
                      <tr key={url.id}>
                        <td>
                          <input
                            type="checkbox"
                            className="url-checkbox"
                            checked={isSelected}
                            disabled={isDeleted}
                            onChange={() => toggleSelectOne(url.shortCode)}
                            aria-label={`Select ${url.shortCode}`}
                          />
                        </td>

                        <td>
                          <div className="url-short-cell">
                            <Link
                              href={`/urls/${url.shortCode}`}
                              className="url-short-code"
                            >
                              {url.shortCode}
                            </Link>
                            {url.customAlias && (
                              <span className="url-custom-badge">Custom</span>
                            )}
                            <CopyButton value={shortUrl} />
                          </div>
                        </td>

                        <td className="url-original-cell">
                          <span className="url-original" title={url.originalUrl}>
                            {url.originalUrl}
                          </span>
                        </td>

                        <td>
                          <StatusBadge status={url.status} />
                        </td>

                        <td>
                          {"clicks" in url && typeof url.clicks === "number"
                            ? formatNumber(url.clicks)
                            : "—"}
                        </td>

                        <td>{formatDate(url.createdAt)}</td>
                        <td>{formatDate(url.expiresAt)}</td>

                        <td>
                          <div className="url-actions-cell">
                            {isActive ? (
                              <a
                                href={shortUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="icon-action-btn"
                                title="Open shortened URL"
                                aria-label={`Open short URL ${url.shortCode}`}
                              >
                                <ExternalLink size={14} />
                              </a>
                            ) : (
                              <button
                                type="button"
                                className="icon-action-btn"
                                disabled
                                title={`Cannot open ${url.status} short URL`}
                                aria-label={`Short URL ${url.shortCode} is ${url.status}`}
                              >
                                <ExternalLink size={14} />
                              </button>
                            )}

                            <a
                              href={url.originalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="icon-action-btn"
                              title="Open original destination URL"
                              aria-label={`Open original URL for ${url.shortCode}`}
                            >
                              <Globe size={14} />
                            </a>

                            <button
                              type="button"
                              className="icon-action-btn"
                              onClick={() => setQrShortCode(url.shortCode)}
                              title="View & download QR code"
                              aria-label={`QR code for ${url.shortCode}`}
                            >
                              <QrCode size={14} />
                            </button>

                            <Link
                              href={`/urls/${url.shortCode}`}
                              className="icon-action-btn"
                              title="View details & analytics"
                              aria-label={`View details for ${url.shortCode}`}
                            >
                              <BarChart3 size={14} />
                            </Link>

                            <button
                              type="button"
                              className="icon-action-btn"
                              disabled={!canEdit}
                              onClick={() => setEditingUrl(url)}
                              title={
                                url.status === "expired"
                                  ? "Renew or edit expired URL"
                                  : canEdit
                                    ? "Edit URL"
                                    : "Restore URL before editing"
                              }
                              aria-label={`Edit ${url.shortCode}`}
                            >
                              <Pencil size={14} />
                            </button>

                            {isDeleted ? (
                              <button
                                type="button"
                                className="icon-action-btn"
                                onClick={() => setRestoringUrl(url)}
                                title="Restore deactivated URL"
                                aria-label={`Restore ${url.shortCode}`}
                              >
                                <RotateCcw size={14} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="icon-action-btn danger"
                                onClick={() => setDeletingUrl(url)}
                                title="Deactivate URL"
                                aria-label={`Deactivate ${url.shortCode}`}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="url-mobile-list">
              {urls.map((url) => {
                const shortUrl = buildShortUrl(url.shortCode);
                const isActive = url.status === "active";
                const isDeleted = url.status === "deleted";
                const canEdit = url.status === "active" || url.status === "expired";

                return (
                  <article className="url-mobile-card" key={url.id}>
                    <div className="url-mobile-card-head">
                      <div className="url-short-cell">
                        {!isDeleted && (
                          <input
                            type="checkbox"
                            className="url-checkbox"
                            checked={selectedCodes.includes(url.shortCode)}
                            onChange={() => toggleSelectOne(url.shortCode)}
                            aria-label={`Select ${url.shortCode}`}
                          />
                        )}
                        <Link
                          href={`/urls/${url.shortCode}`}
                          className="url-short-code"
                        >
                          {url.shortCode}
                        </Link>
                        {url.customAlias && (
                          <span className="url-custom-badge">Custom</span>
                        )}
                      </div>
                      <StatusBadge status={url.status} />
                    </div>

                    <p className="url-mobile-dest">{url.originalUrl}</p>

                    <div className="url-mobile-meta">
                      <span>
                        Clicks:{" "}
                        {"clicks" in url && typeof url.clicks === "number"
                          ? formatNumber(url.clicks)
                          : "—"}
                      </span>
                      <span>Created: {formatDate(url.createdAt)}</span>
                      <span>Expires: {formatDate(url.expiresAt)}</span>
                    </div>

                    <div className="url-mobile-actions">
                      <CopyButton value={shortUrl} variant="pill" label="Copy" />

                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => setQrShortCode(url.shortCode)}
                      >
                        <QrCode size={13} />
                        QR
                      </button>

                      {isActive && (
                        <a
                          href={shortUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary btn-sm"
                        >
                          <ExternalLink size={13} />
                          Short link
                        </a>
                      )}

                      <Link
                        href={`/urls/${url.shortCode}`}
                        className="btn-secondary btn-sm"
                      >
                        <BarChart3 size={13} />
                        Details
                      </Link>

                      {canEdit && (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => setEditingUrl(url)}
                        >
                          <Pencil size={13} />
                          {url.status === "expired" ? "Renew" : "Edit"}
                        </button>
                      )}

                      {isDeleted ? (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => setRestoringUrl(url)}
                        >
                          <RotateCcw size={13} />
                          Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          style={{ color: "var(--danger)" }}
                          onClick={() => setDeletingUrl(url)}
                        >
                          <Trash2 size={13} />
                          Deactivate
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <Pagination
              page={page}
              totalPages={totalPages}
              totalItems={total}
              visibleCount={urls.length}
              itemLabel="URLs"
              isLoading={isLoading}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      <EditUrlModal
        url={editingUrl}
        onClose={() => setEditingUrl(null)}
        onUpdated={() => notifyUrlMutated()}
      />

      <DeleteUrlModal
        url={deletingUrl}
        onClose={() => setDeletingUrl(null)}
        onDeleted={() => notifyUrlMutated()}
      />

      <RestoreUrlModal
        url={restoringUrl}
        onClose={() => setRestoringUrl(null)}
        onRestored={() => notifyUrlMutated()}
      />

      <QrCodeModal
        shortCode={qrShortCode}
        onClose={() => setQrShortCode(null)}
      />

      <BulkDeleteModal
        shortCodes={selectedCodes}
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onDeleted={() => {
          setSelectedCodes([]);
          notifyUrlMutated();
        }}
      />
    </div>
  );
}

export default function UrlsPage() {
  return (
    <Suspense
      fallback={
        <div className="dashboard-page">
          <Skeleton style={{ height: 48, width: 240 }} />
          <Skeleton style={{ height: 320, width: "100%" }} />
        </div>
      }
    >
      <UrlsContent />
    </Suspense>
  );
}
