import http from "k6/http";
import { check } from "k6";
import { SharedArray } from "k6/data";
import {
  BASE_URL,
  SUMMARY_TREND_STATS,
  buildSummaryPayload,
  loginCookieHeader,
} from "../lib/common.js";

const seed = new SharedArray("seed", function () {
  return [JSON.parse(open("../config/baseline-seed.json"))];
})[0];

const TARGET_RPS = Number(__ENV.TARGET_RPS || 20);

export const options = {
  noConnectionReuse: false,
  summaryTrendStats: SUMMARY_TREND_STATS,
  scenarios: {
    read_api_baseline: {
      executor: "constant-arrival-rate",
      rate: TARGET_RPS,
      timeUnit: "1s",
      duration: "30s",
      preAllocatedVUs: 10,
      maxVUs: 40,
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<200", "p(99)<400"],
  },
};

export function setup() {
  const cookie = loginCookieHeader(seed.user.email, seed.user.password);
  return { cookie };
}

export default function (data) {
  const headers = { Cookie: data.cookie };

  if (__ITER % 2 === 0) {
    const res = http.get(`${BASE_URL}/api/v1/dashboard/urls?page=1&limit=10`, {
      headers,
      tags: { endpoint: "dashboard_urls" },
    });
    check(res, {
      "dashboard urls 200": (r) => r.status === 200,
    });
  } else {
    const res = http.get(`${BASE_URL}/api/v1/analytics/overview`, {
      headers,
      tags: { endpoint: "analytics_overview" },
    });
    check(res, {
      "analytics overview 200": (r) => r.status === 200,
    });
  }
}

export function handleSummary(data) {
  const summary = buildSummaryPayload(
    "phase2-baseline-read-api",
    "baseline-read-api",
    data,
  );
  return {
    "tests/performance/reports/phase2-baseline-read-api.json": JSON.stringify(
      summary,
      null,
      2,
    ),
  };
}
