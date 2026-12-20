"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Info, Loader2, Save } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { updateUrl } from "@/services/url.service";
import type { UpdateUrlPayload, UrlInventoryItem } from "@/types/url";
import {
  getMinLocalDateTime,
  MAX_URL_LENGTH,
  toLocalDateTimeInput,
  validateFutureDateTimeInput,
  validateOriginalUrl,
} from "@/lib/utils/url";
import { Modal } from "@/components/ui/Modal";

interface EditUrlModalProps {
  url: UrlInventoryItem | null;
  onClose: () => void;
  onUpdated?: () => void;
}

export function EditUrlModal({ url, onClose, onUpdated }: EditUrlModalProps) {
  const [originalUrl, setOriginalUrl] = useState("");
  const [expiresAtInput, setExpiresAtInput] = useState("");
  const [removeExpiry, setRemoveExpiry] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isExpired = url?.status === "expired";

  useEffect(() => {
    if (url) {
      setOriginalUrl(url.originalUrl);
      setExpiresAtInput(
        url.status === "expired" ? "" : toLocalDateTimeInput(url.expiresAt),
      );
      setRemoveExpiry(false);
      setFieldError(null);
      setApiError(null);
      setIsSubmitting(false);
    }
  }, [url]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!url || isSubmitting) return;

    setFieldError(null);
    setApiError(null);

    const trimmedUrl = originalUrl.trim();
    const urlError = validateOriginalUrl(trimmedUrl);
    if (urlError) {
      setFieldError(urlError);
      notify.error(urlError, "edit-url-error");
      return;
    }

    const payload: UpdateUrlPayload = {};
    if (trimmedUrl !== url.originalUrl) {
      payload.originalUrl = trimmedUrl;
    }

    if (removeExpiry) {
      if (url.expiresAt !== null) {
        payload.expiresAt = null;
      }
    } else if (expiresAtInput.trim()) {
      const initialLocal = toLocalDateTimeInput(url.expiresAt);
      if (expiresAtInput !== initialLocal || isExpired) {
        const expiryCheck = validateFutureDateTimeInput(expiresAtInput);
        if (typeof expiryCheck.error === "string") {
          setFieldError(expiryCheck.error);
          notify.error(expiryCheck.error, "edit-url-error");
          return;
        }
        payload.expiresAt = expiryCheck.iso;
      }
    } else if (url.expiresAt !== null && !isExpired) {
      payload.expiresAt = null;
    }

    if (isExpired && payload.expiresAt === undefined) {
      const msg =
        "To renew an expired link, select a new future expiration date or check 'Remove expiration date'.";
      setFieldError(msg);
      notify.error(msg, "edit-url-error");
      return;
    }

    if (payload.originalUrl === undefined && payload.expiresAt === undefined) {
      const msg = "No changes detected. Update the URL or expiration date.";
      setFieldError(msg);
      notify.error(msg, "edit-url-error");
      return;
    }

    try {
      setIsSubmitting(true);
      await updateUrl(url.shortCode, payload);
      notify.success(
        isExpired
          ? "Link renewed and updated successfully."
          : "URL updated successfully.",
        "edit-url-success",
      );
      onUpdated?.();
      onClose();
    } catch (error) {
      const message = notifyApiError(
        error,
        "Unable to update URL. Please try again.",
        "edit-url-error",
      );
      setApiError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(url)}
      onClose={onClose}
      title={
        url
          ? isExpired
            ? `Renew & edit ${url.shortCode}`
            : `Edit ${url.shortCode}`
          : "Edit URL"
      }
      subtitle={
        isExpired
          ? "Renew this expired link by setting a new expiration date or removing expiration."
          : "Update the destination URL or change when this link expires."
      }
      disableClose={isSubmitting}
    >
      <form onSubmit={handleSubmit} className="modal-form" noValidate>
        {isExpired && (
          <div className="info-notice-banner" role="status">
            <Info size={16} />
            <span>
              This link expired previously. Choose a future date or remove the
              expiration date below to make it active again.
            </span>
          </div>
        )}

        {apiError && (
          <div className="form-alert-error" role="alert">
            {apiError}
          </div>
        )}

        <div className="form-field">
          <label htmlFor="edit-original-url">Destination URL</label>
          <input
            id="edit-original-url"
            type="url"
            value={originalUrl}
            onChange={(e) => {
              setOriginalUrl(e.target.value);
              if (fieldError) setFieldError(null);
            }}
            maxLength={MAX_URL_LENGTH}
            disabled={isSubmitting}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="edit-expires-at">Expiration date</label>
          <input
            id="edit-expires-at"
            type="datetime-local"
            value={removeExpiry ? "" : expiresAtInput}
            min={getMinLocalDateTime()}
            onChange={(e) => {
              setRemoveExpiry(false);
              setExpiresAtInput(e.target.value);
              if (fieldError) setFieldError(null);
            }}
            disabled={isSubmitting || removeExpiry}
          />

          {url?.expiresAt && (
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={removeExpiry}
                onChange={(e) => {
                  setRemoveExpiry(e.target.checked);
                  if (fieldError) setFieldError(null);
                }}
                disabled={isSubmitting}
              />
              <span>Remove expiration date (never expire)</span>
            </label>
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
                Saving...
              </>
            ) : (
              <>
                <Save size={16} />
                {isExpired ? "Renew & save" : "Save changes"}
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
