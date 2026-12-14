
import {
  ArrowUpRight,
  Link2,
  MousePointerClick,
  Plus,
  TrendingUp,
} from "lucide-react";

export function RightSidebar() {
  return (
    <aside className="right-sidebar">
      <section className="widget-card">
        <div className="widget-heading">
          <div>
            <p className="eyebrow">QUICK OVERVIEW</p>
            <h3>Today</h3>
          </div>
          <span className="widget-icon blue">
            <MousePointerClick size={17} />
          </span>
        </div>

        <div className="widget-metric">
          <strong>--</strong>
          <span>Clicks today</span>
        </div>

        <div className="widget-footer">
          <span>Live analytics</span>
          <TrendingUp size={15} />
        </div>
      </section>

      <section className="widget-card">
        <div className="widget-heading">
          <div>
            <p className="eyebrow">LINK MANAGEMENT</p>
            <h3>Quick actions</h3>
          </div>
          <span className="widget-icon purple">
            <Link2 size={17} />
          </span>
        </div>

        <a href="/urls" className="widget-action">
          <span>View all URLs</span>
          <ArrowUpRight size={16} />
        </a>

        <a href="/analytics" className="widget-action">
          <span>Explore analytics</span>
          <ArrowUpRight size={16} />
        </a>

        <a href="/api-keys" className="widget-action">
          <span>Manage API keys</span>
          <ArrowUpRight size={16} />
        </a>
      </section>

      <section className="widget-card widget-tips">
        <div className="widget-heading">
          <div>
            <p className="eyebrow">FLASHURL TIPS</p>
            <h3>Make every click count</h3>
          </div>
          <button className="widget-add-button" aria-label="More tips">
            <Plus size={17} />
          </button>
        </div>

        <p>
          Track your top-performing links and use analytics to
          understand where your traffic comes from.
        </p>
      </section>
    </aside>
  );
}
