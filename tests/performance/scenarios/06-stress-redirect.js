import http from "k6/http";
import { check } from "k6";
import { SharedArray } from "k6/data";
import {
  BASE_URL,
  SUMMARY_TREND_STATS,
  buildSummaryPayload,
} from "../lib/common.js";

const seed = new SharedArray("seed", function () {
  return [JSON.parse(open("../config/baseline-seed.json"))];
})[0];

const TARGET_RPS = Number(__ENV.TARGET_RPS || 1500);
const DURATION = __ENV.DURATION || "20s";
const RAMP = __ENV.RAMP || "5s";
const PRE_VUS = Math.min(400, Math.max(50, Math.ceil(TARGET_RPS / 5)));
const MAX_VUS = Math.min(1200, Math.max(200, Math.ceil(TARGET_RPS * 0.8)));

export const options = {
  noConnectionReuse: false,
  summaryTrendStats: SUMMARY_TREND_STATS,
  scenarios: {
    redirect_stress: {
      executor: "ramping-arrival-rate",
      startRate: Math.max(100, Math.floor(TARGET_RPS / 4)),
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
    http_req_duration: ["p(95)<50", "p(99)<100"],
  },
};

function pickShortCode() {
  const codes = seed.shortCodes;
  if (Math.random() < 0.7) {
    return codes[Math.floor(Math.random() * Math.min(10, codes.length))];
  }
  return codes[Math.floor(Math.random() * codes.length)];
}

export default function () {
  const code = pickShortCode();
  const res = http.get(`${BASE_URL}/${code}`, {
    redirects: 0,
    tags: { endpoint: "redirect", target_rps: String(TARGET_RPS) },
  });

  check(res, {
    "redirect 302": (r) => r.status === 302,
  });
}

export function handleSummary(data) {
  const payload = buildSummaryPayload(
    `phase4-stress-redirect-${TARGET_RPS}rps`,
    "stress-redirect",
    data,
  );
  payload.targetRps = TARGET_RPS;
  payload.thresholdsPassed = Object.values(data.metrics)
    .filter((m) => m.thresholds)
    .every((m) => Object.values(m.thresholds).every((t) => t.ok));

  return {
    [`tests/performance/reports/phase4-stress-redirect-${TARGET_RPS}rps.json`]:
      JSON.stringify(payload, null, 2),
  };
}
