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

const SPIKE_MODE = __ENV.SPIKE_MODE || "redirect"; // "redirect" | "mixed"
const BASE_RPS = Number(__ENV.BASE_RPS || 100);
const SPIKE_RPS = Number(__ENV.SPIKE_RPS || (SPIKE_MODE === "redirect" ? 1500 : 1000));

const vuCreatedCodes = [];

export const options = {
  noConnectionReuse: false,
  summaryTrendStats: SUMMARY_TREND_STATS,
  scenarios: {
    spike_profile: {
      executor: "ramping-arrival-rate",
      startRate: BASE_RPS,
      timeUnit: "1s",
      preAllocatedVUs: 250,
      maxVUs: 900,
      stages: [
        { target: BASE_RPS, duration: "10s" },
        { target: SPIKE_RPS, duration: "2s" },
        { target: SPIKE_RPS, duration: "15s" },
        { target: BASE_RPS, duration: "2s" },
        { target: BASE_RPS, duration: "25s" },
      ],
    },
  },
};

export function setup() {
  if (SPIKE_MODE !== "mixed") {
    return { cookie: "" };
  }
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

export default function (data) {
  if (SPIKE_MODE === "redirect") {
    const code = pickSeedShortCode();
    const res = http.get(`${BASE_URL}/${code}`, {
      redirects: 0,
      tags: { endpoint: "redirect" },
    });
    check(res, { "redirect 302": (r) => r.status === 302 });
    return;
  }

  const r = Math.random();
  if (r < 0.75) {
    const code = pickSeedShortCode();
    const res = http.get(`${BASE_URL}/${code}`, {
      redirects: 0,
      tags: { endpoint: "redirect" },
    });
    check(res, { "redirect 302": (resp) => resp.status === 302 });
  } else if (r < 0.85) {
    const res = http.post(
      `${BASE_URL}/api/v1/urls`,
      JSON.stringify({
        originalUrl: `https://example.com/spike/${__VU}-${__ITER}-${Date.now()}`,
      }),
      {
        headers: { "Content-Type": "application/json", Cookie: data.cookie },
        tags: { endpoint: "url_create" },
      },
    );
    const ok = check(res, { "create 201": (resp) => resp.status === 201 });
    if (ok) {
      try {
        const code = JSON.parse(res.body)?.data?.shortCode;
        if (code) {
          if (vuCreatedCodes.length >= 20) vuCreatedCodes.shift();
          vuCreatedCodes.push(code);
        }
      } catch {
        // ignore
      }
    }
  } else if (r < 0.93) {
    const res = http.get(`${BASE_URL}/api/v1/dashboard/urls?page=1&limit=10`, {
      headers: { Cookie: data.cookie },
      tags: { endpoint: "dashboard_urls" },
    });
    check(res, { "dashboard urls 200": (resp) => resp.status === 200 });
  } else if (r < 0.98) {
    const res = http.get(`${BASE_URL}/api/v1/analytics/overview`, {
      headers: { Cookie: data.cookie },
      tags: { endpoint: "analytics_overview" },
    });
    check(res, { "analytics overview 200": (resp) => resp.status === 200 });
  } else {
    const targetCode = vuCreatedCodes.pop();
    if (!targetCode) {
      const res = http.get(`${BASE_URL}/${pickSeedShortCode()}`, { redirects: 0 });
      check(res, { "redirect 302": (resp) => resp.status === 302 });
    } else {
      const res = http.del(`${BASE_URL}/api/v1/urls/${targetCode}`, null, {
        headers: { Cookie: data.cookie },
        tags: { endpoint: "url_delete" },
      });
      check(res, { "delete 200": (resp) => resp.status === 200 });
    }
  }
}

export function handleSummary(data) {
  const payload = buildSummaryPayload(
    `phase4-spike-${SPIKE_MODE}-${SPIKE_RPS}rps`,
    `spike-${SPIKE_MODE}`,
    data,
  );
  payload.baseRps = BASE_RPS;
  payload.spikeRps = SPIKE_RPS;
  const prefix = __ENV.REPORT_PREFIX || "phase4";
  return {
    [`tests/performance/reports/${prefix}-spike-${SPIKE_MODE}-${SPIKE_RPS}rps.json`]:
      JSON.stringify(payload, null, 2),
  };
}
