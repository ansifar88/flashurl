"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Link2,
  Loader2,
} from "lucide-react";

import { useAuth } from "@/contexts/auth-context";
import { notify, notifyApiError } from "@/lib/notifications";
import { verifyEmail } from "@/services/auth.service";

type VerifyState = "idle" | "verifying" | "verified" | "error";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const { isAuthenticated, refreshUser } = useAuth();

  const [state, setState] = useState<VerifyState>(
    token ? "verifying" : "error",
  );
  const [message, setMessage] = useState<string>(
    token
      ? "Verifying your email address..."
      : "No verification token was found in the link.",
  );

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("No verification token was found in the link.");
      return;
    }

    let active = true;

    async function runVerification() {
      setState("verifying");
      try {
        await verifyEmail({ token });
        if (!active) return;

        setState("verified");
        setMessage("Your email address has been verified successfully.");
        notify.success(
          "Your email address has been verified.",
          "verify-email-success",
        );
        if (isAuthenticated) {
          await refreshUser();
        }
      } catch (err) {
        if (!active) return;
        setState("error");
        setMessage(
          notifyApiError(
            err,
            "Verification link is invalid or has expired.",
            "verify-email-error",
          ),
        );
      }
    }

    void runVerification();
    return () => {
      active = false;
    };
  }, [token, isAuthenticated, refreshUser]);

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
          <p className="eyebrow">EMAIL VERIFICATION</p>
          <h1>
            {state === "verified"
              ? "Email verified"
              : state === "error"
                ? "Verification failed"
                : "Verifying email"}
          </h1>
        </div>

        <div className="verify-status-card" role="status">
          {state === "verifying" && (
            <div className="info-notice-banner">
              <Loader2 size={18} className="auth-loading-spinner" />
              <span>{message}</span>
            </div>
          )}

          {state === "verified" && (
            <div className="info-notice-banner">
              <CheckCircle2 size={18} />
              <span>{message}</span>
            </div>
          )}

          {state === "error" && (
            <div className="form-alert-error" role="alert">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <AlertCircle size={17} />
                <span>{message}</span>
              </div>
            </div>
          )}

          <div style={{ marginTop: 18 }}>
            <Link
              href={isAuthenticated ? "/settings" : "/login"}
              className="auth-submit"
            >
              {isAuthenticated ? "Return to account settings" : "Sign in"}
              <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="auth-loading" role="status">
          <Loader2 className="auth-loading-spinner" size={22} />
          <p>Verifying email...</p>
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
