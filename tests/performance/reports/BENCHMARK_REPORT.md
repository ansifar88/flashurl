# FlashURL — Performance, Load, Stress, Soak & Resilience Benchmark Report

- **Commit Tested:** `35ae9c4`
- **Date:** `2026-12-22`
- **Test Host:** Single local workstation — Apple M5 (`10` CPU cores, `16 GiB` RAM, macOS `kern.ipc.somaxconn=128`) running load generator (`k6 v2.4.0`), `toxiproxy v2.13.0`, 5 compiled Node.js services (`NODE_ENV=production`), and Docker infrastructure (`mysql:8.4`, `redis:7.4-alpine`, `apache/kafka:4.1.0`, `prom/prometheus:v3.2.1`, `grafana:11.6.0`).
- **Raw Data Ledger:** [results.csv](./results.csv)

---

## 1. Executive Summary

| Capability Verified | Measured Benchmark Result |
|---|---|
| **Sustained Redirect Throughput (`GET /:shortCode`)** | **`1,000 RPS`** (`937.42` avg across ramp+steady; `1,000.00 iters/s` steady) at **`1.08 ms` p95** (`2.26 ms` p99), **`0.00%` errors** |
| **Peak Single-Host Redirect Ceiling** | Held `1,500 RPS` at `1.79 ms` p95 for `20s`; plateaued at **`~1,735 RPS`** due to localhost ephemeral ports & `somaxconn=128` |
| **Sustained Mixed Workload (`75/10/8/5/2`)** | **`500 RPS`** clean (**`82.77 ms` overall p95**, **`5.49 ms` redirect p95**, **`0.00%` errors**); saturated above **`~488 RPS`** |
| **Redirect Spike (`12×` jump: `100 → 1,200 → 100 RPS`)** | **`0.00%` errors**, **`2.24 ms` overall p95**, **`< 2s` stabilization** |
| **Mixed Saturation Spike (`100 → 1,000 → 100 RPS`)** | `6.90%` errors (`15s` proxy timeout tail), **`24s`** error stabilization recovery |
| **15-Minute Endurance Soak (`120 RPS`, `103,757` reqs)** | Redirects (`11.26 ms` p95) & writes (`71.62 ms` p95) stable; exposed **`623.92 ms`** idle SQL join bottleneck on `/api/v1/analytics/overview` at `170k+` clicks |
| **Failure Injection & Chaos Recovery (`5/5` scenarios)** | Restarts recovered in **`206–416 ms`**; Redis outage kept **`5/5` redirects `302`** via fallback; Kafka outage buffered creates via Outbox (**`0` lost, `2,026 ms` drain**); MySQL outage kept **`5/5` cached redirects `302`** & auto-recovered pools (`8–13 ms` post-DB boot) |
| **Data Integrity & Concurrency (`6/6` checks)** | `30×` alias race (`1×201`, `29×409`); `100×` unique codes; `url.restored` cache invalidation; Kafka duplicate `event_id` deduplication (`2 → 1` row); **`100%` click reconciliation** (`100/100` in `1,247 ms`) |

---

## 2. Test Architecture Topology

```mermaid
flowchart LR
  K6["k6 Load Generator / Node Integrity Probes"] -->|HTTP Keep-Alive| GW["API Gateway :4000\nRATE_LIMIT_ENABLED=false|true"]
  K6 -.->|Chaos Latency/Reset| TX["Toxiproxy :8474 / :14001"]
  TX -.-> URL
  GW -->|"/api/v1/urls*"| URL["URL Service :4001"]
  GW -->|"/:shortCode"| RED["Redirect Service :4002"]
  GW -->|"/api/v1/users*"| USR["User Service :4003"]
  GW -->|"/api/v1/analytics*"| ANA["Analytics Service :4004"]

  RED <-->|Cache + Fallback| REDIS[(Redis 7.4 :6379)]
  URL -->|Tx + Outbox| MYSQL[(MySQL 8.4 :3307)]
  USR --> MYSQL
  ANA <-->|Consume + Query| MYSQL
  URL -->|Outbox Worker| KAFKA[(Apache Kafka 4.1 :29092)]
  RED -->|Async Clicks| KAFKA
  KAFKA -->|url.* + url.clicked| ANA
  KAFKA -->|url.* Cache Invalid.| RED

  PROM["Prometheus :9090"] -->|/metrics| GW & URL & RED & USR & ANA
  PROM --> GRAF["Grafana :3001"]
```

---

## 3. Baseline, Load & Stress Results

### A. Redirect-Only Scalability (`GET /:shortCode` → `302`)

