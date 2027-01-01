/**
 * TIM TECH HUB V3.9.0 — Autonomous AI Orchestrator, Real Execution Engine & Durable Job Queue.
 *
 * Core engineering guarantees:
 * 1. Honest capability tiers (AVAILABLE / CONFIGURED / VERIFIED / EXECUTABLE / BLOCKED / MANUAL_REQUIRED).
 *    Only marks EXECUTABLE when a real safe runtime verification succeeds.
 * 2. Durable job state machine with atomic lease claim, heartbeat, idempotency, retry + exponential backoff,
 *    concurrency limit, timeout, pause/resume/cancel, dead-letter queue, and expired-lease crash recovery.
 * 3. Strict 18-agent structured contracts with immutable permission allowlists and Owner Checkpoint enforcement.
 * 4. Real isolated code execution strictly confined to os.tmpdir()/tth-v39-sandbox/<runId> using execFile
 *    (no shell interpolation, zero mutations to production repository, database, or git state).
 */

import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { OPS_AGENT_ROLES_18 } from './operationsEngine.ts';
import type {
  AgentContractV39,
  ExecutionAdapterSpec,
  HubStore,
  OrchestratorBlueprint,
  OrchestratorCheckpoint,
  OrchestratorCostSnapshot,
  OrchestratorEvidenceItem,
  OrchestratorExecutionMode,
  OrchestratorForbiddenAction,
  OrchestratorLogEntry,
  OrchestratorRun,
  OrchestratorState,
  OrchestratorTask,
  SandboxArtifactPreview,
} from './src/types.ts';

const execFileAsync = promisify(execFile);

export const V39_VERSION = '3.9.2';
export const DEFAULT_GLOBAL_TOKEN_BUDGET = 250_000;
export const DEFAULT_GLOBAL_API_LIMIT = 500;
export const SANDBOX_ROOT = path.resolve(os.tmpdir(), 'tth-v39-sandbox');

const FORBIDDEN_ACTIONS: OrchestratorForbiddenAction[] = [
  'auto_merge',
  'production_deploy',
  'delete_resource',
  'production_migration',
  'dns_change',
  'rotate_secret',
  'live_payment',
  'upgrade_paid_plan',
];

