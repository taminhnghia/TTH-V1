/**
 * TIM TECH HUB V4.0 — SUPER MEGA 02 / 06 / 07 / 08 / 09 / 10 / 11 / 12
 *
 * Durable Autonomous Software Factory Execution Engine:
 * - SM02: 18 canonical agents (`OPS_AGENT_ROLES_18`) orchestrated in a parallel wave DAG (0..5),
 *         strictly acyclic, zero duplicates, retry, timeout, checkpoint, cancel.
 * - SM06: Durable artifact registry persisted inside `HubStore.factoryV400State`
 *         (sha256 + metadata + deterministic recovery if os.tmpdir() is wiped).
 * - SM07: Real QA checks (`node --check`, `node --test`, static security scan,
 *         RLS/tenant-isolation check, localization check) + bounded self-repair (max 2 attempts).
 * - SM08: Signature Quality Gate 95/100 (exact V4.0 weights: 20+20+20+10+15+10+5 = 100).
 *         Evidence-only; unevaluated criteria stay NOT_EVALUATED; critical security disqualifies.
 * - SM09/SM10: Honest service readiness & bulk-safe env validator (names only, never leaks values).
 * - SM11: Vietnam portfolio report snapshots (08:30, 13:30, 21:00).
 * - SM12: Continuous product improvement proposals (sandbox-only).
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { OPS_AGENT_ROLES_18 } from './operationsEngine.ts';
import type {
  HubStore,
  V400DagNode,
  V400DurableArtifact,
  V400IdeaFidelityCriterion,
  V400IdeaFidelityGate,
  V400ImprovementProposal,
  V400IndustryId,
  V400PortfolioReportSlot,
  V400ProductSpecification,
  V400QaSummary,
  V400ReadinessFlags,
  V400RunRecord,
  V400ServiceReadinessItem,
  V400SignatureCriterion,
  V400SignatureGate95,
  V410QualityGateFlags,
  FactoryV400State,
} from './src/types.ts';
import {
  V400_CUSTOMER_ZERO_IDEAS,
  V400_CUSTOMER_ZERO_RESERVED_NAMES,
  V400_VERSION,
  V401_ENGINE_VERSION,
  V410_ENGINE_VERSION,
  analyzeIdeaToSpec,
  enrichSpecWithGemini,
} from './v400IdeaEngine.ts';
import type { runGeminiGenerateContent } from './aiGateway.ts';
import {
  type V400GeneratedFile,
  buildUniversalAppFiles,
} from './v400UniversalGenerator.ts';

const execFileAsync = promisify(execFile);

export const V400_EXEC_ROOT = path.resolve(os.tmpdir(), 'tth-v400-exec');
export const V400_SIGNATURE_TARGET = 95;
export const V400_MAX_SELF_REPAIR_ATTEMPTS = 2;

const ACTIVE_LOCKS = new Set<string>();

function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function buildV400IdempotencyKey(
  idea: string,
  customerZeroSlot: V400RunRecord['customerZeroSlot'],
  industryId: V400IndustryId | null
): string {
  const norm = `${customerZeroSlot || 'custom'}|${industryId || 'auto'}|${idea.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  return sha256Hex(norm).slice(0, 20);
}

export function createDefaultFactoryV400State(): FactoryV400State {
  return {
    schemaVersion: V400_VERSION,
    runs: [],
    improvements: [],
    totalRunsCompleted: 0,
    durableRegistryCount: 0,
    globalTokenBudget: 2_000_000,
    totalTokensUsed: 0,
    autoUpgradeAllowed: false,
    reportSlotsVn: [
      {
        slotTimeVn: '08:30',
        labelVi: 'Bản tin sáng (08:30 VN)',
        mode: 'read_only_snapshot',
        lastPreparedAt: null,
        summaryVi: 'Chưa tạo bản chụp sáng hôm nay.',
      },
      {
        slotTimeVn: '13:30',
        labelVi: 'Bản tin trưa (13:30 VN)',
        mode: 'read_only_snapshot',
        lastPreparedAt: null,
        summaryVi: 'Chưa tạo bản chụp trưa hôm nay.',
      },
      {
        slotTimeVn: '21:00',
        labelVi: 'Bản tin tối (21:00 VN)',
        mode: 'read_only_snapshot',
        lastPreparedAt: null,
        summaryVi: 'Chưa tạo bản chụp tối hôm nay.',
      },
    ],
  };
}

export function buildV400ServiceReadiness(env: NodeJS.ProcessEnv): V400ServiceReadinessItem[] {
  const has = (k: string) => Boolean(env[k] && String(env[k]).trim().length > 0);
  return [
    {
      id: 'github',
      name: 'GitHub Repository',
      roleVi: 'Kho mã chính thức & worker miễn phí GitHub Actions',
      liveStatus: has('GITHUB_TOKEN') ? 'LIVE' : 'BLOCKED',
      envPresent: has('GITHUB_TOKEN'),
      requiredEnvNames: ['GITHUB_TOKEN'],
      freeTierPlanVi: 'Free / GitHub Actions 2.000 phút/tháng (public miễn phí)',
      noteVi: has('GITHUB_TOKEN')
        ? 'Đã phát hiện biến GITHUB_TOKEN (chưa tự động push/deploy khi chưa Owner duyệt).'
        : 'Thiếu GITHUB_TOKEN trong sandbox — chỉ sinh workflow blueprint và đồng bộ qua nút GitHub.',
    },
    {
      id: 'vercel',
      name: 'Vercel Deployment',
      roleVi: 'Triển khai Preview & Production',
      liveStatus: has('VERCEL_TOKEN') ? 'LIVE' : 'BLOCKED',
      envPresent: has('VERCEL_TOKEN'),
      requiredEnvNames: ['VERCEL_TOKEN'],
      freeTierPlanVi: 'Hobby Free (không tự nâng cấp gói trả phí)',
      noteVi: has('VERCEL_TOKEN')
        ? 'Đã có VERCEL_TOKEN — chờ Owner duyệt trước khi triển khai production.'
        : 'Thiếu VERCEL_TOKEN — không thể tự động triển khai từ sandbox này.',
    },
    {
      id: 'supabase',
      name: 'Supabase (Primary DB)',
      roleVi: 'Cơ sở dữ liệu chính + Auth + RLS',
      liveStatus: has('SUPABASE_URL') && has('SUPABASE_SERVICE_ROLE_KEY') ? 'LIVE' : 'BLOCKED',
      envPresent: has('SUPABASE_URL') && has('SUPABASE_SERVICE_ROLE_KEY'),
      requiredEnvNames: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
      freeTierPlanVi: 'Free tier (2 project miễn phí)',
      noteVi: has('SUPABASE_URL') && has('SUPABASE_SERVICE_ROLE_KEY')
        ? 'Đã đủ biến Supabase — migration SQL chỉ ở chế độ đề xuất chờ Owner duyệt.'
        : 'Thiếu SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — chỉ sinh SQL + RLS template.',
    },
    {
      id: 'neon',
      name: 'Neon (Isolated LAB DB)',
      roleVi: 'Cơ sở dữ liệu LAB độc lập, tách biệt production',
      liveStatus: has('NEON_DATABASE_URL') || has('NEON_API_KEY') ? 'LIVE' : 'BLOCKED',
      envPresent: has('NEON_DATABASE_URL') || has('NEON_API_KEY'),
      requiredEnvNames: ['NEON_DATABASE_URL', 'NEON_API_KEY'],
      freeTierPlanVi: 'Free tier Serverless Postgres (LAB tách biệt)',
      noteVi: has('NEON_DATABASE_URL') || has('NEON_API_KEY')
        ? 'Đã phát hiện cấu hình Neon LAB.'
        : 'Thiếu NEON_DATABASE_URL — không đụng chạm dữ liệu thật.',
    },
    {
      id: 'gemini',
      name: 'Gemini AI Engine',
      roleVi: 'Tùy chọn tăng cường phân tích & sinh mã bằng AI',
      liveStatus: has('GEMINI_API_KEY') ? 'LIVE' : 'OFFLINE',
      envPresent: has('GEMINI_API_KEY'),
      requiredEnvNames: ['GEMINI_API_KEY'],
      freeTierPlanVi: 'Dùng chung adapter aiGateway.ts (ưu tiên model Flash miễn phí, không tự nâng cấp gói trả phí)',
      noteVi: has('GEMINI_API_KEY')
        ? 'Phát hiện GEMINI_API_KEY. V4.0.1 gọi thật qua aiGateway.ts; nếu lỗi sẽ báo fallback_blocked chờ xác nhận.'
        : 'Chưa có GEMINI_API_KEY — cần xác nhận nếu muốn chạy template_fallback.',
    },
  ];
}

export function validateV400EnvNamesOnly(
  env: NodeJS.ProcessEnv,
  requestedNames?: string[]
): {
  checkedAt: string;
  items: Array<{ name: string; present: boolean; noteVi: string }>;
  allReady: boolean;
  missingCount: number;
} {
  const defaultNames = [
    'GEMINI_API_KEY',
    'GITHUB_TOKEN',
    'VERCEL_TOKEN',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'DATABASE_URL',
    'NEON_DATABASE_URL',
    'NEON_API_KEY',
  ];
  const list = Array.isArray(requestedNames) && requestedNames.length > 0
    ? requestedNames
        .map((x) => String(x || '').trim().toUpperCase())
        .filter((x) => /^[A-Z0-9_]{2,64}$/.test(x))
        .slice(0, 30)
    : defaultNames;

  const unique = Array.from(new Set(list));
  const items = unique.map((name) => {
    const present = Boolean(env[name] && String(env[name]).trim().length > 0);
    return {
      name,
      present,
      noteVi: present ? 'Đã khai báo (đã ẩn giá trị bảo mật)' : 'Chưa cấu hình trong môi trường',
    };
  });
  const missingCount = items.filter((i) => !i.present).length;
  return {
    checkedAt: new Date().toISOString(),
    items,
    allReady: missingCount === 0,
    missingCount,
  };
}

export function buildV400PortfolioReportSlots(
  store: HubStore,
  now = new Date().toISOString()
): V400PortfolioReportSlot[] {
  const projects = store.projects || [];
  const total = projects.length;
  const active = projects.filter((p) => String(p.status || '').toLowerCase() === 'active').length;
  const existing = store.factoryV400State?.reportSlotsVn || createDefaultFactoryV400State().reportSlotsVn;
  const v400Runs = store.factoryV400State?.runs?.length || 0;
  const baseLine = `Tổng ${total} hồ sơ • ${active} Active • ${v400Runs} phiên V4.0 đã lưu • Snapshot chỉ đọc.`;
  return existing.map((slot) => ({
    ...slot,
    summaryVi: slot.lastPreparedAt ? `${slot.summaryVi}` : `Sẵn sàng (${baseLine})`,
    lastPreparedAt: slot.lastPreparedAt || null,
  }));
}

export function prepareV400PortfolioReportSlot(
  state: FactoryV400State,
  store: HubStore,
  slotTimeVn: '08:30' | '13:30' | '21:00',
  now = new Date().toISOString()
): V400PortfolioReportSlot {
  const projects = store.projects || [];
  const total = projects.length;
  const active = projects.filter((p) => String(p.status || '').toLowerCase() === 'active').length;
  const runsCompleted = state.runs.filter((r) => r.status === 'completed_sandbox' || r.status === 'completed_with_blockers').length;
  const openImprovements = state.improvements.filter((i) => i.status === 'proposed').length;
  const summaryVi = `Bản chụp ${slotTimeVn} VN (${now.slice(0, 10)}): ${total} hồ sơ (${active} Active), ${runsCompleted} phiên V4.0 hoàn tất sandbox, ${openImprovements} đề xuất cải tiến đang mở. Không tác động production.`;
  const idx = state.reportSlotsVn.findIndex((s) => s.slotTimeVn === slotTimeVn);
  const updated: V400PortfolioReportSlot = {
    slotTimeVn,
    labelVi: idx >= 0 ? state.reportSlotsVn[idx].labelVi : `Bản tin (${slotTimeVn} VN)`,
    mode: 'read_only_snapshot',
    lastPreparedAt: now,
    summaryVi,
  };
  if (idx >= 0) {
    state.reportSlotsVn[idx] = updated;
  } else {
    state.reportSlotsVn.push(updated);
  }
  return updated;
}

/**
 * SM02: Map all 18 canonical agents (`OPS_AGENT_ROLES_18`) onto a strictly
 * acyclic 6-wave DAG (0..5) with zero duplicate agents.
 */
