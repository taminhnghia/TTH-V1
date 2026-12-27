# ARCHITECTURE — TIM TECH HUB V3.2.2

## High-Level Topology

- **Frontend**: React 19 + Vite 8 + Tailwind CSS v4 SPA (`src/`).
- **Backend**: Express 4 API server (`server.ts`, Node.js 22) with Vite middleware in local dev and static `dist/` serving in standalone Node production.
- **Serverless Entry**: `api/index.ts` exports the Express app for Vercel.

## Persistence Layer (`storage.ts`)

| Mode | Condition | Behavior |
|---|---|---|
| `supabase_postgres` | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | Async REST persistence, optimistic lock (`version`), bounded retries on transient 5xx/429/network failures, active `probeHealth()` auto-recovery |
| `production_unconfigured` | `APP_MODE=production` without Supabase creds | **Fail-closed** (`dbReady: false`, `dbHealthy: false`, HTTP 503 on writes/reads) |
| `experience_ephemeral` | Non-production on Vercel without Supabase creds | Isolated ephemeral memory snapshot |
| `local_json` | Non-production local dev without Supabase creds | Atomic unique temp file + `rename` (`data/tim-tech-hub.json`, gitignored) |

### Transaction & Concurrency Flow

1. `/api` middleware checks storage readiness (with cooldown-throttled auto-recovery probe).
2. Mutating requests reject stale `x-expected-version` / `If-Match` headers with HTTP `409 VERSION_CONFLICT`.
3. A clean deep snapshot (`res.locals.__previousSnapshot`) is captured prior to route mutations.
4. `persistOrRespond()` acquires `AsyncMutationMutex`, validates optimistic lock version, persists durably via `storageAdapter.save()`, records optional `Idempotency-Key`, and sets `x-store-version` / `ETag`.
5. On error: restores `store` from `previousSnapshot`, reloads committed data on `OptimisticLockError`, and returns HTTP `409` or `503`. HTTP `2xx` is never returned before confirmed persistence.

## Unified Runtime Health

Single source of truth from `storageAdapter.getRuntimeInfo()`:

- `GET /api/health/live` — Process liveness (`200 alive`).
- `GET /api/health/ready` — Storage readiness with auto-recovery probe (`200 ready` / `503 unavailable`).
- `GET /api/health` — Unified status (minimal unauthenticated JSON in production).
- `GET /api/runtime` — Full runtime flags synchronized with health checks.

## Service Connection Center (`aiGateway.ts`)

Tracks 15 integrations with strict 6-state honesty (`NOT_CONFIGURED`, `CONFIGURED`, `CONNECTED`, `DISCONNECTED`, `ERROR`, `MANUAL_HANDOFF`), permission status, capabilities, cost constraints, setup instructions, last error, and live probing via `POST /api/adapters/:id/probe`.

## Automated Error Resolution Engine (`server.ts`)

Classifies CI/build/runtime logs into 14 deterministic categories (`TS_ERROR`, `BUILD_FAILURE`, `MISSING_DEPENDENCY`, `PEER_DEP_CONFLICT`, `ESLINT_ERROR`, `API_ERROR`, `DATABASE_ERROR`, `AUTH_ERROR`, `ENV_MISSING`, `DEPLOY_FAILURE`, `UI_DEFECT`, `BUILD_TIMEOUT`, `SECURITY_ALERT`, `PERFORMANCE_DEGRADATION`, plus `UNKNOWN`) with secret redaction, root cause, commit reference, and honest `resolutionMode`.
