# TEST REPORT — TIM TECH HUB V3.4.1

Date: 2026-12-28

| Check | Command / Probe | Status | Result |
| --- | --- | --- | --- |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build | `npm run build` (`vite build`) | **PASS** | Build succeeded (`3.4.1`) |
| Smoke test suite | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed (8 Level-1 nav groups, 44 projects, 18 AI agents, version `3.4.1`) |
| Reliability & V3.4.1 suite | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 21 / 21 passed (includes TH76 multi-team Vercel discovery mock, TH78 Firebase/Supabase DB detection, TH80 AI separation, TIM005 canonical, TH81 Batch Resolution `UNKNOWN != READY`, TH84 GoLive integrity, TH85 fail-closed Production Connect API `503 CONNECT_AUTH_NOT_CONFIGURED`, TH86 Global Inventory & Access Matrix, TH87 Resume in-place without duplicate jobs) |
| Git conflict markers | `grep` across repo | **PASS** | `NO_CONFLICT_MARKERS` |
| Secret scan | `grep` key patterns across repo | **PASS** | `SECRET_SCAN_CLEAN` |
| Runtime `gemini-helium` check | `grep` runtime files | **PASS** | Only excluded comment/denylist entry in `aiGateway.ts` |
| Vercel `3bf65ff` symbols | `grep` in `server.ts` | **PASS** | 18 references preserved |
| Live Dev Probes (`127.0.0.1:3000`) | `/api/health/live`, `/api/connect/v1/health`, `TIM001`, `TIM005`, `/api/inventory/global`, `/api/services/access-check`, `/api/batch/analyze` | **PASS** | Version `3.4.1`, all 44 projects analyzed |
| Playwright E2E | `npx playwright test` | **NOT_RUN** | Chromium binary unavailable in sandbox |
| Git push / GitHub Actions CI | `git push` | **NOT_RUN** | No `.git` repository or GitHub token in sandbox |
| Vercel Production Deploy | `https://tth-v1.vercel.app/` | **NOT_RUN** | No Vercel token in sandbox |
| Supabase Live Migration | `supabase/migrations/20261228_v340_ecosystem_connect.sql` | **NOT_RUN** | No Supabase credentials in sandbox |

## Key Bugs Caught & Fixed During V3.4.1 Verification
1. **SSOT Braces & Field Alignment**: Closed missing loop braces in `ecosystemEngine.ts` (`syncProjectServicesFromResources`), aligned `matchVercelProjectForRepo`, `project.domain`, and `SmartMappingOption.fullName` in `server.ts` and `SetupWizardView.tsx`.
2. **TH85 Production Fail-Closed Auth Delegation**: `auth.ts` previously intercepted `GET /api/connect/v1/resources` and `POST /api/connect/v1/events` with Supabase JWT `401` before reaching the Connect Gateway's own fail-closed handler. Delegated those two machine-to-machine routes cleanly so they enforce `503 CONNECT_AUTH_NOT_CONFIGURED` when secrets are missing in `APP_MODE=production` and `401` on invalid scoped token/HMAC signature.
3. **SSOT 3-Tier Display (`ProjectModals.tsx`)**: Fixed **Công nghệ & Dịch vụ liên kết** reading `store.services` system status instead of distinguishing **Hệ thống** / **Dự án** / **Vận hành live** from `project.resources` + `store.projectServices`.
4. **Smart Batch Resolution (`TH81`)**: Eliminated V3.4.0 bug where `UNKNOWN` projects were labeled `ready_for_one_click`; Dry-run is now ON by default with inline `repoOverrides`.
