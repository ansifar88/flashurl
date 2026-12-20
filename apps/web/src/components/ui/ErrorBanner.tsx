import { AlertCircle, RefreshCw } from "lucide-react";

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  return (
    <div className="url-error-state" role="alert">
      <div className="error-banner-content">
        <AlertCircle size={17} aria-hidden="true" />
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="error-retry-btn">
          <RefreshCw size={14} />
          Try again
        </button>
      )}
    </div>
  );
}
