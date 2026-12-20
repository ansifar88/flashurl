"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Link2, Loader2 } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";
import { resetPassword } from "@/services/auth.service";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromQuery = searchParams.get("token") ?? "";

  const [token, setToken] = useState(tokenFromQuery);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);

    if (!token.trim() || token.trim().length < 16) {
      const msg = "A valid password reset token is required.";
      setFormError(msg);
      notify.error(msg, "reset-pw-error");
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      const msg = "New password must be between 8 and 128 characters.";
      setFormError(msg);
      notify.error(msg, "reset-pw-error");
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match.";
      setFormError(msg);
      notify.error(msg, "reset-pw-error");
      return;
    }

    try {
      setIsSubmitting(true);
      await resetPassword({
        token: token.trim(),
        newPassword,
      });

      notify.success("Password reset successfully. Please sign in.");
      router.replace("/login");
    } catch (err) {
      const message = notifyApiError(
        err,
        "Unable to reset password. The link may have expired.",
        "reset-pw-error",
      );
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link href="/" className="auth-brand">
          <span className="auth-brand-icon">
            <Link2 size={20} />
          </span>
          <span>FlashURL</span>
        </Link>

        <div className="auth-heading">
          <p className="eyebrow">PASSWORD RECOVERY</p>
          <h1>Choose a new password</h1>
          <p>
            Set a strong password to regain access and sign out any prior
            sessions.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          {formError && (
            <div className="form-alert-error" role="alert">
              {formError}
            </div>
          )}

          {!tokenFromQuery && (
            <div className="auth-field">
              <label htmlFor="reset-token">Reset token</label>
              <input
                id="reset-token"
                type="text"
                placeholder="Paste your reset token"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  if (formError) setFormError(null);
                }}
                disabled={isSubmitting}
                required
              />
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="reset-new-password">New password</label>
            <div className="auth-password-wrapper">
              <input
                id="reset-new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={newPassword}
                maxLength={128}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (formError) setFormError(null);
                }}
                disabled={isSubmitting}
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="reset-confirm-password">Confirm new password</label>
            <div className="auth-password-wrapper">
              <input
                id="reset-confirm-password"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Confirm your new password"
                value={confirmPassword}
                maxLength={128}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (formError) setFormError(null);
                }}
                disabled={isSubmitting}
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Hide password" : "Show password"}
              >
                {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="auth-loading-spinner" />
                Resetting password...
              </>
            ) : (
              <>
                Reset password
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <p className="auth-footer">
          Back to <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="auth-loading" role="status">
          <Loader2 className="auth-loading-spinner" size={22} />
          <p>Loading password reset...</p>
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