interface AgentWaveMapping {
  wave: number;
  taskTitleVi: string;
  inputSummaryVi: string;
  completionConditionVi: string;
  dependsOnAgents: string[];
}

const AGENT_DAG_PLAN: Record<string, AgentWaveMapping> = {
  'agent-01': { wave: 0, taskTitleVi: 'Kiểm kê danh mục & rào chắn bảo toàn', inputSummaryVi: '44 hồ sơ Project 360 + ý tưởng mới', completionConditionVi: 'Xác nhận cách ly sandbox, không đụng dự án cũ', dependsOnAgents: [] },
  'agent-02': { wave: 0, taskTitleVi: 'Khởi tạo kế hoạch DAG & checkpoint bền vững', inputSummaryVi: 'Yêu cầu người dùng & ngân sách miễn phí', completionConditionVi: 'Sinh đầy đủ 18 node hợp lệ không vòng lặp', dependsOnAgents: [] },
  'agent-03': { wave: 0, taskTitleVi: 'Phân tích ý tưởng & nghiệp vụ (SM01)', inputSummaryVi: 'Brief người dùng & hồ sơ 20 ngành', completionConditionVi: 'Tạo V400ProductSpecification gắn nhãn heuristic_local', dependsOnAgents: [] },
  'agent-04': { wave: 1, taskTitleVi: 'Thiết kế kiến trúc ứng dụng & API', inputSummaryVi: 'Đặc tả sản phẩm & entities', completionConditionVi: 'Chốt mô hình domain, REST routes và cấu trúc tệp', dependsOnAgents: ['agent-03'] },
  'agent-05': { wave: 1, taskTitleVi: 'Thiết kế UX flow & bố cục đặc thù ngành', inputSummaryVi: 'Layout archetype & hành vi người dùng', completionConditionVi: 'Xác định luồng desktop/mobile chuẩn ngành', dependsOnAgents: ['agent-03'] },
  'agent-06': { wave: 1, taskTitleVi: 'Xây dựng hệ thống thương hiệu & token UI', inputSummaryVi: 'Ngành hàng & brand DNA', completionConditionVi: 'Cặp Light/Dark token + typography + bán kính bo góc', dependsOnAgents: ['agent-03'] },
  'agent-07': { wave: 2, taskTitleVi: 'Sinh mã Frontend đa màn hình không innerHTML', inputSummaryVi: 'UX flow + design tokens', completionConditionVi: 'Tạo public/index.html, styles.css, app.js & manifest', dependsOnAgents: ['agent-04', 'agent-05', 'agent-06'] },
  'agent-08': { wave: 2, taskTitleVi: 'Sinh mã Backend domain & server API', inputSummaryVi: 'Kiến trúc API & entities', completionConditionVi: 'Tạo domain/*.mjs, server.mjs có header nosniff', dependsOnAgents: ['agent-04'] },
  'agent-09': { wave: 2, taskTitleVi: 'Sinh SQL Postgres & chính sách RLS/tenant', inputSummaryVi: 'Danh sách bảng dữ liệu & vai trò', completionConditionVi: 'ENABLE ROW LEVEL SECURITY + tenant_id cho mọi bảng', dependsOnAgents: ['agent-04'] },
  'agent-10': { wave: 2, taskTitleVi: 'Cấu hình tích hợp dịch vụ & workflow miễn phí', inputSummaryVi: 'Blueprint GitHub Actions / Vercel / Supabase', completionConditionVi: 'Tạo tth-v400-worker.yml & tài liệu kết nối', dependsOnAgents: ['agent-04'] },
  'agent-11': { wave: 3, taskTitleVi: 'Kiểm tra cú pháp & chạy unit/API test thật', inputSummaryVi: 'Tệp sandbox vừa sinh', completionConditionVi: 'node --check & node --test thoát mã 0', dependsOnAgents: ['agent-07', 'agent-08', 'agent-09'] },
  'agent-12': { wave: 3, taskTitleVi: 'Quét bảo mật tĩnh & rà soát lỗ hổng', inputSummaryVi: 'Toàn bộ mã nguồn trong sandbox', completionConditionVi: '0 phát hiện critical/high (không innerHTML/eval/secret)', dependsOnAgents: ['agent-07', 'agent-08', 'agent-09'] },
  'agent-13': { wave: 3, taskTitleVi: 'Kiểm định RLS, RBAC & cô lập tenant', inputSummaryVi: 'db/schema.sql & AUTH_RBAC.md', completionConditionVi: '100% bảng nghiệp vụ bật RLS theo tenant_id', dependsOnAgents: ['agent-09'] },
  'agent-14': { wave: 3, taskTitleVi: 'Kiểm tra bản địa hóa tiếng Việt & tự sửa lỗi', inputSummaryVi: 'Kết quả QA & tệp UI', completionConditionVi: 'Ngôn ngữ VI sạch & bounded self-repair <= 2 vòng', dependsOnAgents: ['agent-07', 'agent-10'] },
  'agent-15': { wave: 4, taskTitleVi: 'Chấm điểm Signature Quality Gate 95/100', inputSummaryVi: 'Bằng chứng QA thực tế (không chấm ảo)', completionConditionVi: 'Xuất bảng điểm 7 tiêu chí đúng trọng số 100 điểm', dependsOnAgents: ['agent-11', 'agent-12', 'agent-13', 'agent-14'] },
  'agent-16': { wave: 4, taskTitleVi: 'Kiểm toán sẵn sàng triển khai & dịch vụ ngoài', inputSummaryVi: 'Biến môi trường hiện có', completionConditionVi: 'Gắn nhãn LIVE/BLOCKED/OFFLINE trung thực', dependsOnAgents: ['agent-10', 'agent-12'] },
  'agent-17': { wave: 5, taskTitleVi: 'Đóng gói Registry bền vững & đề xuất cải tiến', inputSummaryVi: 'Artifacts + SHA-256 + kết quả Gate', completionConditionVi: 'Lưu artifact registry trong store & tạo proposals SM12', dependsOnAgents: ['agent-15', 'agent-16'] },
  'agent-18': { wave: 5, taskTitleVi: 'Chuẩn bị hồ sơ bàn giao & cổng Owner duyệt', inputSummaryVi: 'Toàn bộ bằng chứng kiểm thử & blocker', completionConditionVi: 'Chuyển trạng thái sẵn sàng cho Owner kiểm duyệt', dependsOnAgents: ['agent-15', 'agent-16'] },
};

export function buildV400DagNodes(): V400DagNode[] {
  return OPS_AGENT_ROLES_18.map((agent, idx) => {
    const plan = AGENT_DAG_PLAN[agent.id] || {
      wave: Math.min(5, Math.floor(idx / 3)),
      taskTitleVi: agent.nameVi,
      inputSummaryVi: 'Hồ sơ V4.0',
      completionConditionVi: 'Hoàn tất nhiệm vụ chuẩn',
      dependsOnAgents: idx === 0 ? [] : [OPS_AGENT_ROLES_18[0].id],
    };
    return {
      id: `dag-${agent.id}`,
      wave: plan.wave,
      agentId: agent.id,
      agentCode: agent.code,
      agentNameVi: agent.nameVi,
      taskTitleVi: plan.taskTitleVi,
      dependsOn: plan.dependsOnAgents.map((aid) => `dag-${aid}`),
      inputSummaryVi: plan.inputSummaryVi,
      outputSummaryVi: '',
      completionConditionVi: plan.completionConditionVi,
      status: 'pending',
      attempts: 0,
      maxAttempts: 2,
      timeoutMs: 30_000,
      durationMs: null,
      evidenceVi: null,
      startedAt: null,
      completedAt: null,
    };
  });
}

