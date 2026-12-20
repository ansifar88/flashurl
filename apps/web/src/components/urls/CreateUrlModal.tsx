"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  Sparkles,
} from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { checkAliasAvailability, createUrl } from "@/services/url.service";
import type { CreateUrlResponse } from "@/types/url";
import {
  appendUtmParams,
  buildShortUrl,
  formatDateTime,
  getMinLocalDateTime,
  MAX_URL_LENGTH,
  validateCustomAlias,
  validateFutureDateTimeInput,
  validateOriginalUrl,
} from "@/lib/utils/url";
import { Modal } from "@/components/ui/Modal";
import { CopyButton } from "@/components/ui/CopyButton";

interface CreateUrlModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (url: CreateUrlResponse) => void;
}

type AliasCheckState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available" }
  | { status: "unavailable"; message: string };

export function CreateUrlModal({
  open,
  onClose,
  onCreated,
}: CreateUrlModalProps) {
  const [originalUrl, setOriginalUrl] = useState("");
  const [customAlias, setCustomAlias] = useState("");
  const [expiresAtInput, setExpiresAtInput] = useState("");

  const [showUtm, setShowUtm] = useState(false);
  const [utmSource, setUtmSource] = useState("");
  const [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");

  const [aliasCheck, setAliasCheck] = useState<AliasCheckState>({
    status: "idle",
  });
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdResult, setCreatedResult] =
    useState<CreateUrlResponse | null>(null);

  useEffect(() => {
    if (!open) {
      setOriginalUrl("");
      setCustomAlias("");
      setExpiresAtInput("");
      setShowUtm(false);
      setUtmSource("");
      setUtmMedium("");
      setUtmCampaign("");
      setAliasCheck({ status: "idle" });
      setFieldError(null);
      setApiError(null);
      setIsSubmitting(false);
      setCreatedResult(null);
    }
  }, [open]);

  useEffect(() => {
    const trimmed = customAlias.trim();
    if (!trimmed) {
      setAliasCheck({ status: "idle" });
      return;
    }

    const clientError = validateCustomAlias(trimmed);
    if (clientError) {
      setAliasCheck({ status: "unavailable", message: clientError });
      return;
    }

    const controller = new AbortController();
    setAliasCheck({ status: "checking" });

    const timer = window.setTimeout(async () => {
      try {
        const res = await checkAliasAvailability(trimmed, controller.signal);
        if (controller.signal.aborted) return;

        if (res.data.available) {
          setAliasCheck({ status: "available" });
        } else {
          const reasonMessage =
            res.data.reason === "reserved"
              ? "This alias is reserved."
              : res.data.reason === "taken"
                ? "This alias is already in use."
                : "Invalid alias format.";
          setAliasCheck({ status: "unavailable", message: reasonMessage });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setAliasCheck({ status: "idle" });
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [customAlias]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFieldError(null);
    setApiError(null);

    const baseError = validateOriginalUrl(originalUrl);
    if (baseError) {
      setFieldError(baseError);
      notify.error(baseError, "create-url-error");
      return;
    }

    const finalUrl = appendUtmParams(originalUrl, {
      source: utmSource,
      medium: utmMedium,
      campaign: utmCampaign,
    });

    const finalError = validateOriginalUrl(finalUrl);
    if (finalError) {
      setFieldError(finalError);
      notify.error(finalError, "create-url-error");
      return;
    }

    const trimmedAlias = customAlias.trim();
    if (trimmedAlias) {
      const aliasError = validateCustomAlias(trimmedAlias);
      if (aliasError) {
        setFieldError(aliasError);
        notify.error(aliasError, "create-url-error");
        return;
      }
      if (aliasCheck.status === "unavailable") {
        setFieldError(aliasCheck.message);
        notify.error(aliasCheck.message, "create-url-error");
        return;
      }
    }

    let expiresAtIso: string | null = null;
    if (expiresAtInput.trim()) {
      const expiryCheck = validateFutureDateTimeInput(expiresAtInput);
      if (typeof expiryCheck.error === "string") {
        setFieldError(expiryCheck.error);
        notify.error(expiryCheck.error, "create-url-error");
        return;
      }
      expiresAtIso = expiryCheck.iso;
    }

    try {
      setIsSubmitting(true);

      const response = await createUrl({
        originalUrl: finalUrl,
        expiresAt: expiresAtIso,
        customAlias: trimmedAlias || null,
      });

      setCreatedResult(response.data);
      notify.success("Short URL created successfully.", "create-url-success");
      onCreated?.(response.data);
    } catch (error) {
      const message = notifyApiError(
        error,
        "Unable to create short URL. Please try again.",
        "create-url-error",
      );
      setApiError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleCreateAnother() {
    setOriginalUrl("");
    setCustomAlias("");
    setExpiresAtInput("");
    setShowUtm(false);
    setUtmSource("");
    setUtmMedium("");
    setUtmCampaign("");
    setAliasCheck({ status: "idle" });
    setFieldError(null);
    setApiError(null);
    setCreatedResult(null);
  }

  const gatewayShortUrl = createdResult
    ? buildShortUrl(createdResult.shortCode)
    : "";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={createdResult ? "Short URL ready" : "Create short URL"}
      subtitle={
        createdResult
          ? "Your link is live and ready to share."
          : "Enter a destination URL, optional custom alias, and expiration date."
      }
      disableClose={isSubmitting}
    >
      {createdResult ? (
        <div className="modal-result">
          <div className="modal-result-banner">
            <CheckCircle2 size={20} className="result-success-icon" />
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <strong>{createdResult.shortCode}</strong>
                {createdResult.customAlias && (
                  <span className="url-custom-badge">Custom</span>
                )}
              </div>
              <p>Redirects to {createdResult.originalUrl}</p>
            </div>
          </div>

          <div className="modal-result-url-box">
            <a
              href={gatewayShortUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="modal-result-link"
            >
              {gatewayShortUrl}
            </a>

            <div className="modal-result-actions">
              <CopyButton value={gatewayShortUrl} variant="pill" label="Copy" />
              <a
                href={gatewayShortUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary btn-sm"
              >
                <ExternalLink size={14} />
                Open
              </a>
            </div>
          </div>

          <p className="modal-meta-note">
            Expires:{" "}
            <strong>
              {createdResult.expiresAt
                ? formatDateTime(createdResult.expiresAt)
                : "Never"}
            </strong>
          </p>

          <div className="modal-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={handleCreateAnother}
            >
              <Plus size={15} />
              Create another
            </button>
            <button type="button" className="btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          {apiError && (
            <div className="form-alert-error" role="alert">
              {apiError}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="create-original-url">Destination URL</label>
            <div className="input-with-icon">
              <Link2 size={16} className="input-leading-icon" />
              <input
                id="create-original-url"
                type="url"
                placeholder="https://example.com/your-long-destination"
                value={originalUrl}
                onChange={(e) => {
                  setOriginalUrl(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                maxLength={MAX_URL_LENGTH}
                disabled={isSubmitting}
                autoFocus
                required
              />
            </div>
            <p className="form-hint">
              HTTP or HTTPS only · private/localhost addresses are blocked.
            </p>
          </div>

          <div className="form-field">
            <div className="form-label-row">
              <label htmlFor="create-custom-alias">
                Custom alias <span className="optional-tag">(optional)</span>
              </label>
              {aliasCheck.status === "checking" && (
                <span className="alias-status alias-checking">Checking...</span>
              )}
              {aliasCheck.status === "available" && (
                <span className="alias-status alias-available">Available</span>
              )}
              {aliasCheck.status === "unavailable" && (
                <span className="alias-status alias-unavailable">
                  Unavailable
                </span>
              )}
            </div>
            <div className="input-with-icon">
              <Sparkles size={15} className="input-leading-icon" />
              <input
                id="create-custom-alias"
                type="text"
                placeholder="e.g. spring-launch"
                value={customAlias}
                maxLength={16}
                onChange={(e) => {
                  setCustomAlias(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                disabled={isSubmitting}
              />
            </div>
            <p
              className="form-hint"
              style={
                aliasCheck.status === "unavailable"
                  ? { color: "var(--danger-dark)" }
                  : undefined
              }
            >
              {aliasCheck.status === "unavailable"
                ? aliasCheck.message
                : "3–16 characters (letters, numbers, -, _). Leave blank to auto-generate."}
            </p>
          </div>

          <div className="form-field">
            <div className="form-label-row">
              <label htmlFor="create-expires-at">
                Expiration date <span className="optional-tag">(optional)</span>
              </label>
              {expiresAtInput && (
                <button
                  type="button"
                  className="inline-clear-btn"
                  onClick={() => setExpiresAtInput("")}
                  disabled={isSubmitting}
                >
                  Clear
                </button>
              )}
            </div>
            <input
              id="create-expires-at"
              type="datetime-local"
              value={expiresAtInput}
              min={getMinLocalDateTime()}
              onChange={(e) => {
                setExpiresAtInput(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              disabled={isSubmitting}
            />
          </div>

          <div className="utm-accordion">
            <button
              type="button"
              className="utm-toggle-btn"
              onClick={() => setShowUtm((v) => !v)}
              aria-expanded={showUtm}
            >
              <span>UTM campaign parameters (optional)</span>
              {showUtm ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {showUtm && (
              <div className="utm-fields-grid">
                <div className="form-field">
                  <label htmlFor="utm-source">utm_source</label>
                  <input
                    id="utm-source"
                    type="text"
                    placeholder="newsletter"
                    value={utmSource}
                    onChange={(e) => setUtmSource(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="utm-medium">utm_medium</label>
                  <input
                    id="utm-medium"
                    type="text"
                    placeholder="email"
                    value={utmMedium}
                    onChange={(e) => setUtmMedium(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="utm-campaign">utm_campaign</label>
                  <input
                    id="utm-campaign"
                    type="text"
                    placeholder="q4_launch"
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            )}
          </div>

          {fieldError && (
            <div className="form-alert-error" role="alert">
              {fieldError}
            </div>
          )}

          <div className="modal-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="auth-loading-spinner" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus size={16} />
                  Create short URL
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
