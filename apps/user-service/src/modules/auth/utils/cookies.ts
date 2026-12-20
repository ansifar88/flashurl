import type { Request, Response } from "express";
import { env } from "../../../config/env";

function getBaseCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
  } as const;
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
): void {
  const cookieOptions = getBaseCookieOptions();

  res.cookie(env.ACCESS_TOKEN_COOKIE_NAME, accessToken, {
    ...cookieOptions,
    maxAge: env.JWT_ACCESS_TOKEN_TTL * 1000,
    path: "/",
  });

  res.cookie(env.REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
    ...cookieOptions,
    maxAge: env.JWT_REFRESH_TOKEN_TTL * 1000,
    path: "/api/v1/users",
  });
}

export function clearAuthCookies(res: Response): void {
  const cookieOptions = getBaseCookieOptions();

  res.clearCookie(env.ACCESS_TOKEN_COOKIE_NAME, {
    ...cookieOptions,
    path: "/",
  });

  // Clear both current and legacy refresh cookie paths cleanly.
  res.clearCookie(env.REFRESH_TOKEN_COOKIE_NAME, {
    ...cookieOptions,
    path: "/api/v1/users",
  });

  res.clearCookie(env.REFRESH_TOKEN_COOKIE_NAME, {
    ...cookieOptions,
    path: "/api/v1/users/auth",
  });
}

export function extractRequestMetadata(req: Request): {
  userAgent: string | null;
  ipAddress: string | null;
} {
  const rawUa = req.get("user-agent");
  const userAgent = rawUa ? rawUa.slice(0, 512) : null;

  const forwarded = req.get("x-forwarded-for")?.split(",")[0]?.trim();
  const rawIp = forwarded || req.ip || null;
  const ipAddress = rawIp ? rawIp.slice(0, 64) : null;

  return { userAgent, ipAddress };
}
