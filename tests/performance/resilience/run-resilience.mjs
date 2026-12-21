#!/usr/bin/env node
import { execSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync, openSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, "../../..");
const SEED = JSON.parse(
  readFileSync(resolve(__dirname, "../config/baseline-seed.json"), "utf8"),
);
const REPORT_PATH = resolve(__dirname, "../reports/phase6-resilience.json");

const BASE_URL = "http://127.0.0.1:4000";
const LOG_DIR = resolve(__dirname, "../reports/logs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sh(cmd) {
  return execSync(cmd, { encoding: "utf8", cwd: ROOT_DIR, stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function getListenerPid(port) {
  try {
    const out = sh(`lsof -ti :${port} -sTCP:LISTEN`);
    return out.split("\n").filter(Boolean)[0] || null;
  } catch {
    return null;
  }
}

function stopServicePort(port) {
  const pid = getListenerPid(port);
  if (!pid) return;
  sh(`kill -TERM ${pid} || true`);
  for (let i = 0; i < 20; i++) {
    try {
      sh(`kill -0 ${pid}`);
      execSync("sleep 0.25");
    } catch {
      return;
    }
  }
  sh(`kill -9 ${pid} || true`);
}

function startCompiledService(serviceName, extraEnv = {}) {
  const svcDir = resolve(ROOT_DIR, "apps", serviceName);
  const logFile = resolve(LOG_DIR, `${serviceName}.log`);
  const outFd = openSync(logFile, "a");
  const child = spawn("node", ["dist/server.js"], {
    cwd: svcDir,
    env: {
      ...process.env,
      NODE_ENV: "production",
      ...extraEnv,
    },
    detached: true,
    stdio: ["ignore", outFd, outFd],
  });
  child.unref();
  return child.pid;
}

async function waitForReady(port, timeoutMs = 40000) {
  const t0 = performance.now();
  while (performance.now() - t0 < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/ready`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.status === 200) {
        return { ok: true, elapsedMs: Math.round(performance.now() - t0) };
      }
    } catch {
      // keep polling
    }
    await sleep(200);
  }
  return { ok: false, elapsedMs: Math.round(performance.now() - t0) };
}

async function loginBenchUser() {
  const res = await fetch(`${BASE_URL}/api/v1/users/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(SEED.user),
  });
  if (!res.ok) throw new Error(`Login failed: ${res.status}`);
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function probeEndpoint(url, opts = {}) {
  const t0 = performance.now();
  try {
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      ...opts,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON (e.g. 302)
    }
    return {
      status: res.status,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      errorCode: json?.error?.code ?? null,
    };
  } catch (err) {
    return {
      status: 0,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      errorCode: err?.name || "FETCH_ERROR",
    };
  }
}

function queryOutboxCounts() {
  const out = sh(
    `docker exec -e MYSQL_PWD="\${URL_DB_PASSWORD:-flashurl_local_url_password}" flashurl-mysql mysql -uflashurl_url -D flashurl_urls -N -e "SELECT status, COUNT(*) FROM outbox_events GROUP BY status;"`,
  );
  const counts = { pending: 0, processing: 0, published: 0, failed: 0 };
  for (const line of out.split("\n")) {
    const [status, cnt] = line.trim().split(/\s+/);
    if (status && cnt) counts[status] = Number(cnt);
  }
  return counts;
}

function queryRedirectClickDroppedCounter() {
  const text = sh("curl -fsS http://127.0.0.1:4002/metrics");
  const getVal = (status) => {
    const m = text.match(
      new RegExp(`flashurl_kafka_events_published_total\\{topic="url\\.clicked",status="${status}",service="redirect-service"\\}\\s+(\\d+)`),
    );
    return m ? Number(m[1]) : 0;
  };
  const cacheErr = (() => {
    const m = text.match(
      /flashurl_redirect_cache_lookups_total\{result="error",service="redirect-service"\}\s+(\d+)/,
    );
    return m ? Number(m[1]) : 0;
  })();
  return {
    clicksSuccess: getVal("success"),
    clicksDropped: getVal("dropped"),
    clicksError: getVal("error"),
    cacheErrors: cacheErr,
  };
}

async function testServiceRestarts(cookie) {
  const results = {};
  const code = SEED.shortCodes[0];

  // 1a. Redirect Service restart
  console.log("[1a] Testing redirect-service (4002) crash/restart...");
  stopServicePort(4002);
  const redDownRedirect = await probeEndpoint(`${BASE_URL}/${code}`);
  const redDownReady = await probeEndpoint("http://127.0.0.1:4002/ready");
  const redDownCreate = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: "https://example.com/resilience/during-red-down" }),
  });

  const redRestartStart = performance.now();
  startCompiledService("redirect-service");
  const redReady = await waitForReady(4002, 45000);
  const redPostRecover = await probeEndpoint(`${BASE_URL}/${code}`);

  results.redirectServiceRestart = {
    whileDown: {
      redirectProbe: redDownRedirect,
      readyStatus: redDownReady.status,
      urlCreateStatus: redDownCreate.status,
    },
    recoveryReadyMs: redReady.elapsedMs,
    readyOk: redReady.ok,
    postRecoveryRedirectStatus: redPostRecover.status,
    totalVerifyMs: Math.round(performance.now() - redRestartStart),
  };

  // 1b. URL Service restart (proves cached redirects stay 100% up!)
  console.log("[1b] Testing url-service (4001) restart...");
  stopServicePort(4001);
  const urlDownRedirects = [];
  for (let i = 0; i < 5; i++) {
    urlDownRedirects.push((await probeEndpoint(`${BASE_URL}/${SEED.shortCodes[i]}`)).status);
  }
  const urlDownCreate = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: "https://example.com/resilience/during-url-down" }),
  });

  startCompiledService("url-service");
  const urlReady = await waitForReady(4001, 45000);
  const urlPostCreate = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: "https://example.com/resilience/after-url-up" }),
  });

  results.urlServiceRestart = {
    whileDown: {
      cachedRedirectStatuses: urlDownRedirects,
      urlCreateProbe: urlDownCreate,
    },
    recoveryReadyMs: urlReady.elapsedMs,
    readyOk: urlReady.ok,
    postRecoveryCreateStatus: urlPostCreate.status,
  };

  // 1c. Analytics Service restart (proves both redirects & URL creates stay 100% up!)
  console.log("[1c] Testing analytics-service (4004) restart...");
  stopServicePort(4004);
  const anaDownRedirect = await probeEndpoint(`${BASE_URL}/${code}`);
  const anaDownCreate = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: "https://example.com/resilience/during-ana-down" }),
  });
  const anaDownOverview = await probeEndpoint(`${BASE_URL}/api/v1/analytics/overview`, {
    headers: { Cookie: cookie },
  });

  startCompiledService("analytics-service");
  const anaReady = await waitForReady(4004, 45000);
  const anaPostOverview = await probeEndpoint(`${BASE_URL}/api/v1/analytics/overview`, {
    headers: { Cookie: cookie },
  });

  results.analyticsServiceRestart = {
    whileDown: {
      redirectStatus: anaDownRedirect.status,
      urlCreateStatus: anaDownCreate.status,
      analyticsOverviewProbe: anaDownOverview,
    },
    recoveryReadyMs: anaReady.elapsedMs,
    readyOk: anaReady.ok,
    postRecoveryOverviewStatus: anaPostOverview.status,
  };

  return results;
}

