# FlashURL Phase 4 Stress & Spike Testing Report

- **Date:** 2026-12-22
- **Git Commit:** `35ae9c4`
- **Environment:** Apple M5 (10 CPU cores, 16 GiB RAM, macOS `kern.ipc.somaxconn=128`), compiled production services (`NODE_ENV=production`, `RATE_LIMIT_ENABLED=false`)

---

## 1. Mixed Workload Breaking-Point Analysis (`07-stress-mixed.js`)

Combining Phase 3 (`50`–`1,000 RPS`) with Phase 4 (`650`, `800 RPS`) isolates the exact mixed-traffic capacity boundary (`75%` redirect, `10%` create, `8%` dashboard read, `5%` analytics overview, `2%` update/delete):

| Target RPS | Achieved RPS | Overall p50 (ms) | Overall p95 (ms) | Redirect p95 (ms) | Create p95 (ms) | Read p95 (ms) | Error Rate | Dropped Iters | SLA Status |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 500 *(Phase 3)* | 467.66 | 1.399 | 82.774 | 5.490 | 34.579 | 206.837 | 0.00% | 0 | PASS |
| **650** | **486.32** | 4.715 | 3,604.394 | 19.047 | 100.840 | **5,288.150** | **0.00%** | 271 | FAIL (latency) |
| **800** | **487.94** | 4.639 | 8,880.727 | 19.168 | 109.229 | **10,561.585** | **2.00%** | 1,245 | FAIL |
| 1,000 *(Phase 3)* | 796.65 | 4.465 | 6,172.262 | 43.186 | 503.156 | 8,228.188 | 25.60% | 918 | FAIL |

### Verdict: Mixed Workload Ceiling = **`~485–500 RPS`**
- Throughput stops scaling at **`~488 RPS`** (`650` and `800 RPS` yield almost identical delivered RPS: `486.32` vs `487.94`).
- Authenticated read endpoints (`GET /api/v1/dashboard/urls` + `GET /api/v1/analytics/overview`) saturate first (`p95 = 5,288 ms` at `650 RPS`, `10,562 ms` at `800 RPS`), while Redis-backed `302` redirects stay under `20 ms` p95 at both `650` and `800 RPS`.

---

## 2. Redirect Stress Ladder (`06-stress-redirect.js`)

| Target RPS | Achieved RPS | Total Reqs | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | Error Rate | Dropped Iters |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 *(Phase 3)* | 937.42 | 28,123 | 0.576 | 1.080 | 2.255 | 27.291 | 0.00% | 0 |
| **1,500** | 1,360.29 | 34,061 | 0.558 | 1.792 | 5.839 | 164.372 | 12.60% | 0 |
| **2,000** | 1,607.23 | 40,182 | 0.552 | 24.362 | 72.777 | 477.938 | 45.30% | 6,062 |
| **3,000** | **1,734.60** | 43,367 | 0.000 | 33.071 | 380.482 | 3,564.505 | 56.48% | 26,001 |
| **4,000** | 1,731.89 | 43,423 | 0.000 | 51.092 | 2,022.680 | 3,215.379 | 65.55% | 45,173 |

- **Sustained Redirect Ceiling (`0%` errors):** **`1,000 RPS`** cleanly; at **`1,500 RPS`**, FlashURL held `1,500.00 iters/s` at `1.79 ms` p95 for the first `20s` (~28.6k requests) before macOS localhost ephemeral-port (`16,384` ports) and `kern.ipc.somaxconn=128` TCP accept-queue limits caused `connect: can't assign requested address` and gateway `502` (`ECONNREFUSED`).
- **Peak Single-Host Redirect Throughput:** Plateaued at **`~1,735 RPS`** (`3,000`–`4,000 RPS` target).
- **Load Shedding & Stability:** Across the redirect stress ladder (`109,957` cache hits processed), `redirect-service` safely shed `24,032` click events (`MAX_IN_FLIGHT_PUBLISHES = 100`) with **zero service crashes**. Meanwhile, `outbox_events` reached `4,842` pending rows (`5,201` published) from earlier mixed writes.

---

## 3. Spike & Stabilization Recovery Tests (`08-spike-test.js`)

| Spike Profile | Timeline (`54s`) | Total Reqs | Achieved RPS | p50 (ms) | p95 (ms) | p99 (ms) | Error Rate | Recovery / Stabilization Time |
|---|---|---:|---:|---:|---:|---:|---:|---|
| **Redirect Spike** (`100 → 1,200 → 100 RPS`) | `10s` @ 100 → `2s` jump → `15s` @ 1,200 → `2s` drop → `25s` @ 100 | 24,099 | 446.26 | 0.589 | 2.240 | 4.665 | **0.00%** | **Instant (`< 2s`)** — p95 stayed `1.1–3.1 ms` throughout |
| **Mixed Spike** (`100 → 1,000 → 100 RPS`) | `10s` @ 100 → `2s` jump → `15s` @ 1,000 → `2s` drop → `25s` @ 100 | 16,204 | 286.40 | 4.420 | 10,234.314 | 15,000.745 | **6.90%** (`4,496` dropped) | **Slow (`24s` for errors to hit `0%`; `> 27s` for full p95 recovery)** |

### Key Spike Insights

1. **Redis-backed Redirects Absorb 12× Spikes Effortlessly:** Jumping `100 → 1,200 RPS` in `2s` produced `0.00%` errors, `0` dropped iterations, and `2.24 ms` overall p95, returning to normal baseline in `< 2s`.
2. **Tail-Latency Hangover on Mixed Spikes (15s Proxy Timeout Amplification):**
   - `11s` after the `1,000 RPS` mixed spike began (`t=21s`), MySQL/analytics read queues spiked p95 to `7,003 ms`, hitting the gateway's **`15,000 ms` `proxyTimeout`** (`t=33s–44s`, peaking at `50.8%` errors/`EOF` on `/api/v1/analytics/overview`).
   - Because queued read requests remained queued waiting for DB connections up to `15s` even *after* traffic dropped back to `100 RPS` at `t=29s`, **errors took `24 seconds` (`t=53s`) to clear to `0%`**, and p95 was still draining (`5,389 ms`) at `t=56s`.
   - **Actionable Architecture Fix (for Optimization Phase):** Add request-level DB/upstream timeouts (`2–3s` instead of `15s` on read APIs), increase `DB_POOL_MAX`, or batch/cache `/api/v1/analytics/overview` so stalled reads fail fast instead of stalling connection pools for `25s+`.

---

## 4. Next Steps

- **Phase 5 (Soak / Endurance Testing):** Sustain a healthy long-running mixed + redirect workload *below* saturation (e.g., `250 RPS` mixed or `300 RPS` redirect) for `30+ minutes` to verify memory stability (no leaks), MySQL connection reuse, Redis stability, and steady Kafka consumer lag.
