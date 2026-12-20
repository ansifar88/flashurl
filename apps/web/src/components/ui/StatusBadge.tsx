import type { UrlStatus } from "@/types/url";

interface StatusBadgeProps {
  status: UrlStatus;
}

const LABELS: Record<UrlStatus, string> = {
  active: "Active",
  expired: "Expired",
  deleted: "Deleted",
};

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className={`url-status url-status-${status}`}>
      <span className="url-status-dot" aria-hidden="true" />
      {LABELS[status]}
    </span>
  );
}
