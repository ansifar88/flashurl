import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  Counter,
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from "prom-client";

export interface ServiceMetrics {
  registry: Registry;
  httpRequestsTotal: Counter<"method" | "route" | "status_code">;
  httpRequestDurationSeconds: Histogram<"method" | "route" | "status_code">;
  redirectCacheLookupsTotal: Counter<"result">;
  kafkaEventsPublishedTotal: Counter<"topic" | "status">;
  kafkaEventsConsumedTotal: Counter<"topic" | "status">;
  outboxPendingEvents: Gauge<string>;
  httpMetricsMiddleware: RequestHandler;
  metricsHandler: RequestHandler;
}

const DEFAULT_DURATION_BUCKETS = [
  0.002, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5,
];

function resolveNormalizedRoute(req: Request): string {
  if (req.route?.path) {
    const routePath =
      typeof req.route.path === "string" ? req.route.path : String(req.route.path);
    return `${req.baseUrl}${routePath}` || "/";
  }

  if (req.baseUrl) {
    return `${req.baseUrl}/*`;
  }

  const path = req.path || "/";
  if (path === "/health" || path === "/ready" || path === "/metrics") {
    return path;
  }

  if (path.startsWith("/api/v1/urls")) return "/api/v1/urls/*";
  if (path.startsWith("/api/v1/users")) return "/api/v1/users/*";
  if (path.startsWith("/api/v1/analytics")) return "/api/v1/analytics/*";
  if (path.startsWith("/api/v1/dashboard")) return "/api/v1/dashboard/*";
  if (path.startsWith("/api/v1/admin")) return "/api/v1/admin/*";
  if (path.startsWith("/internal/")) return "/internal/*";

  // Collapse top-level short-code redirect requests (e.g. GET /abc1234) into one series.
  const trimmed = path.replace(/^\/+|\/+$/g, "");
  if (trimmed.length > 0 && !trimmed.includes("/")) {
    return "/:shortCode";
  }

  return "/unmatched";
}

/**
 * Creates a per-service Prometheus registry with Node.js runtime metrics,
 * HTTP latency/throughput histograms, and domain observability counters.
 */
export function createServiceMetrics(serviceName: string): ServiceMetrics {
  const registry = new Registry();
  registry.setDefaultLabels({ service: serviceName });

  collectDefaultMetrics({
    register: registry,
    prefix: "flashurl_nodejs_",
  });

  const httpRequestsTotal = new Counter({
    name: "flashurl_http_requests_total",
    help: "Total HTTP requests handled by the service",
    labelNames: ["method", "route", "status_code"] as const,
    registers: [registry],
  });

  const httpRequestDurationSeconds = new Histogram({
    name: "flashurl_http_request_duration_seconds",
    help: "HTTP request duration in seconds",
    labelNames: ["method", "route", "status_code"] as const,
    buckets: DEFAULT_DURATION_BUCKETS,
    registers: [registry],
  });

  const redirectCacheLookupsTotal = new Counter({
    name: "flashurl_redirect_cache_lookups_total",
    help: "Redis redirect cache lookup outcomes (hit, miss, error)",
    labelNames: ["result"] as const,
    registers: [registry],
  });

  const kafkaEventsPublishedTotal = new Counter({
    name: "flashurl_kafka_events_published_total",
    help: "Kafka events published or dropped by service producers",
    labelNames: ["topic", "status"] as const,
    registers: [registry],
  });

  const kafkaEventsConsumedTotal = new Counter({
    name: "flashurl_kafka_events_consumed_total",
    help: "Kafka events processed or sent to DLQ by service consumers",
    labelNames: ["topic", "status"] as const,
    registers: [registry],
  });

  const outboxPendingEvents = new Gauge({
    name: "flashurl_outbox_pending_events",
    help: "Current number of unpublished outbox events waiting in MySQL",
    registers: [registry],
  });

  const httpMetricsMiddleware: RequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    if (req.path === "/metrics") {
      next();
      return;
    }

    const startNs = process.hrtime.bigint();

    res.on("finish", () => {
      const durationSeconds = Number(process.hrtime.bigint() - startNs) / 1e9;
      const labels = {
        method: req.method,
        route: resolveNormalizedRoute(req),
        status_code: String(res.statusCode),
      };

      httpRequestsTotal.inc(labels);
      httpRequestDurationSeconds.observe(labels, durationSeconds);
    });

    next();
  };

  const metricsHandler: RequestHandler = async (_req, res) => {
    res.setHeader("Content-Type", registry.contentType);
    res.status(200).end(await registry.metrics());
  };

  return {
    registry,
    httpRequestsTotal,
    httpRequestDurationSeconds,
    redirectCacheLookupsTotal,
    kafkaEventsPublishedTotal,
    kafkaEventsConsumedTotal,
    outboxPendingEvents,
    httpMetricsMiddleware,
    metricsHandler,
  };
}
