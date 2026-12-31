# CHANGELOG — TIM TECH HUB

## V3.9.0 (2026-12-31) — Autonomous AI Orchestrator, Real Execution Engine & One Command Workspace

### Added & Verified
- **Autonomous Orchestrator (`orchestratorEngine.ts`)**:
  - Natural-language idea → structured `OrchestratorBlueprint` + cycle-checked Task Dependency Graph (DAG) with explicit parallel (`SA`, `SEC`) and sequential (`BA` → `SA`/`SEC` → `FE` → `QA` → `DOC` → conditional `REL` Owner Gate) stages.
  - Strict cross-project isolation (`projectId` enforced on every task and artifact).
- **Real Execution Engine (8 Honest Adapters)**:
  - Distinguishes `AVAILABLE`, `CONFIGURED`, `VERIFIED`, `EXECUTABLE`, `BLOCKED`, `MANUAL_REQUIRED`.
  - Live-verified `EXECUTABLE` in sandbox: `code_workspace`, `test_runner`, `documentation_generator`. External services without live credentials stay honestly `CONFIGURED` / `AVAILABLE` / `MANUAL_REQUIRED`.
- **Durable Job Engine**:
  - Atomic single-worker lease claim, heartbeat renewal, duplicate-claim prevention, idempotency keys, concurrency limit, exponential backoff retry, dead-letter queue (DLQ), expired-lease crash recovery, pause/resume/cancel, and checkpoint history.
  - Added proposal-only SQL migration `supabase/migrations/20261231_v390_orchestrator_proposal.sql` (`FOR UPDATE SKIP LOCKED` atomic claim + RLS notes; NOT auto-applied). Neon remains LAB-isolated.
- **18-Agent Structured Contracts**:
  - Reuses all 18 canonical roles (`OPS_AGENT_ROLES_18`) with exact IDs (`SEC=agent-09`, `DOC=agent-15`, `REL=agent-17`, etc.), `inputSchema`, `outputSchema`, `toolPermissions`, `forbiddenActions`, `executionPolicy`, `tokenBudgetPerTask`, and `canExpandOwnPermissions: false`.
- **One Command Workspace & Real SSE Stream (`src/components/OneCommandWorkspace.tsx`, `src/components/FactoryView.tsx`, `src/components/OverviewView.tsx`, `server.ts`, `src/api.ts`)**:
  - Added `Orchestrator V3.9` tab inside `FactoryView` (keeping all 8 prior tabs intact) with single-screen composer, DAG accordion, 18-Agent contract viewer, live logs, sandboxed `<iframe sandbox="" srcDoc>` preview, Owner approvals/blockers, and 8-adapter + quota panel.
  - Wired real server-push SSE (`GET /api/v39/orchestrator/stream`) updating both One Command Workspace and Portfolio Command Center (`OverviewView`).
- **Real Isolated Execution Verification**:
  - Customer Zero `TIM001` (`orch-mybc2kxa-059e82`): completed `6/6` (100%), real `node --test verify_artifact.test.mjs` PASS (exit 0, SHA-256 evidence digests, `PARTIAL_EVIDENCE` without fabricating 95/100).
  - Sandbox Sample App (`orch-mybc2l6b-b1b5ca`): completed `6/6` (100%), generated `index.html`, `appLogic.mjs`, `app.test.mjs`, `EVIDENCE_REPORT.md`, real `node --test app.test.mjs` PASS (exit 0).
- **Wiki, Docs & Acceptance Tests**:
  - Updated `src/wikiData.ts` (`WIKI_VERSION = '3.9.0'`, `W20` guide separating real V3.9.0 vs V3.9.1+ roadmap).
  - Added `ARCHITECTURE_V39.md`.
  - Added **Test 50** (V3.9.0 Unit) & **Test 51** (V3.9.0 Integration) to `tests/reliability.test.mjs`.

## V3.8.3 (2026-12-30) — Intelligent Wiki, Final Resource Hardening & Premium Factory Foundation

### Added & Hardened
- **Final Resource Hardening (`cleanupEngine.ts`, `server.ts`, `src/api.ts`, `src/components/CleanupHardeningBar.tsx`, `src/components/ResourceCleanupPanel.tsx`, `src/types.ts`)**:
  - **Inventory Reconciliation** (`GET /api/v38/cleanup/reconciliation`): compares reference inventory (`198`) vs live GitHub/Vercel scan count (e.g., `178`, delta `+20`), surfacing honest key audit cards for `TIM016` (NESTRA Pro), `TIM018` (NTRIP Pro), `TIM026` (iMix ↔ Kairo-V1 verification pending), and `TIM038` (DOCMAC `NEEDS_REVIEW` / DOCMAC-V1).
  - **Exact Resource ID Protection for Pro**: `getProtectedProExactResourceIds()` hard-protects `TIM016` and `TIM018` by exact `gh:<id>` / `vc:<id>` IDs even if renamed or unlinked by name.
  - **Strict `evidenceComplete` Logic**: `computeStrictEvidenceComplete()` guarantees `evidenceComplete` is strictly `false` (and classifies as `UNKNOWN_BLOCKED`) whenever any required dependency dimension is `'unknown'`/`null` or `missingEvidenceReasons` is non-empty.
  - **Batched, Rate-Limited Deep Scan Queue** (`GET/POST /api/v38/cleanup/deep-scan/queue`, `/step`, `/control`): processes deep scans in configurable batches with rate-limit metadata (`rateLimitDelayMs`, `maxRequestsPerMinute`), persisted progress (`pause` / `resume` / `reset`), and RBAC (`403` for viewer). Eliminates manual per-item clicking with ZERO real delete/archive/pause.
- **Intelligent Wiki W01–W20 & Contextual Help (`src/wikiData.ts`, `src/components/IntelligentWikiView.tsx`, `src/components/FactoryOpsViews.tsx`, `src/App.tsx`)**:
  - Added complete **20-chapter Vietnamese-first Intelligent Wiki (`W01`–`W20`)** inside **Trung tâm tri thức (`knowledge_base`)** alongside the existing TH70–72 AI Knowledge Base tab.
  - Every chapter includes real truthful guides aligned with existing live features (no unbuilt features presented as live), clickable module deep links, instant search, category filter, sticky Table of Contents, FAQ, troubleshooting, copyable sample prompts (`W19`), version changelog (`W20`), print view (`window.print()`), and Markdown/JSON export.
  - Added contextual **Trợ giúp (`Help`)** button in the top header opening `<WikiHelpDrawer />` mapped automatically to the active screen (`getWikiTopicForModule(module)`).
- **Premium Product DNA & Autonomous Factory Foundation (`productDnaEngine.ts`, `server.ts`, `src/api.ts`, `src/components/PremiumFactoryPanel.tsx`, `src/components/FactoryView.tsx`)**:
  - Embedded **Vision**: `ONE IDEA. ONE COMMAND. ONE EXCEPTIONAL PRODUCT.`, **3 Core Engines** (`Autonomous Software Factory`, `Premium Design Engine`, `Product Quality Gate`), and **100-Point Signature Rubric** (target `95/100`: UX `25`, UI `20`, Brand Identity `10`, Functionality `10`, Mobile Experience `10`, Performance `10`, Security & Stability `5`, Accessibility `5`, Motion & Interaction `5`).
  - **Honesty & Blocking Gate**: `evaluateProductDna()` rejects scores without `evidenceRef` (`NOT_EVALUATED`, `score: null`) and sets `deliveryBlocked: true` whenever critical security fails or core functionality is broken.
  - **18 AI Agent Execution Capability Matrix & V3.9 Architecture** (`GET /api/v38/factory/capabilities`): transparently inventories all 18 roles across 7 real dimensions (`prompt_generation`, `code_generation`, `code_execution`, `real_testing`, `github_commit`, `vercel_deploy`, `browser_qa`), separating working vs missing capabilities, and defines the **V3.9 Autonomous Orchestrator** blueprint (Gemini API + Supabase durable queue + GitHub Actions isolated runner + Draft PR + Playwright CI + Owner Gate — eliminating mandatory copy-paste to AIS).
- **Tests & Global Version Bump (`3.8.3`)**:
  - Added **Test 48** (V3.8.3 Unit) & **Test 49** (V3.8.3 Integration) verifying exact Pro ID protection, strict `evidenceComplete`, 198-vs-178 reconciliation, Deep Scan Queue lifecycle + RBAC, Wiki W01–W20 completeness, Product DNA honesty & critical blockers, and 18 Agent × 7 capability matrix.
  - Bumped global version from `3.8.2.1` → `3.8.3`. Preserved 44 Project 360 records, 20 Active, 18 AI Agents, 10 centers, Supabase primary DB, Neon LAB isolated, zero new services/costs.

### Rollback & Acceptance Notes
- **Rollback**: Redeploy previous `V3.8.2.1` commit on Vercel. All new fields (`deepScanQueue`, Product DNA endpoints, Wiki data) are additive and backward-compatible.
- **GitHub Sync**: Repository `taminhnghia/TTH-V1` is the canonical source; do not create duplicate PRs, auto-merge, or deploy production without Owner approval.

## V3.8.2.1 (2026-12-30) — Unified Release: Arcade Dashboard, Resource Cleanup, Export Hotfix & Owner Approval

### Added & Upgraded
- **Arcade Dashboard & 10-Center Navigation (`src/components/ui/HubUiKit.tsx`, `src/navigation.ts`, `src/App.tsx`, `src/i18n.ts`, `src/components/OverviewView.tsx`)**:
  - Created 11 shared UI components (`CenterCard`, `AccordionSidebar`, `CenterLayout`, `StatusSummary`, `DataTable`, `FilterBar`, `BulkActionBar`, `DetailDrawer`, `LoadingState`, `EmptyState`, `ErrorState`) following Navy (`#0B1E3B`) + light theme, Vietnamese-first.
  - Reorganized all 30 existing routes into 10 functional Level-1 centers (`01`–`10`) with Accordion Sidebar, breadcrumbs (`Trang chủ / <Center> / <Module>`), Back navigation history, persisted state, and responsive 3–4 col desktop / 2 col tablet / 1 col mobile grid. Retained `NAV_GROUPS_8` alias for backward compatibility.
  - Streamlined homepage (`overview`) into a clean Arcade Dashboard displaying One Command bar, KPI summary, critical alerts strip, pending TIM approvals strip, and 10 `CenterCard`s.
