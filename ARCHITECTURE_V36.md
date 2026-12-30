# ARCHITECTURE — TIM TECH HUB V3.6.0 (Autonomous Project Operations — Customer Zero)

## 1. Overview & Guiding Principles
- **Canonical Repository**: `https://github.com/taminhnghia/TTH-V1`
- **Production Surface**: `https://tth-v1.vercel.app/`
- **Principle**: `CODE FIRST → SERVICES LAST → ONE-TIME SETUP → GO LIVE`
- **Zero Destructive Migration**: All new V3.6.0 `HubStore` fields (`healthMonitorConfig`, `opsIncidents`, `agentTaskLogs`) are optional and backwards-compatible. Existing 44 canonical profiles, verified links, Owner decisions, and all audit log entries are preserved verbatim.
- **Honesty Contract**: Link verification (`linkVerified`) is strictly separated from full 7-dimension operational verification (`fullOperationalVerified`). Logical AI roles are never misrepresented as running background daemons.

## 2. Core Modules
1. **`operationsEngine.ts` (Pure Domain Engine)**
   - `OPS_AGENT_ROLES_18`: 18 structured logical AI roles (`01 PD` Portfolio Director through `18 INC` Incident Response Specialist), each explicitly marked `executionMode: 'logical_role'` with scoped permissions, evidence outputs, and Owner approval gates.
   - `APPROVAL_POLICY_RULES`: 10 explicit governance rules separating `auto_permitted` low-risk reads/dry-runs from `owner_approval_required` actions (production DB migration, data deletion, secret rotation, RBAC changes, paid services, DNS changes, unauthorized releases, live payment activation).
   - `OWNER_FINALIZATION_SPECS` & `buildOwnerFinalizationRecords()`: Dedicated decision plane for the remaining 9 records:
     - **Independent Preservation (2)**: `TIM016` (`NESTRA Pro`, never auto-merged with `TIM015`) and `TIM018` (`NTRIP Pro`, never auto-merged with `TIM017`).
     - **Deferred Candidates (7)**: `TIM007`, `TIM013`, `TIM027`, `TIM033`, `TIM034`, `TIM036`, `TIM037`. Never permanently marked `no_source` without explicit confirmation; deferred records stay visible without blocking active projects.
   - **Evidence Freshness**: `computeEvidenceFreshness()` classifies timestamps as `fresh` (≤24h), `aging` (≤7d), `stale` (>7d), or `missing`.
   - **Incident Workflow & Deduplication**: `dedupeAndUpsertIncident()` groups repeated findings by SHA-1 fingerprint (`projectCode:dimension:title`). `canTransitionIncidentStage()` enforces `DETECT → DIAGNOSE → PROPOSE → REVIEW → EXECUTE → VERIFY → REPORT`, blocking `EXECUTE` unless `ownerApproved === true`.
   - **One-Time Setup Engine**: `buildProjectSetupChecklist()` covers 6 providers (`github`, `vercel`, `supabase`, `firebase`, `gemini`, `payos`), inspects env key presence only (never exposing values), preserves `TIM005` Firebase without forcing Supabase migration, and keeps PayOS commercial activation gated behind Owner approval.
   - **Sync Governance & Customer Zero `TIM001` Pilot**: `buildSyncGovernanceStatus()` tracks canonical GitHub source, commit-vs-deployment SHA alignment, rollback reference, and AIS sync honesty. `buildTim001PilotReport()` reports deep readiness, durable jobs, audit preservation, commercial-disabled state, and read-only `TIM005` NEXO ONE Vercel 404 diagnostic guidance.
   - **Operational Export**: `buildOperationalExport()` outputs a consistent `schemaVersion: "3.6.0"` snapshot with a single `exportedAt` timestamp and preserved `TIM002 → TIM004` inheritance (`inheritedFrom: "TIM004"`, zero duplicate `TIM004`).

