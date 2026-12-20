"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Link2,
  MousePointerClick,
  Plus,
  TrendingUp,
} from "lucide-react";

import { useDashboard } from "@/contexts/dashboard-context";
import { notifyApiError } from "@/lib/notifications";
import {
  getAnalyticsOverview,
  getUserTraffic,
} from "@/services/analytics.service";
import {
  formatDateYYYYMMDD,
  formatNumber,
  getBrowserTimezone,
} from "@/lib/utils/url";
import { Skeleton } from "@/components/ui/Skeleton";

export function RightSidebar() {
  const { mutationVersion, openCreateModal } = useDashboard();
  const [todayClicks, setTodayClicks] = useState<number | null>(null);
  const [activeUrls, setActiveUrls] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timeZone = getBrowserTimezone();
    const today = formatDateYYYYMMDD(new Date(), timeZone);

    async function loadSummary() {
      setIsLoading(true);
      setHasError(false);

      try {
        const [trafficRes, overviewRes] = await Promise.all([
          getUserTraffic(
            { from: today, to: today, timezone: timeZone },
            controller.signal,
          ),
          getAnalyticsOverview({ timezone: timeZone }, controller.signal),
        ]);

        if (controller.signal.aborted) return;

        setTodayClicks(trafficRes.data[0]?.clicks ?? 0);
        setActiveUrls(overviewRes.data.activeUrls);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setHasError(true);
          notifyApiError(
            error,
            "Unable to load live click summary.",
            "right-sidebar-error",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadSummary();

    return () => controller.abort();
  }, [mutationVersion]);

  return (
    <aside className="right-sidebar" aria-label="Workspace summary">
      <section className="widget-card">
        <div className="widget-heading">
          <div>
            <p className="eyebrow">TODAY&apos;S ACTIVITY</p>
            <h3>Live clicks</h3>
          </div>
          <span className="widget-icon teal">
            <MousePointerClick size={16} />
          </span>
        </div>

        <div className="widget-metric">
          {isLoading ? (
            <Skeleton style={{ height: 32, width: 80 }} />
          ) : (
            <strong>
              {hasError || todayClicks === null
                ? "—"
                : formatNumber(todayClicks)}
            </strong>
          )}
          <span>
            {hasError
              ? "Analytics temporarily unavailable"
              : "Clicks recorded today"}
          </span>
        </div>

        <div className="widget-footer">
          <span>
            {isLoading
              ? "Loading active links..."
              : hasError || activeUrls === null
                ? "Check analytics page"
                : `${formatNumber(activeUrls)} active links`}
          </span>
          <TrendingUp size={15} />
        </div>
      </section>

      <section className="widget-card">
        <div className="widget-heading">
          <div>
            <p className="eyebrow">LINK MANAGEMENT</p>
            <h3>Quick actions</h3>
          </div>
          <span className="widget-icon emerald">
            <Link2 size={16} />
          </span>
        </div>

        <button
          type="button"
          className="widget-action"
          onClick={openCreateModal}
        >
          <span>Create short URL</span>
          <Plus size={15} />
        </button>

        <Link href="/urls" className="widget-action">
          <span>Manage all URLs</span>
          <ArrowUpRight size={15} />
        </Link>

        <Link href="/analytics" className="widget-action">
          <span>Explore analytics</span>
          <ArrowUpRight size={15} />
        </Link>

        <Link href="/settings" className="widget-action">
          <span>Account &amp; session</span>
          <ArrowUpRight size={15} />
        </Link>
      </section>

      <section className="widget-card widget-tips">
        <div className="widget-heading">
          <div>
            <p className="eyebrow">EVENT PROCESSING</p>
            <h3>Asynchronous analytics</h3>
          </div>
        </div>

        <p>
          Link creation updates your URL inventory immediately. Click and
          referrer totals are processed asynchronously via Kafka and may take a
          few seconds to appear after redirects.
        </p>
      </section>
    </aside>
  );
}
