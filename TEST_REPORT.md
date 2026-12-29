# TEST REPORT — TIM TECH HUB V3.5.2

Date: 2026-12-29

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.5.2`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (44 projects, 18 AI agents, version `3.5.2`) |
| Reliability & V3.5.2 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 28 / 28 passed (includes V3.5.2 Unit + Integration tests covering Active Projects First, `NOT_REQUIRED` for non-software, `TIM001` version sync `3.4.0→3.5.2`, `TIM002↔TIM004` shared-platform confirmation, `TIM003` `forceFreshCi` no-cache, `TIM005` 404 investigation without token leak, `TIM014` `pure-global-360` reverse lookup, `TIM026` `taminhnghia/iMix-` live-only promotion, and Bulk Confirm dry-run/apply/undo/RBAC `403`/verified guard) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Vercel `3bf65ff` symbols | `grep` in `server.ts` + `tests/reliability.test.mjs` | **PASS** | 18 references preserved |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `/api/portfolio/canonical-registry`, `POST /api/batch/analyze`, `/api/mapping/changelog` | **PASS** | `version: "3.5.2"`, registry `total: 44` (`active: 20`, `consolidated: 2`, `historical: 5`, `no_source: 8`, `non_software: 9`), `preserved: 5`, `candidates: 13`, `changelog: 0` |
| Playwright E2E | `npx playwright test` | **NOT_RUN** | Chromium binary unavailable in sandbox |
| Git branch / commit SHA / push / CI | `git` / GitHub Actions | **NOT_RUN** | No `.git` repository or `GITHUB_TOKEN` in sandbox |
| Vercel Production Deploy & Live Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox |
| Supabase Live Migration | Live DB | **NOT_RUN** | No Supabase credentials in sandbox |

## Key Bugs Caught & Fixed During V3.5.2 Verification
- **`computeActivePortfolioSummary()` response contract mismatch**: Added explicit `activeVerified`, `activeReady`, `activeNeedsOwner`, `activeUnknown`, `nonSoftwareCount`, `historicalCount`, `consolidatedCount`, `noSourceCount`, and `notRequiredCount` fields alongside existing counters so backend, UI, and tests stay aligned.
- **TypeScript `AuditResourceType` & nullable `productionUrl`**: Used `'system'` for bulk confirm audit entries and guarded nullable `lookup.vercelProject.productionUrl` in `POST /api/projects/:id/reverse-lookup-vercel`.
- **Test mock alignment**: Matched `/v2/user` + `/v10/projects` in `TIM005` 404 investigation unit test and asserted `.reclassified` on `maybeReclassifyFromLiveEvidence()`.