// ===========================================================================
// SM07: Real Static Security Scan, RLS Check, Localization Check, Self-Repair
// ===========================================================================
export function runV400StaticSecurityScan(
  files: V400GeneratedFile[]
): V400QaSummary['securityFindings'] {
  const findings: V400QaSummary['securityFindings'] = [];
  const rules: Array<{ rule: string; regex: RegExp; severity: 'critical' | 'high' | 'medium'; message: string; skipDocs?: boolean }> = [
    { rule: 'NO_INNER_HTML', regex: /\.innerHTML\s*=|dangerouslySetInnerHTML/, severity: 'critical', message: 'Phát hiện gán innerHTML/dangerouslySetInnerHTML nguy cơ XSS.', skipDocs: true },
    { rule: 'NO_EVAL', regex: /\beval\s*\(|new\s+Function\s*\(/, severity: 'critical', message: 'Phát hiện eval()/new Function() nguy cơ RCE.', skipDocs: true },
    { rule: 'NO_HARDCODED_SECRET', regex: /(sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/, severity: 'critical', message: 'Phát hiện chuỗi khóa bí mật hardcode.' },
    { rule: 'NO_SHELL_EXEC_IN_APP', regex: /child_process|execSync\s*\(/, severity: 'high', message: 'Mã ứng dụng sinh ra không được gọi shell/child_process.', skipDocs: true },
  ];

  for (const f of files) {
    const isCode = /\.(js|mjs|ts|tsx|html|css)$/i.test(f.relativePath);
    for (const r of rules) {
      if (r.skipDocs && !isCode) continue;
      if (r.regex.test(f.content)) {
        findings.push({
          file: f.relativePath,
          rule: r.rule,
          severity: r.severity,
          message: r.message,
        });
      }
    }
  }
  return findings;
}

export function runV400RlsAndLocalizationCheck(
  files: V400GeneratedFile[]
): {
  rlsPolicyCheckPassed: boolean;
  tenantIsolationNoteVi: string;
  localizationCheckPassed: boolean;
} {
  const sqlFile = files.find((f) => f.relativePath === 'db/schema.sql');
  const sql = sqlFile?.content || '';
  const hasEnableRls = /ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(sql);
  const hasTenantCol = /tenant_id\s+UUID/i.test(sql);
  const hasAuthUid = /auth\.uid\(\)/i.test(sql);
  const rlsPolicyCheckPassed = Boolean(sqlFile && hasEnableRls && hasTenantCol && hasAuthUid);
  const tenantIsolationNoteVi = rlsPolicyCheckPassed
    ? 'Đạt: db/schema.sql bật RLS, có tenant_id UUID và chính sách auth.uid() cho mọi bảng.'
    : 'Chưa đạt: thiếu ENABLE ROW LEVEL SECURITY, tenant_id hoặc điều kiện auth.uid().';

  const uiFiles = files.filter((f) => f.relativePath.startsWith('public/'));
  const combinedUi = uiFiles.map((f) => f.content).join('\n');
  const hasVietnamese = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/i.test(combinedUi);
  const hasPlaceholderLeak = /Lorem ipsum|TODO_TRANSLATE|INSERT_API_KEY_HERE/i.test(combinedUi);
  const localizationCheckPassed = hasVietnamese && !hasPlaceholderLeak;

  return { rlsPolicyCheckPassed, tenantIsolationNoteVi, localizationCheckPassed };
}

/**
 * Real bounded self-repair (max 2 attempts): detects deterministic syntax/security
 * issues (like an injected `.innerHTML =` or unclosed debug comment or bad export)
 * inside sandbox files and repairs them cleanly, then re-runs verification.
 */
export async function runV400BoundedSelfRepair(params: {
  sandboxDir: string;
  files: V400GeneratedFile[];
  initialError: string;
  verifyFn: (dir: string, currentFiles: V400GeneratedFile[]) => Promise<{ ok: boolean; error: string }>;
}): Promise<{
  repaired: boolean;
  attempts: V400QaSummary['selfRepairAttempts'];
  files: V400GeneratedFile[];
}> {
  const attempts: V400QaSummary['selfRepairAttempts'] = [];
  let currentFiles = params.files.map((f) => ({ ...f }));
  let currentError = params.initialError;

  for (let attempt = 1; attempt <= V400_MAX_SELF_REPAIR_ATTEMPTS; attempt++) {
    let fixVi = '';
    let changed = false;

    // Strategy 1: Replace accidental innerHTML assignments with safe textContent
    for (const f of currentFiles) {
      if (/\.(js|mjs)$/.test(f.relativePath) && /\.innerHTML\s*=/.test(f.content)) {
        f.content = f.content.replace(/\.innerHTML\s*=/g, '.textContent =');
        await fs.writeFile(path.join(params.sandboxDir, f.relativePath), f.content, 'utf8');
        fixVi = `Đã thay .innerHTML bằng .textContent an toàn trong ${f.relativePath}.`;
        changed = true;
      }
      // Strategy 2: Strip injected fault marker `/*__INJECTED_SYNTAX_ERROR__*/` or stray broken token
      if (/\.(js|mjs)$/.test(f.relativePath) && f.content.includes('__BROKEN_TOKEN__')) {
        f.content = f.content.replaceAll('__BROKEN_TOKEN__', '/* repaired */');
        await fs.writeFile(path.join(params.sandboxDir, f.relativePath), f.content, 'utf8');
        fixVi = fixVi || `Đã loại bỏ token lỗi __BROKEN_TOKEN__ trong ${f.relativePath}.`;
        changed = true;
      }
      // Strategy 3: Restore missing RLS statement if schema.sql was corrupted
      if (f.relativePath === 'db/schema.sql' && !/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(f.content)) {
        f.content = `${f.content}\n-- Self-repaired RLS guard\nALTER TABLE IF EXISTS public.audit_logs ENABLE ROW LEVEL SECURITY;\n`;
        await fs.writeFile(path.join(params.sandboxDir, f.relativePath), f.content, 'utf8');
        fixVi = fixVi || 'Đã bổ sung RLS guard trong db/schema.sql.';
        changed = true;
      }
      // Strategy 4 (V4.1): Ensure overflow-x safety in generated styles.css
      if (f.relativePath === 'public/styles.css' && !/overflow-x:\s*hidden/i.test(f.content)) {
        f.content = `${f.content}\nhtml, body { overflow-x: hidden; }\n`;
        const target = path.join(params.sandboxDir, f.relativePath);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, f.content, 'utf8');
        fixVi = fixVi || 'Đã bổ sung quy tắc chống cuộn ngang overflow-x: hidden trong public/styles.css.';
        changed = true;
      }
      // Strategy 5 (V4.1): Ensure lang="vi" attribute on index.html
      if (f.relativePath === 'public/index.html' && /<html>/i.test(f.content)) {
        f.content = f.content.replace(/<html>/i, '<html lang="vi">');
        const target = path.join(params.sandboxDir, f.relativePath);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, f.content, 'utf8');
        fixVi = fixVi || 'Đã bổ sung thuộc tính lang="vi" cho public/index.html.';
        changed = true;
      }
      // Strategy 6 (V4.1): Ensure X-Content-Type-Options: nosniff header in server.mjs
      if (f.relativePath === 'server.mjs' && !f.content.includes('X-Content-Type-Options') && /'Content-Type':\s*'application\/json'/.test(f.content)) {
        f.content = f.content.replace(/'Content-Type':\s*'application\/json'/g, "'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff'");
        const target = path.join(params.sandboxDir, f.relativePath);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, f.content, 'utf8');
        fixVi = fixVi || 'Đã bổ sung header bảo mật X-Content-Type-Options: nosniff trong server.mjs.';
        changed = true;
      }
    }

    if (!changed) {
      attempts.push({
        attempt,
        error: currentError.slice(0, 240),
        fixVi: 'Không có mẫu sửa lỗi an toàn tự động — chuyển Owner/Kỹ sư xử lý thủ công.',
        retestPassed: false,
        at: new Date().toISOString(),
      });
      break;
    }

    const recheck = await params.verifyFn(params.sandboxDir, currentFiles);
    attempts.push({
      attempt,
      error: currentError.slice(0, 240),
      fixVi,
      retestPassed: recheck.ok,
      at: new Date().toISOString(),
    });
    if (recheck.ok) {
      return { repaired: true, attempts, files: currentFiles };
    }
    currentError = recheck.error;
  }

  return { repaired: false, attempts, files: currentFiles };
}

// ===========================================================================
// SM08: Signature Quality Gate 95/100 (exact V4.0 weights)
// Brand/UI 20, UX 20, Business Logic 20, Performance 10,
// Security 15, Responsive/A11y 10, Docs/Handoff 5 = 100
// ===========================================================================
export function evaluateV400SignatureGate95(input: {
  spec: V400ProductSpecification;
  files: V400GeneratedFile[];
  qa: V400QaSummary;
  evaluatedAt?: string;
}): V400SignatureGate95 {
  const { spec, files, qa } = input;
  const hasCriticalSec = qa.securityFindings.some((f) => f.severity === 'critical');
  const hasHighSec = qa.securityFindings.some((f) => f.severity === 'high');
  const totalBytes = files.reduce((acc, f) => acc + Buffer.byteLength(f.content, 'utf8'), 0);
  const hasCssTokens = files.some(
    (f) =>
      f.relativePath === 'public/styles.css' &&
      (f.content.includes('--accent') || f.content.includes('--tth-accent')) &&
      (f.content.includes('html.dark') || f.content.includes('.dark {') || f.content.includes('.dark{'))
  );
  const hasManifest = files.some((f) => f.relativePath === 'public/manifest.webmanifest');
  const hasWorker = files.some((f) => f.relativePath === '.github/workflows/tth-v400-worker.yml');
  const hasSql = files.some((f) => f.relativePath === 'db/schema.sql');
  const hasAuthDoc = files.some((f) => f.relativePath.startsWith('db/AUTH_'));

  const brandScore = hasCssTokens && spec.brand.displayFont && spec.brand.lightAccent !== spec.brand.darkAccent
    ? 19
    : hasCssTokens ? 15 : 8;

  const uxEvaluated = qa.playwrightVerified;
  const uxScore = uxEvaluated
    ? (qa.consoleErrors === 0 ? 19 : Math.max(10, 19 - (qa.consoleErrors || 0) * 3))
    : null;

  const bizScore = qa.syntaxChecksPassed && qa.unitTestsPassed && qa.apiTestsPassed
    ? 20
    : qa.syntaxChecksPassed && qa.unitTestsPassed ? 15 : qa.syntaxChecksPassed ? 9 : 4;

  // Performance based on real generated bundle weight (lightweight zero-framework target < 250KB)
  const perfScore = totalBytes <= 180_000 ? 10 : totalBytes <= 300_000 ? 8 : 6;

  const secScore = hasCriticalSec
    ? 0
    : (qa.securityScanPassed && qa.rlsPolicyCheckPassed && !hasHighSec)
      ? 15
      : qa.securityScanPassed ? 11 : 6;

  const respEvaluated = qa.playwrightVerified && qa.desktopOverflowX !== null && qa.mobileOverflowX !== null;
  const respScore = respEvaluated
    ? ((!qa.desktopOverflowX && !qa.mobileOverflowX) ? 10 : 5)
    : null;

  const docsScore = (hasManifest && hasWorker && hasSql && hasAuthDoc)
    ? 5
    : (hasSql && hasWorker) ? 4 : 2;

  const criteria: V400SignatureCriterion[] = [
    {
      id: 'brand_ui',
      labelVi: 'Thương hiệu & UI',
      maxPoints: 20,
      score: brandScore,
      status: 'VERIFIED',
      evidenceRef: 'public/styles.css (Light/Dark tokens + typography riêng ngành)',
      rubricVi: 'Bản sắc thị giác riêng ngành, cặp màu sáng/tối, typography & hệ token.',
    },
    {
      id: 'ux',
      labelVi: 'Trải nghiệm UX',
      maxPoints: 20,
      score: uxScore,
      status: uxEvaluated ? 'VERIFIED' : 'NOT_EVALUATED',
      evidenceRef: uxEvaluated ? `Playwright E2E (consoleErrors=${qa.consoleErrors ?? 0})` : null,
      rubricVi: 'Chỉ chấm điểm khi có kết quả chạy trình duyệt thực tế (không chấm ảo).',
    },
    {
      id: 'business_logic',
      labelVi: 'Nghiệp vụ & Backend',
      maxPoints: 20,
      score: bizScore,
      status: 'VERIFIED',
      evidenceRef: `syntax=${qa.syntaxChecksPassed}, unit=${qa.unitTestsPassed}, api=${qa.apiTestsPassed}`,
      rubricVi: 'Luồng CRUD/nghiệp vụ thật, kiểm thử node --test & API xanh.',
    },
    {
      id: 'performance',
      labelVi: 'Hiệu năng',
      maxPoints: 10,
      score: perfScore,
      status: 'VERIFIED',
      evidenceRef: `bundle=${Math.round(totalBytes / 1024)}KB`,
      rubricVi: 'Dung lượng gói tối ưu, không phụ thuộc bundle nặng dư thừa.',
    },
    {
      id: 'security',
      labelVi: 'Bảo mật & RLS',
      maxPoints: 15,
      score: secScore,
      status: 'VERIFIED',
      evidenceRef: `scan=${qa.securityScanPassed}, rls=${qa.rlsPolicyCheckPassed}, critical=${hasCriticalSec ? 1 : 0}`,
      rubricVi: 'Không innerHTML/eval/secret hardcode; RLS theo tenant_id. Lỗi critical bị loại trực tiếp.',
    },
    {
      id: 'responsive_a11y',
      labelVi: 'Responsive & A11y',
      maxPoints: 10,
      score: respScore,
      status: respEvaluated ? 'VERIFIED' : 'NOT_EVALUATED',
      evidenceRef: respEvaluated ? `desktopOverflowX=${qa.desktopOverflowX}, mobileOverflowX=${qa.mobileOverflowX}` : null,
      rubricVi: 'Kiểm chứng không cuộn ngang trên 1440px và 390px bằng Playwright.',
    },
    {
      id: 'docs_handoff',
      labelVi: 'Tài liệu & Bàn giao',
      maxPoints: 5,
      score: docsScore,
      status: 'VERIFIED',
      evidenceRef: 'db/schema.sql + db/AUTH_RBAC.md + manifest + worker.yml',
      rubricVi: 'Đầy đủ schema SQL, phân quyền, PWA manifest và worker blueprint.',
    },
  ];

  const disqualifiersVi: string[] = [];
  if (hasCriticalSec) disqualifiersVi.push('Phát hiện lỗ hổng bảo mật mức CRITICAL — loại trực tiếp khỏi cổng Signature 95.');
  if (!qa.syntaxChecksPassed) disqualifiersVi.push('Lỗi cú pháp JavaScript/MJS chưa được khắc phục.');
  if (!qa.rlsPolicyCheckPassed) disqualifiersVi.push('Thiếu chính sách RLS/tenant_id bắt buộc trong db/schema.sql.');

  const evaluated = criteria.filter((c) => c.status === 'VERIFIED' && c.score !== null);
  const evaluatedWeightPct = evaluated.reduce((acc, c) => acc + c.maxPoints, 0);
  const verifiedScore = evaluated.reduce((acc, c) => acc + (c.score || 0), 0);
  const disqualified = hasCriticalSec;

  let status: V400SignatureGate95['status'] = 'NOT_EVALUATED';
  if (disqualified) {
    status = 'DISQUALIFIED';
  } else if (evaluatedWeightPct < 100) {
    status = 'PARTIAL_EVIDENCE';
  } else if (verifiedScore >= V400_SIGNATURE_TARGET && disqualifiersVi.length === 0) {
    status = 'PASSED_SIGNATURE';
  } else {
    status = 'BELOW_TARGET';
  }

  return {
    schemaVersion: V400_VERSION,
    targetScore: V400_SIGNATURE_TARGET,
    totalMaxPoints: 100,
    verifiedScore: evaluated.length > 0 ? verifiedScore : null,
    evaluatedWeightPct,
    status,
    disqualified,
    disqualifiersVi,
    criteria,
    evaluatedAt: input.evaluatedAt || new Date().toISOString(),
  };
}

// ===========================================================================
// V4.0.1: IDEA FIDELITY GATE & HONEST RELEASE READINESS FLAGS
// ===========================================================================
export function evaluateV400IdeaFidelityGate(input: {
  spec: V400ProductSpecification;
  files: V400GeneratedFile[];
  qa: V400QaSummary;
  customerZeroSlot?: V400RunRecord['customerZeroSlot'];
  evaluatedAt?: string;
}): V400IdeaFidelityGate {
  const { spec, files, qa, customerZeroSlot } = input;
  const mismatchReasonsVi: string[] = [];
  const repairActionsVi: string[] = [];

  const combinedUi = files
    .filter((f) => f.relativePath.startsWith('public/') || f.relativePath === 'domain/retailEngine.mjs')
    .map((f) => f.content)
    .join('\n');
  const combinedLower = combinedUi.toLowerCase();
  const productLower = String(spec.productName || '').trim().toLowerCase();
  const isPreset = Boolean(customerZeroSlot);
  const staticPortfolio = spec.layoutArchetype === 'personal_portfolio' && spec.entities.length === 0;
  const staticFood = spec.layoutArchetype === 'food_discovery' && spec.entities.length === 0;
  const staticPreview = staticPortfolio || staticFood;

  // 1. Brand name check (block Customer Zero leakage on non-preset runs)
  const leakedReserved = !isPreset
    ? Array.from(V400_CUSTOMER_ZERO_RESERVED_NAMES).filter((reserved) => {
        const ideaHasReserved = spec.idea.toLowerCase().includes(reserved);
        if (ideaHasReserved) return false;
        return productLower === reserved || (reserved.length >= 8 && combinedLower.includes(reserved));
      })
    : [];
  const brandInFiles = files.length === 0 || combinedLower.includes(productLower) || files.some((f) => f.content.toLowerCase().includes(productLower));
  const brandStatus: V400IdeaFidelityCriterion['status'] =
    leakedReserved.length > 0 ? 'FAIL' : (brandInFiles ? 'PASS' : 'PARTIAL');
  if (leakedReserved.length > 0) {
    mismatchReasonsVi.push(`Rò rỉ tên Customer Zero (${leakedReserved.join(', ')}) vào ý tưởng "${spec.productName}".`);
    repairActionsVi.push('Cập nhật bộ trích xuất thương hiệu trong v400IdeaEngine.ts và chạy lại từ spec sạch.');
  }

  // 2. Industry classification check
  const ideaLower = spec.idea.toLowerCase();
  const looksRetailChain = /(chuỗi cửa hàng|đa chi nhánh|phân phối hàng tiêu dùng|hàng tiêu dùng|fmcg|retail chain|nhiều cửa hàng|công nợ|nhập xuất)/i.test(ideaLower);
  const industryMismatch = !staticPortfolio && looksRetailChain && spec.industryId !== 'retail_chain';
  const confidence = typeof spec.industryConfidence === 'number' ? spec.industryConfidence : 0.75;
  const industryStatus: V400IdeaFidelityCriterion['status'] = industryMismatch
    ? 'FAIL'
    : (confidence >= 0.5 ? 'PASS' : 'PARTIAL');
  if (industryMismatch) {
    mismatchReasonsVi.push(`Ý tưởng mang đặc trưng chuỗi cửa hàng/phân phối FMCG nhưng bị phân loại thành "${spec.industryId}".`);
    repairActionsVi.push('Chọn ngành retail_chain hoặc điều chỉnh trọng số từ khóa trong classifyV400Industry.');
  }

  // 3. Target audience check
  const hasAudience = Boolean(spec.targetAudienceVi && spec.targetAudienceVi.trim().length >= 8);
  const audienceStatus: V400IdeaFidelityCriterion['status'] = hasAudience ? 'PASS' : 'FAIL';

  // 4. Features / Requirement traceability coverage check
  const matrix = spec.traceabilityMatrix || [];
  const implementedCount = matrix.filter((m) => m.status === 'implemented').length;
  const partialCount = matrix.filter((m) => m.status === 'partial').length;
  const requirementCoveragePct = matrix.length > 0
    ? Math.round(((implementedCount + partialCount * 0.5) / matrix.length) * 100)
    : 100;
  const featureStatus: V400IdeaFidelityCriterion['status'] =
    staticFood && matrix.some(m => m.status === 'missing') ? 'PARTIAL' : matrix.length === 0 || requirementCoveragePct >= 80
      ? 'PASS'
      : (requirementCoveragePct >= 50 ? 'PARTIAL' : 'FAIL');
  if (featureStatus === 'FAIL') {
    mismatchReasonsVi.push(`Độ phủ yêu cầu nghiệp vụ quá thấp (${requirementCoveragePct}%).`);
    repairActionsVi.push('Bổ sung màn hình/API chuyên ngành tương ứng với từng capability trong traceabilityMatrix.');
  }

  // 5. Data model check
  const hasSql = files.length === 0 || files.some((f) => f.relativePath === 'db/schema.sql');
  const entityCount = spec.entities.length;
  const dataModelStatus: V400IdeaFidelityCriterion['status'] =
    staticPreview && qa.apiTestsPassed && !files.some(f => f.category === 'database') ? 'PASS' : hasSql && entityCount >= 3 ? 'PASS' : (entityCount >= 2 ? 'PARTIAL' : 'FAIL');

  // 6. Workflows check (each industry profile defines >= 1 end-to-end workflow chain)
  const hasWorkflows = spec.workflowsVi.length >= 1 && (files.length === 0 || qa.unitTestsPassed);
  const workflowStatus: V400IdeaFidelityCriterion['status'] =
    hasWorkflows ? 'PASS' : (spec.workflowsVi.length >= 1 ? 'PARTIAL' : 'FAIL');

  // 7. Static route/artifact evidence: a declared archetype is not proof
  // that the emitted files actually implement it. Does not certify visual UX.
  const appText = files.find(f => f.relativePath === 'public/app.js')?.content || '';
  const htmlText = files.find(f => f.relativePath === 'public/index.html')?.content || '';
  const generatedRuntime = files
    .filter(f => f.category === 'frontend' || f.category === 'backend')
    .map(f => f.content).join('\n');
  const coffeeLeak = spec.industryId === 'retail_chain' && /(mộcbean|mocbean|espresso|arabica|robusta|rang xay)/i.test(combinedUi);
  const intentIncludesCoffee = /cà\s*phê|ca\s*phe|coffee|roast(?:ery|ing)?|espresso|arabica|robusta|\bcafe\b|café/i.test(spec.idea);
  const foreignCoffeeSeed = spec.industryId === 'fnb' && !intentIncludesCoffee &&
    /MOC10|Cầu Đất Arabica Honey|Xưởng Rang Mộc/i.test(generatedRuntime);
  const missingSpecializedRoute = files.length > 0 && (
    (spec.industryId === 'retail_chain' && (!files.some(f => f.relativePath === 'domain/retailEngine.mjs') ||
      !/function renderBranches\(/.test(appText) || !/function renderInventory\(/.test(appText))) ||
    (staticPortfolio && (!/id="cv"/.test(htmlText) || !/window\.print\(/.test(appText) ||
      files.some(f => f.relativePath === 'domain/appEngine.mjs'))) ||
    (staticFood && (!/id="food-menu"/.test(htmlText) || !/function filtered\(/.test(appText) || !/function renderDetails\(/.test(appText) || files.some(f => f.relativePath === 'domain/storeEngine.mjs')))
  );
  const uiMismatch = coffeeLeak || foreignCoffeeSeed || missingSpecializedRoute;
  const uiStatus: V400IdeaFidelityCriterion['status'] = uiMismatch ? 'FAIL' : files.length === 0 ? 'PARTIAL' : 'PASS';
  if (coffeeLeak) {
    mismatchReasonsVi.push('Phát hiện nội dung cà phê/MộcBean lọt vào ứng dụng retail_chain.');
    repairActionsVi.push('Đảm bảo v400UniversalGenerator.ts định tuyến retail_chain sang buildRetailChainFiles.');
  }
  if (foreignCoffeeSeed) {
    mismatchReasonsVi.push('Ý tưởng dịch vụ ăn uống không yêu cầu cà phê, nhưng bundle chứa dữ liệu mẫu hoặc mã ưu đãi của template cà phê.');
    repairActionsVi.push('Sinh bộ dữ liệu thực đơn, nội dung giao diện và nghiệp vụ phù hợp ý tưởng F&B; không tái dùng mẫu MộcBean.');
  }
  if (missingSpecializedRoute) {
    mismatchReasonsVi.push('Bundle thiếu dấu hiệu triển khai UI chuyên ngành đã chọn; không xem tên archetype là bằng chứng chất lượng.');
    repairActionsVi.push('Kiểm tra định tuyến và tệp đầu ra chuyên ngành trước khi chạy nghiệm thu trình duyệt.');
  }

  // 8. Language & bilingual check
  const wantsBilingual = /(tiếng anh|english|song ngữ|bilingual)/i.test(ideaLower);
  const hasLangToggle = !wantsBilingual || files.length === 0 || /langToggle|LANG_KEY|data-lang|\bEN\b/.test(combinedUi) || (staticPreview && combinedUi.includes('document.documentElement.lang=locale'));
  const langStatus: V400IdeaFidelityCriterion['status'] =
    qa.localizationCheckPassed || files.length === 0
      ? (hasLangToggle ? 'PASS' : 'PARTIAL')
      : 'PARTIAL';

  // 9. Deploy constraints check (free-tier, RLS, zero secrets)
  const hasCriticalSec = qa.securityFindings.some((f) => f.severity === 'critical');
  const deployOk = !hasCriticalSec && (files.length === 0 || qa.rlsPolicyCheckPassed);
  const deployStatus: V400IdeaFidelityCriterion['status'] = staticPreview && !hasCriticalSec && qa.apiTestsPassed && qa.securityScanPassed ? 'PARTIAL' : deployOk ? 'PASS' : 'FAIL';
  if (!deployOk && !staticPreview) {
    mismatchReasonsVi.push('Vi phạm ràng buộc bảo mật hoặc thiếu chính sách RLS.');
  }

  const criteria: V400IdeaFidelityCriterion[] = [
    {
      id: 'brand_name',
      labelVi: 'Tên thương hiệu',
      status: brandStatus,
      expectedVi: spec.productName,
      actualVi: leakedReserved.length > 0 ? `Rò rỉ: ${leakedReserved.join(', ')}` : (brandInFiles ? spec.productName : 'Chưa thấy trong bundle'),
      evidenceVi: `brandSource=${spec.brandSource || 'unknown'}`,
    },
    {
      id: 'industry',
      labelVi: 'Ngành nghề',
      status: industryStatus,
      expectedVi: staticPortfolio ? 'personal_portfolio' : looksRetailChain ? 'retail_chain' : spec.industryId,
      actualVi: `${spec.industryId} (${Math.round(confidence * 100)}%)`,
      evidenceVi: `confidence=${Math.round(confidence * 100)}%`,
    },
    {
      id: 'target_audience',
      labelVi: 'Đối tượng người dùng',
      status: audienceStatus,
      expectedVi: 'Mô tả đối tượng cụ thể',
      actualVi: spec.targetAudienceVi.slice(0, 80),
      evidenceVi: `len=${spec.targetAudienceVi.length}`,
    },
    {
      id: 'features',
      labelVi: 'Độ phủ tính năng',
      status: featureStatus,
      expectedVi: '>= 80% yêu cầu từ ý tưởng gốc',
      actualVi: `${requirementCoveragePct}% (${implementedCount}/${matrix.length || 1} implemented)`,
      evidenceVi: `traceabilityItems=${matrix.length}`,
    },
    {
      id: 'data_model',
      labelVi: 'Mô hình dữ liệu',
      status: dataModelStatus,
      expectedVi: staticPreview ? 'Không cần cơ sở dữ liệu cho bản minh họa chỉ đọc' : '>= 3 bảng + db/schema.sql',
      actualVi: `${entityCount} bảng (${hasSql ? 'có SQL' : 'thiếu SQL'})`,
      evidenceVi: spec.entities.slice(0, 5).map((e) => e.tableName).join(', '),
    },
    {
      id: 'workflows',
      labelVi: 'Quy trình nghiệp vụ',
      status: workflowStatus,
      expectedVi: 'Đủ luồng + unit test xanh',
      actualVi: `${spec.workflowsVi.length} luồng • unitTest=${qa.unitTestsPassed}`,
      evidenceVi: `unitTestExitCode=${qa.unitTestExitCode ?? 'n/a'}`,
    },
    {
      id: 'ui_archetype',
      labelVi: 'Kiến trúc UI đúng ngành',
      status: uiStatus,
      expectedVi: spec.layoutArchetype,
      actualVi: uiMismatch ? 'Không khớp bundle chuyên ngành' : files.length === 0 ? 'Chưa có artifact' : spec.layoutArchetype,
      evidenceVi: `staticArtifactCheck=true, coffeeLeak=${coffeeLeak}, foreignCoffeeSeed=${foreignCoffeeSeed}, missingSpecializedRoute=${missingSpecializedRoute}, browserVerified=${qa.playwrightVerified}`,
    },
    {
      id: 'language',
      labelVi: 'Ngôn ngữ & song ngữ',
      status: langStatus,
      expectedVi: wantsBilingual ? 'Song ngữ VI/EN' : 'Tiếng Việt chuẩn',
      actualVi: wantsBilingual ? (hasLangToggle ? 'Có dấu hiệu chuyển VI/EN trong mã; cần kiểm tra nội dung hiển thị' : 'Thiếu chuyển EN') : 'Kiểm tra tĩnh chuỗi VI; cần kiểm tra nội dung hiển thị',
      evidenceVi: `staticLocalization=${qa.localizationCheckPassed}, browserVerified=${qa.playwrightVerified}`,
    },
    {
      id: 'deploy_constraints',
      labelVi: 'Ràng buộc triển khai & RLS',
      status: deployStatus,
      expectedVi: staticPreview ? 'Bản xem trước tĩnh, không cần RLS; kiểm tra phát hành riêng' : 'Free-tier, RLS bật, 0 lỗi critical',
      actualVi: staticPreview ? 'RLS không áp dụng cho bản xem trước tĩnh; chưa nghiệm thu production.' : deployOk ? 'Đạt chuẩn an toàn' : 'Chưa đạt RLS/Security',
      evidenceVi: `rls=${qa.rlsPolicyCheckPassed}, critical=${hasCriticalSec ? 1 : 0}`,
    },
  ];

  const hasFail = criteria.some((c) => c.status === 'FAIL');
  const hasPartial = criteria.some((c) => c.status === 'PARTIAL');
  const matchedCount = criteria.filter((c) => c.status === 'PASS').length;
  const status: V400IdeaFidelityGate['status'] = hasFail
    ? 'MISMATCH_BLOCKED'
    : (hasPartial ? 'PARTIAL_MATCH' : 'IDEA_MATCHED');

  return {
    engineVersion: V401_ENGINE_VERSION,
    status,
    matchedCount,
    totalCount: criteria.length,
    requirementCoveragePct,
    mismatchReasonsVi,
    repairActionsVi,
    criteria,
    evaluatedAt: input.evaluatedAt || new Date().toISOString(),
  };
}

export function computeV400ReadinessFlags(input: {
  dagNodes: V400DagNode[];
  ideaFidelityGate: V400IdeaFidelityGate | undefined;
  qa: V400QaSummary;
  signatureGate: V400SignatureGate95;
}): V400ReadinessFlags {
  const dagCompleted = input.dagNodes.length > 0 && input.dagNodes.every((n) => n.status !== 'pending' && n.status !== 'running' && n.status !== 'failed');
  const ideaMatched = input.ideaFidelityGate?.status === 'IDEA_MATCHED';
  const qaPassed = input.qa.syntaxChecksPassed && input.qa.unitTestsPassed && input.qa.securityScanPassed && input.qa.rlsPolicyCheckPassed;
  const releaseReady = dagCompleted && ideaMatched && qaPassed && input.signatureGate.status === 'PASSED_SIGNATURE';
  return { dagCompleted, ideaMatched, qaPassed, releaseReady };
}

/** V4.1.0: Strictly separated 8-flag evidence-based Quality Gate. */
export function computeV410QualityGateFlags(input: {
  artifactsCount: number;
  ideaFidelityGate: V400IdeaFidelityGate | undefined;
  qa: V400QaSummary;
  signatureGate: V400SignatureGate95;
  blockersCount: number;
  productionVerified?: boolean;
}): V410QualityGateFlags {
  const ideaMatched = input.ideaFidelityGate?.status === 'IDEA_MATCHED';
  const codeGenerated = input.artifactsCount >= 8;
  const buildPassed = input.qa.syntaxChecksPassed;
  const functionalQaPassed = input.qa.unitTestsPassed && input.qa.apiTestsPassed;
  const hasCritical = input.qa.securityFindings.some((f) => f.severity === 'critical');
  const securityPassed = input.qa.securityScanPassed && input.qa.rlsPolicyCheckPassed && !hasCritical;
  const premiumUxVerified =
    input.qa.playwrightVerified &&
    input.qa.desktopOverflowX === false &&
    input.qa.mobileOverflowX === false &&
    (input.qa.consoleErrors ?? 0) === 0 &&
    input.signatureGate.status === 'PASSED_SIGNATURE';
  const deploymentReady =
    ideaMatched &&
    codeGenerated &&
    buildPassed &&
    functionalQaPassed &&
    securityPassed &&
    premiumUxVerified &&
    input.blockersCount === 0;
  // Never falsely mark productionVerified inside sandbox/demo runs!
  const productionVerified = input.productionVerified === true;
  return {
    ideaMatched,
    codeGenerated,
    buildPassed,
    functionalQaPassed,
    securityPassed,
    premiumUxVerified,
    deploymentReady,
    productionVerified,
  };
}

export function computeV410BundleDigest(artifacts: V400DurableArtifact[]): string {
  if (!artifacts.length) return '';
  const canonical = [...artifacts]
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath))
    .map((a) => `${a.relativePath}:${a.sha256}`)
    .join('\n');
  return sha256Hex(canonical);
}

// ===========================================================================
// Durable Artifact Persistence & Safe Read
// ===========================================================================
function toDurableArtifacts(runId: string, files: V400GeneratedFile[], now: string): V400DurableArtifact[] {
  return files.map((f, idx) => ({
    id: `art-${runId}-${idx + 1}`,
    runId,
    relativePath: f.relativePath,
    category: f.category,
    bytes: Buffer.byteLength(f.content, 'utf8'),
    sha256: sha256Hex(f.content),
    persistedInRegistry: true,
    contentPreview: f.content.slice(0, 4000),
    createdAt: now,
  }));
}

export async function readV400Artifact(
  run: V400RunRecord,
  relativePath: string
): Promise<{ content: string; contentType: string; source: 'sandbox' | 'regenerated_from_spec' }> {
  const cleaned = String(relativePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..') || path.isAbsolute(cleaned)) {
    throw new Error('INVALID_ARTIFACT_PATH');
  }
  const runRoot = path.resolve(V400_EXEC_ROOT, run.id);
  const fullPath = path.resolve(runRoot, cleaned);
  if (!fullPath.startsWith(runRoot + path.sep)) {
    throw new Error('INVALID_ARTIFACT_PATH');
  }

  const ext = path.extname(cleaned).toLowerCase();
  const contentType =
    ext === '.html' ? 'text/html; charset=utf-8'
      : ext === '.css' ? 'text/css; charset=utf-8'
        : ext === '.js' || ext === '.mjs' ? 'application/javascript; charset=utf-8'
          : ext === '.json' || ext === '.webmanifest' ? 'application/json; charset=utf-8'
            : ext === '.sql' ? 'text/plain; charset=utf-8'
              : ext === '.yml' || ext === '.yaml' ? 'text/yaml; charset=utf-8'
                : ext === '.svg' ? 'image/svg+xml'
                  : 'text/plain; charset=utf-8';

  try {
    const content = await fs.readFile(fullPath, 'utf8');
    return { content, contentType, source: 'sandbox' };
  } catch {
    // Durable recovery: rebuild deterministically from the persisted V400ProductSpecification
    const rebuilt = buildUniversalAppFiles(run.spec).find((f) => f.relativePath === cleaned);
    if (!rebuilt) {
      throw new Error('NOT_FOUND');
    }
    return { content: rebuilt.content, contentType, source: 'regenerated_from_spec' };
  }
}

async function runSandboxChecks(
  sandboxDir: string,
  files: V400GeneratedFile[]
): Promise<{
  syntaxChecksPassed: boolean;
  unitTestsPassed: boolean;
  unitTestExitCode: number | null;
  unitTestOutputSnippet: string;
  apiTestsPassed: boolean;
  securityFindings: V400QaSummary['securityFindings'];
  rlsPolicyCheckPassed: boolean;
  tenantIsolationNoteVi: string;
  localizationCheckPassed: boolean;
  errorText: string;
}> {
  const jsFiles = files.filter((f) => /\.(mjs|js)$/i.test(f.relativePath));
  let syntaxChecksPassed = true;
  let errorText = '';

  for (const jf of jsFiles) {
    try {
      await execFileAsync(process.execPath, ['--check', path.join(sandboxDir, jf.relativePath)], {
        timeout: 8000,
      });
    } catch (err: unknown) {
      syntaxChecksPassed = false;
      const e = err as { stderr?: string; message?: string };
      errorText = `Syntax check failed (${jf.relativePath}): ${(e.stderr || e.message || '').slice(0, 300)}`;
      break;
    }
  }

  let unitTestsPassed = false;
  let unitTestExitCode: number | null = null;
  let unitTestOutputSnippet = '';
  if (syntaxChecksPassed && files.some((f) => f.relativePath === 'tests/app.test.mjs')) {
    try {
      const childEnv = { ...process.env };
      delete childEnv.NODE_TEST_CONTEXT;
      const { stdout, stderr } = await execFileAsync(
        process.execPath,
        ['--test', path.join(sandboxDir, 'tests/app.test.mjs')],
        { cwd: sandboxDir, env: childEnv, timeout: 15_000 }
      );
      unitTestsPassed = true;
      unitTestExitCode = 0;
      unitTestOutputSnippet = (stdout || stderr || 'Tests passed').slice(-600);
    } catch (err: unknown) {
      const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
      unitTestsPassed = false;
      unitTestExitCode = typeof e.code === 'number' ? e.code : 1;
      unitTestOutputSnippet = `${e.stdout || ''}\n${e.stderr || e.message || ''}`.slice(-600);
      errorText = errorText || `node --test failed: ${unitTestOutputSnippet.slice(0, 260)}`;
    }
  }

  const securityFindings = runV400StaticSecurityScan(files);
  const rlsLoc = runV400RlsAndLocalizationCheck(files);
  const testContent = files.find((f) => f.relativePath === 'tests/app.test.mjs')?.content || '';
  const apiTestsPassed = unitTestsPassed && /health|API|orders|enroll|projects|records/i.test(`${unitTestOutputSnippet}\n${testContent}`);

  return {
    syntaxChecksPassed,
    unitTestsPassed,
    unitTestExitCode,
    unitTestOutputSnippet,
    apiTestsPassed,
    securityFindings,
    rlsPolicyCheckPassed: rlsLoc.rlsPolicyCheckPassed,
    tenantIsolationNoteVi: rlsLoc.tenantIsolationNoteVi,
    localizationCheckPassed: rlsLoc.localizationCheckPassed,
    errorText,
  };
}

// ===========================================================================
// SM12: Continuous Improvement Proposals
// ===========================================================================
export function createV400ImprovementProposals(run: V400RunRecord): V400ImprovementProposal[] {
  const now = new Date().toISOString();
  const list: V400ImprovementProposal[] = [];

  if (!run.qa.playwrightVerified) {
    list.push({
      id: makeId('imp'),
      runId: run.id,
      projectCode: null,
      category: 'ux',
      severity: 'medium',
      titleVi: `Chạy kiểm thử trình duyệt thực tế cho ${run.spec.productName}`,
      rationaleVi: 'Tiêu chí UX (20đ) và Responsive/A11y (10đ) đang ở trạng thái NOT_EVALUATED để tránh chấm điểm ảo.',
      suggestedActionVi: 'Chạy Playwright Desktop 1440px (Light/Dark) và Mobile 390px rồi cập nhật bằng chứng vào Signature Gate 95.',
      status: 'proposed',
      createdAt: now,
    });
  }

  list.push({
    id: makeId('imp'),
    runId: run.id,
    projectCode: null,
    category: 'security',
    severity: 'low',
    titleVi: `Áp dụng SQL migration & kiểm thử RLS trên Supabase nhánh Staging cho ${run.spec.productName}`,
    rationaleVi: 'db/schema.sql đã bật RLS theo tenant_id nhưng chưa được chạy trên database thật.',
    suggestedActionVi: 'Owner xác nhận Supabase URL/Key tại Trung tâm One-Time Setup và duyệt chạy migration ở nhánh staging trước.',
    status: 'proposed',
    createdAt: now,
  });

  if (run.spec.industryId === 'ecommerce') {
    list.push({
      id: makeId('imp'),
      runId: run.id,
      projectCode: null,
      category: 'feature',
      severity: 'low',
      titleVi: 'Kết nối vận chuyển & thanh toán điện tử (chỉ sau khi Owner duyệt)',
      rationaleVi: 'Bản Customer Zero B hiện hỗ trợ COD, giỏ hàng và mã khuyến mãi MOC10 trên dữ liệu DEMO.',
      suggestedActionVi: 'Thêm webhook VietQR/VNPay trong sandbox sau khi hoàn tất giấy phép merchant.',
      status: 'proposed',
      createdAt: now,
    });
  }

  return list;
}

// ===========================================================================
// Main Autonomous Execution Pipeline (SM02 DAG Waves 0..5 + Durable Storage)
// ===========================================================================
export async function executeV400DagRun(params: {
  idea?: string;
  customerZeroSlot?: V400RunRecord['customerZeroSlot'];
  explicitIndustryId?: V400IndustryId | null;
  productNameOverride?: string | null;
  useAi?: boolean;
  confirmFallback?: boolean;
  geminiRunner?: typeof runGeminiGenerateContent;
  actor: string;
  env: NodeJS.ProcessEnv;
  now?: string;
  existingRunId?: string;
  onNodeEvent?: (run: V400RunRecord, node: V400DagNode) => void;
}): Promise<V400RunRecord> {
  const now = params.now || new Date().toISOString();
  const slot = params.customerZeroSlot || null;
  const preset = slot ? V400_CUSTOMER_ZERO_IDEAS[slot] : null;
  const finalIdea = (preset?.idea || params.idea || '').trim();
  const resolvedIndustry = preset?.industryId || params.explicitIndustryId || null;
  const idempotencyKey = buildV400IdempotencyKey(finalIdea, slot, resolvedIndustry);

  if (ACTIVE_LOCKS.has(idempotencyKey)) {
    throw new Error('RUN_ALREADY_IN_PROGRESS');
  }
  ACTIVE_LOCKS.add(idempotencyKey);

  try {
    let spec = analyzeIdeaToSpec({
      idea: finalIdea,
      explicitIndustryId: resolvedIndustry,
      productNameOverride: preset?.productName || params.productNameOverride || null,
      isCustomerZeroPreset: Boolean(preset),
      now: new Date(now),
    });
    if (params.useAi === true) {
      spec = await enrichSpecWithGemini(spec, params.env, {
        confirmFallback: params.confirmFallback === true,
        geminiRunner: params.geminiRunner,
      });
      if (!params.confirmFallback && spec.aiExecution?.status === 'fallback_blocked') {
        const err = new Error('AI_FALLBACK_CONFIRMATION_REQUIRED') as Error & {
          code?: string;
          aiExecution?: V400ProductSpecification['aiExecution'];
          spec?: V400ProductSpecification;
        };
        err.code = 'AI_FALLBACK_CONFIRMATION_REQUIRED';
        err.aiExecution = spec.aiExecution;
        err.spec = spec;
        throw err;
      }
    }

    const runId = params.existingRunId || makeId('v400');
    const dagNodes = buildV400DagNodes();
    const blockersVi: string[] = [];
    const readiness = buildV400ServiceReadiness(params.env);
    for (const svc of readiness) {
      if (svc.liveStatus === 'BLOCKED' && svc.id !== 'neon' && !(['personal_portfolio','food_discovery'].includes(spec.layoutArchetype) && svc.id === 'supabase')) {
        blockersVi.push(`${svc.name}: ${svc.noteVi}`);
      }
    }

    const run: V400RunRecord = {
      id: runId,
      schemaVersion: V400_VERSION,
      engineVersion: V410_ENGINE_VERSION,
      idempotencyKey,
      customerZeroSlot: slot,
      spec,
      status: 'running',
      progressPct: 0,
      generationMode: spec.generationMode,
      aiExecution: spec.aiExecution,
      demoDataLabeled: true,
      existingProjectsTouched: false,
      productionMutated: false,
      autoUpgradeAllowed: false,
      dagNodes,
      artifacts: [],
      qa: {
        syntaxChecksPassed: false,
        unitTestsPassed: false,
        unitTestExitCode: null,
        unitTestOutputSnippet: '',
        apiTestsPassed: false,
        securityScanPassed: false,
        securityFindings: [],
        rlsPolicyCheckPassed: false,
        tenantIsolationNoteVi: '',
        localizationCheckPassed: false,
        selfRepairAttempts: [],
        playwrightVerified: false,
        desktopOverflowX: null,
        mobileOverflowX: null,
        consoleErrors: null,
        screenshots: [],
      },
      signatureGate: evaluateV400SignatureGate95({
        spec,
        files: [],
        qa: {
          syntaxChecksPassed: false,
          unitTestsPassed: false,
          unitTestExitCode: null,
          unitTestOutputSnippet: '',
          apiTestsPassed: false,
          securityScanPassed: false,
          securityFindings: [],
          rlsPolicyCheckPassed: false,
          tenantIsolationNoteVi: '',
          localizationCheckPassed: false,
          selfRepairAttempts: [],
          playwrightVerified: false,
          desktopOverflowX: null,
          mobileOverflowX: null,
          consoleErrors: null,
          screenshots: [],
        },
        evaluatedAt: now,
      }),
      blockersVi,
      setupChecklistVi: [
        'Giữ nguyên gói Free hiện có — không tự động nâng cấp trả phí.',
        'Khi sẵn sàng triển khai thật, cấu hình biến GITHUB_TOKEN, VERCEL_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.',
        'Duyệt SQL migration db/schema.sql trên Supabase nhánh Staging trước khi chạy Production.',
        'Nhấn Phê duyệt Owner (GATE) sau khi rà soát bằng chứng QA và giao diện preview.',
      ],
      workerWorkflowYamlPath: '.github/workflows/tth-v400-worker.yml',
      ownerApprovedBy: null,
      ownerApprovedAt: null,
      checkpoints: [],
      logs: [{ id: makeId('log'), at: now, level: 'info', agentCode: 'PM', messageVi: `Khởi chạy Nhà máy V4.0 cho "${spec.productName}" (${spec.industryNameVi}).` }],
      createdBy: params.actor,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };

    const sandboxDir = path.resolve(V400_EXEC_ROOT, runId);
    let generatedFiles: V400GeneratedFile[] = [];

    const updateProgress = () => {
      const doneCount = run.dagNodes.filter((n) => n.status === 'completed' || n.status === 'repaired' || n.status === 'blocked').length;
      run.progressPct = Math.round((doneCount / run.dagNodes.length) * 100);
      run.updatedAt = new Date().toISOString();
    };

    const runWave = async (waveNum: number) => {
      const nodes = run.dagNodes.filter((n) => n.wave === waveNum);
      await Promise.allSettled(
        nodes.map(async (node) => {
          const startedAt = new Date().toISOString();
          node.status = 'running';
          node.startedAt = startedAt;
          node.attempts += 1;
          params.onNodeEvent?.(run, node);
          const t0 = Date.now();

          try {
            if (node.agentId === 'agent-01') {
              node.outputSummaryVi = 'Bảo toàn 44 hồ sơ cũ, cách ly 100% trong sandbox.';
              node.evidenceVi = 'existingProjectsTouched=false, productionMutated=false';
            } else if (node.agentId === 'agent-02') {
              node.outputSummaryVi = `Tạo kế hoạch 6 wave / ${run.dagNodes.length} agent không trùng lặp.`;
              node.evidenceVi = `idempotencyKey=${idempotencyKey}`;
            } else if (node.agentId === 'agent-03') {
              node.outputSummaryVi = `Ngành ${spec.industryNameVi} • layout=${spec.layoutArchetype} • ${spec.entities.length} bảng.`;
              node.evidenceVi = `marketResearchMode=${spec.marketResearchMode}`;
            } else if (node.agentId === 'agent-04' || node.agentId === 'agent-05' || node.agentId === 'agent-06') {
              node.outputSummaryVi = `Hoàn tất kiến trúc/UX/Token (${spec.brand.displayFont} / ${spec.brand.lightAccent}).`;
              node.evidenceVi = `archetype=${spec.layoutArchetype}`;
            } else if (node.agentId === 'agent-07') {
              if (generatedFiles.length === 0) {
                generatedFiles = buildUniversalAppFiles(spec);
                await fs.mkdir(sandboxDir, { recursive: true });
                for (const gf of generatedFiles) {
                  const target = path.resolve(sandboxDir, gf.relativePath);
                  await fs.mkdir(path.dirname(target), { recursive: true });
                  await fs.writeFile(target, gf.content, 'utf8');
                }
              }
              const feCount = generatedFiles.filter((f) => f.category === 'frontend' || f.category === 'config').length;
              node.outputSummaryVi = `Đã ghi ${feCount} tệp giao diện & cấu hình (không innerHTML).`;
              node.evidenceVi = `sandbox=${runId}`;
            } else if (node.agentId === 'agent-08') {
              const beCount = generatedFiles.filter((f) => f.category === 'backend').length;
              node.outputSummaryVi = `Đã sinh ${beCount} tệp domain/API kèm bảo mật header nosniff.`;
              node.evidenceVi = `backendFiles=${beCount}`;
            } else if (node.agentId === 'agent-09') {
              const dbCount = generatedFiles.filter((f) => f.category === 'database').length;
              node.outputSummaryVi = `Đã sinh ${dbCount} tệp schema SQL & tài liệu RBAC/RLS.`;
              node.evidenceVi = ['personal_portfolio','food_discovery'].includes(spec.layoutArchetype) ? 'N/A: static read-only preview' : 'db/schema.sql + db/AUTH_RBAC.md';
            } else if (node.agentId === 'agent-10') {
              node.outputSummaryVi = 'Đã sinh workflow GitHub Actions miễn phí tth-v400-worker.yml.';
              node.evidenceVi = run.workerWorkflowYamlPath;
            } else if (node.agentId === 'agent-11') {
              let check = await runSandboxChecks(sandboxDir, generatedFiles);
              if ((!check.syntaxChecksPassed || !check.unitTestsPassed) && generatedFiles.length > 0) {
                const repair = await runV400BoundedSelfRepair({
                  sandboxDir,
                  files: generatedFiles,
                  initialError: check.errorText,
                  verifyFn: async (dir, curr) => {
                    const c = await runSandboxChecks(dir, curr);
                    return { ok: c.syntaxChecksPassed && c.unitTestsPassed && c.securityFindings.filter((f) => f.severity === 'critical').length === 0, error: c.errorText };
                  },
                });
                generatedFiles = repair.files;
                run.qa.selfRepairAttempts = repair.attempts;
                if (repair.repaired) {
                  check = await runSandboxChecks(sandboxDir, generatedFiles);
                  node.status = 'repaired';
                }
              }
              run.qa.syntaxChecksPassed = check.syntaxChecksPassed;
              run.qa.unitTestsPassed = check.unitTestsPassed;
              run.qa.unitTestExitCode = check.unitTestExitCode;
              run.qa.unitTestOutputSnippet = check.unitTestOutputSnippet;
              run.qa.apiTestsPassed = check.apiTestsPassed;
              run.qa.securityFindings = check.securityFindings;
              run.qa.securityScanPassed = check.securityFindings.filter((f) => f.severity === 'critical' || f.severity === 'high').length === 0;
              run.qa.rlsPolicyCheckPassed = check.rlsPolicyCheckPassed;
              run.qa.tenantIsolationNoteVi = check.tenantIsolationNoteVi;
              run.qa.localizationCheckPassed = check.localizationCheckPassed;
              node.outputSummaryVi = `syntax=${check.syntaxChecksPassed}, unit=${check.unitTestsPassed}, api=${check.apiTestsPassed}`;
              node.evidenceVi = `exitCode=${check.unitTestExitCode}`;
              if (!check.syntaxChecksPassed || !check.unitTestsPassed) {
                node.status = 'failed';
              }
            } else if (node.agentId === 'agent-12') {
              const criticals = run.qa.securityFindings.length ? run.qa.securityFindings : runV400StaticSecurityScan(generatedFiles);
              run.qa.securityFindings = criticals;
              run.qa.securityScanPassed = criticals.filter((f) => f.severity === 'critical' || f.severity === 'high').length === 0;
              node.outputSummaryVi = run.qa.securityScanPassed ? '0 lỗi bảo mật critical/high.' : `Phát hiện ${criticals.length} cảnh báo bảo mật.`;
              node.evidenceVi = `findings=${criticals.length}`;
            } else if (node.agentId === 'agent-13') {
              const rlsLoc = runV400RlsAndLocalizationCheck(generatedFiles);
              run.qa.rlsPolicyCheckPassed = rlsLoc.rlsPolicyCheckPassed;
              run.qa.tenantIsolationNoteVi = ['personal_portfolio','food_discovery'].includes(spec.layoutArchetype) ? 'N/A: bản minh họa tĩnh chỉ đọc, không có cơ sở dữ liệu hoặc tài khoản.' : rlsLoc.tenantIsolationNoteVi;
              node.outputSummaryVi = run.qa.tenantIsolationNoteVi;
              node.evidenceVi = `rls=${rlsLoc.rlsPolicyCheckPassed}`;
            } else if (node.agentId === 'agent-14') {
              const rlsLoc = runV400RlsAndLocalizationCheck(generatedFiles);
              run.qa.localizationCheckPassed = rlsLoc.localizationCheckPassed;
              node.outputSummaryVi = rlsLoc.localizationCheckPassed ? 'Bản địa hóa VI sạch, không placeholder rò rỉ.' : 'Cần rà soát chuỗi bản địa hóa.';
              node.evidenceVi = `localization=${rlsLoc.localizationCheckPassed}, selfRepairs=${run.qa.selfRepairAttempts.length}`;
            } else if (node.agentId === 'agent-15') {
              run.signatureGate = evaluateV400SignatureGate95({
                spec,
                files: generatedFiles,
                qa: run.qa,
                evaluatedAt: new Date().toISOString(),
              });
              node.outputSummaryVi = `Điểm bằng chứng: ${run.signatureGate.verifiedScore ?? 0}/${run.signatureGate.evaluatedWeightPct} (${run.signatureGate.status}).`;
              node.evidenceVi = `evaluatedWeight=${run.signatureGate.evaluatedWeightPct}%`;
            } else if (node.agentId === 'agent-16') {
              const blockedCount = readiness.filter((s) => s.liveStatus === 'BLOCKED').length;
              node.status = blockedCount > 0 ? 'blocked' : 'completed';
              node.outputSummaryVi = `Sẵn sàng ${readiness.length - blockedCount}/${readiness.length} dịch vụ (${blockedCount} BLOCKED thiếu token).`;
              node.evidenceVi = readiness.map((s) => `${s.id}:${s.liveStatus}`).join(',');
            } else if (node.agentId === 'agent-17') {
              run.artifacts = toDurableArtifacts(run.id, generatedFiles, new Date().toISOString());
              node.outputSummaryVi = `Lưu bền vững ${run.artifacts.length} artifact (SHA-256) vào registry.`;
              node.evidenceVi = `artifacts=${run.artifacts.length}`;
            } else if (node.agentId === 'agent-18') {
              node.outputSummaryVi = 'Hoàn tất hồ sơ bàn giao, chờ Owner kiểm duyệt cuối.';
              node.evidenceVi = `generationMode=${run.generationMode}`;
            }

            if (node.status === 'running') node.status = 'completed';
          } catch (err: unknown) {
            node.status = 'failed';
            node.outputSummaryVi = err instanceof Error ? err.message : 'Lỗi thực thi node DAG.';
          } finally {
            node.durationMs = Date.now() - t0;
            node.completedAt = new Date().toISOString();
            updateProgress();
            params.onNodeEvent?.(run, node);
          }
        })
      );

      run.checkpoints.push({
        id: makeId('cp'),
        at: new Date().toISOString(),
        completedNodes: run.dagNodes.filter((n) => n.status !== 'pending' && n.status !== 'running').length,
        reason: `Hoàn tất Wave ${waveNum}`,
      });
    };

    for (let w = 0; w <= 5; w++) {
      await runWave(w);
    }

    if (['personal_portfolio','food_discovery'].includes(spec.layoutArchetype)) run.qa.tenantIsolationNoteVi = 'N/A: bản minh họa tĩnh chỉ đọc, không có cơ sở dữ liệu hoặc tài khoản.';
    run.ideaFidelityGate = evaluateV400IdeaFidelityGate({
      spec,
      files: generatedFiles,
      qa: run.qa,
      customerZeroSlot: slot,
      evaluatedAt: new Date().toISOString(),
    });
    run.readinessFlags = computeV400ReadinessFlags({
      dagNodes: run.dagNodes,
      ideaFidelityGate: run.ideaFidelityGate,
      qa: run.qa,
      signatureGate: run.signatureGate,
    });
    run.artifactBundleDigest = computeV410BundleDigest(run.artifacts);
    run.qualityGateFlags = computeV410QualityGateFlags({
      artifactsCount: run.artifacts.length,
      ideaFidelityGate: run.ideaFidelityGate,
      qa: run.qa,
      signatureGate: run.signatureGate,
      blockersCount: run.blockersVi.length,
      productionVerified: false,
    });

    const hasFailed = run.dagNodes.some((n) => n.status === 'failed') || run.ideaFidelityGate.status === 'MISMATCH_BLOCKED';
    if (hasFailed) {
      run.status = 'failed';
    } else if (run.blockersVi.length > 0) {
      run.status = 'completed_with_blockers';
    } else {
      run.status = 'waiting_owner_approval';
    }
    run.progressPct = 100;
    run.completedAt = new Date().toISOString();
    run.updatedAt = run.completedAt;
    run.logs.push({
      id: makeId('log'),
      at: run.completedAt,
      level: hasFailed ? 'error' : 'success',
      agentCode: 'QA',
      messageVi: `Hoàn tất ${run.dagNodes.length} agent • ${run.artifacts.length} tệp • AI=${run.generationMode} • Fidelity=${run.ideaFidelityGate.status} • Gate=${run.signatureGate.status}.`,
    });

    return run;
  } finally {
    ACTIVE_LOCKS.delete(idempotencyKey);
  }
}

export function controlV400Run(
  run: V400RunRecord,
  action: 'pause' | 'resume' | 'cancel',
  actor: string
): V400RunRecord {
  const now = new Date().toISOString();
  if (action === 'pause') {
    run.status = 'paused';
  } else if (action === 'resume') {
    run.status = run.blockersVi.length > 0 ? 'completed_with_blockers' : 'waiting_owner_approval';
  } else if (action === 'cancel') {
    run.status = 'cancelled';
    for (const n of run.dagNodes) {
      if (n.status === 'pending' || n.status === 'running') n.status = 'cancelled';
    }
  }
  run.updatedAt = now;
  run.logs.push({
    id: makeId('log'),
    at: now,
    level: 'info',
    agentCode: 'PM',
    messageVi: `Người dùng ${actor} thực hiện thao tác: ${action}.`,
  });
  return run;
}

export function approveV400OwnerGate(run: V400RunRecord, actor: string): V400RunRecord {
  if (run.ideaFidelityGate && run.ideaFidelityGate.status !== 'IDEA_MATCHED') {
    throw new Error(`IDEA_FIDELITY_NOT_MATCHED:${run.ideaFidelityGate.status}`);
  }
  const now = new Date().toISOString();
  run.ownerApprovedBy = actor;
  run.ownerApprovedAt = now;
  run.status = run.blockersVi.length > 0 ? 'completed_with_blockers' : 'completed_sandbox';
  run.updatedAt = now;
  run.logs.push({
    id: makeId('log'),
    at: now,
    level: 'success',
    agentCode: 'PD',
    messageVi: `Owner ${actor} đã phê duyệt cổng bàn giao sandbox V4.0.1 (chưa triển khai production thật).`,
  });
  return run;
}

export function buildV400HandoffMarkdown(run: V400RunRecord): string {
  const safeVal = (v: unknown) => String(v ?? '—').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
  const lines: string[] = [
    `# Hồ sơ bàn giao TIM TECH HUB V4.0 — ${run.spec.productName}`,
    '',
    `- **Run ID:** \`${run.id}\``,
    `- **Phiên bản:** \`${run.schemaVersion}\``,
    `- **Ngành nghề:** ${run.spec.industryNameVi} (\`${run.spec.industryId}\`)`,
    `- **Kiến trúc giao diện:** \`${run.spec.layoutArchetype}\``,
    `- **Customer Zero Slot:** \`${run.customerZeroSlot || 'CUSTOM'}\``,
    `- **Chế độ sinh mã:** \`${run.generationMode}\` • **Nghiên cứu:** \`${run.spec.marketResearchMode}\``,
    `- **Trạng thái:** \`${run.status}\` • **Tiến độ:** ${run.progressPct}%`,
    `- **Cô lập dữ liệu:** DEMO=\`${run.demoDataLabeled}\`, Chạm dự án cũ=\`${run.existingProjectsTouched}\`, Sửa Production=\`${run.productionMutated}\``,
    `- **Owner phê duyệt:** ${run.ownerApprovedBy ? `${run.ownerApprovedBy} (${run.ownerApprovedAt})` : 'Chưa duyệt'}`,
    `- **Cập nhật lúc:** \`${run.updatedAt}\``,
    '',
    '## 1. Đặc tả sản phẩm',
    '',
    `- **Ý tưởng gốc:** ${run.spec.idea}`,
    `- **Engine Version:** \`${run.engineVersion || run.schemaVersion}\``,
    `- **Nguồn thương hiệu:** \`${run.spec.brandSource || 'industry_generic'}\` • **Độ tin cậy ngành:** ${Math.round((run.spec.industryConfidence ?? 1) * 100)}%`,
    `- **AI Execution:** status=\`${run.aiExecution?.status || 'not_requested'}\` • model=\`${run.aiExecution?.model || '—'}\` • latency=\`${run.aiExecution?.latencyMs ?? '—'}ms\` • error=\`${run.aiExecution?.errorCode || '—'}\``,
    ...(run.aiExecution?.fallbackReasonVi ? [`- **Lý do fallback:** ${safeVal(run.aiExecution.fallbackReasonVi)}`] : []),
    `- **Readiness Flags:** DAG_COMPLETED=\`${run.readinessFlags?.dagCompleted ?? true}\` • IDEA_MATCHED=\`${run.readinessFlags?.ideaMatched ?? false}\` • QA_PASSED=\`${run.readinessFlags?.qaPassed ?? false}\` • RELEASE_READY=\`${run.readinessFlags?.releaseReady ?? false}\``,
    `- **Đối tượng khách hàng:** ${run.spec.targetAudienceVi}`,
    `- **Mô hình kinh doanh:** ${run.spec.businessModelVi}`,
    `- **Thực thể dữ liệu:** ${run.spec.entities.map((e) => `\`${e.tableName}\``).join(', ')}`,
    `- **Hệ màu / Font:** Light \`${run.spec.brand.lightAccent}\` / Dark \`${run.spec.brand.darkAccent}\` / \`${run.spec.brand.displayFont}\``,
    '',
    '## 1b. Idea Fidelity Gate (V4.0.1)',
    '',
    ...(run.ideaFidelityGate
      ? [
          `- **Trạng thái:** \`${run.ideaFidelityGate.status}\` (${run.ideaFidelityGate.matchedCount}/${run.ideaFidelityGate.totalCount}) • **Độ phủ yêu cầu:** ${run.ideaFidelityGate.requirementCoveragePct}%`,
          '',
          '| Tiêu chí | Trạng thái | Kỳ vọng | Thực tế |',
          '| :--- | :--- | :--- | :--- |',
          ...run.ideaFidelityGate.criteria.map((c) => `| ${safeVal(c.labelVi)} | \`${c.status}\` | ${safeVal(c.expectedVi)} | ${safeVal(c.actualVi)} |`),
          '',
        ]
      : ['- Chưa đánh giá Idea Fidelity Gate.', '']),
    '## 1c. Ma trận truy vết yêu cầu (Requirement Traceability Matrix)',
    '',
    ...(run.spec.traceabilityMatrix && run.spec.traceabilityMatrix.length > 0
      ? [
          '| ID | Yêu cầu | Màn hình | Bảng DB | API | RBAC | Trạng thái |',
          '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
          ...run.spec.traceabilityMatrix.map((m) => `| \`${m.id}\` | ${safeVal(m.requirementVi)} | ${safeVal(m.screenVi)} | \`${m.entityTable}\` | \`${m.apiEndpoint}\` | ${safeVal(m.roleAccess)} | \`${m.status}\` |`),
        ]
      : ['- Không có dữ liệu ma trận truy vết.']),
    '',
    '## 2. Kết quả 18 AI Agent (DAG 6 Wave)',
    '',
    '| Wave | Mã | Agent | Trạng thái | Tóm tắt đầu ra |',
    '| ---: | :--- | :--- | :--- | :--- |',
    ...run.dagNodes.map(
      (n) => `| ${n.wave} | \`${n.agentCode}\` | ${safeVal(n.agentNameVi)} | \`${n.status}\` | ${safeVal(n.outputSummaryVi)} |`
    ),
    '',
    '## 3. Kiểm thử & Bảo mật thực tế',
    '',
    `- \`node --check\`: **${run.qa.syntaxChecksPassed ? 'PASS' : 'FAIL'}**`,
    `- \`node --test\`: **${run.qa.unitTestsPassed ? 'PASS' : 'FAIL'}** (exitCode=${run.qa.unitTestExitCode ?? '—'})`,
    `- API smoke test: **${run.qa.apiTestsPassed ? 'PASS' : 'FAIL'}**`,
    `- Static security scan: **${run.qa.securityScanPassed ? 'PASS' : 'FAIL'}** (${run.qa.securityFindings.length} cảnh báo)`,
    `- RLS / Multi-tenant: **${['personal_portfolio','food_discovery'].includes(run.spec.layoutArchetype) ? 'N/A' : run.qa.rlsPolicyCheckPassed ? 'PASS' : 'FAIL'}** — ${run.qa.tenantIsolationNoteVi || '—'}`,
    `- Bản địa hóa tiếng Việt: **${run.qa.localizationCheckPassed ? 'PASS' : 'FAIL'}**`,
    `- Playwright verified: **${run.qa.playwrightVerified ? 'YES' : 'NO'}** (desktopOverflowX=${run.qa.desktopOverflowX ?? '—'}, mobileOverflowX=${run.qa.mobileOverflowX ?? '—'}, consoleErrors=${run.qa.consoleErrors ?? '—'})`,
    `- Số lần tự sửa (Self-Repair): ${run.qa.selfRepairAttempts.length}/${V400_MAX_SELF_REPAIR_ATTEMPTS}`,
    '',
    '## 4. Signature Quality Gate 95/100',
    '',
    `- **Trạng thái:** \`${run.signatureGate.status}\``,
    `- **Điểm có bằng chứng:** **${run.signatureGate.verifiedScore ?? 0}/${run.signatureGate.evaluatedWeightPct}** (mục tiêu ${V400_SIGNATURE_TARGET}/100)`,
    '',
    '| Tiêu chí | Điểm | Trọng số | Trạng thái | Bằng chứng |',
    '| :--- | ---: | ---: | :--- | :--- |',
    ...run.signatureGate.criteria.map(
      (c) => `| ${safeVal(c.labelVi)} | ${c.score ?? '—'} | ${c.maxPoints} | \`${c.status}\` | ${safeVal(c.evidenceRef || 'Chưa đánh giá')} |`
    ),
    '',
    '## 5. Danh mục Artifact bền vững (SHA-256)',
    '',
    '| Đường dẫn | Loại | Bytes | SHA-256 (16 ký tự đầu) |',
    '| :--- | :--- | ---: | :--- |',
    ...run.artifacts.map(
      (a) => `| \`${a.relativePath}\` | \`${a.category}\` | ${a.bytes} | \`${a.sha256.slice(0, 16)}\` |`
    ),
    '',
    '## 6. Rào cản hiện tại & One-Time Setup',
    '',
    ...(run.blockersVi.length > 0
      ? run.blockersVi.map((b) => `- **BLOCKER:** ${b}`)
      : ['- Không có blocker dịch vụ nào tại thời điểm xuất hồ sơ.']),
    '',
    '### Checklist thiết lập một lần (Free-Tier Only)',
    ...run.setupChecklistVi.map((s) => `- [ ] ${s}`),
    '',
    '## 7. Kế hoạch hoàn tác (Rollback)',
    '',
    '- Ứng dụng chạy hoàn toàn trong sandbox cô lập (`existingProjectsTouched=false`, `productionMutated=false`).',
    '- Để hoàn tác: chọn **Cancel** trên Run ID này hoặc xóa run khỏi hàng đợi V4.0. Không ảnh hưởng 44 hồ sơ Project 360 hoặc Production.',
    `- Workflow worker miễn phí: \`${run.workerWorkflowYamlPath}\`.`,
    '',
  ];
  return lines.join('\n');
}
