
import Link from "next/link";
import {
  LayoutDashboard,
  Link2,
  ChartNoAxesCombined,
  KeyRound,
  Settings,
  MousePointerClick,
  X,
  Zap,
} from "lucide-react";

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "My URLs", href: "/urls", icon: Link2 },
  { label: "Analytics", href: "/analytics", icon: ChartNoAxesCombined },
  { label: "API Keys", href: "/api-keys", icon: KeyRound },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="sidebar-overlay"
          onClick={onClose}
        />
      )}

      <aside className={`app-sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <Link href="/dashboard" className="brand-link" onClick={onClose}>
            <span className="brand-symbol">
              <Zap size={25} fill="currentColor" />
            </span>
            <span>
              flash<span className="brand-accent">url.</span>
            </span>
          </Link>

          <button
            className="sidebar-close"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </div>

        <div className="sidebar-content">
          <p className="sidebar-section-label">MAIN</p>

          <nav className="sidebar-nav">
            {navigation.map(({ label, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                className="sidebar-nav-link"
              >
                <Icon size={19} strokeWidth={1.8} />
                <span>{label}</span>
              </Link>
            ))}
          </nav>

          <div className="sidebar-divider" />

          <p className="sidebar-section-label">QUICK ACCESS</p>

          <Link
            href="/urls"
            className="sidebar-quick-link"
            onClick={onClose}
          >
            <MousePointerClick size={18} />
            <span>Recent links</span>
          </Link>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-plan-card">
            <div className="plan-icon">
              <Zap size={17} />
            </div>
            <p className="plan-title">FlashURL</p>
            <p className="plan-description">
              Your links, all in one place.
            </p>
          </div>

          <p className="sidebar-version">FLASHURL · LOCAL WORKSPACE</p>
        </div>
      </aside>
    </>
  );
}
