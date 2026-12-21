#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SEED = JSON.parse(
  readFileSync(resolve(__dirname, "../config/baseline-seed.json"), "utf8"),
);
const REPORT_PATH = resolve(__dirname, "../reports/phase7-data-integrity.json");

const BASE_URL = "http://127.0.0.1:4000";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sh(cmd, input) {
  return execSync(cmd, {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
}

function queryUrlDb(sql) {
  return sh(
    `docker exec -e MYSQL_PWD="\${URL_DB_PASSWORD:-flashurl_local_url_password}" flashurl-mysql mysql -uflashurl_url -D flashurl_urls -N -e "${sql}"`,
  );
}

function queryAnalyticsDb(sql) {
  return sh(
    `docker exec -e MYSQL_PWD="\${ANALYTICS_DB_PASSWORD:-flashurl_local_analytics_password}" flashurl-mysql mysql -uflashurl_analytics -D flashurl_analytics -N -e "${sql}"`,
  );
}

async function loginBenchUser() {
  const res = await fetch(`${BASE_URL}/api/v1/users/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(SEED.user),
  });
  if (!res.ok) throw new Error(`Login failed (${res.status})`);
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function testCustomAliasRace(cookie) {
  console.log("[7.1a] Testing concurrent customAlias race (30 parallel POSTs)...");
  const alias = `race-${Date.now().toString(36).slice(-7)}`;
  const requests = Array.from({ length: 30 }, (_, i) =>
    fetch(`${BASE_URL}/api/v1/urls`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        originalUrl: `https://example.com/race/${i}`,
        customAlias: alias,
      }),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) })),
  );

  const responses = await Promise.all(requests);
  const created = responses.filter((r) => r.status === 201).length;
  const conflicts = responses.filter(
    (r) => r.status === 409 && r.body?.error?.code === "ALIAS_ALREADY_EXISTS",
  ).length;
  const unexpected = responses.filter((r) => r.status !== 201 && r.status !== 409).length;

  const dbRows = Number(
    queryUrlDb(`SELECT COUNT(*) FROM urls WHERE short_code='${alias}';`),
  );

  return {
    alias,
    parallelRequests: 30,
    created201: created,
    conflict409: conflicts,
    unexpectedStatuses: unexpected,
    mysqlRowCount: dbRows,
    pass: created === 1 && conflicts === 29 && unexpected === 0 && dbRows === 1,
  };
}

async function testConcurrentShortCodeUniqueness(cookie) {
  console.log("[7.1b] Testing 100 concurrent random shortCode creations...");
  const tag = `uniq-${Date.now()}`;
  const requests = Array.from({ length: 100 }, (_, i) =>
    fetch(`${BASE_URL}/api/v1/urls`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        originalUrl: `https://example.com/${tag}/${i}`,
      }),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) })),
  );

  const responses = await Promise.all(requests);
  const codes = responses
    .filter((r) => r.status === 201 && r.body?.data?.shortCode)
    .map((r) => r.body.data.shortCode);
  const uniqueCodes = new Set(codes);

  const dbRows = Number(
    queryUrlDb(
      `SELECT COUNT(*) FROM urls WHERE original_url LIKE 'https://example.com/${tag}/%';`,
    ),
  );

  return {
    parallelRequests: 100,
    created201: codes.length,
    uniqueShortCodes: uniqueCodes.size,
    mysqlRowCount: dbRows,
    pass: codes.length === 100 && uniqueCodes.size === 100 && dbRows === 100,
  };
}

