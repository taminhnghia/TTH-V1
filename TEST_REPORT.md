# TEST REPORT — TIM TECH HUB V3.4.2

Date: 2026-12-28

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.4.2`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (8 Level-1 nav groups, 44 projects, 18 AI agents, version `3.4.2`) |
| Reliability & V3.4.2 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 22 / 22 passed (includes new V3.4.2 test: omitted `options.env` reads `process.env.VERCEL_TEAM_ID`, `/v2/teams` HTTP `403` surfaced via `teamsApiError`, `PARTIAL_ACCESS`, paginated `/v2/teams` enrichment without duplication, slug-only `scopeType === 'team'`, and `matchVercelProjectForRepo()` for `TIM001` `tth-v1` & `TIM005` `nexoone-asia`) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Secret scan | `grep` key patterns across repo | **PASS** | `SECRET_SCAN_CLEAN` |
| Runtime `gemini-helium` check | `grep` runtime files | **PASS** | Only excluded comment/denylist entry in `aiGateway.ts` (plus unit test & fixture `endpointNote`) |
| Vercel `3bf65ff` symbols | `grep` in `server.ts` | **PASS** | 18 references preserved |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `/api/inventory/vercel/discover`, `/api/services/access-check` | **PASS** | `version: "3.4.2"`, `configuredScope: { teamId: null, teamSlug: null }`, `diagnosisCode: "TOKEN_MISSING"` (honest fail-closed without `VERCEL_TOKEN`), 5 access checks |
| Playwright E2E | `npx playwright test` | **NOT_RUN** | Chromium binary unavailable in sandbox |
| Git push / GitHub Actions CI | `git push` | **NOT_RUN** | No `.git` repository or GitHub token in sandbox |
| Vercel Production Deploy & Live Multi-Team Re-verify | `https://tth-v1.vercel.app/` | **NOT_RUN** | No `VERCEL_TOKEN` in sandbox (Production must re-run discovery after deploy to verify live team scopes) |
| Supabase Live Migration | `supabase/migrations/20261228_v340_ecosystem_connect.sql` | **NOT_RUN** | No Supabase credentials in sandbox |

## Summary of V3.4.2 Hotfix (Vercel Discovery Scope)
1. **Default `options?.env ?? process.env`** in `discoverVercelAllTeamsAndProjects()` (`discoveryEngine.ts`) and explicitly passed `{ env: process.env }` across all 6 call sites in `server.ts`.
2. **Configured Team ID & Slug Support + Pagination**: Always queues configured `VERCEL_TEAM_ID` and/or `VERCEL_TEAM_SLUG`, enriches from paginated `/v2/teams?limit=100` (`pagination.next`, up to 10 pages) without duplicating scopes, and fixes `normalizeVercelProjectItem()` `scopeType` for slug-only teams.
3. **No Silent Error Swallowing**: Captures `/v2/teams` API errors in `teamsApiError` with Vietnamese HTTP `401/403/429` diagnosis, flags `diagnosisCode = 'PARTIAL_ACCESS'` when projects are found, and exposes `configuredScope`.
4. **Sync Matching & UI**: Upgraded `resources/sync` HTTP 404 fallback in `server.ts` to match via `matchVercelProjectForRepo()` (repo → domain → name hint), and added the **Chi tiết phạm vi Vercel đã quét** diagnostic table in `src/components/ControlCentersView.tsx`.
