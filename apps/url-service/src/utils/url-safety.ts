import { isIP } from "node:net";
import { AppError, ErrorCode } from "@flashurl/errors";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
]);

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
];

function isPrivateOrRestrictedIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserved

  return false;
}

function isPrivateOrRestrictedIPv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, "");

  if (ip === "::" || ip === "::1") return true;

  // Handle IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith("::ffff:")) {
    const suffix = ip.slice("::ffff:".length);
    if (isIP(suffix) === 4) {
      return isPrivateOrRestrictedIPv4(suffix);
    }
    const hexParts = suffix.split(":");
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrRestrictedIPv4(ipv4);
      }
    }
    return true;
  }

  // Unique local addresses (fc00::/7) and link-local (fe80::/10)
  const firstSegment = ip.split(":")[0];
  if (firstSegment) {
    const value = Number.parseInt(firstSegment, 16);
    if (Number.isFinite(value)) {
      if ((value & 0xfe00) === 0xfc00) return true; // fc00::/7
      if ((value & 0xffc0) === 0xfe80) return true; // fe80::/10
      if ((value & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    }
  }

  return false;
}

function isAlternativeIpv4Notation(hostname: string): boolean {
  // Block single-integer (e.g. 2130706433), hex (0x7f000001), or octal IP representations
  if (/^\d+$/.test(hostname)) return true;
  if (/^0x[0-9a-f]+$/i.test(hostname)) return true;
  if (/^0[0-7]+(\.0?[0-7]+){0,3}$/.test(hostname)) return true;
  return false;
}

export function assertSafeDestinationUrl(
  rawUrl: string,
  shortUrlBaseUrl?: string,
): void {
  let parsed: URL;

  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AppError(ErrorCode.VALIDATION_ERROR, "Invalid destination URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      "Only HTTP and HTTPS URLs are allowed",
    );
  }

  if (parsed.username || parsed.password) {
    throw new AppError(
      ErrorCode.UNSAFE_DESTINATION_URL,
      "Destination URLs must not contain embedded credentials",
    );
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (!hostname) {
    throw new AppError(ErrorCode.UNSAFE_DESTINATION_URL);
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix)) ||
    isAlternativeIpv4Notation(hostname)
  ) {
    throw new AppError(ErrorCode.UNSAFE_DESTINATION_URL);
  }

  const cleanHost = hostname.replace(/^\[|\]$/g, "");
  const ipVersion = isIP(cleanHost);
  if (ipVersion === 4 && isPrivateOrRestrictedIPv4(cleanHost)) {
    throw new AppError(ErrorCode.UNSAFE_DESTINATION_URL);
  }
  if (ipVersion === 6 && isPrivateOrRestrictedIPv6(cleanHost)) {
    throw new AppError(ErrorCode.UNSAFE_DESTINATION_URL);
  }

  // Prevent recursive redirects pointing back to our own shortener origin
  if (shortUrlBaseUrl) {
    try {
      const selfUrl = new URL(shortUrlBaseUrl);
      if (parsed.host.toLowerCase() === selfUrl.host.toLowerCase()) {
        throw new AppError(
          ErrorCode.UNSAFE_DESTINATION_URL,
          "Destination URL cannot point to the FlashURL redirect domain",
        );
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
    }
  }
}
