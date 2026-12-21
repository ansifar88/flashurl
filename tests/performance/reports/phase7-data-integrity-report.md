# FlashURL Phase 7 Data Integrity & Concurrency Report

- **Date:** 2026-12-22
- **Git Commit:** `35ae9c4`
- **Artifacts:** [run-data-integrity.mjs](file:///Users/ansif/Documents/Project%20Files/flashurl/tests/performance/resilience/run-data-integrity.mjs), [phase7-data-integrity.json](file:///Users/ansif/Documents/Project%20Files/flashurl/tests/performance/reports/phase7-data-integrity.json)

---

## 1. Test Results Summary (`6 / 6 Passed`)

| Test Case | Scenario & Assertions | Measured Result | Status |
|---|---|---|---|
| **7.1a Custom Alias Concurrency Race** | `30` simultaneous `POST /api/v1/urls` requests with identical `customAlias` (`race-xxv30ze`) | `1` × `201 Created`, `29` × `409 ALIAS_ALREADY_EXISTS`, `0` `5xx`, `1` row in `urls` | **PASS** |
| **7.1b Concurrent Random Code Uniqueness** | `100` simultaneous `POST /api/v1/urls` requests | `100/100` `201 Created`, `100` unique `shortCode`s, `100` persisted MySQL rows | **PASS** |
| **7.2 Lifecycle Cache Invalidation & `url.restored`** | Create (`v1`) → warm Redis (`302`) → `PATCH` (`v2`) → `DELETE` → `POST /restore` (`7vpBc6WVa6`) | Cache served `v2` after update, `410` after soft-delete (`url_dimensions.deleted_at` set), and **`302` (`v2`)** after `url.restored` (`url_dimensions.deleted_at = NULL`) | **PASS** |
| **7.3 Concurrent Mutation Convergence** | `5` concurrent `PATCH` + `1` `DELETE` on `gG9iVlSlfl` | `DELETE` (`200`) + `5` × `410`, converged cleanly (`urls.is_active=false`, `url_dimensions.isActive=false`, redirect `410`) | **PASS** |
| **7.4 Kafka Duplicate Event Idempotency** | Exact same `UrlClickedEvent` UUID (`99bf9241-603a-4701-ac59-924682c037b6`) published twice to `url.clicked` | `2` produced → **`1` row persisted** in `click_events` (deduplicated via `uq_click_events_event_id`) | **PASS** |
| **7.5 End-to-End Analytics Click Reconciliation** | `100` concurrent `302` redirects on fresh code `3cGbHwgNCc` (+ 1 partition warmup click) | `100/100` redirects = **`100/100` (`100.0%`) net persisted clicks** in `click_events` in **`1,247 ms`**, matching `GET /api/v1/analytics/3cGbHwgNCc` (`totalClicks = 101`) | **PASS** |

---

## 2. Operational & Shutdown Concurrency Finding Discovered During Drain

- **Graceful Shutdown Orphan Consumer Loop (`analytics-service/src/server.ts` + `click-event.consumer.ts`):**
  During Phase 6 service-restart testing, stopping `analytics-service` with `SIGTERM` closed its HTTP server (`server.close()`) and closed Sequelize (`sequelize.close()`) while an active Kafka `processWithRetry` loop remained running (`Retry 34 in 30000ms: ConnectionManager.getConnection was called after the connection manager was closed!`). Because port `4004` closed first, `stopServicePort(4004)` saw no TCP listener while the orphaned Node process still held Kafka group ownership over 5 partitions (`12,849` stalled lag) until killed by PID.
  - Updated `stopServicePort()` in [run-resilience.mjs](file:///Users/ansif/Documents/Project%20Files/flashurl/tests/performance/resilience/run-resilience.mjs) to wait on the exact process PID (`kill -0`).
  - Once orphaned processes were cleared, the live `analytics-service` reclaimed all 12 partitions, drained the `12,849` backlog at `~102 events/sec` down to `0` lag, and all 6 integrity checks passed cleanly.

---

## 3. Next Steps

- **Phase 8 (Final Results Synthesis & Portfolio/Resume Documentation):** Consolidate Phases 1–7 benchmarks, bottlenecks discovered (`analytics/overview` SQL aggregation, `10/s` outbox ceiling, single-row click ingestion, `analytics-service` graceful shutdown, gateway Redis startup dependency), resume bullet points, and reproducible commands into a final executive benchmark report.
