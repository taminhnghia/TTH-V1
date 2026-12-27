# RELEASE REPORT — TIM TECH HUB V3.2.2 (Production Hotfix)

**Baseline**: V3.2.1 (`8400d750`)
**Target Release**: V3.2.2 — Production Hotfix
**Date**: 2026-12-27
**Repository**: `https://github.com/taminhnghia/TTH-V1`
**Production URL**: `https://tth-v1.vercel.app/`

## 1. Playwright E2E Fixes (CI run `52116022721`)

- **Fixed Mobile locator bug**: Previously `.first()` matched hidden Desktop sidebar nodes before the Mobile bottom nav. Scoped Desktop checks strictly to `[data-testid="desktop-sidebar"]` and Mobile checks to `[data-testid="mobile-bottom-nav"]` and `[data-testid="mobile-nav-drawer"]` while asserting Desktop sidebar is hidden on Mobile.
- **Tested real Mobile menu & One Command CTA**: Mobile test opens the drawer via **Thêm**, verifies `TIM TECH HUB` and `Trung tâm AI`, closes via the close button, then clicks **One Command** CTA in bottom nav and verifies navigation to `#/factory`. Desktop test verifies **One Command** CTA inside the sidebar.
- **Fixed flaky Command Palette (`Ctrl+K` / `Cmd+K`)**:
  - Registered capture-phase `keydown` listener ignoring IME composition and matching both `e.key.toLowerCase() === 'k'` and `e.code === 'KeyK'`.
  - Hoisted `<CommandPalette />` outside the `{store && ...}` guard so shortcuts work instantaneously even before `/api/store` finishes loading.
  - Added readiness markers (`data-app-ready`, `data-shortcuts-ready`, `data-store-ready`) so E2E waits deterministically for hydration instead of arbitrary timeouts.
  - Added `requestAnimationFrame` autofocus, `Tab` focus trap, `Escape` closing, trigger `aria-label`, Quick Search button inside Mobile drawer, and focus restoration to trigger (`[data-testid="command-palette-trigger"]`).
- **Zero masking**: Set `retries: 0` in `playwright.config.ts`, `trace: 'retain-on-failure'`, and zero `.skip()`.

## 2. Performance Optimizations

| Metric | Before (V3.2.1) | After (V3.2.2) | Delta |
|---|---|---|---|
| Entry JS bundle (`dist/assets/index-*.js`) | `2.2 MB` | `94 KB` | **−95.7%** |
| JS chunk count | `1` | `20` | Route/module/vendor split |
| Hero / OG thumbnail (`tim_og_thumbnail_1798277168545`) | `728,916 B` (JPG) | `84,658 B` (WebP, `1376×768`) | **−88.4%** |
| Owner avatar (`tim_owner_avatar_1798277165204`) | `674,774 B` (JPG) | `4,910 B` (WebP, `256×256`) | **−99.3%** |

All UI visuals, module behavior, 44 projects (`TIM001`–`TIM044`), 18 AI agents, 17 services, and 15 integrations are preserved intact.

## 3. Live Production Audit (`https://tth-v1.vercel.app/`)

Direct read-only probes executed on 2026-12-27 against the live Vercel deployment returned:

- `schemaVersion`: `"3.2.1"` (pre-V3.2.2 deploy)
- `appMode`: **`"experience"`**
- `authMode`: **`"experience_demo_isolated"`**
- `persistenceMode`: **`"experience_ephemeral"`** (`isEphemeral: true` — resets on cold start)
- `supabaseConfigured`: **`false`**
- `supabaseAuthConfigured`: **`false`**
- `geminiConfigured` / `openaiConfigured` / `anthropicConfigured` / `githubTokenConfigured` / `vercelTokenConfigured`: **`false`**
- `adapters` (15 total): `NOT_CONFIGURED` (`github`, `vercel`, `supabase`, `gemini`, `openai`, `anthropic`, `n8n`, `postiz`, `payos`); `MANUAL_HANDOFF` (`google_ai_studio`, `google_drive`, `google_sheets`, `vinaoffice`, `socivi`, `base44`).

**No fake Production activation claimed**: Existing Supabase & service env vars are **not** currently active on the Vercel deployment (and this sandbox has no access to Vercel/Supabase dashboards or `.git` remote push). Production fail-closed mode remains strictly enforced when `APP_MODE=production` is set without valid Supabase credentials (never falls back to Local JSON).

## 4. Verification Matrix

| Check | Status | Details |
|---|---|---|
| `npm ci --dry-run --no-audit --no-fund` | **PASS** | Clean lockfile resolution (`3.2.2`) |
| `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| `npm run build` (`vite build`) | **PASS** | 20 JS chunks + WebP assets built cleanly |
| `npm test` (`tests/smoke.test.mjs`) | **PASS** | 16 / 16 passed |
| `npm run test:reliability` | **PASS** | 7 / 7 passed |
| Secret & fixture hygiene scans | **PASS** | 0 hits |
| `npx playwright test --list` | **PASS** | 6 tests listed (3 desktop, 3 mobile, `retries: 0`) |
| `npm run test:e2e:desktop` / `mobile` | **NOT_RUN** | Chromium binary missing in sandbox |
| GitHub push / Vercel deploy | **NOT_RUN** | No `.git` directory or Vercel CLI/token in sandbox |
| Live Supabase Auth / CRUD / cold-start | **NOT_RUN** | `supabaseConfigured: false` on live Vercel; no Supabase creds in sandbox |

## 5. Action Checklist to Complete Production Activation

1. Push V3.2.2 changes to `https://github.com/taminhnghia/TTH-V1` and confirm both GitHub Actions jobs (`verify` and `e2e` Desktop/Mobile with Chromium) pass green.
2. In the **existing** Vercel project (`tth-v1`), set env vars for the **existing** Supabase project (without creating a new database): `APP_MODE=production`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, plus optional provider keys (`GEMINI_API_KEY`, etc.).
3. Confirm migrations (`0001_tim_tech_hub_schema.sql`, `0002_smp05_persistent_operations.sql`) are applied on that existing Supabase database.
4. Redeploy Vercel Production and verify `/api/health/ready` returns `appMode: "production"`, `persistenceMode: "supabase"`, `supabaseConfigured: true`, `snapshotLoaded: true`, `dbReady: true`, then test real sign-in, RBAC, create/edit/read after refresh, re-login, and cold-start persistence.
