#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEED_OUTPUT_PATH = resolve(__dirname, "../config/baseline-seed.json");

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:4000";
const EMAIL = process.env.BENCH_USER_EMAIL || "bench-user@flashurl.test";
const PASSWORD = process.env.BENCH_USER_PASSWORD || "BenchPass!2026";
const NAME = "FlashURL Benchmark User";
const TARGET_POOL_SIZE = Number(process.env.SEED_COUNT || 50);

function extractCookieHeader(setCookieHeaders) {
  if (!Array.isArray(setCookieHeaders) || setCookieHeaders.length === 0) {
    return "";
  }
  return setCookieHeaders.map((c) => c.split(";")[0]).join("; ");
}

async function loginOrRegister() {
  let loginRes = await fetch(`${BASE_URL}/api/v1/users/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });

  if (loginRes.status === 401 || loginRes.status === 404) {
    const regRes = await fetch(`${BASE_URL}/api/v1/users/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: NAME, email: EMAIL, password: PASSWORD }),
    });
    if (!regRes.ok && regRes.status !== 409) {
      throw new Error(
        `Registration failed (${regRes.status}): ${await regRes.text()}`,
      );
    }

    loginRes = await fetch(`${BASE_URL}/api/v1/users/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    });
  }

  if (!loginRes.ok) {
    throw new Error(`Login failed (${loginRes.status}): ${await loginRes.text()}`);
  }

  const getSetCookie =
    typeof loginRes.headers.getSetCookie === "function"
      ? loginRes.headers.getSetCookie()
      : [loginRes.headers.get("set-cookie")].filter(Boolean);

  const cookie = extractCookieHeader(getSetCookie);
  if (!cookie.includes("flashurl_access=")) {
    throw new Error("Login succeeded but flashurl_access cookie was not returned.");
  }

  return cookie;
}

async function fetchExistingCodes(cookie) {
  const res = await fetch(
    `${BASE_URL}/api/v1/urls?status=active&limit=100&page=1`,
    { headers: { Cookie: cookie } },
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch URLs (${res.status}): ${await res.text()}`);
  }
  const body = await res.json();
  const items = Array.isArray(body?.data)
    ? body.data
    : Array.isArray(body?.data?.items)
      ? body.data.items
      : [];

  return items
    .filter((u) => typeof u.originalUrl === "string" && u.originalUrl.includes("example.com/bench-seed/"))
    .map((u) => u.shortCode);
}

async function createSeedUrl(cookie, index) {
  const res = await fetch(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify({
      originalUrl: `https://example.com/bench-seed/item-${String(index).padStart(3, "0")}`,
    }),
  });
  if (!res.ok) {
    throw new Error(`Failed to create seed URL #${index} (${res.status}): ${await res.text()}`);
  }
  const body = await res.json();
  return body.data.shortCode;
}

async function main() {
  const cookie = await loginOrRegister();
  const existing = await fetchExistingCodes(cookie);
  const shortCodes = [...existing];

  while (shortCodes.length < TARGET_POOL_SIZE) {
    const code = await createSeedUrl(cookie, shortCodes.length + 1);
    shortCodes.push(code);
  }

  const seedData = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    user: { email: EMAIL, password: PASSWORD },
    shortCodes: shortCodes.slice(0, TARGET_POOL_SIZE),
    invalidCode: "zz00nonexist",
  };

  writeFileSync(SEED_OUTPUT_PATH, `${JSON.stringify(seedData, null, 2)}\n`);
  console.log(
    `Seed ready: ${seedData.shortCodes.length} active URLs written to ${SEED_OUTPUT_PATH}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
