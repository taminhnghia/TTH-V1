# CHANGELOG — TIM TECH HUB

## V3.2.1 (2026-12-27) — Production Reliability Hotfix

### CI/CD & Lockfile Reconciliation
- Generated and committed `package-lock.json` and aligned `esbuild` from `^0.25.0` to `^0.28.0` to resolve the `vite@8.4.6` peer dependency conflict cleanly (0 production vulnerabilities on `npm audit --omit=dev --audit-level=high`).
- Updated `.github/workflows/ci.yml` to use `cache: 'npm'` with `cache-dependency-path: package-lock.json` and strict `npm ci --no-audit --no-fund`, fixing GitHub Actions workflow run `52113478016`.
- Fixed two latent CI blockers discovered during verification: dynamic synthetic secret literal in `tests/smoke.test.mjs` (so secret hygiene scan scans `tests/` without false positives) and stale `'2.2.0'` assertion + viewport-aware mobile nav assertion in `tests/e2e/smoke.spec.ts`.
- Added `role="dialog"`, `aria-modal="true"`, and `aria-label` to `CommandPalette.tsx` for accessibility and Playwright E2E compatibility.

### Full-Lifecycle Concurrency Control
- Extended `AsyncMutationMutex` in `storage.ts` and `/api` middleware in `server.ts` to lock the full read-modify-commit lifecycle for mutating requests (not just `persistOrRespond()`), preventing dirty reads, lost updates, rollback contamination, and stale snapshots.
- Added automatic in-memory rollback when uncommitted mutating handlers return HTTP `>= 400`.
- Parameterized `createApp(options?: { storageAdapter?: StorageAdapter })` so isolated HTTP regression tests exercise real Express routes directly.

### Complete Actor-Scoped Durable Idempotency
- Added `computeIdempotencyFingerprint()` and `IdempotencyCache.lookup()`/`record()`/`pruneDurableMap()` in `storage.ts`.
- Added pre-mutation idempotency consultation in `server.ts` keyed by actor + method + path + idempotency key, returning `422` on payload mismatch, replaying cached responses with `X-Idempotent-Replay: true`, and persisting `store.idempotencyRecords` **before** sending HTTP responses to eliminate post-response mutex-release races and support cross-instance replay.

### Supabase Validation & Recovery
- Added `isValidHubStoreSnapshot()` so malformed production rows fail closed and are never treated as empty databases.
- Gated `dbReady` behind `snapshotLoaded` so readiness never reports `true` before a valid committed snapshot is loaded or seeded.
- Handled cold-start seed races (`409` → `OptimisticLockError` → reload winning snapshot), timeout-after-commit reconciliation on `PATCH`, and outage-to-recovery synchronization (`needsReload`).

### Verification & Docs
- Updated `tests/reliability.test.mjs` (`7/7` PASS) with real HTTP concurrency, HTTP idempotency (sequential, concurrent, mismatch, cross-actor, cross-instance), and mock Supabase recovery tests.
- Verified `npm test` (`16/16` PASS), `tsc --noEmit` (0 errors), `vite build` (PASS), secret scan (PASS), and fixture email scan (PASS).
- Added `RELEASE_REPORT_V3_2_1.md` and updated `TEST_REPORT.md` and core docs to V3.2.1.

## V3.2.0 (2026-12-27) — Production Reliability & Autonomous AI Software Factory

### P0 Fixed
- Eliminated all 66 legacy fire-and-forget `saveStore(store)` calls in `server.ts`; replaced with awaited, mutex-serialized, rollback-safe `persistOrRespond()` commits (`80` total awaited persist sites).
- Added `ProductionUnconfiguredAdapter` so `APP_MODE=production` fails closed when Supabase credentials are missing (never silently falls back to local JSON or ephemeral memory).
- Added `AsyncMutationMutex`, `IdempotencyCache`, bounded jittered retries on transient Supabase errors, and unique atomic temp files in `LocalJsonStorageAdapter`.
- Removed stale-zero optimistic lock bypass in `LocalJsonStorageAdapter`.
- Rebuilt unified runtime health from a single source of truth (`storageAdapter.getRuntimeInfo()`) and added `/api/health/live`, `/api/health/ready` (with active auto-recovery probing), improved `/api/health`, and synchronized `/api/runtime`.
- Added `security.ts` with DNS-resolved SSRF protection (IPv4, IPv6, IPv4-mapped IPv6, CGNAT, RFC1918, loopback, metadata), redirect hop validation, and secret redaction.
- Added CSRF `Origin` validation for cookie-authenticated mutations in `auth.ts`.
- Sanitized `data/tim-tech-hub.fixture.json` and `src/seedData.ts` (zero raw `@gmail.com` addresses, cleared sessions/login history), and added `data/tim-tech-hub.json` to `.gitignore`.

### Service Center, Factory & Error Engine
- Expanded Service Connection Center (`aiGateway.ts` + `AdaptersStatusPanel.tsx`) to all 15 required integrations with honest 6-state status, permission status, capabilities, cost constraints, setup instructions, last error, filter pills, and live probe/retry endpoint (`POST /api/adapters/:id/probe`).
- Expanded Automated Error Resolution Engine to 14 systematic categories with `rootCause`, `commitRef`, honest `resolutionMode`, and secret-redacted `logExcerpt`.

### CI/CD & QA
- Added `.github/workflows/ci.yml` covering locked install, secret scan, typecheck, build, smoke tests, reliability tests, dependency audit, and Desktop/Mobile Playwright E2E.
- Added `@playwright/test` dev dependency and `test:e2e`, `test:e2e:desktop`, `test:e2e:mobile`, and `test:reliability` scripts.
- Added `tests/reliability.test.mjs` (`9/9` PASS) and updated `tests/smoke.test.mjs` (`16/16` PASS).

## V3.1.0 SMP05
- Baseline release imported from `TIM-TECH-HUB` (44 projects, 17 services, 18 AI agent roles, SMP05 workbench).
