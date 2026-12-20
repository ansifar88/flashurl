"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Ban,
  CheckCircle2,
  Eye,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { notify, notifyApiError } from "@/lib/notifications";
import {
  getAdminUserAnalytics,
  getAdminUserDetail,
  getAdminUsers,
  getAdminUserUrls,
  updateAdminUserStatus,
} from "@/services/admin.service";
import type { AdminUser, AdminUserDetail, AdminUsersQuery } from "@/types/admin";
import type { UrlInventoryItem, UrlPagination } from "@/types/url";
import {
  formatDate,
  formatDateTime,
  formatNumber,
} from "@/lib/utils/url";
import { AdminCapabilityBanner } from "@/components/admin/AdminCapabilityBanner";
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

export default function AdminUsersPage() {
  const { user: currentAdmin } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pagination, setPagination] =
    useState<UrlPagination>(DEFAULT_PAGINATION);

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [sortBy, setSortBy] =
    useState<NonNullable<AdminUsersQuery["sortBy"]>>("createdAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // User detail modal
  const [detailTarget, setDetailTarget] = useState<AdminUser | null>(null);
  const [detailData, setDetailData] = useState<AdminUserDetail | null>(null);
  const [detailUrls, setDetailUrls] = useState<UrlInventoryItem[]>([]);
  const [detailAnalytics, setDetailAnalytics] = useState<{
    totalUrls: number;
    activeUrls: number;
    totalClicks: number;
  } | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  // Status toggle confirmation modal
  const [statusTarget, setStatusTarget] = useState<AdminUser | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadUsers() {
      setIsLoading(true);
      setError(null);

      try {
        const res = await getAdminUsers(
          {
            page,
            limit: 10,
            status: statusFilter,
            search: appliedSearch || undefined,
            sortBy,
            order,
          },
          controller.signal,
        );

        if (controller.signal.aborted) return;

        setUsers(res.data);
        setPagination(res.meta.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setUsers([]);
          setError(err);
          notifyApiError(
            err,
            "Unable to load platform users.",
            "admin-users-error",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadUsers();
    return () => controller.abort();
  }, [page, statusFilter, appliedSearch, sortBy, order, reloadKey]);

  async function openUserDetails(target: AdminUser) {
    setDetailTarget(target);
    setDetailData(target);
    setDetailUrls([]);
    setDetailAnalytics(null);
    setIsLoadingDetail(true);

    try {
      const [detailRes, urlsRes, analyticsRes] = await Promise.allSettled([
        getAdminUserDetail(target.id),
        getAdminUserUrls(target.id, { page: 1, limit: 5 }),
        getAdminUserAnalytics(target.id),
      ]);

      if (detailRes.status === "fulfilled") {
        setDetailData(detailRes.value.data);
      }
      if (urlsRes.status === "fulfilled") {
        setDetailUrls(urlsRes.value.data);
      }
      if (analyticsRes.status === "fulfilled") {
        setDetailAnalytics(analyticsRes.value.data);
      }
      if (
        detailRes.status === "rejected" &&
        urlsRes.status === "rejected" &&
        analyticsRes.status === "rejected"
      ) {
        notifyApiError(
          detailRes.reason,
          "Unable to load additional user details.",
          "admin-user-detail-error",
        );
      }
    } finally {
      setIsLoadingDetail(false);
    }
  }

  async function handleConfirmStatusChange() {
    if (!statusTarget || isUpdatingStatus) return;

    if (currentAdmin && statusTarget.id === currentAdmin.id) {
      notify.error(
        "You cannot deactivate your own administrator account.",
        "admin-self-suspend",
      );
      setStatusTarget(null);
      return;
    }

    const nextActive = !statusTarget.isActive;

    try {
      setIsUpdatingStatus(true);
      await updateAdminUserStatus(statusTarget.id, nextActive);
      notify.success(
        nextActive
          ? `${statusTarget.name} has been activated.`
          : `${statusTarget.name} has been suspended.`,
        "admin-user-status-success",
      );
      setStatusTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      notifyApiError(
        err,
        "Failed to update account status.",
        "admin-user-status-error",
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  }

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">USER GOVERNANCE</p>
          <h1>Platform Users</h1>
          <p className="welcome-description">
            Inspect registered accounts, link counts, verification state, and
            account activation status.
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
        <div className="url-toolbar">
          <form onSubmit={handleSearchSubmit} className="header-search url-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search users by name or email..."
              aria-label="Search users by name or email"
            />
            <button type="submit" className="btn-secondary btn-sm">
              Search
            </button>
          </form>

          <select
            className="url-toolbar-select"
            aria-label="Filter users by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "active" | "inactive");
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Suspended / Inactive</option>
          </select>

          <select
            className="url-toolbar-select"
            aria-label="Sort users by"
            value={sortBy}
            onChange={(e) => {
              setSortBy(
                e.target.value as NonNullable<AdminUsersQuery["sortBy"]>,
              );
              setPage(1);
            }}
          >
            <option value="createdAt">Joined date</option>
            <option value="name">Name</option>
            <option value="email">Email</option>
            <option value="urlCount">URL count</option>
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
        </div>

        {error !== null && (
          <div style={{ marginTop: 16 }}>
            <AdminCapabilityBanner
              error={error}
              endpoint="GET /api/v1/admin/users"
              featureName="User directory & account management"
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
        ) : users.length === 0 ? (
          <div style={{ marginTop: 16 }}>
            <EmptyState
              icon={<Users size={24} />}
              title={
                error
                  ? "User directory unavailable"
                  : "No matching users found"
              }
              description={
                error
                  ? "User listing will populate automatically once GET /api/v1/admin/users is implemented."
                  : "Try adjusting your search query or account status filter."
              }
            />
          </div>
        ) : (
          <>
            <div className="url-table-wrapper" style={{ marginTop: 16 }}>
              <table className="url-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>URLs</th>
                    <th>Clicks</th>
                    <th>Joined</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((item) => {
                    const isSelf = currentAdmin?.id === item.id;
                    return (
                      <tr key={item.id}>
                        <td>
                          <div>
                            <strong>{item.name}</strong>
                            <div className="table-subtext">{item.email}</div>
                          </div>
                        </td>
                        <td>
                          <span className="status-pill-neutral">
                            {item.role === "admin" && <ShieldCheck size={12} />}
                            {item.role}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`url-status ${
                              item.isActive
                                ? "url-status-active"
                                : "url-status-deleted"
                            }`}
                          >
                            <span className="url-status-dot" aria-hidden="true" />
                            {item.isActive ? "Active" : "Suspended"}
                          </span>
                        </td>
                        <td>
                          {item.urlCount !== undefined
                            ? formatNumber(item.urlCount)
                            : "—"}
                        </td>
                        <td>
                          {item.totalClicks !== undefined
                            ? formatNumber(item.totalClicks)
                            : "—"}
                        </td>
                        <td>{formatDate(item.createdAt)}</td>
                        <td>
                          <div className="url-actions-cell">
                            <button
                              type="button"
                              className="icon-action-btn"
                              aria-label={`Inspect ${item.name}`}
                              title="View user details"
                              onClick={() => openUserDetails(item)}
                            >
                              <Eye size={14} />
                            </button>

                            <button
                              type="button"
                              className={`icon-action-btn ${
                                item.isActive ? "danger" : ""
                              }`}
                              disabled={isSelf}
                              aria-label={
                                item.isActive
                                  ? `Suspend ${item.name}`
                                  : `Activate ${item.name}`
                              }
                              title={
                                isSelf
                                  ? "Cannot change your own status"
                                  : item.isActive
                                    ? "Suspend user"
                                    : "Activate user"
                              }
                              onClick={() => setStatusTarget(item)}
                            >
                              {item.isActive ? (
                                <Ban size={14} />
                              ) : (
                                <CheckCircle2 size={14} />
                              )}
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
              {users.map((item) => {
                const isSelf = currentAdmin?.id === item.id;
                return (
                  <article key={item.id} className="url-mobile-card">
                    <div className="url-mobile-card-head">
                      <div>
                        <strong>{item.name}</strong>
                        <p className="table-subtext">{item.email}</p>
                      </div>
                      <span
                        className={`url-status ${
                          item.isActive
                            ? "url-status-active"
                            : "url-status-deleted"
                        }`}
                      >
                        <span className="url-status-dot" aria-hidden="true" />
                        {item.isActive ? "Active" : "Suspended"}
                      </span>
                    </div>

                    <div className="url-mobile-meta">
                      <span>Role: {item.role}</span>
                      <span>
                        URLs:{" "}
                        {item.urlCount !== undefined
                          ? formatNumber(item.urlCount)
                          : "—"}
                      </span>
                      <span>Joined: {formatDate(item.createdAt)}</span>
                    </div>

                    <div className="url-mobile-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => openUserDetails(item)}
                      >
                        <Eye size={14} /> Details
                      </button>
                      <button
                        type="button"
                        className={
                          item.isActive ? "btn-danger btn-sm" : "btn-primary btn-sm"
                        }
                        disabled={isSelf}
                        onClick={() => setStatusTarget(item)}
                      >
                        {item.isActive ? "Suspend" : "Activate"}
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
                visibleCount={users.length}
                itemLabel="users"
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
        title={detailTarget ? detailTarget.name : "User Details"}
        subtitle={detailTarget?.email}
        size="lg"
      >
        {detailData && (
          <div style={{ display: "grid", gap: 16 }}>
            <div className="admin-detail-grid">
              <div className="admin-detail-item">
                <span>Role</span>
                <strong>{detailData.role}</strong>
              </div>
              <div className="admin-detail-item">
                <span>Account Status</span>
                <strong>{detailData.isActive ? "Active" : "Suspended"}</strong>
              </div>
              <div className="admin-detail-item">
                <span>Email Verification</span>
                <strong>
                  {detailData.emailVerifiedAt
                    ? `Verified (${formatDateTime(detailData.emailVerifiedAt)})`
                    : "Unverified"}
                </strong>
              </div>
              <div className="admin-detail-item">
                <span>Created</span>
                <strong>{formatDateTime(detailData.createdAt)}</strong>
              </div>
            </div>

            <div className="admin-detail-grid">
              <div className="admin-detail-item">
                <span>Total URLs</span>
                <strong>
                  {detailAnalytics
                    ? formatNumber(detailAnalytics.totalUrls)
                    : detailData.urlCount !== undefined
                      ? formatNumber(detailData.urlCount)
                      : "Unavailable"}
                </strong>
              </div>
              <div className="admin-detail-item">
                <span>Total Clicks</span>
                <strong>
                  {detailAnalytics
                    ? formatNumber(detailAnalytics.totalClicks)
                    : detailData.totalClicks !== undefined
                      ? formatNumber(detailData.totalClicks)
                      : "Unavailable"}
                </strong>
              </div>
            </div>

            <div>
              <div className="section-heading" style={{ marginBottom: 8 }}>
                <h3>Recent User URLs</h3>
                <Link
                  href={`/admin/urls?userId=${encodeURIComponent(detailData.id)}`}
                  className="text-action"
                  onClick={() => setDetailTarget(null)}
                >
                  Filter in Global URLs
                </Link>
              </div>

              {isLoadingDetail ? (
                <Skeleton style={{ height: 48, width: "100%" }} />
              ) : detailUrls.length === 0 ? (
                <p className="table-subtext">
                  No user URLs returned for this account.
                </p>
              ) : (
                <div className="url-table-wrapper">
                  <table className="url-table">
                    <thead>
                      <tr>
                        <th>Short code</th>
                        <th>Destination</th>
                        <th>Status</th>
                        <th>Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailUrls.map((url) => (
                        <tr key={url.id}>
                          <td>
                            <code>/{url.shortCode}</code>
                          </td>
                          <td className="url-original-cell">
                            <span
                              className="url-original"
                              title={url.originalUrl}
                            >
                              {url.originalUrl}
                            </span>
                          </td>
                          <td>
                            <StatusBadge status={url.status} />
                          </td>
                          <td>{formatDate(url.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!isUpdatingStatus) setStatusTarget(null);
        }}
        title={
          statusTarget?.isActive
            ? "Suspend user account"
            : "Activate user account"
        }
        subtitle={statusTarget?.email}
        size="sm"
        disableClose={isUpdatingStatus}
      >
        {statusTarget && (
          <div className="modal-form">
            <p className="delete-warning-desc">
              {statusTarget.isActive
                ? `Suspending ${statusTarget.name} prevents further authenticated sessions and API access until reactivated.`
                : `Activating ${statusTarget.name} restores account login and link management access.`}
            </p>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={isUpdatingStatus}
                onClick={() => setStatusTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={
                  statusTarget.isActive ? "btn-danger" : "btn-primary"
                }
                disabled={isUpdatingStatus}
                onClick={handleConfirmStatusChange}
              >
                {isUpdatingStatus
                  ? "Updating..."
                  : statusTarget.isActive
                    ? "Confirm Suspend"
                    : "Confirm Activate"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