async function testRedisOutage(cookie) {
  console.log("[2] Testing Redis outage (docker stop/start flashurl-redis)...");
  const beforeCounters = queryRedirectClickDroppedCounter();
  const code = SEED.shortCodes[0];

  // Ensure gateway is running with RATE_LIMIT_ENABLED=false first
  await ensureAllServicesUp();

  // Part A: Redirect fallback via gateway when RATE_LIMIT_ENABLED=false
  sh("docker stop flashurl-redis");
  await sleep(1000);

  const redirectReadyDown = await probeEndpoint("http://127.0.0.1:4002/ready");
  const gatewayReadyDown = await probeEndpoint(`${BASE_URL}/ready`);
  const redirectFallbackViaGateway = [];
  for (let i = 0; i < 5; i++) {
    redirectFallbackViaGateway.push(await probeEndpoint(`${BASE_URL}/${SEED.shortCodes[i]}`));
  }
  const afterCounters = queryRedirectClickDroppedCounter();

  // Recover Redis first before restarting gateway with RATE_LIMIT_ENABLED=true
  const tStart = performance.now();
  sh("docker start flashurl-redis");
  const gwReadyA = await waitForReady(4000, 30000);
  const redReadyA = await waitForReady(4002, 30000);

  // Part B: Verify gateway fails closed with 503 when RATE_LIMIT_ENABLED=true
  stopServicePort(4000);
  startCompiledService("api-gateway", { RATE_LIMIT_ENABLED: "true" });
  await waitForReady(4000, 15000);

  sh("docker stop flashurl-redis");
  await sleep(1000);
  const gatewayFailClosedProbe = await probeEndpoint(`${BASE_URL}/${code}`);

  const tStartB = performance.now();
  sh("docker start flashurl-redis");
  const gwReadyB = await waitForReady(4000, 30000);
  const redReadyB = await waitForReady(4002, 30000);

  // Restore gateway with RATE_LIMIT_ENABLED=false
  stopServicePort(4000);
  startCompiledService("api-gateway", { RATE_LIMIT_ENABLED: "false" });
  await waitForReady(4000, 15000);
  const afterRecoveryRedirect = await probeEndpoint(`${BASE_URL}/${code}`);

  return {
    whileRedisDown: {
      gatewayReadyStatus: gatewayReadyDown.status,
      redirectReadyStatus: redirectReadyDown.status,
      redirectFallbackViaGateway,
      gatewayFailClosedWhenRateLimitEnabled: gatewayFailClosedProbe,
      cacheErrorIncrement: afterCounters.cacheErrors - beforeCounters.cacheErrors,
    },
    recovery: {
      partAGatewayReadyMs: gwReadyA.elapsedMs,
      partARedirectReadyMs: redReadyA.elapsedMs,
      partBGatewayReadyMs: gwReadyB.elapsedMs,
      partBRedirectReadyMs: redReadyB.elapsedMs,
      totalRecoveryMs: Math.round(Math.max(performance.now() - tStartB, gwReadyA.elapsedMs)),
      postRecoveryRedirectStatus: afterRecoveryRedirect.status,
    },
  };
}

