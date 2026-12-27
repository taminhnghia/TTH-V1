# TEST REPORT — TIM TECH HUB V3.2.2

Generated from actual executed commands in this environment. No unexecuted check is marked PASS.

| Check | Command | Status | Result |
|---|---|---|---|
| Locked install check | `npm ci --dry-run --no-audit --no-fund` | **PASS** | Clean dry-run (`package-lock.json` synced to `3.2.2`, 0 conflicts) |
| TypeScript typecheck | `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| Production build & splitting | `npm run build` (`vite build`) | **PASS** | 20 JS chunks; entry chunk **94 KB** (down from 2.2 MB) |
| Smoke & API tests | `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed |
| Reliability, Concurrency, Idempotency, Supabase Recovery & Go-Live | `npm run test:reliability` (`tests/reliability.test.mjs`) | **PASS** | 8 / 8 passed (includes cross-instance `GET /api/store` reload, `meta.mode === 'production'`, non-simulated service action, fail-closed `503` minimal payload) |
| Secret hygiene scan (CI regex) | `grep -rnE ...` | **PASS** | 0 hits (code, tests, `.env.production.example`, `supabase/`) |
| Sanitized fixture email check | `grep -rnE '@gmail\.com' ...` | **PASS** | 0 hits (`fixture`, `seedData`, `.env.production.example`, `supabase/`) |
| Unified SQL migration safety check | `grep -niE '\b(drop table|truncate|delete from)\b'` + policy guard check | **PASS** | 0 destructive SQL statements; every `create policy` preceded by `drop policy if exists` |
| Playwright test discovery | `npx playwright test --list` | **PASS** | 6 tests listed (3 desktop, 3 mobile, `retries: 0`) |
| Desktop E2E browser run | `npm run test:e2e:desktop` | **NOT_RUN** | Chromium binary missing in sandbox (CI installs via `npx playwright install --with-deps chromium`) |
| Mobile E2E browser run | `npm run test:e2e:mobile` | **NOT_RUN** | Chromium binary missing in sandbox (CI installs via `npx playwright install --with-deps chromium`) |
| GitHub push & Vercel deploy | Remote `git push` / Vercel CLI | **NOT_RUN** | No `.git` directory or Vercel CLI/token in this sandbox |
| Live Production Health Probe | `GET https://tth-v1.vercel.app/api/health{,/live,/ready}` | **DIAGNOSED (EXPERIENCE MODE)** | Currently running `3.2.1`, `appMode: "experience"`, `persistenceMode: "experience_ephemeral"`, `supabaseConfigured: false` |
| Live Supabase Auth / CRUD / Cold-Start | Against `wgtlknioxjpnbbtehaoq` | **NOT_RUN** | Supabase host reachable (`HTTP 401` unauthenticated), but Vercel env vars + unified SQL migration are not yet applied |

## Performance Evidence (V3.2.1 → V3.2.2)

- **Entry JS (`dist/assets/index-*.js`)**: `2.2 MB` → `94 KB` (**−95.7%**)
- **JS chunking**: `1` monolithic bundle → `20` route/module/vendor chunks
- **Hero / OG thumbnail (`tim_og_thumbnail_1798277168545`)**: `728,916 B` JPG → `84,658 B` WebP (**−88.4%**, full `1376×768`)
- **Owner avatar (`tim_owner_avatar_1798277165204`)**: `674,774 B` JPG → `4,910 B` WebP (**−99.3%**, `256×256`)

## Key V3.2.2 Verification Notes

1. `tests/e2e/smoke.spec.ts` asserts real visible Desktop sidebar vs real Mobile bottom nav + Mobile drawer + One Command CTA + `Ctrl+K`/`Cmd+K`/click trigger/Escape/focus restore with `retries: 0`.
2. `CommandPalette` opens even before `store` finishes loading and keeps focus trapped cleanly inside the dialog until closed.
3. Master dataset integrity preserved: **44 projects**, **18 AI agents**, **17 services**, **15 integrations**.
