import http from "k6/http";
import { check } from "k6";
import { SharedArray } from "k6/data";
import { Trend } from "k6/metrics";
import {
  BASE_URL,
  SUMMARY_TREND_STATS,
  buildSummaryPayload,
  loginCookieHeader,
} from "../lib/common.js";

const seed = new SharedArray("seed", function () {
  return [JSON.parse(open("../config/baseline-seed.json"))];
})[0];

const TARGET_RPS = Number(__ENV.TARGET_RPS || 50);
const DURATION = __ENV.DURATION || "30s";
const RAMP = __ENV.RAMP || "5s";
const PRE_VUS = Math.min(250, Math.max(25, Math.ceil(TARGET_RPS / 3)));
const MAX_VUS = Math.min(800, Math.max(100, TARGET_RPS));

const redirectLatency = new Trend("op_redirect_duration", true);
const createLatency = new Trend("op_create_duration", true);
const readLatency = new Trend("op_read_duration", true);
const mutateLatency = new Trend("op_mutate_duration", true);

// Per-VU scratch codes so updates/deletes never alter the shared redirect seed pool
const vuCreatedCodes = [];

export const options = {
  noConnectionReuse: false,
  summaryTrendStats: SUMMARY_TREND_STATS,
  scenarios: {
    mixed_load: {
      executor: "ramping-arrival-rate",
      startRate: Math.max(10, Math.floor(TARGET_RPS / 4)),
      timeUnit: "1s",
      preAllocatedVUs: PRE_VUS,
      maxVUs: MAX_VUS,
      stages: [
        { target: TARGET_RPS, duration: RAMP },
        { target: TARGET_RPS, duration: DURATION },
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<100"],
  },
};

export function setup() {
  const cookie = loginCookieHeader(seed.user.email, seed.user.password);
  return { cookie };
}

function pickSeedShortCode() {
  const codes = seed.shortCodes;
  if (Math.random() < 0.7) {
    return codes[Math.floor(Math.random() * Math.min(10, codes.length))];
  }
  return codes[Math.floor(Math.random() * codes.length)];
}

function createScratchUrl(cookie) {
  const res = http.post(
    `${BASE_URL}/api/v1/urls`,
    JSON.stringify({
      originalUrl: `https://example.com/mixed/${__VU}-${__ITER}-${Date.now()}`,
    }),
    {
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      tags: { endpoint: "url_create" },
    },
  );
  createLatency.add(res.timings.duration);
  const ok = check(res, { "create 201": (r) => r.status === 201 });
  if (ok) {
    try {
      const code = JSON.parse(res.body)?.data?.shortCode;
      if (code) {
        if (vuCreatedCodes.length >= 20) vuCreatedCodes.shift();
        vuCreatedCodes.push(code);
      }
    } catch {
      // ignore parse failure
    }
  }
}

export default function (data) {
  const r = Math.random();

  if (r < 0.75) {
    // 75%: Redirect
    const code = pickSeedShortCode();
    const res = http.get(`${BASE_URL}/${code}`, {
      redirects: 0,
      tags: { endpoint: "redirect" },
    });
    redirectLatency.add(res.timings.duration);
    check(res, { "redirect 302": (resp) => resp.status === 302 });
    return;
  }

  if (r < 0.85) {
    // 10%: Create URL
    createScratchUrl(data.cookie);
    return;
  }

  if (r < 0.93) {
    // 8%: List Dashboard URLs
    const res = http.get(`${BASE_URL}/api/v1/dashboard/urls?page=1&limit=10`, {
      headers: { Cookie: data.cookie },
      tags: { endpoint: "dashboard_urls" },
    });
    readLatency.add(res.timings.duration);
    check(res, { "dashboard urls 200": (resp) => resp.status === 200 });
    return;
  }

  if (r < 0.98) {
    // 5%: Analytics Overview
    const res = http.get(`${BASE_URL}/api/v1/analytics/overview`, {
      headers: { Cookie: data.cookie },
      tags: { endpoint: "analytics_overview" },
    });
    readLatency.add(res.timings.duration);
    check(res, { "analytics overview 200": (resp) => resp.status === 200 });
    return;
  }

  // 2%: Update or Soft-Delete scratch URL (never mutates shared seed pool)
  const targetCode = vuCreatedCodes.pop();
  if (!targetCode) {
    createScratchUrl(data.cookie);
    return;
  }

  if (Math.random() < 0.5) {
    const res = http.patch(
      `${BASE_URL}/api/v1/urls/${targetCode}`,
      JSON.stringify({
        originalUrl: `https://example.com/mixed-updated/${__VU}-${__ITER}`,
      }),
      {
        headers: {
          "Content-Type": "application/json",
          Cookie: data.cookie,
        },
        tags: { endpoint: "url_update" },
      },
    );
    mutateLatency.add(res.timings.duration);
    check(res, { "update 200": (resp) => resp.status === 200 });
  } else {
    const res = http.del(`${BASE_URL}/api/v1/urls/${targetCode}`, null, {
      headers: { Cookie: data.cookie },
      tags: { endpoint: "url_delete" },
    });
    mutateLatency.add(res.timings.duration);
    check(res, { "delete 200": (resp) => resp.status === 200 });
  }
}

export function handleSummary(data) {
  const payload = buildSummaryPayload(
    `phase3-mixed-${TARGET_RPS}rps`,
    "load-mixed",
    data,
  );
  payload.targetRps = TARGET_RPS;
  payload.thresholdsPassed = Object.values(data.metrics)
    .filter((m) => m.thresholds)
    .every((m) => Object.values(m.thresholds).every((t) => t.ok));

  const trendSummary = (name) => {
    const v = data.metrics[name]?.values;
    if (!v) return null;
    return {
      count: v.count ?? 0,
      p50: Number((v.med ?? 0).toFixed(3)),
      p95: Number((v["p(95)"] ?? 0).toFixed(3)),
      p99: Number((v["p(99)"] ?? 0).toFixed(3)),
      max: Number((v.max ?? 0).toFixed(3)),
    };
  };

  payload.breakdownMs = {
    redirect: trendSummary("op_redirect_duration"),
    create: trendSummary("op_create_duration"),
    read: trendSummary("op_read_duration"),
    mutate: trendSummary("op_mutate_duration"),
  };

  const prefix = __ENV.REPORT_PREFIX || "phase3";
  return {
    [`tests/performance/reports/${prefix}-mixed-${TARGET_RPS}rps.json`]:
      JSON.stringify(payload, null, 2),
  };
}
