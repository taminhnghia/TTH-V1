# TEST REPORT — TIM TECH HUB V3.5.3

Date: 2026-12-29
Baseline reference commit: `3d6d63065f7df18ccc3792390881042a00f68afd` (V3.5.2)

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.5.3`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (44 projects, 18 AI agents, version `3.5.3`) |
| Reliability & V3.5.3 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 30 / 30 passed (includes V3.5.3 mock Unit + Integration tests covering `classifyBatchMode('link_safe')`, separated `processingProgressPct` vs `verificationRatePct`, 6-stage `stageResults`, 7-dimension honesty & `NOT_APPLICABLE`, `fetchWithRetryBackoff`, `TIM003` `head_sha` CI filter, `TIM011` honest resolver + deduplicated checkpoint, HTTP `409` duplicate active job lock, read-only `dryRun`, `retry-failed`, `TIM016`/`TIM018` `pro_preserved` isolation, secret redaction, and 5 ecosystem contracts + validator) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Vercel `3bf65ff` symbols | `grep` across repo | **PASS** | 6 references preserved |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `/api/portfolio/canonical-registry`, `/api/ecosystem/contracts`, `/api/ecosystem/contracts/vinaoffice`, `POST /api/batch/analyze` | **PASS** | `version: "3.5.3"`, registry `total: 44` (`active: 20`, `consolidated: 2`, `historical: 5`, `no_source: 8`, `non_software: 9`), `preserved: 5`, `candidates: 13`, `contracts: 5` (`autoCrossProjectAccess: false`), `vinaoffice: CONTRACT_READY`, `firstClass: "active"` |
| Playwright E2E | `npx playwright test` | **NOT_RUN** | Chromium binary unavailable in sandbox |
| Git branch / commit SHA / push / CI | `git` / GitHub Actions | **NOT_RUN** | No `.git` repository or `GITHUB_TOKEN` in sandbox |
| Vercel Production Deploy & Live Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox |
| Supabase Live Migration | Live DB | **NOT_RUN** | No Supabase credentials in sandbox |

## Root Cause & Key Bugs Fixed During V3.5.3
- **Production `41%` / `verifiedCount: 0` root cause**: `SetupWizardView.tsx` sent `mode: 'link_safe'` while `server.ts` coerced every non-`'apply_safe'` value to `'verify_sync'`, and `progressPct` mixed processing progress with verification readiness (`18/44 ≈ 41%`). Fixed with `classifyBatchMode()` and `computeBatchExecutionMetrics()`.
- **Express route shadowing**: Moved `/api/ecosystem/contracts/vinaoffice` and `/api/ecosystem/contracts/socivi` above `/api/ecosystem/contracts/:id` so both legacy endpoints continue returning `CONTRACT_READY`.
- **TypeScript contract alignment**: Fixed `ReadinessItem.label` in `computeProjectVerificationMatrix()` and aligned `SetupWizardView.tsx` with `BatchExecutionMetrics.unverifiedLinkedCount`, `BatchStageResult.status`/`durationMs`, and `AutomationJob.checkpointData.totalTargetCount`.
- **Honesty invariant check**: `computeProjectVerificationMatrix()` keeps unscanned DB as `UNKNOWN`, configured/detected DB without live ping as `CONFIGURED`/`DETECTED`, homepage HTTP 200 as `PARTIAL`, and `non_software` dimensions as `NOT_APPLICABLE`.
