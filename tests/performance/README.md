# FlashURL Performance, Load, Stress & Resilience Suite

Full results, bottlenecks, and resume benchmarks are documented in [BENCHMARK_REPORT.md](./reports/BENCHMARK_REPORT.md) and [results.csv](./reports/results.csv).

## Prerequisites

- Infrastructure containers (`mysql`, `redis`, `kafka`):
  ```bash
  docker compose up -d
  ./infrastructure/kafka/scripts/create-topics.sh
  ```
- Monitoring stack (`prometheus`, `grafana`, `redis-exporter`, `kafka-exporter`, `mysqld-exporter`):
  ```bash
  docker compose --env-file .env -f docker-compose.monitoring.yml up -d
  ```
  - Prometheus: `http://localhost:9090`
  - Grafana: `http://localhost:3001` (`admin` / `admin`)
- Verify environment, topics, `/health`, `/ready`, and `/metrics`:
  ```bash
  ./tests/performance/scripts/verify-env.sh
  ```

## Running Benchmarks vs Normal Development

- Start compiled production builds (`./tests/performance/scripts/stack.sh bench --fg`, setting `NODE_ENV=production` and `RATE_LIMIT_ENABLED=false`) rather than `tsx watch` dev servers when recording benchmark numbers.
- Restore normal dev mode with rate limiting enabled anytime via `./tests/performance/scripts/stack.sh dev --fg`.

## Directory Layout

- `config/` — target service URLs (`targets.json`) and seeded baseline pool (`baseline-seed.json`)
- `scripts/` — `stack.sh`, `verify-env.sh`, `seed-baseline.mjs`, `capture-telemetry.sh`, `soak-monitor.sh`
- `scenarios/` — k6 scripts (`00` rate limit check through `09` 15m soak test)
- `resilience/` — failure injection (`run-resilience.mjs`) & concurrency/reconciliation (`run-data-integrity.mjs`)
- `reports/` — [BENCHMARK_REPORT.md](./reports/BENCHMARK_REPORT.md), [results.csv](./reports/results.csv), phase reports, and JSON outputs
