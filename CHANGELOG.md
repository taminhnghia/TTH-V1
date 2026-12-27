# CHANGELOG — TIM TECH HUB

## V3.2.2 (2026-12-27) — Production Hotfix (Playwright E2E, Code Splitting, WebP Optimization & Activation Audit)

### Playwright E2E & Navigation Hardening (CI run `52116022721`)
- Replaced hidden-DOM `.first()` selectors in `tests/e2e/smoke.spec.ts` with scoped real-surface test IDs (`desktop-sidebar`, `tablet-sidebar`, `mobile-bottom-nav`, `mobile-nav-drawer`).
- Added full Mobile drawer navigation test (open via **Thêm**, verify `TIM TECH HUB` & `Trung tâm AI`, close cleanly, then click **One Command** CTA and verify `#/factory` navigation) alongside Desktop sidebar navigation & **One Command** CTA test.
- Fixed flaky Command Palette shortcuts (`Ctrl+K` / `Cmd+K` / click trigger): registered capture-phase `keydown` listener ignoring IME composition and supporting `e.code === 'KeyK'`, moved `<CommandPalette />` outside the `{store && ...}` guard so it opens instantly even before store load completes, exposed `data-app-ready` / `data-shortcuts-ready` / `data-store-ready` readiness attributes, added `Tab` focus trap, `requestAnimationFrame` autofocus, `Escape` closing, and focus restoration to trigger.
- Added accessible `aria-label` on header Command Palette trigger (`data-testid="command-palette-trigger"`) and a Quick Search button inside the Mobile drawer.
- Set `retries: 0` in `playwright.config.ts` and removed all test masking (`trace: 'retain-on-failure'`, zero `.skip()`).

### Performance Optimization
- Route-level code splitting via `React.lazy()` + `<Suspense>` across business view modules in `src/App.tsx` (keeping `CommandPalette` eager for zero-latency `Ctrl+K`), plus `manualChunks` in `vite.config.ts` (`vendor-react`, `vendor-icons`, `vendor-charts`).
- Reduced entry JS bundle (`index-*.js`) from **2.2 MB → 94 KB (−95.7%)**, splitting into **20** cached chunks.
- Optimized hero/OG thumbnail (`tim_og_thumbnail_1798277168545.jpg`, **712 KB**) to full-resolution `1376×768` WebP (**83 KB, −88.4%**) and updated `OverviewView.tsx` + `index.html` OpenGraph/Twitter tags.
- Optimized owner avatar (`tim_owner_avatar_1798277165204.jpg`, **659 KB**) to retina `256×256` WebP (**4.8 KB, −99.3%**) and updated all 3 `App.tsx` avatar tags.

### Production Activation Audit (`https://tth-v1.vercel.app/`)
- Verified live Vercel deployment is currently serving `schemaVersion: "3.2.1"` with `appMode: "experience"`, `authMode: "experience_demo_isolated"`, `persistenceMode: "experience_ephemeral"`, `supabaseConfigured: false`, and `supabaseAuthConfigured: false` (all 15 adapters honestly report `NOT_CONFIGURED` or `MANUAL_HANDOFF`).
- Confirmed fail-closed production logic remains intact when `APP_MODE=production` is enabled with missing credentials; documented exact manual Vercel env configuration required to activate existing Supabase without creating new databases or services.

### Production Go-Live Hardening (Targeting `wgtlknioxjpnbbtehaoq`)
- Added consolidated template `.env.production.example` (zero real secrets) targeting `https://wgtlknioxjpnbbtehaoq.supabase.co`.
- Added single unified, idempotent, non-destructive migration `supabase/migrations/20261227_production_go_live_unified.sql` combining `0001` and `0002`, fixing missing `drop policy if exists` guards on `tim_hub_snapshots`, `audit_logs`, and `approval_gates`, enabling RLS across all 23 tables, with zero `DROP TABLE` / `TRUNCATE` / `DELETE` statements.
- Upgraded `normalizeLoadedStore()` to set `meta.mode = 'production'` when `APP_MODE=production`, made `GET /api/store` probe remote Supabase version and reload drifted snapshots across serverless instances, and prevented `POST /api/services/:id/action` from ever returning `simulated: true` in Production (added real checks for `supabase`, `gemini`, `github`, `vercel`, `openai`, `anthropic`).
- Added names/booleans-only diagnostics (`supabaseUrlConfigured`, `supabaseAnonKeyConfigured`, `supabaseServiceKeyConfigured`, `supabaseProjectHost`, `missingProductionEnv`) to authenticated runtime metadata and surfaced a fail-closed alert banner in `App.tsx` plus dynamic mode/version status in `OverviewView.tsx` (typed cleanly via `StoreResponse`).
- Added Go-Live regression test in `tests/reliability.test.mjs` (`8/8` PASS) covering minimal unauthenticated `/api/health/ready`, `meta.mode === 'production'`, cross-instance `GET /api/store` reload, non-simulated Supabase service action, and zero secret leakage.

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
