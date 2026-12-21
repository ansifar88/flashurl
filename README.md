# FlashURL

Multi-service URL shortener and link analytics platform structured as an npm workspaces monorepo (`TypeScript`, `Express 5`, `Next.js 16`, `MySQL 8.4`, `Redis 7.4`, and `Apache Kafka 4.1`).

---

## Architecture

Browser clients communicate exclusively with the **API Gateway** (`:4000`), which handles CORS, security headers, Redis-backed rate limiting, JWT access-cookie verification, identity header stripping, and reverse proxying or cross-service aggregation across four domain services.

```text
  Next.js Web (:3000) ──► API Gateway (:4000)
                             ├── /api/v1/users/*        ──► user-service (:4003)       ──► MySQL (flashurl_users)
                             ├── /api/v1/urls/*         ──► url-service (:4001)        ──► MySQL (flashurl_urls)
                             ├── /api/v1/analytics/*    ──► analytics-service (:4004)  ──► MySQL (flashurl_analytics)
                             ├── /api/v1/dashboard/urls ──► gateway aggregation (url-service + analytics-service)
                             ├── /api/v1/admin/*        ──► gateway auth/RBAC + domain admin services
                             └── /:shortCode            ──► redirect-service (:4002)   ──► Redis + Kafka
```

### Services and Packages

| Workspace | Package | Port | Primary Responsibility |
|---|---|---:|---|
| `apps/web` | `@flashurl/web` | `3000` | Next.js App Router UI (public landing, auth, user workspace, `/admin/*` console) |
| `apps/api-gateway` | `@flashurl/api-gateway` | `4000` | Edge gateway, rate limiting (Redis), JWT gate, RBAC enforcement, cross-service aggregation |
| `apps/url-service` | `@flashurl/url-service` | `4001` | Link CRUD, custom aliases, SSRF checks, QR rendering, CSV/JSON export, transactional outbox |
| `apps/redirect-service` | `@flashurl/redirect-service` | `4002` | Short-code redirect resolution with Redis read-through cache, GeoIP lookup, async click emission |
| `apps/user-service` | `@flashurl/user-service` | `4003` | Accounts, Argon2 passwords, HTTP-only JWT/refresh session rotation, self-service recovery, audit logs |
| `apps/analytics-service` | `@flashurl/analytics-service` | `4004` | Kafka consumers for link lifecycle & click events, time-series, referrer, device/geo breakdowns, exports |
| `packages/contracts` | `@flashurl/contracts` | — | Shared API response types, `SHORT_CODE_REGEX` / reserved alias checks, Kafka event schemas |
| `packages/errors` | `@flashurl/errors` | — | Shared `AppError` and typed `ErrorCode` catalog with HTTP status mappings |
| `packages/observability` | `@flashurl/observability` | — | Shared `prom-client` HTTP latency/throughput histograms, `/metrics`, and cache/Kafka counters |

---

## Event & Cache Synchronization

- **Transactional Outbox (`url-service`)**: Mutations (`create`, `update`, `delete`, `restore`, `bulk-delete`, account deactivation) write an `outbox_events` row inside the same MySQL transaction as the `urls` table change. A background worker polls every 1s and publishes ordered events (`key = aggregateId`) to Kafka (`url.created`, `url.updated`, `url.deleted`, `url.restored`).
- **Cache Invalidation (`redirect-service`)**: Caches link metadata under `flashurl:redirect:<shortCode>` in Redis (TTL bounded by `expiresAt`, default 1h, max 24h) and invalidates cached entries on `url.created`, `url.updated`, `url.deleted`, and `url.restored` Kafka events.
- **Click Ingestion (`redirect-service` -> `analytics-service`)**: Redirects resolve synchronously and emit `url.clicked` events with `User-Agent`, `Referer`, and coarse geographic metadata (`countryCode`, `region`) resolved from proxy geo headers or in-memory `geoip-lite` lookups. Raw client IP addresses are not stored (`ipAddress: null`). Consumer failures route to `flashurl.dlq`.

---

## Authentication, Sessions, and RBAC

