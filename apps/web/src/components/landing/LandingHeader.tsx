"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X, Zap } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";

export function LandingHeader() {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="landing-header">
      <div className="landing-header-inner">
        <Link href="/" className="brand-link">
          <span className="brand-symbol">
            <Zap size={20} fill="currentColor" />
          </span>
          <span>
            flash<span className="brand-accent">url.</span>
          </span>
        </Link>

        <nav className="landing-nav" aria-label="Primary">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <a href="#benefits">Guest vs Account</a>
        </nav>

        <div className="landing-header-actions">
          {!isLoading && isAuthenticated ? (
            <Link
              href={isAdmin ? "/admin" : "/dashboard"}
              className="btn-primary"
            >
              {isAdmin ? "Admin Console" : "Go to Dashboard"}
              <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn-secondary">
                Sign in
              </Link>
              <Link href="/register" className="btn-primary">
                Get started
                <ArrowRight size={15} />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="landing-mobile-toggle"
          onClick={() => setMobileMenuOpen((open) => !open)}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
        >
          {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileMenuOpen && (
        <nav className="landing-mobile-menu" aria-label="Mobile navigation">
          <a href="#features" onClick={() => setMobileMenuOpen(false)}>
            Features
          </a>
          <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
            How it works
          </a>
          <a href="#benefits" onClick={() => setMobileMenuOpen(false)}>
            Guest vs Account
          </a>
          {!isLoading && isAuthenticated ? (
            <Link
              href={isAdmin ? "/admin" : "/dashboard"}
              className="btn-primary"
              onClick={() => setMobileMenuOpen(false)}
            >
              {isAdmin ? "Admin Console" : "Go to Dashboard"}
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="btn-secondary"
                onClick={() => setMobileMenuOpen(false)}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="btn-primary"
                onClick={() => setMobileMenuOpen(false)}
              >
                Create free account
              </Link>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
