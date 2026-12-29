# TEST REPORT — TIM TECH HUB V3.5.0

Date: 2026-12-29

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.5.0`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (8 Level-1 nav groups, 44 projects, 18 AI agents, version `3.5.0`) |
| Reliability & V3.5.0 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 24 / 24 passed (added V3.5.0 unit + integration tests: 6-tier Vercel matching, `name_hint` `autoLinkSafe === false`, `pure-global`/`pure-global-360` ambiguity guard, `sqlite`/`redis`/`external` + `openai_compatible` detection, `TIM009` `ROAR-Coffee-V3` priority, `TIM006` BIZBOX version sync `0.1.0-exp` → `22.4.0` & CI/repoId, One-Click auto-matching `bizbox` without manual entry, strictly read-only Batch Dry-run, real Batch Apply with honest `progressPct: 50` / `waiting_checkpoint`, checkpoint dedup, in-place Batch Resume without duplicate job, RBAC 403 for viewer, and secret redaction) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Secret scan | `grep` key patterns across repo | **PASS** | `SECRET_SCAN_CLEAN` |
| Runtime `gemini-helium` check | `grep` runtime files | **PASS** | Only excluded comment/denylist entry in `aiGateway.ts` |
| Vercel `3bf65ff` symbols | `grep` in `server.ts` | **PASS** | 18 references preserved |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `POST /api/batch/analyze`, `/api/inventory/global`, `/api/services/access-check` | **PASS** | `version: "3.5.0"`, `total: 44`, `READY_FOR_ONE_CLICK: 2`, `UNKNOWN: 42`, honest `NOT_CONFIGURED` / `accessDenied: 0` without tokens |
| Playwright E2E | `npx playwright test` | **NOT_RUN** | Chromium binary unavailable in sandbox |
| Git branch / PR / push / CI | `git push` | **NOT_RUN** | No `.git` repository or `GITHUB_TOKEN` in sandbox |
| Vercel Production Deploy & Live Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox |
| Supabase Live Migration | Live DB | **NOT_RUN** | No Supabase credentials in sandbox |

## Summary of V3.5.0 Fixes (Intelligent Auto Connect & Project Sync)
1. **6-Tier Vercel Matching (`discoveryEngine.ts`)**: `github_repo_id` → `vercel_git_link` → `prod_deploy_source` → `commit_sha_branch` → `domain_metadata` → `name_hint` (`autoLinkSafe: false`). Sibling prefix variants (e.g. `pure-global` vs `pure-global-360`) are explicitly flagged `ambiguous` so the engine never guesses.
2. **Real Batch Setup & Strictly Read-Only Dry-run (`server.ts`, `src/api.ts`)**: Dry-run returns HTTP `200` with an in-memory preview and performs zero store mutations. Apply runs full discovery, safe matching, bounded concurrency, chunked persistence, checkpoint deduplication, and honest job status/progress. `POST /api/jobs/:id/resume` re-checks `remainingProjectIds` in place without duplicating jobs.
3. **Unified Discovery, Version Sync & Health (`server.ts`, `resourceEngine.ts`, `discoveryEngine.ts`)**: Promoted `checkPublicRuntimeHealth()` (SSRF-guarded `HEAD`, 5s timeout) and `applyDiscoveryReportToProject()` to shared scope; One-Click Setup now scans multi-team Vercel inventory before asking the Owner for a project name; `discover-from-repo` syncs `profileVersion` from verified `sourceVersion` with `lifecycleHistory` and computes mismatch warnings.
4. **Extended DB & AI Detection (`discoveryEngine.ts`)**: Added `sqlite`, `redis`, `external` (`DETECTED_IN_SOURCE`), and `openai_compatible` (including `OPENAI_COMPATIBLE_*` env names), strictly separated from Hub Gemini.
5. **Batch Setup & Project 360 UI (`src/components/SetupWizardView.tsx`, `src/components/ProjectModals.tsx`)**: Dynamic project counts, **Xem trước thay đổi**, **Áp dụng liên kết an toàn**, **Xác minh và đồng bộ**, **Tiếp tục tác vụ**, **Chỉ xem dự án cần Owner**, **Chỉ xem dự án lỗi**, **Xuất báo cáo kết quả** (`.json`), auto-refresh after Apply, 3-version badges with mismatch warning, `suggestedLifecycle`, `ciStatus`, `runtimeHealth`, and immutable IDs.
