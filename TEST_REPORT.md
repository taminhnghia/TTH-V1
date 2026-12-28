# TEST REPORT — TIM TECH HUB V3.3.0

Generated from actual executed commands in this environment. No unexecuted check is marked PASS.

| Check | Command | Status | Result |
|---|---|---|---|
| TypeScript typecheck | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.3.0`) |
| Smoke & API tests | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed |
| Reliability, Concurrency, Idempotency, Supabase Recovery, Go-Live, Vercel `3bf65ff`, Gemini Gateway V3.2.3 & One Command 2.0 V3.3.0 | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 15 / 15 passed (includes 6-mode intent classification, 18-agent non-overlapping pipeline, Live Context secret scrubbing + cache, 5-min discovery cache + probe bypass + 404 eviction, `EXISTING_PROJECT_REQUIRED` 400, durable `OneCommandRun` at `awaiting_approval`, non-duplicating promote attach, and `POTENTIAL_DUPLICATE_PROJECT` 409 guard) |
| Merge conflict & Vercel `3bf65ff` preservation scan | Node scan on core server/UI/test files | **PASS** | `NO_CONFLICT_MARKERS`; `buildVercelScopedUrl`, `fetchVercelTeamProjects`, `VERCEL_TEAM_ID`, `VERCEL_TEAM_SLUG`, `/api/portfolio/vercel/discover`, `/v9/projects/tth-v1` all present |
| Secret hygiene scan | Regex scan across core server/UI/test files | **PASS** | `SECRET_SCAN_CLEAN` (0 leaks) |
| Hardcoded `gemini-helium` runtime scan | Scan `aiGateway.ts` & `server.ts` | **PASS** | `RUNTIME_HELIUM_CLEAN` |
| Live Dev Health Probe | `GET http://127.0.0.1:3000/api/health/live` | **PASS** | `ok: true`, `status: "alive"`, `version: "3.3.0"` |
| Live Context Engine Probe | `GET http://127.0.0.1:3000/api/factory/context/ecosystem` | **PASS** | `scope: "ecosystem"`, `summaryLine: "1 VERIFIED · 2 INFERRED · 2 UNKNOWN"`, `modes: 6`, `pipelineAgents: 18` |
| Live One Command Runs Probe | `GET http://127.0.0.1:3000/api/factory/one-command/runs` | **PASS** | `runsCount: 0`, `modesCount: 6` |
| Desktop E2E browser run | `npm run test:e2e:desktop` | **NOT_RUN** | Chromium binary missing in sandbox |
| Mobile E2E browser run | `npm run test:e2e:mobile` | **NOT_RUN** | Chromium binary missing in sandbox |
| Git commit / push & GitHub Actions CI | Remote `git push` / CI | **NOT_RUN** | No `.git` directory or GitHub credentials in this sandbox |
| Live Vercel Production deploy | `https://tth-v1.vercel.app/` | **NOT_RUN** | No Vercel CLI/token in this sandbox |
| Live Supabase Auth / CRUD / Cold-Start | Against `wgtlknioxjpnbbtehaoq` | **NOT_RUN** | Supabase env vars are not configured in this sandbox |

## Key V3.3.0 Fixes & Verified Evidence

1. **Duplicate protection false-positive fix**: Initial `findPotentialDuplicateProject()` substring matching flagged `ROAR Coffee P11 Social Media Orchestrator` against `ROAR Coffee` (`409` on `tests/smoke.test.mjs` test 12). Tightened to exact code/title match or `>= 0.75` Jaccard token similarity so legitimate new modules proceed while true duplicates are blocked with `409 POTENTIAL_DUPLICATE_PROJECT`.
2. **Type safety fixes caught by `tsc --noEmit`**: Aligned `contextEngine.ts` with `DeploymentRecord` (`deploymentUrl`, `status`) and `DomainRecord` (`domain`), and switched `FactoryView.tsx` to read `ApiError.data`.
3. **One Command governance honesty**: Verified `POST /api/factory/one-command` leaves durable `OneCommandRun` in `awaiting_approval` (not falsely `completed`) until human Owner approves `GATE_01`.
4. **Preserved assets & invariants**: `vercel.json`, `api/index.ts`, Vercel commit `3bf65ff`, Gemini Gateway V3.2.3, **44 projects (`TIM001`–`TIM044`)**, **18 AI agents**, **17 services**, and **15 integrations** remain intact.
