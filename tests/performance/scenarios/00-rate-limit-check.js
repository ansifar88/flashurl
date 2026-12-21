import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";
import { BASE_URL } from "../lib/common.js";

const rateLimitedResponses = new Counter("rate_limited_responses");
const allowedResponses = new Counter("allowed_responses");

http.setResponseCallback(http.expectedStatuses(404, 429));

export const options = {
  scenarios: {
    rate_limit_burst: {
      executor: "shared-iterations",
      vus: 10,
      iterations: 330,
      maxDuration: "30s",
    },
  },
  thresholds: {
    rate_limited_responses: ["count>0"],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/api/v1/urls/zz00nonexist`, {
    tags: { endpoint: "rate_limit_probe" },
  });

  if (res.status === 429) {
    rateLimitedResponses.add(1);
    check(res, {
      "429 has Retry-After header": (r) => Boolean(r.headers["Retry-After"]),
      "429 has RATE_LIMIT_EXCEEDED code": (r) => {
        try {
          return JSON.parse(r.body)?.error?.code === "RATE_LIMIT_EXCEEDED";
        } catch {
          return false;
        }
      },
    });
  } else {
    allowedResponses.add(1);
    check(res, {
      "non-429 has X-RateLimit-Limit header": (r) =>
        Boolean(r.headers["X-Ratelimit-Limit"] || r.headers["X-RateLimit-Limit"]),
    });
  }
}

export function handleSummary(data) {
  return {
    "tests/performance/reports/phase2-rate-limit-check.json": JSON.stringify(
      data,
      null,
      2,
    ),
  };
}
