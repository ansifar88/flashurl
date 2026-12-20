"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { restoreUrl } from "@/services/url.service";
import type { UrlInventoryItem } from "@/types/url";
import {
  buildShortUrl,
  getMinLocalDateTime,
  validateFutureDateTimeInput,
} from "@/lib/utils/url";
import { Modal } from "@/components/ui/Modal";

interface RestoreUrlModalProps {
  url: UrlInventoryItem | null;
  onClose: () => void;
  onRestored?: () => void;
}

export function RestoreUrlModal({
  url,
  onClose,
  onRestored,
}: RestoreUrlModalProps) {
  const [expiresAtInput, setExpiresAtInput] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (url) {
      setExpiresAtInput("");
      setFieldError(null);
      setApiError(null);
      setIsRestoring(false);
    }
  }, [url]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!url || isRestoring) return;

    setFieldError(null);
    setApiError(null);

    let expiresAtIso: string | null | undefined = undefined;
    if (expiresAtInput.trim()) {
      const check = validateFutureDateTimeInput(expiresAtInput);
      if (typeof check.error === "string") {
        setFieldError(check.error);
        notify.error(check.error, "restore-url-error");
        return;
      }
      expiresAtIso = check.iso;
    }

    try {
      setIsRestoring(true);
      await restoreUrl(
        url.shortCode,
        expiresAtIso !== undefined ? { expiresAt: expiresAtIso } : {},
      );
      notify.success(
        `Link ${url.shortCode} restored and active.`,
        "restore-url-success",
      );
      onRestored?.();
      onClose();
    } catch (error) {
      const message = notifyApiError(
        error,
        "Unable to restore link. Please try again.",
        "restore-url-error",
      );
      setApiError(message);
    } finally {
      setIsRestoring(false);
    }
  }

  return (
    <Modal
      open={Boolean(url)}
      onClose={onClose}
      title={url ? `Restore ${url.shortCode}` : "Restore URL"}
      subtitle="Reactivate this deactivated link so redirects work again."
      size="sm"
      disableClose={isRestoring}
    >
      <form onSubmit={handleSubmit} className="modal-form" noValidate>
        {url && (
          <div className="delete-target-card">
            <span className="eyebrow">LINK TO RESTORE</span>
            <p className="mono-inline" style={{ fontWeight: 600 }}>
              {buildShortUrl(url.shortCode)}
            </p>
            <p style={{ color: "var(--text-secondary)" }}>{url.originalUrl}</p>
          </div>
        )}

        <div className="form-field">
          <div className="form-label-row">
            <label htmlFor="restore-expires-at">
              New expiration date <span className="optional-tag">(optional)</span>
            </label>
            {expiresAtInput && (
              <button
                type="button"
                className="inline-clear-btn"
                onClick={() => setExpiresAtInput("")}
                disabled={isRestoring}
              >
                Clear
              </button>
            )}
          </div>
          <input
            id="restore-expires-at"
            type="datetime-local"
            value={expiresAtInput}
            min={getMinLocalDateTime()}
            onChange={(e) => {
              setExpiresAtInput(e.target.value);
              if (fieldError) setFieldError(null);
            }}
            disabled={isRestoring}
          />
          <p className="form-hint">
            Leave blank to keep the link active without a new expiration date.
          </p>
        </div>

        {fieldError && (
          <div className="form-alert-error" role="alert">
            {fieldError}
          </div>
        )}

        {apiError && (
          <div className="form-alert-error" role="alert">
            {apiError}
          </div>
        )}

        <div className="modal-footer-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={isRestoring}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={isRestoring}
          >
            {isRestoring ? (
              <>
                <Loader2 size={16} className="auth-loading-spinner" />
                Restoring...
              </>
            ) : (
              <>
                <RotateCcw size={16} />
                Restore link
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
