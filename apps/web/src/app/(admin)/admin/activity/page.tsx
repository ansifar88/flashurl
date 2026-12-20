"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";

import { getAdminActivity } from "@/services/admin.service";
import { notifyApiError } from "@/lib/notifications";
import type { AdminActivityItem } from "@/types/admin";
import type { UrlPagination } from "@/types/url";
import { formatDateTime } from "@/lib/utils/url";
import { AdminCapabilityBanner } from "@/components/admin/AdminCapabilityBanner";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";

const DEFAULT_PAGINATION: UrlPagination = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 0,
};

export default function AdminActivityPage() {
  const [items, setItems] = useState<AdminActivityItem[]>([]);
  const [pagination, setPagination] =
    useState<UrlPagination>(DEFAULT_PAGINATION);

  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadActivity() {
      setIsLoading(true);
      setError(null);

      try {
        const res = await getAdminActivity(
          {
            page,
            limit: 20,
            action: actionFilter || undefined,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;

        setItems(res.data);
        setPagination(res.meta.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setItems([]);
          setError(err);
          notifyApiError(
            err,
            "Unable to load platform activity logs.",
            "admin-activity-error",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadActivity();
    return () => controller.abort();
  }, [page, actionFilter, reloadKey]);

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">AUDIT &amp; GOVERNANCE</p>
          <h1>Platform Activity Logs</h1>
          <p className="welcome-description">
            Immutable audit trail of administrative changes, account
            suspensions, URL moderation, and security events.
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
          <select
            className="url-toolbar-select"
            aria-label="Filter by action type"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All actions</option>
            <option value="user.status.updated">User status updates</option>
            <option value="url.status.updated">URL status updates</option>
            <option value="url.deleted">URL deletions</option>
            <option value="user.registered">User registrations</option>
          </select>
        </div>

        {error !== null && (
          <div style={{ marginTop: 16 }}>
            <AdminCapabilityBanner
              error={error}
              endpoint="GET /api/v1/admin/activity"
              featureName="Audit logs & platform activity"
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          </div>
        )}

        {isLoading ? (
          <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
            <Skeleton style={{ height: 42, width: "100%" }} />
            <Skeleton style={{ height: 42, width: "100%" }} />
            <Skeleton style={{ height: 42, width: "100%" }} />
          </div>
        ) : items.length === 0 ? (
          <div style={{ marginTop: 16 }}>
            <EmptyState
              icon={<Activity size={24} />}
              title={
                error ? "Audit trail unavailable" : "No audit events found"
              }
              description={
                error
                  ? "Audit entries will appear once GET /api/v1/admin/activity and audit persistence are implemented in the backend."
                  : "No recorded audit events match this filter."
              }
            />
          </div>
        ) : (
          <>
            <div className="url-table-wrapper" style={{ marginTop: 16 }}>
              <table className="url-table">
                <thead>
                  <tr>
                    <th>Administrator / Actor</th>
                    <th>Action</th>
                    <th>Target Resource</th>
                    <th>Result</th>
                    <th>Metadata</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.actorName ?? "System"}</strong>
                        {item.actorEmail && (
                          <div className="table-subtext">{item.actorEmail}</div>
                        )}
                      </td>
                      <td>
                        <code>{item.action}</code>
                      </td>
                      <td>
                        <span>{item.targetType}</span>
                        {item.targetLabel || item.targetId ? (
                          <div className="table-subtext">
                            {item.targetLabel ?? item.targetId}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span
                          className={`url-status ${
                            item.result === "failure"
                              ? "url-status-deleted"
                              : "url-status-active"
                          }`}
                        >
                          <span className="url-status-dot" aria-hidden="true" />
                          {item.result ?? "success"}
                        </span>
                      </td>
                      <td>
                        {item.metadata ? (
                          <code style={{ fontSize: 11 }}>
                            {JSON.stringify(item.metadata)}
                          </code>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{formatDateTime(item.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="url-mobile-list" style={{ marginTop: 16 }}>
              {items.map((item) => (
                <article key={item.id} className="url-mobile-card">
                  <div className="url-mobile-card-head">
                    <code>{item.action}</code>
                    <span
                      className={`url-status ${
                        item.result === "failure"
                          ? "url-status-deleted"
                          : "url-status-active"
                      }`}
                    >
                      <span className="url-status-dot" aria-hidden="true" />
                      {item.result ?? "success"}
                    </span>
                  </div>
                  <div className="url-mobile-meta">
                    <span>Actor: {item.actorEmail ?? item.actorName ?? "System"}</span>
                    <span>
                      Target: {item.targetLabel ?? item.targetId ?? item.targetType}
                    </span>
                    <span>{formatDateTime(item.createdAt)}</span>
                  </div>
                </article>
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.total}
                visibleCount={items.length}
                itemLabel="events"
                isLoading={isLoading}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
