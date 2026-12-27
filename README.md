# TIM TECH HUB (V3.2.1)

Centralized Technology Operating System, AI Software Factory (TH01–TH100+), and Master Project Portfolio (`TIM001`–`TIM044`).

## Runtime Modes

- **Experience Mode (default)**: Safe isolated demo environment (`APP_MODE=experience`). Works with zero external paid API keys. Role switching previews RBAC strictly inside the isolated demo store and cannot mutate external services.
- **Production Mode (`APP_MODE=production`)**: Requires Supabase Auth + PostgreSQL (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). **Fails closed** when credentials, migrations, or connectivity are missing — never silently falls back to local JSON or ephemeral memory.

## Key V3.2.1 Capabilities

- **Full-Lifecycle Transactional Persistence (`storage.ts` + `server.ts`)**: Request-scoped read-modify-commit locking serializes concurrent `/api` mutations end-to-end (preventing dirty reads, lost updates, rollback contamination, and stale snapshots), returning HTTP `409 VERSION_CONFLICT` on stale versions and HTTP `503 PERSISTENCE_UNAVAILABLE` on storage failures.
- **Actor-Scoped Durable Idempotency**: Duplicate requests (`Idempotency-Key` / `x-idempotency-key`) are checked **before** mutation execution using canonical payload fingerprinting (`422` on mismatched payload reuse), exact replay (`X-Idempotent-Replay: true`), actor scoping, and durable cross-instance persistence via `store.idempotencyRecords`.
- **Hardened Supabase Recovery**: Strict snapshot validation (`isValidHubStoreSnapshot()`), `snapshotLoaded` gating `dbReady`, cold-start seed race handling (`409` → reload winner), timeout-after-commit reconciliation, and active outage-to-recovery synchronization (`needsReload`).
- **Unified Runtime Health**: Single source of truth synchronizing `dbReady`, `dbHealthy`, `dbInitialized`, `snapshotLoaded`, `persistenceMode`, `authMode`, `appMode`, and `storeVersion` across `/api/health`, `/api/health/live`, `/api/health/ready`, and `/api/runtime`.
- **Reproducible CI & Lockfile**: Committed `package-lock.json` (`esbuild` aligned to `^0.28.0` for `vite@8.4.6`), strict `npm ci --no-audit --no-fund` in `.github/workflows/ci.yml`, secret hygiene scan, fixture email scan, and Desktop/Mobile Playwright E2E job.
- **Security Hardening (`security.ts` + `auth.ts`)**: DNS-resolved SSRF guard (IPv4, IPv6, IPv4-mapped IPv6, RFC1918, loopback, metadata, redirect hop checks), secret redaction, CSRF Origin verification for cookie-authenticated mutations, rate limiting, and sanitized fixture data (`data/tim-tech-hub.fixture.json`).
- **Unified Service Connection Center (15 Integrations)**: Honest 6-state status (`NOT_CONFIGURED`, `CONFIGURED`, `CONNECTED`, `DISCONNECTED`, `ERROR`, `MANUAL_HANDOFF`) for GitHub, Vercel, Supabase, Google AI Studio, Gemini, ChatGPT/OpenAI, Anthropic, Google Drive, Google Sheets, VinaOffice/VinaSheet, SOCIVI, n8n, Postiz, PayOS, and Base44.
- **Automated Error Resolution Engine**: 14 systematic error classes with root cause, commit reference, honest resolution mode, and secret redaction.

## Local Development

```bash
npm ci
npm run dev
```

Runs Vite + Express API on `http://localhost:3000`.

## Verification

```bash
npm run lint
npm run build
npm test
npm run test:reliability
npm run test:e2e:desktop   # requires Playwright Chromium
npm run test:e2e:mobile    # requires Playwright Chromium
```

## Documentation

- `ARCHITECTURE.md` — Runtime, storage adapters, unified health, and AI Software Factory layout.
- `SECURITY.md` — Authentication boundaries, DNS SSRF guard, secret hygiene, and fixture separation.
- `VERCEL_DEPLOYMENT_GUIDE.md` — Safe Vercel deployment with Node.js 22 and fail-closed production mode.
- `DATABASE_SCHEMA.md` — PostgreSQL schema, optimistic locking, and RLS overview (`supabase/migrations/`).
- `MODULE_MATRIX.md` — Module status overview (TH01–TH100+).
- `TEST_REPORT.md` — Honest V3.2.1 test execution report.
- `RELEASE_REPORT_V3_2_1.md` — V3.2.1 Production Reliability Hotfix release report.
- `CHANGELOG.md` — Version history (`3.1.0` → `3.2.1`).
