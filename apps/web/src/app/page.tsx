import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  Gauge,
  Link2,
  ShieldCheck,
  Zap,
} from "lucide-react";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { GuestShortener } from "@/components/landing/GuestShortener";

const FEATURES = [
  {
    icon: Zap,
    title: "Instant Short Links",
    description:
      "Generate compact 10-character short codes backed by fast Redis-cached redirects.",
  },
  {
    icon: CalendarClock,
    title: "Flexible Expiration",
    description:
      "Keep authenticated links active indefinitely or schedule a precise expiration date and time.",
  },
  {
    icon: BarChart3,
    title: "Click & Referrer Analytics",
    description:
      "Track daily click trends, top-performing URLs, and referrer sources across custom date ranges.",
  },
  {
    icon: FolderKanban,
    title: "Searchable Link Inventory",
    description:
      "Search by short code or destination, filter by active, expired, or deleted status, and sort easily.",
  },
  {
    icon: Link2,
    title: "Live Destination Edits",
    description:
      "Update destination URLs or adjust expiration dates on active links without changing the short URL.",
  },
  {
    icon: ShieldCheck,
    title: "HTTP-Only Cookie Auth",
    description:
      "Sessions stay protected with HTTP-only access and refresh cookies rather than browser storage.",
  },
];

const STEPS = [
  {
    step: "1",
    title: "Paste your destination URL",
    description:
      "Enter any valid HTTP or HTTPS URL up to 2,048 characters to create a clean short link immediately.",
  },
  {
    step: "2",
    title: "Share and manage anytime",
    description:
      "Copy your shortened link in one click, set or update expiration rules, or deactivate links safely.",
  },
  {
    step: "3",
    title: "Measure real engagement",
    description:
      "Monitor click volume over time, compare your top links, and inspect where traffic originates.",
  },
];

export default function HomePage() {
  return (
    <div className="landing-page">
      <LandingHeader />

      <main>
        <section className="landing-hero">
          <div className="landing-hero-inner">
            <div className="landing-pill">
              <Gauge size={14} />
              <span>Built for fast redirects and transparent link analytics</span>
            </div>

            <h1>Shorten links, stay in control, and track every click.</h1>

            <p className="landing-hero-sub">
              FlashURL turns long URLs into reliable short links with lifecycle
              controls, daily traffic charts, and referrer insights in one clean
              workspace.
            </p>

            <GuestShortener />
          </div>
        </section>

        <section id="features" className="landing-section">
          <div className="landing-section-header">
            <p className="eyebrow">PLATFORM CAPABILITIES</p>
            <h2>Everything you need to manage links cleanly</h2>
            <p>
              Designed around speed, clear lifecycle visibility, and accurate
              analytics.
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <article className="feature-card" key={title}>
                <div className="feature-icon">
                  <Icon size={20} />
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="how-it-works"
          className="landing-section-muted"
          aria-labelledby="how-it-works-heading"
        >
          <div className="landing-section">
            <div className="landing-section-header">
              <p className="eyebrow">HOW IT WORKS</p>
              <h2 id="how-it-works-heading">
                From long destination to tracked short link in seconds
              </h2>
              <p>
                Start immediately as a guest or sign in to unlock full inventory
                management and analytics.
              </p>
            </div>

            <div className="steps-grid">
              {STEPS.map(({ step, title, description }) => (
                <div className="step-card" key={step}>
                  <span className="step-number">{step}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="benefits" className="landing-section">
          <div className="landing-section-header">
            <p className="eyebrow">WHY CREATE AN ACCOUNT</p>
            <h2>Instant guest shortening vs. your FlashURL workspace</h2>
            <p>
              Guest links work right away without signing up. Creating an
              account unlocks full ownership and reporting.
            </p>
          </div>

          <div className="benefits-grid">
            <div className="benefit-panel">
              <p className="eyebrow">GUEST ACCESS</p>
              <h3>Quick Shortener</h3>
              <p>Ideal for one-off links directly from the home page.</p>

              <ul className="benefit-list">
                <li>
                  <CheckCircle2 size={16} />
                  <span>No registration required</span>
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  <span>Instant 10-character short URL generation</span>
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  <span>Automatic 30-day expiration window</span>
                </li>
              </ul>
            </div>

            <div className="benefit-panel benefit-panel-highlight">
              <p className="eyebrow">FLASHURL ACCOUNT</p>
              <h3>Full URL Workspace</h3>
              <p>Complete control over every link and its click analytics.</p>

              <ul className="benefit-list">
                <li>
                  <CheckCircle2 size={16} />
                  <span>Links never expire unless you set a schedule</span>
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  <span>Edit destination URLs &amp; expiration dates anytime</span>
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  <span>Search, filter, sort, and soft-delete links</span>
                </li>
                <li>
                  <CheckCircle2 size={16} />
                  <span>Daily click charts, top URLs &amp; referrer analytics</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="landing-section" style={{ paddingTop: 0 }}>
          <div className="landing-cta-box">
            <div>
              <p className="eyebrow" style={{ color: "#7fe0d6" }}>
                READY TO START
              </p>
              <h2>Manage your links with full visibility</h2>
              <p>
                Create your free FlashURL account to organize links, update
                destinations, and monitor traffic in real time.
              </p>
            </div>

            <div className="landing-cta-actions">
              <Link href="/register" className="btn-primary">
                Create free account
                <ArrowRight size={16} />
              </Link>
              <Link
                href="/login"
                className="btn-secondary"
                style={{
                  background: "transparent",
                  color: "#ffffff",
                  borderColor: "rgba(255,255,255,0.28)",
                }}
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div className="brand-link" style={{ fontSize: 16 }}>
            <span
              className="brand-symbol"
              style={{ width: 28, height: 28, borderRadius: 7 }}
            >
              <Zap size={16} fill="currentColor" />
            </span>
            <span>
              flash<span className="brand-accent">url.</span>
            </span>
          </div>

          <div className="landing-footer-links">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <Link href="/login">Sign in</Link>
            <Link href="/register">Register</Link>
            <Link href="/dashboard">Dashboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
