import http from "k6/http";
import { check } from "k6";
import { SharedArray } from "k6/data";
import { BASE_URL, SUMMARY_TREND_STATS, buildSummaryPayload } from "../lib/common.js";

const seed = new SharedArray("seed", function () {
  return [JSON.parse(open("../config/baseline-seed.json"))];
})[0];

const TARGET_RPS = Number(__ENV.TARGET_RPS || 50);

export const options = {
  noConnectionReuse: false,
  summaryTrendStats: SUMMARY_TREND_STATS,
  scenarios: {
    cold_warmup: {
      executor: "constant-arrival-rate",
      rate: 15,
      timeUnit: "1s",
      duration: "5s",
      preAllocatedVUs: 10,
      maxVUs: 30,
      exec: "runWarmup",
    },
    warm_baseline: {
      executor: "constant-arrival-rate",
      rate: TARGET_RPS,
      timeUnit: "1s",
      duration: "30s",
      startTime: "6s",
      preAllocatedVUs: 25,
      maxVUs: 100,
      exec: "runWarmRedirect",
    },
  },
  thresholds: {
    "http_req_failed{scenario:warm_baseline}": ["rate<0.01"],
    "http_req_duration{scenario:warm_baseline}": ["p(95)<50", "p(99)<100"],
  },
};

function pickShortCode(warmWeighted = true) {
  const codes = seed.shortCodes;
  if (!warmWeighted) {
    return codes[__ITER % codes.length];
  }
  // 70% traffic hits top 10 hot links, 30% spread across full pool
  if (Math.random() < 0.7) {
    return codes[Math.floor(Math.random() * Math.min(10, codes.length))];
  }
  return codes[Math.floor(Math.random() * codes.length)];
}

export function runWarmup() {
  const code = pickShortCode(false);
  const res = http.get(`${BASE_URL}/${code}`, {
    redirects: 0,
    tags: { phase: "warmup" },
  });
  check(res, {
    "warmup status is 302": (r) => r.status === 302,
  });
}

export function runWarmRedirect() {
  const code = pickShortCode(true);
  const res = http.get(`${BASE_URL}/${code}`, {
    redirects: 0,
    tags: { phase: "warm_baseline" },
  });
  check(res, {
    "redirect status is 302": (r) => r.status === 302,
    "redirect Location header present": (r) => Boolean(r.headers.Location),
  });
}

export function handleSummary(data) {
  const warmData = {
    ...data,
    metrics: {
      ...data.metrics,
      http_req_duration:
        data.metrics["http_req_duration{scenario:warm_baseline}"] ||
        data.metrics.http_req_duration,
      http_req_failed:
        data.metrics["http_req_failed{scenario:warm_baseline}"] ||
        data.metrics.http_req_failed,
    },
  };
  const summary = buildSummaryPayload(
    "phase2-baseline-redirect",
    "baseline-redirect",
    warmData,
  );
  return {
    "tests/performance/reports/phase2-baseline-redirect.json": JSON.stringify(
      summary,
      null,
      2,
    ),
  };
}