- **Resource Cleanup Center & Hard Protections (`cleanupEngine.ts`, `server.ts`, `src/components/ResourceCleanupPanel.tsx`, `src/types.ts`, `src/api.ts`)**:
  - Expanded classifications to 8 values by adding explicit **`PRO_PROTECTED`** for `TIM016` (NESTRA Pro) and `TIM018` (NTRIP Pro).
  - Hard-protected `TTH-V1`, `TIM001`, `ROAR-Coffee-V3`, Vercel `roar-coffee-v3`, `roarcoffee.vn` / `*.roarcoffee.vn`, ALL Active projects, `TIM002` & `TIM004`, `TIM016`, `TIM018`, Supabase, Neon, Firebase, and resources with unverified dependencies across both frontend and backend.
  - Added read-only **Deep Evidence Scan** (`POST /api/v38/cleanup/deep-scan`) with per-dimension tags (`VERIFIED | INFERRED | UNKNOWN | STALE | NOT_APPLICABLE`) — never converts `UNKNOWN` to `FALSE` or relies on `STALE`.
  - Added **Dry-Run Preview Engine** (`POST /api/v38/cleanup/dry-run`, default ON) returning exact ID, planned action, evidence, risk, dependencies, expected impact, backup/rollback plan, missing conditions, and honest `actualMonthlyCostUsd: null` when provider billing API is unavailable.
  - Added sticky **`BulkActionBar`** (visible whenever ≥1 row selected, including protected/unknown rows for read-only Deep Scan & export while restricting approval strictly to eligible rows) and **`DetailDrawer`** with Deep Scan dimensions and Dry-Run preview.
- **Owner Approval TTL & Safe Execution Engine (`cleanupEngine.ts`, `server.ts`, `src/types.ts`)**:
  - Enforced **24-hour TTL (`expiresAt`)** on cleanup proposals and approvals; blocks expired approvals with `409 APPROVAL_EXPIRED`, changed evidence with `409 STALE_APPROVAL_EVIDENCE`, duplicate executions with `409 DUPLICATE_EXECUTION_BLOCKED`, non-owner with `403`, and AI Agent with `403 AI_EXECUTION_FORBIDDEN`.
  - Added injectable `cleanupEngineOptions.now` clock support for deterministic TTL expiry testing.
  - Added GitHub **`unarchive_repo`** (`PATCH { archived: false }` + `GET` post-check) alongside `archive_repo`.
  - Added honest Vercel `pause_vercel` / `resume_vercel` manual fallback guidance (`manualStepsVi`) when API returns failure/`403`/`404` — never fakes success or calls Delete.
  - **Delete disabled** strictly in V3.8.2.1 (`400 DELETE_DISABLED_IN_V3821`).
- **Export Hotfix & Secret Redaction (`cleanupEngine.ts`, `server.ts`, `storage.ts`, `src/api.ts`, `src/components/ResourceCleanupPanel.tsx`)**:
  - Replaced plain `<a>` export links with authenticated `fetch` → Blob auto-download (`Xuất báo cáo JSON` & `Xuất báo cáo CSV`) across 6 scopes: `all`, `filtered`, `selected`, `dry_run`, `unknown_evidence`, `logs`.
  - Added `sanitizeExportString` inside `stripSecretsDeep` and strengthened `redactErrorMessage` in `storage.ts` to redact GitHub (`ghp_`/`gho_`/`github_pat_`), OpenAI (`sk-`), Vercel (`vcp_`), Google (`AIza`), Bearer, apikey, JWT, and PostgreSQL DSN secrets without truncating valid export text. Neutralizes CSV formulas.
- **Multi-Project Audit Helper & Bug Fix (`src/components/FactoryView.tsx`, `src/components/OverviewView.tsx`)**:
  - Added `"Chọn tất cả Active"` helper button alongside existing checkbox/search/reverify/export controls in `FactoryView.tsx`.
  - Fixed `OverviewView.tsx` Knowledge Center card count to read `store.knowledgeBase.length` (was `store.docs.length`).
- **Tests & Global Version Bump (`3.8.2.1`)**:
  - Updated `tests/smoke.test.mjs` navigation assertion to verify 10 Level-1 centers covering all 30 routes.
  - Added **Test 46** (V3.8.2.1 Unit: `ROAR-Coffee-V3`/`roarcoffee.vn` protection, `PRO_PROTECTED`, Deep Scan, Dry-Run, 6 export modes + token redaction, 10-center nav integrity) and **Test 47** (V3.8.2.1 Integration: Customer Zero `roar-coffee-201126-v1-4-1` safe flow, `400 DELETE_DISABLED_IN_V3821`, GitHub `unarchive_repo`, Vercel pause 403 manual fallback, `409 APPROVAL_EXPIRED`).
  - Bumped global version from `3.8.2` → `3.8.2.1` across `package.json`, `package-lock.json`, `server.ts`, engines, seed/data files, UI labels, and tests.

### Rollback & Acceptance Notes
- **Acceptance**: Sync V3.8.2.1 to `taminhnghia/TTH-V1`, deploy to `https://tth-v1.vercel.app/`, verify 10 centers in Arcade Dashboard, run read-only Deep Scan & Dry-Run preview on `roar-coffee-201126-v1-4-1`, and test 6-scope JSON/CSV export. **Zero real archive/pause/unarchive/delete until Owner explicitly approves.**
- **Rollback**: Redeploy previous V3.8.2 commit on Vercel. All new fields (`PRO_PROTECTED`, `expiresAt`, `approvalTtlHours`, `'expired'`) are backward-compatible; Supabase primary DB, Neon LAB, 44 Project 360 records, and 18 AI agents remain untouched.

## V3.8.2 (2026-12-30) — Resource Cleanup Center, Cost Control & One Command 2.0 Hotfix

### Added & Fixed
- **Resource Cleanup Center & Cost Control (`cleanupEngine.ts`, `src/components/ResourceCleanupPanel.tsx`, `src/components/ControlCentersView.tsx`, `server.ts`, `src/api.ts`, `src/types.ts`)**:
  - Embedded **Trung tâm dọn dẹp tài nguyên & Kiểm soát chi phí** directly inside the existing **Kho tài nguyên** (`inventory` tab) — zero duplicate dashboards.
  - Paginated read-only GitHub & Vercel inventory scan reconciled against the TTH canonical registry, checking exact ID, owner/team, linked repo/project ID, commit, deployment, domains, aliases, webhooks, workflows, cron jobs, API integration, DB dependency, and shared projects.
  - Deterministic 7-class classification (`ACTIVE_PROTECTED`, `SHARED_PROTECTED`, `HISTORICAL_ARCHIVE`, `DUPLICATE_CANDIDATE`, `TEST_CANDIDATE`, `ORPHAN_CANDIDATE`, `UNKNOWN_BLOCKED`). Missing evidence/permissions always mark `UNKNOWN_BLOCKED` and block deletion — never assumes unlinked == orphan.
  - Absolute anti-delete protection for `TTH-V1`/`TIM001`, ALL Active/Consolidated projects, shared platforms (`TIM002↔TIM004`), independent Pro products (`TIM016` NESTRA Pro & `TIM018` NTRIP Pro), and Vercel projects with custom domains.
  - Complete 7-view Vietnamese bulk review UI (`Quét toàn bộ`, `Tài nguyên nghi ngờ mồ côi`, `Tài nguyên tạo trùng`, `Tài nguyên cần lưu trữ`, `Tài nguyên được bảo vệ`, `Tài nguyên chờ phê duyệt`, `Nhật ký dọn dẹp`) with search, filter, multi-select (only eligible items), expandable evidence, and JSON/CSV export (formula-injection safe).
  - Safe execution guardrails: **Dry-run ON by default**, GitHub prefers **Archive** (`PATCH { archived: true }`), Vercel prefers **Pause**, **NO Supabase, Neon, or Firebase deletion**, AI/Gemini strictly blocked (`403 AI_EXECUTION_FORBIDDEN`), Owner-only approve/execute with `confirmExactIds`, live fingerprint re-verification before execution (`409 STALE_APPROVAL_EVIDENCE`), duplicate-execution guard (`409 DUPLICATE_EXECUTION_BLOCKED`), full audit trail, and main-site post-check.
  - Honest Cost Control summary displaying actual API-returned usage only — never invents savings or billing figures (`autoUpgradeAllowed: false`).
- **MANDATORY HOTFIX — One Command 2.0 `MULTI_PROJECT_SCOPE` (`src/components/FactoryView.tsx`, `modeOutputEngine.ts`, `server.ts`, `src/api.ts`, `src/types.ts`)**:
  - Root cause fixed: `FactoryView.tsx` previously never rendered checkboxes for `"Chọn nhiều"` (`SELECTED_PROJECTS`) and never sent `selectedProjectIds` to `/api/factory/one-command`, triggering `EMPTY_EXECUTION_SCOPE`.
  - Always displays project checkbox list whenever `"Chọn nhiều"` is active (regardless of Auto-detect or Audit mode), with search, select-all, deselect-all, selected count, and separate trashed/deleted count.
  - Forwards exact `selectedProjectIds` to backend; in Auto-detect mode with `SELECTED_PROJECTS` / `ALL_ACTIVE_PROJECTS`, defaults safely to read-only `audit_project` (never creates Blueprint or `GATE_01`).
  - Reconciles `44` canonical records vs `20` Active + excluded records and explicitly separates trashed (`isDeleted`) records in `reconciliationNoteVi`.
  - Clickable project rows in the Consolidated Portfolio Audit table expand detailed `PASS`, `FAIL`, `WARN`, `UNKNOWN` findings; added per-project & `ALL_ACTIVE_PROJECTS` read-only `Kiểm tra lại` buttons (`POST /api/v38/one-command/reverify`) and JSON/CSV export (`GET /api/v38/one-command/runs/:id/export` + client download).
- **Tests & Version Bump (`3.8.2`)**:
  - Added V3.8.2 unit & integration tests for Resource Cleanup Center and One Command 2.0 multi-project hotfix (`TIM011`, `TIM021`, `TIM023`) plus `resetRateLimitBucketsForTests()` test-only helper in `auth.ts` without weakening production rate limits.
  - Bumped runtime version from `3.8.1` → `3.8.2` only after local acceptance passed.

### Production Read-Only Acceptance & Rollback Notes
- **First-time acceptance**: Sync V3.8.2 to `taminhnghia/TTH-V1`, deploy to `https://tth-v1.vercel.app/`, run **Quét toàn bộ** inside **Kho tài nguyên → Trung tâm dọn dẹp** in read-only mode (Dry-Run stays ON), and test One Command 2.0 **"Chọn nhiều"** with `TIM011`, `TIM021`, `TIM023`. **Zero real resources are deleted.**
- **Rollback**: Redeploy previous V3.8.1 commit if needed. `HubStore.cleanupState` and the new `ConsolidatedPortfolioAuditReport` fields are optional and backward-compatible; Supabase, Neon, 44 project records, and 18 AI agents remain untouched.

## V3.8.1 (2026-12-30) — Neon PostgreSQL Live Read-Only Integration

