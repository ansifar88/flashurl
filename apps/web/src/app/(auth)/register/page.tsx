"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Link2, Loader2 } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";
import { useAuth } from "@/contexts/auth-context";
import { register } from "@/services/auth.service";

export default function RegisterPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isLoading, isAuthenticated, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedEmail || !password || !confirmPassword) {
      const msg = "Please complete all fields.";
      setFormError(msg);
      notify.error(msg, "register-error");
      return;
    }

    if (trimmedName.length > 100) {
      const msg = "Name must not exceed 100 characters.";
      setFormError(msg);
      notify.error(msg, "register-error");
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) ||
      trimmedEmail.length > 254
    ) {
      const msg = "Please enter a valid email address.";
      setFormError(msg);
      notify.error(msg, "register-error");
      return;
    }

    if (password.length < 8) {
      const msg = "Password must contain at least 8 characters.";
      setFormError(msg);
      notify.error(msg, "register-error");
      return;
    }

    if (password.length > 128) {
      const msg = "Password must not exceed 128 characters.";
      setFormError(msg);
      notify.error(msg, "register-error");
      return;
    }

    if (password !== confirmPassword) {
      const msg = "Passwords do not match.";
      setFormError(msg);
      notify.error(msg, "register-error");
      return;
    }

    try {
      setIsSubmitting(true);

      await register({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });

      notify.success("Account created successfully. Please sign in.");
      router.replace("/login");
    } catch (err) {
      const message = notifyApiError(
        err,
        "Unable to create your account. Please try again.",
        "register-error",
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
          <p className="eyebrow">GET STARTED</p>
          <h1>Create your account</h1>
          <p>
            Start shortening links and understanding your audience with
            FlashURL.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          {formError && (
            <div className="form-alert-error" role="alert">
              {formError}
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="name">Full name</label>
            <input
              id="name"
              type="text"
              name="name"
              autoComplete="name"
              placeholder="Your name"
              value={name}
              maxLength={100}
              onChange={(event) => {
                setName(event.target.value);
                if (formError) setFormError(null);
              }}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              maxLength={254}
              onChange={(event) => {
                setEmail(event.target.value);
                if (formError) setFormError(null);
              }}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="password">Password</label>

            <div className="auth-password-wrapper">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                maxLength={128}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (formError) setFormError(null);
                }}
                disabled={isSubmitting}
                required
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

          <div className="auth-field">
            <label htmlFor="confirmPassword">Confirm password</label>

            <div className="auth-password-wrapper">
              <input
                id="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                name="confirmPassword"
                autoComplete="new-password"
                placeholder="Confirm your password"
                value={confirmPassword}
                maxLength={128}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (formError) setFormError(null);
                }}
                disabled={isSubmitting}
                required
              />

              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowConfirmPassword((value) => !value)}
                aria-label={
                  showConfirmPassword ? "Hide password" : "Show password"
                }
              >
                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="auth-loading-spinner" />
                Creating account...
              </>
            ) : (
              <>
                Create account
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
