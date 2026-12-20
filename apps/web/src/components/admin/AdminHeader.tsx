"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { useAuth } from "@/contexts/auth-context";

interface AdminHeaderProps {
  onMenuClick: () => void;
}

const BREADCRUMB_TITLES: Record<string, string> = {
  "/admin": "Platform Overview",
  "/admin/users": "User Management",
  "/admin/urls": "Global URL Management",
  "/admin/analytics": "Platform Analytics",
  "/admin/activity": "Activity & Audit Logs",
  "/admin/system": "System Health",
};

export function AdminHeader({ onMenuClick }: AdminHeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileOpen(false);
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  async function handleLogout() {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      await logout();

      notify.success("Logged out successfully.", "logout-success");
      router.replace("/login");
    } catch (err) {
      notifyApiError(err, "Logout request failed. Please try again.", "logout-error");
    } finally {
      setIsLoggingOut(false);
      setProfileOpen(false);
    }
  }

  const currentSection = BREADCRUMB_TITLES[pathname] ?? "Platform Console";

  const initials =
    user?.name
      ?.trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "A";

  return (
    <header className="app-header">
      <button
        type="button"
        className="mobile-menu-button"
        onClick={onMenuClick}
        aria-label="Open admin navigation"
      >
        <Menu size={20} />
      </button>

      <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
        <span className="admin-breadcrumb-root">
          <ShieldCheck size={14} aria-hidden="true" />
          Admin
        </span>
        <span className="admin-breadcrumb-sep" aria-hidden="true">
          /
        </span>
        <span className="admin-breadcrumb-current">{currentSection}</span>
      </nav>

      <div className="header-actions">
        <Link href="/dashboard" className="btn-secondary btn-sm admin-switch-btn">
          <ArrowLeft size={14} />
          <span className="header-create-label">User Dashboard</span>
        </Link>

        <div className="profile-menu-wrapper" ref={profileMenuRef}>
          <button
            type="button"
            className="profile-button"
            onClick={() => setProfileOpen((open) => !open)}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
          >
            <div className="profile-details">
              <span className="profile-role admin-role-tag">ADMIN</span>
              <span className="profile-name">
                {user?.name || "Administrator"}
              </span>
            </div>

            <div className="profile-avatar">{initials}</div>

            <ChevronDown size={15} className="profile-chevron" />
          </button>

          {profileOpen && (
            <div className="profile-dropdown" role="menu">
              <div className="profile-dropdown-user">
                <strong>{user?.name || "Administrator"}</strong>
                <span>{user?.email}</span>
              </div>

              <div className="profile-dropdown-divider" />

              <button
                type="button"
                className="profile-dropdown-item"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  router.push("/dashboard");
                }}
              >
                <ArrowLeft size={16} />
                User dashboard
              </button>

              <button
                type="button"
                className="profile-dropdown-item"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  router.push("/settings");
                }}
              >
                <UserRound size={16} />
                Account &amp; security
              </button>

              <button
                type="button"
                className="profile-dropdown-item profile-logout"
                role="menuitem"
                onClick={handleLogout}
                disabled={isLoggingOut}
              >
                <LogOut size={16} />
                {isLoggingOut ? "Signing out..." : "Log out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