async function testKafkaOutage(cookie) {
  console.log("[3] Testing Kafka outage (docker stop/start flashurl-kafka)...");
  const beforeCounters = queryRedirectClickDroppedCounter();
  const code = SEED.shortCodes[0];

  sh("docker stop flashurl-kafka");
  await sleep(1500);

  const redReadyDown = await probeEndpoint("http://127.0.0.1:4002/ready");

  // Redirects must still succeed 100%, and URL creates must still succeed via MySQL Outbox!
  const redirectsWhileDown = [];
  for (let i = 0; i < 10; i++) {
    redirectsWhileDown.push(await probeEndpoint(`${BASE_URL}/${code}`));
  }

  const createsWhileDown = [];
  for (let i = 0; i < 5; i++) {
    createsWhileDown.push(
      await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify({
          originalUrl: `https://example.com/resilience-kafka-down/${Date.now()}-${i}`,
        }),
      }),
    );
  }

  await sleep(2500);
  const outboxWhileDown = queryOutboxCounts();
  const midCounters = queryRedirectClickDroppedCounter();

  // Start Kafka and measure recovery + full outbox drain
  const tStart = performance.now();
  sh("docker start flashurl-kafka");
  const redReady = await waitForReady(4002, 60000);
  const anaReady = await waitForReady(4004, 60000);

  // Wait up to 30s for outbox pending rows to drain completely
  let outboxAfter = queryOutboxCounts();
  const drainStart = performance.now();
  while (outboxAfter.pending > 0 && performance.now() - drainStart < 30000) {
    await sleep(500);
    outboxAfter = queryOutboxCounts();
  }
  const outboxDrainMs = Math.round(performance.now() - tStart);

  // Verify redirect click publishing resumes cleanly
  await probeEndpoint(`${BASE_URL}/${code}`);
  await sleep(500);
  const afterCounters = queryRedirectClickDroppedCounter();

  return {
    whileKafkaDown: {
      redirectReadyStatus: redReadyDown.status,
      redirectsSucceeded: redirectsWhileDown.filter((r) => r.status === 302).length,
      totalRedirectProbes: redirectsWhileDown.length,
      createsSucceeded: createsWhileDown.filter((r) => r.status === 201).length,
      totalCreateProbes: createsWhileDown.length,
      outboxPendingQueued: outboxWhileDown.pending,
      clicksDroppedOrErrored:
        (midCounters.clicksDropped - beforeCounters.clicksDropped) +
        (midCounters.clicksError - beforeCounters.clicksError),
    },
    recovery: {
      redirectReadyOk: redReady.ok,
      analyticsReadyOk: anaReady.ok,
      redirectReadyMs: redReady.elapsedMs,
      analyticsReadyMs: anaReady.elapsedMs,
      outboxPendingAfterDrain: outboxAfter.pending,
      outboxDrainTotalMs: outboxDrainMs,
      postRecoveryClickPublishedDelta:
        afterCounters.clicksSuccess - midCounters.clicksSuccess,
    },
  };
}

