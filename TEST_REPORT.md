# TEST REPORT — TIM TECH HUB V3.5.1

Date: 2026-12-29

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.5.1`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (8 Level-1 nav groups, 44 projects, 18 AI agents, version `3.5.1`) |
| Reliability & V3.5.1 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 26 / 26 passed (includes V3.5.1 Unit + Integration tests covering Canonical Registry `TIM001–TIM044`, all 12 priority candidate repos, preserved 5 verified links, Unified/Pro preference, PayOS read-only detection, 7-dimension verification matrix, Vercel HTTP 404 Vietnamese diagnosis, and mapping change log / rollback with RBAC `403` and non-deadlocking `mutationMutex`) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Vercel `3bf65ff` symbols | `grep` in `server.ts` | **PASS** | 20 references preserved |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `/api/portfolio/canonical-registry`, `POST /api/batch/analyze`, `/api/mapping/changelog` | **PASS** | `version: "3.5.1"`, registry `total: 44` (`active: 20`, `consolidated: 2`, `historical: 5`, `no_source: 8`, `non_software: 9`), `preserved: 5`, `candidates: 12`, `changelog: 0` |
| Playwright E2E | `npx playwright test` | **NOT_RUN** | Chromium binary unavailable in sandbox |
| Git branch / commit SHA / push / CI | `git` / GitHub Actions | **NOT_RUN** | No `.git` repository or `GITHUB_TOKEN` in sandbox |
| Vercel Production Deploy & Live Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox |
| Supabase Live Migration | Live DB | **NOT_RUN** | No Supabase credentials in sandbox |

## Key Bug Caught & Fixed During V3.5.1 Verification
- **Re-entrant `mutationMutex` deadlock on `POST /api/mapping/changelog/:id/rollback`**: Added `reqPath.startsWith('/mapping/changelog/')` to `isExternalNonStoreMutation()` in `server.ts` so `commitStorePatch()` acquires the lock cleanly without hanging.
- **Batch Setup verified-link protection**: Guarded `buildBatchResolutionItems()` so `repoOverrides` never proposes overwriting an already-verified GitHub link (especially `TIM001`, `TIM003`, `TIM005`, `TIM006`, `TIM009`).
- **TypeScript control-flow narrowing**: Wrapped closure-assigned rollback outcome in a typed box object in `server.ts`.
