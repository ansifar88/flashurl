"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartNoAxesCombined,
  Globe,
  LayoutDashboard,
  Link2,
  Plus,
  Settings,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { useDashboard } from "@/contexts/dashboard-context";

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "My URLs", href: "/urls", icon: Link2 },
  { label: "Analytics", href: "/analytics", icon: ChartNoAxesCombined },
  { label: "Account", href: "/settings", icon: Settings },
];

export function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { isAdmin } = useAuth();
  const { openCreateModal } = useDashboard();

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
          aria-label="Close navigation"
          className="sidebar-overlay"
          onClick={onClose}
        />
      )}

      <aside
        className={`app-sidebar ${mobileOpen ? "sidebar-open" : ""}`}
        aria-label="Workspace navigation"
      >
        <div className="sidebar-brand">
          <Link href="/dashboard" className="brand-link" onClick={onClose}>
            <span className="brand-symbol">
              <Zap size={20} fill="currentColor" />
            </span>
            <span>
              flash<span className="brand-accent">url.</span>
            </span>
          </Link>

          <button
            type="button"
            className="sidebar-close"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-content">
          <p className="sidebar-section-label">WORKSPACE</p>

          <nav className="sidebar-nav">
            {navigation.map(({ label, href, icon: Icon }) => {
              const isActive =
                pathname === href || pathname.startsWith(`${href}/`);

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

          <p className="sidebar-section-label">QUICK ACTIONS</p>

          <div className="sidebar-nav">
            <button
              type="button"
              className="sidebar-quick-link"
              onClick={() => {
                onClose();
                openCreateModal();
              }}
            >
              <Plus size={18} />
              <span>Create short URL</span>
            </button>

            <Link
              href="/"
              className="sidebar-quick-link"
              onClick={onClose}
            >
              <Globe size={18} />
              <span>Public landing page</span>
            </Link>

            {isAdmin && (
              <Link
                href="/admin"
                className="sidebar-quick-link sidebar-admin-switch"
                onClick={onClose}
              >
                <ShieldCheck size={18} />
                <span>Admin console</span>
              </Link>
            )}
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-plan-card">
            <div className="plan-icon">
              <Zap size={16} />
            </div>
            <p className="plan-title">FlashURL Workspace</p>
            <p className="plan-description">
              HTTP-only cookie auth &amp; real-time link lifecycle tracking.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
