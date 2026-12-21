# FlashURL Phase 3 Load Testing Report

- **Date:** 2026-12-22
- **Git Commit:** `35ae9c4`
- **Environment:** Apple M5 (10 CPU cores, 16 GiB RAM, `kern.ipc.somaxconn=128`), compiled production services (`NODE_ENV=production`, `RATE_LIMIT_ENABLED=false`)
- **SLA Thresholds Evaluated:**
  - Redirect Load (`04-load-redirect.js`): `http_req_failed < 1%`, `p95 < 25 ms`, `p99 < 50 ms`
  - Mixed Load (`05-load-mixed.js` — `75%` redirect / `10%` create / `8%` dashboard read / `5%` analytics read / `2%` update or delete): `http_req_failed < 1%`, `p95 < 100 ms`

---

## 1. Redirect Load Ladder (`GET /:shortCode` through API Gateway)

| Target RPS | Achieved RPS* | Total Reqs | p50 (ms) | p90 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Error Rate | Dropped Iters | SLA |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 100 | 93.74 | 2,812 | 2.160 | 3.261 | 3.640 | 5.222 | 17.486 | 0.00% | 0 | PASS |
| 250 | 234.29 | 7,029 | 1.348 | 1.996 | 2.248 | 3.248 | 12.930 | 0.00% | 0 | PASS |
| 500 | 468.69 | 14,061 | 0.972 | 1.339 | 1.727 | 4.257 | 55.846 | 0.00% | 0 | PASS |
| 1,000 | 937.42 | 28,123 | 0.576 | 0.838 | 1.080 | 2.255 | 27.291 | 0.00% | 0 | PASS |

*\*Includes the initial 5s linear ramp-up stage + 25s steady stage at target RPS (`1,000.00 iters/s` sustained during steady state).*

- **Redirect Redis Cache:** `55,128` hits vs `50` misses after warmup (`0` Redis errors).
- **Kafka Click Producer (`url.clicked`):** `55,178` published (`status="success"`), **`0` dropped** across all pure-redirect tiers up to `1,000 RPS`.
- **Kafka Consumer Backpressure:** After the `1,000 RPS` redirect tier, `flashurl-analytics-consumer` held **`~37,309` queued `url.clicked` events** across 12 partitions, draining at `~80–100 events/s` because `analytics-service` processes messages one-by-one (`eachMessage`).

---

## 2. Realistic Mixed Workload Ladder (`05-load-mixed.js`)

| Target RPS | Achieved RPS* | Total Reqs | Overall p50 (ms) | Overall p95 (ms) | Overall p99 (ms) | Redirect p95 (ms) | Create p95 (ms) | Read p95 (ms) | Mutate p95 (ms) | Error Rate | Dropped Iters | SLA |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 50 | 46.78 | 1,405 | 2.419 | 40.872 | 61.247 | 3.484 | 10.444 | 64.723 | 13.860 | 0.00% | 0 | PASS |
| 100 | 93.69 | 2,813 | 1.870 | 11.796 | 66.320 | 2.603 | 8.772 | 69.342 | 8.554 | 0.00% | 0 | PASS |
| 250 | 233.94 | 7,030 | 1.401 | 54.233 | 90.980 | 2.732 | 11.593 | 94.117 | 29.751 | 0.00% | 0 | PASS |
| 500 | 467.66 | 14,062 | 1.399 | 82.774 | 177.153 | 5.490 | 34.579 | 206.837 | 44.805 | 0.00% | 0 | PASS |
| 1,000 | 796.65 | 27,206 | 4.465 | 6,172.262 | 8,111.505 | 43.186 | 503.156 | 8,228.188 | 514.696 | 25.60% | 918 | FAIL |

*\*Includes 5s ramp-up + 25s steady stage (`500.00 iters/s` sustained cleanly at 500 RPS).*

---

## 3. Identified Bottlenecks & Root Causes

1. **Sustained Mixed Throughput Ceiling (`500 RPS` clean → saturation before `1,000 RPS`):**
   - FlashURL sustained **`500 RPS` mixed traffic with `0.00%` error rate and `82.77 ms` overall p95** (`5.49 ms` redirect p95).
   - Between `500 RPS` and `1,000 RPS`, **`13%` authenticated read endpoints (`dashboard/urls` + `analytics/overview`)** saturated first: read p50 jumped from `14.90 ms` (`500 RPS`) to **`4,270 ms` (`1,000 RPS`)** (`8,228 ms` p95), stalling 551–800 k6 VUs waiting on HTTP responses.
   - Cause: concurrent reads + writes competing for default Sequelize pools (`DB_POOL_MAX = 10` per service), compounded by `/api/v1/dashboard/urls` aggregating `url-service` + `analytics-service/bulk-click-counts` synchronously and `analytics-service` ingesting `url.clicked` rows continuously.
2. **Gateway-to-Upstream Socket & Backlog Overflow (`ECONNREFUSED` / `1,857` HTTP `502`s at `1,000 RPS` mixed):**
   - All 5 Node services remained up (`[UP]`, zero crashes), with RSS memory `34.2–115.7 MiB` and event loop p99 lag `11.08–11.37 ms`.
   - When 550+ VUs held stalled connections open on macOS (`kern.ipc.somaxconn: 128`), upstream TCP accept queues and localhost ephemeral ports overflowed, causing `1,857` gateway `502` errors (`ECONNREFUSED`) and client `connect: can't assign requested address` errors.
3. **Click-Event Load Shedding Under Saturation (`6,225` Dropped Clicks):**
   - Across mixed load (`89,253` total cache hits, `0` misses), `redirect-service` published `83,028` clicks cleanly and dropped **`6,225`** when `inFlightPublishes.size >= MAX_IN_FLIGHT_PUBLISHES (100)`, protecting `302` redirect latency (`2.59 ms` median even during the `1,000 RPS` mixed storm).
4. **Outbox Worker Drain Ceiling (`4,164` Pending Rows):**
   - Because `outbox.worker.ts` polls every `1000ms` with `BATCH_SIZE = 10` (`10 events/s` ceiling), mixed write rates (`12%` creates/updates/deletes = `60–120/s` at `500–1,000 RPS`) accumulated **`4,164` pending outbox events** (`2,001` published at telemetry capture, draining to `3,904` pending / `2,261` published seconds later).
5. **Analytics Kafka Consumer Lag (`47,022` Queued `url.clicked` Events):**
   - Single-message `eachMessage` processing in `analytics-service` drained `~80–100 events/s`, trailing burst click production (`750–1,000 clicks/s`) with `47,022` queued `url.clicked` messages across 12 partitions right after the `1,000 RPS` mixed run (while lifecycle topics `url.created`, `url.updated`, `url.deleted` stayed at `0` lag).

---

## 4. Next Steps

- **Phase 4 (Stress & Spike Testing):**
  - Pinpoint the exact mixed-workload breaking point between `500` and `900 RPS` (`600 → 750 → 900 RPS`).
  - Measure redirect breaking point beyond `1,000 RPS` (`1,500 → 2,000 → 3,000 RPS`).
  - Test sudden traffic spikes (`100 → 1,000 RPS` and `100 → 1,500 RPS` + drop-back) and measure stabilization time.
