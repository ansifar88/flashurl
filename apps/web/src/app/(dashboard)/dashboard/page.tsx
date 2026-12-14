
import {
  ArrowDownRight,
  ArrowUpRight,
  Link2,
  MousePointerClick,
  Plus,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";

const stats = [
  {
    label: "TOTAL LINKS",
    value: "--",
    description: "Your shortened URLs",
    icon: Link2,
    color: "blue",
  },
  {
    label: "TOTAL CLICKS",
    value: "--",
    description: "All-time engagement",
    icon: MousePointerClick,
    color: "purple",
  },
];

export default function DashboardPage() {
  return (
    <div className="dashboard-page">
      <section className="welcome-grid">
        <div className="welcome-card glass-card">
          <div className="welcome-avatar">F</div>
          <div>
            <p className="eyebrow">WELCOME TO FLASHURL</p>
            <h1>Your links, under control.</h1>
            <p className="welcome-description">
              Manage your URLs and understand your audience.
            </p>
          </div>
        </div>

        {stats.map(({ label, value, description, icon: Icon, color }) => (
          <div className="stat-card glass-card" key={label}>
            <div className="stat-top">
              <p className="eyebrow">{label}</p>
              <span className={`stat-icon ${color}`}>
                <Icon size={19} />
              </span>
            </div>

            <h2>{value}</h2>
            <div className="stat-bottom">
              <span>{description}</span>
              <TrendingUp size={17} />
            </div>
          </div>
        ))}
      </section>

      <section className="content-card glass-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR LINKS</p>
            <h2>Recent URLs</h2>
          </div>

          <Link href="/urls" className="text-action">
            Full list <ArrowUpRight size={16} />
          </Link>
        </div>

        <div className="empty-state">
          <div className="empty-icon">
            <Link2 size={25} />
          </div>
          <h3>Your links will appear here</h3>
          <p>Create your first short URL to get started.</p>
          <Link href="/urls" className="btn-primary">
            <Plus size={17} />
            Manage URLs
          </Link>
        </div>
      </section>

      <section className="content-card glass-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PERFORMANCE</p>
            <h2>Click activity</h2>
          </div>
          <span className="period-label">Last 7 days</span>
        </div>

        <div className="chart-placeholder">
          <div className="chart-placeholder-icon">
            <TrendingUp size={27} />
          </div>
          <p>Traffic analytics will appear here.</p>
        </div>
      </section>

      <section className="dashboard-bottom-grid">
        <div className="content-card glass-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">ENGAGEMENT</p>
              <h2>Top performing links</h2>
            </div>
            <ArrowUpRight size={17} />
          </div>
          <div className="empty-compact">
            Your most clicked URLs will appear here.
          </div>
        </div>

        <div className="content-card glass-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">OVERVIEW</p>
              <h2>Link health</h2>
            </div>
            <ArrowDownRight size={17} />
          </div>
          <div className="empty-compact">
            Active, expired and deleted URL statistics.
          </div>
        </div>
      </section>
    </div>
  );
}
