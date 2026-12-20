"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LogOut,
  MailCheck,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { notify, notifyApiError } from "@/lib/notifications";
import {
  changePassword,
  deleteAccount,
  getActiveSessions,
  logoutAllDevices,
  resendVerificationEmail,
  revokeSession,
  updateProfile,
  type ActiveSession,
} from "@/services/auth.service";
import { formatDateTime } from "@/lib/utils/url";
import { Modal } from "@/components/ui/Modal";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { Skeleton } from "@/components/ui/Skeleton";

function formatUserAgent(ua: string | null): string {
  if (!ua) return "Unknown device";

  let browser = "Browser";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Safari/") && !ua.includes("Chrome/")) browser = "Safari";
  else if (ua.includes("curl/")) browser = "curl CLI";

  let os = "";
  if (ua.includes("Mac OS X")) os = "macOS";
  else if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Linux")) os = "Linux";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Android")) os = "Android";

  return os ? `${browser} on ${os}` : browser;
}

export default function SettingsPage() {
  const { user, refreshUser, setUserProfile, clearLocalSession, logout } =
    useAuth();
  const router = useRouter();

  // Profile edit state
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isResendingVerification, setIsResendingVerification] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Deactivate account modal state
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [showDeletePw, setShowDeletePw] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  const loadSessions = useCallback(async (signal?: AbortSignal) => {
    setIsLoadingSessions(true);
    setSessionsError(null);
    try {
      const res = await getActiveSessions(signal);
      if (signal?.aborted) return;
      setSessions(res.data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setSessionsError(
        notifyApiError(
          err,
          "Unable to load active sessions.",
          "settings-sessions-error",
        ),
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoadingSessions(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSessions(controller.signal);
    return () => controller.abort();
  }, [loadSessions]);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || isSavingProfile) return;

    setProfileError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName || trimmedName.length > 100) {
      const msg = "Name must be between 1 and 100 characters.";
      setProfileError(msg);
      notify.error(msg, "settings-profile-error");
      return;
    }

    if (
      !trimmedEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) ||
      trimmedEmail.length > 254
    ) {
      const msg = "Please enter a valid email address.";
      setProfileError(msg);
      notify.error(msg, "settings-profile-error");
      return;
    }

    const payload: { name?: string; email?: string } = {};
    if (trimmedName !== user.name) payload.name = trimmedName;
    if (trimmedEmail !== user.email.toLowerCase()) payload.email = trimmedEmail;

    if (payload.name === undefined && payload.email === undefined) {
      const msg = "No profile changes detected.";
      setProfileError(msg);
      notify.error(msg, "settings-profile-error");
      return;
    }

    try {
      setIsSavingProfile(true);
      const res = await updateProfile(payload);
      setUserProfile(res.data);
      notify.success(
        payload.email
          ? "Profile updated. Please verify your new email address."
          : "Profile updated successfully.",
        "settings-profile-success",
      );
    } catch (err) {
      const msg = notifyApiError(
        err,
        "Unable to update profile.",
        "settings-profile-error",
      );
      setProfileError(msg);
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleResendVerification() {
    if (isResendingVerification) return;
    try {
      setIsResendingVerification(true);
      await resendVerificationEmail();
      notify.success(
        "Verification email sent. Check your inbox.",
        "settings-verify-sent",
      );
    } catch (err) {
      notifyApiError(
        err,
        "Unable to send verification email.",
        "settings-verify-error",
      );
      await refreshUser();
    } finally {
      setIsResendingVerification(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isChangingPassword) return;

    setPasswordError(null);

    if (!currentPassword) {
      const msg = "Please enter your current password.";
      setPasswordError(msg);
      notify.error(msg, "settings-password-error");
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      const msg = "New password must be between 8 and 128 characters.";
      setPasswordError(msg);
      notify.error(msg, "settings-password-error");
      return;
    }

    if (newPassword === currentPassword) {
      const msg = "New password must be different from current password.";
      setPasswordError(msg);
      notify.error(msg, "settings-password-error");
      return;
    }

    if (newPassword !== confirmNewPassword) {
      const msg = "New passwords do not match.";
      setPasswordError(msg);
      notify.error(msg, "settings-password-error");
      return;
    }

    try {
      setIsChangingPassword(true);
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      notify.success(
        "Password updated and other sessions signed out.",
        "settings-password-success",
      );
      void loadSessions();
    } catch (err) {
      const msg = notifyApiError(
        err,
        "Unable to update password.",
        "settings-password-error",
      );
      setPasswordError(msg);
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    if (revokingId) return;
    try {
      setRevokingId(sessionId);
      const res = await revokeSession(sessionId);
      if (res.data.revokedCurrent) {
        clearLocalSession({ explicitLogout: true });
        notify.success("Current session signed out.", "settings-revoke-success");
        router.replace("/login");
        return;
      }
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      notify.success("Session revoked.", "settings-revoke-success");
    } catch (err) {
      notifyApiError(err, "Unable to revoke session.", "settings-revoke-error");
    } finally {
      setRevokingId(null);
    }
  }

  async function handleLogoutAll() {
    if (isLoggingOutAll) return;
    try {
      setIsLoggingOutAll(true);
      await logoutAllDevices();
      clearLocalSession({ explicitLogout: true });
      notify.success("Signed out of all devices.", "settings-logout-all");
      router.replace("/login");
    } catch (err) {
      notifyApiError(
        err,
        "Unable to sign out of all devices.",
        "settings-logout-all-error",
      );
    } finally {
      setIsLoggingOutAll(false);
    }
  }

  async function handleLogout() {
    if (isLoggingOut) return;
    try {
      setIsLoggingOut(true);
      await logout();
      notify.success("Logged out successfully.", "logout-success");
      router.replace("/login");
    } catch (err) {
      notifyApiError(
        err,
        "Logout request failed. Please try again.",
        "logout-error",
      );
    } finally {
      setIsLoggingOut(false);
    }
  }

  async function handleDeactivateAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDeactivating) return;

    setDeleteError(null);
    if (!deletePassword) {
      const msg = "Please enter your password to confirm deactivation.";
      setDeleteError(msg);
      notify.error(msg, "settings-deactivate-error");
      return;
    }

    try {
      setIsDeactivating(true);
      await deleteAccount({ password: deletePassword });
      clearLocalSession({ explicitLogout: true });
      notify.success("Your account has been deactivated.", "settings-deactivate-ok");
      router.replace("/login");
    } catch (err) {
      const msg = notifyApiError(
        err,
        "Unable to deactivate account.",
        "settings-deactivate-error",
      );
      setDeleteError(msg);
    } finally {
      setIsDeactivating(false);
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
          <p className="eyebrow">ACCOUNT &amp; SECURITY</p>
          <h1>Profile &amp; Settings</h1>
          <p className="welcome-description">
            Update your profile, verify your email, manage passwords, and
            control active device sessions.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => void refreshUser({ notifyOnError: true })}
          >
            <RefreshCw size={14} />
            Refresh profile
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
                <span
                  className="status-pill-neutral"
                  style={{ marginTop: 6 }}
                >
                  Role: {user?.role ?? "user"}
                </span>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="modal-form" noValidate>
            {profileError && (
              <div className="form-alert-error" role="alert">
                {profileError}
              </div>
            )}

            <div className="form-field">
              <label htmlFor="settings-name">Full name</label>
              <input
                id="settings-name"
                type="text"
                value={name}
                maxLength={100}
                onChange={(e) => {
                  setName(e.target.value);
                  if (profileError) setProfileError(null);
                }}
                disabled={isSavingProfile}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="settings-email">Email address</label>
              <input
                id="settings-email"
                type="email"
                value={email}
                maxLength={254}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (profileError) setProfileError(null);
                }}
                disabled={isSavingProfile}
                required
              />
              <p className="form-hint">
                Changing your email resets verification status until confirmed.
              </p>
            </div>

            <div className="account-detail-list">
              <div className="account-detail-row">
                <span>Account ID</span>
                <strong className="mono-inline">{user?.id || "—"}</strong>
              </div>
              <div className="account-detail-row">
                <span>Member since</span>
                <strong>
                  {user?.createdAt ? formatDateTime(user.createdAt) : "—"}
                </strong>
              </div>
              <div className="account-detail-row">
                <span>Email verification</span>
                <strong>
                  {user?.emailVerifiedAt ? (
                    <span className="url-status url-status-active">
                      <span className="url-status-dot" aria-hidden="true" />
                      Verified ({formatDateTime(user.emailVerifiedAt)})
                    </span>
                  ) : (
                    <span className="url-status url-status-expired">
                      <span className="url-status-dot" aria-hidden="true" />
                      Not verified
                    </span>
                  )}
                </strong>
              </div>
            </div>

            <div className="page-header-actions">
              <button
                type="submit"
                className="btn-primary btn-sm"
                disabled={isSavingProfile}
              >
                <Save size={14} />
                {isSavingProfile ? "Saving..." : "Save profile"}
              </button>

              {!user?.emailVerifiedAt && (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={handleResendVerification}
                  disabled={isResendingVerification}
                >
                  <MailCheck size={14} />
                  {isResendingVerification
                    ? "Sending..."
                    : "Resend verification email"}
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="content-card">
          <div className="section-heading" style={{ marginBottom: 16 }}>
            <div>
              <p className="eyebrow">SECURITY</p>
              <h2>Change password</h2>
            </div>
            <span className="widget-icon teal">
              <KeyRound size={17} />
            </span>
          </div>

          <form
            onSubmit={handleChangePassword}
            className="modal-form"
            noValidate
          >
            {passwordError && (
              <div className="form-alert-error" role="alert">
                {passwordError}
              </div>
            )}

            <div className="form-field">
              <label htmlFor="current-password">Current password</label>
              <div className="auth-password-wrapper">
                <input
                  id="current-password"
                  type={showCurrentPw ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  disabled={isChangingPassword}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowCurrentPw((v) => !v)}
                  aria-label={
                    showCurrentPw ? "Hide password" : "Show password"
                  }
                >
                  {showCurrentPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="new-password">New password</label>
              <div className="auth-password-wrapper">
                <input
                  id="new-password"
                  type={showNewPw ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={newPassword}
                  maxLength={128}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  disabled={isChangingPassword}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowNewPw((v) => !v)}
                  aria-label={showNewPw ? "Hide password" : "Show password"}
                >
                  {showNewPw ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="confirm-new-password">Confirm new password</label>
              <input
                id="confirm-new-password"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmNewPassword}
                maxLength={128}
                onChange={(e) => {
                  setConfirmNewPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                }}
                disabled={isChangingPassword}
                required
              />
            </div>

            <p className="form-hint">
              Updating your password automatically signs out all other active
              devices while keeping this browser signed in.
            </p>

            <div>
              <button
                type="submit"
                className="btn-primary btn-sm"
                disabled={isChangingPassword}
              >
                <ShieldCheck size={15} />
                {isChangingPassword ? "Updating..." : "Update password"}
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ACTIVE SESSIONS</p>
            <h2>Devices &amp; refresh tokens</h2>
            <p className="welcome-description">
              Manage active HTTP-only refresh sessions associated with your
              account.
            </p>
          </div>

          <div className="page-header-actions">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => void loadSessions()}
              disabled={isLoadingSessions}
            >
              <RefreshCw size={14} />
              Refresh
            </button>

            <button
              type="button"
              className="btn-danger btn-sm"
              onClick={handleLogoutAll}
              disabled={isLoggingOutAll || sessions.length === 0}
            >
              <LogOut size={14} />
              {isLoggingOutAll ? "Signing out..." : "Sign out of all devices"}
            </button>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          {sessionsError && (
            <ErrorBanner
              message={sessionsError}
              onRetry={() => void loadSessions()}
            />
          )}

          {isLoadingSessions && (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton style={{ height: 58, width: "100%" }} />
              <Skeleton style={{ height: 58, width: "100%" }} />
            </div>
          )}

          {!isLoadingSessions && !sessionsError && sessions.length === 0 && (
            <p className="welcome-description">
              No active tracked refresh sessions found. Sign in again to create
              a tracked session.
            </p>
          )}

          {!isLoadingSessions && !sessionsError && sessions.length > 0 && (
            <div className="session-list">
              {sessions.map((session) => (
                <div className="session-item" key={session.id}>
                  <div className="session-info">
                    <span className="widget-icon teal">
                      <Laptop size={16} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <strong>{formatUserAgent(session.userAgent)}</strong>
                        {session.isCurrent && (
                          <span className="url-status url-status-active">
                            <CheckCircle2 size={11} />
                            Current session
                          </span>
                        )}
                      </div>
                      <p className="welcome-description">
                        {session.ipAddress ? `${session.ipAddress} · ` : ""}
                        Last active {formatDateTime(session.lastUsedAt)} ·
                        Expires {formatDateTime(session.expiresAt)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => handleRevokeSession(session.id)}
                    disabled={revokingId === session.id}
                  >
                    {revokingId === session.id ? "Revoking..." : "Revoke"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="content-card danger-zone-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow" style={{ color: "var(--danger)" }}>
              DANGER ZONE
            </p>
            <h2>Deactivate account</h2>
            <p className="welcome-description">
              Deactivating your account disables sign-in immediately, revokes
              all sessions, and deactivates your active shortened URLs.
            </p>
          </div>

          <button
            type="button"
            className="btn-danger btn-sm"
            onClick={() => {
              setDeletePassword("");
              setDeleteError(null);
              setDeactivateOpen(true);
            }}
          >
            <Trash2 size={14} />
            Deactivate account
          </button>
        </div>
      </section>

      <Modal
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        title="Confirm account deactivation"
        subtitle="Enter your password to permanently deactivate this account and all active links."
        size="sm"
        disableClose={isDeactivating}
      >
        <form
          onSubmit={handleDeactivateAccount}
          className="modal-form"
          noValidate
        >
          <div className="delete-warning-box">
            <AlertTriangle size={18} className="delete-warning-icon" />
            <div>
              <p className="delete-warning-title">
                This will disable your FlashURL account
              </p>
              <p className="delete-warning-desc">
                You will be signed out across all devices and your shortened
                links will stop redirecting immediately.
              </p>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="deactivate-password">Confirm password</label>
            <div className="auth-password-wrapper">
              <input
                id="deactivate-password"
                type={showDeletePw ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={deletePassword}
                onChange={(e) => {
                  setDeletePassword(e.target.value);
                  if (deleteError) setDeleteError(null);
                }}
                disabled={isDeactivating}
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowDeletePw((v) => !v)}
                aria-label={showDeletePw ? "Hide password" : "Show password"}
              >
                {showDeletePw ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          {deleteError && (
            <div className="form-alert-error" role="alert">
              {deleteError}
            </div>
          )}

          <div className="modal-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setDeactivateOpen(false)}
              disabled={isDeactivating}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-danger"
              disabled={isDeactivating}
            >
              {isDeactivating ? "Deactivating..." : "Deactivate account"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