async function testMysqlOutage(cookie) {
  console.log("[4] Testing MySQL outage (docker stop/start flashurl-mysql)...");
  const warmCode = SEED.shortCodes[0];
  // Warm code first
  await probeEndpoint(`${BASE_URL}/${warmCode}`);

  sh("docker stop flashurl-mysql");
  await sleep(1500);

  const urlReadyDown = await probeEndpoint("http://127.0.0.1:4001/ready");
  const userReadyDown = await probeEndpoint("http://127.0.0.1:4003/ready");
  const anaReadyDown = await probeEndpoint("http://127.0.0.1:4004/ready");

  // Warm Redis-cached redirects MUST still work 100%!
  const cachedRedirects = [];
  for (let i = 0; i < 5; i++) {
    cachedRedirects.push(await probeEndpoint(`${BASE_URL}/${SEED.shortCodes[i]}`));
  }

  // Uncached code + DB write + DB read should fail gracefully without process crash
  const uncachedRedirect = await probeEndpoint(`${BASE_URL}/zz00uncached`);
  const createWhileDown = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: "https://example.com/resilience-mysql-down" }),
  });
  const dashboardWhileDown = await probeEndpoint(`${BASE_URL}/api/v1/dashboard/urls?page=1&limit=10`, {
    headers: { Cookie: cookie },
  });

  // Ensure no services crashed
  const healthStatuses = {};
  for (const [name, port] of [
    ["api-gateway", 4000],
    ["url-service", 4001],
    ["redirect-service", 4002],
    ["user-service", 4003],
    ["analytics-service", 4004],
  ]) {
    healthStatuses[name] = (await probeEndpoint(`http://127.0.0.1:${port}/health`)).status;
  }

  const tStart = performance.now();
  sh("docker start flashurl-mysql");
  // Wait for mysql container health first
  for (let i = 0; i < 60; i++) {
    try {
      const state = sh(`docker inspect -f '{{.State.Health.Status}}' flashurl-mysql`);
      if (state === "healthy") break;
    } catch {
      // keep polling
    }
    await sleep(500);
  }

  const urlReady = await waitForReady(4001, 20000);
  const userReady = await waitForReady(4003, 20000);
  const anaReady = await waitForReady(4004, 20000);
  const postCreate = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ originalUrl: "https://example.com/resilience-mysql-recovered" }),
  });

  return {
    whileMysqlDown: {
      urlReadyStatus: urlReadyDown.status,
      userReadyStatus: userReadyDown.status,
      analyticsReadyStatus: anaReadyDown.status,
      cachedRedirectStatuses: cachedRedirects.map((r) => r.status),
      uncachedRedirectProbe: uncachedRedirect,
      createProbe: createWhileDown,
      dashboardProbe: dashboardWhileDown,
      allProcessesAliveHealthStatuses: healthStatuses,
    },
    recovery: {
      totalMysqlAndServicesReadyMs: Math.round(performance.now() - tStart),
      urlReady,
      userReady,
      anaReady,
      postRecoveryCreateStatus: postCreate.status,
    },
  };
}