### Added & Upgraded
- **Server-Side Read-Only Neon Adapter (`neonAdapter.ts`, `pg`)**:
  - Added project-scoped Neon Console API v2 allowlist (`GET /projects/{projectId}`, `/branches`, `/endpoints`, `/branches/{branchId}/databases`). Explicitly blocks `/organizations` and `/projects` root listing.
  - Added read-only PostgreSQL connectivity probe (`SELECT 1 AS ok`) via official `pg` driver with TLS (`rejectUnauthorized: true` on remote hosts) and bounded timeouts.
  - Separated `apiStatus` (`VERIFIED` / `CONFIGURED` / `PERMISSION_REQUIRED` / `RATE_LIMITED` / `ERROR` / `NOT_CONFIGURED` / `UNKNOWN`) from `sqlStatus` (`VERIFIED` / `CONFIGURED` / `ERROR` / `NOT_CONFIGURED` / `UNKNOWN`). Environment variable presence alone never reports `VERIFIED`.
  - Redacts `NEON_API_KEY`, bearer tokens, and `postgres(ql)://` connection strings from all responses, logs, and errors.
- **Neon Endpoints & Unified Services / Setup Center UI (`server.ts`, `aiGateway.ts`, `src/api.ts`, `src/components/NeonIntegrationPanel.tsx`)**:
  - Added `neon` adapter card to `GET /api/adapters/status` (16 integrations total) and `POST /api/adapters/neon/probe`.
  - Added `GET /api/v38/neon/status`, `POST /api/v38/neon/verify` (RBAC `403` for viewer), `POST /api/v38/neon/refresh` (RBAC `403`), `GET /api/v38/neon/resources`, `GET /api/v38/neon/quota`, `GET /api/v38/neon/logs`, and `GET /api/v38/database-providers`.
  - Embedded `<NeonIntegrationPanel />` inside existing Services Center (`ControlCentersView.tsx`) and One-Time Setup / Connection Center (`V38CommandPanels.tsx`) with 5 Vietnamese actions: `Kiểm tra kết nối`, `Làm mới thông tin`, `Xem tài nguyên`, `Xem hạn mức`, `Xem nhật ký` — no duplicate dashboard created.
- **Multi-Provider Foundation (`src/types.ts`, `discoveryEngine.ts`, `neonAdapter.ts`)**:
  - Added `neon_postgres` alongside `supabase_postgres`, `firebase_firestore`, and `postgres` without auto-switching existing mappings.
  - Kept Supabase as the primary database of TIM TECH HUB and Neon LAB (`falling-paper-73315941`) as an isolated secondary database.
- **Version Bump & Tests (`3.8.1`)**:
  - Bumped version to `3.8.1` after local acceptance passed; added V3.8.1 unit & integration tests (**16/16** smoke + **42/42** reliability passing).

### Production Verification & Rollback Notes
- **Production verification**: After syncing to `taminhnghia/TTH-V1` and deploying to `https://tth-v1.vercel.app/`, open **Services Center** or **Trung tâm Vận hành → Kết nối & Setup V3.8** and click **Kiểm tra kết nối** on Neon PostgreSQL (LAB) to verify live access using the existing Vercel Production env vars (`NEON_API_KEY`, `NEON_DATABASE_URL`, `NEON_ORG_ID`, `NEON_PROJECT_ID`).
- **Rollback**: Redeploy previous V3.8.0 commit if needed; `HubStore.neonState` is optional and no Supabase tables, `DATABASE_URL`, or existing project mappings are modified.

## V3.8.0 (2026-12-30) — One-Time Setup Engine & Autonomous Operations Hardening

### Added & Upgraded
- **One Command Scope Separation (`modeOutputEngine.ts`, `server.ts`, `src/components/FactoryView.tsx`)**:
  - Separated operation mode from execution scope: `SINGLE_PROJECT`, `SELECTED_PROJECTS`, `ALL_ACTIVE_PROJECTS`, and `NEW_PROJECT`.
  - Read-only ecosystem audits run across all 20 canonical active projects without requiring a single `targetProjectId`, excluding archived, merged, deleted, and non-software records unless explicitly requested, with zero duplicate Project 360 creation.
- **Approval Workflow Hardening**:
  - Read-only audits and monitoring (`audit_project`, `operate_project`) and dedicated planning outputs (`upgrade_project`, `fix_project`, `golive_project`) no longer create fake Blueprints or `GATE_01` gates; only `new_project` creates a `FactoryBlueprint` + `GATE_01`. Existing pending gates are preserved intact.
- **Mode-Specific Output Engine (6 Dedicated Schemas, `modeOutputEngine.ts`)**:
  - Implemented `BUSINESS_BLUEPRINT`, `UPGRADE_GAP_PLAN`, `TECHNICAL_AUDIT`, `INCIDENT_FIX_PLAN`, `GOLIVE_ASSESSMENT`, and `OPERATIONAL_REPORT`.
  - `audit_project` strictly strips all Blueprint fields (`market`, `customers`, `competitors`, `businessModel`, `positioning`, `estimatedCostUsd`, `businessArch`, `uiUxPlan`), strips forged AI `[VERIFIED]` badges, works machine-only without Gemini, and produces individual reports plus a `ConsolidatedPortfolioAuditReport` for multi-project scopes.
- **Live Context Freshness & SHA Alignment (`contextEngine.ts`)**:
  - Added `checkedAt`, `cacheAgeMs`, `evidenceFreshness` (`FRESH` / `STALE` / `UNKNOWN`), `forceRefresh`, `branchHeadSha`, `ciCommitSha`, `vercelCommitSha`, and `shaAligned` (stale threshold 6h).
- **One-Time Setup Engine, 5-Layer Connection Center & Safe Env Import Preview**:
  - Added reusable 12-step setup plan across 9 integrations (`github`, `vercel`, `supabase`, `firebase`, `gemini`, `google_drive`, `payos`, `n8n`, `postiz`) via `GET /api/v38/setup-engine/:projectId` and `POST /api/v38/setup-engine/plan-all` (dry-run default, zero duplicate resources).
  - Added `GET /api/v38/connection-center` separating 5 layers (`system`, `mapping`, `credentials`, `permissions`, `runtime`) and fixing `OverviewView.tsx` counters so active-project readiness is never diluted by non-active records.
  - Added `POST /api/v38/env-import/preview` (RBAC `403`, key names only, never returns/stores secret values, never overwrites existing keys).
- **Persistent Batch Audit Queue & Owner Checkpoint Center**:
  - Added `GET/POST /api/v38/batch-audits`, `/:id/cancel`, and `/:id/resume` with bounded concurrency (`1–5`, default `3`), partial-failure tracking, and zero prompt cramming.
  - Added `GET /api/v38/owner-checkpoints` classifying pending owner actions into 6 Vietnamese categories (`missing_permission`, `missing_credentials`, `ambiguous_resource_mapping`, `otp_account_verification`, `paid_service_approval`, `production_change_approval`).
  - Fixed request-lifecycle mutex deadlock by exempting `/v38/` mutations handled via `commitStorePatch` from middleware lock acquisition.
- **UI & Version Bump (`3.8.0`)**:
  - Added `src/components/V38CommandPanels.tsx` under `OperationsCenterView.tsx` (`Kết nối & Setup V3.8`) and dedicated Mode-Specific Output Renderer in `FactoryView.tsx`.
  - Bumped version to `3.8.0` only after local acceptance passed (`compile_applet` + `lint_applet` 0 errors, smoke + **40/40** reliability passing).

### Migration & Rollback Notes
- **Migration**: Non-breaking; all new `HubStore` fields (`modeReports`, `projectAuditReports`, `setupEnginePlans`, `v38BatchJobs`, `envImportHistory`) are optional and auto-initialize lazily. No SQL DDL migration, env rotation, or resource creation required.
- **Rollback**: Revert commit / redeploy previous V3.7.0 build. Existing 44 project profiles, 18 AI agents, `TIM002 → TIM004` inheritance, confirmed mappings, pending approval gates, and audit history remain untouched.

## V3.7.0 (2026-12-30) — Autonomous Operations & AI Auto Repair

### Added & Upgraded
- **AI Auto Repair Engine & 10-Stage Pipeline (`autoRepairEngine.ts`, `server.ts`, `src/types.ts`)**:
  - Added evidence-based detector covering **12 incident categories** (`github_actions_failure`, `typescript_build_error`, `vercel_deploy_failure`, `http_error_404_500_503`, `runtime_health_failure`, `github_ais_sync_conflict`, `missing_env_config`, `database_connectivity_failure`, `auth_authorization_failure`, `security_secret_hygiene`, `dependency_vulnerability`, `deployment_version_mismatch`). Unsupported checks explicitly remain `UNKNOWN` or `NOT_CONFIGURED`.
  - Implemented **10-stage pipeline**: `DETECT → ANALYZE → PLAN → GENERATE_PATCH → REVIEW → TEST → APPROVAL → DEPLOY → VERIFY → CLOSE` with server-side Owner approval gate blocking `DEPLOY`/`VERIFY` (`403`) and mandatory `verificationEvidence` before `CLOSE` (`400`).
  - Added SHA-1 incident deduplication, idempotent scan keys, AIS repair prompt generation, branch/PR preparation metadata (honest `requires_token` when no live token), rollback reference, retry limits with exponential backoff (`409` past max attempts), and resumable persistent `repairJobs`.
- **Multi-Agent Orchestration (Reuses Exact 18 Existing Agents)**:
  - Mapped all **18 existing V3.6 agents** (zero duplicates) across 12 capabilities with persistent `agentCollabTasks`, dependencies, handover messages (`POST /api/ops/orchestration/tasks/:id/handover`), and honest `logical_role` execution state.
- **One-Command Operations (VI / EN)**:
  - Added `POST /api/ops/one-command` resolving canonical projects (`TIM001`, `BIZBOX`/`TIM006`, `ROAR Coffee`, `NTRIP`/`TIM017`, `NEXA`, `NEXO`, `PURE-GLOBAL`/`TIM014`), emitting structured `autonomyLevel`, `requiredPermissions`, `expectedChanges`, and optional AIS prompt with `dryRun: true` default and secret blocking (`400`).
- **5-Level Autonomy Policy, Scheduler & Separated 7-Metric Go-Live Report**:
  - Added `AUTONOMY_LEVELS_5` (Level 1 Observe → Level 5 Production Owner-approval gate).
  - Added 4 configurable schedules (`GET/PUT /api/ops/schedules`, `POST /api/ops/schedules/:id/run`) honestly exposing `manual_or_external_cron` serverless runtime limitations.
  - Added `GET /api/ops/go-live-report` separating Resource Linkage, CI, Deploy, Runtime, Database, Auth, and Commercial metrics so `VERIFIED` linkage is never equated with Production Ready.
- **Operations Center Dashboard V3.7 (`src/components/OperationsCenterView.tsx`, `src/api.ts`)**:
  - Upgraded to 8 compact Vietnamese-first responsive tabs preserving all V3.6 Owner 9 Finalization, health monitor, TIM001 pilot, Setup Checklist, TIM005 404 read-only diagnostic, and JSON export capabilities.
- **Version Bump & Tests**:
  - Bumped version to `3.7.0` after local acceptance passed; added unit & integration tests in `tests/reliability.test.mjs` (**16/16** smoke + **38/38** reliability passing).

