# FlashURL Phase 6 Failure Injection & Resilience Report

- **Date:** 2026-12-22
- **Git Commit:** `35ae9c4`
- **Artifacts:** [run-resilience.mjs](file:///Users/ansif/Documents/Project%20Files/flashurl/tests/performance/resilience/run-resilience.mjs), [phase6-resilience.json](file:///Users/ansif/Documents/Project%20Files/flashurl/tests/performance/reports/phase6-resilience.json)

---

## 1. Resilience Summary Matrix

| Scenario | Failure Injected | Behavior While Degraded | Recovery Time | Result |
|---|---|---|---:|---|
| **1a. `redirect-service` restart** | `SIGTERM` on port `4002`, cold restart | Gateway returned `502 UPSTREAM_SERVICE_UNAVAILABLE` (`2.93 ms`) for redirects; `POST /api/v1/urls` stayed `201` | **416 ms** (`/ready`) | **PASS** |
| **1b. `url-service` restart** | `SIGTERM` on port `4001`, cold restart | `5/5` warm Redis-cached redirects stayed **`302`**; `POST /api/v1/urls` returned `502 UPSTREAM_SERVICE_UNAVAILABLE` | **415 ms** (`/ready`) | **PASS** |
| **1c. `analytics-service` restart** | `SIGTERM` on port `4004`, cold restart | Both redirects (`302`) and URL creates (`201`) stayed **100% unaffected**; `/analytics/overview` returned `502` | **206 ms** (`/ready`) | **PASS** |
| **2a. Redis outage (`RATE_LIMIT_ENABLED=false`)** | `docker stop flashurl-redis` | Gateway & `redirect-service` `/ready` flipped to `503`; `5/5` redirects fell back to `url-service` and returned **`302`** (`4.78–31.87 ms`, `cacheErrors +5`) | **1,825 ms** (`gw`) / **5 ms** (`redirect`) | **PASS** |
| **2b. Redis outage (`RATE_LIMIT_ENABLED=true`)** | `docker stop flashurl-redis` | Gateway **failed closed** with **`503 RATE_LIMITER_UNAVAILABLE`** (`3.22 ms`) as designed in `rate-limiter.ts` | **1,824 ms** (`/ready`) | **PASS** |
| **3. Kafka outage** | `docker stop flashurl-kafka` | **`10/10` redirects returned `302`**; **`5/5` URL creates returned `201`** buffered via MySQL Outbox | **1,846 ms** (`/ready`), **2,026 ms** outbox drain (`0` pending/lost; `19,022` `published`) | **PASS** |
| **4. MySQL outage** | `docker stop flashurl-mysql` | `url`/`user`/`analytics` `/ready` flipped to `503`; `5/5` warm Redis redirects returned **`302`**; uncached redirect `503 URL_SERVICE_UNAVAILABLE`, create `500 INTERNAL_SERVER_ERROR`, dashboard `502 UPSTREAM_SERVICE_UNAVAILABLE`; **`0` process crashes** (`200 /health`) | **5,521 ms** total container boot + **`8–13 ms`** automatic Sequelize pool recovery (`201` on next create, zero service restarts) | **PASS** |
| **5a. Toxiproxy `+300ms ± 50ms` latency** | `toxiproxy-server` on `api-gateway → url-service` | URL creates slowed cleanly (`290.18–355.00 ms`, `5/5` `201`); redirects stayed completely isolated (`4.26–9.80 ms`, `5/5` `302`) | Instant upon toxic removal | **PASS** |
| **5b. Toxiproxy `reset_peer` fault** | TCP reset on `api-gateway → url-service` | URL create failed fast with `502 UPSTREAM_SERVICE_UNAVAILABLE` (`10.08 ms`); redirects stayed `302` (`2.85 ms`) | Instant (`201` in `6.78 ms` right after toxic deletion) | **PASS** |

---

## 2. Architectural Finding Discovered During Failure Testing

- **`api-gateway` Startup Dependency on Redis (`server.ts` line 12):**
  During initial Scenario 2 scripting, restarting `api-gateway` *while* Redis was already down caused `await connectRedis()` inside `bootstrap()` to reject and exit before `app.listen()`. A running gateway survives a Redis outage cleanly (and recovers in `~1.8s`), but a **cold boot or container restart of `api-gateway` cannot succeed until Redis is reachable**. Making `connectRedis()` non-fatal on startup (letting `/ready` report `503` while `ioredis` retries in the background) is a concrete resilience improvement worth noting alongside our Phase 4/5 findings.

---

## 3. Post-Test Verification

- `./tests/performance/scripts/verify-env.sh`: **28/28 checks passed** after restoring the compiled stack daemon.
- `outbox_events` reconciliation in MySQL: `published = 19,022`, `pending = 0`, `processing = 0` (`1` historical `failed` row from `2026-12-20 06:25:39`, pre-Phase 1).

---

## 4. Next Steps

- **Phase 7 (Data Integrity & Concurrency Testing):** Verify concurrent short-code uniqueness under race conditions, `url.restored` + lifecycle cache invalidation end-to-end, Kafka duplicate-event idempotency (`uq_click_events_event_id` / outbox), and full producer-to-MySQL analytics count reconciliation.