- **HTTP-only Cookies**: `flashurl_access` (short-lived HS256 JWT, default `900s`) and `flashurl_refresh` (opaque session-bound refresh JWT, default `604800s`). Tokens are never stored in `localStorage` or `sessionStorage`.
- **Single-Flight Refresh & Reuse Detection**: Concurrent `401` responses in `apps/web` share one refresh call (`POST /api/v1/users/auth/refresh`). Presenting a rotated/revoked refresh token revokes the entire session family (`refresh_sessions.family_id`).
- **Account Security**: Supports email verification tokens, forgot/reset password tokens (`user_tokens`), active session listing/revocation, logout-all (`users.token_version` bump), and account deactivation (deactivates owned URLs via internal call to `url-service`). Outbound emails use an optional JSON webhook (`EMAIL_WEBHOOK_URL` in `user-service`).
- **Roles (`"user" | "admin"`)**: Regular accounts can only access their own URLs and analytics. Admin routes (`/api/v1/admin/*` and `/admin/*` in `apps/web`) verify `user.role === "admin"` against `user-service` (`isActive` + `role`) and record sensitive user/URL moderation actions to `admin_audit_logs`.

---

## Repository Structure

```text
flashurl/
├── apps/
│   ├── web/                # Next.js App Router frontend (public, (auth), (dashboard), (admin))
│   ├── api-gateway/        # Express 5 gateway, Redis rate limiter, JWT auth, aggregators
│   ├── url-service/        # URL lifecycle, outbox worker, Umzug migrations, unit tests
│   ├── redirect-service/   # Redis redirect resolver, Kafka producer/consumer, geoip-lite lookup
│   ├── user-service/       # Auth, sessions, account self-service, admin audit logs, migrations
│   └── analytics-service/  # Kafka click/url consumers, MySQL aggregations, migrations
├── packages/
│   ├── contracts/          # Shared TypeScript DTOs, response envelopes, Kafka event contracts
│   └── errors/             # Shared AppError class and ErrorCode definitions
├── infrastructure/
│   ├── kafka/topics/       # Expected Kafka topic definitions (topics.yaml)
│   ├── mysql/init/         # Docker entrypoint SQL & user grant scripts
│   └── redis/              # Local Redis config
├── patches/                # patch-package patches applied during postinstall
├── docker-compose.yml      # Local MySQL 8.4 (3307), Redis 7.4 (6379), Kafka 4.1 (29092)
└── package.json            # Root npm workspaces scripts
```

*(Other top-level directories such as `docs/` and `load-tests/` are currently empty scaffolds.)*

---

## Local Setup

### Prerequisites

- **Node.js** `24+` (developed on Node `24.13.0`) and **npm** `11+`
- **Docker** and **Docker Compose**

### 1. Install Dependencies

```bash
npm install
```

Root `postinstall` runs `patch-package` automatically.

### 2. Start Infrastructure (MySQL, Redis, Kafka)

```bash
cp .env.example .env
docker compose up -d
```

This starts:
- **MySQL 8.4** on `127.0.0.1:3307` with databases `flashurl_urls`, `flashurl_users`, and `flashurl_analytics` (created by `infrastructure/mysql/init/01-create-databases.sql`).
- **Redis 7.4** on `127.0.0.1:6379`.
- **Apache Kafka 4.1** on `127.0.0.1:29092` (`KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"`).

Create the Kafka topics listed in `infrastructure/kafka/topics/topics.yaml` if your Kafka volume is fresh:

```bash
for topic in url.created:6 url.updated:6 url.deleted:6 url.clicked:12 flashurl.dlq:3; do
  name="${topic%%:*}"
  parts="${topic##*:}"
  docker exec flashurl-kafka /opt/kafka/bin/kafka-topics.sh \
    --bootstrap-server localhost:9092 \
    --create --if-not-exists \
    --topic "$name" --partitions "$parts" --replication-factor 1
done
```

### 3. Configure Service Environments

Each app validates its environment variables at startup using Zod (`src/config/env.ts`):