## V3.6.0 (2026-12-30) — Autonomous Project Operations (Customer Zero)

### Added & Upgraded
- **Autonomous Operations Center (`src/components/OperationsCenterView.tsx`, `src/navigation.ts`, `src/App.tsx`)**:
  - Added **Trung tâm Vận hành** (`ops_center`) inside the existing **Vận hành** group (preserving exactly **8** Level-1 navigation groups) as default landing view.
  - Responsive Vietnamese-first desktop table + mobile card interface across 6 tabs: Overview, Owner 9 Finalization, Health & Incidents, 18 Logical Roles, `TIM001` Pilot & Setup Checklist, and Sync Governance.
  - Strictly distinguishes **Xác minh liên kết** (`linkVerified`) from **Nghiệm thu vận hành đầy đủ** (`X/7 chiều`).
- **Owner Checkpoint Finalization for Remaining 9 Records (`operationsEngine.ts`, `server.ts`)**:
  - Added `GET /api/ops/owner-finalization` and `POST /api/ops/owner-finalization/confirm` with strict `dryRun`, RBAC (`403` for viewer), and secret blocking (`400`).
  - `TIM016` (`NESTRA Pro`) and `TIM018` (`NTRIP Pro`) recommend **independent preservation** (never auto-merged with `TIM015`/`TIM017`; separate repo/deployment/DB identities preserved).
  - `TIM007`, `TIM013`, `TIM027`, `TIM033`, `TIM034`, `TIM036`, `TIM037` recommend **deferred connection** (blocked from permanent `no_source` without explicit `confirmPermanentNoSource: true`; deferred projects stay visible without blocking active projects).
- **18 Logical AI Agent Roles, Approval Policy & Incident Workflow (`operationsEngine.ts`, `server.ts`)**:
  - Defined all 18 roles (`01 PD` … `18 INC`) honestly marked `executionMode: 'logical_role'` with scoped permissions and task logging (`POST /api/ops/agents/:id/run-task`).
  - Added 10 explicit approval policy rules separating `auto_permitted` low-risk reads/dry-runs from `owner_approval_required` mutations.
  - Added incident deduplication (`dedupeAndUpsertIncident`) and `DETECT → DIAGNOSE → PROPOSE → REVIEW → EXECUTE → VERIFY → REPORT` workflow with server-side Owner approval gate before `EXECUTE`.
- **Intelligent Health Monitoring & Deep Readiness (`server.ts`, `operationsEngine.ts`)**:
  - Added `GET/PUT /api/ops/health-monitor/config` and `POST /api/ops/health-check` with honest `manual_or_external_cron` serverless trigger note, duplicate-run `409` lock, pause guard (`409`), and bounded concurrency (`3`).
  - Enriched `GET /api/health/ready` with `deepReadiness` (`dbLatencyMs`, `auditLogCount`, `totalProjectsCount`, canonical `activeProjectsCount`, `jobsCount`, `incidentsOpenCount`, `commercialEnabled: false`).
- **One-Time Setup Checklist, Sync Governance & Operational Export**:
  - Added `GET /api/ops/setup-checklist/:projectId` (6 providers; never forces Firebase↔Supabase migration; hides secret values).
  - Added `GET /api/ops/sync-governance`, `GET /api/ops/tim001-pilot` (including read-only `TIM005` 404 guidance), and `GET /api/ops/export` (`schemaVersion: "3.6.0"`, consistent `exportedAt`, preserves `TIM002 → TIM004` inheritance).
- **Version Bump & Docs**:
  - Bumped version to `3.6.0` across `package.json`, `package-lock.json`, `server.ts`, `ecosystemEngine.ts`, `discoveryEngine.ts`, `src/seedData.ts`, `data/tim-tech-hub.fixture.json`, UI components, and tests.
  - Added `ARCHITECTURE_V36.md` and updated `TEST_REPORT.md` (**16/16** smoke + **36/36** reliability tests passing).

## V3.5.4 (2026-12-29) — Smart Resolution & Owner Checkpoint Final

### Added & Fixed
- **P0 PureOils (`TIM014`) Root-Cause Fix (`discoveryEngine.ts`, `server.ts`, `src/components/SetupWizardView.tsx`)**:
  - Removed the `store.repositories.slice(0, 60)` dropdown truncation that hid repositories beyond index 60 (e.g., `taminhnghia/PURE-GLOBAL`).
  - Added `fetchGithubRepositoryById()` hitting `GET https://api.github.com/repositories/:id` with `fetchWithRetryBackoff()` to resolve and verify access honestly (`accessible`, `not_found`, `forbidden`, `token_missing`) when a repo discovered from Vercel Git Link is missing from inventory cache.
  - Unified `resolveCandidateFromInventory()` with 5-tier lookup: `discoveredRepoFullName` → numeric `discoveredGithubRepoId` cache → `vercelProjectHint` in `vercelInventory` (fixes `TIM014` `pure-global-360` no longer returning `UNKNOWN`) → `preferredCandidateRepo` → name-token search.
  - Persisted `discoveredCandidate` onto project resources and merged it directly into `candidateRepos` so reverse lookup, candidate resolver, dropdown, and batch analysis always agree.
  - Upgraded `POST /api/projects/:id/reverse-lookup-vercel` to respect strict read-only `dryRun`, auto-fetch missing GitHub IDs, upsert cache on real lookup, and resolve waiting checkpoints + write reversible `mappingChangeLog` on Owner confirmation.
  - Added inline **Xác nhận repository tìm được** button on Batch Setup rows and in Owner Resolution Center.
- **P0 `TIM002` (`NEXO ERP`) ↔ `TIM004` (`NEXO VinaOffice Suite`) Shared Platform Confirmation**:
  - Upgraded `POST /api/projects/:id/shared-platform` with strict `dryRun`, `ownerDecision: 'shared_platform'`, secret check on notes, checkpoint resolution, and reversible `mappingChangeLog` (`shared_platform_confirm`) without deleting/merging profiles or auto-selecting legacy repos (`NEXO-ERP-Suite` / `NEXO-ERP-V1.0`).
  - Added inline **Xác nhận dùng chung nền tảng TIM004** button on Batch Setup and Owner Center.
- **Owner Resolution Center & Searchable Paginated Repository Picker (`server.ts`, `src/api.ts`, `src/components/SetupWizardView.tsx`, `src/types.ts`)**:
  - Added `GET /api/owner/resolution-queue` consolidating unresolved Owner-waiting profiles with `blockerReason`, `evidence`, `proposedAction`, and `allowedActions` (excluding already-verified, approved, `NOT_REQUIRED`, `deferred`, `no_source`, and `sharedPlatformConfirmed` items by default).
  - Added `POST /api/projects/:id/owner-decision` (`confirmed` | `deferred` | `no_source` | `pending` | `shared_platform`) with RBAC, strict `dryRun`, secret redaction/blocking, checkpoint auto-resolution, and preserving `TIM016`/`TIM018` resources untouched on `deferred`.
  - Added `GET /api/inventory/github/repositories` (full pagination and search by name, URL, or numeric GitHub ID) and `POST /api/inventory/github/lookup-by-id` (live GitHub API lookup by numeric ID).
  - Always logged `shared_platform_confirm` and `owner_decision_*` entries inside `recordMappingChangeLog()` (`resourceEngine.ts`) even when repo/Vercel fields remain unchanged.
  - Added **Owner Center** tab with waiting count badge, **Tạm hoãn** / **Chưa có mã nguồn** / **Mở lại** controls, and searchable/paginated **Tìm repo** modal with **Tra ID live**.
  - Bumped exported batch report JSON `schemaVersion` to `3.5.4` (`tth-v354-batch-report-...`).

### Final Resolution Hotfix (2026-12-30, stays on V3.5.4)
- **Shared Platform Verification (`TIM002` ↔ `TIM004`)**: Added `resolveSharedPlatformPartner()` and partner-aware `computeProjectVerificationMatrix()` (`resourceEngine.ts`) to inherit verified technical evidence from `TIM004` with explicit `shared_platform_inherited:TIM004` attribution without duplicating resources. Handled confirmed shared platform before `if (!repoToUse)` in `POST /api/setup/batch` so `TIM002` no longer falls into `WAITING_CHECKPOINT`, `LINK SKIPPED`, or `0/7`.
- **PureOils (`TIM014`) Vercel Disambiguation & Explicit Confirmation**: Upgraded `matchVercelProjectForRepo()` (`discoveryEngine.ts`) to accept `vercelProjectId` and tie-break duplicate `github_repo_id`/`vercel_git_link` matches strictly by Project ID → exact domain (`pure-global-360.vercel.app`) → `commitSha`+`branch` → single `READY` production deployment (never fuzzy name guessing). Added `POST /api/projects/:id/vercel/confirm` (`server.ts`), `confirmVercelProject()` (`src/api.ts`), and inline **Chọn Vercel: {name}** buttons in both Batch Setup and Owner Center (`src/components/SetupWizardView.tsx`).
- **Report Accuracy & UX Hardening**: Always populated `executionMetrics` and 6-stage `stageResults` on batch `dryRun` so `44/44` renders `100%` (never `80%`) and `eligibleCount` is accurate (never `19/0`). Added **`DRY-RUN (chưa ghi)`** vs **`ĐÃ LƯU`** badge, synced `ownerWaitingCount` between Batch Setup and Owner Center, and distinguished **Xác minh liên kết** (`linkVerified`) from **Nghiệm thu vận hành đầy đủ** (`X/7 chiều`).
- **Tests**: Added unit + integration tests in `tests/reliability.test.mjs` (**34/34 passing**).


## V3.5.3 (2026-12-29) — Automated Verification & One-Click Setup Completion

### Added & Fixed
- **P0 Batch Execution Engine Fix (`resourceEngine.ts`, `server.ts`, `src/types.ts`)**:
  - Fixed root cause of Production `41%` / `verifiedCount: 0` bug: `server.ts` previously coerced `mode: 'link_safe'` into `'verify_sync'`. Added `classifyBatchMode()` preserving `'apply_safe'`/`'link_safe'`, `'verify_sync'`, and `'auto_complete'`.
  - Strictly separated **Batch Processing Progress** (`processingProgressPct = processed / total`, e.g., `44/44 = 100%`) from **Live Verification Rate** (`verificationRatePct = verified / eligible`) via `computeBatchExecutionMetrics()`.
  - Added explicit 6-stage pipeline breakdown (`DISCOVER`, `MATCH`, `LINK`, `VERIFY`, `SYNC`, `REPORT`) with status, duration, source, and evidence on `AutomationJob.stageResults`.
  - Added duplicate active job protection (HTTP `409` with `activeJobId`) while keeping `dryRun` 100% read-only.
  - Added `POST /api/jobs/:id/retry-failed` to retry failed projects in place without duplicating completed work.
