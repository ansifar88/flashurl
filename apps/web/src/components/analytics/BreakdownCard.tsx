import type { ReactNode } from "react";
import { formatNumber } from "@/lib/utils/url";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";

export interface BreakdownItem {
  label: string;
  clicks: number;
}

interface BreakdownCardProps {
  eyebrow: string;
  title: string;
  icon: ReactNode;
  items: BreakdownItem[];
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function BreakdownCard({
  eyebrow,
  title,
  icon,
  items,
  isLoading = false,
  emptyTitle = "No data yet",
  emptyDescription = "Breakdown metrics will appear once clicks are recorded.",
}: BreakdownCardProps) {
  const total = items.reduce((sum, item) => sum + item.clicks, 0);

  return (
    <div className="content-card breakdown-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
        <span className="period-label">
          {isLoading ? "..." : `${formatNumber(total)} clicks`}
        </span>
      </div>

      {isLoading ? (
        <div className="breakdown-list">
          <Skeleton style={{ height: 32, width: "100%" }} />
          <Skeleton style={{ height: 32, width: "100%" }} />
          <Skeleton style={{ height: 32, width: "100%" }} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={icon}
          title={emptyTitle}
          description={emptyDescription}
        />
      ) : (
        <div className="breakdown-list">
          {items.slice(0, 8).map((item) => {
            const pct = total > 0 ? Math.round((item.clicks / total) * 100) : 0;
            return (
              <div className="health-row" key={item.label}>
                <div className="health-row-meta">
                  <span style={{ overflowWrap: "anywhere" }}>{item.label}</span>
                  <strong>
                    {formatNumber(item.clicks)} ({pct}%)
                  </strong>
                </div>
                <div className="health-track">
                  <div
                    className="health-fill health-fill-active"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
