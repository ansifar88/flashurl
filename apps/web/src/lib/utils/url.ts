import { getApiBaseUrl, getGatewayShortUrl } from "@/lib/api/client";

export const MAX_URL_LENGTH = 2048;

export const SHORT_CODE_REGEX =
  /^[0-9A-Za-z](?:[0-9A-Za-z_-]{1,14}[0-9A-Za-z])?$/;

const RESERVED_ALIASES = new Set([
  "api",
  "health",
  "ready",
  "live",
  "metrics",
  "internal",
  "admin",
  "login",
  "register",
  "logout",
  "dashboard",
  "urls",
  "analytics",
  "settings",
  "account",
  "api-keys",
  "static",
  "assets",
  "favicon",
  "robots",
  "sitemap",
]);

export function isValidShortCode(value: string): boolean {
  return SHORT_CODE_REGEX.test(value);
}

export function validateCustomAlias(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (trimmed.length < 3 || trimmed.length > 16) {
    return "Custom alias must be between 3 and 16 characters.";
  }

  if (!SHORT_CODE_REGEX.test(trimmed)) {
    return "Use letters, numbers, hyphens, or underscores, starting and ending with a letter or number.";
  }

  if (RESERVED_ALIASES.has(trimmed.toLowerCase())) {
    return "This alias is reserved and cannot be used.";
  }

  return null;
}

function isBlockedHostnameOrIp(hostname: string): boolean {
  const clean = hostname.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");

  if (
    clean === "localhost" ||
    clean === "localhost.localdomain" ||
    clean === "ip6-localhost" ||
    clean === "ip6-loopback" ||
    clean.endsWith(".localhost") ||
    clean.endsWith(".local") ||
    clean.endsWith(".internal") ||
    clean.endsWith(".localdomain")
  ) {
    return true;
  }

  if (clean === "::1" || clean === "::" || clean.startsWith("::ffff:")) {
    return true;
  }

  if (/^\d+$/.test(clean) || /^0x[0-9a-f]+$/i.test(clean)) {
    return true;
  }

  const ipv4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    ) {
      return true;
    }
  }

  return false;
}

export function validateOriginalUrl(value: string): string | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return "Please enter a URL to shorten.";
  }

  if (trimmed.length > MAX_URL_LENGTH) {
    return `URL must not exceed ${MAX_URL_LENGTH} characters.`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "Please enter a valid URL starting with http:// or https://.";
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "Only HTTP and HTTPS URLs are allowed.";
  }

  if (parsed.username || parsed.password) {
    return "Destination URLs must not contain embedded credentials.";
  }

  if (isBlockedHostnameOrIp(parsed.hostname)) {
    return "Destination URL cannot target localhost or private network addresses.";
  }

  try {
    const apiHost = new URL(getApiBaseUrl()).host.toLowerCase();
    if (parsed.host.toLowerCase() === apiHost) {
      return "Destination URL cannot point to the FlashURL redirect domain.";
    }
  } catch {
    // Ignore invalid base URL
  }

  return null;
}

export function appendUtmParams(
  rawUrl: string,
  utm: { source?: string; medium?: string; campaign?: string },
): string {
  const trimmed = rawUrl.trim();
  const s = utm.source?.trim();
  const m = utm.medium?.trim();
  const c = utm.campaign?.trim();

  if (!s && !m && !c) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (s) parsed.searchParams.set("utm_source", s);
    if (m) parsed.searchParams.set("utm_medium", m);
    if (c) parsed.searchParams.set("utm_campaign", c);
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function validateFutureDateTimeInput(
  value: string,
): { iso: string; error?: never } | { iso?: never; error: string } {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return { error: "Please enter a valid expiration date and time." };
  }

  if (parsed.getTime() <= Date.now()) {
    return { error: "Expiration date must be in the future." };
  }

  return { iso: parsed.toISOString() };
}

export function toLocalDateTimeInput(isoDate: string | null): string {
  if (!isoDate) return "";

  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (n: number) => String(n).padStart(2, "0");

  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  ].join("T");
}

export function getMinLocalDateTime(): string {
  const soon = new Date(Date.now() + 60_000);
  return toLocalDateTimeInput(soon.toISOString());
}

export function formatDate(date: string | null): string {
  if (!date) return "Never";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";

  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function formatDateTime(date: string | null): string {
  if (!date) return "Never";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";

  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

export function formatShortDate(yyyyMmDd: string): string {
  const [year, month, day] = yyyyMmDd.split("-").map(Number);
  if (!year || !month || !day) return yyyyMmDd;

  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en").format(value);
}

export function getBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz || "UTC";
  } catch {
    return "UTC";
  }
}

export function formatDateYYYYMMDD(date: Date, timeZone = "UTC"): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getPresetDateRange(days: number, timeZone: string): {
  from: string;
  to: string;
} {
  const now = new Date();
  const to = formatDateYYYYMMDD(now, timeZone);
  const start = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const from = formatDateYYYYMMDD(start, timeZone);
  return { from, to };
}

export function buildShortUrl(shortCode: string): string {
  return getGatewayShortUrl(shortCode);
}

export function formatDisplayShortUrl(shortUrl: string): string {
  return shortUrl.replace(/^https?:\/\//, "");
}

const regionDisplayNames =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

export function formatCountryLabel(
  countryCode: string | null | undefined,
  region?: string | null,
): string {
  if (!countryCode || countryCode === "Unknown") {
    return "Unknown";
  }

  const normalized = countryCode.trim().toUpperCase();
  if (normalized === "LOCAL") {
    return "Local Network";
  }

  let baseLabel = normalized;
  if (/^[A-Z]{2}$/.test(normalized) && regionDisplayNames) {
    const fullName = regionDisplayNames.of(normalized);
    if (fullName && fullName !== normalized) {
      baseLabel = `${fullName} (${normalized})`;
    }
  }

  return region ? `${baseLabel} · ${region}` : baseLabel;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document !== "undefined") {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      document.body.removeChild(textarea);
      return false;
    }
  }

  return false;
}
