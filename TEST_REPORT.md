# TEST REPORT — TIM TECH HUB V3.5.4

Date: 2026-12-29
Baseline reference commit: `df3e880` (V3.5.3)

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.5.4`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (44 projects, 18 AI agents, version `3.5.4`) |
| Reliability & V3.5.4 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 32 / 32 passed (adds V3.5.4 mock Unit + Integration tests covering `fetchGithubRepositoryById` `#1514710143` + honest 404/403 + zero secret leak, `TIM014` PureOils unified resolver via `pure-global-360`, paginated GitHub inventory search beyond 60 repos by name/URL/ID, dry-run read-only `owner-decision` & `shared-platform`, `TIM002`↔`TIM004` shared platform confirmation with changelog, `TIM011` `no_source`, `TIM016`/`TIM018` `deferred` preserving existing resources, Owner Resolution Queue filtering, and secret-blocking HTTP 400) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Stale `3.5.3` version scan | `grep` excluding docs/comments | **PASS** | 0 active `3.5.3` version strings remaining |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `/api/portfolio/canonical-registry`, `/api/inventory/github/repositories`, `/api/owner/resolution-queue`, `POST /api/batch/analyze` | **PASS** | `version: "3.5.4"`, registry `total: 44` (`active: 20`, `consolidated: 2`, `historical: 5`, `no_source: 8`, `non_software: 9`), `inventorySchema: "3.5.4"`, `queueSchema: "3.5.4"` (`queueWaiting: 28` on fresh unlinked seed), `analyzeSchema: "3.5.4"`, `firstClass: "active"`, `activeTotal: 20`, `notRequiredCount: 14` |
| Playwright E2E | `npx playwright test` | **NOT_RUN** | Chromium binary unavailable in sandbox |
| Git branch / commit SHA / push / CI | `git` / GitHub Actions | **NOT_RUN** | No `.git` repository or `GITHUB_TOKEN` in sandbox |
| Vercel Production Deploy & Live Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox |
| Supabase Live Migration | Live DB | **NOT_RUN** | No Supabase credentials in sandbox |

## Root Causes Fixed in V3.5.4
- **PureOils (`TIM014`) mismatch across tools**: Fixed all 3 causes — removed `slice(0, 60)` dropdown truncation in `SetupWizardView.tsx`, upgraded `resolveCandidateFromInventory()` in `discoveryEngine.ts` to unify Vercel reverse lookup hints + numeric GitHub IDs, and added `fetchGithubRepositoryById()` (`GET /repositories/:id`) with unified `discoveredCandidate` persistence inside `candidateRepos`.
- **Owner decisions missing from changelog**: Updated `recordMappingChangeLog()` in `resourceEngine.ts` so `shared_platform_confirm` and `owner_decision_*` actions are always logged even when `github.repoFullName` / `vercel.projectName` did not change.
- **Repository record shape mismatch caught by TypeScript**: Aligned newly upserted discovered repos with exact `RepositoryRecord` fields (`latestCommitSha`, `readmeSnippet`, `workflowsCount`, `buildStatus`, `source`, `syncedAt`).
- **Sandbox honesty note**: Live probes run against the local unlinked fixture (`queueWaiting: 28`, `inventoryTotal: 0`). Production (`https://tth-v1.vercel.app/`) retains its 18 live-verified links and 12 Owner-waiting items until deployed with live `GITHUB_TOKEN` / `VERCEL_TOKEN` / Supabase env vars.
