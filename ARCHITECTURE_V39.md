# TIM TECH HUB V3.9.0 — Architecture & Execution Engine

## 1. Product Vision
`ONE IDEA. ONE COMMAND. ONE SCREEN. ONE EXCEPTIONAL PRODUCT.`

TIM TECH HUB V3.9.0 builds the real execution foundation underneath the existing V3.8.3 platform without rewriting the application, creating duplicate repositories, or mutating production data.

## 2. Core Components

1. **Autonomous Orchestrator (`orchestratorEngine.ts`)**
   - Parses natural-language requests into a structured `OrchestratorBlueprint` with deliverables, risk flags, and Signature 95/100 target criteria.
   - Builds a cycle-checked Task Dependency Graph (DAG) with explicit parallel (`SA`, `SEC`) and sequential (`BA` → `SA`/`SEC` → `FE` → `QA` → `DOC` → optional `REL` Owner Gate) stages.
   - Enforces cross-project isolation (`projectId` carried on every task and artifact).

2. **Real Execution Engine (8 Honest Adapters)**
   - Probes real runtime capability across 8 adapters: `code_workspace`, `test_runner`, `documentation_generator`, `browser_testing`, `gemini_ai`, `github`, `vercel`, and `database`.
   - Uses 6 strict tiers: `AVAILABLE`, `CONFIGURED`, `VERIFIED`, `EXECUTABLE`, `BLOCKED`, `MANUAL_REQUIRED`.
   - Only marks `EXECUTABLE` after a live runtime check succeeds (`os.tmpdir()` write/read/delete probe and `execFile(node, ['--version'])`).

3. **Durable Job Engine (State Machine + Checkpoints)**
   - Supports atomic single-worker lease claim, heartbeat renewal, idempotency keys, concurrency limit, exponential backoff retry, dead-letter queue (DLQ), safe pause/resume/cancel, expired-lease crash recovery, and checkpoint history.
   - Does **not** depend on keeping a browser tab open and does **not** assume infinite Vercel serverless execution.
   - Persists state in existing `HubStore.orchestratorState` (Supabase primary in production; local durable JSON snapshot in sandbox).
   - Migration proposal (NOT auto-applied): `supabase/migrations/20261231_v390_orchestrator_proposal.sql` featuring `FOR UPDATE SKIP LOCKED` atomic claims and RLS notes. Neon remains strictly LAB-isolated.

4. **18-Agent Structured Contracts**
   - Preserves all 18 canonical roles from `OPS_AGENT_ROLES_18`.
   - Every agent exposes structured `inputSchema`, `outputSchema`, `toolPermissions`, `forbiddenActions`, `executionPolicy`, `qualityCriteriaVi`, `tokenBudgetPerTask`, and `evidenceRequirementsVi`.
   - Immutable boundary (`canExpandOwnPermissions: false`): high-risk actions (`auto_merge`, `production_deploy`, `delete_resource`, `production_migration`, `dns_change`, `rotate_secret`, `live_payment`, `upgrade_paid_plan`) are strictly blocked automatically and gated behind Owner approval.

5. **Real-Time One Command Workspace (`src/components/OneCommandWorkspace.tsx`)**
   - Single-screen operational cockpit inside `FactoryView` (tab `Orchestrator V3.9`) preserving all 8 prior Factory tabs.
   - Real Server-Sent Events stream (`GET /api/v39/orchestrator/stream`) pushes live progress updates to both One Command Workspace and Portfolio Command Center (`OverviewView`).
   - Isolated preview renders generated sandbox HTML inside `<iframe sandbox="" srcDoc={...}>`.

6. **Cost Control & Quota Guard**
   - Tracks tokens and API calls per run and globally.
   - Enforces free-tier priority (`autoUpgradeAllowed: false`).
   - On quota exhaustion, checkpoints state and transitions safely to `paused_quota` with recovery controls.

## 3. Isolated Sandbox Execution Model
- Confined strictly to `os.tmpdir()/tth-v39-sandbox/<runId>`.
- Uses `child_process.execFile` with explicit argv arrays and timeouts (zero shell interpolation).
- Zero mutations to the production repository, database, secrets, or git branches.
- Future free-tier remote execution path: GitHub Actions isolated runner creating Draft PRs (requires Owner approval before merge/deploy).

## 4. Rollback Plan
1. Keep V3.8.3 git tag/commit `c8b98ac1438ba6b8deea956962c17841a3f5329f` untouched on GitHub.
2. `orchestratorState` is purely additive/optional on `HubStore`; reverting code safely ignores it with zero database loss.
3. `supabase/migrations/20261231_v390_orchestrator_proposal.sql` is proposal-only and includes manual rollback `DROP` statements if ever applied later.
