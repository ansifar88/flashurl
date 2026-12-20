export const SHORT_CODE_MIN_LENGTH = 3;
export const SHORT_CODE_MAX_LENGTH = 16;

/**
 * Matches generated 10-char Base62 codes and custom aliases (3-16 chars,
 * alphanumeric start/end, internal hyphens or underscores allowed).
 */
export const SHORT_CODE_REGEX =
  /^[0-9A-Za-z](?:[0-9A-Za-z_-]{1,14}[0-9A-Za-z])?$/;

export const RESERVED_SHORT_CODES = new Set([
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

export function isValidShortCode(value: unknown): value is string {
  return typeof value === "string" && SHORT_CODE_REGEX.test(value);
}

export function isReservedShortCode(value: string): boolean {
  return RESERVED_SHORT_CODES.has(value.trim().toLowerCase());
}
