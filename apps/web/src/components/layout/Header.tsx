"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/contexts/auth-context";

interface HeaderProps {
  onMenuClick: () => void;
}

export function Header({ onMenuClick }: HeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const { user, logout } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    if (isLoggingOut) return;

    try {
      setIsLoggingOut(true);
      await logout();

      toast.success("Logged out successfully.");
      router.replace("/login");
    } catch {
      toast.error("Logout request failed. Please try again.");
    } finally {
      setIsLoggingOut(false);
      setProfileOpen(false);
    }
  }

  const initials =
    user?.name
      ?.trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  return (
    <header className="app-header">
      <button
        className="mobile-menu-button"
        onClick={onMenuClick}
        aria-label="Open navigation"
      >
        <Menu size={23} />
      </button>

      <div className="header-search">
        <Search size={19} />
        <input
          type="search"
          placeholder="Search URLs, analytics..."
          aria-label="Search"
        />
        <kbd>⌘ K</kbd>
      </div>

      <div className="header-actions">
        <button className="notification-button" aria-label="Notifications">
          <Bell size={20} />
          <span className="notification-dot" />
        </button>

        <div className="profile-menu-wrapper">
          <button
            className="profile-button"
            onClick={() => setProfileOpen((open) => !open)}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
          >
            <div className="profile-details">
              <span className="profile-role">WORKSPACE</span>
              <span className="profile-name">{user?.name || "My Account"}</span>
            </div>

            <div className="profile-avatar">{initials}</div>

            <ChevronDown size={16} className="profile-chevron" />
          </button>

          {profileOpen && (
            <div className="profile-dropdown" role="menu">
              <div className="profile-dropdown-user">
                <strong>{user?.name || "User"}</strong>
                <span>{user?.email}</span>
              </div>

              <div className="profile-dropdown-divider" />

              <button
                className="profile-dropdown-item"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  router.push("/settings");
                }}
              >
                <UserRound size={17} />
                Account settings
              </button>

              <button
                className="profile-dropdown-item profile-logout"
                role="menuitem"
                onClick={handleLogout}
                disabled={isLoggingOut}
              >
                <LogOut size={17} />
                {isLoggingOut ? "Signing out..." : "Log out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
