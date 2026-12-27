# VERCEL DEPLOYMENT GUIDE — TIM TECH HUB V3.2.2

## Runtime & Build Settings

- **Node.js**: `>=22.0.0`
- **Build Command**: `npm run build`
- **Serverless Entry**: `api/index.ts` (via `vercel.json`)
- **Output Directory**: `dist`

## Required Environment Variables (Names Only)

### Experience / Preview (Safe Isolated Demo)
- `APP_MODE=experience`
- `APP_URL`
- Optional: `GEMINI_API_KEY`, `GITHUB_TOKEN`, `VERCEL_TOKEN`

### Production (Fail-Closed)
- `APP_MODE=production`
- `APP_URL`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

### Optional Integrations (Server-Side Only)
- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY`, `OPENAI_COMPAT_MODEL`
- `GOOGLE_DRIVE_OAUTH_CLIENT_ID`, `GOOGLE_SHEETS_OAUTH_CLIENT_ID`
- `SOCIVI_API_BASE_URL`, `SOCIVI_API_KEY`
- `N8N_WEBHOOK_BASE_URL`, `N8N_API_KEY`
- `POSTIZ_API_URL`, `POSTIZ_API_KEY`
- `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` (only after GATE 04 approval)

## Pre-Deploy Checklist

1. Apply Supabase migrations `0001_tim_tech_hub_schema.sql` and `0002_smp05_persistent_operations.sql`.
2. Confirm GitHub Actions CI (`verify` + `e2e`) passes on your branch/PR.
3. Verify `/api/health/live` returns `200` and `/api/health/ready` returns `200` with `dbReady: true`, `dbHealthy: true`, `dbInitialized: true`.
4. Confirm `POST /api/reset-demo` returns `403 DEMO_RESET_FORBIDDEN_IN_PROD`.