async function testLifecycleAndRestoredCacheInvalidation(cookie) {
  console.log("[7.2] Testing lifecycle cache invalidation + url.restored end-to-end...");
  const url1 = `https://example.com/lifecycle-v1-${Date.now()}`;
  const url2 = `https://example.com/lifecycle-v2-${Date.now()}`;

  const createRes = await fetch(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: url1 }),
  });
  const createJson = await createRes.json();
  const shortCode = createJson.data.shortCode;
  const urlId = createJson.data.id;

  // Warm Redis cache
  const warmRes = await fetch(`${BASE_URL}/${shortCode}`, { redirect: "manual" });
  const warmLocation = warmRes.headers.get("location");

  // Update URL -> wait for url.updated cache invalidation
  const patchRes = await fetch(`${BASE_URL}/api/v1/urls/${shortCode}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: url2 }),
  });

  let updatedLocation = null;
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${BASE_URL}/${shortCode}`, { redirect: "manual" });
    if (r.status === 302 && r.headers.get("location") === url2) {
      updatedLocation = r.headers.get("location");
      break;
    }
    await sleep(300);
  }

  // Soft-delete -> wait for url.deleted cache invalidation
  const delRes = await fetch(`${BASE_URL}/api/v1/urls/${shortCode}`, {
    method: "DELETE",
    headers: { Cookie: cookie },
  });

  let statusAfterDelete = null;
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${BASE_URL}/${shortCode}`, { redirect: "manual" });
    if (r.status !== 302) {
      statusAfterDelete = r.status;
      break;
    }
    await sleep(300);
  }

  // Wait for outbox events for this URL to publish + analytics-service to apply deletion
  for (let i = 0; i < 40; i++) {
    const pend = Number(
      queryUrlDb(`SELECT COUNT(*) FROM outbox_events WHERE aggregate_id='${urlId}' AND status!='published';`),
    );
    if (pend === 0) break;
    await sleep(300);
  }
  let deletedAtInAnalyticsWhileDeleted = "";
  for (let i = 0; i < 20; i++) {
    deletedAtInAnalyticsWhileDeleted = queryAnalyticsDb(
      `SELECT CASE WHEN deleted_at IS NULL THEN 'NULL' ELSE 'SET' END FROM url_dimensions WHERE url_id='${urlId}';`,
    );
    if (deletedAtInAnalyticsWhileDeleted === "SET") break;
    await sleep(300);
  }

  // Restore via url.restored -> wait for BOTH redirect-service & analytics-service!
  const restoreRes = await fetch(`${BASE_URL}/api/v1/urls/${shortCode}/restore`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({}),
  });

  let statusAfterRestore = null;
  let locationAfterRestore = null;
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${BASE_URL}/${shortCode}`, { redirect: "manual" });
    if (r.status === 302) {
      statusAfterRestore = r.status;
      locationAfterRestore = r.headers.get("location");
      break;
    }
    await sleep(300);
  }

  let deletedAtAfterRestore = "SET";
  for (let i = 0; i < 20; i++) {
    deletedAtAfterRestore = queryAnalyticsDb(
      `SELECT CASE WHEN deleted_at IS NULL THEN 'NULL' ELSE 'SET' END FROM url_dimensions WHERE url_id='${urlId}';`,
    );
    if (deletedAtAfterRestore === "NULL") break;
    await sleep(300);
  }

  return {
    shortCode,
    urlId,
    warmStatus: warmRes.status,
    warmLocationMatchesV1: warmLocation === url1,
    patchStatus: patchRes.status,
    updatedLocationMatchesV2: updatedLocation === url2,
    deleteStatus: delRes.status,
    redirectStatusAfterDelete: statusAfterDelete,
    analyticsDeletedAtWhileDeleted: deletedAtInAnalyticsWhileDeleted,
    restoreStatus: restoreRes.status,
    redirectStatusAfterRestore: statusAfterRestore,
    locationAfterRestoreMatchesV2: locationAfterRestore === url2,
    analyticsDeletedAtAfterRestore: deletedAtAfterRestore,
    pass:
      warmRes.status === 302 &&
      warmLocation === url1 &&
      updatedLocation === url2 &&
      statusAfterDelete !== null &&
      statusAfterDelete !== 302 &&
      deletedAtInAnalyticsWhileDeleted === "SET" &&
      restoreRes.status === 200 &&
      statusAfterRestore === 302 &&
      locationAfterRestore === url2 &&
      deletedAtAfterRestore === "NULL",
  };
}