- **`apps/web/.env`**: `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000` (see `apps/web/.env.example`)
- **`apps/api-gateway/.env`**: `PORT=4000`, `URL_SERVICE_URL`, `REDIRECT_SERVICE_URL`, `USER_SERVICE_URL`, `ANALYTICS_SERVICE_URL`, `REDIS_HOST=127.0.0.1`, `REDIS_PORT=6379`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET` (min 32 chars), `JWT_ISSUER=flashurl-user-service`, `JWT_AUDIENCE=flashurl-api`, `CORS_ORIGINS=http://localhost:3000`
- **`apps/user-service/.env`**: `PORT=4003`, `DB_HOST=127.0.0.1`, `DB_PORT=3307`, `DB_NAME=flashurl_users`, `DB_USER=flashurl_user`, `DB_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (both min 32 chars), `JWT_ISSUER`, `JWT_AUDIENCE`, `APP_WEB_URL=http://localhost:3000`, `URL_SERVICE_INTERNAL_URL=http://localhost:4001`, optional `EMAIL_WEBHOOK_URL`
- **`apps/url-service/.env`**: `PORT=4001`, `DB_HOST=127.0.0.1`, `DB_PORT=3307`, `DB_NAME=flashurl_urls`, `DB_USER=flashurl_url`, `DB_PASSWORD`, `SHORT_URL_BASE_URL=http://localhost:4000`, `KAFKA_BROKERS=localhost:29092`, `USER_SERVICE_INTERNAL_URL=http://localhost:4003`, `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`
- **`apps/redirect-service/.env`**: `PORT=4002`, `REDIS_HOST=127.0.0.1`, `REDIS_PORT=6379`, `REDIS_PASSWORD`, `URL_SERVICE_BASE_URL=http://localhost:4001`, `KAFKA_BROKERS=localhost:29092`
- **`apps/analytics-service/.env`**: `PORT=4004`, `ANALYTICS_DB_HOST=127.0.0.1`, `ANALYTICS_DB_PORT=3307`, `ANALYTICS_DB_NAME=flashurl_analytics`, `ANALYTICS_DB_USER=flashurl_analytics`, `ANALYTICS_DB_PASSWORD`, `KAFKA_BROKERS=localhost:29092`, `URL_SERVICE_INTERNAL_URL=http://localhost:4001`, `USER_SERVICE_INTERNAL_URL=http://localhost:4003`, `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`

Ensure `JWT_ACCESS_SECRET`, `JWT_ISSUER`, and `JWT_AUDIENCE` match across `api-gateway`, `user-service`, `url-service`, and `analytics-service`.

### 4. Run Database Migrations

```bash
npm run db:migrate --workspace=@flashurl/user-service
npm run db:migrate --workspace=@flashurl/url-service
npm run db:migrate --workspace=@flashurl/analytics-service
```

### 5. Start Services and Frontend

Run each service in a separate terminal (or via a process manager):

```bash
npm run dev:user
npm run dev:url
npm run dev:redirect
npm run dev:analytics
npm run dev:gateway
npm run dev:web
```

- Web UI: `http://localhost:3000`
- API Gateway & short URL base: `http://localhost:4000`

### 6. Promote an Admin User (Optional)

Public registration always creates `"user"` accounts. To access `/admin`, register an account via `/register` and update its role in `flashurl_users`:

```sql
UPDATE flashurl_users.users
SET role = 'admin'
WHERE email = 'admin@example.com';
```

Log in on `http://localhost:3000/login`; admin accounts route to `/admin` automatically.

---

## API Overview

All external traffic enters through `http://localhost:4000`. Domain responses use:

```json
{ "success": true, "message": "...", "data": {}, "meta": null }
{ "success": false, "message": "...", "data": null, "error": { "code": "...", "details": null, "requestId": "..." }, "meta": null }
```

