# FlashURL Phase 2 Baseline Report

- **Date:** 2026-12-22
- **Git Commit:** `35ae9c4`
- **Environment:** Apple M5 (10 CPU cores, 16 GiB RAM), Docker (`mysql:8.4`, `redis:7.4-alpine`, `apache/kafka:4.1.0`)
- **Service Mode:** Compiled production builds (`NODE_ENV=production node dist/server.js`)
- **Gateway Rate Limiter:** Verified enabled (`00-rate-limit-check.js`), then `RATE_LIMIT_ENABLED=false` for baseline throughput/latency runs

---

## 1. Benchmark Summary

| Test ID | Target Workload | Total Reqs | Achieved RPS | p50 (ms) | p90 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Error Rate | Dropped Iters | Result |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `phase2-rate-limit-check` | 330-req burst (`RATE_LIMIT_ENABLED=true`) | 330 | 1296.66 | — | — | — | — | — | 0.00% expected | 0 | PASS (`300` allowed, `30` `429`) |
| `phase2-baseline-redirect` | `GET /:shortCode` (`15 RPS` warmup 5s + `50 RPS` warm 30s) | 1576 | 43.77* | 2.995 | 3.845 | 4.165 | 5.086 | 15.321 | 0.00% | 0 | PASS |
| `phase2-baseline-url-create` | `POST /api/v1/urls` (`10 RPS`, 30s, auth) | 302 | 10.05 | 10.204 | 12.755 | 13.622 | 16.510 | 25.938 | 0.00% | 0 | PASS |
| `phase2-baseline-read-api` | `GET /api/v1/dashboard/urls` & `/api/v1/analytics/overview` (`20 RPS`, 30s) | 601 | 19.99 | 12.088 | 20.004 | 23.152 | 27.855 | 52.552 | 0.00% | 0 | PASS |

*\*Combined rate across 5s warmup (`15 RPS`), 1s gap, and 30s warm phase (`50.00 iters/s` sustained).*

---

## 2. Infrastructure & Pipeline Telemetry

- **Redirect Redis Cache (`flashurl_redirect_cache_lookups_total` across redirect runs):**
  - Hits: `3103`
  - Misses: `50`
  - Redis Lookup Errors: `0`
  - Cache Hit Ratio: `98.41%`
- **Kafka Event Pipeline:**
  - `url.clicked` published (`status="success"`): `3153` (`0` dropped, `0` failed)
  - `url.created` published (`status="success"`): `652`
  - Post-test consumer lag across `flashurl-analytics-consumer` (`url.clicked`), `flashurl-analytics-url-consumer` (`url.created`), and `flashurl-redirect-service` (`url.created`): **`0`** on every partition.
- **Process Memory & Event Loop Lag (Prometheus Snapshot):**
  - `api-gateway`: `87.0 MiB` RSS, `11.08 ms` event loop p99
  - `url-service`: `75.4 MiB` RSS, `11.34 ms` event loop p99
  - `redirect-service`: `64.6 MiB` RSS, `11.26 ms` event loop p99
  - `user-service`: `59.2 MiB` RSS, `11.08 ms` event loop p99
  - `analytics-service`: `91.2 MiB` RSS, `11.40 ms` event loop p99

---

## 3. Baseline Findings & Calibration Notes

1. **Contract discovery during `03-baseline-read-api.js`:** `GET /api/v1/analytics/overview` uses `.strict()` Zod validation in `dashboard.validator.ts` (`from`, `to`, `timezone`, `excludeBots` only) and rejected `?range=30d` with HTTP `400`. Updated the k6 script to match the actual contract; all `600/600` checks passed cleanly thereafter.
2. **k6 `p99` reporting:** k6 omits `p(99)` from default `summaryTrendStats`. Configured `SUMMARY_TREND_STATS` in `tests/performance/lib/common.js` so all scripts explicitly measure `p99`.
3. **Graceful Kafka shutdown (`stack.sh`):** Added `SIGTERM` wait in `tests/performance/scripts/stack.sh` so `disconnectKafkaConsumer()` leaves consumer groups cleanly without triggering a 30s broker rebalance timeout on restart.
4. **Suggested Phase 3 Latency Targets (Derived from Baseline):**
   - Redirect (`GET /:shortCode`): Baseline p95 is `4.17 ms` (`5.09 ms` p99); Phase 3 progressive load target (`50` -> `1,000 RPS`): `< 25 ms` p95 / `< 50 ms` p99.
   - Mixed authenticated API reads/writes: Baseline p95 is `13.62 ms` (write) and `23.15 ms` (read); Phase 3 target: `< 100 ms` p95.