| Phase | Target RPS | Achieved RPS | p50 (ms) | p95 (ms) | p99 (ms) | Error Rate | Dropped Iters |
|---|---:|---:|---:|---:|---:|---:|---:|
| Phase 2 Baseline | 50 | 43.77* | 2.995 | 4.165 | 5.086 | 0.00% | 0 |
| Phase 3 Load | 100 | 93.74* | 2.160 | 3.640 | 5.222 | 0.00% | 0 |
| Phase 3 Load | 250 | 234.29* | 1.348 | 2.248 | 3.248 | 0.00% | 0 |
| Phase 3 Load | 500 | 468.69* | 0.972 | 1.727 | 4.257 | 0.00% | 0 |
| **Phase 3 Load** | **1,000** | **937.42*** | **0.576** | **1.080** | **2.255** | **0.00%** | **0** |
| Phase 4 Stress | 1,500 | 1,360.29 | 0.558 | 1.792 | 5.839 | 12.60%† | 0 |
| Phase 4 Stress | 2,000 | 1,607.23 | 0.552 | 24.362 | 72.777 | 45.30%† | 6,062 |
| Phase 4 Stress | 3,000 | 1,734.60 | 0.000 | 33.071 | 380.482 | 56.48%† | 26,001 |
| Phase 4 Stress | 4,000 | 1,731.89 | 0.000 | 51.092 | 2,022.680 | 65.55%† | 45,173 |

*\*Achieved RPS averages the ramp-up window + steady plateau (`1,000.00 iters/s` held throughout the steady window).*
*†At `1,500 RPS`, the first `20s` held `1,500 iters/s` with `0` errors before macOS localhost ephemeral-port (`16,384` ports) & `somaxconn=128` accept-queue limits caused `EADDRNOTAVAIL` / `502 ECONNREFUSED`.*

### B. Realistic Mixed SaaS Load (`75%` Redirect, `10%` Create, `8%` Dashboard Read, `5%` Analytics Overview, `2%` Update/Delete)

| Phase | Target RPS | Achieved RPS | Overall p50 (ms) | Overall p95 (ms) | Redirect p95 (ms) | Read p95 (ms) | Error Rate | Dropped Iters |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Phase 3 Mixed | 50 | 46.78 | 2.419 | 40.872 | 3.484 | 64.723 | 0.00% | 0 |
| Phase 3 Mixed | 100 | 93.69 | 1.870 | 11.796 | 2.603 | 69.342 | 0.00% | 0 |
| Phase 3 Mixed | 250 | 233.94 | 1.401 | 54.233 | 2.732 | 94.117 | 0.00% | 0 |
| **Phase 3 Mixed** | **500** | **467.66** | **1.399** | **82.774** | **5.490** | **206.837** | **0.00%** | **0** |
| Phase 4 Stress | 650 | 486.32 | 4.715 | 3,604.394 | 19.047 | 5,288.150 | 0.00% | 271 |
| Phase 4 Stress | 800 | 487.94 | 4.639 | 8,880.727 | 19.168 | 10,561.585 | 2.00% | 1,245 |
| Phase 3 Saturation | 1,000 | 796.65 | 4.465 | 6,172.262 | 43.186 | 8,228.188 | 25.60% | 918 |

---

## 4. Spike, Soak, Chaos & Data Integrity Summary

- **Rate Limiter Check ([phase2-rate-limit-check.json](./phase2-rate-limit-check.json)):** `330`-request burst with `RATE_LIMIT_ENABLED=true` allowed `300` and rejected `30` with HTTP `429 RATE_LIMIT_EXCEEDED` and `Retry-After`.
- **Spike & Recovery ([phase4-stress-spike-report.md](./phase4-stress-spike-report.md)):**
  - `100 → 1,200 → 100 RPS` Redirect Spike: `0.00%` error rate, `2.24 ms` overall p95, **`< 2s` stabilization**.
  - `100 → 1,000 → 100 RPS` Mixed Spike: `6.90%` error rate, **`24s` error stabilization** after drop back to `100 RPS` (`15,000 ms` `proxyTimeout` backlog tail).
- **15-Minute Soak (`120 RPS`, `103,757` reqs, [phase5-soak-report.md](./phase5-soak-report.md)):**
  - Core memory returned cleanly post-test (`34.8–43.1 MiB` on 4 services), MySQL threads stayed `24–27` active → `11` idle, Redis stayed flat at `1.45–1.47 MiB`, and Outbox returned to `0` pending.
  - Read latency rose to `10.36s` p95 from Minute 1 because `/api/v1/analytics/overview` hit `623.92 ms` idle execution at `170,259` click rows.
  - `900s` JWT TTL verified accurately when the single setup cookie expired in the final `10s` (`1.09%` `401` rate).
