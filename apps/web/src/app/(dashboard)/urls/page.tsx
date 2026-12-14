"use client";

import { useEffect, useRef, useState } from "react";
import {
  Link2,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";

import { getUserUrls } from "@/services/url.service";
import { ApiError } from "@/lib/api/client";
import type { UrlInventoryItem, UrlStatus, UrlPagination } from "@/types/url";

type StatusFilter = "all" | UrlStatus;
type SortField = "createdAt" | "expiresAt" | "shortCode";
type SortOrder = "asc" | "desc";

const PAGE_SIZE = 10;

function formatDate(date: string | null) {
  if (!date) return "Never";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

function getStatusLabel(status: UrlStatus) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function UrlsPage() {
  const [urls, setUrls] = useState<UrlInventoryItem[]>([]);
  const [pagination, setPagination] = useState<UrlPagination | null>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [status, setStatus] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortField>("createdAt");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Prevent older requests from overwriting newer results.
  const requestId = useRef(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const currentRequestId = ++requestId.current;

    async function loadUrls() {
      setIsLoading(true);
      setError(null);

      try {
        const response = await getUserUrls({
          page,
          limit: PAGE_SIZE,
          status,
          search: debouncedSearch || undefined,
          sortBy,
          order,
        });

        if (currentRequestId !== requestId.current) return;

        setUrls(response.data);
        setPagination(response.meta.pagination);
      } catch (err) {
        if (currentRequestId !== requestId.current) return;

        setError(
          err instanceof ApiError
            ? err.message
            : "Unable to load your URLs. Please try again.",
        );
      } finally {
        if (currentRequestId === requestId.current) {
          setIsLoading(false);
        }
      }
    }

    void loadUrls();

    return () => {
      // Invalidate this request if its dependencies change.
      if (requestId.current === currentRequestId) {
        requestId.current++;
      }
    };
  }, [page, status, debouncedSearch, sortBy, order, reloadKey]);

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

  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 0;

  return (
    <div className="dashboard-page">
      <section className="section-heading">
        <div>
          <p className="eyebrow">URL MANAGEMENT</p>
          <h2>My URLs</h2>
          <p className="welcome-description">
            Create, manage and track all your shortened links.
          </p>
        </div>

        <button
          className="btn-primary"
          type="button"
          disabled
          title="URL creation is the next implementation step"
        >
          <Plus size={17} />
          Create URL
        </button>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <h2>Your links</h2>
            <p className="welcome-description">
              {isLoading
                ? "Loading your links..."
                : `${total} ${total === 1 ? "link" : "links"} found`}
            </p>
          </div>

          <button
            className="url-refresh-button"
            type="button"
            onClick={() => setReloadKey((current) => current + 1)}
            disabled={isLoading}
            aria-label="Refresh URLs"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        <div className="url-toolbar">
          <div className="header-search url-search">
            <Search size={17} />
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
          <div className="url-error-state" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setReloadKey((current) => current + 1)}>
              Try again
            </button>
          </div>
        )}

        {isLoading && (
          <div className="url-loading-state" role="status">
            <span className="auth-loading-spinner" />
            <p>Loading your URLs...</p>
          </div>
        )}

        {!isLoading && !error && urls.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">
              <Link2 size={25} />
            </div>

            <h3>
              {debouncedSearch || status !== "all"
                ? "No matching URLs"
                : "No URLs yet"}
            </h3>

            <p>
              {debouncedSearch || status !== "all"
                ? "Try changing your search or filters."
                : "Your shortened URLs will appear here once you create them."}
            </p>
          </div>
        )}

        {!isLoading && !error && urls.length > 0 && (
          <>
            <div className="url-table-wrapper">
              <table className="url-table">
                <thead>
                  <tr>
                    <th>Short URL</th>
                    <th>Original URL</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Expires</th>
                  </tr>
                </thead>

                <tbody>
                  {urls.map((url) => (
                    <tr key={url.id}>
                      <td>
                        <span className="url-short-code">{url.shortCode}</span>
                        {url.customAlias && (
                          <span className="url-custom-badge">Custom</span>
                        )}
                      </td>

                      <td>
                        <span className="url-original" title={url.originalUrl}>
                          {url.originalUrl}
                        </span>
                      </td>

                      <td>
                        <span className={`url-status url-status-${url.status}`}>
                          {getStatusLabel(url.status)}
                        </span>
                      </td>

                      <td>{formatDate(url.createdAt)}</td>
                      <td>{formatDate(url.expiresAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="url-pagination">
              <p>
                Showing {urls.length} of {total} URLs
              </p>

              <div className="url-pagination-actions">
                <button
                  type="button"
                  onClick={() => setPage((current) => current - 1)}
                  disabled={page <= 1 || isLoading}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={17} />
                </button>

                <span>
                  Page {page} of {Math.max(totalPages, 1)}
                </span>

                <button
                  type="button"
                  onClick={() => setPage((current) => current + 1)}
                  disabled={page >= totalPages || isLoading}
                  aria-label="Next page"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
