"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { bulkDeleteUrls } from "@/services/url.service";
import { Modal } from "@/components/ui/Modal";

interface BulkDeleteModalProps {
  shortCodes: string[];
  open: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

export function BulkDeleteModal({
  shortCodes,
  open,
  onClose,
  onDeleted,
}: BulkDeleteModalProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (open) {
      setApiError(null);
      setIsDeleting(false);
    }
  }, [open]);

  async function handleConfirm() {
    if (!open || shortCodes.length === 0 || isDeleting) return;

    setApiError(null);

    try {
      setIsDeleting(true);
      const res = await bulkDeleteUrls(shortCodes);
      notify.success(
        `Deactivated ${res.data.deactivatedCount} ${
          res.data.deactivatedCount === 1 ? "link" : "links"
        }.`,
        "bulk-delete-success",
      );
      onDeleted?.();
      onClose();
    } catch (error) {
      setApiError(
        notifyApiError(
          error,
          "Unable to deactivate selected URLs.",
          "bulk-delete-error",
        ),
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Deactivate ${shortCodes.length} selected ${
        shortCodes.length === 1 ? "URL" : "URLs"
      }`}
      subtitle="Selected links will be soft-deleted and stop redirecting immediately."
      size="sm"
      disableClose={isDeleting}
    >
      <div className="modal-form">
        <div className="delete-warning-box">
          <AlertTriangle size={18} className="delete-warning-icon" />
          <div>
            <p className="delete-warning-title">
              Deactivate {shortCodes.length} selected{" "}
              {shortCodes.length === 1 ? "link" : "links"}?
            </p>
            <p className="delete-warning-desc">
              Historical analytics are preserved and you can restore any
              deactivated link later from the Deleted status filter.
            </p>
          </div>
        </div>

        <div className="delete-target-card">
          <span className="eyebrow">SELECTED SHORT CODES</span>
          <p className="mono-inline">{shortCodes.join(", ")}</p>
        </div>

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
            onClick={handleConfirm}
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
                Deactivate selected
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