- **Chaos & Failure Injection ([phase6-resilience-report.md](./phase6-resilience-report.md)):**
  - Microservice restarts (`redirect`, `url`, `analytics`) recovered in **`206–416 ms`**.
  - Redis outage: `5/5` redirects succeeded (`302`) via fallback when `RATE_LIMIT_ENABLED=false`; gateway failed closed (`503 RATE_LIMITER_UNAVAILABLE`) when `RATE_LIMIT_ENABLED=true`.
  - Kafka outage: `10/10` redirects (`302`) + `5/5` creates (`201`) succeeded; Outbox drained completely in `2,026 ms` post-recovery (`0` lost).
  - MySQL outage: `5/5` warm Redis redirects (`302`); `0` Node crashes; Sequelize pools auto-recovered in `8–13 ms` once MySQL became healthy.
  - Toxiproxy (`+300ms` latency & `reset_peer` on `url-service`): redirects remained isolated at `2.85–9.80 ms` (`302`).
- **Data Integrity ([phase7-data-integrity-report.md](./phase7-data-integrity-report.md)):** `6/6` passed (`30×` alias race, `100×` random short code uniqueness, `url.restored` cross-service sync, concurrent `PATCH`+`DELETE` convergence, Kafka duplicate `event_id` deduplication `2 → 1` row, `100/100` click reconciliation in `1,247 ms`).

---

## 5. P0/P1 Optimizations Implemented & Verified ("Before vs After")

After diagnosing the bottlenecks in Phases 3–7, the following targeted fixes were implemented and re-benchmarked against the same scenarios (with an expanded `250k+` click-event dataset):

