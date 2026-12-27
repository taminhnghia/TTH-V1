# CHANGELOG — TIM TECH HUB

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