- **7-Dimension Honest Verification Matrix (`resourceEngine.ts`, `src/types.ts`, `src/components/ProjectModals.tsx`)**:
  - Enriched all 7 dimensions with `evidence`, `checkedAt`, `source`, `latencyMs`, `unverifiedReason`, and `nextAction`.
  - Marked `non_software` dimensions as `NOT_APPLICABLE`. Homepage HTTP 200 strictly stays `PARTIAL` (never full backend proof); env vars/dependencies stay `DETECTED`/`CONFIGURED` (never live DB proof).
- **Resilient Discovery & Blocker Resolution (`discoveryEngine.ts`, `server.ts`)**:
  - Added `fetchWithRetryBackoff()` retrying `429`/`5xx`/timeouts with exponential backoff and `Retry-After` cap, never retrying `401`/`403`/`404`.
  - Filtered GitHub Actions `/actions/runs` by latest commit `head_sha` when known (preventing stale `TIM003` CI cache).
  - Added `resolveCandidateFromInventory()` and `POST /api/projects/:id/resolve-candidate` for honest `TIM011` (`NEXA`) inventory lookup with deduplicated Owner checkpoint when unverified.
  - Preserved `TIM016`/`TIM018` as isolated `pro_preserved` profiles and `TIM002`↔`TIM004` shared-platform guidance without auto-merging.
- **Ecosystem Priority Contracts (`ecosystemEngine.ts`, `server.ts`, `src/api.ts`)**:
  - Exposed 5 priority app contracts (`vinaoffice`/`vinasheet`, `socivi`, `nexo_erp`, `nexo_one`, `roar_coffee`) via `GET /api/ecosystem/contracts` (`autoCrossProjectAccess: false`), `GET /api/ecosystem/contracts/:id`, and `POST /api/ecosystem/contracts/validate`.
  - Fixed Express route ordering so `/api/ecosystem/contracts/vinaoffice` and `/socivi` register before `/:id`.
- **One-Click Setup UX (`src/components/SetupWizardView.tsx`, `src/api.ts`)**:
  - Added primary button **Tự động hoàn tất thiết lập** (`auto_complete`, Active-first default), live progress banner with elapsed timer, separated `Tiến độ xử lý` vs `Tỷ lệ xác minh live`, 6-stage badges, **Chỉ thử lại dự án lỗi**, **Hủy tác vụ**, **Tiếp tục tác vụ chưa hoàn thành**, per-row **Rà soát ứng viên** (`TIM011`), and `schemaVersion: '3.5.3'` full JSON export.

## V3.5.2 (2026-12-29) — One-Click Setup Final

### Added & Fixed
- **Active Projects First (`resourceEngine.ts`, `server.ts`, `src/components/SetupWizardView.tsx`)**:
  - Sorted Batch Setup items with `active` projects first via `sortBatchItemsActiveFirst()` and exposed separate `activeSummary` statistics alongside full 44-profile totals.
  - Marked `non_software` and unlinked `historical` profiles as `NOT_REQUIRED` with `missingRequired: []` so they do not require GitHub, Vercel, or database setup.
- **Bulk Confirm Priority Repositories (`server.ts`, `src/api.ts`, `src/components/SetupWizardView.tsx`)**:
  - Added `POST /api/batch/confirm-candidates` with RBAC checks, `dryRun` preview, changelog snapshots, undo/rollback support, and strict protection for the 5 verified links (`TIM001`, `TIM003`, `TIM005`, `TIM006`, `TIM009`). Confirmed links are saved as `linked_unverified` (`source: 'owner_confirmed'`), never faked as `VERIFIED`.
  - Added 3 prominent Vietnamese Batch Setup action buttons: **Làm mới toàn bộ tài nguyên**, **Tự kết nối an toàn**, **Xác nhận hàng loạt** with inline candidate confirmation panel.
- **Targeted Ecosystem Fixes (`discoveryEngine.ts`, `resourceEngine.ts`, `server.ts`, `src/components/ProjectModals.tsx`)**:
  - **TIM001 (`TIM TECH HUB`)**: Synced stale profile versions (`0.1.0`, `3.4.0–3.5.1`) up to verified workspace `sourceVersion` (`3.5.2`) while keeping `deploymentVersion` and `runtimeHealth` independent.
  - **TIM002 & TIM004**: Added `sharedPlatformWith` / `sharedPlatformConfirmed` and `POST /api/projects/:id/shared-platform` for Owner-confirmed shared-platform relation without auto-selecting legacy repos.
  - **TIM003 (`VinaOffice`)**: Added `forceFreshCi: true` sending `Cache-Control: no-cache`, `Pragma: no-cache`, and cache-busting `_ts` query param on GitHub Actions `/actions/runs`.
  - **TIM005 (`NEXO ONE`)**: Added `investigateVercel404ForProject()` and `POST /api/projects/:id/vercel/investigate-404` reporting structured root cause (`MISSING_TEAM_SCOPE`, `TEAM_MISMATCH`, `FOUND_IN_OTHER_SCOPE`, `WRONG_IDENTIFIER`, `TOKEN_MISSING`, `TOKEN_INVALID`) without leaking secrets.
  - **TIM014 (`PureOils`)**: Added `reverseLookupRepoFromVercelProject()` and `POST /api/projects/:id/reverse-lookup-vercel` defaulting to `pure-global-360`.
  - **TIM026 (`iMix`)**: Registered unverified candidate `taminhnghia/iMix-`; stays `no_source` until live GitHub API proof promotes it via `maybeReclassifyFromLiveEvidence()`.
  - **Independent GitHub Verification**: GitHub verification runs independently without blocking on missing Vercel or unconfigured database.
- **Mutex Safety**: Added `/batch/confirm-candidates`, `/reverse-lookup-vercel`, `/vercel/investigate-404`, and `/shared-platform` to `isExternalNonStoreMutation()` in `server.ts`.

## V3.5.1 (2026-12-29) — Smart Auto Mapping & Bulk Resolution

### Added & Fixed
- **Canonical Project Registry (`resourceEngine.ts`, `src/types.ts`, `server.ts`)**: Classified all 44 projects (`TIM001–TIM044`) into `active` (20), `consolidated` (2), `historical` (5), `no_source` (8), and `non_software` (9), exposed via `GET /api/portfolio/canonical-registry`.
- **Preserved 5 Verified Links & 12 Priority Candidates (`resourceEngine.ts`, `server.ts`)**: Explicitly protected `TIM001`, `TIM003`, `TIM005`, `TIM006`, `TIM009` from batch/auto-mapping overwrite; registered 12 priority GitHub candidates (`TIM004`, `TIM010`, `TIM012`, `TIM015`, `TIM017`, `TIM019`, `TIM020`, `TIM021`, `TIM022`, `TIM023`, `TIM024`, `TIM025`) strictly as unverified candidates (alias scores capped below auto-link threshold).
- **Unified Platform Preference (`TIM015`/`TIM017`)**: Prioritized Unified platforms for `NESTRA` (`TIM015`) and `NTRIP` (`TIM017`) while preserving Pro profiles (`TIM016`, `TIM018`) without deleting legacy records.
- **PayOS Read-Only Detection & 7-Dimension Verification Matrix (`discoveryEngine.ts`, `resourceEngine.ts`)**:
  - Added `detectPaymentProvidersFromEvidence()` reading `@payos/node`, `payos`, and `PAYOS_*` env key names only (`livePaymentsEnabled: false`, zero secret values exposed).
  - Added `computeProjectVerificationMatrix()` separating `repository`, `deployment`, `runtime`, `database`, `authentication`, `ci`, and `commercialReadiness` so matching GitHub + Vercel alone never marks an entire project `VERIFIED`.
- **Vercel HTTP 404 Vietnamese Diagnosis (`discoveryEngine.ts`, `server.ts`)**: Added `diagnoseVercelHttp404()` reporting explicit cause (`MISSING_TEAM_SCOPE`, `TEAM_MISMATCH`, `WRONG_IDENTIFIER`) and remediation steps.
- **Mapping Change Log & Undo/Rollback (`resourceEngine.ts`, `server.ts`, `src/api.ts`)**: Added `mappingChangeLog` snapshots (`before`/`after`), `GET /api/mapping/changelog`, and RBAC-guarded `POST /api/mapping/changelog/:id/rollback` (never deletes external resources). Added `/mapping/changelog/` to `isExternalNonStoreMutation` to prevent `mutationMutex` re-entrant deadlock.
- **Batch Setup & Project 360 Vietnamese UI (`src/components/SetupWizardView.tsx`, `src/components/ProjectModals.tsx`)**: Added Canonical Registry summary bar, filter chips (**Ứng viên ưu tiên**, **Bảo toàn**), full 44-project JSON export, **Nhật ký thay đổi & Hoàn tác liên kết** panel, Unified/Pro & PayOS badges, and compact 7-dimension verification grid in Project 360.

## V3.5.0 (2026-12-29) — Intelligent Auto Connect & Project Sync

### Added & Fixed
- **6-Tier Intelligent Vercel Matching (`discoveryEngine.ts`, `src/types.ts`)**: Normalized `githubRepoId` and production deployment `sourceRepoFullName`; implemented strict matching priority (`github_repo_id` → `vercel_git_link` → `prod_deploy_source` → `commit_sha_branch` → `domain_metadata` → `name_hint` with `autoLinkSafe: false` so name-only matches never auto-link and sibling prefix variants like `pure-global` / `pure-global-360` flag `ambiguous`).
- **Unified Discovery & Version Sync (`discoveryEngine.ts`, `resourceEngine.ts`, `server.ts`)**:
  - `discoverProjectFromRepository()` now reads `githubRepoId`, `defaultBranch`, latest commit SHA, GitHub Actions `ciStatus`, `package.json`, `.env.example` key names only, and computes `versionMismatch`/`versionMismatchNote`.
  - Extended DB provider detection (`sqlite`, `redis`, `external`, status `DETECTED_IN_SOURCE`) and AI provider detection (`openai_compatible`, strictly separated from Hub Gemini).
  - Added `syncProfileVersionFromSource()`, `computeVersionStatus()`, `suggestLifecycleStatus()`, and `upsertUniqueCheckpoint()`.
  - `applyDiscoveryReportToProject()` and `checkPublicRuntimeHealth()` (SSRF-guarded `HEAD` probe, 5s timeout) promoted to shared `createApp` scope and reused across `discover-from-repo`, `one-click`, `batch`, and `resume`.
  - `POST /api/setup/one-click` now scans multi-team Vercel inventory before asking Owner for a Vercel project name and deduplicates `waiting_owner` checkpoints.
- **Real Batch Setup Engine & Resume (`server.ts`, `src/api.ts`)**:
  - Removed hardcoded `.slice(0, 44)` limit from `buildBatchResolutionItems()`.
  - Dry-run (`mode: 'preview'`) is strictly read-only.
  - Apply (`link_safe` / `verify_and_sync`) runs full discovery, safe matching, bounded concurrency, chunked persistence, `checkpointData`, deduplicated checkpoints, and honest `status` / `progressPct` (`verifiedCount`, `readyCount`, `checkpointCount`, `failedCount`).
  - `POST /api/jobs/:id/resume` re-checks `remainingProjectIds` in place without duplicating jobs.
