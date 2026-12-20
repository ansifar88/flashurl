"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Globe,
  HeartPulse,
  LayoutDashboard,
  Link2,
  ShieldCheck,
  Users,
  X,
  Zap,
} from "lucide-react";

interface AdminSidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

const adminNavigation = [
  { label: "Platform Overview", href: "/admin", icon: LayoutDashboard },
  { label: "User Management", href: "/admin/users", icon: Users },
  { label: "Global URLs", href: "/admin/urls", icon: Link2 },
  { label: "Platform Analytics", href: "/admin/analytics", icon: BarChart3 },
  { label: "Activity & Audit", href: "/admin/activity", icon: Activity },
  { label: "System Health", href: "/admin/system", icon: HeartPulse },
];

export function AdminSidebar({ mobileOpen, onClose }: AdminSidebarProps) {
  const pathname = usePathname();

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onClose]);

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close admin navigation"
          className="sidebar-overlay"
          onClick={onClose}
        />
      )}

      <aside
        className={`app-sidebar admin-sidebar ${mobileOpen ? "sidebar-open" : ""}`}
        aria-label="Admin console navigation"
      >
        <div className="sidebar-brand">
          <Link href="/admin" className="brand-link" onClick={onClose}>
            <span className="brand-symbol admin-brand-symbol">
              <ShieldCheck size={19} />
            </span>
            <span>
              flash<span className="brand-accent">admin</span>
            </span>
          </Link>

          <button
            type="button"
            className="sidebar-close"
            aria-label="Close admin navigation"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-content">
          <p className="sidebar-section-label">PLATFORM CONSOLE</p>

          <nav className="sidebar-nav">
            {adminNavigation.map(({ label, href, icon: Icon }) => {
              const isActive =
                href === "/admin"
                  ? pathname === "/admin"
                  : pathname === href || pathname.startsWith(`${href}/`);

              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onClose}
                  aria-current={isActive ? "page" : undefined}
                  className={`sidebar-nav-link ${isActive ? "active" : ""}`}
                >
                  <Icon size={18} strokeWidth={1.85} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="sidebar-divider" />

          <p className="sidebar-section-label">WORKSPACE SWITCHER</p>

          <div className="sidebar-nav">
            <Link
              href="/dashboard"
              className="sidebar-quick-link"
              onClick={onClose}
            >
              <ArrowLeft size={18} />
              <span>User Dashboard</span>
            </Link>

            <Link href="/" className="sidebar-quick-link" onClick={onClose}>
              <Globe size={18} />
              <span>Public landing page</span>
            </Link>
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-plan-card admin-role-card">
            <div className="plan-icon">
              <Zap size={16} />
            </div>
            <p className="plan-title">Administrator Mode</p>
            <p className="plan-description">
              Platform-wide governance enforced via API Gateway &amp; backend RBAC.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
