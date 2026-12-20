import { isIP } from "node:net";
import type { Request } from "express";
import geoip from "geoip-lite";

export interface GeoMetadata {
  countryCode: string | null;
  region: string | null;
}

const COUNTRY_HEADER_CANDIDATES = [
  "cf-ipcountry",
  "x-vercel-ip-country",
  "cloudfront-viewer-country",
  "x-country-code",
  "x-geo-country",
] as const;

const REGION_HEADER_CANDIDATES = [
  "x-vercel-ip-country-region",
  "cloudfront-viewer-country-region",
  "x-geo-region",
] as const;

function sanitizeCountryCode(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(trimmed)) return null;
  if (trimmed === "XX" || trimmed === "T1") return null;
  return trimmed;
}

function sanitizeRegion(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 100);
}

function normalizeIp(raw: string | undefined | null): string | null {
  if (!raw) return null;
  // Use the left-most client IP when multiple proxies are present
  const firstHop = raw.split(",")[0]?.trim();
  if (!firstHop) return null;

  let candidate = firstHop;
  if (candidate.startsWith("[") && candidate.includes("]")) {
    candidate = candidate.slice(1, candidate.indexOf("]"));
  } else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(candidate)) {
    candidate = candidate.replace(/:\d+$/, "");
  }

  if (candidate.toLowerCase().startsWith("::ffff:")) {
    candidate = candidate.slice(7);
  }

  return isIP(candidate) ? candidate : null;
}

function isLocalOrPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
    const [a, b] = parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  if (lower.startsWith("fe80")) return true;
  return false;
}

function extractClientIp(req: Request): string | null {
  const forwardedFor = normalizeIp(req.get?.("x-forwarded-for"));
  if (forwardedFor) return forwardedFor;

  const realIp = normalizeIp(req.get?.("x-real-ip"));
  if (realIp) return realIp;

  const reqIp = normalizeIp(req.ip);
  if (reqIp) return reqIp;

  return normalizeIp(req.socket?.remoteAddress);
}

/**
 * Extracts coarse, privacy-safe geographic metadata from CDN/reverse-proxy
 * headers or in-memory GeoIP lookup without persisting raw IP addresses.
 */
export function extractGeoMetadata(req: Request): GeoMetadata {
  let countryCode: string | null = null;
  for (const header of COUNTRY_HEADER_CANDIDATES) {
    countryCode = sanitizeCountryCode(req.get(header));
    if (countryCode) break;
  }

  let region: string | null = null;
  for (const header of REGION_HEADER_CANDIDATES) {
    region = sanitizeRegion(req.get(header));
    if (region) break;
  }

  if (countryCode) {
    return { countryCode, region };
  }

  const clientIp = extractClientIp(req);
  if (!clientIp) {
    return { countryCode: null, region };
  }

  if (isLocalOrPrivateIp(clientIp)) {
    return { countryCode: "LOCAL", region: region ?? "Local Network" };
  }

  const lookup = geoip.lookup(clientIp);
  if (lookup?.country) {
    return {
      countryCode: lookup.country.toUpperCase(),
      region: region ?? sanitizeRegion(lookup.region),
    };
  }

  return { countryCode: null, region };
}