function nowIso(now?: Date): string {
  return (now || new Date()).toISOString();
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function safeSegment(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'sandbox';
}

function resolveSandboxDir(runId: string): string {
  const dir = path.resolve(SANDBOX_ROOT, safeSegment(runId));
  if (!dir.startsWith(SANDBOX_ROOT + path.sep)) {
    throw new Error('INVALID_SANDBOX_PATH');
  }
  return dir;
}

function appendLog(
  run: OrchestratorRun,
  level: OrchestratorLogEntry['level'],
  source: string,
  messageVi: string,
  taskId: string | null = null,
  at?: string
): void {
  const entry: OrchestratorLogEntry = {
    id: makeId('log'),
    runId: run.id,
    taskId,
    at: at || nowIso(),
    level,
    source,
    messageVi,
  };
  run.logs = [entry, ...run.logs].slice(0, 200);
}

function addCheckpoint(
  run: OrchestratorRun,
  reason: OrchestratorCheckpoint['reason'],
  noteVi: string,
  activeTaskId: string | null = null,
  at?: string
): void {
  const cp: OrchestratorCheckpoint = {
    id: makeId('cp'),
    at: at || nowIso(),
    reason,
    completedTaskIds: run.tasks.filter((t) => t.status === 'completed').map((t) => t.id),
    activeTaskId,
    noteVi,
  };
  run.checkpoints = [cp, ...run.checkpoints].slice(0, 50);
}

function recalculateProgress(run: OrchestratorRun): void {
  if (run.tasks.length === 0) {
    run.progressPct = 0;
    return;
  }
  const completed = run.tasks.filter((t) => t.status === 'completed').length;
  run.progressPct = Math.round((completed / run.tasks.length) * 100);
}

export function createDefaultOrchestratorState(): OrchestratorState {
  return {
    schemaVersion: V39_VERSION,
    runs: [],
    lastAdapterProbe: [],
    lastAdapterProbeAt: null,
    totalTokensUsed: 0,
    globalTokenBudget: DEFAULT_GLOBAL_TOKEN_BUDGET,
    globalApiCallsUsed: 0,
    globalApiCallsLimit: DEFAULT_GLOBAL_API_LIMIT,
  };
}

// --- 1. 18-Agent Structured Contracts ---

const AGENT_TOOL_PERMISSIONS: Record<string, string[]> = {
  PD: ['read_portfolio', 'plan_blueprint', 'flag_blockers'],
  PM: ['plan_dag', 'track_checkpoints', 'read_jobs'],
  BA: ['analyze_requirements', 'draft_acceptance_criteria'],
  SA: ['read_workspace_metadata', 'design_architecture'],
  UX: ['design_ui_spec', 'audit_responsive'],
  FE: ['write_sandbox_file', 'generate_preview_html'],
  BE: ['write_sandbox_file', 'design_api_contract'],
  DB: ['draft_migration_proposal', 'read_schema_metadata'],
  SEC: ['scan_secrets_static', 'verify_permission_boundaries'],
  QA: ['run_isolated_tests', 'verify_evidence'],
  DEVOPS: ['inspect_ci_config', 'inspect_adapters'],
  INT: ['inspect_adapters', 'verify_webhook_contract'],
  PERF: ['read_job_health', 'benchmark_sandbox'],
  DATA: ['read_cost_ledger', 'evaluate_quota'],
  DOC: ['generate_markdown_artifact', 'update_wiki_draft'],
  COM: ['audit_commercial_readiness', 'verify_evidence'],
  REL: ['prepare_release_checklist', 'verify_gate_readiness'],
  INC: ['recover_expired_leases', 'checkpoint_run'],
};

const AGENT_TOKEN_BUDGETS: Record<string, number> = {
  PD: 8_000,
  PM: 8_000,
  BA: 12_000,
  SA: 16_000,
  UX: 12_000,
  FE: 20_000,
  BE: 20_000,
  DB: 12_000,
  SEC: 12_000,
  QA: 14_000,
  DEVOPS: 10_000,
  INT: 10_000,
  PERF: 8_000,
  DATA: 6_000,
  DOC: 10_000,
  COM: 8_000,
  REL: 8_000,
  INC: 6_000,
};

export function buildAgentContractsV39(): AgentContractV39[] {
  return OPS_AGENT_ROLES_18.map((r) => {
    const tools = AGENT_TOOL_PERMISSIONS[r.code] || ['read_portfolio'];
    const isApprovalGated = r.code === 'REL' || r.code === 'DB';
    return {
      agentId: r.id,
      index: r.index,
      code: r.code,
      nameVi: r.nameVi,
      nameEn: r.nameEn,
      responsibilityVi: r.descriptionVi,
      inputSchema: {
        runId: 'string (required)',
        projectId: 'string (required, cross-project isolated)',
        goal: 'string (required)',
        dependencyOutputs: 'Record<taskId, object> (structured handoff)',
        constraints: 'string[] (no paid upgrades, no prod mutations)',
      },
      outputSchema: {
        summaryVi: 'string',
        status: "'completed' | 'waiting_owner_approval' | 'blocked'",
        structuredPayload: 'Record<string, unknown>',
        evidenceRefs: 'OrchestratorEvidenceItem[]',
        nextRecommendationsVi: 'string[]',
      },
      toolPermissions: tools,
      forbiddenActions: FORBIDDEN_ACTIONS,
      executionPolicy: {
        mode: isApprovalGated ? 'approval_gated' : r.code === 'SEC' || r.code === 'COM' ? 'read_only_audit' : 'structured_orchestrated',
        maxRetries: 2,
        timeoutMs: 30_000,
        requiresOwnerGateOnRisk: true,
      },
      qualityCriteriaVi: [
        'Không giả lập bằng chứng hoặc điểm chất lượng',
        'Tuân thủ ranh giới dự án (cross-project isolation)',
        'Bàn giao dữ liệu có cấu trúc qua Orchestrator',
      ],
      tokenBudgetPerTask: AGENT_TOKEN_BUDGETS[r.code] || 10_000,
      evidenceRequirementsVi: r.evidenceOutputs,
      canExpandOwnPermissions: false,
    };
  });
}

export function assertAgentToolPermission(
  agentId: string,
  toolName: string
): { allowed: boolean; reasonVi: string | null } {
  const contracts = buildAgentContractsV39();
  const agent = contracts.find((c) => c.agentId === agentId || c.code === agentId);
  if (!agent) {
    return { allowed: false, reasonVi: `Không tìm thấy hợp đồng AI Agent "${agentId}".` };
  }
  if ((FORBIDDEN_ACTIONS as string[]).includes(toolName)) {
    return {
      allowed: false,
      reasonVi: `Hành động rủi ro cao "${toolName}" bị cấm tự động và bắt buộc Owner phê duyệt.`,
    };
  }
  if (!agent.toolPermissions.includes(toolName)) {
    return {
      allowed: false,
      reasonVi: `Agent ${agent.code} không có quyền sử dụng công cụ "${toolName}" (không được tự mở rộng quyền).`,
    };
  }
  return { allowed: true, reasonVi: null };
}

// --- 2. Honest 8-Adapter Execution Capability Probe ---

export async function inspectExecutionAdapters(opts?: {
  repoRoot?: string;
  now?: Date;
  env?: NodeJS.ProcessEnv;
}): Promise<ExecutionAdapterSpec[]> {
  const env = opts?.env || process.env;
  const repoRoot = opts?.repoRoot || process.cwd();
  const checkedAt = nowIso(opts?.now);

  // Verify Code Workspace honestly: can read confined repo root + write isolated temp sandbox dir
  let codeWorkspaceOk = false;
  let codeWorkspaceEvidence = '';
  let codeWorkspaceBlocker: string | null = null;
  try {
    const pkgPath = path.resolve(repoRoot, 'package.json');
    if (fs.existsSync(pkgPath)) {
      fs.mkdirSync(SANDBOX_ROOT, { recursive: true });
      const probeFile = path.join(SANDBOX_ROOT, '.probe-write-check');
      fs.writeFileSync(probeFile, `v39-probe-${checkedAt}`, 'utf8');
      const back = fs.readFileSync(probeFile, 'utf8');
      fs.unlinkSync(probeFile);
      codeWorkspaceOk = back.includes('v39-probe-');
      codeWorkspaceEvidence = `Đọc package.json hợp lệ và ghi/xóa file cô lập thành công tại ${SANDBOX_ROOT}.`;
    } else {
      codeWorkspaceBlocker = 'Không tìm thấy package.json tại workspace gốc.';
    }
  } catch (err) {
    codeWorkspaceBlocker = err instanceof Error ? err.message : 'Lỗi truy cập workspace cô lập.';
  }

  // Verify Test Runner honestly: execute `node --version` with execFile (no shell)
  let testRunnerOk = false;
  let testRunnerEvidence = '';
  let testRunnerBlocker: string | null = null;
  try {
    const { stdout } = await execFileAsync(process.execPath, ['--version'], { timeout: 5_000 });
    testRunnerOk = stdout.trim().startsWith('v');
    testRunnerEvidence = `Thực thi thật Node.js runtime (${stdout.trim()}) sẵn sàng chạy node --test cô lập.`;
  } catch (err) {
    testRunnerBlocker = err instanceof Error ? err.message : 'Không thể chạy Node.js test runner.';
  }

  // Verify Browser Testing honestly: inspect local Playwright Chromium cache
  let browserFoundPath: string | null = null;
  const playwrightDirs = ['/ms-playwright', path.join(os.homedir(), '.cache', 'ms-playwright')];
  for (const base of playwrightDirs) {
    if (!fs.existsSync(base)) continue;
    try {
      const entries = fs.readdirSync(base);
      const match = entries.find((e) => e.startsWith('chromium'));
      if (match) {
        browserFoundPath = path.join(base, match);
        break;
      }
    } catch {
      // ignore unreadable cache dir
    }
  }

  const hasGemini = Boolean((env.GEMINI_API_KEY || '').trim());
  const hasGithub = Boolean((env.GITHUB_TOKEN || '').trim());
  const hasVercel = Boolean((env.VERCEL_TOKEN || '').trim());
  const hasSupabase = Boolean((env.SUPABASE_URL || env.DATABASE_URL || env.SUPABASE_DB_URL || '').trim());
  const hasNeon = Boolean((env.NEON_DATABASE_URL || env.NEON_API_KEY || '').trim());

  const adapters: ExecutionAdapterSpec[] = [
    {
      id: 'code_workspace',
      nameVi: 'Không gian mã nguồn cô lập (Code Workspace)',
      nameEn: 'Isolated Code Workspace',
      tier: codeWorkspaceOk ? 'EXECUTABLE' : 'BLOCKED',
      executableVerified: codeWorkspaceOk,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Đọc metadata repo chỉ đọc + ghi/đọc/xóa thử trong thư mục tạm os.tmpdir().',
      evidenceSummaryVi: codeWorkspaceEvidence || 'Chưa xác minh được.',
      blockerVi: codeWorkspaceBlocker,
      recommendedFreePathVi: 'Giữ sandbox cục bộ tạm thời hoặc chuyển runner sang GitHub Actions (free tier).',
    },
    {
      id: 'test_runner',
      nameVi: 'Trình chạy kiểm thử (Node Test Runner)',
      nameEn: 'Isolated Test Runner',
      tier: testRunnerOk ? 'EXECUTABLE' : 'BLOCKED',
      executableVerified: testRunnerOk,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Gọi trực tiếp execFile(node, [--version]) không qua shell.',
      evidenceSummaryVi: testRunnerEvidence || 'Chưa xác minh được.',
      blockerVi: testRunnerBlocker,
      recommendedFreePathVi: 'Dùng node --test trong sandbox cô lập và GitHub Actions CI cho full suite.',
    },
    {
      id: 'documentation_generator',
      nameVi: 'Trình tạo tài liệu & bằng chứng (Docs Generator)',
      nameEn: 'Documentation Generator',
      tier: codeWorkspaceOk ? 'EXECUTABLE' : 'BLOCKED',
      executableVerified: codeWorkspaceOk,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Ghi báo cáo Markdown/JSON kèm mã băm SHA-256 trong sandbox.',
      evidenceSummaryVi: codeWorkspaceOk
        ? 'Sẵn sàng xuất báo cáo review, diff summary và SHA-256 artifact.'
        : 'Phụ thuộc quyền ghi sandbox.',
      blockerVi: codeWorkspaceBlocker,
      recommendedFreePathVi: 'Xuất cục bộ không tốn chi phí API.',
    },
    {
      id: 'browser_testing',
      nameVi: 'Kiểm thử trình duyệt (Playwright Browser QA)',
      nameEn: 'Playwright Browser QA',
      tier: browserFoundPath ? 'AVAILABLE' : 'BLOCKED',
      executableVerified: false,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Kiểm tra binary Chromium trong /ms-playwright và ~/.cache/ms-playwright.',
      evidenceSummaryVi: browserFoundPath
        ? `Phát hiện binary ${path.basename(browserFoundPath)} (cần khớp phiên bản Playwright 1.66.1 hoặc chạy trên GitHub Actions CI).`
        : 'Không tìm thấy binary Chromium trong môi trường chạy hiện tại.',
      blockerVi: browserFoundPath
        ? 'Phiên bản Chromium cục bộ có thể lệch với Playwright mặc định; chưa chạy full CI headless trong Orchestrator.'
        : 'Chưa cài Chromium headless.',
      recommendedFreePathVi: 'Thực thi Playwright Desktop & Mobile chính thức qua GitHub Actions CI (miễn phí).',
    },
    {
      id: 'gemini_ai',
      nameVi: 'Gemini AI (Lập kế hoạch & Phân tích)',
      nameEn: 'Gemini AI Engine',
      tier: hasGemini ? 'CONFIGURED' : 'MANUAL_REQUIRED',
      executableVerified: false,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Kiểm tra biến môi trường GEMINI_API_KEY phía server (không lộ giá trị).',
      evidenceSummaryVi: hasGemini
        ? 'Đã cấu hình GEMINI_API_KEY trên server; chưa gọi xác thực live trong lượt kiểm kê này để tiết kiệm quota.'
        : 'Chưa có GEMINI_API_KEY trong môi trường hiện tại — chạy chế độ deterministic planner không tốn chi phí.',
      blockerVi: hasGemini ? null : 'Thiếu GEMINI_API_KEY để gọi suy luận AI trực tiếp.',
      recommendedFreePathVi: 'Cấu hình GEMINI_API_KEY trong Settings/Vercel Production (ưu tiên free Flash model).',
    },
    {
      id: 'github',
      nameVi: 'GitHub API & Actions Runner',
      nameEn: 'GitHub API & Actions',
      tier: hasGithub ? 'CONFIGURED' : 'MANUAL_REQUIRED',
      executableVerified: false,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Kiểm tra biến môi trường GITHUB_TOKEN phía server.',
      evidenceSummaryVi: hasGithub
        ? 'Đã phát hiện GITHUB_TOKEN — cần Owner duyệt trước khi tạo PR/commit từ xa.'
        : 'Chưa có GITHUB_TOKEN trong sandbox; đồng bộ mã qua giao diện GitHub hoặc CI.',
      blockerVi: hasGithub ? null : 'Thiếu GITHUB_TOKEN để tạo nhánh/Draft PR tự động.',
      recommendedFreePathVi: 'Dùng GitHub fine-grained token + GitHub Actions runner miễn phí cho repo taminhnghia/TTH-V1.',
    },
    {
      id: 'vercel',
      nameVi: 'Vercel Deployments & Preview',
      nameEn: 'Vercel Deployments',
      tier: hasVercel ? 'CONFIGURED' : 'MANUAL_REQUIRED',
      executableVerified: false,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Kiểm tra biến môi trường VERCEL_TOKEN phía server.',
      evidenceSummaryVi: hasVercel
        ? 'Đã phát hiện VERCEL_TOKEN — triển khai production luôn khóa sau Owner Gate.'
        : 'Chưa có VERCEL_TOKEN trong sandbox; không tự ý deploy production.',
      blockerVi: hasVercel ? null : 'Thiếu VERCEL_TOKEN cho kiểm tra deployment live.',
      recommendedFreePathVi: 'Dùng Vercel Hobby/Preview tự động từ Draft PR trên GitHub.',
    },
    {
      id: 'database',
      nameVi: 'Cơ sở dữ liệu (Supabase Chính · Neon LAB)',
      nameEn: 'Database (Supabase + Neon LAB)',
      tier: hasSupabase || hasNeon ? 'CONFIGURED' : 'AVAILABLE',
      executableVerified: false,
      freeTierSupported: true,
      lastCheckedAt: checkedAt,
      verificationMethodVi: 'Kiểm tra biến môi trường DATABASE_URL/SUPABASE_URL và NEON_DATABASE_URL.',
      evidenceSummaryVi: hasSupabase
        ? `Supabase đã cấu hình${hasNeon ? ' · Neon LAB độc lập sẵn sàng' : ''}. Migration production luôn yêu cầu Owner duyệt.`
        : 'Chế độ lưu bền vững cục bộ (JSON snapshot); chưa kết nối live Supabase trong sandbox.',
      blockerVi: hasSupabase ? null : 'Thiếu DATABASE_URL/SUPABASE_URL trong sandbox (đã có migration đề xuất V3.9.0 riêng).',
      recommendedFreePathVi: 'Giữ Supabase làm DB chính, Neon làm LAB độc lập — không tự động chạy migration.',
    },
  ];

  return adapters;
}

// --- 3. Blueprint & Task DAG Builder ---

export function detectIdeaRiskFlags(idea: string): string[] {
  const lower = idea.toLowerCase();
  const flags: string[] = [];
  if (/(deploy\s+prod|production|xuất\s+bản\s+chính|go\s*live\s+thật)/.test(lower)) flags.push('production_deploy');
  if (/(payment|thanh\s*toán|payos|stripe|chuyển\s*tiền|billing)/.test(lower)) flags.push('live_payment');
  if (/(migration|drop\s+table|alter\s+table|xóa\s+dữ\s+liệu|delete\s+database)/.test(lower)) flags.push('production_migration');
  if (/(dns|domain|tên\s+miền|cloudflare)/.test(lower)) flags.push('dns_change');
  if (/(secret|api\s*key|token|xoay\s+khóa|rotate)/.test(lower)) flags.push('rotate_secret');
  if (/(nâng\s+cấp\s+gói|mua\s+gói|paid\s+plan|upgrade\s+plan|chi\s+phí)/.test(lower)) flags.push('upgrade_paid_plan');
  if (/(delete|xóa\s+repo|xóa\s+project|archive)/.test(lower)) flags.push('delete_resource');
  if (/(merge\s+main|auto\s+merge)/.test(lower)) flags.push('auto_merge');
  return flags;
}

function inferProductName(idea: string, mode: OrchestratorExecutionMode): string {
  if (mode === 'customer_zero') return 'TIM001 Verification Slice';
  const cleaned = idea
    .replace(/^(hãy|tạo|xây dựng|làm|thiết kế|kiểm tra|nâng cấp)\s+/i, '')
    .trim();
  const firstPhrase = cleaned.split(/[.,;\n]/)[0]?.trim() || 'TTH Sandbox Product';
  return firstPhrase.length > 48 ? `${firstPhrase.slice(0, 45).trim()}...` : firstPhrase;
}

export function topologicalSortTasks(tasks: OrchestratorTask[]): {
  ok: boolean;
  orderedIds: string[];
  errorVi: string | null;
} {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const orderedIds: string[] = [];

  function visit(id: string): boolean {
    if (visited.has(id)) return true;
    if (visiting.has(id)) return false;
    const task = byId.get(id);
    if (!task) return false;
    visiting.add(id);
    for (const dep of task.dependencies) {
      if (!byId.has(dep) || !visit(dep)) return false;
    }
    visiting.delete(id);
    visited.add(id);
    orderedIds.push(id);
    return true;
  }

  for (const t of tasks) {
    if (!visit(t.id)) {
      return { ok: false, orderedIds: [], errorVi: `Phát hiện vòng lặp hoặc phụ thuộc không hợp lệ tại task ${t.id}.` };
    }
  }
  return { ok: true, orderedIds, errorVi: null };
}

export function computeIdeaIdempotencyKey(projectId: string, mode: OrchestratorExecutionMode, idea: string): string {
  return sha256(`${projectId.trim()}:${mode}:${idea.trim()}`).slice(0, 24);
}

export function createOrchestratorRunFromIdea(params: {
  idea: string;
  projectId?: string;
  mode?: OrchestratorExecutionMode;
  createdBy: string;
  idempotencyKey?: string;
  concurrencyLimit?: number;
  now?: Date;
  tokenBudget?: number;
}): OrchestratorRun {
  const createdAt = nowIso(params.now);
  const idea = params.idea.trim();
  if (!idea) {
    throw new Error('Vui lòng nhập ý tưởng hoặc yêu cầu kỹ thuật.');
  }
  const mode: OrchestratorExecutionMode = params.mode || 'autonomous_safe';
  const projectId = (params.projectId || (mode === 'customer_zero' ? 'TIM001' : 'SANDBOX-APP')).trim();
  const runId = makeId('orch');
  const idemKey = params.idempotencyKey?.trim() || computeIdeaIdempotencyKey(projectId, mode, idea);
  const riskFlags = detectIdeaRiskFlags(idea);
  const productName = inferProductName(idea, mode);

  const blueprint: OrchestratorBlueprint = {
    id: makeId('bp'),
    idea,
    summaryVi:
      mode === 'customer_zero'
        ? 'Kiểm chứng kỹ thuật khép kín trên TIM001 trong thư mục cô lập: đọc mã, phân tích, tạo artifact, chạy node --test thật và lưu bằng chứng review.'
        : mode === 'sandbox_app'
          ? `Tạo ứng dụng mẫu chạy được trong sandbox cô lập từ ý tưởng "${productName}" kèm bộ kiểm thử tự động thật.`
          : `Phân tích yêu cầu "${productName}", dựng DAG công việc đa tác nhân, thực thi an toàn trong sandbox và dừng tại Owner Checkpoint khi có rủi ro.`,
    productName,
    targetProjectId: projectId,
    deliverablesVi: [
      'Product Blueprint có cấu trúc & tiêu chí nghiệm thu',
      'Task Dependency Graph (DAG) kiểm tra không chu trình',
      mode === 'sandbox_app' ? 'Ứng dụng mẫu HTML/CSS/JS + preview an toàn trong sandbox' : 'Tài liệu phân tích & review diff trong sandbox',
      'Kết quả chạy node --test thật kèm mã băm SHA-256 bằng chứng',
      'Checklist phê duyệt Owner (nếu có rủi ro production/chi phí)',
    ],
    riskFlags,
    signatureTargetScore: 95,
    designEngineNextVersion: '3.9.1',
    createdAt,
  };

  const makeTask = (
    idx: number,
    code: string,
    agentId: string,
    titleVi: string,
    phase: OrchestratorTask['phase'],
    executionKind: OrchestratorTask['executionKind'],
    deps: string[],
    opts?: { requiresOwnerApproval?: boolean; ownerApprovalReasonVi?: string | null; toolUsed?: string | null }
  ): OrchestratorTask => ({
    id: `${runId}-t${idx}`,
    projectId,
    agentId,
    agentCode: code,
    titleVi,
    phase,
    executionKind,
    dependencies: deps,
    input: {
      idea,
      projectId,
      mode,
      blueprintId: blueprint.id,
      crossProjectIsolated: true,
    },
    output: null,
    status: 'queued',
    attempts: 0,
    maxAttempts: 3,
    timeoutMs: 30_000,
    backoffMs: 1_500,
    nextEligibleAt: null,
    workerId: null,
    leaseExpiresAt: null,
    heartbeatAt: null,
    idempotencyKey: `${idemKey}-t${idx}`,
    error: null,
    remediationProposalVi: null,
    requiresOwnerApproval: Boolean(opts?.requiresOwnerApproval),
    ownerApprovalReasonVi: opts?.ownerApprovalReasonVi || null,
    ownerApprovedBy: null,
    ownerApprovedAt: null,
    toolUsed: opts?.toolUsed || null,
    tokensUsed: 0,
    evidence: [],
    createdAt,
    startedAt: null,
    completedAt: null,
    updatedAt: createdAt,
  });

  const t1 = makeTask(1, 'BA', 'agent-03', 'Phân tích yêu cầu & ranh giới an toàn', 'research', 'sequential', [], {
    toolUsed: 'analyze_requirements',
  });
  const t2 = makeTask(2, 'SA', 'agent-04', 'Thiết kế kiến trúc & đọc metadata workspace', 'blueprint', 'parallel', [t1.id], {
    toolUsed: 'read_workspace_metadata',
  });
  const t3 = makeTask(3, 'SEC', 'agent-09', 'Rà soát ranh giới quyền hạn & hành động rủi ro', 'blueprint', 'parallel', [t1.id], {
    toolUsed: 'verify_permission_boundaries',
  });
  const t4 = makeTask(
    4,
    'FE',
    'agent-06',
    mode === 'sandbox_app' ? 'Sinh ứng dụng mẫu trong sandbox cô lập' : 'Tạo artifact kỹ thuật & diff review trong sandbox',
    'build',
    'sequential',
    [t2.id, t3.id],
    { toolUsed: 'write_sandbox_file' }
  );
  const t5 = makeTask(5, 'QA', 'agent-10', 'Chạy kiểm thử tự động thật (node --test)', 'test', 'sequential', [t4.id], {
    toolUsed: 'run_isolated_tests',
  });
  const t6 = makeTask(6, 'DOC', 'agent-15', 'Tạo báo cáo review & đóng gói bằng chứng SHA-256', 'docs', 'sequential', [t5.id], {
    toolUsed: 'generate_markdown_artifact',
  });

  const tasks: OrchestratorTask[] = [t1, t2, t3, t4, t5, t6];

  if (riskFlags.length > 0) {
    tasks.push(
      makeTask(
        7,
        'REL',
        'agent-17',
        `Owner Checkpoint: phê duyệt hành động rủi ro (${riskFlags.join(', ')})`,
        'owner_gate',
        'sequential',
        [t6.id],
        {
          requiresOwnerApproval: true,
          ownerApprovalReasonVi: `Phát hiện từ khóa rủi ro cao (${riskFlags.join(', ')}). Hệ thống chặn tự động và yêu cầu Owner xác nhận trước khi bàn giao.`,
          toolUsed: 'prepare_release_checklist',
        }
      )
    );
  }

  const dagCheck = topologicalSortTasks(tasks);
  if (!dagCheck.ok) {
    throw new Error(dagCheck.errorVi || 'INVALID_DAG');
  }

  const cost: OrchestratorCostSnapshot = {
    tokensUsed: 0,
    tokenBudget: params.tokenBudget ?? 80_000,
    apiCallsUsed: 0,
    apiCallsLimit: 60,
    estimatedCostUsd: 0,
    quotaExhausted: false,
    quotaReasonVi: null,
    autoUpgradeAllowed: false,
    freeTierPriority: true,
    updatedAt: createdAt,
  };

  const run: OrchestratorRun = {
    id: runId,
    schemaVersion: V39_VERSION,
    projectId,
    idea,
    mode,
    status: 'queued',
    idempotencyKey: idemKey,
    concurrencyLimit: Math.max(1, Math.min(4, params.concurrencyLimit || 2)),
    progressPct: 0,
    blueprint,
    tasks,
    checkpoints: [],
    deadLetters: [],
    logs: [],
    cost,
    blockersVi: riskFlags.length > 0
      ? [`Đang chờ Owner phê duyệt khi đạt cổng REL do cờ rủi ro: ${riskFlags.join(', ')}.`]
      : [],
    previewArtifact: null,
    dnaScoreStatus: 'NOT_EVALUATED_NO_EVIDENCE',
    dnaNoteVi: 'Chưa chấm điểm Signature 95/100 vì chưa hoàn tất đầy đủ bằng chứng kiểm thử sản phẩm & UX.',
    createdBy: params.createdBy,
    createdAt,
    updatedAt: createdAt,
    completedAt: null,
  };

  addCheckpoint(run, 'created', `Khởi tạo Orchestrator Run ${run.id} gồm ${tasks.length} nhiệm vụ DAG.`, null, createdAt);
  appendLog(run, 'info', 'orchestrator', `Đã lập Blueprint "${productName}" và DAG ${tasks.length} nhiệm vụ (không chu trình).`, null, createdAt);
  return run;
}

// --- 4. Durable Job Engine: Claim, Lease, Heartbeat, Retry, Recovery, Control ---

export function isTaskRunnable(run: OrchestratorRun, task: OrchestratorTask, nowMs: number): boolean {
  if (task.status !== 'queued' && task.status !== 'retrying') return false;
  if (task.nextEligibleAt && new Date(task.nextEligibleAt).getTime() > nowMs) return false;
  const byId = new Map(run.tasks.map((t) => [t.id, t]));
  return task.dependencies.every((depId) => byId.get(depId)?.status === 'completed');
}

export interface GlobalQuotaSnapshot {
  totalTokensUsed: number;
  globalTokenBudget: number;
  globalApiCallsUsed: number;
  globalApiCallsLimit: number;
}

export function claimNextRunnableTask(params: {
  run: OrchestratorRun;
  workerId: string;
  leaseMs?: number;
  now?: Date;
  taskId?: string;
  globalQuota?: GlobalQuotaSnapshot;
}): { claimed: boolean; task: OrchestratorTask | null; reasonVi: string | null } {
  const { run, workerId } = params;
  const now = params.now || new Date();
  const nowMs = now.getTime();
  const iso = now.toISOString();
  const leaseMs = Math.max(1_000, params.leaseMs || 30_000);

  if (run.status === 'paused' || run.status === 'paused_quota' || run.status === 'cancelled' || run.status === 'completed') {
    return { claimed: false, task: null, reasonVi: `Run đang ở trạng thái "${run.status}", không thể claim tác vụ mới.` };
  }

  // Enforce concurrency limit across claimed/running tasks
  const activeCount = run.tasks.filter((t) => t.status === 'claimed' || t.status === 'running').length;
  if (activeCount >= run.concurrencyLimit) {
    return {
      claimed: false,
      task: null,
      reasonVi: `Đã đạt giới hạn đồng thời (${activeCount}/${run.concurrencyLimit}).`,
    };
  }

  const candidate = params.taskId
    ? run.tasks.find((t) => t.id === params.taskId)
    : run.tasks.find((t) => isTaskRunnable(run, t, nowMs));

  if (!candidate) {
    return { claimed: false, task: null, reasonVi: 'Không còn nhiệm vụ nào đủ điều kiện chạy.' };
  }

  if (candidate.status === 'claimed' || candidate.status === 'running') {
    return {
      claimed: false,
      task: null,
      reasonVi: `Nhiệm vụ ${candidate.id} đã được claim bởi worker ${candidate.workerId || 'unknown'} (chống chạy trùng).`,
    };
  }

  if (!isTaskRunnable(run, candidate, nowMs)) {
    return {
      claimed: false,
      task: null,
      reasonVi: `Nhiệm vụ ${candidate.id} chưa hoàn thành dependencies hoặc chưa đến thời điểm retry.`,
    };
  }

  // Owner approval gate blocks automatic execution until approved
  if (candidate.requiresOwnerApproval && !candidate.ownerApprovedAt) {
    candidate.status = 'waiting_owner_approval';
    candidate.updatedAt = iso;
    run.status = 'waiting_owner_approval';
    run.updatedAt = iso;
    const reason = candidate.ownerApprovalReasonVi || 'Bắt buộc Owner phê duyệt trước khi thực thi.';
    if (!run.blockersVi.includes(reason)) run.blockersVi.push(reason);
    addCheckpoint(run, 'owner_gate', `Dừng tại Owner Checkpoint: ${candidate.titleVi}.`, candidate.id, iso);
    appendLog(run, 'warn', 'owner_gate', `Chờ Owner phê duyệt: ${candidate.titleVi}.`, candidate.id, iso);
    return { claimed: false, task: candidate, reasonVi: reason };
  }

  // Enforce global AND per-run free-tier quota caps before claiming
  const gq = params.globalQuota;
  const globalExhausted =
    Boolean(gq) && (gq!.totalTokensUsed >= gq!.globalTokenBudget || gq!.globalApiCallsUsed >= gq!.globalApiCallsLimit);
  if (
    globalExhausted ||
    run.cost.quotaExhausted ||
    run.cost.tokensUsed >= run.cost.tokenBudget ||
    run.cost.apiCallsUsed >= run.cost.apiCallsLimit
  ) {
    run.cost.quotaExhausted = true;
    run.cost.quotaReasonVi = globalExhausted
      ? `Chạm trần ngân sách toàn hệ thống (tokens ${gq!.totalTokensUsed}/${gq!.globalTokenBudget}, calls ${gq!.globalApiCallsUsed}/${gq!.globalApiCallsLimit}). Không tự nâng cấp gói trả phí.`
      : `Chạm ngưỡng quota miễn phí (tokens ${run.cost.tokensUsed}/${run.cost.tokenBudget}, calls ${run.cost.apiCallsUsed}/${run.cost.apiCallsLimit}).`;
    run.status = 'paused_quota';
    run.updatedAt = iso;
    addCheckpoint(run, 'quota_exhausted', run.cost.quotaReasonVi, candidate.id, iso);
    appendLog(run, 'warn', 'cost_control', `Tạm dừng an toàn do hết quota: ${run.cost.quotaReasonVi}`, candidate.id, iso);
    return { claimed: false, task: null, reasonVi: run.cost.quotaReasonVi };
  }

  // Atomic lease assignment
  candidate.status = 'claimed';
  candidate.workerId = workerId;
  candidate.attempts += 1;
  candidate.leaseExpiresAt = new Date(nowMs + leaseMs).toISOString();
  candidate.heartbeatAt = iso;
  candidate.startedAt = candidate.startedAt || iso;
  candidate.updatedAt = iso;
  run.status = 'running';
  run.updatedAt = iso;
  appendLog(run, 'info', workerId, `Đã claim tác vụ ${candidate.agentCode} (${candidate.titleVi}), lần thử ${candidate.attempts}/${candidate.maxAttempts}.`, candidate.id, iso);
  return { claimed: true, task: candidate, reasonVi: null };
}

export function heartbeatTaskLease(params: {
  run: OrchestratorRun;
  taskId: string;
  workerId: string;
  leaseMs?: number;
  now?: Date;
}): { ok: boolean; reasonVi: string | null } {
  const now = params.now || new Date();
  const iso = now.toISOString();
  const task = params.run.tasks.find((t) => t.id === params.taskId);
  if (!task) return { ok: false, reasonVi: 'Không tìm thấy nhiệm vụ.' };
  if (task.workerId !== params.workerId) {
    return { ok: false, reasonVi: 'Lease thuộc về worker khác.' };
  }
  if (task.status !== 'claimed' && task.status !== 'running') {
    return { ok: false, reasonVi: `Trạng thái hiện tại "${task.status}" không hỗ trợ heartbeat.` };
  }
  task.heartbeatAt = iso;
  task.leaseExpiresAt = new Date(now.getTime() + Math.max(1_000, params.leaseMs || 30_000)).toISOString();
  task.status = 'running';
  task.updatedAt = iso;
  params.run.updatedAt = iso;
  return { ok: true, reasonVi: null };
}

export function failOrRetryTask(params: {
  run: OrchestratorRun;
  taskId: string;
  errorMessage: string;
  remediationProposalVi?: string;
  now?: Date;
}): { movedToDeadLetter: boolean; nextEligibleAt: string | null } {
  const now = params.now || new Date();
  const iso = now.toISOString();
  const task = params.run.tasks.find((t) => t.id === params.taskId);
  if (!task) throw new Error('TASK_NOT_FOUND');

  const proposal =
    params.remediationProposalVi ||
    `Kiểm tra nguyên nhân "${params.errorMessage.slice(0, 120)}", xác minh input/dependency và chạy lại khi môi trường ổn định.`;
  task.error = params.errorMessage;
  task.remediationProposalVi = proposal;
  task.workerId = null;
  task.leaseExpiresAt = null;
  task.updatedAt = iso;

  if (task.attempts >= task.maxAttempts) {
    task.status = 'dead_letter';
    const dlqEntry = {
      id: makeId('dlq'),
      taskId: task.id,
      runId: params.run.id,
      projectId: task.projectId,
      attempts: task.attempts,
      lastError: params.errorMessage,
      remediationProposalVi: proposal,
      movedAt: iso,
    };
    params.run.deadLetters = [dlqEntry, ...params.run.deadLetters];
    params.run.status = 'failed';
    params.run.blockersVi = Array.from(new Set([...params.run.blockersVi, `DLQ ${task.agentCode}: ${params.errorMessage}`]));
    addCheckpoint(params.run, 'dead_letter', `Tác vụ ${task.id} chuyển sang Dead-Letter Queue sau ${task.attempts} lần thử.`, task.id, iso);
    appendLog(params.run, 'error', 'dlq', `Chuyển ${task.agentCode} sang Dead-Letter Queue: ${params.errorMessage}`, task.id, iso);
    params.run.updatedAt = iso;
    return { movedToDeadLetter: true, nextEligibleAt: null };
  }

  const delayMs = task.backoffMs * Math.pow(2, Math.max(0, task.attempts - 1));
  const nextAt = new Date(now.getTime() + delayMs).toISOString();
  task.status = 'retrying';
  task.nextEligibleAt = nextAt;
  appendLog(params.run, 'warn', 'retry', `Retry ${task.agentCode} lần ${task.attempts}/${task.maxAttempts} sau ${delayMs}ms: ${params.errorMessage}`, task.id, iso);
  params.run.updatedAt = iso;
  return { movedToDeadLetter: false, nextEligibleAt: nextAt };
}

export function recoverExpiredLeases(params: {
  run: OrchestratorRun;
  now?: Date;
}): { recoveredTaskIds: string[]; deadLetterTaskIds: string[] } {
  const now = params.now || new Date();
  const nowMs = now.getTime();
  const iso = now.toISOString();
  const recoveredTaskIds: string[] = [];
  const deadLetterTaskIds: string[] = [];

  for (const task of params.run.tasks) {
    if ((task.status === 'claimed' || task.status === 'running') && task.leaseExpiresAt) {
      if (new Date(task.leaseExpiresAt).getTime() <= nowMs) {
        const res = failOrRetryTask({
          run: params.run,
          taskId: task.id,
          errorMessage: `Worker lease hết hạn (${task.workerId || 'unknown'}).`,
          remediationProposalVi: 'Khôi phục tự động sau khi worker mất kết nối hoặc quá thời gian xử lý.',
          now,
        });
        if (res.movedToDeadLetter) {
          deadLetterTaskIds.push(task.id);
        } else {
          // Make immediately eligible on manual recovery
          task.nextEligibleAt = iso;
          task.status = 'queued';
          recoveredTaskIds.push(task.id);
        }
      }
    }
  }

  if (recoveredTaskIds.length > 0 && params.run.status === 'running') {
    params.run.status = 'queued';
    addCheckpoint(params.run, 'recovered', `Đã khôi phục ${recoveredTaskIds.length} tác vụ hết hạn lease.`, null, iso);
    appendLog(params.run, 'info', 'recovery', `Khôi phục thành công ${recoveredTaskIds.length} tác vụ bị treo.`, null, iso);
  }
  params.run.updatedAt = iso;
  return { recoveredTaskIds, deadLetterTaskIds };
}

export function rollbackOrchestratorRunToCheckpoint(params: {
  run: OrchestratorRun;
  checkpointId?: string;
  actor: string;
  now?: Date;
}): OrchestratorRun {
  const now = params.now || new Date();
  const iso = now.toISOString();
  const { run, actor } = params;

  const targetCp = params.checkpointId
    ? run.checkpoints.find((c) => c.id === params.checkpointId)
    : run.checkpoints.find((c) => c.reason === 'created' || c.reason === 'paused' || c.reason === 'task_completed');

  if (!targetCp) {
    throw new Error('Không tìm thấy checkpoint hợp lệ để rollback.');
  }

  const keepCompleted = new Set(targetCp.completedTaskIds);
  let rolledBackCount = 0;
  let buildRolledBack = false;

  for (const t of run.tasks) {
    if (!keepCompleted.has(t.id) && (t.status !== 'queued' || t.attempts > 0 || t.evidence.length > 0)) {
      t.status = 'queued';
      t.attempts = 0;
      t.workerId = null;
      t.leaseExpiresAt = null;
      t.heartbeatAt = null;
      t.nextEligibleAt = null;
      t.error = null;
      t.remediationProposalVi = null;
      t.output = null;
      t.evidence = [];
      t.startedAt = null;
      t.completedAt = null;
      t.updatedAt = iso;
      rolledBackCount += 1;
      if (t.phase === 'build') buildRolledBack = true;
    }
  }

  if (buildRolledBack) {
    run.previewArtifact = null;
    try {
      const sandboxDir = resolveSandboxDir(run.id);
      if (fs.existsSync(sandboxDir)) {
        fs.rmSync(sandboxDir, { recursive: true, force: true });
      }
    } catch {
      // Safe best-effort cleanup strictly inside sandbox dir
    }
  }

  run.completedAt = null;
  run.dnaScoreStatus = keepCompleted.size > 0 ? 'PARTIAL_EVIDENCE' : 'NOT_EVALUATED_NO_EVIDENCE';
  run.dnaNoteVi =
    keepCompleted.size > 0
      ? 'Đã rollback về checkpoint an toàn; giữ nguyên bằng chứng của các tác vụ trước mốc rollback.'
      : 'Đã rollback về trạng thái khởi tạo an toàn; chưa có bằng chứng kiểm thử mới.';
  run.status = 'paused';
  recalculateProgress(run);
  run.updatedAt = iso;
  addCheckpoint(
    run,
    'rolled_back',
    `Rollback bởi ${actor} về checkpoint "${targetCp.id}" (đưa ${rolledBackCount} tác vụ về hàng đợi, không chạm production).`,
    null,
    iso
  );
  appendLog(
    run,
    'warn',
    actor,
    `Đã rollback an toàn về checkpoint ${targetCp.id} (${rolledBackCount} tác vụ reset, sandbox cleanup=${buildRolledBack}).`,
    null,
    iso
  );
  return run;
}

export function controlOrchestratorRun(params: {
  run: OrchestratorRun;
  action: 'pause' | 'resume' | 'cancel' | 'recover' | 'rollback' | 'simulate_quota_pause' | 'restore_quota';
  actor: string;
  checkpointId?: string;
  now?: Date;
}): OrchestratorRun {
  const now = params.now || new Date();
  const iso = now.toISOString();
  const { run, action, actor } = params;

  if (action === 'pause') {
    if (run.status === 'completed' || run.status === 'cancelled') {
      throw new Error(`Không thể tạm dừng run đang ở trạng thái "${run.status}".`);
    }
    run.status = 'paused';
    addCheckpoint(run, 'paused', `Tạm dừng bởi ${actor}.`, null, iso);
    appendLog(run, 'warn', actor, 'Đã tạm dừng Orchestrator Run và lưu checkpoint.', null, iso);
  } else if (action === 'resume') {
    if (run.status === 'cancelled' || run.status === 'completed') {
      throw new Error(`Không thể tiếp tục run đang ở trạng thái "${run.status}".`);
    }
    if (run.cost.quotaExhausted) {
      throw new Error('Quota đang chạm trần. Cần khôi phục quota hoặc nâng ngân sách thủ công trước khi tiếp tục.');
    }
    const waiting = run.tasks.find((t) => t.status === 'waiting_owner_approval');
    run.status = waiting ? 'waiting_owner_approval' : 'queued';
    appendLog(run, 'info', actor, `Tiếp tục Orchestrator Run (trạng thái: ${run.status}).`, null, iso);
  } else if (action === 'cancel') {
    run.status = 'cancelled';
    for (const t of run.tasks) {
      if (t.status === 'queued' || t.status === 'claimed' || t.status === 'running' || t.status === 'retrying' || t.status === 'waiting_owner_approval') {
        t.status = 'cancelled';
        t.workerId = null;
        t.leaseExpiresAt = null;
        t.updatedAt = iso;
      }
    }
    addCheckpoint(run, 'cancelled', `Hủy an toàn bởi ${actor}.`, null, iso);
    appendLog(run, 'warn', actor, 'Đã hủy an toàn toàn bộ tác vụ chưa hoàn thành.', null, iso);
  } else if (action === 'recover') {
    recoverExpiredLeases({ run, now });
  } else if (action === 'rollback') {
    rollbackOrchestratorRunToCheckpoint({ run, checkpointId: params.checkpointId, actor, now });
  } else if (action === 'simulate_quota_pause') {
    run.cost.quotaExhausted = true;
    run.cost.quotaReasonVi = `Đã tạm dừng an toàn do mô phỏng chạm ngưỡng quota miễn phí bởi ${actor}. Không tự nâng cấp gói trả phí.`;
    run.cost.updatedAt = iso;
    run.status = 'paused_quota';
    addCheckpoint(run, 'quota_exhausted', run.cost.quotaReasonVi, null, iso);
    appendLog(run, 'warn', 'cost_control', run.cost.quotaReasonVi, null, iso);
  } else if (action === 'restore_quota') {
    run.cost.quotaExhausted = false;
    run.cost.quotaReasonVi = null;
    run.cost.tokenBudget = Math.max(run.cost.tokenBudget, run.cost.tokensUsed + 40_000);
    run.cost.apiCallsLimit = Math.max(run.cost.apiCallsLimit, run.cost.apiCallsUsed + 40);
    run.cost.updatedAt = iso;
    if (run.status === 'paused_quota') run.status = 'queued';
    appendLog(run, 'info', actor, 'Đã khôi phục hạn mức miễn phí — có thể tiếp tục từ checkpoint gần nhất.', null, iso);
  }

  run.updatedAt = iso;
  return run;
}

export function approveOrchestratorCheckpoint(params: {
  run: OrchestratorRun;
  taskId?: string;
  actor: string;
  role: string;
  now?: Date;
}): OrchestratorRun {
  if (params.role !== 'owner') {
    const err = new Error('Chỉ vai trò Owner mới có quyền phê duyệt Owner Checkpoint.') as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }
  const iso = nowIso(params.now);
  const targets = params.taskId
    ? params.run.tasks.filter((t) => t.id === params.taskId)
    : params.run.tasks.filter((t) => t.status === 'waiting_owner_approval' || t.requiresOwnerApproval);

  if (targets.length === 0) {
    throw new Error('Không có Owner Checkpoint nào cần phê duyệt.');
  }

  for (const t of targets) {
    t.ownerApprovedBy = params.actor;
    t.ownerApprovedAt = iso;
    if (t.status === 'waiting_owner_approval') t.status = 'queued';
    t.updatedAt = iso;
  }
  params.run.blockersVi = params.run.blockersVi.filter((b) => !b.includes('Owner phê duyệt'));
  params.run.status = 'queued';
  params.run.updatedAt = iso;
  addCheckpoint(params.run, 'owner_gate', `Owner ${params.actor} đã phê duyệt ${targets.length} cổng kiểm soát.`, targets[0].id, iso);
  appendLog(params.run, 'success', 'owner', `Owner ${params.actor} đã phê duyệt cổng ${targets.map((t) => t.agentCode).join(', ')}.`, targets[0].id, iso);
  return params.run;
}

// --- 5. Real Isolated Step Executor (No Fake Execution!) ---

function buildSampleAppFiles(idea: string, productName: string): {
  indexHtml: string;
  appLogicJs: string;
  testFileJs: string;
} {
  const safeTitle = productName
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const safeIdea = idea
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const appLogicJs = `export function calculateSummary(items) {
  const list = Array.isArray(items) ? items : [];
  const total = list.length;
  const done = list.filter((i) => i && i.done).length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, remaining: total - done, pct };
}

export function createItem(title, id = 1) {
  const clean = String(title || '').trim();
  if (!clean) throw new Error('EMPTY_TITLE');
  return { id, title: clean, done: false };
}
`;

  const testFileJs = `import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSummary, createItem } from './appLogic.mjs';

test('Sandbox sample app creates valid item and computes summary', () => {
  const item1 = createItem(${JSON.stringify(productName)}, 1);
  const item2 = { ...createItem('Kiểm thử luồng chính', 2), done: true };
  assert.equal(item1.done, false);
  const summary = calculateSummary([item1, item2]);
  assert.equal(summary.total, 2);
  assert.equal(summary.done, 1);
  assert.equal(summary.remaining, 1);
  assert.equal(summary.pct, 50);
  assert.throws(() => createItem('   '), /EMPTY_TITLE/);
});
`;

  const indexHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; padding: 24px; }
    .shell { max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    h1 { margin: 0 0 6px; font-size: 20px; font-weight: 600; }
    p.sub { margin: 0 0 20px; font-size: 13px; color: #475569; line-height: 1.5; }
    .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
    .metric { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; background: #f8fafc; }
    .metric .label { font-size: 11px; color: #64748b; }
    .metric .val { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 4px; }
    ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
    li { display: flex; justify-content: space-between; align-items: center; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 13px; }
    .note { margin-top: 16px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; }
  </style>
</head>
<body>
  <main class="shell">
    <h1>${safeTitle}</h1>
    <p class="sub">Ứng dụng mẫu được sinh trong sandbox cô lập từ ý tưởng: ${safeIdea}</p>
    <section class="metrics">
      <div class="metric"><div class="label">Phiên bản</div><div class="val">V3.9.2</div></div>
      <div class="metric"><div class="label">Trạng thái</div><div class="val">Sandbox</div></div>
      <div class="metric"><div class="label">Kiểm thử thật</div><div class="val">node --test</div></div>
    </section>
    <ul>
      <li><span>01. Khởi tạo Blueprint &amp; ranh giới dữ liệu</span><span>Hoàn tất</span></li>
      <li><span>02. Sinh mô-đun logic độc lập (appLogic.mjs)</span><span>Hoàn tất</span></li>
      <li><span>03. Chạy kiểm thử tự động trong sandbox cô lập</span><span>Đã xác minh</span></li>
    </ul>
    <p class="note">Preview tĩnh an toàn (sandbox iframe). Không kết nối dữ liệu production, không gọi thanh toán thật.</p>
  </main>
</body>
</html>`;

  return { indexHtml, appLogicJs, testFileJs };
}

export async function executeNextOrchestratorStep(params: {
  run: OrchestratorRun;
  workerId?: string;
  repoRoot?: string;
  now?: Date;
  globalQuota?: GlobalQuotaSnapshot;
}): Promise<{
  task: OrchestratorTask | null;
  blockedReasonVi: string | null;
  runCompleted: boolean;
}> {
  const workerId = params.workerId || 'tth-local-worker-1';
  const repoRoot = params.repoRoot || process.cwd();
  const now = params.now || new Date();
  const iso = now.toISOString();
  const { run } = params;

  const claim = claimNextRunnableTask({ run, workerId, leaseMs: 30_000, now, globalQuota: params.globalQuota });
  if (!claim.claimed || !claim.task) {
    const allDone = run.tasks.length > 0 && run.tasks.every((t) => t.status === 'completed');
    if (allDone && run.status !== 'completed') {
      run.status = 'completed';
      run.completedAt = iso;
      recalculateProgress(run);
      addCheckpoint(run, 'completed', 'Hoàn tất toàn bộ DAG có bằng chứng kiểm thử thật.', null, iso);
      appendLog(run, 'success', 'orchestrator', 'Hoàn tất toàn bộ tác vụ trong run.', null, iso);
    }
    return { task: claim.task, blockedReasonVi: claim.reasonVi, runCompleted: allDone };
  }

  const task = claim.task;
  // Enforce agent tool permission before executing anything
  if (task.toolUsed) {
    const perm = assertAgentToolPermission(task.agentId, task.toolUsed);
    if (!perm.allowed) {
      failOrRetryTask({
        run,
        taskId: task.id,
        errorMessage: perm.reasonVi || 'PERMISSION_DENIED',
        remediationProposalVi: 'Giữ nguyên quyền hạn tối thiểu và điều chỉnh phân công tác nhân hợp lệ.',
        now,
      });
      return { task, blockedReasonVi: perm.reasonVi, runCompleted: false };
    }
  }

  task.status = 'running';
  task.heartbeatAt = iso;
  task.updatedAt = iso;

  const sandboxDir = resolveSandboxDir(run.id);
  fs.mkdirSync(sandboxDir, { recursive: true });
  const evidence: OrchestratorEvidenceItem[] = [];
  let output: Record<string, unknown> = {};
  let tokensUsed = 0;

  try {
    if (task.phase === 'research') {
      const riskFlags = detectIdeaRiskFlags(run.idea);
      output = {
        productName: run.blueprint.productName,
        projectId: run.projectId,
        mode: run.mode,
        riskFlags,
        constraints: ['free_tier_priority', 'no_prod_mutation', 'owner_gate_for_high_risk'],
      };
      const digest = sha256(JSON.stringify(output));
      evidence.push({
        id: makeId('ev'),
        kind: 'blueprint',
        labelVi: 'Phân tích yêu cầu & cờ rủi ro',
        value: `riskFlags=${riskFlags.length ? riskFlags.join(',') : 'none'}`,
        verifiedAt: iso,
        sha256: digest,
      });
      tokensUsed = 950;
    } else if (task.phase === 'blueprint' && task.agentCode === 'SA') {
      const pkgRaw = fs.readFileSync(path.resolve(repoRoot, 'package.json'), 'utf8');
      const pkg = JSON.parse(pkgRaw) as { name?: string; version?: string; dependencies?: Record<string, string> };
      const wikiExists = fs.existsSync(path.resolve(repoRoot, 'src/wikiData.ts'));
      const dnaExists = fs.existsSync(path.resolve(repoRoot, 'productDnaEngine.ts'));
      output = {
        repoPackageName: pkg.name || 'unknown',
        repoVersion: pkg.version || 'unknown',
        dependencyCount: Object.keys(pkg.dependencies || {}).length,
        hasWikiModule: wikiExists,
        hasProductDnaEngine: dnaExists,
        architectureDecision: 'Reuse existing Express/Vite/Supabase primary & Neon LAB isolated stack.',
      };
      evidence.push({
        id: makeId('ev'),
        kind: 'file_read',
        labelVi: 'Đọc thật package.json & kiểm tra mô-đun',
        value: `version=${pkg.version || 'unknown'}, deps=${Object.keys(pkg.dependencies || {}).length}, wiki=${wikiExists}, dna=${dnaExists}`,
        verifiedAt: iso,
        sha256: sha256(pkgRaw),
      });
      tokensUsed = 1_200;
    } else if (task.phase === 'blueprint' && task.agentCode === 'SEC') {
      const forbiddenCheck = assertAgentToolPermission(task.agentId, 'production_deploy');
      const contractsCount = buildAgentContractsV39().length;
      output = {
        totalAgentContracts: contractsCount,
        forbiddenAutoDeployBlocked: !forbiddenCheck.allowed,
        crossProjectIsolated: true,
        sandboxRoot: SANDBOX_ROOT,
      };
      evidence.push({
        id: makeId('ev'),
        kind: 'adapter_probe',
        labelVi: 'Xác minh ranh giới quyền hạn & chặn tự động deploy prod',
        value: `contracts=${contractsCount}, prodDeployBlocked=${!forbiddenCheck.allowed}`,
        verifiedAt: iso,
        sha256: sha256(JSON.stringify(output)),
      });
      tokensUsed = 700;
    } else if (task.phase === 'build') {
      if (run.mode === 'sandbox_app') {
        const files = buildSampleAppFiles(run.idea, run.blueprint.productName);
        const pHtml = path.join(sandboxDir, 'index.html');
        const pLogic = path.join(sandboxDir, 'appLogic.mjs');
        const pTest = path.join(sandboxDir, 'app.test.mjs');
        fs.writeFileSync(pHtml, files.indexHtml, 'utf8');
        fs.writeFileSync(pLogic, files.appLogicJs, 'utf8');
        fs.writeFileSync(pTest, files.testFileJs, 'utf8');
        run.previewArtifact = {
          artifactId: makeId('art'),
          titleVi: `Preview sandbox: ${run.blueprint.productName}`,
          sandboxDirName: path.basename(sandboxDir),
          files: [
            { relativePath: 'index.html', bytes: Buffer.byteLength(files.indexHtml, 'utf8'), sha256: sha256(files.indexHtml) },
            { relativePath: 'appLogic.mjs', bytes: Buffer.byteLength(files.appLogicJs, 'utf8'), sha256: sha256(files.appLogicJs) },
            { relativePath: 'app.test.mjs', bytes: Buffer.byteLength(files.testFileJs, 'utf8'), sha256: sha256(files.testFileJs) },
          ],
          previewHtml: files.indexHtml,
          diffSummary: 'Generated 3 isolated sandbox files (index.html, appLogic.mjs, app.test.mjs). Zero repository files modified.',
          testCommand: 'node --test app.test.mjs',
          testPassed: false,
          testExitCode: null,
          testOutputSnippet: '',
          generatedAt: iso,
        };
        output = { sandboxFiles: run.previewArtifact.files.map((f) => f.relativePath) };
        evidence.push({
          id: makeId('ev'),
          kind: 'file_write_sandbox',
          labelVi: 'Ghi ứng dụng mẫu trong sandbox cô lập',
          value: `3 file tại ${path.basename(sandboxDir)}`,
          verifiedAt: iso,
          sha256: sha256(files.appLogicJs + files.indexHtml),
        });
      } else {
        // Customer Zero TIM001 or autonomous_safe: generate verifiable patch/spec + isolated real node --test
        const dnaRaw = fs.existsSync(path.resolve(repoRoot, 'productDnaEngine.ts'))
          ? fs.readFileSync(path.resolve(repoRoot, 'productDnaEngine.ts'), 'utf8')
          : '';
        const targetScoreMatch = dnaRaw.match(/PRODUCT_DNA_TARGET_SCORE\s*=\s*(\d+)/);
        const extractedTarget = targetScoreMatch ? Number(targetScoreMatch[1]) : null;
        const planPatch = [
          `--- a/TIM001_REVIEW_PLAN.md`,
          `+++ b/TIM001_REVIEW_PLAN.md`,
          `@@ -0,0 +1,8 @@`,
          `+# Review Change Plan — ${run.projectId}`,
          `+- Idea: ${run.idea}`,
          `+- Mode: ${run.mode}`,
          `+- Product DNA targetScore extracted from source: ${extractedTarget ?? 'UNKNOWN'}`,
          `+- Production mutation: NONE (isolated sandbox only)`,
          `+- Timestamp: ${iso}`,
          `+- Required gate: Owner review before any production merge/deploy`,
          `+- Verification test: verify_artifact.test.mjs`,
        ].join('\n');

        const verifyTestJs = `import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Customer Zero artifact exists and keeps production untouched', () => {
  const patchPath = path.resolve(import.meta.dirname, 'review_patch.diff');
  const content = fs.readFileSync(patchPath, 'utf8');
  assert.match(content, /Production mutation: NONE/);
  assert.match(content, /${run.projectId.replace(/[^a-zA-Z0-9_-]/g, '')}/);
});
`;
        const pDiff = path.join(sandboxDir, 'review_patch.diff');
        const pTest = path.join(sandboxDir, 'verify_artifact.test.mjs');
        fs.writeFileSync(pDiff, planPatch, 'utf8');
        fs.writeFileSync(pTest, verifyTestJs, 'utf8');

        run.previewArtifact = {
          artifactId: makeId('art'),
          titleVi: `Gói review cô lập: ${run.projectId}`,
          sandboxDirName: path.basename(sandboxDir),
          files: [
            { relativePath: 'review_patch.diff', bytes: Buffer.byteLength(planPatch, 'utf8'), sha256: sha256(planPatch) },
            { relativePath: 'verify_artifact.test.mjs', bytes: Buffer.byteLength(verifyTestJs, 'utf8'), sha256: sha256(verifyTestJs) },
          ],
          previewHtml: null,
          diffSummary: planPatch,
          testCommand: 'node --test verify_artifact.test.mjs',
          testPassed: false,
          testExitCode: null,
          testOutputSnippet: '',
          generatedAt: iso,
        };
        output = {
          extractedDnaTargetScore: extractedTarget,
          patchFile: 'review_patch.diff',
          testFile: 'verify_artifact.test.mjs',
        };
        evidence.push({
          id: makeId('ev'),
          kind: 'review_diff',
          labelVi: 'Tạo diff/kế hoạch kiểm chứng trong sandbox (không sửa repo thật)',
          value: `extractedTargetScore=${extractedTarget ?? 'UNKNOWN'}`,
          verifiedAt: iso,
          sha256: sha256(planPatch),
        });
      }
      tokensUsed = 1_800;
    } else if (task.phase === 'test') {
      const testFileName = run.mode === 'sandbox_app' ? 'app.test.mjs' : 'verify_artifact.test.mjs';
      const testFilePath = path.resolve(sandboxDir, testFileName);
      if (!testFilePath.startsWith(sandboxDir + path.sep) || !fs.existsSync(testFilePath)) {
        throw new Error(`Không tìm thấy file kiểm thử trong sandbox: ${testFileName}`);
      }
      const { stdout, stderr } = await execFileAsync(process.execPath, ['--test', testFilePath], {
        cwd: sandboxDir,
        timeout: 15_000,
      });
      const combined = `${stdout}\n${stderr}`.trim().slice(0, 2000);
      if (run.previewArtifact) {
        run.previewArtifact.testPassed = true;
        run.previewArtifact.testExitCode = 0;
        run.previewArtifact.testOutputSnippet = combined;
      }
      output = {
        command: `node --test ${testFileName}`,
        exitCode: 0,
        passed: true,
        outputSnippet: combined,
      };
      evidence.push({
        id: makeId('ev'),
        kind: 'test_output',
        labelVi: `Chạy thật node --test ${testFileName} (exit 0)`,
        value: combined.split('\n').slice(-4).join(' | '),
        verifiedAt: iso,
        sha256: sha256(combined),
      });
      tokensUsed = 900;
    } else if (task.phase === 'docs') {
      const reportMd = [
        `# TIM TECH HUB V3.9.2 — Execution Evidence Report`,
        ``,
        `- **Run ID:** ${run.id}`,
        `- **Project:** ${run.projectId}`,
        `- **Mode:** ${run.mode}`,
        `- **Idea:** ${run.idea}`,
        `- **Generated At:** ${iso}`,
        `- **Production Mutated:** NO (isolated sandbox only)`,
        `- **Signature 95/100:** ${run.dnaScoreStatus} (honest scoring — no fabricated scores)`,
        ``,
        `## Completed Tasks`,
        ...run.tasks
          .filter((t) => t.status === 'completed')
          .map((t) => `- [${t.agentCode}] ${t.titleVi} (attempts=${t.attempts}, evidence=${t.evidence.length})`),
      ].join('\n');
      const pReport = path.join(sandboxDir, 'EVIDENCE_REPORT.md');
      fs.writeFileSync(pReport, reportMd, 'utf8');
      const digest = sha256(reportMd);
      if (run.previewArtifact) {
        run.previewArtifact.files.push({
          relativePath: 'EVIDENCE_REPORT.md',
          bytes: Buffer.byteLength(reportMd, 'utf8'),
          sha256: digest,
        });
      }
      output = { reportFile: 'EVIDENCE_REPORT.md', sha256: digest };
      evidence.push({
        id: makeId('ev'),
        kind: 'hash_digest',
        labelVi: 'Xuất EVIDENCE_REPORT.md kèm mã băm SHA-256',
        value: digest.slice(0, 16),
        verifiedAt: iso,
        sha256: digest,
      });
      tokensUsed = 650;
    } else if (task.phase === 'owner_gate') {
      output = {
        approvedBy: task.ownerApprovedBy,
        approvedAt: task.ownerApprovedAt,
        riskFlagsAcknowledged: run.blueprint.riskFlags,
        noteVi: 'Đã được Owner xác nhận. Không tự động deploy production trong sandbox.',
      };
      evidence.push({
        id: makeId('ev'),
        kind: 'blueprint',
        labelVi: 'Xác nhận Owner Checkpoint',
        value: `approvedBy=${task.ownerApprovedBy}`,
        verifiedAt: iso,
        sha256: sha256(JSON.stringify(output)),
      });
      tokensUsed = 200;
    }

    task.output = output;
    task.evidence = evidence;
    task.tokensUsed += tokensUsed;
    task.status = 'completed';
    task.workerId = null;
    task.leaseExpiresAt = null;
    task.completedAt = iso;
    task.updatedAt = iso;

    run.cost.tokensUsed += tokensUsed;
    run.cost.apiCallsUsed += 1;
    run.cost.updatedAt = iso;
    run.updatedAt = iso;

    recalculateProgress(run);
    addCheckpoint(run, 'task_completed', `Hoàn tất ${task.agentCode}: ${task.titleVi}`, task.id, iso);
    appendLog(run, 'success', task.agentCode, `Hoàn tất "${task.titleVi}" kèm ${evidence.length} bằng chứng đã xác minh.`, task.id, iso);

    const allDone = run.tasks.every((t) => t.status === 'completed');
    if (allDone) {
      run.status = 'completed';
      run.completedAt = iso;
      run.dnaScoreStatus = 'PARTIAL_EVIDENCE';
      run.dnaNoteVi = 'Đã có bằng chứng chạy kiểm thử kỹ thuật thật trong sandbox; cần thêm kiểm thử UX/Playwright/bảo mật live để chấm điểm Signature 95/100.';
      addCheckpoint(run, 'completed', `Hoàn tất toàn bộ ${run.tasks.length} nhiệm vụ DAG.`, null, iso);
      appendLog(run, 'success', 'orchestrator', 'Hoàn tất run. Sẵn sàng Owner review kết quả & bằng chứng.', null, iso);
    } else {
      run.status = 'queued';
    }

    return { task, blockedReasonVi: null, runCompleted: allDone };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'EXECUTION_ERROR';
    failOrRetryTask({
      run,
      taskId: task.id,
      errorMessage: msg,
      remediationProposalVi: 'Kiểm tra log thực thi thật trong sandbox và chạy lại khi nguyên nhân đã được khắc phục.',
      now,
    });
    return { task, blockedReasonVi: msg, runCompleted: false };
  }
}

