"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/contexts/auth-context";
import { formatDateTime } from "@/lib/utils/url";

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const router = useRouter();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleRefreshProfile() {
    if (isRefreshing) return;
    try {
      setIsRefreshing(true);
      await refreshUser();
      toast.success("Account profile refreshed.");
    } catch {
      toast.error("Unable to refresh profile right now.");
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleLogout() {
    if (isLoggingOut) return;
    try {
      setIsLoggingOut(true);
      await logout();
      toast.success("Logged out successfully.");
      router.replace("/login");
    } catch {
      toast.error("Logout request failed. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  const initials =
    user?.name
      ?.trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">ACCOUNT</p>
          <h1>Profile &amp; Session</h1>
          <p className="welcome-description">
            View your verified FlashURL account information and manage your
            active session.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={handleRefreshProfile}
            disabled={isRefreshing}
          >
            <RefreshCw size={14} />
            {isRefreshing ? "Refreshing..." : "Refresh profile"}
          </button>

          <button
            type="button"
            className="btn-danger btn-sm"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={14} />
            {isLoggingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </div>

      <section className="settings-grid">
        <div className="content-card">
          <div className="profile-summary-header">
            <div className="profile-avatar-lg">{initials}</div>
            <div style={{ minWidth: 0 }}>
              <h2
                style={{
                  margin: 0,
                  fontSize: 17,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {user?.name || "FlashURL User"}
              </h2>
              <p
                className="welcome-description"
                style={{ overflow: "hidden", textOverflow: "ellipsis" }}
              >
                {user?.email}
              </p>
            </div>
          </div>

          <div className="account-detail-list">
            <div className="account-detail-row">
              <span>Full name</span>
              <strong>{user?.name || "—"}</strong>
            </div>

            <div className="account-detail-row">
              <span>Email address</span>
              <strong>{user?.email || "—"}</strong>
            </div>

            <div className="account-detail-row">
              <span>Account ID</span>
              <strong className="mono-inline">{user?.id || "—"}</strong>
            </div>

            <div className="account-detail-row">
              <span>Account status</span>
              <strong>
                {user?.isActive ? (
                  <span className="url-status url-status-active">
                    <span className="url-status-dot" aria-hidden="true" />
                    Active
                  </span>
                ) : (
                  <span className="url-status url-status-deleted">
                    <span className="url-status-dot" aria-hidden="true" />
                    Inactive
                  </span>
                )}
              </strong>
            </div>

            <div className="account-detail-row">
              <span>Email verification</span>
              <strong>
                {user?.emailVerifiedAt
                  ? `Verified (${formatDateTime(user.emailVerifiedAt)})`
                  : "Not verified"}
              </strong>
            </div>

            <div className="account-detail-row">
              <span>Member since</span>
              <strong>
                {user?.createdAt ? formatDateTime(user.createdAt) : "—"}
              </strong>
            </div>
          </div>
        </div>

        <div className="content-card" style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="section-heading">
            <div>
              <p className="eyebrow">AUTHENTICATION</p>
              <h2>Session &amp; Security</h2>
            </div>
            <span className="widget-icon teal">
              <ShieldCheck size={17} />
            </span>
          </div>

          <div className="account-detail-list">
            <div className="account-detail-row">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <CheckCircle2 size={15} style={{ color: "var(--success)" }} />
                Cookie-based session
              </span>
              <strong>HTTP-only cookies</strong>
            </div>

            <div className="account-detail-row">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Clock size={15} style={{ color: "var(--accent)" }} />
                Token refresh
              </span>
              <strong>Automatic (15m access)</strong>
            </div>

            <div className="account-detail-row">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                <UserRound size={15} style={{ color: "var(--text-muted)" }} />
                Profile editing
              </span>
              <strong>Read-only in API</strong>
            </div>
          </div>

          <p className="welcome-description">
            Your authentication tokens are stored exclusively in HTTP-only
            cookies (<span className="mono-inline">flashurl_access</span> and{" "}
            <span className="mono-inline">flashurl_refresh</span>) managed by
            the API Gateway. Signing out clears both cookies immediately.
          </p>

          <div>
            <button
              type="button"
              className="btn-danger"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              <LogOut size={16} />
              {isLoggingOut ? "Signing out..." : "Sign out of FlashURL"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
