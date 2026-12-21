# FlashURL Phase 5 Soak / Endurance Testing Report

- **Date:** 2026-12-22
- **Git Commit:** `35ae9c4`
- **Test Duration:** `15m 10s` (`10s` ramp-up + `15m` steady at `120 RPS`)
- **Workload Mix:** `70%` Redirect (`GET /:shortCode`), `15%` Dashboard Inventory (`GET /api/v1/dashboard/urls`), `8%` Analytics Overview (`GET /api/v1/analytics/overview`), `6%` URL Create (`POST /api/v1/urls`), `1%` Update/Delete
- **Dataset Size at Test End:** `170,259` rows in `click_events`, `11,762` published `outbox_events`

---

## 1. Overall Results (`09-soak-test.js`)

| Metric | Measured Value |
|---|---:|
| Total Requests | 103,757 |
| Achieved RPS | 114.01 |
| Dropped Iterations | 5,043 |
| Error Rate | 1.09% *(401s in final 10s when 900s JWT expired)* |
| Redirect Latency (p50 / p95 / p99) | **2.35 ms / 11.26 ms / 18.90 ms** |
| URL Create Latency (p50 / p95 / p99) | **12.06 ms / 71.62 ms / 92.42 ms** |
| URL Mutate Latency (p50 / p95 / p99) | **15.49 ms / 88.30 ms / 106.05 ms** |
| Read API Latency (p50 / p95 / p99) | **8,607.49 ms / 10,361.92 ms / 11,655.23 ms** |

---

## 2. Minute-by-Minute Resource & Lag Progression (`phase5-soak-samples.csv`)

| Min | Gateway RSS (MiB) | URL RSS (MiB) | Redirect RSS (MiB) | User RSS (MiB) | Analytics RSS (MiB) | Redis (MiB) | MySQL Threads | Outbox Pending | Kafka `url.clicked` Lag |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | 46.0 | 44.5 | 33.3 | 37.5 | 116.6 | 1.45 | 11 | 0 | 45,983 |
| 3 | 177.8 | 109.6 | 71.7 | 36.0 | 145.3 | 1.47 | 27 | 12 | 59,550 |
| 6 | 164.6 | 123.2 | 69.9 | 34.9 | 164.2 | 1.47 | 24 | 2 | 74,698 |
| 9 | 170.8 | 135.6 | 72.9 | 34.6 | 156.1 | 1.47 | 25 | 4 | 89,352 |
| 12 | 163.9 | 112.9 | 90.1 | 35.5 | 172.4 | 1.47 | 25 | 9 | 104,043 |
| 14 | 177.8 | 83.0 | 110.4 | 35.9 | 172.7 | 1.47 | 27 | 4 | 114,130 |
| 15 *(cooldown)* | **43.1** | **39.5** | **36.0** | **34.8** | **194.6** | **1.45** | **11** | **0** | **113,880** |

---

## 3. Endurance Findings & Root Causes

1. **No Memory or Connection Leaks in Core Services / MySQL / Redis:**
   - `api-gateway`, `url-service`, `redirect-service`, and `user-service` returned to `34.8–43.1 MiB` RSS immediately after load ended (`t=15m`).
   - `mysql_global_status_threads_connected` stayed bounded (`24–27` under load → `11` at idle).
   - `redis_memory_used_bytes` remained completely flat (`1.45–1.47 MiB`).
   - `outbox_events` never backed up (`0–12` pending rows throughout 15 minutes, returning to `0` at `t=15m`).

2. **Root Cause of Read Degradation & `analytics-service` Pressure (N+1 Scale / Uncached Join):**
   - Earlier short Phase 3 tests ran against a small dataset; after accumulating `~10k+` user URLs and `170,259` `click_events` rows, an isolated idle benchmark showed:
     - `GET /api/v1/dashboard/urls?page=1&limit=10`: **`73.41 ms`**
     - `GET /api/v1/analytics/overview`: **`623.92 ms`** (single idle call!)
   - `getUserDashboardOverview` (`analytics.repository.ts`) executes 5 `COUNT(DISTINCT ...)` aggregations across `url_dimensions LEFT JOIN click_events` per request. At `9.6` calls/s (`8%` of `120 RPS`), MySQL CPU saturated immediately from Minute 1 (`4,207 ms` -> `9,527 ms` p95), slowing `analytics-service` writes (growing `url.clicked` Kafka lag `45,983 -> 113,880`) and elevating `analytics-service` RSS (`116.6 -> 194.6 MiB`).
   - Meanwhile, **`redirect-service` (`11.26 ms` p95)** and **`url-service` writes (`71.62 ms` p95)** remained completely healthy throughout all 15 minutes.

3. **900-Second JWT Expiry Confirmation:**
   - Because `setup()` authenticated once at `t=0` and the test lasted `910s` (`15m 10s`), all `401` errors (`1.09%` total error rate) occurred strictly during the final `10s` (`t > 900s`) when the `15m` access token expired as designed. *(Soak tests exceeding 15m should periodically re-login or refresh via `/api/v1/users/auth/refresh`.)*

---

## 4. Next Steps

- **Phase 6 (Failure Injection & Resilience Testing):** Test controlled restarts and dependency outages (`redirect-service`, `url-service`, `analytics-service`, Redis stop/down, Kafka pause/down, MySQL interruption, and `toxiproxy` latency injection) and measure exact error behavior, recovery times, and data loss boundaries.