export async function runFullOrchestratorPipeline(params: {
  run: OrchestratorRun;
  maxSteps?: number;
  repoRoot?: string;
  now?: Date;
  globalQuota?: GlobalQuotaSnapshot;
}): Promise<OrchestratorRun> {
  const maxSteps = Math.max(1, Math.min(20, params.maxSteps || 12));
  const initialTokens = params.run.cost.tokensUsed;
  const initialCalls = params.run.cost.apiCallsUsed;
  for (let i = 0; i < maxSteps; i++) {
    const dynamicGlobal = params.globalQuota
      ? {
          totalTokensUsed: params.globalQuota.totalTokensUsed + (params.run.cost.tokensUsed - initialTokens),
          globalTokenBudget: params.globalQuota.globalTokenBudget,
          globalApiCallsUsed: params.globalQuota.globalApiCallsUsed + (params.run.cost.apiCallsUsed - initialCalls),
          globalApiCallsLimit: params.globalQuota.globalApiCallsLimit,
        }
      : undefined;
    const step = await executeNextOrchestratorStep({
      run: params.run,
      workerId: 'tth-local-worker-1',
      repoRoot: params.repoRoot,
      now: params.now,
      globalQuota: dynamicGlobal,
    });
    if (step.runCompleted || step.blockedReasonVi || params.run.status === 'waiting_owner_approval' || params.run.status === 'paused_quota' || params.run.status === 'failed') {
      break;
    }
  }
  return params.run;
}

export function buildOrchestratorPortfolioSummary(store: HubStore) {
  const state = store.orchestratorState || createDefaultOrchestratorState();
  const runs = state.runs || [];
  const activeRuns = runs.filter((r) => r.status === 'running' || r.status === 'queued').length;
  const waitingOwnerRuns = runs.filter((r) => r.status === 'waiting_owner_approval').length;
  const completedRuns = runs.filter((r) => r.status === 'completed').length;
  const latestRun = runs[0] || null;
  return {
    schemaVersion: V39_VERSION,
    totalRuns: runs.length,
    activeRuns,
    waitingOwnerRuns,
    completedRuns,
    deadLetterCount: runs.reduce((acc, r) => acc + r.deadLetters.length, 0),
    latestRunId: latestRun?.id || null,
    latestProgressPct: latestRun?.progressPct ?? 0,
    latestStatus: latestRun?.status || null,
    totalTokensUsed: state.totalTokensUsed,
    globalTokenBudget: state.globalTokenBudget,
  };
}