2. **Backend API (`server.ts`, `SCHEMA_VERSION = '3.6.0'`)**
   - `GET /api/health/ready`: Enriched with `deepReadiness` (`dbLatencyMs`, `auditLogCount`, `totalProjectsCount`, canonical `activeProjectsCount`, `jobsCount`, `incidentsOpenCount`, `commercialEnabled: false`); preserves minimal payload for unauthenticated `supabase_jwt` callers.
   - `GET /api/ops/overview`: Unified Operations Center payload (44 snapshots, portfolio summary, health monitor config, sync governance, approval policies, 18 roles, recent tasks, incidents, `TIM001` pilot).
   - `GET /api/ops/owner-finalization` & `POST /api/ops/owner-finalization/confirm`: Strict `dryRun` default, RBAC (`canMutate` → `403` for viewer), blocks unconfirmed permanent `no_source` (`400`), blocks plaintext secrets (`400`), preserves separate identities for `TIM016`/`TIM018`, resolves waiting checkpoints, and preserves all prior audit logs.
   - `GET/PUT /api/ops/health-monitor/config` & `POST /api/ops/health-check`: Honest `manual_or_external_cron` serverless trigger model, duplicate-run `409` lock, pause guard (`409` unless `force: true`), bounded concurrency (`3`), and automatic incident deduplication.
   - `GET /api/ops/incidents` & `POST /api/ops/incidents/:id/transition`: Owner approval gate enforced server-side before `EXECUTE`.
   - `GET /api/ops/agents` & `POST /api/ops/agents/:id/run-task`: Logs `logical_role` proposals; blocks secret patterns in task titles (`400`).
   - `GET /api/ops/setup-checklist/:projectId`, `GET /api/ops/tim001-pilot`, `GET /api/ops/sync-governance`, `GET /api/ops/export`.

3. **Frontend UI (`src/components/OperationsCenterView.tsx`, `src/navigation.ts`, `src/App.tsx`)**
   - Added `ops_center` (**Trung tâm Vận hành**) inside the existing `ops` (**Vận hành**) group (preserving exactly **8** Level-1 navigation groups).
   - Set `ops_center` as default landing route with Vietnamese-first responsive desktop table & mobile card layouts across 6 tabs: Overview, Owner 9 Finalization, Health & Incidents, 18 Logical Roles, `TIM001` Pilot & Setup Checklist, and Sync Governance.
   - Global `Dry-run (chưa ghi)` safety toggle and `Xuất JSON V3.6` export action.

## 3. Serverless Health Monitoring Model
- Vercel serverless functions do **not** run persistent background daemons.
- V3.6.0 honestly reports `triggerMode: "manual_or_external_cron"`. Scheduled polling is triggered either manually from the UI or via an external free cron/scheduler calling `POST /api/ops/health-check` with proper authentication.

## 4. Database Migration Requirements
- **None required**. No SQL DDL migrations are needed. New optional keys inside the JSON/JSONB `HubStore` snapshot default safely at runtime.

## 5. Rollback Reference
- If a rollback is needed after syncing to GitHub/Vercel:
  1. Revert to the previous stable V3.5.4 commit (baseline reference prior to V3.6.0: `61fd7421c88bc8f8c934afeaac5f7ab5691a04c9` or latest V3.5.4 `main` commit).
  2. Redeploy via Vercel Instant Rollback on `tth-v1`.
  3. Existing `HubStore` data stays readable by V3.5.4 because V3.6.0 only adds optional keys and never mutates or deletes historical records or audit logs.

## 6. Owner Setup Checklist (Production)
- [ ] Sync this code to `taminhnghia/TTH-V1` via the AI Studio **GitHub** button and verify GitHub Actions CI passes.
- [ ] Confirm Vercel Production environment variables exist (values never exposed in UI): `GITHUB_TOKEN`, `VERCEL_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, optional `GEMINI_API_KEY`.
- [ ] Review and confirm the **9 Owner Finalization** decisions in `Trung tâm Vận hành → Chốt 9 hồ sơ` (run `Dry-run` first, then apply).
- [ ] Keep `TIM016` (`NESTRA Pro`) and `TIM018` (`NTRIP Pro`) preserved independently.
- [ ] Run read-only `TIM005` (`NEXO ONE`) Vercel 404 investigation before taking any deployment action.
- [ ] Keep commercial payment activation (`PayOS`) disabled until sandbox & legal acceptance.
- [ ] (Optional) Configure an external free cron calling `POST /api/ops/health-check` if periodic automated checks are desired.
