# TIM TECH HUB (V3.2.0)

Centralized Technology Operating System, AI Software Factory (TH01–TH100+), and Master Project Portfolio (`TIM001`–`TIM044`).

## Runtime Modes

- **Experience Mode (default)**: Safe isolated demo environment (`APP_MODE=experience`). Works with zero external paid API keys. Role switching previews RBAC strictly inside the isolated demo store and cannot mutate external services.
- **Production Mode (`APP_MODE=production`)**: Requires Supabase Auth + PostgreSQL (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). **Fails closed** when credentials, migrations, or connectivity are missing — never silently falls back to local JSON or ephemeral memory.

## Key V3.2.0 Capabilities

- **Transactional Persistence (`storage.ts` + `server.ts`)**: All 66 legacy fire-and-forget `saveStore(store)` calls replaced with awaited, mutex-serialized, rollback-safe `persistOrRespond()` commits returning HTTP `409 VERSION_CONFLICT` on stale versions and HTTP `503 PERSISTENCE_UNAVAILABLE` on storage failures.
- **Unified Runtime Health**: Single source of truth synchronizing `dbReady`, `dbHealthy`, `dbInitialized`, `persistenceMode`, `authMode`, `appMode`, and `storeVersion` across `/api/health`, `/api/health/live`, `/api/health/ready`, and `/api/runtime`, with active auto-recovery probing.
- **Security Hardening (`security.ts` + `auth.ts`)**: DNS-resolved SSRF guard (IPv4, IPv6, IPv4-mapped IPv6, RFC1918, loopback, metadata, redirect hop checks), secret redaction, CSRF Origin verification for cookie-authenticated mutations, rate limiting, and sanitized fixture data (`data/tim-tech-hub.fixture.json`).
- **Unified Service Connection Center (15 Integrations)**: Honest 6-state status (`NOT_CONFIGURED`, `CONFIGURED`, `CONNECTED`, `DISCONNECTED`, `ERROR`, `MANUAL_HANDOFF`) for GitHub, Vercel, Supabase, Google AI Studio, Gemini, ChatGPT/OpenAI, Anthropic, Google Drive, Google Sheets, VinaOffice/VinaSheet, SOCIVI, n8n, Postiz, PayOS, and Base44.
- **Automated Error Resolution Engine**: 11+ systematic error classes with root cause, commit reference, honest resolution mode, and secret redaction.

## Local Development

```bash
npm install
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
- `TEST_REPORT.md` — Honest V3.2.0 test execution report.
- `RELEASE_REPORT_V3_2_0.md` — Final release summary and Customer Zero acceptance checklist.
- `CHANGELOG.md` — Version history (`1.4.0` → `3.2.0`).