- **Project 360 & Batch Setup UI (`src/components/SetupWizardView.tsx`, `src/components/ProjectModals.tsx`)**:
  - Added Batch Setup controls: dynamic project count, **Xem trước thay đổi**, **Áp dụng liên kết an toàn**, **Xác minh và đồng bộ**, **Tiếp tục tác vụ**, **Chỉ xem dự án cần Owner**, **Chỉ xem dự án lỗi**, **Xuất báo cáo kết quả** (`.json`), per-row GH/VC/DB/AI/3-version/CI/Health metrics, and auto-refresh after Apply.
  - Upgraded Project 360 header with 3-version badges (**Phiên bản hồ sơ** / **Phiên bản mã nguồn** / **Phiên bản đang triển khai**), amber mismatch warning, `suggestedLifecycle`, `ciStatus`, `runtimeHealth`, and immutable `githubRepoId`/`vercelProjectId`/`teamId`.
- **Canonical Matching Refinements (`resourceEngine.ts`)**: Updated `TIM003/TIM005/TIM006/TIM009` alias rules prioritizing `ROAR-Coffee-V3` over legacy ROAR repos and guarding `TIM014` ambiguity (`pure-global` vs `pure-global-360`).

## V3.4.2 (2026-12-28) — Vercel Discovery Scope Hotfix

### Fixed
- **Default Team Environment Scope (`discoveryEngine.ts`)**: `discoverVercelAllTeamsAndProjects()` now defaults `options?.env ?? process.env` instead of silently ignoring `process.env.VERCEL_TEAM_ID` and `VERCEL_TEAM_SLUG` when callers omit `options`.
- **Explicit Call Sites & Sync Matching (`server.ts`)**: Passed `{ env: process.env }` explicitly to all 6 `discoverVercelAllTeamsAndProjects()` call sites (`resources/verify`, `resources/sync`, `/api/inventory/vercel/discover`, `/api/inventory/global`, `/api/services/access-check`, `/api/projects/:id/discover-from-repo`). Upgraded `resources/sync` HTTP 404 fallback to match via `matchVercelProjectForRepo()` (GitHub repo → domain → project name hint).
- **Team Slug, Pagination & Error Visibility (`discoveryEngine.ts`, `src/types.ts`)**:
  - Queues configured `VERCEL_TEAM_ID` and/or `VERCEL_TEAM_SLUG` even when `/v2/teams` does not return the team or fails; enriches matching team entries without duplicating scopes.
  - Paginates `/v2/teams?limit=100` using `pagination.next` (up to 10 pages with cursor cycle guard).
  - Stopped swallowing `/v2/teams` API errors: records `teamsApiError` with explicit HTTP `401/403/429` Vietnamese diagnosis, marks `diagnosisCode = 'PARTIAL_ACCESS'` when projects exist, and exposes `configuredScope`.
  - Fixed `normalizeVercelProjectItem()` `scopeType` to check `teamId || teamSlug` so slug-only teams are labeled `'team'` instead of `'personal'`.
- **Scope Diagnostic UI (`src/components/ControlCentersView.tsx`)**: Added **Chi tiết phạm vi Vercel đã quét** table under Service Access Matrix displaying every scanned scope, `scopeType`, `id / slug`, status (`OK`/`DENIED`), project count, error reason, `configuredScope`, and `teamsApiError` warning banner.
- **Regression Test (`tests/reliability.test.mjs`)**: Added V3.4.2 regression test covering omitted `options.env` with `process.env.VERCEL_TEAM_ID`, `/v2/teams` HTTP `403` error reporting, paginated `/v2/teams` enrichment without duplication, slug-only `scopeType === 'team'`, and `matchVercelProjectForRepo()` for `TIM001` (`tth-v1`) and `TIM005` (`nexoone-asia`).

## V3.4.1 (2026-12-28) — Universal Resource Discovery · Smart Batch Setup · Multi-Cloud Connect (TH76–TH87)

### Universal Discovery & Multi-Cloud (TH76–TH80)
- **TH76 Universal Vercel Discovery (`discoveryEngine.ts`)**: Scans `/v2/user`, `/v2/teams`, and paginated `/v10/projects` across personal scope + ALL accessible teams (`GET /api/inventory/vercel/discover`) so projects like `nexoone-asia` on non-default teams no longer return HTTP 404. Preserves `buildVercelScopedUrl()` / `fetchVercelTeamProjects()` from commit `3bf65ff`.
- **TH77 Repository-First Auto Discovery**: Added `POST /api/projects/:id/discover-from-repo` inspecting repo metadata, `package.json`, config files, and `.env.example` (key names only, never values), separating `sourceVersion`, `deploymentVersion`, `profileVersion`, and `commitSha`.
- **TH78–TH79 Multi-Cloud Database Registry & Firebase/GCP Adapters**: Added `DatabaseProviderKind` (`supabase_postgres`, `firebase_firestore`, `firebase_rtdb`, `postgres`, `mysql`, `mongodb`, `other`, `local_persistence`, `none`, `unknown`) with honest states (`DETECTED | CONFIGURED | ACCESSIBLE | VERIFIED | NOT_REQUIRED | UNKNOWN | NEEDS_AUTHORIZATION`) plus `firebase`, `firestore`, `firebase_auth`, `firebase_storage`, and `google_cloud` adapters (no private keys, no auto-create, no Production IAM/Rules edits).
- **TH80 Project-Level AI Provider Separation**: Separated system Hub Gemini from project-level AI (`not_required`, `project_own`, `shared_tim_gateway`, `detected_in_source`). Stopped inheriting TIM TECH HUB's system Gemini onto unrelated projects (`TIM005`).

### Batch Resolution, Canonical Mapping, SSOT & GoLive Integrity (TH81–TH84)
- **TH81 Smart Batch Resolution Center**: Added `POST /api/batch/analyze` and upgraded `POST /api/setup/batch` + `SetupWizardView.tsx` with **Dry-run ON by default**, select-all / filter-by-status, inline repository selector (`repoOverrides`), and honest 9-state status badges. **UNKNOWN with missing required repo is NEVER marked `READY_FOR_ONE_CLICK`**.
- **TH82 Canonical Resource Mapping**: Preserved `TIM001` (`taminhnghia/TTH-V1@main`, Vercel `tth-v1`, Supabase `wgtlknioxjpnbbtehaoq`, AI `project_own`); added `TIM005` NEXO ONE (`taminhnghia/NEXOONE-ASIA@main`, Vercel `nexoone-asia`, domain `nexoone.asia`, `firebase_firestore` `DETECTED`, no Supabase, no system Gemini, demoted legacy `NEXO-One` to `companion`); kept `TIM003/TIM006/TIM009/TIM014/TIM024` as review candidates only.
- **TH83 Single Source of Truth Repair**: Fixed **Công nghệ & Dịch vụ liên kết** in `ProjectModals.tsx` to show 3 distinct tiers (**Hệ thống** / **Dự án** / **Vận hành live**) from `project.resources` + `store.projectServices` instead of conflating `store.services` system status with project status.
- **TH84 GoLive Readiness Integrity**: Distinguished `CODE_READY`, `CI_PASS`, `DEPLOYED`, `CONNECTIVITY_VERIFIED`, `PRODUCTION_READY`, and `LIVE_VERIFIED`. Requires CI + DB/RLS evidence before `LIVE_VERIFIED`. `$0` is documented as default policy, not a verified invoice.

### Security, Global Inventory & Resume (TH85–TH87)
- **TH85 Fail-Closed Connect Gateway**: `GET /api/connect/v1/resources` and `POST /api/connect/v1/events` now return `503 CONNECT_AUTH_NOT_CONFIGURED` in Production when `TIM_CONNECT_CLIENTS_JSON` / `TIM_CONNECT_WEBHOOK_SECRET` are missing.
- **TH86 Global Resource Inventory & Access Matrix**: Added `GET /api/inventory/global` and `GET /api/services/access-check` surfaced inside **Service Hub** (`ControlCentersView.tsx` — zero new Level-1 menus!).
- **TH87 One-Click Resume & Recovery**: Added `POST /api/jobs/:id/resume` to resume strictly pending/failed/checkpointed steps in place without re-running completed steps or duplicating jobs.

## V3.4.0 (2026-12-28) — One-Time Setup · One-Click Connect · TIM Ecosystem Connect (TH61–TH75)

### Bug Fixes (from V3.3.1 Production Baseline)
- **Vercel Live Inventory Sync**: Upgraded `POST /api/projects/:id/resources/sync` to query team-scoped `GET /v9/projects/:name` directly with paginated `fetchVercelTeamProjects` fallback on 404 and honest HTTP 401/403/429 error messages instead of relying on stale `store.deployments`.
- **Metadata & Version Accuracy**: Added `readWorkspacePackageEvidence()` and `detectStackFromDependencies()` separating `sourceVersion`, `deploymentVersion`, and profile `version` (`TIM001` reads `3.4.0` from `package.json` instead of `v0.1.0`).
- **AI Evidence Integrity**: Eliminated unverified `Next.js` stack guessing in `contextEngine.ts` by labeling verified `package.json` stack (`React`, `Vite`, `Express`, `TypeScript`, `Tailwind CSS`) vs `INFERRED`/`UNKNOWN` and adding an explicit anti-guessing rule.
- **Single Source of Truth**: Added `syncProjectServicesFromResources()` keeping `project.resources`, `store.projectServices`, and legacy fields synchronized.
- **Checkpoint Mutex Deadlock Fix**: Fixed re-entrant `mutationMutex` deadlock in `POST /api/checkpoints/:id/resolve` and preserved fallthrough to legacy `store.checkpoints` with plaintext secret blocking.

### New Capabilities (TH61–TH75)
- **TH61–TH62 One-Time Setup & One-Click Connect**: Added reusable provider accounts (`GET /api/ecosystem/setup-accounts`) and 10-stage One-Click Setup pipeline (`POST /api/setup/one-click`, dry-run & retry) inside `Project360Drawer` and `SetupWizardView` (default Quick Setup + Batch Setup + preserved Advanced Setup).
- **TH63 Universal Service Hub**: Standardized adapter contracts (`GET /api/ecosystem/adapters`) for 16+ services with honest `api_live` / `contract_ready` / `manual_handoff` / `not_supported` modes.
- **TH65–TH67 Smart Mapping 6-Class, Config Diff & Verification Ladder**: Added `classification6` (`EXACT_MATCH`, `HIGH_CONFIDENCE`, `AMBIGUOUS`, `NO_MATCH`, `VERIFIED`, `CONFLICT`), secret-free `.env.example` & rollback plan (`GET /api/projects/:id/config-diff`), and 7-level `VerificationEvidenceRecord`.
- **TH70–TH73 TIM Ecosystem Connect & Internal API Gateway**: Added `/api/connect/v1/*` (`health`, `capabilities`, `openapi.json`, `services`, `resources`, `events` with HMAC-SHA256 + 5-min replay protection + idempotency 409, `jobs`, `jobs/:id`), plus `CONTRACT_READY` contracts for VinaOffice/VinaSheet and SOCIVI (Postiz explicitly marked external adapter).
- **TH74–TH75 Human Checkpoints, GoLive Readiness & Zero Cost Guard**: Added `AutomationCheckpoint` (`GET /api/checkpoints`, `POST /api/checkpoints/:id/resolve`), Batch Setup (`POST /api/setup/batch`), GoLive & `$0` cost policy (`GET /api/projects/:id/golive-readiness`), and additive migration `supabase/migrations/20261228_v340_ecosystem_connect.sql`.

