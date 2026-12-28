# ARCHITECTURE — TIM TECH HUB V3.4.0 (TH61–TH75)

## 1. Operational Principle
**ONE-TIME SETUP – ONE-CLICK CONNECT – AUTO OPERATIONS – HUMAN BY EXCEPTION**

Owner intervenes only for authentication (OTP/2FA/OAuth consent), new permission scopes, cost approvals above `$0`, or high-risk/destructive/production GoLive actions.

## 2. Core Modules (`ecosystemEngine.ts`, `resourceEngine.ts`, `contextEngine.ts`, `server.ts`)
- **TH61 One-Time Setup Engine**: Reusable provider account profiles (`GET /api/ecosystem/setup-accounts`) storing metadata and `secretRef` pointers only — zero plaintext credentials.
- **TH62 One-Click Service Connect**: 10-stage pipeline (`DISCOVER → MATCH → VALIDATE → PLAN → AUTHORIZE → CONNECT → CONFIGURE → VERIFY → SYNC → REPORT`) exposed via `POST /api/setup/one-click` (supports `dryRun` and `retryJobId`) and prominent **TỰ ĐỘNG THIẾT LẬP** actions in Project 360 and Setup Wizard.
- **TH63 Universal Service Hub**: Standardized adapter contracts (`GET /api/ecosystem/adapters`) covering 16+ services with honest `integrationMode` (`api_live` | `contract_ready` | `manual_handoff` | `not_supported`).
- **TH64–TH65 Auto Discovery & Smart Auto Mapping**: 6-class mapping classifier (`EXACT_MATCH`, `HIGH_CONFIDENCE`, `AMBIGUOUS`, `NO_MATCH`, `VERIFIED`, `CONFLICT`) surfaced in `GET /api/portfolio/smart-mappings`. Never overwrites verified links or forces ambiguous repo matches.
- **TH66 Auto Configuration**: Secret-free `.env.example`, required/missing key diff, callback/webhook hints, and rollback plan via `GET /api/projects/:id/config-diff`.
- **TH67–TH69 Auto Verification, Metadata Sync & Single Source of Truth**:
  - 7-level verification ladder (`VerificationEvidenceRecord`).
  - Live Vercel team-scoped `/v9/projects/:name` lookup with paginated `fetchVercelTeamProjects` fallback on 404 (fixes V3.3.1 stale `store.deployments` inventory bug).
  - Evidence-based `readWorkspacePackageEvidence()` and `detectStackFromDependencies()` separating `sourceVersion`, `deploymentVersion`, and profile `version` (fixes `TIM001` `v0.1.0` and prevents unverified `Next.js` guessing).
  - `syncProjectServicesFromResources()` keeps `project.resources`, `store.projectServices`, and legacy fields synchronized.
- **TH74 Human Authentication Checkpoint**: `AutomationCheckpoint` (`GET /api/checkpoints`, `POST /api/checkpoints/:id/resolve`) with plaintext secret blocking and seamless fallthrough to legacy `store.checkpoints`.
- **TH75 GoLive Readiness & Zero Cost Control**: `GET /api/projects/:id/golive-readiness` evaluates `NOT_READY | READY_FOR_TESTING | READY_FOR_APPROVAL | APPROVED | LIVE_VERIFIED | DEGRADED` with `$0` default cost guard.
- **Batch Setup & Job Engine**: `POST /api/setup/batch`, `GET /api/jobs`, `GET /api/jobs/:id`, `POST /api/jobs/:id/cancel`.

## 3. TIM Ecosystem Connect & Internal API Gateway (`/api/connect/v1/*`)
- Endpoints:
  - `GET /api/connect/v1/health`
  - `GET /api/connect/v1/capabilities`
  - `GET /api/connect/v1/openapi.json` (OpenAPI 3.1.0)
  - `GET /api/connect/v1/services`
  - `GET /api/connect/v1/resources` (scoped Bearer token when `TIM_CONNECT_CLIENTS_JSON` is configured; metadata-only preview otherwise)
  - `POST /api/connect/v1/events` (HMAC-SHA256 via `x-tim-signature` + `x-tim-timestamp` 5-minute replay window when `TIM_CONNECT_WEBHOOK_SECRET` is set, `Idempotency-Key` 409 guard, `x-correlation-id` tracing)
  - `GET /api/connect/v1/jobs` and `GET /api/connect/v1/jobs/:id`
- Registered ecosystem apps (`GET /api/ecosystem/apps`): VinaOffice, VinaSheet, SOCIVI, NEXO ERP, NEXO ONE, BIZBOX, ROAR Coffee, NESTRA, NTrip, BAKERA, VIVORA, DENHUB.

## 4. App Integration Contracts (`CONTRACT_READY`)
### VinaOffice & VinaSheet (`GET /api/ecosystem/contracts/vinaoffice`)
- Status: `CONTRACT_READY` (no external DB coupling; each app owns its own database).
- Events delivered via `POST /api/connect/v1/events` with scoped service token + HMAC-SHA256.

### SOCIVI (`GET /api/ecosystem/contracts/socivi`)
- Status: `CONTRACT_READY`.
- Content lifecycle: `DRAFT → APPROVED → SCHEDULED → PUBLISHING → PUBLISHED → FAILED`.
- **External adapter distinction**: Postiz is explicitly classified as an external publishing adapter, NOT an internal TIM app.

## 5. Additive Database Migration & Rollback
- Migration file: `supabase/migrations/20261228_v340_ecosystem_connect.sql`.
- Strictly additive & idempotent (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `service_role`-only RLS). Does **not** drop or mutate existing V3.3.1 tables or production rows.
- **Rollback Plan**:
  1. Revert application deployment to the previous V3.3.1 release commit/image (the additive tables and nullable columns in Supabase are backwards-compatible and safely ignored by V3.3.1).
  2. Internal resource unlinking (`POST /api/projects/:id/resources/:kind/unlink`) only removes internal Hub pointers and never deletes external GitHub repos, Vercel projects, or Supabase databases.
  3. Only if explicitly desired by Owner after backup, drop unused V3.4.0 tables (`connect_events`, `verification_evidence`, `human_checkpoints`, `automation_jobs`, `provider_accounts`) manually in Supabase SQL Editor.
