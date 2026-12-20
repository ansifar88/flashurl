"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Link2, Loader2, RotateCcw } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { useAuth } from "@/contexts/auth-context";
import { ApiError } from "@/lib/api/client";
import { createUrl } from "@/services/url.service";
import type { CreateUrlResponse } from "@/types/url";
import {
  buildShortUrl,
  formatDate,
  MAX_URL_LENGTH,
  validateOriginalUrl,
} from "@/lib/utils/url";
import { CopyButton } from "@/components/ui/CopyButton";

export function GuestShortener() {
  const { isAuthenticated } = useAuth();
  const [urlInput, setUrlInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<CreateUrlResponse | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setError(null);

    const validationError = validateOriginalUrl(urlInput);
    if (validationError) {
      setError(validationError);
      notify.error(validationError, "guest-shorten-error");
      return;
    }

    try {
      setIsSubmitting(true);
      const response = await createUrl({
        originalUrl: urlInput.trim(),
      });
      setResult(response.data);
      notify.success("Short link created!", "guest-shorten-success");
    } catch (err) {
      const message = notifyApiError(
        err,
        "Unable to shorten URL right now. Please try again.",
        "guest-shorten-error",
      );
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleReset() {
    setUrlInput("");
    setError(null);
    setResult(null);
  }

  const gatewayUrl = result ? buildShortUrl(result.shortCode) : "";

  return (
    <div className="shortener-card">
      <form onSubmit={handleSubmit} className="shortener-form" noValidate>
        <div className="shortener-input-wrap">
          <Link2 size={17} className="shortener-input-icon" />
          <input
            type="url"
            name="originalUrl"
            aria-label="Long URL to shorten"
            placeholder="Paste a long URL (https://example.com/article)"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (error) setError(null);
            }}
            maxLength={MAX_URL_LENGTH}
            disabled={isSubmitting}
            required
          />
        </div>

        <button
          type="submit"
          className="btn-primary shortener-submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <Loader2 size={16} className="auth-loading-spinner" />
              Shortening...
            </>
          ) : (
            <>
              Shorten URL
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </form>

      <div className="shortener-meta-row">
        <span>
          {isAuthenticated
            ? "Signed in: your link will be saved to your workspace."
            : "Guest links expire after 30 days. "}
          {!isAuthenticated && (
            <Link href="/register">Create a free account</Link>
          )}
          {!isAuthenticated && " for permanent links & analytics."}
        </span>
        <span>HTTP &amp; HTTPS · max {MAX_URL_LENGTH} chars</span>
      </div>

      {error && (
        <div className="shortener-error" role="alert">
          {error}
        </div>
      )}

      {result && (
        <div className="shortener-result" role="status">
          <div className="shortener-result-top">
            <a
              href={gatewayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shortener-result-url"
            >
              {gatewayUrl}
            </a>

            <div className="shortener-result-actions">
              <CopyButton value={gatewayUrl} variant="pill" label="Copy link" />
              <a
                href={gatewayUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary btn-sm"
              >
                <ExternalLink size={14} />
                Test redirect
              </a>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleReset}
              >
                <RotateCcw size={13} />
                New
              </button>
            </div>
          </div>

          <div className="shortener-result-meta">
            <span className="shortener-result-dest" title={result.originalUrl}>
              Destination: {result.originalUrl}
            </span>
            <span>
              Expires:{" "}
              <strong>
                {result.expiresAt ? formatDate(result.expiresAt) : "Never"}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
