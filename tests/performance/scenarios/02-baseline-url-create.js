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

const TARGET_RPS = Number(__ENV.TARGET_RPS || 10);

export const options = {
  noConnectionReuse: false,
  summaryTrendStats: SUMMARY_TREND_STATS,
  scenarios: {
    url_create_baseline: {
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
  const payload = JSON.stringify({
    originalUrl: `https://example.com/perf-create/${__VU}-${__ITER}-${Date.now()}`,
  });

  const res = http.post(`${BASE_URL}/api/v1/urls`, payload, {
    headers: {
      "Content-Type": "application/json",
      Cookie: data.cookie,
    },
    tags: { endpoint: "url_create" },
  });

  check(res, {
    "url create status is 201": (r) => r.status === 201,
    "shortCode returned": (r) => {
      try {
        return Boolean(JSON.parse(r.body)?.data?.shortCode);
      } catch {
        return false;
      }
    },
  });
}

export function handleSummary(data) {
  const summary = buildSummaryPayload(
    "phase2-baseline-url-create",
    "baseline-url-create",
    data,
  );
  return {
    "tests/performance/reports/phase2-baseline-url-create.json": JSON.stringify(
      summary,
      null,
      2,
    ),
  };
}