### Verification
- `tsc --noEmit`: 0 errors · `vite build`: PASS · `npm test`: **16/16 PASS** · `npm run test:reliability`: **19/19 PASS**.
- Added `ARCHITECTURE_V340.md` documenting API contracts and rollback steps.

## V3.3.1 (2026-12-28) — Project 360 Resource Management

### Project 360 Edit & Resource Mapping Engine (`resourceEngine.ts`, `server.ts`, `src/components/ProjectModals.tsx`)
- Added inline **Chỉnh sửa dự án** form inside `Project360Drawer` for all 44+ projects (name, description, version, category, lifecycle status, priority, progress clamped `0–100`, budget clamped `>= 0`, and linked services) with strict server-side field allowlisting on `PUT /api/projects/:id`.
- Added unified `project.resources` (`GitHub`, `Vercel`, `Supabase`, `Gemini`) tracking project-level verification status separately from system-level adapter health (`PRJ:* · SYS:*`).
- Added API routes: `GET /api/projects/:id/resources`, `PUT /api/projects/:id/resources`, `POST /api/projects/:id/resources/:kind/unlink` (never deletes external resources), `POST /api/projects/:id/resources/verify` (mutex released during live probes), and `POST /api/projects/:id/resources/sync`.
- Hardened `validateRepoFullName()` to reject `.`/`..` path traversal segments and `validateOptionalHttpsUrl()` to block non-HTTPS/private/metadata URLs.
- Fixed canonical Owner-confirmed metadata for `TIM001` (`taminhnghia/TTH-V1@main`, Vercel `tth-v1` / `https://tth-v1.vercel.app/`, Supabase `wgtlknioxjpnbbtehaoq`, AI provider `gemini`) marked honestly as `linked_unverified` until live probe passes, while demoting legacy `TIM-TECH-HUB` primary links to `companion` without deleting any repository or history.

### Smart Auto Mapping & Live Setup Wizard (`src/components/PortfolioView.tsx`, `src/components/SetupWizardView.tsx`)
- Added 4-bucket Smart Auto Mapping (`verified`, `suggested`, `ambiguous`, `unknown`) via `GET /api/portfolio/smart-mappings` and Owner bulk approval via `POST /api/portfolio/smart-mappings/approve` (never overwrites already-verified links).
- Replaced the simulated-only Setup Wizard with live System vs Project resource checks, real **Xác minh thực tế ngay** & **Đồng bộ dữ liệu** actions, and honest acceptance report mode classification (`live_verified`, `partial_verified`, `simulated`) based on verified project resources.
- Updated Live Context Engine (`contextEngine.ts`) to prioritize unified `project.resources` so One Command 2.0 reads `taminhnghia/TTH-V1@main` for `TIM001`.

### Preserved Baseline & Tests
- Preserved Vercel Adapter Fix commit `3bf65ff` (widened `buildVercelScopedUrl` endpoint type to include `/v9/projects/${string}`), Gemini Gateway V3.2.3, One Command 2.0 V3.3.0, **44 projects**, **18 AI agents**, **17 services**, and **15 integrations**.
- Added V3.3.1 unit and HTTP integration tests in `tests/reliability.test.mjs` (**17/17 PASS**); `npm test` (**16/16 PASS**); `tsc --noEmit` (0 errors); `vite build` PASS.

## V3.3.0 (2026-12-28) — Production AI Software Factory & One Command 2.0

### One Command 2.0 & Live Context Engine (`contextEngine.ts`, `server.ts`, `src/components/FactoryView.tsx`)
- Upgraded One Command into 6 explicit business modes: `new_project`, `upgrade_project`, `audit_project`, `fix_project`, `golive_project`, `operate_project` with automatic intent classification (`POST /api/factory/one-command/preview-intent`) and an existing 44-project picker.
- Added `contextEngine.ts` Live Context Engine aggregating normalized, secret-scrubbed metadata (env names only) from Project 360, GitHub, Vercel, Supabase, and Gemini with explicit `VERIFIED | INFERRED | UNKNOWN` confidence tags, compact `<1400`-char prompt block, and 60s TTL cache (`GET /api/factory/context/:projectId`).
- Added canonical non-overlapping pipeline assignment (`FACTORY_PIPELINE_STAGES`) mapping all **18 AI agents** across One Command 2.0 → Context → Blueprint/GATE 01 → SMP/GATE 02 → AI Studio Handoff → Verification → QA/GATE 03 → Readiness/GATE 04 → GoLive → Operations.
- Added anti-duplicate Project 360 safeguards on `POST /api/factory/blueprints/:id/promote`: non-new modes attach cleanly to the existing Project 360 without creating duplicates or overwriting Owner-confirmed fields (`200 { attachedExisting: true }`); matching `new_project` blueprints return `409 POTENTIAL_DUPLICATE_PROJECT` (using exact code/title or `>= 0.75` Jaccard token similarity to avoid brand-prefix false positives) unless explicitly overridden.

### AI Performance Engine & Durable Progress Persistence
- Added 5-minute hashed-key `MODEL_DISCOVERY_CACHE` in `aiGateway.ts` (bypassed on live probes, evicted automatically on HTTP 404), plus `maxOutputTokens: 2048` and `temperature: 0.25` controls.
- Released global `mutationMutex` during Gemini network calls (`isExternalNonStoreMutation`) and persisted durable step-by-step `OneCommandRun` state (`store.oneCommandRuns`, capped at 80) before and after AI execution so progress survives page reloads and serverless restarts (`GET /api/factory/one-command/runs`, `GET /api/factory/one-command/runs/:id`).
- Added finite client-side `AbortController` timeout (`35s`), duplicate in-flight run guard (`409 DUPLICATE_RUN_IN_PROGRESS`), elapsed timer, `sessionStorage` reload recovery, and honest error + remediation panel in `FactoryView.tsx`.
- Fixed `ApiError.data` access in `FactoryView.tsx` and aligned `DeploymentRecord`/`DomainRecord` field names (`deploymentUrl`, `status`, `domain`) in `contextEngine.ts`.

### Preserved Baseline & Tests
- Preserved 100% of Vercel Adapter Fix commit `3bf65ff` (`buildVercelScopedUrl`, `fetchVercelTeamProjects`, `VERCEL_TEAM_ID`, `VERCEL_TEAM_SLUG`, `/api/portfolio/vercel/discover`, `/v9/projects/tth-v1`), Gemini Gateway V3.2.3, 44 projects, 18 AI agents, 17 services, 15 integrations, Auth, and RLS.
- Expanded `tests/reliability.test.mjs` with V3.3.0 unit and HTTP integration tests (**15/15 PASS**); `npm test` (**16/16 PASS**); `tsc --noEmit` (0 errors); `vite build` PASS.

## V3.2.3 (2026-12-28) — Gemini Gateway & Production Hotfix

### Gemini Gateway Rebuild (`aiGateway.ts` & `server.ts`)
- Eliminated all runtime hardcoding of `gemini-helium` across `aiGateway.ts`, `server.ts`, `src/seedData.ts`, `AiOperationsView.tsx`, and `FactoryView.tsx`.
- Added optional `GEMINI_MODEL` environment override; when unset, dynamically discovers compatible models via official `GET https://generativelanguage.googleapis.com/v1beta/models?pageSize=100` (sending `GEMINI_API_KEY` strictly via `x-goog-api-key` header, never in the URL).
- Automatically excludes deprecated (`gemini-1.5-*`, `gemini-2.0-*`, `gemini-pro`), non-text (`-image`, `-tts`, `-audio`, `-live`, `-omni`, `-embed`, etc.), and paid-only (`gemini-4-carbon`, `gemini-4-neon`, `gemini-4-argon`, `nano-banana`) models, prioritizing verified live free-tier compatible Flash models (`gemini-3.5-flash-lite` → `gemini-flash-lite-latest` → `gemini-3.5-flash` → ...; avoiding `gemini-2.5-flash*` 404s and `gemini-helium` 503s).
- Switched Gemini calls (probe + AI Operations + One Command + Blueprint JSON + Super Mega Prompt + Portfolio Audit) to official `generateContent` REST API with real `AbortController` deadline cancellation (**12s max, zero retry** on probe), real `usageMetadata` token counts, and strict non-empty validation (empty candidates / whitespace / invalid JSON NEVER report `CONNECTED`).
- Classified HTTP/network failures into `NOT_CONFIGURED`, `AUTH_401` (including Gemini `400 API_KEY_INVALID`), `FORBIDDEN_403`, `MODEL_NOT_FOUND_404`, `QUOTA_429`, `UPSTREAM_5XX`, `TIMEOUT`, `EMPTY_RESPONSE`, `INVALID_RESPONSE`, `BAD_REQUEST_400`, and `NETWORK_ERROR` with Vietnamese messages + actionable remediation and exact key scrubbing.
- Added `signal: AbortSignal.timeout(10_000)` to GitHub Discovery and Vercel Discovery fetches, and switched GitHub/Vercel probe error handling to `classifyHttpProviderError()`.

### Durable Serverless Probe Persistence & UI Hardening
- Added optional backwards-compatible `adapterVerifications?: Record<string, PersistedAdapterVerification>` on `HubStore` (no destructive SQL migration required).
- Probe results (`CONNECTED` and `ERROR`, model, latency, errorCode, httpStatus, remediation, availableFlashModels) are persisted to the database via `mutationMutex` outside the 12s network probe lock — surviving Vercel cold starts and instance scaling.
- Upgraded `probeAiProvider()` (`src/api.ts`) with a 15s client-side `AbortController` timeout and upgraded `AdaptersStatusPanel.tsx` with guaranteed `finally` unlock, unmount guard, Vietnamese cause + remediation box, dynamic model badge, available Flash model suggestions, DB persistence indicator, and safe retry.
- Preserved `vercel.json`, `api/index.ts`, 44 projects, 18 AI agents, 17 services, 15 integrations, Supabase Auth/RLS, and all existing data.

