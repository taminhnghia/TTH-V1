# TEST REPORT — TIM TECH HUB V3.6.0

Date: 2026-12-30 (`V3.6.0 — Autonomous Project Operations · Customer Zero`)

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| Secret hygiene scan | Regex scan across `operationsEngine.ts`, `server.ts`, `src/`, `tests/reliability.test.mjs`, `tests/smoke.test.mjs` | **PASS** | 0 matches in all V3.6.0 files and `tests/reliability.test.mjs` (runtime synthetic token construction used for secret-blocking test). Pre-existing fake placeholder `'sk-test-not-real-key-only-for-state-check'` remains untouched at `tests/smoke.test.mjs:113`. |
| Sanitized fixture check | `grep -c '@gmail.com' data/tim-tech-hub.fixture.json` | **PASS** | `0` personal Gmail matches |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.6.0`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | **16 / 16 passed** (`3.6.0`, 8 Level-1 nav groups verified) |
| Reliability & V3.6.0 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | **36 / 36 passed** (includes V3.6.0 unit & integration tests: 18 `logical_role` agents, 9 Owner finalization specs & guardrails, freshness boundaries, incident dedupe & `EXECUTE` approval gate, `TIM005` Firebase preservation, deep readiness, health monitor pause `409` lock, runtime secret blocking, and `TIM002 → TIM004` export inheritance) |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/health/ready`, `/api/ops/overview`, `/api/ops/owner-finalization`, `/api/ops/export` | **PASS** | All `200 OK`, `version/schemaVersion: "3.6.0"`, `44` projects (`20` canonical active in `deepReadiness`), `18` logical agent roles, `9` Owner finalization records (`2` Pro preservation, `7` deferred candidates), `triggerMode: "manual_or_external_cron"`, consistent `exportedAt` |
| Playwright E2E | `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npm run test:e2e:desktop` | **PARTIAL / BLOCKED** | API health test passed (1/3); 2 browser tests blocked because sandbox only has `chromium_headless_shell-1247` while Playwright `1.66.1` expects `1260` |
| GitHub Sync / Commit / CI | `git` / GitHub Actions | **NOT_RUN** | No `.git` directory or `GITHUB_TOKEN` in sandbox — sync via AI Studio **GitHub** button |
| Vercel Production Deploy | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox (Production config untouched) |
| Supabase Live Migration | Live DB | **NOT_RUN** | No SQL DDL migration required; optional `HubStore` fields initialize safely |

## Known Blockers & Honest Scope Notes
- **Playwright browser binary mismatch**: Sandbox holds Chromium `1247`; Playwright `1.66.1` requests `1260`. Run full browser E2E in GitHub Actions CI after syncing.
- **No live external tokens in sandbox**: `GITHUB_TOKEN`, `VERCEL_TOKEN`, and Supabase credentials are absent locally, so live Production data (21 verified links, 32 audit entries, 9 waiting checkpoints) remains untouched until synced and deployed.
- **Health monitoring trigger model**: Honestly marked `manual_or_external_cron` (no fake persistent background daemon on Vercel serverless).
- **18 AI roles**: Honestly marked `logical_role` (structured role definitions + audit-logged proposals, not autonomous background workers).

## Rollback Reference
- Revert to previous stable V3.5.4 commit (baseline prior to V3.6.0: `61fd7421c88bc8f8c934afeaac5f7ab5691a04c9` or latest V3.5.4 `main`) and use Vercel Instant Rollback on `tth-v1`.
- No database rollback is required because V3.6.0 only introduces optional `HubStore` properties and preserves all existing records and audit entries.

## Owner Setup Checklist
1. Click the **GitHub** button in AI Studio to push V3.6.0 to `taminhnghia/TTH-V1` and verify CI (typecheck, build, unit/reliability tests, secret scan, Playwright E2E).
2. Confirm Vercel Production env vars (`GITHUB_TOKEN`, `VERCEL_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, optional `GEMINI_API_KEY`).
3. Open **Trung tâm Vận hành → Chốt 9 hồ sơ**, preview with **Dry-run**, then confirm `TIM016`/`TIM018` independent preservation and the 7 deferred candidates.
4. Run read-only `TIM005` (`NEXO ONE`) Vercel 404 diagnostic before any deployment changes.
5. Keep `PayOS` live payments disabled until sandbox & legal acceptance.
