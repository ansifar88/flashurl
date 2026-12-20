"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { deleteUrl } from "@/services/url.service";
import type { UrlInventoryItem } from "@/types/url";
import { buildShortUrl } from "@/lib/utils/url";
import { Modal } from "@/components/ui/Modal";

interface DeleteUrlModalProps {
  url: UrlInventoryItem | null;
  onClose: () => void;
  onDeleted?: () => void;
}

export function DeleteUrlModal({
  url,
  onClose,
  onDeleted,
}: DeleteUrlModalProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (url) {
      setApiError(null);
      setIsDeleting(false);
    }
  }, [url]);

  async function handleConfirmDelete() {
    if (!url || isDeleting) return;

    setApiError(null);

    try {
      setIsDeleting(true);
      await deleteUrl(url.shortCode);
      notify.success(`Link ${url.shortCode} deactivated.`, "delete-url-success");
      onDeleted?.();
      onClose();
    } catch (error) {
      const message = notifyApiError(
        error,
        "Unable to deactivate link. Please try again.",
        "delete-url-error",
      );
      setApiError(message);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Modal
      open={Boolean(url)}
      onClose={onClose}
      title="Deactivate short URL"
      subtitle="This action soft-deletes the link and stops redirects immediately."
      size="sm"
      disableClose={isDeleting}
    >
      <div className="modal-form">
        <div className="delete-warning-box">
          <AlertTriangle size={18} className="delete-warning-icon" />
          <div>
            <p className="delete-warning-title">
              Are you sure you want to deactivate{" "}
              <strong>{url?.shortCode}</strong>?
            </p>
            <p className="delete-warning-desc">
              Visitors opening{" "}
              <span className="mono-inline">
                {url ? buildShortUrl(url.shortCode) : ""}
              </span>{" "}
              will no longer be redirected. The record remains visible under the
              Deleted status filter and retains its historical analytics.
            </p>
          </div>
        </div>

        {url && (
          <div className="delete-target-card">
            <span className="eyebrow">DESTINATION URL</span>
            <p title={url.originalUrl}>{url.originalUrl}</p>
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
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 size={16} className="auth-loading-spinner" />
                Deactivating...
              </>
            ) : (
              <>
                <Trash2 size={16} />
                Deactivate link
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
