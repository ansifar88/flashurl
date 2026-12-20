"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Link2, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { notify, notifyApiError } from "@/lib/notifications";

function getSafeReturnTo(isAdmin: boolean): string {
  const fallback = isAdmin ? "/admin" : "/dashboard";
  if (typeof window === "undefined") return fallback;
  const params = new URLSearchParams(window.location.search);
  const returnTo = params.get("returnTo");

  return returnTo?.startsWith("/") && !returnTo.startsWith("//")
    ? returnTo
    : fallback;
}

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isAdmin, isLoading } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(getSafeReturnTo(isAdmin));
    }
  }, [isLoading, isAuthenticated, isAdmin, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);

    if (!email.trim() || !password) {
      const msg = "Please enter your email and password.";
      setFormError(msg);
      notify.error(msg, "login-error");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      const msg = "Please enter a valid email address.";
      setFormError(msg);
      notify.error(msg, "login-error");
      return;
    }

    try {
      setIsSubmitting(true);

      const loggedInUser = await login({
        email: email.trim(),
        password,
      });

      router.replace(getSafeReturnTo(loggedInUser.role === "admin"));
    } catch (err) {
      const message = notifyApiError(
        err,
        "Unable to sign in. Please try again.",
        "login-error",
      );
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading || isAuthenticated) {
    return (
      <div className="auth-loading" role="status">
        <Loader2 className="auth-loading-spinner" size={22} />
        <p>Checking your session...</p>
      </div>
    );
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
          <p className="eyebrow">WELCOME BACK</p>
          <h1>Sign in to your account</h1>
          <p>Manage your links, track clicks, and understand your audience.</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          {formError && (
            <div className="form-alert-error" role="alert">
              {formError}
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (formError) setFormError(null);
              }}
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="auth-field">
            <div className="form-label-row">
              <label htmlFor="password">Password</label>
              <Link href="/forgot-password" className="auth-forgot-link">
                Forgot password?
              </Link>
            </div>
            <div className="auth-password-wrapper">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (formError) setFormError(null);
                }}
                required
                disabled={isSubmitting}
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="auth-loading-spinner" />
                Signing in...
              </>
            ) : (
              <>
                Sign in
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <p className="auth-footer">
          Don&apos;t have an account?{" "}
          <Link href="/register">Create an account</Link>
        </p>
      </section>
    </main>
  );
}