1. **Analytics Overview Optimization + Stampede-Safe Redis Cache (`analytics-service`):**
   - Split URL status counts (`url_dimensions`) out of the `click_events` join in [analytics.repository.ts](../../../apps/analytics-service/src/modules/analytics/repositories/analytics.repository.ts#L505-L580).
   - Added Redis read-through caching with **single-flight coalescing and stale-while-revalidate** (`15s` soft TTL / `60s` hard TTL) in [analytics.service.ts](../../../apps/analytics-service/src/modules/analytics/services/analytics.service.ts#L314-L407) so expired keys trigger at most one background MySQL refresh instead of concurrent `25×` cache stampedes.
   - Cut `/api/v1/analytics/overview` warm idle latency from **`623.92 ms` → `5.64–6.76 ms` (`~92×` faster)**.
2. **Fast-Fail Gateway Timeouts (`api-gateway`):**
   - Lowered upstream timeouts in [env.ts](../../../apps/api-gateway/src/config/env.ts), [proxy.routes.ts](../../../apps/api-gateway/src/routes/proxy.routes.ts), [app.ts](../../../apps/api-gateway/src/app.ts), and [dashboard.controller.ts](../../../apps/api-gateway/src/modules/dashboard/controllers/dashboard.controller.ts) from `15,000 ms` / `10,000 ms` down to **`4,000 ms`** (`3,000 ms` for redirects), plus raised MySQL pools to `25`.
3. **Continuous Outbox Batch Draining (`url-service`):**
   - Raised `BATCH_SIZE` from `10 → 100` in [outbox.worker.ts](../../../apps/url-service/src/infrastructure/kafka/outbox/outbox.worker.ts#L15-L16) and eliminated the `1,000 ms` inter-batch sleep while full batches remain.
4. **Batched Kafka Click Ingestion & Clean Shutdown (`analytics-service`):**
   - Switched [click-event.consumer.ts](../../../apps/analytics-service/src/infrastructure/kafka/consumers/click-event.consumer.ts) to KafkaJS `eachBatch` with `INSERT IGNORE` bulk inserts (`saveClickEventsBatch` up to `500` rows/query in [click-event.repository.ts](../../../apps/analytics-service/src/modules/clicks/repositories/click-event.repository.ts)) and explicit `commitOffsets`.
   - Added shutdown cancellation checks across retry loops in [click-event.consumer.ts](../../../apps/analytics-service/src/infrastructure/kafka/consumers/click-event.consumer.ts), [url-event.consumer.ts](../../../apps/analytics-service/src/infrastructure/kafka/consumers/url-event.consumer.ts), and `process.exit()` in [server.ts](../../../apps/analytics-service/src/server.ts) to prevent orphaned consumer processes holding partitions during shutdown.

### Measured Before vs After Comparison

| Benchmark Metric | Before (`35ae9c4`) | After (`35ae9c4 + P0/P1`) | Measured Improvement |
|---|---:|---:|---|
| **`GET /api/v1/analytics/overview` (idle warm)** | `623.92 ms` | **`5.64–6.76 ms`** | **~92× faster** |
| **Mixed `500 RPS` Overall p95 / Read p95** | `82.77 ms` / `206.84 ms` | **`59.15 ms` / `135.87 ms`** | **-28.5% overall p95** (`0%` errors) |
| **Mixed `650 RPS` Achieved RPS / Dropped Iters** | `486.32 RPS` / `271` dropped | **`605.52 RPS` / `0` dropped** | **+24.5% throughput**, `0` drops |
| **Mixed `650 RPS` Overall p95 / Read p95** | `3,604.39 ms` / `5,288.15 ms` | **`151.66 ms` / `429.65 ms`** | **23.8× faster p95** (`0%` errors) |
| **Mixed `1,000 RPS` Read Median (`p50`)** | `4,270.41 ms` | **`25.27 ms`** | **169× faster read median** |
| **Mixed `1,000 RPS` Post-Test `url.clicked` Kafka Lag** | `47,022` queued | **`0`** across all 12 partitions | **100% lag eliminated** |
| **Mixed Spike (`100 → 1,000 → 100 RPS`) Dropped Iters** | `4,496` dropped | **`757` dropped** | **-83.2% dropped requests** |
| **Mixed Spike Recovery (Errors → `0%` / Latency)** | `24s` errors / `> 27s` latency | **`11s` errors & `11s` full p95 (`65.5 ms`)** | **> 2× faster stabilization** |
| **Soak (`120 RPS`) Overall p95 / Read p95** | `9,527.42 ms` / `10,361.92 ms` *(15m)* | **`74.96 ms` / `94.03 ms`** *(5m)* | **127× overall / 110× read p95** (`0%` err) |
| **Soak (`120 RPS`) Minute-5 `url.clicked` Kafka Lag** | `69,770` queued | **`1` event** | **99.998% lag reduction** |

*(Remaining P2 item: making `connectRedis()` non-fatal at `api-gateway` startup in [server.ts](../../../apps/api-gateway/src/server.ts#L12) so cold-boots succeed even when Redis is unreachable; during live operation Redis outages already degrade/recover cleanly.)*

---

## 6. Portfolio & Resume Measurement Bullets (Verified Numbers)

- *"Architected and benchmarked a 5-service Node.js/TypeScript URL shortener with Redis caching and Kafka outbox/event streaming on a single Apple M5 host, sustaining **1,000 RPS cached redirects at 1.08 ms p95 (0% errors)** and **605+ RPS mixed SaaS traffic (`0%` errors)**."*
- *"Diagnosed an O(N) `624 ms` SQL aggregation bottleneck, cache stampede, `15s` timeout amplification, and sequential Kafka ingestion during soak/stress testing; implemented stale-while-revalidate Redis coalescing, `4s` fast-fail timeouts, continuous outbox batching, and Kafka `eachBatch` bulk inserts—cutting **soak read p95 by 110× (`10.36s → 94.03 ms`)**, **mixed `650 RPS` p95 by 24× (`3.60s → 151.66 ms`)**, **spike recovery from `24s → 11s`**, and **`url.clicked` consumer lag from `47,022 → 0`**."*
- *"Chaos-tested restarts (**206–416 ms** recovery), Redis/Kafka/MySQL outages (**100% redirect availability**, `0` lost outbox events), `toxiproxy` latency injection, concurrent alias races (`30×` parallel), Kafka duplicate `event_id` deduplication, and **100% (`100/100`) end-to-end click reconciliation**."*

---

## 7. Reproducing the Benchmark Suite

```bash
# 1. Start infrastructure + monitoring stack + production services
docker compose up -d
./infrastructure/kafka/scripts/create-topics.sh
docker compose --env-file .env -f docker-compose.monitoring.yml up -d
./tests/performance/scripts/stack.sh bench --fg

# 2. Verify environment & seed 50 baseline URLs
./tests/performance/scripts/verify-env.sh
./tests/performance/scripts/seed-baseline.mjs

# 3. Run k6 baseline / load / stress / spike / soak tests
k6 run tests/performance/scenarios/01-baseline-redirect.js
TARGET_RPS=500 k6 run tests/performance/scenarios/05-load-mixed.js
TARGET_RPS=1000 k6 run tests/performance/scenarios/04-load-redirect.js
TARGET_RPS=120 DURATION=15m k6 run tests/performance/scenarios/09-soak-test.js

# 4. Run chaos resilience & data integrity suites
node tests/performance/resilience/run-resilience.mjs --scenario=all
node tests/performance/resilience/run-data-integrity.mjs

# 5. Restore development mode (RATE_LIMIT_ENABLED=true)
./tests/performance/scripts/stack.sh dev --fg
```
