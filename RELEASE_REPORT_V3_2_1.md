# RELEASE REPORT — TIM TECH HUB V3.2.1 (Production Reliability Hotfix)

**Baseline**: V3.2.0 (`b3e38923f07a9f19be72ebb2769cc4b5aa5c0f7a`)
**Target Release**: V3.2.1 — Production Reliability Hotfix
**Date**: 2026-12-27
**Repository**: `https://github.com/taminhnghia/TTH-V1` (not auto-merged or auto-deployed)

## 1. Root Causes Fixed in V3.2.1

1. **GitHub Actions CI Failure (Run `52113478016`)**
   - **Root cause**: `actions/setup-node@v4` with `cache: 'npm'` failed because no `package-lock.json` was committed (only `bun.lock`). Additionally, `esbuild@^0.25.0` conflicted with `vite@8.4.6` peer requirement (`^0.27.0 || ^0.28.0`), and two latent CI blockers existed in tests (`tests/smoke.test.mjs:555` literal synthetic `sk-` token triggering the secret scan; `tests/e2e/smoke.spec.ts:9` asserting `'2.2.0'`, non-viewport-aware mobile nav assertion, and missing `role="dialog"` on `CommandPalette.tsx`).
   - **Fix**: Aligned `esbuild` to `^0.28.0`, generated committed `package-lock.json` (`0` high prod vulnerabilities), switched `.github/workflows/ci.yml` to `cache-dependency-path: package-lock.json` + strict `npm ci --no-audit --no-fund`, constructed the synthetic secret string dynamically in `tests/smoke.test.mjs`, updated `tests/e2e/smoke.spec.ts` to `'3.2.1'` with 15-adapter and viewport-aware checks, and added `role="dialog"` + `aria-modal="true"` to `src/components/CommandPalette.tsx`.

2. **Full-Lifecycle Concurrent Mutation Safety**
   - **Root cause**: Previous mutex only wrapped `persistOrRespond()`, leaving handlers reading and mutating shared `store` before acquiring the lock.
   - **Fix**: Locked the complete read-modify-commit lifecycle for mutating `/api` requests in `server.ts` using `AsyncMutationMutex.acquire()`, rolling back uncommitted mutations automatically whenever a handler returns HTTP `>= 400`. Added `createApp(options?: { storageAdapter?: StorageAdapter })` for isolated HTTP testing.

3. **Complete Actor-Scoped Durable Idempotency**
   - **Root cause**: `IdempotencyCache` was populated without pre-execution lookup, payload fingerprinting, actor scoping, or cross-instance durability.
   - **Fix**: Added canonical payload fingerprinting (`computeIdempotencyFingerprint()`), pre-mutation cache lookup in `server.ts`, `422` response on mismatched payload reuse, exact replay with `X-Idempotent-Replay: true`, actor-scoped keys, and durable cross-instance persistence via `store.idempotencyRecords` saved **before** `origJson(body)` sends the HTTP response (preventing post-response mutex-release races).

4. **Supabase Validation, Cold-Start & Recovery Hardening**
   - **Root cause**: Malformed rows could be misread as empty databases, readiness could report `true` before a valid snapshot was loaded, cold-start seed races could collide, and timeout-after-commit on `PATCH` or recovery sync needed explicit reconciliation.
   - **Fix**: Added `isValidHubStoreSnapshot()`, gated `dbReady` behind `snapshotLoaded`, converted cold-start seed `409` races into `OptimisticLockError` reloads of the winner snapshot, reconciled timeout-after-commit writes, and added `recovered` / `needsReload` synchronization to `probeHealth()`.

## 2. Preserved Ecosystem Integrity

- **44 master projects** (`TIM001`–`TIM044`) preserved intact in `data/tim-tech-hub.fixture.json`.
- **18 factory AI agents** and **17 master services** preserved intact.
- **15 Service Connection Center integrations** verified with honest 6-state status.
- **14 Automated Error Resolution Engine categories** preserved with secret-redacted logs.

## 3. Executed Verification Results (Honest Matrix)

| Check | Status | Details |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| `npm run build` (`vite build`) | **PASS** | Clean production build |
| `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed |
| `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 7 / 7 passed (incl. real HTTP concurrency, idempotency, mock Supabase recovery) |
| Secret hygiene scan (exact CI regex) | **PASS** | 0 hits |
| Fixture `@gmail.com` scan | **PASS** | 0 hits in `data/tim-tech-hub.fixture.json` & `src/seedData.ts` |
| `npm audit --omit=dev --audit-level=high` | **PASS** | 0 vulnerabilities |
| `npx playwright test --list` | **PASS** | 6 tests listed (3 desktop, 3 mobile) |
| `npm run test:e2e:desktop` | **NOT_RUN** | Chromium binary not installed in sandbox (`npx playwright install --with-deps chromium` runs in GitHub Actions) |
| `npm run test:e2e:mobile` | **NOT_RUN** | Chromium binary not installed in sandbox |
| Remote GitHub Actions CI run | **NOT_RUN** | No `.git` / remote push capability in sandbox |
| Live Supabase outage/recovery | **NOT_RUN** | No live `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` configured in sandbox |

## 4. Security Hygiene & Historical Exposure Remediation

- **Current tree**: 0 plaintext secrets detected; `data/tim-tech-hub.fixture.json` and `src/seedData.ts` contain 0 personal `@gmail.com` addresses, 0 active sessions, and 0 login history rows; `data/tim-tech-hub.json` is listed in `.gitignore`.
- **Historical repo finding (no destructive rewrite performed)**: Earlier commits on `TTH-V1` tracked `data/tim-tech-hub.json` and earlier `src/seedData.ts` containing personal email addresses, demo sessions, and login history (no plaintext API keys/tokens detected).
- **Recommended non-destructive remediation**:
  1. Ensure `data/tim-tech-hub.json` is untracked via `git rm --cached data/tim-tech-hub.json` on the release branch.
  2. Rotate any personal/service credentials only if reused outside demo data.
  3. Only coordinate a history scrub (`git filter-repo`) separately with explicit owner approval if privacy requirements demand removing historical email records from public git history.

## 5. Required Environment Variables (Names Only)

- Production runtime: `APP_MODE=production`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- Optional AI/integrations: `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `VERCEL_TOKEN`, `GOOGLE_DRIVE_OAUTH_CLIENT_ID`, `GOOGLE_SHEETS_OAUTH_CLIENT_ID`, `SOCIVI_API_BASE_URL`, `SOCIVI_API_KEY`, `N8N_WEBHOOK_URL`, `POSTIZ_API_KEY`, `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`

## 6. Rollback Strategy

- Revert the V3.2.1 PR commit on `main` (no destructive database migration or data overwrite was introduced; `store.idempotencyRecords` is an optional field compatible with existing snapshots).
- In Vercel, promote the prior verified deployment if a live regression appears after rollout.

## 7. Customer Zero Acceptance Checklist (Manual Steps to Go Live)

1. Commit and push these V3.2.1 changes (including `package-lock.json`) on a branch/PR to `https://github.com/taminhnghia/TTH-V1`.
2. Confirm GitHub Actions `verify` and `e2e` (Desktop + Mobile Playwright) jobs both pass green on the PR.
3. Configure Supabase project environment variables (`APP_MODE=production`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) and apply `supabase/migrations/`.
4. Verify `/api/health/ready` returns `ok: true`, `status: "ready"`, `dbReady: true`, `snapshotLoaded: true`, `persistenceMode: "supabase"`, and run one authenticated write + duplicate idempotency test + temporary outage recovery check against staging/production.
5. Merge and deploy only after all live checks pass.
