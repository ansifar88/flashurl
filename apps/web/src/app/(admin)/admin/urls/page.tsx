"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  Eye,
  Link2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";
import {
  deleteAdminUrl,
  getAdminUrlDetail,
  getAdminUrls,
  updateAdminUrlStatus,
} from "@/services/admin.service";
import type { AdminUrlItem, AdminUrlsQuery } from "@/types/admin";
import type { UrlPagination, UrlStatus } from "@/types/url";
import {
  buildShortUrl,
  formatDate,
  formatDateTime,
  formatDisplayShortUrl,
  formatNumber,
} from "@/lib/utils/url";
import { AdminCapabilityBanner } from "@/components/admin/AdminCapabilityBanner";
import { CopyButton } from "@/components/ui/CopyButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";

const DEFAULT_PAGINATION: UrlPagination = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
};

function GlobalUrlsContent() {
  const searchParams = useSearchParams();
  const initialUserId = searchParams.get("userId") ?? "";

  const [urls, setUrls] = useState<AdminUrlItem[]>([]);
  const [pagination, setPagination] =
    useState<UrlPagination>(DEFAULT_PAGINATION);

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<"all" | UrlStatus>("all");
  const [sortBy, setSortBy] =
    useState<NonNullable<AdminUrlsQuery["sortBy"]>>("createdAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [ownerFilter, setOwnerFilter] = useState(initialUserId);
  const [appliedOwner, setAppliedOwner] = useState(initialUserId);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [detailTarget, setDetailTarget] = useState<AdminUrlItem | null>(null);
  const [statusTarget, setStatusTarget] = useState<AdminUrlItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUrlItem | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    if (fromDate && toDate && fromDate > toDate) {
      notify.error(
        "Created 'from' date must be before or equal to 'to' date.",
        "admin-urls-range-error",
      );
      return;
    }

    const controller = new AbortController();

    async function loadUrls() {
      setIsLoading(true);
      setError(null);

      try {
        const res = await getAdminUrls(
          {
            page,
            limit: 10,
            status: statusFilter,
            search: appliedSearch || undefined,
            userId: appliedOwner || undefined,
            from: fromDate || undefined,
            to: toDate || undefined,
            sortBy,
            order,
          },
          controller.signal,
        );

        if (controller.signal.aborted) return;
        setUrls(res.data);
        setPagination(res.meta.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setUrls([]);
          setError(err);
          notifyApiError(
            err,
            "Unable to load platform URLs.",
            "admin-urls-load-error",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadUrls();
    return () => controller.abort();
  }, [
    page,
    statusFilter,
    appliedSearch,
    appliedOwner,
    fromDate,
    toDate,
    sortBy,
    order,
    reloadKey,
  ]);

  async function handleInspectUrl(item: AdminUrlItem) {
    setDetailTarget(item);
    try {
      const res = await getAdminUrlDetail(item.id);
      setDetailTarget((prev) =>
        prev && prev.id === item.id ? { ...item, ...res.data } : res.data,
      );
    } catch (err) {
      notifyApiError(
        err,
        "Unable to load full URL details; showing summary.",
        "admin-url-detail-error",
      );
    }
  }

  async function handleConfirmStatusToggle() {
    if (!statusTarget || isMutating) return;
    const nextActive = !statusTarget.isActive;

    try {
      setIsMutating(true);
      await updateAdminUrlStatus(statusTarget.id, nextActive);
      notify.success(
        nextActive
          ? `/${statusTarget.shortCode} has been reactivated.`
          : `/${statusTarget.shortCode} has been deactivated.`,
        "admin-url-status-success",
      );
      setStatusTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      notifyApiError(
        err,
        "Failed to update URL status.",
        "admin-url-status-error",
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isMutating) return;

    try {
      setIsMutating(true);
      await deleteAdminUrl(deleteTarget.id);
      notify.success(
        `/${deleteTarget.shortCode} has been soft-deleted.`,
        "admin-url-delete-success",
      );
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      notifyApiError(err, "Failed to delete URL.", "admin-url-delete-error");
    } finally {
      setIsMutating(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
    setAppliedOwner(ownerFilter.trim());
  }

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">PLATFORM INVENTORY</p>
          <h1>Global URL Management</h1>
          <p className="welcome-description">
            Inspect and moderate shortened links across every account and guest
            submission.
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
        </div>
      </div>

      <section className="content-card">
        <form onSubmit={handleSearchSubmit} className="url-toolbar">
          <div className="header-search url-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search short code or destination URL..."
              aria-label="Search platform URLs"
            />
          </div>

          <input
            type="text"
            className="url-toolbar-input"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            placeholder="Owner user ID"
            aria-label="Filter by owner user ID"
          />

          <select
            className="url-toolbar-select"
            aria-label="Filter URLs by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | UrlStatus);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="deleted">Deleted</option>
          </select>

          <input
            type="date"
            className="url-toolbar-select"
            aria-label="Created from date"
            value={fromDate}
            max={toDate || undefined}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
          />

          <input
            type="date"
            className="url-toolbar-select"
            aria-label="Created to date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
          />

          <select
            className="url-toolbar-select"
            aria-label="Sort URLs by"
            value={sortBy}
            onChange={(e) => {
              setSortBy(
                e.target.value as NonNullable<AdminUrlsQuery["sortBy"]>,
              );
              setPage(1);
            }}
          >
            <option value="createdAt">Created</option>
            <option value="expiresAt">Expires</option>
            <option value="shortCode">Short code</option>
            <option value="clicks">Clicks</option>
          </select>

          <select
            className="url-toolbar-select"
            aria-label="Sort order"
            value={order}
            onChange={(e) => {
              setOrder(e.target.value as "asc" | "desc");
              setPage(1);
            }}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>

          <button type="submit" className="btn-secondary btn-sm">
            Apply
          </button>

          {(appliedSearch ||
            appliedOwner ||
            statusFilter !== "all" ||
            fromDate ||
            toDate) && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => {
                setSearchInput("");
                setAppliedSearch("");
                setOwnerFilter("");
                setAppliedOwner("");
                setStatusFilter("all");
                setFromDate("");
                setToDate("");
                setPage(1);
              }}
            >
              Clear
            </button>
          )}
        </form>

        {error !== null && (
          <div style={{ marginTop: 16 }}>
            <AdminCapabilityBanner
              error={error}
              endpoint="GET /api/v1/admin/urls"
              featureName="Global URL inventory & moderation"
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          </div>
        )}

        {isLoading ? (
          <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
            <Skeleton style={{ height: 44, width: "100%" }} />
            <Skeleton style={{ height: 44, width: "100%" }} />
            <Skeleton style={{ height: 44, width: "100%" }} />
          </div>
        ) : urls.length === 0 ? (
          <div style={{ marginTop: 16 }}>
            <EmptyState
              icon={<Link2 size={24} />}
              title={
                error ? "Global URL inventory unavailable" : "No URLs found"
              }
              description={
                error
                  ? "Platform links will appear here once GET /api/v1/admin/urls is implemented."
                  : "Adjust your filters or search criteria."
              }
            />
          </div>
        ) : (
          <>
            <div className="url-table-wrapper" style={{ marginTop: 16 }}>
              <table className="url-table">
                <thead>
                  <tr>
                    <th>Short URL</th>
                    <th>Destination</th>
                    <th>Owner</th>
                    <th>Status</th>
                    <th>Clicks</th>
                    <th>Created</th>
                    <th>Expires</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {urls.map((item) => {
                    const shortUrl = buildShortUrl(item.shortCode);
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="url-short-cell">
                            <a
                              href={shortUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="url-short-code"
                            >
                              {formatDisplayShortUrl(shortUrl)}
                            </a>
                            <CopyButton value={shortUrl} />
                          </div>
                        </td>
                        <td className="url-original-cell">
                          <a
                            href={item.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="url-original"
                            title={item.originalUrl}
                          >
                            {item.originalUrl}
                          </a>
                        </td>
                        <td>
                          {item.owner ? (
                            <div>
                              <strong>{item.owner.name}</strong>
                              <div className="table-subtext">
                                {item.owner.email}
                              </div>
                            </div>
                          ) : item.userId ? (
                            <code>{item.userId.slice(0, 8)}…</code>
                          ) : (
                            <span className="table-subtext">Guest</span>
                          )}
                        </td>
                        <td>
                          <StatusBadge status={item.status} />
                        </td>
                        <td>
                          {item.clicks !== undefined
                            ? formatNumber(item.clicks)
                            : "—"}
                        </td>
                        <td>{formatDate(item.createdAt)}</td>
                        <td>
                          {item.expiresAt ? formatDate(item.expiresAt) : "Never"}
                        </td>
                        <td>
                          <div className="url-actions-cell">
                            <button
                              type="button"
                              className="icon-action-btn"
                              aria-label={`Inspect ${item.shortCode}`}
                              title="View URL details"
                              onClick={() => handleInspectUrl(item)}
                            >
                              <Eye size={14} />
                            </button>

                            <button
                              type="button"
                              className={`icon-action-btn ${
                                item.isActive ? "danger" : ""
                              }`}
                              aria-label={
                                item.isActive
                                  ? `Deactivate ${item.shortCode}`
                                  : `Reactivate ${item.shortCode}`
                              }
                              title={
                                item.isActive ? "Deactivate URL" : "Reactivate URL"
                              }
                              onClick={() => setStatusTarget(item)}
                            >
                              {item.isActive ? (
                                <Ban size={14} />
                              ) : (
                                <CheckCircle2 size={14} />
                              )}
                            </button>

                            <button
                              type="button"
                              className="icon-action-btn danger"
                              disabled={item.status === "deleted"}
                              aria-label={`Delete ${item.shortCode}`}
                              title="Soft delete URL"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="url-mobile-list" style={{ marginTop: 16 }}>
              {urls.map((item) => {
                const shortUrl = buildShortUrl(item.shortCode);
                return (
                  <article key={item.id} className="url-mobile-card">
                    <div className="url-mobile-card-head">
                      <a
                        href={shortUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="url-short-code"
                      >
                        /{item.shortCode} <ExternalLink size={12} />
                      </a>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className="url-mobile-dest">{item.originalUrl}</p>
                    <div className="url-mobile-meta">
                      <span>
                        Owner: {item.owner?.email ?? item.userId ?? "Guest"}
                      </span>
                      <span>
                        Clicks:{" "}
                        {item.clicks !== undefined
                          ? formatNumber(item.clicks)
                          : "—"}
                      </span>
                      <span>Created: {formatDate(item.createdAt)}</span>
                    </div>
                    <div className="url-mobile-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => handleInspectUrl(item)}
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => setStatusTarget(item)}
                      >
                        {item.isActive ? "Deactivate" : "Reactivate"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {pagination.totalPages > 1 && (
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.total}
                visibleCount={urls.length}
                itemLabel="URLs"
                isLoading={isLoading}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </section>

      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={
          detailTarget ? `/${detailTarget.shortCode}` : "URL Details"
        }
        subtitle={detailTarget?.originalUrl}
        size="lg"
      >
        {detailTarget && (
          <div className="admin-detail-grid">
            <div className="admin-detail-item">
              <span>Status</span>
              <strong>{detailTarget.status}</strong>
            </div>
            <div className="admin-detail-item">
              <span>Clicks</span>
              <strong>
                {detailTarget.clicks !== undefined
                  ? formatNumber(detailTarget.clicks)
                  : "Unavailable"}
              </strong>
            </div>
            <div className="admin-detail-item">
              <span>Owner</span>
              <strong>
                {detailTarget.owner
                  ? `${detailTarget.owner.name} (${detailTarget.owner.email})`
                  : detailTarget.userId ?? "Guest"}
              </strong>
            </div>
            <div className="admin-detail-item">
              <span>Custom Alias</span>
              <strong>{detailTarget.customAlias ? "Yes" : "No"}</strong>
            </div>
            <div className="admin-detail-item">
              <span>Created At</span>
              <strong>{formatDateTime(detailTarget.createdAt)}</strong>
            </div>
            <div className="admin-detail-item">
              <span>Expires At</span>
              <strong>
                {detailTarget.expiresAt
                  ? formatDateTime(detailTarget.expiresAt)
                  : "No expiry"}
              </strong>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!isMutating) setStatusTarget(null);
        }}
        title={
          statusTarget?.isActive ? "Deactivate platform URL" : "Reactivate URL"
        }
        subtitle={statusTarget ? `/${statusTarget.shortCode}` : undefined}
        size="sm"
        disableClose={isMutating}
      >
        {statusTarget && (
          <div className="modal-form">
            <p className="delete-warning-desc">
              {statusTarget.isActive
                ? `Deactivating /${statusTarget.shortCode} immediately disables redirect resolution for all visitors.`
                : `Reactivating /${statusTarget.shortCode} restores redirect resolution if the link has not expired.`}
            </p>
            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={isMutating}
                onClick={() => setStatusTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={
                  statusTarget.isActive ? "btn-danger" : "btn-primary"
                }
                disabled={isMutating}
                onClick={handleConfirmStatusToggle}
              >
                {isMutating
                  ? "Updating..."
                  : statusTarget.isActive
                    ? "Confirm Deactivate"
                    : "Confirm Reactivate"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!isMutating) setDeleteTarget(null);
        }}
        title="Soft-delete platform URL"
        subtitle={deleteTarget ? `/${deleteTarget.shortCode}` : undefined}
        size="sm"
        disableClose={isMutating}
      >
        {deleteTarget && (
          <div className="modal-form">
            <p className="delete-warning-desc">
              Confirm soft deletion of <strong>/{deleteTarget.shortCode}</strong>{" "}
              pointing to {deleteTarget.originalUrl}.
            </p>
            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={isMutating}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={isMutating}
                onClick={handleConfirmDelete}
              >
                {isMutating ? "Deleting..." : "Confirm Soft Delete"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AdminUrlsPage() {
  return (
    <Suspense
      fallback={
        <div className="dashboard-page">
          <Skeleton style={{ height: 48, width: 260 }} />
          <Skeleton style={{ height: 260, width: "100%" }} />
        </div>
      }
    >
      <GlobalUrlsContent />
    </Suspense>
  );
}