### Tests & Verification
- Added V3.2.3 unit & HTTP integration tests in `tests/reliability.test.mjs` (`10/10` PASS) covering dynamic model ranking, `GEMINI_MODEL`, `401`/`400 API_KEY_INVALID`, `403`, `404`, `429`, `503`, `TIMEOUT` (0 retries), empty/invalid response, key redaction, cross-cold-start DB persistence, One Command, and Super Mega Prompt.

## V3.2.2 (2026-12-27) — Production Hotfix (Playwright E2E, Code Splitting, WebP Optimization & Activation Audit)

### Playwright E2E & Navigation Hardening (CI run `52116022721`)
- Replaced hidden-DOM `.first()` selectors in `tests/e2e/smoke.spec.ts` with scoped real-surface test IDs (`desktop-sidebar`, `tablet-sidebar`, `mobile-bottom-nav`, `mobile-nav-drawer`).
- Added full Mobile drawer navigation test (open via **Thêm**, verify `TIM TECH HUB` & `Trung tâm AI`, close cleanly, then click **One Command** CTA and verify `#/factory` navigation) alongside Desktop sidebar navigation & **One Command** CTA test.
- Fixed flaky Command Palette shortcuts (`Ctrl+K` / `Cmd+K` / click trigger): registered capture-phase `keydown` listener ignoring IME composition and supporting `e.code === 'KeyK'`, moved `<CommandPalette />` outside the `{store && ...}` guard so it opens instantly even before store load completes, exposed `data-app-ready` / `data-shortcuts-ready` / `data-store-ready` readiness attributes, added `Tab` focus trap, `requestAnimationFrame` autofocus, `Escape` closing, and focus restoration to trigger.
- Added accessible `aria-label` on header Command Palette trigger (`data-testid="command-palette-trigger"`) and a Quick Search button inside the Mobile drawer.
- Set `retries: 0` in `playwright.config.ts` and removed all test masking (`trace: 'retain-on-failure'`, zero `.skip()`).

### Performance Optimization
- Route-level code splitting via `React.lazy()` + `<Suspense>` across business view modules in `src/App.tsx` (keeping `CommandPalette` eager for zero-latency `Ctrl+K`), plus `manualChunks` in `vite.config.ts` (`vendor-react`, `vendor-icons`, `vendor-charts`).
- Reduced entry JS bundle (`index-*.js`) from **2.2 MB → 94 KB (−95.7%)**, splitting into **20** cached chunks.
- Optimized hero/OG thumbnail (`tim_og_thumbnail_1798277168545.jpg`, **712 KB**) to full-resolution `1376×768` WebP (**83 KB, −88.4%**) and updated `OverviewView.tsx` + `index.html` OpenGraph/Twitter tags.
- Optimized owner avatar (`tim_owner_avatar_1798277165204.jpg`, **659 KB**) to retina `256×256` WebP (**4.8 KB, −99.3%**) and updated all 3 `App.tsx` avatar tags.

### Production Activation Audit (`https://tth-v1.vercel.app/`)
- Verified live Vercel deployment is currently serving `schemaVersion: "3.2.1"` with `appMode: "experience"`, `authMode: "experience_demo_isolated"`, `persistenceMode: "experience_ephemeral"`, `supabaseConfigured: false`, and `supabaseAuthConfigured: false` (all 15 adapters honestly report `NOT_CONFIGURED` or `MANUAL_HANDOFF`).
- Confirmed fail-closed production logic remains intact when `APP_MODE=production` is enabled with missing credentials; documented exact manual Vercel env configuration required to activate existing Supabase without creating new databases or services.

### Production Go-Live Hardening (Targeting `wgtlknioxjpnbbtehaoq`)
- Added consolidated template `.env.production.example` (zero real secrets) targeting `https://wgtlknioxjpnbbtehaoq.supabase.co`.
- Added single unified, idempotent, non-destructive migration `supabase/migrations/20261227_production_go_live_unified.sql` combining `0001` and `0002`, fixing missing `drop policy if exists` guards on `tim_hub_snapshots`, `audit_logs`, and `approval_gates`, enabling RLS across all 23 tables, with zero `DROP TABLE` / `TRUNCATE` / `DELETE` statements.
- Upgraded `normalizeLoadedStore()` to set `meta.mode = 'production'` when `APP_MODE=production`, made `GET /api/store` probe remote Supabase version and reload drifted snapshots across serverless instances, and prevented `POST /api/services/:id/action` from ever returning `simulated: true` in Production (added real checks for `supabase`, `gemini`, `github`, `vercel`, `openai`, `anthropic`).
- Added names/booleans-only diagnostics (`supabaseUrlConfigured`, `supabaseAnonKeyConfigured`, `supabaseServiceKeyConfigured`, `supabaseProjectHost`, `missingProductionEnv`) to authenticated runtime metadata and surfaced a fail-closed alert banner in `App.tsx` plus dynamic mode/version status in `OverviewView.tsx` (typed cleanly via `StoreResponse`).
- Added Go-Live regression test in `tests/reliability.test.mjs` (`8/8` PASS) covering minimal unauthenticated `/api/health/ready`, `meta.mode === 'production'`, cross-instance `GET /api/store` reload, non-simulated Supabase service action, and zero secret leakage.

## V3.2.1 (2026-12-27) — Production Reliability Hotfix

### CI/CD & Lockfile Reconciliation
- Generated and committed `package-lock.json` and aligned `esbuild` from `^0.25.0` to `^0.28.0` to resolve the `vite@8.4.6` peer dependency conflict cleanly (0 production vulnerabilities on `npm audit --omit=dev --audit-level=high`).
- Updated `.github/workflows/ci.yml` to use `cache: 'npm'` with `cache-dependency-path: package-lock.json` and strict `npm ci --no-audit --no-fund`, fixing GitHub Actions workflow run `52113478016`.
- Fixed two latent CI blockers discovered during verification: dynamic synthetic secret literal in `tests/smoke.test.mjs` (so secret hygiene scan scans `tests/` without false positives) and stale `'2.2.0'` assertion + viewport-aware mobile nav assertion in `tests/e2e/smoke.spec.ts`.
- Added `role="dialog"`, `aria-modal="true"`, and `aria-label` to `CommandPalette.tsx` for accessibility and Playwright E2E compatibility.

### Full-Lifecycle Concurrency Control
- Extended `AsyncMutationMutex` in `storage.ts` and `/api` middleware in `server.ts` to lock the full read-modify-commit lifecycle for mutating requests (not just `persistOrRespond()`), preventing dirty reads, lost updates, rollback contamination, and stale snapshots.
- Added automatic in-memory rollback when uncommitted mutating handlers return HTTP `>= 400`.
- Parameterized `createApp(options?: { storageAdapter?: StorageAdapter })` so isolated HTTP regression tests exercise real Express routes directly.

### Complete Actor-Scoped Durable Idempotency
- Added `computeIdempotencyFingerprint()` and `IdempotencyCache.lookup()`/`record()`/`pruneDurableMap()` in `storage.ts`.
- Added pre-mutation idempotency consultation in `server.ts` keyed by actor + method + path + idempotency key, returning `422` on payload mismatch, replaying cached responses with `X-Idempotent-Replay: true`, and persisting `store.idempotencyRecords` **before** sending HTTP responses to eliminate post-response mutex-release races and support cross-instance replay.

### Supabase Validation & Recovery
- Added `isValidHubStoreSnapshot()` so malformed production rows fail closed and are never treated as empty databases.
- Gated `dbReady` behind `snapshotLoaded` so readiness never reports `true` before a valid committed snapshot is loaded or seeded.
- Handled cold-start seed races (`409` → `OptimisticLockError` → reload winning snapshot), timeout-after-commit reconciliation on `PATCH`, and outage-to-recovery synchronization (`needsReload`).

### Verification & Docs
- Updated `tests/reliability.test.mjs` (`7/7` PASS) with real HTTP concurrency, HTTP idempotency (sequential, concurrent, mismatch, cross-actor, cross-instance), and mock Supabase recovery tests.
- Verified `npm test` (`16/16` PASS), `tsc --noEmit` (0 errors), `vite build` (PASS), secret scan (PASS), and fixture email scan (PASS).
- Added `RELEASE_REPORT_V3_2_1.md` and updated `TEST_REPORT.md` and core docs to V3.2.1.

## V3.2.0 (2026-12-27) — Production Reliability & Autonomous AI Software Factory

### P0 Fixed
- Eliminated all 66 legacy fire-and-forget `saveStore(store)` calls in `server.ts`; replaced with awaited, mutex-serialized, rollback-safe `persistOrRespond()` commits (`80` total awaited persist sites).
- Added `ProductionUnconfiguredAdapter` so `APP_MODE=production` fails closed when Supabase credentials are missing (never silently falls back to local JSON or ephemeral memory).
- Added `AsyncMutationMutex`, `IdempotencyCache`, bounded jittered retries on transient Supabase errors, and unique atomic temp files in `LocalJsonStorageAdapter`.
- Removed stale-zero optimistic lock bypass in `LocalJsonStorageAdapter`.
- Rebuilt unified runtime health from a single source of truth (`storageAdapter.getRuntimeInfo()`) and added `/api/health/live`, `/api/health/ready` (with active auto-recovery probing), improved `/api/health`, and synchronized `/api/runtime`.
- Added `security.ts` with DNS-resolved SSRF protection (IPv4, IPv6, IPv4-mapped IPv6, CGNAT, RFC1918, loopback, metadata), redirect hop validation, and secret redaction.
- Added CSRF `Origin` validation for cookie-authenticated mutations in `auth.ts`.
- Sanitized `data/tim-tech-hub.fixture.json` and `src/seedData.ts` (zero raw `@gmail.com` addresses, cleared sessions/login history), and added `data/tim-tech-hub.json` to `.gitignore`.

### Service Center, Factory & Error Engine
- Expanded Service Connection Center (`aiGateway.ts` + `AdaptersStatusPanel.tsx`) to all 15 required integrations with honest 6-state status, permission status, capabilities, cost constraints, setup instructions, last error, filter pills, and live probe/retry endpoint (`POST /api/adapters/:id/probe`).
- Expanded Automated Error Resolution Engine to 14 systematic categories with `rootCause`, `commitRef`, honest `resolutionMode`, and secret-redacted `logExcerpt`.

### CI/CD & QA
- Added `.github/workflows/ci.yml` covering locked install, secret scan, typecheck, build, smoke tests, reliability tests, dependency audit, and Desktop/Mobile Playwright E2E.
- Added `@playwright/test` dev dependency and `test:e2e`, `test:e2e:desktop`, `test:e2e:mobile`, and `test:reliability` scripts.
- Added `tests/reliability.test.mjs` (`9/9` PASS) and updated `tests/smoke.test.mjs` (`16/16` PASS).

## V3.1.0 SMP05
- Baseline release imported from `TIM-TECH-HUB` (44 projects, 17 services, 18 AI agent roles, SMP05 workbench).
