import express from "express";
import helmet from "helmet";
import cors from "cors";

import { createProxyMiddleware } from "http-proxy-middleware";
import { AppError, ErrorCode } from "@flashurl/errors";
import { isReservedShortCode, isValidShortCode } from "@flashurl/contracts";

import { env } from "./config/env";
import { proxyRouter } from "./routes/proxy.routes";
import { requestIdMiddleware } from "./middleware/request-id";
import { requestLogger } from "./middleware/request-logger";
import { rateLimiter } from "./middleware/rate-limiter";
import { errorHandler } from "./middleware/error-handler";
import { handleProxyError } from "./utils/proxy-error-handler";
import { authenticate } from "./middleware/authenticate";
import { requireAdmin } from "./middleware/require-admin";
import { stripIdentityHeaders } from "./middleware/strip-identity-headers";
import { healthRouter } from "./routes/health.routes";
import { metrics } from "./metrics";
import { dashboardRouter } from "./modules/dashboard/routes/dashboard.routes";
import { adminGatewayRouter } from "./modules/admin/routes/admin.routes";

const app = express();

app.disable("x-powered-by");
app.use(helmet());

app.use(requestIdMiddleware);
app.use(metrics.httpMetricsMiddleware);
app.use(stripIdentityHeaders);
app.use(requestLogger);

const allowedOrigins = env.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients such as Postman.
      if (!origin) {
        callback(null, true);
        return;
      }

      callback(null, allowedOrigins.includes(origin));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
    exposedHeaders: [
      "X-Request-ID",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
      "Retry-After",
    ],
    maxAge: 600,
  }),
);

// Health check & Prometheus metrics (exempt from rate limiting)
app.use(healthRouter);
app.get("/metrics", metrics.metricsHandler);

// Global rate limit
app.use(
  rateLimiter({
    scope: "global",
    windowMs: 60 * 1000,
    maxRequests: 300,
  }),
);

// Login rate limit
app.use(
  "/api/v1/users/auth/login",
  rateLimiter({
    scope: "login",
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    message: "Too many login attempts. Try again later.",
  }),
);

// Registration rate limit
app.use(
  "/api/v1/users/register",
  rateLimiter({
    scope: "registration",
    windowMs: 60 * 60 * 1000,
    maxRequests: 5,
    message: "Too many registration attempts. Try again later.",
  }),
);

// Password reset & verification email rate limits
app.use(
  "/api/v1/users/auth/forgot-password",
  rateLimiter({
    scope: "forgot-password",
    windowMs: 15 * 60 * 1000,
    maxRequests: 5,
    message: "Too many password reset requests. Try again later.",
  }),
);

app.use(
  "/api/v1/users/auth/reset-password",
  rateLimiter({
    scope: "reset-password",
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    message: "Too many reset attempts. Try again later.",
  }),
);

app.use(
  "/api/v1/users/auth/resend-verification",
  rateLimiter({
    scope: "resend-verification",
    windowMs: 15 * 60 * 1000,
    maxRequests: 5,
    message: "Too many verification email requests. Try again later.",
  }),
);

// URL creation rate limit (stricter for guests, higher for signed-in users)
app.post(
  "/api/v1/urls",
  rateLimiter({
    scope: "url-create",
    windowMs: 15 * 60 * 1000,
    maxRequests: 20,
    message: "Too many URLs created recently. Try again later.",
    keyResolver: (req) => {
      const hasSessionCookie = req.headers.cookie?.includes(
        `${env.ACCESS_TOKEN_COOKIE_NAME}=`,
      );
      const ip = (req.ip || req.socket.remoteAddress || "unknown").replace(
        /^::ffff:/,
        "",
      );
      return hasSessionCookie ? `auth-ip:${ip}` : `guest-ip:${ip}`;
    },
    limitResolver: (req) => {
      const hasSessionCookie = req.headers.cookie?.includes(
        `${env.ACCESS_TOKEN_COOKIE_NAME}=`,
      );
      return hasSessionCookie ? 60 : 20;
    },
  }),
);

// Request body size limit
app.use(express.json({ limit: "1mb" }));

// Protected URL operations
app.get("/api/v1/urls/availability", authenticate);

app.post("/api/v1/urls/bulk-delete", authenticate);

app.get("/api/v1/urls/export", authenticate);

app.get("/api/v1/urls/:shortCode/qr", authenticate);

app.post("/api/v1/urls/:shortCode/restore", authenticate);

app.patch("/api/v1/urls/:shortCode", authenticate);

app.delete("/api/v1/urls/:shortCode", authenticate);

// Protected user profile & account security
app.get("/api/v1/users/me", authenticate);
app.patch("/api/v1/users/me", authenticate);
app.delete("/api/v1/users/me", authenticate);
app.post("/api/v1/users/me/password", authenticate);
app.get("/api/v1/users/me/sessions", authenticate);
app.delete("/api/v1/users/me/sessions/:sessionId", authenticate);
app.post("/api/v1/users/auth/logout-all", authenticate);
app.post("/api/v1/users/auth/resend-verification", authenticate);

app.use(dashboardRouter);

app.use("/api/v1/admin", authenticate, requireAdmin);
app.use("/api/v1/admin", adminGatewayRouter);


// URL and User Service proxies
app.use(proxyRouter);

// Redirect Service proxy
app.use(
  createProxyMiddleware({
    target: env.REDIRECT_SERVICE_URL,
    changeOrigin: true,
    xfwd: true,
    proxyTimeout: env.UPSTREAM_REDIRECT_TIMEOUT_MS,
    timeout: env.UPSTREAM_REDIRECT_TIMEOUT_MS,
    pathFilter: (path) => {
      const trimmed = path.replace(/^\/+|\/+$/g, "");
      return (
        !trimmed.includes("/") &&
        isValidShortCode(trimmed) &&
        !isReservedShortCode(trimmed)
      );
    },
    on: {
      error: (error, req, res, target) => {
        handleProxyError(
          error,
          req as express.Request,
          res as express.Response,
          String(target),
        );
      },
    },
  }),
);

// Unknown routes
app.use((_req, _res, next) => {
  next(new AppError(ErrorCode.API_ROUTE_NOT_FOUND));
});

// Centralized error handler — must be last.
app.use(errorHandler);

export { app };
