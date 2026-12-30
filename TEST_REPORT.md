# TEST REPORT — TIM TECH HUB V3.5.4

Date: 2026-12-30 (V3.5.4 Final Resolution Hotfix — keeps version strictly at `3.5.4`)

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| Secret hygiene scan (modified files & `tests/reliability.test.mjs`) | `grep -rnIE '(AIza...\|ghp_...\|github_pat_...\|sk-...\|PRIVATE KEY)'` | **PASS** | 0 matches in `server.ts`, `resourceEngine.ts`, `discoveryEngine.ts`, `src/`, `tests/reliability.test.mjs` (note: pre-existing synthetic placeholder `'sk-test-not-real-key-only-for-state-check'` remains untouched at `tests/smoke.test.mjs:113`) |
| Sanitized fixture check | `grep -rnIE '@gmail\.com' data/tim-tech-hub.fixture.json` | **PASS** | 0 personal Gmail matches |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.5.4`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | All smoke tests passed (`package.json` & `package-lock.json` at `3.5.4`) |
| Reliability & V3.5.4 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | **34 / 34 passed** (adds unit Vercel tie-break & full integration test for `TIM002`→`TIM004` inheritance, `TIM014` `/vercel/confirm`, and batch dry-run `44/44 = 100%`) |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/projects`, `/api/owner/resolution-queue`, `POST /api/setup/batch` (`dryRun: true`) | **PASS** | `version: "3.5.4"`, `healthStatus: "alive"`, `processed: 44/44`, `progressPct: 100%`, `eligibleCount: 30`, `notRequiredCount: 14`, `stageCount: 6`, `queueWaiting: 28` (synced with batch summary) |
| Playwright E2E | `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npm run test:e2e:desktop` | **PARTIAL / BLOCKED** | API health test passed (1/3); 2 browser tests blocked because sandbox only has `chromium_headless_shell-1247` while Playwright `1.66.1` requires `1260` |
| Git branch / commit SHA / push / CI | `git` / GitHub Actions | **NOT_RUN** | No `.git` repository or `GITHUB_TOKEN` in sandbox — sync via AI Studio GitHub button |
| Vercel Production Deploy & Live Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox (no Production config modified) |
| Supabase Live Migration | Live DB | **NOT_RUN** | No Supabase credentials in sandbox |

## Root Causes Fixed in V3.5.4 Final Resolution Hotfix
- **`TIM002` (`NEXO ERP`) returned `WAITING_CHECKPOINT` / `LINK SKIPPED` / `0/7`**: `POST /api/setup/batch` checked `if (!repoToUse)` before checking Owner-confirmed shared platform (`sharedPlatformConfirmed`). Added `resolveSharedPlatformPartner()` and upgraded `computeProjectVerificationMatrix()` to inherit verified technical dimensions read-only from `TIM004` with explicit source attribution (`shared_platform_inherited:TIM004`), without duplicating deployments/DB/profiles or asking Owner to re-confirm.
- **`TIM014` (`PureOils`) Vercel `ambiguous (github_repo_id)`**: Upgraded `matchVercelProjectForRepo()` to accept `vercelProjectId` and tie-break duplicate `github_repo_id` / `vercel_git_link` matches strictly by exact Project ID → exact domain (`pure-global-360.vercel.app`) → exact `commitSha` + `branch` → single `READY` production deployment (never guessing by fuzzy name). Added `POST /api/projects/:id/vercel/confirm` and inline **Chọn Vercel: {name}** buttons in both Batch Setup and Owner Center when metadata remains tied.
- **Batch `44/44` showing `80%` and verification rate showing `19/0`**: Dry-run branch of `POST /api/setup/batch` previously omitted `executionMetrics` and `stageResults` and computed `progressPct` from verified+ready+notRequired instead of `processed / total`. Now both dry-run and apply emit full `executionMetrics` + 6-stage `stageResults`, keeping `44/44 = 100%` and accurate `eligibleCount` (`30`, never `0`).
- **UX hardening & report accuracy**: Added safe UI metric fallbacks, explicit **`DRY-RUN (chưa ghi)`** vs **`ĐÃ LƯU`** badge, synced live `ownerWaitingCount` between Batch Setup and Owner Center, and clearly separated **Xác minh liên kết** (`linkVerified`) from **Nghiệm thu vận hành đầy đủ** (`X/7 chiều`).
- **Sandbox honesty note**: Live probes run against the local unlinked fixture (`queueWaiting: 28`). Production (`https://tth-v1.vercel.app/`) retains all 19 verified links, 44 profiles, Owner decisions, changelog, and `TIM016`/`TIM018` resources until synced via GitHub and deployed.

