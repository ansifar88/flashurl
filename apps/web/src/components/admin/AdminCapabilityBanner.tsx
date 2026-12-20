"use client";

import { RefreshCw, ServerCog } from "lucide-react";

import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { getUserFacingErrorMessage } from "@/lib/notifications";
import { isMissingBackendEndpoint } from "@/services/admin.service";

interface AdminCapabilityBannerProps {
  error: unknown;
  endpoint: string;
  featureName: string;
  onRetry?: () => void;
}

export function AdminCapabilityBanner({
  error,
  endpoint,
  featureName,
  onRetry,
}: AdminCapabilityBannerProps) {
  if (isMissingBackendEndpoint(error)) {
    return (
      <div className="admin-capability-notice" role="status">
        <div className="admin-capability-body">
          <span className="admin-capability-icon" aria-hidden="true">
            <ServerCog size={18} />
          </span>
          <div>
            <strong>{featureName} requires backend API support</strong>
            <p>
              The API Gateway returned 404 for <code>{endpoint}</code>. This
              backend endpoint is not implemented yet; no simulated or hardcoded
              data is displayed.
            </p>
          </div>
        </div>

        {onRetry && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={onRetry}
          >
            <RefreshCw size={14} />
            Recheck endpoint
          </button>
        )}
      </div>
    );
  }

  const message = getUserFacingErrorMessage(
    error,
    `Unable to load ${featureName.toLowerCase()}.`,
  );

  return <ErrorBanner message={message} onRetry={onRetry} />;
}