async function testConcurrentMutationsConvergence(cookie) {
  console.log("[7.3] Testing concurrent PATCH + DELETE race convergence...");
  const createRes = await fetch(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: `https://example.com/mutate-init-${Date.now()}` }),
  });
  const { shortCode, id: urlId } = (await createRes.json()).data;

  // Warm cache
  await fetch(`${BASE_URL}/${shortCode}`, { redirect: "manual" });

  // Concurrent 5 patches + 1 delete
  const ops = [
    ...Array.from({ length: 5 }, (_, i) =>
      fetch(`${BASE_URL}/api/v1/urls/${shortCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({ originalUrl: `https://example.com/mutate-race-${i}` }),
      }).then((r) => ({ op: "PATCH", status: r.status })),
    ),
    fetch(`${BASE_URL}/api/v1/urls/${shortCode}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    }).then((r) => ({ op: "DELETE", status: r.status })),
  ];

  const results = await Promise.all(ops);

  // Wait for outbox + Kafka eventual consistency convergence
  let pending = 1;
  for (let i = 0; i < 30; i++) {
    pending = Number(
      queryUrlDb(`SELECT COUNT(*) FROM outbox_events WHERE aggregate_id='${urlId}' AND status!='published';`),
    );
    if (pending === 0) break;
    await sleep(300);
  }
  await sleep(1000);

  const dbRow = queryUrlDb(
    `SELECT is_active, original_url, aggregate_version FROM urls WHERE id='${urlId}';`,
  );
  const [dbActive, dbUrl, dbVersion] = dbRow.split(/\t/);

  const analyticsRow = queryAnalyticsDb(
    `SELECT CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END, last_event_at FROM url_dimensions WHERE url_id='${urlId}';`,
  );
  const [anaActive, anaLastEventAt] = analyticsRow.split(/\t/);

  const redirectRes = await fetch(`${BASE_URL}/${shortCode}`, { redirect: "manual" });
  const expectedActive = dbActive === "1";
  const redirectMatchesDb = expectedActive
    ? redirectRes.status === 302 && redirectRes.headers.get("location") === dbUrl
    : redirectRes.status !== 302;

  return {
    shortCode,
    urlId,
    opStatuses: results,
    mysqlState: { isActive: expectedActive, originalUrl: dbUrl, aggregateVersion: Number(dbVersion) },
    analyticsDimensionState: { isActive: anaActive === "1", lastEventAt: anaLastEventAt },
    redirectCheck: { status: redirectRes.status, location: redirectRes.headers.get("location") },
    pass:
      redirectMatchesDb &&
      pending === 0 &&
      (anaActive === "1") === expectedActive,
  };
}

async function pickZeroLagSeedCode() {
  for (const code of SEED.shortCodes.slice(0, 15)) {
    const before = Number(
      queryAnalyticsDb(`SELECT COUNT(*) FROM click_events WHERE short_code='${code}';`),
    );
    await fetch(`${BASE_URL}/${code}`, { redirect: "manual" });
    await sleep(800);
    const after = Number(
      queryAnalyticsDb(`SELECT COUNT(*) FROM click_events WHERE short_code='${code}';`),
    );
    if (after > before) return code;
  }
  return SEED.shortCodes[0];
}

async function testDuplicateKafkaEventIdempotency() {
  console.log("[7.4] Testing duplicate Kafka url.clicked event idempotency...");
  const shortCode = await pickZeroLagSeedCode();
  const eventId = randomUUID();
  const eventPayload = {
    eventId,
    eventType: "url.clicked",
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    aggregateId: shortCode,
    payload: {
      shortCode,
      referrer: "https://example.com/dup-test",
      userAgent: "FlashURL-Integrity-Check/1.0",
      ipAddress: null,
      countryCode: "US",
      region: "CA",
    },
  };

  // Produce exact same eventId TWICE to url.clicked
  const msgLine = `${shortCode}:${JSON.stringify(eventPayload)}\n${shortCode}:${JSON.stringify(eventPayload)}\n`;
  sh(
    `docker exec -i flashurl-kafka /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic url.clicked --property parse.key=true --property key.separator=:`,
    msgLine,
  );

  // Wait up to 15s for consumer commit
  let count = 0;
  for (let i = 0; i < 30; i++) {
    count = Number(
      queryAnalyticsDb(`SELECT COUNT(*) FROM click_events WHERE event_id='${eventId}';`),
    );
    if (count >= 1) break;
    await sleep(500);
  }
  await sleep(1500);
  const finalCount = Number(
    queryAnalyticsDb(`SELECT COUNT(*) FROM click_events WHERE event_id='${eventId}';`),
  );

  return {
    eventId,
    shortCode,
    producedCount: 2,
    persistedRowCount: finalCount,
    pass: finalCount === 1,
  };
}

async function testClickReconciliation(cookie) {
  console.log("[7.5] Testing 100-click end-to-end Kafka -> MySQL reconciliation...");
  // Create up to 8 candidate URLs and select one whose partition currently has zero consumer lag
  const candidates = [];
  for (let i = 0; i < 8; i++) {
    const r = await fetch(`${BASE_URL}/api/v1/urls`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ originalUrl: `https://example.com/reconcile-${Date.now()}-${i}` }),
    });
    candidates.push((await r.json()).data.shortCode);
  }

  await sleep(2500);
  let freshCode = candidates[0];
  let baselineClicks = 0;
  for (const c of candidates) {
    await fetch(`${BASE_URL}/${c}`, { redirect: "manual" });
    await sleep(700);
    const cnt = Number(
      queryAnalyticsDb(`SELECT COUNT(*) FROM click_events WHERE short_code='${c}';`),
    );
    if (cnt === 1) {
      freshCode = c;
      baselineClicks = 1;
      break;
    }
  }

  const N = 100;
  let okRedirects = 0;
  for (let batch = 0; batch < 10; batch++) {
    const resps = await Promise.all(
      Array.from({ length: 10 }, () =>
        fetch(`${BASE_URL}/${freshCode}`, { redirect: "manual" }).then((r) => r.status),
      ),
    );
    okRedirects += resps.filter((s) => s === 302).length;
  }

  const expectedTotal = baselineClicks + okRedirects;
  let persistedClicks = 0;
  const t0 = performance.now();
  while (performance.now() - t0 < 25000) {
    persistedClicks = Number(
      queryAnalyticsDb(`SELECT COUNT(*) FROM click_events WHERE short_code='${freshCode}';`),
    );
    if (persistedClicks >= expectedTotal) break;
    await sleep(500);
  }

  // Also verify analytics API returns matching click count
  const apiRes = await fetch(`${BASE_URL}/api/v1/analytics/${freshCode}`, {
    headers: { Cookie: cookie },
  });
  const apiJson = await apiRes.json().catch(() => null);
  const netPersisted = persistedClicks - baselineClicks;

  return {
    shortCode: freshCode,
    redirectsIssued302: okRedirects,
    mysqlPersistedClicks: netPersisted,
    apiTotalClicks: apiJson?.data?.totalClicks ?? null,
    reconciliationRatePct: Number(((netPersisted / Math.max(1, okRedirects)) * 100).toFixed(2)),
    drainElapsedMs: Math.round(performance.now() - t0),
    pass: okRedirects === N && netPersisted === N && apiJson?.data?.totalClicks === expectedTotal,
  };
}

async function main() {
  const cookie = await loginBenchUser();

  const results = {
    generatedAt: new Date().toISOString(),
    tests: {
      customAliasRace: await testCustomAliasRace(cookie),
      concurrentShortCodes: await testConcurrentShortCodeUniqueness(cookie),
      lifecycleAndRestored: await testLifecycleAndRestoredCacheInvalidation(cookie),
      concurrentMutations: await testConcurrentMutationsConvergence(cookie),
      duplicateKafkaEvent: await testDuplicateKafkaEventIdempotency(),
      clickReconciliation: await testClickReconciliation(cookie),
    },
  };

  writeFileSync(REPORT_PATH, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\nSaved Phase 7 integrity report to ${REPORT_PATH}`);
  console.log(
    JSON.stringify(
      Object.fromEntries(
        Object.entries(results.tests).map(([k, v]) => [k, { pass: v.pass }]),
      ),
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("Data integrity suite failed:", err);
  process.exit(1);
});
