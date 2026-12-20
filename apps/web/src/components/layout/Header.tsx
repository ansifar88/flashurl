"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { notify, notifyApiError } from "@/lib/notifications";

import { useAuth } from "@/contexts/auth-context";
import { useDashboard } from "@/contexts/dashboard-context";

interface HeaderProps {
  onMenuClick: () => void;
}

export function Header({ onMenuClick }: HeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const { user, isAdmin, logout } = useAuth();
  const { openCreateModal } = useDashboard();
  const router = useRouter();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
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

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      router.push(`/urls?search=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/urls");
    }
  }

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
        type="button"
        className="mobile-menu-button"
        onClick={onMenuClick}
        aria-label="Open navigation"
      >
        <Menu size={20} />
      </button>

      <form onSubmit={handleSearchSubmit} className="header-search" role="search">
        <Search size={17} aria-hidden="true" />
        <input
          ref={searchInputRef}
          type="search"
          placeholder="Search URLs by short code or destination..."
          aria-label="Search URLs"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <kbd aria-hidden="true">⌘ K</kbd>
      </form>

      <div className="header-actions">
        <button
          type="button"
          className="btn-primary btn-sm header-create-btn"
          onClick={openCreateModal}
          aria-label="Shorten URL"
        >
          <Plus size={15} />
          <span className="header-create-label">Shorten URL</span>
        </button>

        <div className="profile-menu-wrapper" ref={profileMenuRef}>
          <button
            type="button"
            className="profile-button"
            onClick={() => setProfileOpen((open) => !open)}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
          >
            <div className="profile-details">
              <span className="profile-role">
                {isAdmin ? "ADMIN" : "ACCOUNT"}
              </span>
              <span className="profile-name">{user?.name || "My Account"}</span>
            </div>

            <div className="profile-avatar">{initials}</div>

            <ChevronDown size={15} className="profile-chevron" />
          </button>

          {profileOpen && (
            <div className="profile-dropdown" role="menu">
              <div className="profile-dropdown-user">
                <strong>{user?.name || "User"}</strong>
                <span>{user?.email}</span>
              </div>

              <div className="profile-dropdown-divider" />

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
                Account &amp; profile
              </button>

              {isAdmin && (
                <button
                  type="button"
                  className="profile-dropdown-item"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    router.push("/admin");
                  }}
                >
                  <ShieldCheck size={16} />
                  Platform admin console
                </button>
              )}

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