async function testToxiproxy(cookie) {
  console.log("[5] Testing Toxiproxy latency (+300ms) and connection fault injection...");
  const toxi = spawn("toxiproxy-server", ["-host", "127.0.0.1", "-port", "8474"], {
    stdio: "ignore",
  });
  await sleep(800);

  try {
    // Create proxy 127.0.0.1:14001 -> 127.0.0.1:4001
    await fetch("http://127.0.0.1:8474/proxies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "url_service",
        listen: "127.0.0.1:14001",
        upstream: "127.0.0.1:4001",
      }),
    });

    // Restart gateway pointing URL_SERVICE_URL -> toxiproxy:14001
    stopServicePort(4000);
    startCompiledService("api-gateway", {
      RATE_LIMIT_ENABLED: "false",
      URL_SERVICE_URL: "http://127.0.0.1:14001",
    });
    await waitForReady(4000, 15000);

    // 5a. Baseline without toxic
    const baselineCreate = [];
    for (let i = 0; i < 5; i++) {
      baselineCreate.push(
        await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: cookie },
          body: JSON.stringify({ originalUrl: `https://example.com/toxi-base/${i}` }),
        }),
      );
    }

    // 5b. Inject +300ms latency +-50ms jitter on downstream url_service
    await fetch("http://127.0.0.1:8474/proxies/url_service/toxics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "latency_300ms",
        type: "latency",
        stream: "downstream",
        attributes: { latency: 300, jitter: 50 },
      }),
    });

    const slowCreates = [];
    const redirectsDuringSlowUrl = [];
    for (let i = 0; i < 5; i++) {
      slowCreates.push(
        await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: cookie },
          body: JSON.stringify({ originalUrl: `https://example.com/toxi-slow/${i}` }),
        }),
      );
      redirectsDuringSlowUrl.push(await probeEndpoint(`${BASE_URL}/${SEED.shortCodes[i]}`));
    }

    // 5c. Remove latency toxic, inject reset_peer fault
    await fetch("http://127.0.0.1:8474/proxies/url_service/toxics/latency_300ms", {
      method: "DELETE",
    });
    await fetch("http://127.0.0.1:8474/proxies/url_service/toxics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "reset_fault",
        type: "reset_peer",
        stream: "downstream",
        attributes: { timeout: 0 },
      }),
    });

    const faultedCreate = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ originalUrl: "https://example.com/toxi-fault" }),
    });
    const redirectDuringFault = await probeEndpoint(`${BASE_URL}/${SEED.shortCodes[0]}`);

    // Remove fault and verify recovery
    await fetch("http://127.0.0.1:8474/proxies/url_service/toxics/reset_fault", {
      method: "DELETE",
    });
    const recoveredCreate = await probeEndpoint(`${BASE_URL}/api/v1/urls`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ originalUrl: "https://example.com/toxi-recovered" }),
    });

    return {
      baselineCreateMs: baselineCreate.map((r) => r.durationMs),
      latency300msInjected: {
        createStatuses: slowCreates.map((r) => r.status),
        createDurationsMs: slowCreates.map((r) => r.durationMs),
        redirectIsolationStatuses: redirectsDuringSlowUrl.map((r) => r.status),
        redirectIsolationDurationsMs: redirectsDuringSlowUrl.map((r) => r.durationMs),
      },
      resetPeerFaultInjected: {
        urlCreateProbe: faultedCreate,
        redirectIsolationProbe: redirectDuringFault,
      },
      postToxicRemoval: {
        recoveredCreateProbe: recoveredCreate,
      },
    };
  } finally {
    toxi.kill("SIGTERM");
    // Restore standard gateway pointing straight at 4001
    stopServicePort(4000);
    startCompiledService("api-gateway", { RATE_LIMIT_ENABLED: "false" });
    await waitForReady(4000, 15000);
  }
}

async function ensureAllServicesUp() {
  const ports = [
    ["api-gateway", 4000, { RATE_LIMIT_ENABLED: "false" }],
    ["url-service", 4001, {}],
    ["redirect-service", 4002, {}],
    ["user-service", 4003, {}],
    ["analytics-service", 4004, {}],
  ];
  for (const [name, port, extra] of ports) {
    if (!getListenerPid(port)) {
      startCompiledService(name, extra);
    }
  }
  for (const [, port] of ports) {
    await waitForReady(port, 45000);
  }
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith("--scenario="))?.split("=")[1] || "all";
  await ensureAllServicesUp();
  let report = {};
  try {
    report = JSON.parse(readFileSync(REPORT_PATH, "utf8"));
  } catch {
    report = { generatedAt: new Date().toISOString(), scenarios: {} };
  }

  const cookie = await loginBenchUser();

  if (arg === "restarts" || arg === "all") {
    report.scenarios.serviceRestarts = await testServiceRestarts(cookie);
  }
  if (arg === "redis" || arg === "all") {
    report.scenarios.redisOutage = await testRedisOutage(cookie);
  }
  if (arg === "kafka" || arg === "all") {
    report.scenarios.kafkaOutage = await testKafkaOutage(cookie);
  }
  if (arg === "mysql" || arg === "all") {
    report.scenarios.mysqlOutage = await testMysqlOutage(cookie);
  }
  if (arg === "toxiproxy" || arg === "all") {
    report.scenarios.toxiproxy = await testToxiproxy(cookie);
  }

  report.generatedAt = new Date().toISOString();
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\nSaved Phase 6 resilience results to ${REPORT_PATH}`);
}

main().catch((err) => {
  console.error("Resilience test failed:", err);
  process.exit(1);
});