| Domain | Endpoints |
|---|---|
| Health | `GET /health`, `GET /ready` |
| Redirect | `GET /:shortCode` |
| Auth & Account | `POST /api/v1/users/register`, `POST /api/v1/users/auth/login`, `POST /api/v1/users/auth/refresh`, `POST /api/v1/users/auth/logout`, `POST /api/v1/users/auth/logout-all`, `POST /api/v1/users/auth/forgot-password`, `POST /api/v1/users/auth/reset-password`, `POST /api/v1/users/auth/verify-email`, `POST /api/v1/users/auth/resend-verification`, `GET\|PATCH\|DELETE /api/v1/users/me`, `POST /api/v1/users/me/password`, `GET /api/v1/users/me/sessions`, `DELETE /api/v1/users/me/sessions/:sessionId` |
| URLs & Dashboard | `POST /api/v1/urls`, `GET /api/v1/urls`, `GET /api/v1/dashboard/urls`, `GET /api/v1/urls/availability`, `GET /api/v1/urls/export`, `POST /api/v1/urls/bulk-delete`, `GET\|PATCH\|DELETE /api/v1/urls/:shortCode`, `GET /api/v1/urls/:shortCode/qr`, `POST /api/v1/urls/:shortCode/restore` |
| User Analytics | `GET /api/v1/analytics/overview`, `/traffic`, `/top-urls`, `/bulk-click-counts`, `/devices`, `/countries`, `/recent-clicks`, `/export`, `GET /api/v1/analytics/:shortCode`, `/:shortCode/daily`, `/:shortCode/referrers`, `/:shortCode/devices`, `/:shortCode/countries`, `/:shortCode/clicks` |
| Platform Admin (`admin` only) | `GET /api/v1/admin/me`, `GET /api/v1/admin/overview`, `GET /api/v1/admin/users`, `GET /api/v1/admin/users/:id`, `PATCH /api/v1/admin/users/:id/status`, `GET /api/v1/admin/users/:id/urls`, `GET /api/v1/admin/users/:id/analytics`, `GET /api/v1/admin/urls`, `GET /api/v1/admin/urls/:id`, `PATCH /api/v1/admin/urls/:id/status`, `DELETE /api/v1/admin/urls/:id`, `GET /api/v1/admin/analytics/overview\|traffic\|top-urls\|top-users`, `GET /api/v1/admin/activity`, `GET /api/v1/admin/system/health` |

---

## Verification Commands

```bash
# Typecheck all workspaces (apps + packages)
npm run typecheck

# Run backend unit tests
npm test --workspaces --if-present

# Build backend services + Next.js frontend
npm run build
```

Single-workspace shortcuts from the root `package.json`:

```bash
npm run typecheck:web
npm run build:web
```

---

## Performance & Resilience Benchmarks

Benchmarked locally on a single Apple M5 host (`NODE_ENV=production`, Docker MySQL/Redis/Kafka, `k6`, `toxiproxy`, Prometheus, Grafana) — full methodology, bottleneck analysis, and phase reports in [BENCHMARK_REPORT.md](tests/performance/reports/BENCHMARK_REPORT.md) and [results.csv](tests/performance/reports/results.csv):

- **Redirect Hot Path (`GET /:shortCode`):** Sustained **`1,000 RPS`** at **`1.08 ms` p95** (`2.26 ms` p99, `0.00%` errors); absorbed a `12×` spike (`100 → 1,200 → 100 RPS`) with `0%` errors and `< 2s` stabilization.
- **Mixed SaaS Workload (`75/10/8/5/2`):** Sustained `500 RPS` cleanly before tuning (`82.77 ms` p95); after P0/P1 optimizations (stale-while-revalidate Redis overview cache with single-flight coalescing, `4s` fast-fail gateway timeouts, continuous `BATCH_SIZE=100` outbox drain, and Kafka `eachBatch` bulk click ingestion), **`650 RPS` (`605.52` achieved) ran with `0%` errors & `151.66 ms` p95 (`24×` faster)**, soak read p95 dropped **`10,362 ms → 94.03 ms` (`110×` faster)**, spike stabilization halved (`24s → 11s`), and post-load `url.clicked` Kafka lag dropped **`47,022 → 0`**.
- **Resilience & Data Integrity:** `206–416 ms` service restarts, automatic MySQL/Redis/Kafka outage recovery with `0` lost outbox events, `30×` parallel alias race protection, Kafka duplicate `event_id` deduplication, and `100%` (`100/100`) end-to-end click reconciliation.
