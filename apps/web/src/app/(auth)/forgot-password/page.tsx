"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Link2, Loader2 } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";
import { forgotPassword } from "@/services/auth.service";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    const trimmed = email.trim();

    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      const msg = "Please enter a valid email address.";
      setFormError(msg);
      notify.error(msg, "forgot-pw-error");
      return;
    }

    try {
      setIsSubmitting(true);
      await forgotPassword({ email: trimmed });
      setSubmitted(true);
      notify.success("Check your email for password reset instructions.");
    } catch (err) {
      const message = notifyApiError(
        err,
        "Unable to request password reset right now.",
        "forgot-pw-error",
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
          <h1>Forgot your password?</h1>
          <p>
            Enter your account email address and we&apos;ll send a reset link if
            an account matches.
          </p>
        </div>

        {submitted ? (
          <div className="modal-result">
            <div className="info-notice-banner" role="status">
              <CheckCircle2 size={18} />
              <span>
                If an account exists for <strong>{email.trim()}</strong>, a
                password reset link has been sent. The link expires in 1 hour.
              </span>
            </div>

            <Link href="/login" className="auth-submit">
              <ArrowLeft size={16} />
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            {formError && (
              <div className="form-alert-error" role="alert">
                {formError}
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="forgot-email">Email address</label>
              <input
                id="forgot-email"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (formError) setFormError(null);
                }}
                disabled={isSubmitting}
                required
              />
            </div>

            <button
              type="submit"
              className="auth-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="auth-loading-spinner" />
                  Sending link...
                </>
              ) : (
                <>
                  Send reset link
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        )}

        <p className="auth-footer">
          Remembered your password? <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
