import http from "k6/http";

export const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:4000";

export const SUMMARY_TREND_STATS = [
  "avg",
  "min",
  "med",
  "max",
  "p(90)",
  "p(95)",
  "p(99)",
];

/**
 * Authenticates via API Gateway and returns a Cookie header containing flashurl_access.
 */
export function loginCookieHeader(email, password, baseUrl = BASE_URL) {
  const res = http.post(
    `${baseUrl}/api/v1/users/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { "Content-Type": "application/json" } },
  );

  if (res.status !== 200) {
    throw new Error(`Setup login failed (${res.status}): ${res.body}`);
  }

  const accessCookie = res.cookies.flashurl_access?.[0]?.value;
  if (!accessCookie) {
    throw new Error("Setup login did not receive flashurl_access cookie.");
  }

  return `flashurl_access=${accessCookie}`;
}

/**
 * Builds structured JSON summary for reproducible benchmark comparison.
 */
export function buildSummaryPayload(testId, category, data) {
  const duration = data.metrics.http_req_duration?.values || {};
  const reqs = data.metrics.http_reqs?.values || {};
  const failed = data.metrics.http_req_failed?.values || {};
  const dropped = data.metrics.dropped_iterations?.values || {};

  return {
    testId,
    category,
    timestamp: new Date().toISOString(),
    metrics: {
      totalRequests: reqs.count ?? 0,
      achievedRps: Number((reqs.rate ?? 0).toFixed(2)),
      errorRate: Number((failed.rate ?? 0).toFixed(6)),
      droppedIterations: dropped.count ?? 0,
      latencyMs: {
        avg: Number((duration.avg ?? 0).toFixed(3)),
        p50: Number((duration.med ?? 0).toFixed(3)),
        p90: Number((duration["p(90)"] ?? 0).toFixed(3)),
        p95: Number((duration["p(95)"] ?? 0).toFixed(3)),
        p99: Number((duration["p(99)"] ?? 0).toFixed(3)),
        max: Number((duration.max ?? 0).toFixed(3)),
      },
    },
    thresholds: data.root_group ? undefined : undefined,
    raw: data,
  };
}
