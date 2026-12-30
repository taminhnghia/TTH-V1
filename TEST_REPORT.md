# TEST REPORT — TIM TECH HUB V3.5.4

Date: 2026-12-30 (V3.5.4 CI Hotfix — baseline commit `61fd7421c88bc8f8c934afeaac5f7ab5691a04c9`, GitHub Actions run `52528523076`)

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| Secret hygiene scan (CI exact regex) | `grep -rnE '(sk-...\|ghp_...\|github_pat_...\|AIza...\|PRIVATE KEY)'` | **PASS** | 0 matches after building synthetic test token at runtime in `tests/reliability.test.mjs:3657` (no real secret found) |
| Sanitized fixture check (CI exact regex) | `grep -rnE '@gmail\.com' data/tim-tech-hub.fixture.json src/seedData.ts` | **PASS** | 0 personal Gmail matches |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.5.4`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (44 projects, 18 AI agents, version `3.5.4`) |
| Reliability & V3.5.4 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 32 / 32 passed (including HTTP `400` secret-blocking test with runtime-constructed synthetic token) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Stale `3.5.3` version scan | `grep` excluding docs/comments | **PASS** | 0 active `3.5.3` version strings remaining |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `/api/portfolio/canonical-registry`, `/api/inventory/github/repositories`, `/api/owner/resolution-queue`, `POST /api/batch/analyze` | **PASS** | `version: "3.5.4"`, registry `total: 44`, `firstClass: "active"`, `activeTotal: 20`, `notRequiredCount: 14` |
| Playwright E2E | `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npm run test:e2e:desktop` | **PARTIAL / BLOCKED** | API health test passed (1/3); 2 browser tests blocked because sandbox only has `chromium_headless_shell-1247` while Playwright `1.66.1` requires `1260` |
| Git branch / commit SHA / push / CI | `git` / GitHub Actions | **NOT_RUN** | No `.git` repository or `GITHUB_TOKEN` in sandbox — sync via AI Studio GitHub button |
| Vercel Production Deploy & Live Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox (no Production config modified) |
| Supabase Live Migration | Live DB | **NOT_RUN** | No Supabase credentials in sandbox |

## Root Causes Fixed in V3.5.4
- **PureOils (`TIM014`) mismatch across tools**: Fixed all 3 causes — removed `slice(0, 60)` dropdown truncation in `SetupWizardView.tsx`, upgraded `resolveCandidateFromInventory()` in `discoveryEngine.ts` to unify Vercel reverse lookup hints + numeric GitHub IDs, and added `fetchGithubRepositoryById()` (`GET /repositories/:id`) with unified `discoveredCandidate` persistence inside `candidateRepos`.
- **Owner decisions missing from changelog**: Updated `recordMappingChangeLog()` in `resourceEngine.ts` so `shared_platform_confirm` and `owner_decision_*` actions are always logged even when `github.repoFullName` / `vercel.projectName` did not change.
- **Repository record shape mismatch caught by TypeScript**: Aligned newly upserted discovered repos with exact `RepositoryRecord` fields (`latestCommitSha`, `readmeSnippet`, `workflowsCount`, `buildStatus`, `source`, `syncedAt`).
- **Sandbox honesty note**: Live probes run against the local unlinked fixture (`queueWaiting: 28`, `inventoryTotal: 0`). Production (`https://tth-v1.vercel.app/`) retains its 18 live-verified links and 12 Owner-waiting items until deployed with live `GITHUB_TOKEN` / `VERCEL_TOKEN` / Supabase env vars.
