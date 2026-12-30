import crypto from 'node:crypto';
import type {
  AuditFindingStatus,
  ConnectionCenterLayerMetric,
  ConnectionCenterReport,
  ConsolidatedPortfolioAuditReport,
  EnvImportAuditEntry,
  EvidenceConfidence,
  FixPlanReport,
  GoLiveAssessmentReport,
  HubStore,
  ModeOutputKind,
  ModeSpecificOutput,
  NormalizedProjectContext,
  OneCommandMode,
  OneCommandScope,
  OperateMonitorReport,
  OwnerCheckpointCategory,
  OwnerCheckpointCenterReport,
  OwnerCheckpointClassifiedItem,
  Project,
  ProjectRegistryClass,
  SetupEngineIntegrationId,
  SetupEngineIntegrationRow,
  SetupEngineProjectPlan,
  SetupEngineStep,
  SetupStep12State,
  TechnicalAuditFinding,
  TechnicalAuditReport,
  UpgradeGapReport,
  V38BatchAuditItem,
  V38BatchAuditJob,
} from './src/types.ts';
import {
  computeProjectVerificationMatrix,
  getCanonicalRegistryEntry,
  resolveSharedPlatformPartner,
} from './resourceEngine.ts';
import { OPS_AGENT_ROLES_18 } from './operationsEngine.ts';
import { containsPlaintextSecret, redactSecrets } from './security.ts';

export const V38_VERSION = '3.8.2.1';
export const EVIDENCE_STALE_THRESHOLD_MS = 6 * 60 * 60 * 1000; // 6 hours

export const MODE_TO_OUTPUT_KIND: Record<OneCommandMode, ModeOutputKind> = {
  new_project: 'BUSINESS_BLUEPRINT',
  upgrade_project: 'UPGRADE_GAP_PLAN',
  audit_project: 'TECHNICAL_AUDIT',
  fix_project: 'INCIDENT_FIX_PLAN',
  golive_project: 'GOLIVE_ASSESSMENT',
  operate_project: 'OPERATIONAL_REPORT',
};

export const FORBIDDEN_AUDIT_BLUEPRINT_KEYS = [
  'market',
  'customers',
  'competitors',
  'businessModel',
  'positioning',
  'estimatedCostUsd',
  'businessArch',
  'uiUxPlan',
] as const;

export const ONE_TIME_SETUP_INTEGRATIONS_9: Array<{
  id: SetupEngineIntegrationId;
  label: string;
  envNames: string[];
  serviceMatchIds: string[];
  defaultRequiredForActive: boolean;
}> = [
  { id: 'github', label: 'GitHub', envNames: ['GITHUB_TOKEN', 'GITHUB_OWNER'], serviceMatchIds: ['github'], defaultRequiredForActive: true },
  { id: 'vercel', label: 'Vercel', envNames: ['VERCEL_TOKEN', 'VERCEL_TEAM_ID'], serviceMatchIds: ['vercel'], defaultRequiredForActive: true },
  { id: 'supabase', label: 'Supabase', envNames: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'], serviceMatchIds: ['supabase'], defaultRequiredForActive: false },
  { id: 'firebase', label: 'Firebase', envNames: ['FIREBASE_PROJECT_ID', 'FIREBASE_SERVICE_ACCOUNT'], serviceMatchIds: ['firebase'], defaultRequiredForActive: false },
  { id: 'gemini', label: 'Gemini AI', envNames: ['GEMINI_API_KEY'], serviceMatchIds: ['gemini'], defaultRequiredForActive: false },
  { id: 'google_drive', label: 'Google Drive', envNames: ['GOOGLE_DRIVE_FOLDER_ID', 'GOOGLE_CLIENT_ID'], serviceMatchIds: ['google_drive', 'drive'], defaultRequiredForActive: false },
  { id: 'payos', label: 'PayOS', envNames: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'], serviceMatchIds: ['payos'], defaultRequiredForActive: false },
  { id: 'n8n', label: 'n8n Automation', envNames: ['N8N_BASE_URL', 'N8N_API_KEY'], serviceMatchIds: ['n8n'], defaultRequiredForActive: false },
  { id: 'postiz', label: 'Postiz Social', envNames: ['POSTIZ_BASE_URL', 'POSTIZ_API_KEY'], serviceMatchIds: ['postiz'], defaultRequiredForActive: false },
];

export const OWNER_CHECKPOINT_CATEGORY_LABELS_VI: Record<OwnerCheckpointCategory, string> = {
  missing_permission: 'Thiếu quyền truy cập',
  missing_credentials: 'Thiếu khóa / credentials',
  ambiguous_resource_mapping: 'Ánh xạ tài nguyên chưa rõ ràng',
  otp_account_verification: 'Xác minh tài khoản / OTP',
  paid_service_approval: 'Duyệt chi phí / dịch vụ trả phí',
  production_change_approval: 'Duyệt thay đổi Production',
};

function makeV38Id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function normalizeOneCommandScope(params: {
  explicitScope?: string | null;
  mode: OneCommandMode;
  targetProjectId?: string | null;
  selectedProjectIds?: string[] | null;
  requestText?: string;
}): OneCommandScope {
  const raw = (params.explicitScope || '').trim().toUpperCase();
  if (
    raw === 'SINGLE_PROJECT' ||
    raw === 'SELECTED_PROJECTS' ||
    raw === 'ALL_ACTIVE_PROJECTS' ||
    raw === 'NEW_PROJECT'
  ) {
    return raw;
  }
  if (params.mode === 'new_project') {
    return 'NEW_PROJECT';
  }
  if (Array.isArray(params.selectedProjectIds) && params.selectedProjectIds.some((id) => String(id || '').trim())) {
    return 'SELECTED_PROJECTS';
  }
  if (params.targetProjectId) {
    return 'SINGLE_PROJECT';
  }
  const norm = (params.requestText || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  if (
    /\b(toan bo|tat ca|all active|ecosystem|he sinh thai|20 du an|44 du an|portfolio)\b/.test(norm)
  ) {
    return 'ALL_ACTIVE_PROJECTS';
  }
  return params.mode === 'audit_project' || params.mode === 'operate_project'
    ? 'ALL_ACTIVE_PROJECTS'
    : 'SINGLE_PROJECT';
}

export interface ScopeResolutionResult {
  scope: OneCommandScope;
  targetProjects: Project[];
  excludedProjects: Array<{ projectId: string; projectCode: string; reason: string }>;
  excludedReasonsSummary: Record<string, number>;
  canonicalTotal: number;
  nonDeletedTotal: number;
  trashedCount: number;
}

/**
 * Resolves execution scope strictly from the canonical registry.
 * Never hardcodes project arrays; excludes archived/merged/deleted/non-software unless explicitly requested.
 * Explicitly separates trashed (isDeleted) records from canonical non-deleted exclusions.
 */
export function resolveOneCommandScope(params: {
  store: HubStore;
  scope: OneCommandScope;
  targetProjectId?: string | null;
  selectedProjectIds?: string[] | null;
  includeNonSoftware?: boolean;
}): ScopeResolutionResult {
  const { store, scope, targetProjectId, selectedProjectIds, includeNonSoftware } = params;
  const excludedProjects: Array<{ projectId: string; projectCode: string; reason: string }> = [];
  const excludedReasonsSummary: Record<string, number> = {};
  const trashedCount = store.projects.filter((p) => p.isDeleted).length;
  const nonDeletedTotal = store.projects.length - trashedCount;
  const canonicalTotal = store.projects.filter(
    (p) => !p.isDeleted && Boolean(getCanonicalRegistryEntry(p.code))
  ).length;

  const recordExcluded = (p: Project, reason: string) => {
    excludedProjects.push({ projectId: p.id, projectCode: p.code, reason });
    excludedReasonsSummary[reason] = (excludedReasonsSummary[reason] || 0) + 1;
  };

  if (scope === 'NEW_PROJECT') {
    return {
      scope,
      targetProjects: [],
      excludedProjects,
      excludedReasonsSummary,
      canonicalTotal,
      nonDeletedTotal,
      trashedCount,
    };
  }

  if (scope === 'SINGLE_PROJECT') {
    const match = targetProjectId
      ? store.projects.find(
          (p) => !p.isDeleted && (p.id === targetProjectId || p.code.toLowerCase() === targetProjectId.toLowerCase())
        )
      : undefined;
    return {
      scope,
      targetProjects: match ? [match] : [],
      excludedProjects,
      excludedReasonsSummary,
      canonicalTotal,
      nonDeletedTotal,
      trashedCount,
    };
  }

  if (scope === 'SELECTED_PROJECTS') {
    const wanted = new Set(
      (selectedProjectIds || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean)
    );
    const chosen: Project[] = [];
    for (const p of store.projects) {
      const matches = wanted.has(p.id.toLowerCase()) || wanted.has(p.code.toLowerCase());
      if (p.isDeleted) {
        if (matches) {
          recordExcluded(p, 'deleted');
        }
        continue;
      }
      if (matches) {
        const reg = getCanonicalRegistryEntry(p.code);
        const cls = reg?.registryClass || p.resources?.registryClass || 'active';
        if (!includeNonSoftware && cls === 'non_software') {
          recordExcluded(p, 'non_software');
          continue;
        }
        chosen.push(p);
      }
    }
    return {
      scope,
      targetProjects: chosen,
      excludedProjects,
      excludedReasonsSummary,
      canonicalTotal,
      nonDeletedTotal,
      trashedCount,
    };
  }

  // ALL_ACTIVE_PROJECTS: resolved strictly from canonical registry
  const activeTargets: Project[] = [];
  for (const p of store.projects) {
    if (p.isDeleted) {
      recordExcluded(p, 'deleted');
      continue;
    }
    const lc = (p.status || '').toLowerCase();
    if (lc === 'archived') {
      recordExcluded(p, 'archived');
      continue;
    }
    const reg = getCanonicalRegistryEntry(p.code);
    const cls: ProjectRegistryClass = reg?.registryClass || p.resources?.registryClass || 'active';
    if (cls === 'active') {
      activeTargets.push(p);
    } else if (includeNonSoftware && cls === 'non_software') {
      activeTargets.push(p);
    } else {
      recordExcluded(p, cls);
    }
  }

  return {
    scope: 'ALL_ACTIVE_PROJECTS',
    targetProjects: activeTargets,
    excludedProjects,
    excludedReasonsSummary,
    canonicalTotal,
    nonDeletedTotal,
    trashedCount,
  };
}

/**
 * Approval Policy (Section B):
 * Read-only audits and monitoring NEVER require GATE_01 approval.
 */
export function requiresGate01ForMode(mode: OneCommandMode): boolean {
  return mode === 'new_project';
}

export function isReadOnlyOneCommandMode(mode: OneCommandMode): boolean {
  return mode === 'audit_project' || mode === 'operate_project';
}

/**
 * Evaluates evidence timestamp freshness honestly.
 */
export function evaluateTimestampFreshness(
  checkedAtIso: string | null | undefined,
  nowMs = Date.now(),
  thresholdMs = EVIDENCE_STALE_THRESHOLD_MS
): { freshness: 'FRESH' | 'STALE' | 'UNKNOWN'; ageMs: number | null } {
  if (!checkedAtIso) return { freshness: 'UNKNOWN', ageMs: null };
  const parsed = Date.parse(checkedAtIso);
  if (!Number.isFinite(parsed)) return { freshness: 'UNKNOWN', ageMs: null };
  const ageMs = Math.max(0, nowMs - parsed);
  return { freshness: ageMs > thresholdMs ? 'STALE' : 'FRESH', ageMs };
}

function getAgentLabel(agentId: string): string {
  const found = OPS_AGENT_ROLES_18.find((r) => r.id === agentId || r.code === agentId);
  return found ? `${found.nameVi} (${found.code})` : agentId;
}

export interface RuntimeCapabilitySnapshot {
  appMode: string;
  persistenceMode: string;
  dbReady: boolean;
  dbHealthy: boolean;
  supabaseProjectHost: string | null;
  geminiModelLabel: string;
  geminiConfigured: boolean;
  githubTokenPresent?: boolean;
  vercelTokenPresent?: boolean;
}

/**
 * Strict sanitizer preventing AI analysis from forging VERIFIED claims
 * or sneaking business Blueprint fields into technical audits.
 */
export function sanitizeAiAnalysisNote(rawNote: string | null | undefined): string | null {
  if (!rawNote) return null;
  let cleaned = redactSecrets(String(rawNote)).trim();
  if (!cleaned) return null;
  // Prevent AI prose from falsely stamping machine verification badges
  cleaned = cleaned.replace(/\[VERIFIED\]/gi, '[AI_NOTE]');
  cleaned = cleaned.replace(/\bVERIFIED\s*:/gi, 'AI nhận xét:');
  return cleaned.slice(0, 1200);
}

/**
 * Removes any forbidden Blueprint keys if a caller ever attempts to merge AI objects.
 */
export function stripBlueprintKeysFromAudit<T extends Record<string, unknown>>(obj: T): T {
  const copy: Record<string, unknown> = { ...obj };
  for (const key of FORBIDDEN_AUDIT_BLUEPRINT_KEYS) {
    if (key in copy) delete copy[key];
  }
  return copy as T;
}

export function buildModeJsonSchema(mode: OneCommandMode): Record<string, unknown> {
  switch (mode) {
    case 'audit_project':
      return {
        type: 'object',
        properties: {
          aiAnalysisNote: { type: 'string' },
          additionalRisks: { type: 'array', items: { type: 'string' } },
          prioritizedActions: { type: 'array', items: { type: 'string' } },
        },
        required: ['aiAnalysisNote', 'additionalRisks', 'prioritizedActions'],
      };
    case 'upgrade_project':
      return {
        type: 'object',
        properties: {
          aiAnalysisNote: { type: 'string' },
          upgradeSteps: { type: 'array', items: { type: 'string' } },
          regressionRisks: { type: 'array', items: { type: 'string' } },
        },
        required: ['aiAnalysisNote', 'upgradeSteps', 'regressionRisks'],
      };
    case 'fix_project':
      return {
        type: 'object',
        properties: {
          aiAnalysisNote: { type: 'string' },
          rootCauseHypotheses: { type: 'array', items: { type: 'string' } },
          isolatedRepairSteps: { type: 'array', items: { type: 'string' } },
          verificationChecklist: { type: 'array', items: { type: 'string' } },
        },
        required: ['aiAnalysisNote', 'rootCauseHypotheses', 'isolatedRepairSteps', 'verificationChecklist'],
      };
    case 'golive_project':
      return {
        type: 'object',
        properties: {
          aiAnalysisNote: { type: 'string' },
          preReleaseChecklist: { type: 'array', items: { type: 'string' } },
          ownerSignOffRequired: { type: 'array', items: { type: 'string' } },
        },
        required: ['aiAnalysisNote', 'preReleaseChecklist', 'ownerSignOffRequired'],
      };
    case 'operate_project':
      return {
        type: 'object',
        properties: {
          aiAnalysisNote: { type: 'string' },
          optimizationActions: { type: 'array', items: { type: 'string' } },
        },
        required: ['aiAnalysisNote', 'optimizationActions'],
      };
    default:
      return {
        type: 'object',
        properties: {
          title: { type: 'string' },
          code: { type: 'string' },
          summary: { type: 'string' },
          market: { type: 'string' },
          customers: { type: 'string' },
          competitors: { type: 'string' },
          businessModel: { type: 'string' },
          positioning: { type: 'string' },
          features: { type: 'array', items: { type: 'string' } },
          businessArch: { type: 'string' },
          techArch: { type: 'string' },
          uiUxPlan: { type: 'string' },
          roadmap: { type: 'array', items: { type: 'string' } },
          estimatedCostUsd: { type: 'number' },
          risks: { type: 'array', items: { type: 'string' } },
          acceptanceCriteria: { type: 'array', items: { type: 'string' } },
          recommendedServices: { type: 'array', items: { type: 'string' } },
          recommendedStack: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'title', 'code', 'summary', 'market', 'customers', 'competitors',
          'businessModel', 'positioning', 'features', 'businessArch', 'techArch',
          'uiUxPlan', 'roadmap', 'estimatedCostUsd', 'risks', 'acceptanceCriteria',
          'recommendedServices', 'recommendedStack',
        ],
      };
  }
}

/**
 * Deterministic 15-section evidence-based technical audit report (Section L).
 * Zero fabricated business/market/competitor/cost fields.
 */
export function buildTechnicalAuditReport(params: {
  store: HubStore;
  project: Project;
  scope: OneCommandScope;
  context?: NormalizedProjectContext | null;
  runtime: RuntimeCapabilitySnapshot;
  actor: string;
  aiAnalysis?: { note?: string | null; model?: string | null; additionalRisks?: string[]; prioritizedActions?: string[] } | null;
}): TechnicalAuditReport {
  const { store, project, scope, context, runtime, actor, aiAnalysis } = params;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const reg = getCanonicalRegistryEntry(project.code);
  const registryClass: ProjectRegistryClass = reg?.registryClass || 'active';
  const partner = resolveSharedPlatformPartner(store.projects, project);
  const matrix = computeProjectVerificationMatrix(project, nowIso, { partnerProject: partner?.partner || null });
  const gh = project.resources?.github;
  const vc = project.resources?.vercel;
  const sb = project.resources?.supabase;
  const dbRes = project.resources?.database;
  const hasFirebase = dbRes?.provider === 'firebase_firestore' || dbRes?.provider === 'firebase_rtdb';
  const gm = project.resources?.gemini;

  const ghFresh = evaluateTimestampFreshness(gh?.lastSyncedAt || gh?.verifiedAt, nowMs);
  const vcFresh = evaluateTimestampFreshness(vc?.lastSyncedAt || vc?.verifiedAt, nowMs);
  const sbFresh = evaluateTimestampFreshness(sb?.verifiedAt, nowMs);

  const envVars = store.envVars.filter((e) => e.projectId === project.id);
  const missingEnvNames = envVars.filter((e) => e.status === 'missing' || e.status === 'pending_rotation').map((e) => e.key);
  const testRuns = store.testRuns.filter((t) => t.projectId === project.id);
  const latestTest = testRuns[0] || null;
  const openRepairIncidents = (store.repairIncidents || []).filter(
    (i) => (i.projectId === project.id || i.projectCode === project.code) && i.status !== 'closed' && i.status !== 'dismissed'
  );
  const pendingGates = store.approvalGates.filter((g) => g.projectId === project.id && g.status === 'pending');

  const findings: TechnicalAuditFinding[] = [];
  const pushFinding = (f: Omit<TechnicalAuditFinding, 'id'>) => {
    findings.push({ id: makeV38Id('af'), ...f });
  };

  // 1. Scope & Lifecycle
  const requiresSoftwareLinks = registryClass === 'active' || registryClass === 'consolidated';
  pushFinding({
    section: 'currentLifecycleAndVersion',
    status: 'PASS',
    evidenceClass: 'VERIFIED',
    title: `Phân loại canonical: ${registryClass}`,
    detail: `${project.code} (${project.name}) · trạng thái vòng đời=${project.status} · phiên bản hồ sơ=v${project.version}${gh?.sourceVersion ? ` · source=v${gh.sourceVersion}` : ' · source=UNKNOWN'}${partner ? ` · nền tảng dùng chung=${partner.partnerCode}` : ''}.`,
    source: 'canonical_registry',
    checkedAt: nowIso,
    cacheAgeMs: 0,
    nextAction: partner ? `Duy trì kế thừa bằng chứng kỹ thuật từ ${partner.partnerCode}, không nhân bản.` : 'Giữ nguyên phân loại canonical.',
    responsibleAgent: getAgentLabel('agt-director'),
    ownerActionRequired: false,
  });

  // 2. GitHub & Commit
  if (!requiresSoftwareLinks) {
    pushFinding({
      section: 'githubRepositoryAndCommit',
      status: 'NOT_APPLICABLE',
      evidenceClass: 'VERIFIED',
      title: 'Không bắt buộc liên kết GitHub',
      detail: `Hồ sơ thuộc nhóm ${registryClass}, không yêu cầu repo phần mềm.`,
      source: 'canonical_registry',
      checkedAt: nowIso,
      cacheAgeMs: 0,
      nextAction: 'Không cần thao tác.',
      responsibleAgent: getAgentLabel('agt-config'),
      ownerActionRequired: false,
    });
  } else if (gh?.repoFullName && gh.status === 'verified') {
    const stale = ghFresh.freshness === 'STALE';
    pushFinding({
      section: 'githubRepositoryAndCommit',
      status: stale ? 'WARNING' : 'PASS',
      evidenceClass: stale ? 'STALE' : 'VERIFIED',
      title: stale ? 'GitHub đã liên kết nhưng bằng chứng cũ (STALE)' : 'GitHub repository đã xác minh',
      detail: `${gh.repoFullName}@${gh.branch || 'main'}${gh.latestCommitSha ? ` · HEAD=${gh.latestCommitSha.slice(0, 7)}` : ' · HEAD=UNKNOWN'}${stale ? ' (cần force-refresh)' : ''}.`,
      source: 'project.resources.github',
      checkedAt: gh.lastSyncedAt || gh.verifiedAt || null,
      cacheAgeMs: ghFresh.ageMs,
      nextAction: stale ? 'Bấm Force Refresh với GITHUB_TOKEN để cập nhật commit HEAD.' : 'Theo dõi commit mới và CI tương ứng.',
      responsibleAgent: getAgentLabel('agt-review'),
      ownerActionRequired: false,
    });
  } else if (partner && partner.partnerRepo) {
    const partnerSynced = partner.partner.resources?.github?.lastSyncedAt || partner.partner.resources?.github?.verifiedAt || null;
    pushFinding({
      section: 'githubRepositoryAndCommit',
      status: 'PASS',
      evidenceClass: 'INFERRED',
      title: `Kế thừa GitHub từ nền tảng dùng chung ${partner.partnerCode}`,
      detail: `Dùng chung repo ${partner.partnerRepo} (chỉ đọc từ ${partner.partnerCode}, không tạo repo trùng).`,
      source: `shared_platform:${partner.partnerCode}`,
      checkedAt: partnerSynced,
      cacheAgeMs: evaluateTimestampFreshness(partnerSynced, nowMs).ageMs,
      nextAction: `Đồng bộ xác minh cùng ${partner.partnerCode} khi chạy audit định kỳ.`,
      responsibleAgent: getAgentLabel('agt-review'),
      ownerActionRequired: false,
    });
  } else {
    pushFinding({
      section: 'githubRepositoryAndCommit',
      status: gh?.repoFullName ? 'WARNING' : 'UNKNOWN',
      evidenceClass: gh?.repoFullName ? 'INFERRED' : 'UNKNOWN',
      title: gh?.repoFullName ? 'GitHub repo chưa xác minh live' : 'Chưa xác định GitHub repository',
      detail: gh?.repoFullName
        ? `Ứng viên ${gh.repoFullName} (trạng thái: ${gh.status}).`
        : 'Thiếu liên kết GitHub đã xác minh hoặc chưa cấu hình GITHUB_TOKEN để truy vấn.',
      source: 'project.resources.github',
      checkedAt: gh?.lastSyncedAt || gh?.verifiedAt || null,
      cacheAgeMs: ghFresh.ageMs,
      nextAction: 'Xác minh mapping GitHub repo qua One-Time Setup Engine (không tạo repo mới).',
      responsibleAgent: getAgentLabel('agt-config'),
      ownerActionRequired: true,
    });
  }

  // 3. CI / GitHub Actions
  if (!requiresSoftwareLinks) {
    pushFinding({
      section: 'ciActionsStatus',
      status: 'NOT_APPLICABLE',
      evidenceClass: 'VERIFIED',
      title: 'Không áp dụng CI',
      detail: `Hồ sơ ${registryClass} không yêu cầu GitHub Actions.`,
      source: 'canonical_registry',
      checkedAt: nowIso,
      cacheAgeMs: 0,
      nextAction: 'Không cần thao tác.',
      responsibleAgent: getAgentLabel('agt-testing'),
      ownerActionRequired: false,
    });
  } else if (gh?.ciStatus === 'success') {
    const stale = ghFresh.freshness === 'STALE';
    pushFinding({
      section: 'ciActionsStatus',
      status: stale ? 'WARNING' : 'PASS',
      evidenceClass: stale ? 'STALE' : 'VERIFIED',
      title: stale ? 'CI pass trên bằng chứng cũ (STALE)' : 'GitHub Actions PASS',
      detail: `CI=success${gh.latestCommitSha ? ` · commit=${gh.latestCommitSha.slice(0, 7)}` : ' · commit=UNKNOWN'}.`,
      source: 'github_actions',
      checkedAt: gh.lastSyncedAt || gh.verifiedAt || null,
      cacheAgeMs: ghFresh.ageMs,
      nextAction: stale ? 'Chạy lại kiểm tra CI mới nhất theo đúng HEAD commit.' : 'Duy trì CI xanh trước mọi bản phát hành.',
      responsibleAgent: getAgentLabel('agt-testing'),
      ownerActionRequired: false,
    });
  } else if (gh?.ciStatus === 'failure') {
    pushFinding({
      section: 'ciActionsStatus',
      status: 'FAIL',
      evidenceClass: ghFresh.freshness === 'STALE' ? 'STALE' : 'VERIFIED',
      title: 'GitHub Actions đang FAIL',
      detail: `CI=failure trên ${gh.repoFullName || project.code}. Cần mở log thực tế để xác định lỗi gốc.`,
      source: 'github_actions',
      checkedAt: gh.lastSyncedAt || gh.verifiedAt || null,
      cacheAgeMs: ghFresh.ageMs,
      nextAction: 'Chuyển sang chế độ FIX_PROJECT / Auto Repair để phân tích log CI.',
      responsibleAgent: getAgentLabel('agt-testing'),
      ownerActionRequired: false,
    });
  } else {
    pushFinding({
      section: 'ciActionsStatus',
      status: 'UNKNOWN',
      evidenceClass: 'UNKNOWN',
      title: 'Chưa có bằng chứng CI theo commit hiện tại',
      detail: `ciStatus=${gh?.ciStatus || 'unknown'}. Không khẳng định CI pass nếu thiếu probe live.`,
      source: 'github_actions',
      checkedAt: gh?.lastSyncedAt || gh?.verifiedAt || null,
      cacheAgeMs: ghFresh.ageMs,
      nextAction: 'Cấu hình GITHUB_TOKEN hoặc kiểm tra tab Actions của repo để xác nhận.',
      responsibleAgent: getAgentLabel('agt-testing'),
      ownerActionRequired: !runtime.githubTokenPresent,
    });
  }

  // 4. Vercel Deployment & Domain
  if (!requiresSoftwareLinks) {
    pushFinding({
      section: 'vercelDeploymentAndDomain',
      status: 'NOT_APPLICABLE',
      evidenceClass: 'VERIFIED',
      title: 'Không áp dụng Vercel',
      detail: `Hồ sơ ${registryClass} không yêu cầu triển khai web.`,
      source: 'canonical_registry',
      checkedAt: nowIso,
      cacheAgeMs: 0,
      nextAction: 'Không cần thao tác.',
      responsibleAgent: getAgentLabel('agt-devops'),
      ownerActionRequired: false,
    });
  } else if (vc?.projectName && vc.status === 'verified') {
    const stale = vcFresh.freshness === 'STALE';
    pushFinding({
      section: 'vercelDeploymentAndDomain',
      status: stale ? 'WARNING' : 'PASS',
      evidenceClass: stale ? 'STALE' : 'VERIFIED',
      title: stale ? 'Vercel đã liên kết nhưng bằng chứng cũ (STALE)' : 'Vercel project đã xác minh',
      detail: `${vc.projectName} · URL=${vc.productionUrl || vc.domain || 'UNKNOWN'}${vc.deploymentVersion ? ` · deploy=${vc.deploymentVersion}` : ''}.`,
      source: 'project.resources.vercel',
      checkedAt: vc.lastSyncedAt || vc.verifiedAt || null,
      cacheAgeMs: vcFresh.ageMs,
      nextAction: stale ? 'Làm mới trạng thái deployment live qua VERCEL_TOKEN.' : 'Kiểm tra khớp commit giữa GitHub HEAD và Vercel.',
      responsibleAgent: getAgentLabel('agt-devops'),
      ownerActionRequired: false,
    });
  } else {
    pushFinding({
      section: 'vercelDeploymentAndDomain',
      status: vc?.projectName ? 'WARNING' : 'UNKNOWN',
      evidenceClass: vc?.projectName ? 'INFERRED' : 'UNKNOWN',
      title: vc?.projectName ? 'Vercel project chưa xác minh live' : 'Chưa xác định Vercel project',
      detail: vc?.projectName ? `Ứng viên: ${vc.projectName} (${vc.status}).` : 'Chưa có mapping Vercel đã xác minh.',
      source: 'project.resources.vercel',
      checkedAt: vc?.lastSyncedAt || vc?.verifiedAt || null,
      cacheAgeMs: vcFresh.ageMs,
      nextAction: 'Đối chiếu Vercel project ID / Team ID / domain qua One-Time Setup Engine.',
      responsibleAgent: getAgentLabel('agt-devops'),
      ownerActionRequired: !runtime.vercelTokenPresent,
    });
  }

  // 5. Database & Migrations
  const dbStatus: AuditFindingStatus =
    sb?.status === 'verified'
      ? sbFresh.freshness === 'STALE' ? 'WARNING' : 'PASS'
      : hasFirebase && dbRes?.status === 'VERIFIED'
        ? 'PASS'
        : sb?.projectRef || hasFirebase
          ? 'WARNING'
          : requiresSoftwareLinks
            ? 'UNKNOWN'
            : 'NOT_APPLICABLE';
  pushFinding({
    section: 'databaseAndMigrations',
    status: dbStatus,
    evidenceClass:
      dbStatus === 'PASS'
        ? 'VERIFIED'
        : dbStatus === 'WARNING'
          ? sbFresh.freshness === 'STALE' ? 'STALE' : 'INFERRED'
          : dbStatus === 'NOT_APPLICABLE'
            ? 'VERIFIED'
            : 'UNKNOWN',
    title:
      dbStatus === 'PASS'
        ? 'Database đã liên kết và xác minh'
        : dbStatus === 'WARNING'
          ? 'Database đã khai báo nhưng chưa xác minh live / dữ liệu cũ'
          : dbStatus === 'NOT_APPLICABLE'
            ? 'Không bắt buộc database'
            : 'Chưa xác minh database cho dự án',
    detail: sb?.projectRef
      ? `Supabase ref=${sb.projectRef} (${sb.status}) · runtime=${runtime.persistenceMode}.`
      : hasFirebase
        ? `Firebase (${dbRes?.provider}) · status=${dbRes?.status || 'UNKNOWN'}.`
        : `Chưa gắn Supabase/Firebase ref riêng. Runtime hub: ${runtime.persistenceMode}.`,
    source: 'project.resources.supabase',
    checkedAt: sb?.verifiedAt || null,
    cacheAgeMs: sbFresh.ageMs,
    nextAction: dbStatus === 'PASS' ? 'Kiểm tra backup và migration plan trước thay đổi schema.' : 'Khai báo project ref/kiểm tra quyền đọc database (không reset DB).',
    responsibleAgent: getAgentLabel('agt-db'),
    ownerActionRequired: dbStatus === 'UNKNOWN' || dbStatus === 'WARNING',
  });

  // 6. Auth & Access Control
  pushFinding({
    section: 'authAndAccessControl',
    status: 'UNKNOWN',
    evidenceClass: 'UNKNOWN',
    title: 'Chưa có probe Auth/RBAC live theo từng ứng dụng con',
    detail: `Hub áp dụng RBAC phía server cho /api/*; trạng thái Auth/RLS riêng của ${project.code} chưa được probe tự động ở sandbox.`,
    source: 'security_policy',
    checkedAt: nowIso,
    cacheAgeMs: 0,
    nextAction: 'Xác minh chính sách RLS/Auth/RBAC trên staging hoặc kiểm toán mã nguồn repo.',
    responsibleAgent: getAgentLabel('agt-security'),
    ownerActionRequired: false,
  });

  // 7. Environment & Secrets (names only)
  pushFinding({
    section: 'environmentAndSecrets',
    status: missingEnvNames.length > 0 ? 'WARNING' : envVars.length > 0 ? 'PASS' : 'UNKNOWN',
    evidenceClass: envVars.length > 0 ? 'VERIFIED' : 'UNKNOWN',
    title: missingEnvNames.length > 0
      ? `Thiếu ${missingEnvNames.length} biến môi trường đã đăng ký`
      : envVars.length > 0
        ? `Đã đăng ký ${envVars.length} metadata biến môi trường`
        : 'Chưa đăng ký metadata biến môi trường',
    detail: missingEnvNames.length > 0
      ? `Tên biến thiếu (chỉ hiện tên, không hiện giá trị): ${missingEnvNames.slice(0, 8).join(', ')}.`
      : envVars.length > 0
        ? `Không phát hiện biến missing trong danh sách đăng ký của ${project.code}.`
        : 'Chưa có danh mục biến môi trường được đăng ký cho dự án này.',
    source: 'store.envVars',
    checkedAt: nowIso,
    cacheAgeMs: 0,
    nextAction: missingEnvNames.length > 0 ? 'Dùng công cụ Safe Env Import Preview để bổ sung an toàn không ghi đè.' : 'Rà soát tên biến bắt buộc trong One-Time Setup Engine.',
    responsibleAgent: getAgentLabel('agt-config'),
    ownerActionRequired: missingEnvNames.length > 0,
  });

  // 8. Security & Data Protection
  const secIncidents = openRepairIncidents.filter((i) => i.category === 'security_secret_hygiene' || i.category === 'auth_authorization_failure');
  pushFinding({
    section: 'securityAndDataProtection',
    status: secIncidents.length > 0 ? 'FAIL' : 'PASS',
    evidenceClass: 'VERIFIED',
    title: secIncidents.length > 0 ? `Có ${secIncidents.length} sự cố bảo mật đang mở` : 'Không có sự cố secret/auth mở trong registry',
    detail: secIncidents.length > 0
      ? `Cần xử lý ngay: ${secIncidents.map((i) => i.recommendedRepair || i.category).slice(0, 3).join('; ')}.`
      : 'Secret hygiene guard bật trên backend (chặn plaintext secret, không lộ giá trị env). Chưa quét mã nguồn live repo từ sandbox.',
    source: 'store.repairIncidents',
    checkedAt: nowIso,
    cacheAgeMs: 0,
    nextAction: secIncidents.length > 0 ? 'Ưu tiên xử lý sự cố bảo mật trước khi Go-Live.' : 'Chạy secret scan trong GitHub Actions cho repo dự án.',
    responsibleAgent: getAgentLabel('agt-security'),
    ownerActionRequired: secIncidents.length > 0,
  });

  // 9. Code Quality & Testing
  pushFinding({
    section: 'codeQualityAndTesting',
    status: latestTest
      ? latestTest.status === 'passed' ? 'PASS' : latestTest.status === 'failed' ? 'FAIL' : 'WARNING'
      : 'UNKNOWN',
    evidenceClass: latestTest ? 'VERIFIED' : 'UNKNOWN',
    title: latestTest
      ? `Lượt test gần nhất: ${latestTest.status.toUpperCase()}`
      : 'Chưa ghi nhận lượt test cho dự án này trong Hub',
    detail: latestTest
      ? `${latestTest.name || latestTest.id} (${latestTest.status}) · tổng ${testRuns.length} lượt test.`
      : 'Cần chạy unit/integration/E2E trong CI hoặc ghi nhận kết quả thật.',
    source: 'store.testRuns',
    checkedAt: latestTest?.executedAt || null,
    cacheAgeMs: evaluateTimestampFreshness(latestTest?.executedAt, nowMs).ageMs,
    nextAction: latestTest?.status === 'failed' ? 'Kiểm tra log test lỗi và sửa trên nhánh dev.' : 'Bổ sung/duy trì kiểm thử tự động trong GitHub Actions.',
    responsibleAgent: getAgentLabel('agt-testing'),
    ownerActionRequired: false,
  });

  // 10. Open Incidents / Blockers
  if (openRepairIncidents.length > 0) {
    pushFinding({
      section: 'risksAndBlockers',
      status: openRepairIncidents.some((i) => i.severity === 'critical' || i.severity === 'high') ? 'FAIL' : 'WARNING',
      evidenceClass: 'VERIFIED',
      title: `Có ${openRepairIncidents.length} sự cố vận hành chưa đóng`,
      detail: openRepairIncidents.slice(0, 4).map((i) => `[${i.severity}] ${i.category}: ${i.evidence.slice(0, 60)}`).join(' · '),
      source: 'store.repairIncidents',
      checkedAt: nowIso,
      cacheAgeMs: 0,
      nextAction: 'Mở Auto Repair Engine trong Operations Center để lập kế hoạch sửa.',
      responsibleAgent: getAgentLabel('agt-devops'),
      ownerActionRequired: openRepairIncidents.some((i) => !i.ownerApproved && (i.autonomyLevel >= 5 || i.status === 'awaiting_approval')),
    });
  }

  // Compute summary counts strictly from machine findings
  const counts = findings.reduce(
    (acc, f) => {
      if (f.status === 'PASS') acc.pass += 1;
      else if (f.status === 'FAIL') acc.fail += 1;
      else if (f.status === 'WARNING') acc.warning += 1;
      else if (f.status === 'UNKNOWN') acc.unknown += 1;
      else acc.notApplicable += 1;
      if (f.evidenceClass === 'VERIFIED') acc.verified += 1;
      else if (f.evidenceClass === 'INFERRED') acc.inferred += 1;
      else if (f.evidenceClass === 'STALE') acc.stale += 1;
      return acc;
    },
    { pass: 0, fail: 0, warning: 0, unknown: 0, notApplicable: 0, verified: 0, inferred: 0, stale: 0 }
  );

  // Separate operational readiness from lifecycle status!
  const operationalReadiness: TechnicalAuditReport['operationalReadiness'] = !requiresSoftwareLinks
    ? 'UNKNOWN'
    : counts.fail > 0
      ? 'NOT_READY'
      : matrix.verifiedDimensionCount >= 5 && counts.stale === 0 && counts.warning === 0 && counts.unknown <= 2
        ? 'READY'
        : counts.pass > 0
          ? 'PARTIAL'
          : 'UNKNOWN';

  const evidenceFreshness: TechnicalAuditReport['evidenceFreshness'] =
    counts.stale > 0 ? 'STALE' : counts.verified > 0 ? 'FRESH' : 'UNKNOWN';

  const risksAndBlockers = [
    ...findings.filter((f) => f.status === 'FAIL' || f.status === 'WARNING').map((f) => `[${f.status}] ${f.title}`),
    ...(pendingGates.length > 0 ? [`[PENDING_GATE] Có ${pendingGates.length} cổng phê duyệt cũ đang chờ (không tự động duyệt).`] : []),
    ...(aiAnalysis?.additionalRisks || []).slice(0, 4).map((r) => `[AI_INFERRED] ${redactSecrets(String(r))}`),
  ];

  const actionableRemediationPlan = [
    ...findings.filter((f) => f.status === 'FAIL' || f.status === 'WARNING' || f.status === 'UNKNOWN').slice(0, 8).map((f) => `${f.title} → ${f.nextAction}`),
    ...(aiAnalysis?.prioritizedActions || []).slice(0, 3).map((a) => `[AI_SUGGESTION] ${redactSecrets(String(a))}`),
  ];

  const ownerActionsAndAgents = findings
    .filter((f) => f.ownerActionRequired)
    .map((f) => `[Owner + ${f.responsibleAgent}] ${f.title}: ${f.nextAction}`);

  const baseReport: TechnicalAuditReport = {
    id: makeV38Id('audrep'),
    outputKind: 'TECHNICAL_AUDIT',
    mode: 'audit_project',
    scope,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    lifecycleStatus: project.status,
    operationalReadiness,
    registryClass,
    generatedAt: nowIso,
    checkedAt: context?.generatedAt || nowIso,
    evidenceFreshness,
    machineEvidenceSummary: counts,
    sections: {
      auditScopeAndTarget: `Kiểm toán chỉ đọc (${scope}) cho ${project.code} – ${project.name}. Không tạo Project 360 mới, không tạo Blueprint, không tạo GATE_01.`,
      currentLifecycleAndVersion: `Vòng đời: ${project.status} · Phân loại: ${registryClass} · Phiên bản hồ sơ: v${project.version} · Source: ${gh?.sourceVersion ? `v${gh.sourceVersion}` : 'UNKNOWN'}.`,
      githubRepositoryAndCommit: gh?.repoFullName
        ? `${gh.repoFullName}@${gh.branch || 'main'} · status=${gh.status} · HEAD=${gh.latestCommitSha ? gh.latestCommitSha.slice(0, 7) : 'UNKNOWN'}`
        : partner?.partnerRepo
          ? `Kế thừa từ ${partner.partnerCode}: ${partner.partnerRepo}`
          : 'UNKNOWN (chưa liên kết hoặc chưa xác minh repo).',
      ciActionsStatus: gh?.ciStatus ? `ciStatus=${gh.ciStatus}${ghFresh.freshness === 'STALE' ? ' (STALE)' : ''}` : 'UNKNOWN',
      vercelDeploymentAndDomain: vc?.projectName
        ? `${vc.projectName} · ${vc.productionUrl || vc.domain || 'UNKNOWN'} · status=${vc.status}`
        : 'UNKNOWN',
      databaseAndMigrations: sb?.projectRef
        ? `Supabase ref=${sb.projectRef} (${sb.status})`
        : hasFirebase
          ? `Firebase (${dbRes?.provider}) · status=${dbRes?.status || 'UNKNOWN'}`
          : `Chưa gắn DB riêng (Hub runtime: ${runtime.persistenceMode}).`,
      authAndAccessControl: 'Hub backend bảo vệ RBAC cho /api/*; RLS/Auth nội bộ từng ứng dụng con: UNKNOWN (cần kiểm tra mã nguồn/staging).',
      environmentAndSecrets: envVars.length > 0
        ? `${envVars.length} biến đã đăng ký · ${missingEnvNames.length} biến thiếu (${missingEnvNames.slice(0, 6).join(', ') || 'không có'}). Không hiển thị giá trị secret.`
        : 'Chưa đăng ký metadata env cho dự án.',
      securityAndDataProtection: secIncidents.length > 0
        ? `Phát hiện ${secIncidents.length} sự cố bảo mật đang mở.`
        : 'Secret hygiene guard hoạt động ở backend; chưa phát hiện sự cố bảo mật mở trong Hub.',
      codeQualityAndTesting: latestTest
        ? `Lượt test gần nhất: ${latestTest.status} (tổng ${testRuns.length} lượt).`
        : 'UNKNOWN (chưa ghi nhận lượt test trong Hub).',
      uxAndResponsive: 'UNKNOWN (chưa có kiểm tra trình duyệt live cho riêng ứng dụng con trong phiên này).',
      dependenciesAndIntegrations: `Gemini=${gm?.status || 'unlinked'} · GitHub=${gh?.status || 'unlinked'} · Vercel=${vc?.status || 'unlinked'} · Supabase=${sb?.status || 'unlinked'} · VerifiedDims=${matrix.verifiedDimensionCount}/7.`,
      risksAndBlockers: risksAndBlockers.length > 0 ? risksAndBlockers : ['Không ghi nhận blocker đã xác minh; các mục UNKNOWN cần probe live khi có token.'],
      actionableRemediationPlan: actionableRemediationPlan.length > 0 ? actionableRemediationPlan : ['Duy trì giám sát định kỳ.'],
      ownerActionsAndAgents: ownerActionsAndAgents.length > 0 ? ownerActionsAndAgents : ['Không có hành động bắt buộc ngay từ Owner (không lặp lại bước đã hoàn tất).'],
    },
    findings,
    aiAnalysisNote: sanitizeAiAnalysisNote(aiAnalysis?.note),
    aiAnalysisModel: aiAnalysis?.model || null,
    evidenceProvenance: aiAnalysis?.note ? 'machine_plus_ai_analysis' : 'machine_only',
    requiresGate01: false,
    createdBy: actor,
  };

  return stripBlueprintKeysFromAudit(baseReport as unknown as Record<string, unknown>) as unknown as TechnicalAuditReport;
}

export function buildUpgradeGapReport(params: {
  store: HubStore;
  project: Project;
  scope: OneCommandScope;
  requestText: string;
  aiAnalysis?: { note?: string | null; model?: string | null; upgradeSteps?: string[]; regressionRisks?: string[] } | null;
}): UpgradeGapReport {
  const { store, project, scope, requestText, aiAnalysis } = params;
  const matrix = computeProjectVerificationMatrix(project);
  const gaps: UpgradeGapReport['gaps'] = [];
  if (project.resources?.github?.status !== 'verified') {
    gaps.push({
      area: 'GitHub Repository',
      current: project.resources?.github?.status || 'unlinked',
      target: 'verified',
      severity: 'high',
      evidenceClass: 'VERIFIED',
    });
  }
  if (project.resources?.vercel?.status !== 'verified') {
    gaps.push({
      area: 'Vercel Deployment',
      current: project.resources?.vercel?.status || 'unlinked',
      target: 'verified',
      severity: 'medium',
      evidenceClass: 'VERIFIED',
    });
  }
  const missingEnvs = store.envVars.filter((e) => e.projectId === project.id && e.status === 'missing').map((e) => e.key);
  if (missingEnvs.length > 0) {
    gaps.push({
      area: 'Environment Variables',
      current: `Thiếu ${missingEnvs.length} biến`,
      target: 'Đủ tên biến cần thiết',
      severity: 'high',
      evidenceClass: 'VERIFIED',
    });
  }
  return {
    id: makeV38Id('upgrep'),
    outputKind: 'UPGRADE_GAP_PLAN',
    mode: 'upgrade_project',
    scope,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    generatedAt: new Date().toISOString(),
    currentStateSummary: `${project.code} v${project.version} · vòng đời=${project.status} · verifiedDims=${matrix.verifiedDimensionCount}/7.`,
    targetObjective: redactSecrets(requestText).slice(0, 400),
    gaps,
    upgradeSteps: (aiAnalysis?.upgradeSteps && aiAnalysis.upgradeSteps.length > 0)
      ? aiAnalysis.upgradeSteps.map((s) => redactSecrets(String(s)))
      : [
          `Xác nhận hiện trạng ${project.code} không tạo Project 360 trùng lặp.`,
          'Lập kế hoạch thay đổi trên nhánh phát triển cô lập.',
          'Chạy typecheck, lint, unit/integration test và cập nhật tài liệu.',
          'Chỉ triển khai Production sau khi Owner phê duyệt riêng.',
        ],
    regressionRisks: (aiAnalysis?.regressionRisks && aiAnalysis.regressionRisks.length > 0)
      ? aiAnalysis.regressionRisks.map((s) => redactSecrets(String(s)))
      : ['Nguy cơ phá vỡ liên kết tài nguyên hiện hữu nếu ghi đè cấu hình.', 'Cần bảo toàn dữ liệu và lịch sử audit.'],
    recommendedAgents: ['agt-director', 'agt-arch', 'agt-coding', 'agt-review'],
    requiresApprovalForApply: true,
    aiAnalysisNote: sanitizeAiAnalysisNote(aiAnalysis?.note),
    aiAnalysisModel: aiAnalysis?.model || null,
    evidenceProvenance: aiAnalysis?.note ? 'machine_plus_ai_analysis' : 'machine_only',
  };
}

export function buildFixPlanReport(params: {
  store: HubStore;
  project: Project;
  scope: OneCommandScope;
  aiAnalysis?: { note?: string | null; model?: string | null; rootCauseHypotheses?: string[]; isolatedRepairSteps?: string[]; verificationChecklist?: string[] } | null;
}): FixPlanReport {
  const { store, project, scope, aiAnalysis } = params;
  const incidents = (store.repairIncidents || [])
    .filter((i) => (i.projectId === project.id || i.projectCode === project.code) && i.status !== 'closed')
    .slice(0, 10)
    .map((i) => ({ id: i.id, category: i.category, severity: i.severity, title: `${i.category}: ${i.evidence.slice(0, 60)}`, status: i.status }));

  return {
    id: makeV38Id('fixrep'),
    outputKind: 'INCIDENT_FIX_PLAN',
    mode: 'fix_project',
    scope,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    generatedAt: new Date().toISOString(),
    detectedIncidents: incidents,
    rootCauseHypotheses: (aiAnalysis?.rootCauseHypotheses && aiAnalysis.rootCauseHypotheses.length > 0)
      ? aiAnalysis.rootCauseHypotheses.map((s) => redactSecrets(String(s)))
      : incidents.length > 0
        ? incidents.map((i) => `Điều tra ${i.category}: ${i.title}`)
        : ['Chưa có log lỗi live gắn với dự án — cần thu thập log build/CI/runtime trước khi kết luận nguyên nhân gốc.'],
    isolatedRepairSteps: (aiAnalysis?.isolatedRepairSteps && aiAnalysis.isolatedRepairSteps.length > 0)
      ? aiAnalysis.isolatedRepairSteps.map((s) => redactSecrets(String(s)))
      : [
          'Tạo nhánh sửa lỗi cô lập (không sửa trực tiếp main).',
          'Áp dụng bản vá tối thiểu và chạy lại test/build.',
          'Chỉ tạo PR / merge khi Owner duyệt thay đổi Production.',
        ],
    rollbackPlan: 'Giữ nguyên commit baseline và khôi phục bản triển khai Vercel ổn định gần nhất nếu xuất hiện lỗi hồi quy.',
    verificationChecklist: (aiAnalysis?.verificationChecklist && aiAnalysis.verificationChecklist.length > 0)
      ? aiAnalysis.verificationChecklist.map((s) => redactSecrets(String(s)))
      : ['Build & typecheck đạt 0 lỗi', 'Unit / integration test pass', 'Health check /api/health/ready 200 OK', 'Secret hygiene scan pass'],
    recommendedAgents: ['agt-coding', 'agt-testing', 'agt-review', 'agt-devops'],
    dryRunDefault: true,
    requiresApprovalForProd: true,
    aiAnalysisNote: sanitizeAiAnalysisNote(aiAnalysis?.note),
    aiAnalysisModel: aiAnalysis?.model || null,
    evidenceProvenance: aiAnalysis?.note ? 'machine_plus_ai_analysis' : 'machine_only',
  };
}

export function buildGoLiveAssessmentReport(params: {
  store: HubStore;
  project: Project;
  scope: OneCommandScope;
  runtime: RuntimeCapabilitySnapshot;
  aiAnalysis?: { note?: string | null; model?: string | null; preReleaseChecklist?: string[]; ownerSignOffRequired?: string[] } | null;
}): GoLiveAssessmentReport {
  const { store, project, scope, runtime, aiAnalysis } = params;
  const gh = project.resources?.github;
  const vc = project.resources?.vercel;
  const sb = project.resources?.supabase;
  const dimensions: GoLiveAssessmentReport['dimensions'] = [
    {
      key: 'linkage',
      labelVi: 'Liên kết tài nguyên',
      status: gh?.status === 'verified' && vc?.status === 'verified' ? 'VERIFIED' : gh?.repoFullName || vc?.projectName ? 'PARTIAL' : 'UNKNOWN',
      evidenceClass: gh?.status === 'verified' && vc?.status === 'verified' ? 'VERIFIED' : 'UNKNOWN',
      detail: `GitHub=${gh?.status || 'unlinked'} · Vercel=${vc?.status || 'unlinked'}`,
    },
    {
      key: 'ci',
      labelVi: 'CI / GitHub Actions',
      status: gh?.ciStatus === 'success' ? 'VERIFIED' : gh?.ciStatus === 'failure' ? 'FAILED' : 'UNKNOWN',
      evidenceClass: gh?.ciStatus === 'success' || gh?.ciStatus === 'failure' ? 'VERIFIED' : 'UNKNOWN',
      detail: `ciStatus=${gh?.ciStatus || 'unknown'}`,
    },
    {
      key: 'deployment',
      labelVi: 'Triển khai Production',
      status: vc?.status === 'verified' && vc?.productionUrl ? 'VERIFIED' : 'UNKNOWN',
      evidenceClass: vc?.status === 'verified' ? 'VERIFIED' : 'UNKNOWN',
      detail: vc?.productionUrl || 'Chưa có URL production đã xác minh',
    },
    {
      key: 'runtime',
      labelVi: 'Runtime Health',
      status: 'UNKNOWN',
      evidenceClass: 'UNKNOWN',
      detail: 'Chưa probe endpoint runtime của riêng ứng dụng con trong phiên này.',
    },
    {
      key: 'database',
      labelVi: 'Database',
      status: sb?.status === 'verified' ? 'VERIFIED' : sb?.projectRef ? 'CONFIGURED' : 'UNKNOWN',
      evidenceClass: sb?.status === 'verified' ? 'VERIFIED' : sb?.projectRef ? 'INFERRED' : 'UNKNOWN',
      detail: sb?.projectRef ? `Supabase ref=${sb.projectRef}` : `Hub mode=${runtime.persistenceMode}`,
    },
    {
      key: 'auth',
      labelVi: 'Auth & Bảo mật',
      status: 'UNKNOWN',
      evidenceClass: 'UNKNOWN',
      detail: 'Cần xác minh Auth/RLS riêng của ứng dụng con trước Go-Live.',
    },
    {
      key: 'commercial',
      labelVi: 'Thương mại / Thanh toán',
      status: project.services.includes('payos') ? 'PENDING' : 'NOT_APPLICABLE',
      evidenceClass: project.services.includes('payos') ? 'INFERRED' : 'VERIFIED',
      detail: project.services.includes('payos') ? 'Không tự động bật thanh toán thật.' : 'Chưa gắn cổng thanh toán.',
    },
  ];
  const blockers = dimensions
    .filter((d) => d.status === 'FAILED' || d.status === 'UNKNOWN' || d.status === 'PARTIAL' || d.status === 'PENDING')
    .map((d) => `${d.labelVi}: ${d.status} (${d.detail})`);

  return {
    id: makeV38Id('glrep'),
    outputKind: 'GOLIVE_ASSESSMENT',
    mode: 'golive_project',
    scope,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    generatedAt: new Date().toISOString(),
    productionReady: blockers.length === 0,
    dimensions,
    blockers,
    preReleaseChecklist: (aiAnalysis?.preReleaseChecklist && aiAnalysis.preReleaseChecklist.length > 0)
      ? aiAnalysis.preReleaseChecklist.map((s) => redactSecrets(String(s)))
      : ['Đối chiếu HEAD commit khớp CI và Vercel deployment', 'Kiểm tra backup database', 'Kiểm tra tên biến môi trường (không lộ secret)', 'Chuẩn bị kế hoạch rollback'],
    rollbackReadiness: 'Cần xác nhận commit/deployment ổn định gần nhất trước khi cắt chuyển Production.',
    ownerSignOffRequired: (aiAnalysis?.ownerSignOffRequired && aiAnalysis.ownerSignOffRequired.length > 0)
      ? aiAnalysis.ownerSignOffRequired.map((s) => redactSecrets(String(s)))
      : ['Owner phê duyệt Production Go-Live (không tự động phát hành)', 'Owner xác nhận nếu có kích hoạt dịch vụ trả phí / thanh toán'],
    aiAnalysisNote: sanitizeAiAnalysisNote(aiAnalysis?.note),
    aiAnalysisModel: aiAnalysis?.model || null,
    evidenceProvenance: aiAnalysis?.note ? 'machine_plus_ai_analysis' : 'machine_only',
  };
}

export function buildOperateMonitorReport(params: {
  store: HubStore;
  project: Project;
  scope: OneCommandScope;
  aiAnalysis?: { note?: string | null; model?: string | null; optimizationActions?: string[] } | null;
}): OperateMonitorReport {
  const { store, project, scope, aiAnalysis } = params;
  const openIncidents = (store.repairIncidents || []).filter(
    (i) => (i.projectId === project.id || i.projectCode === project.code) && i.status !== 'closed'
  );
  const schedules = (store.automationSchedules || []).filter((s) => s.enabled).length;
  return {
    id: makeV38Id('oprep'),
    outputKind: 'OPERATIONAL_REPORT',
    mode: 'operate_project',
    scope,
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    generatedAt: new Date().toISOString(),
    healthStatus: openIncidents.some((i) => i.severity === 'critical' || i.severity === 'high')
      ? 'DEGRADED'
      : openIncidents.length > 0
        ? 'DEGRADED'
        : 'UNKNOWN',
    activeIncidentsCount: openIncidents.length,
    schedulesConfigured: schedules,
    costTelemetry: {
      status: 'UNKNOWN',
      note: 'Chi phí API/hosting thực tế chưa được nối API billing; không tự ước lượng số tiền.',
    },
    monitoringObservations: [
      `Sự cố vận hành đang mở: ${openIncidents.length}.`,
      `Lịch tự động hóa đã cấu hình (external cron/manual trigger): ${schedules}.`,
    ],
    optimizationActions: (aiAnalysis?.optimizationActions && aiAnalysis.optimizationActions.length > 0)
      ? aiAnalysis.optimizationActions.map((s) => redactSecrets(String(s)))
      : ['Rà soát định kỳ bằng chứng STALE', 'Giữ ưu tiên free-tier và không tạo dịch vụ trả phí mới', 'Xử lý sự cố trùng lặp qua deduplication'],
    aiAnalysisNote: sanitizeAiAnalysisNote(aiAnalysis?.note),
    aiAnalysisModel: aiAnalysis?.model || null,
    evidenceProvenance: aiAnalysis?.note ? 'machine_plus_ai_analysis' : 'machine_only',
  };
}

export function buildConsolidatedPortfolioAuditReport(params: {
  scope: 'SELECTED_PROJECTS' | 'ALL_ACTIVE_PROJECTS';
  reports: TechnicalAuditReport[];
  excludedReasonsSummary: Record<string, number>;
  excludedCount: number;
  aiAnalysisNote?: string | null;
  canonicalTotal?: number;
  nonDeletedTotal?: number;
  trashedCount?: number;
}): ConsolidatedPortfolioAuditReport {
  const {
    scope,
    reports,
    excludedReasonsSummary,
    excludedCount,
    aiAnalysisNote,
    canonicalTotal,
    nonDeletedTotal,
    trashedCount,
  } = params;
  const totals = {
    pass: 0,
    fail: 0,
    warning: 0,
    unknown: 0,
    notApplicable: 0,
    operationalReadyCount: 0,
    operationalPartialCount: 0,
    operationalNotReadyCount: 0,
    operationalUnknownCount: 0,
  };
  const topBlockers: ConsolidatedPortfolioAuditReport['topBlockers'] = [];

  const projectSummaries = reports.map((r) => {
    totals.pass += r.machineEvidenceSummary.pass;
    totals.fail += r.machineEvidenceSummary.fail;
    totals.warning += r.machineEvidenceSummary.warning;
    totals.unknown += r.machineEvidenceSummary.unknown;
    totals.notApplicable += r.machineEvidenceSummary.notApplicable;
    if (r.operationalReadiness === 'READY') totals.operationalReadyCount += 1;
    else if (r.operationalReadiness === 'PARTIAL') totals.operationalPartialCount += 1;
    else if (r.operationalReadiness === 'NOT_READY') totals.operationalNotReadyCount += 1;
    else totals.operationalUnknownCount += 1;

    for (const f of r.findings) {
      if ((f.status === 'FAIL' || f.status === 'WARNING') && topBlockers.length < 15) {
        topBlockers.push({
          projectCode: r.projectCode || 'ECOSYSTEM',
          title: f.title,
          severity: f.status,
          nextAction: f.nextAction,
        });
      }
    }

    return {
      projectId: r.projectId || '',
      projectCode: r.projectCode || '',
      projectName: r.projectName || '',
      lifecycleStatus: r.lifecycleStatus,
      operationalReadiness: r.operationalReadiness,
      pass: r.machineEvidenceSummary.pass,
      fail: r.machineEvidenceSummary.fail,
      warning: r.machineEvidenceSummary.warning,
      unknown: r.machineEvidenceSummary.unknown,
      evidenceFreshness: r.evidenceFreshness,
      reportId: r.id,
    };
  });

  const nonTrashedExcluded = Math.max(0, excludedCount - (excludedReasonsSummary.deleted || 0));
  const trashed = typeof trashedCount === 'number' ? trashedCount : (excludedReasonsSummary.deleted || 0);
  const reconciliationNoteVi =
    typeof canonicalTotal === 'number'
      ? `Đối chiếu: ${nonDeletedTotal ?? canonicalTotal} hồ sơ hiện hữu (${canonicalTotal} canonical) = ${reports.length} đã kiểm toán + ${nonTrashedExcluded} loại trừ (phi phần mềm/lịch sử/không nguồn/Pro hợp nhất). Thùng rác (isDeleted): ${trashed} hồ sơ.`
      : `Đã kiểm toán ${reports.length} hồ sơ, loại trừ ${nonTrashedExcluded} hồ sơ (thùng rác riêng: ${trashed}).`;

  return {
    id: makeV38Id('consaud'),
    scope,
    generatedAt: new Date().toISOString(),
    totalProjectsAudited: reports.length,
    excludedCount,
    excludedReasonsSummary,
    totals,
    topBlockers,
    projectSummaries,
    aiAnalysisNote: sanitizeAiAnalysisNote(aiAnalysisNote),
    honestyBannerVi: 'Báo cáo tổng hợp dựa 100% trên bằng chứng máy thu thập từng dự án. Các mục thiếu token/probe live được ghi rõ UNKNOWN — không tạo Blueprint, không tạo GATE_01.',
    canonicalTotal,
    nonDeletedTotal,
    trashedCount: trashed,
    reconciliationNoteVi,
    detailedReports: reports,
  };
}

export function formatConsolidatedAuditCsv(report: ConsolidatedPortfolioAuditReport): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };
  const headers = [
    'projectCode',
    'projectName',
    'lifecycleStatus',
    'operationalReadiness',
    'pass',
    'fail',
    'warning',
    'unknown',
    'evidenceFreshness',
    'reportId',
  ];
  const rows = report.projectSummaries.map((p) =>
    [
      p.projectCode,
      p.projectName,
      p.lifecycleStatus,
      p.operationalReadiness,
      p.pass,
      p.fail,
      p.warning,
      p.unknown,
      p.evidenceFreshness,
      p.reportId,
    ]
      .map(esc)
      .join(',')
  );
  return [headers.map(esc).join(','), ...rows].join('\n');
}

/**
 * One-Time Setup Engine (Section D):
 * 12-step reusable setup plan across all 9 ecosystem integrations.
 */
export function buildProjectSetupPlan12(params: {
  store: HubStore;
  project: Project;
  runtime: RuntimeCapabilitySnapshot;
  envPresentSet?: Set<string>;
}): SetupEngineProjectPlan {
  const { store, project, runtime, envPresentSet } = params;
  const reg = getCanonicalRegistryEntry(project.code);
  const registryClass: ProjectRegistryClass = reg?.registryClass || 'active';
  const partner = resolveSharedPlatformPartner(store.projects, project);
  const gh = project.resources?.github;
  const vc = project.resources?.vercel;
  const sb = project.resources?.supabase;
  const dbRes = project.resources?.database;
  const hasFirebase = dbRes?.provider === 'firebase_firestore' || dbRes?.provider === 'firebase_rtdb';
  const gm = project.resources?.gemini;

  const isKeyPresent = (envName: string): boolean => {
    if (envPresentSet) return envPresentSet.has(envName);
    return Boolean(process.env[envName] && String(process.env[envName]).trim().length > 0);
  };

  const integrations: SetupEngineIntegrationRow[] = ONE_TIME_SETUP_INTEGRATIONS_9.map((def) => {
    const missingEnvNames = def.envNames.filter((n) => !isKeyPresent(n));
    const systemConfigured = missingEnvNames.length < def.envNames.length ||
      (def.id === 'gemini' && runtime.geminiConfigured) ||
      (def.id === 'supabase' && runtime.persistenceMode === 'supabase_postgres') ||
      (def.id === 'github' && Boolean(runtime.githubTokenPresent)) ||
      (def.id === 'vercel' && Boolean(runtime.vercelTokenPresent));

    const explicitlyUsed =
      def.defaultRequiredForActive && (registryClass === 'active' || registryClass === 'consolidated')
        ? true
        : project.services.some((s) => def.serviceMatchIds.includes(s.toLowerCase()));

    let projectMapped = false;
    let reusedResourceId: string | null = null;
    let state: SetupStep12State = 'NOT_REQUIRED';
    let notes = 'Không bắt buộc cho dự án này.';

    if (def.id === 'github') {
      reusedResourceId = gh?.repoFullName || partner?.partnerRepo || null;
      projectMapped = Boolean(reusedResourceId);
      state = gh?.status === 'verified' ? 'VERIFIED' : projectMapped ? 'READY' : explicitlyUsed ? 'NEEDS_OWNER' : 'NOT_REQUIRED';
      notes = gh?.status === 'verified' ? 'Tái sử dụng repo GitHub đã xác minh (không tạo mới).' : reusedResourceId ? `Ứng viên tái sử dụng: ${reusedResourceId}` : 'Cần xác nhận repo hiện hữu.';
    } else if (def.id === 'vercel') {
      reusedResourceId = vc?.projectName || vc?.vercelProjectId || null;
      projectMapped = Boolean(reusedResourceId);
      state = vc?.status === 'verified' ? 'VERIFIED' : projectMapped ? 'READY' : explicitlyUsed ? 'NEEDS_OWNER' : 'NOT_REQUIRED';
      notes = vc?.status === 'verified' ? 'Tái sử dụng Vercel project đã xác minh.' : reusedResourceId ? `Ứng viên tái sử dụng: ${reusedResourceId}` : 'Cần ánh xạ Vercel project hiện hữu.';
    } else if (def.id === 'supabase') {
      reusedResourceId = sb?.projectRef || null;
      projectMapped = Boolean(reusedResourceId);
      state = sb?.status === 'verified' ? 'VERIFIED' : projectMapped ? 'READY' : explicitlyUsed ? 'MISSING_CREDENTIAL' : 'NOT_REQUIRED';
      notes = projectMapped ? `Tái sử dụng Supabase ref=${reusedResourceId} (không reset DB).` : explicitlyUsed ? 'Cần Supabase project ref.' : 'Không bắt buộc Supabase riêng.';
    } else if (def.id === 'firebase') {
      reusedResourceId = hasFirebase ? (dbRes?.provider || 'firebase') : null;
      projectMapped = hasFirebase;
      state = hasFirebase && dbRes?.status === 'VERIFIED' ? 'VERIFIED' : hasFirebase ? 'READY' : explicitlyUsed ? 'MISSING_CREDENTIAL' : 'NOT_REQUIRED';
      notes = hasFirebase ? `Tái sử dụng Firebase (${dbRes?.provider}).` : 'Tùy chọn theo nhu cầu dự án.';
    } else if (def.id === 'gemini') {
      reusedResourceId = gm?.model || (runtime.geminiConfigured ? runtime.geminiModelLabel : null);
      projectMapped = Boolean(gm && gm.status !== 'unlinked');
      state = store.adapterVerifications?.gemini?.state === 'CONNECTED'
        ? 'VERIFIED'
        : systemConfigured
          ? 'READY'
          : explicitlyUsed
            ? 'MISSING_CREDENTIAL'
            : 'NOT_REQUIRED';
      notes = systemConfigured ? 'Tái sử dụng Gemini server-side key hiện hữu (không lộ key).' : 'Chưa cấu hình GEMINI_API_KEY phía server.';
    } else if (def.id === 'google_drive') {
      const driveEntry = store.driveRegistry.find((d) => d.projectId === project.id);
      reusedResourceId = driveEntry?.externalId || null;
      projectMapped = Boolean(driveEntry);
      state = driveEntry?.syncState === 'verified' ? 'VERIFIED' : driveEntry ? 'READY' : explicitlyUsed ? 'NEEDS_OWNER' : 'NOT_REQUIRED';
      notes = driveEntry ? `Đã ánh xạ ${driveEntry.code} (${driveEntry.sourceKind}).` : 'Tùy chọn lưu trữ tài liệu.';
    } else if (def.id === 'payos') {
      projectMapped = project.services.includes('payos');
      state = projectMapped ? (systemConfigured ? 'NEEDS_OWNER' : 'MISSING_CREDENTIAL') : 'NOT_REQUIRED';
      notes = projectMapped ? 'Yêu cầu Owner duyệt riêng trước khi bật thanh toán thật.' : 'Không sử dụng PayOS.';
    } else {
      projectMapped = project.services.some((s) => def.serviceMatchIds.includes(s.toLowerCase()));
      state = projectMapped ? (systemConfigured ? 'READY' : 'MISSING_CREDENTIAL') : 'NOT_REQUIRED';
      notes = projectMapped ? (systemConfigured ? 'Sẵn sàng tái sử dụng instance hiện hữu.' : 'Thiếu URL/API key phía server.') : `Không bắt buộc ${def.label}.`;
    }

    return {
      integrationId: def.id,
      label: def.label,
      requiredForProject: explicitlyUsed,
      systemConfigured,
      projectMapped,
      reusedResourceId,
      missingEnvNames: explicitlyUsed ? missingEnvNames : [],
      state,
      notes,
    };
  });

  const envMissing = store.envVars.filter((e) => e.projectId === project.id && e.status === 'missing').map((e) => e.key);
  const steps: SetupEngineStep[] = [
    { order: 1, code: 'DISCOVER', labelVi: 'Khám phá hồ sơ hiện hữu', state: 'VERIFIED', detail: `${project.code} (${registryClass}) — không tạo dự án mới.`, reusedResource: project.id, missingItems: [], ownerAction: null },
    { order: 2, code: 'CANONICAL_REPO', labelVi: 'Ánh xạ GitHub canonical', state: integrations[0].state, detail: integrations[0].notes, reusedResource: integrations[0].reusedResourceId, missingItems: integrations[0].missingEnvNames, ownerAction: integrations[0].state === 'NEEDS_OWNER' ? 'Xác nhận repository GitHub hiện hữu.' : null },
    { order: 3, code: 'DEPLOY_TARGET', labelVi: 'Ánh xạ Vercel deployment', state: integrations[1].state, detail: integrations[1].notes, reusedResource: integrations[1].reusedResourceId, missingItems: integrations[1].missingEnvNames, ownerAction: integrations[1].state === 'NEEDS_OWNER' ? 'Xác nhận Vercel Project ID / Team ID.' : null },
    { order: 4, code: 'DATABASE', labelVi: 'Kiểm tra Database tái sử dụng', state: integrations[2].state !== 'NOT_REQUIRED' ? integrations[2].state : integrations[3].state, detail: integrations[2].projectMapped ? integrations[2].notes : integrations[3].notes, reusedResource: integrations[2].reusedResourceId || integrations[3].reusedResourceId, missingItems: [], ownerAction: null },
    { order: 5, code: 'ENV_METADATA', labelVi: 'Đối chiếu biến môi trường (chỉ tên)', state: envMissing.length > 0 ? 'MISSING_CREDENTIAL' : 'READY', detail: envMissing.length > 0 ? `Thiếu: ${envMissing.join(', ')}` : 'Không ghi nhận biến missing trong registry.', reusedResource: null, missingItems: envMissing, ownerAction: envMissing.length > 0 ? 'Dùng Safe Env Import Preview để bổ sung không ghi đè.' : null },
    { order: 6, code: 'AUTH_CHECK', labelVi: 'Kiểm tra Auth / OAuth', state: 'UNKNOWN', detail: 'Không tự động tạo/xoay secret hoặc đổi cấu hình OAuth.', reusedResource: null, missingItems: [], ownerAction: null },
    { order: 7, code: 'PERMISSIONS', labelVi: 'Kiểm tra quyền truy cập tích hợp', state: runtime.githubTokenPresent && runtime.vercelTokenPresent ? 'READY' : 'MISSING_CREDENTIAL', detail: `GitHub token=${runtime.githubTokenPresent ? 'present' : 'missing'} · Vercel token=${runtime.vercelTokenPresent ? 'present' : 'missing'}.`, reusedResource: null, missingItems: [!runtime.githubTokenPresent ? 'GITHUB_TOKEN' : '', !runtime.vercelTokenPresent ? 'VERCEL_TOKEN' : ''].filter(Boolean), ownerAction: (!runtime.githubTokenPresent || !runtime.vercelTokenPresent) ? 'Cấu hình biến môi trường token trên server.' : null },
    { order: 8, code: 'GAP_LIST', labelVi: 'Tổng hợp hạng mục còn thiếu', state: integrations.some((i) => i.state === 'NEEDS_OWNER' || i.state === 'MISSING_CREDENTIAL') ? 'NEEDS_OWNER' : 'VERIFIED', detail: `${integrations.filter((i) => i.state === 'NEEDS_OWNER' || i.state === 'MISSING_CREDENTIAL').length} tích hợp cần bổ sung hoặc xác nhận.`, reusedResource: null, missingItems: integrations.flatMap((i) => i.missingEnvNames), ownerAction: null },
    { order: 9, code: 'PLAN_DRY_RUN', labelVi: 'Lập kế hoạch Dry-Run (mặc định an toàn)', state: 'READY', detail: 'Mọi thao tác ghi mặc định dryRun=true và không tạo tài nguyên trùng.', reusedResource: null, missingItems: [], ownerAction: null },
    { order: 10, code: 'EXECUTE_AUTHORIZED', labelVi: 'Thực thi phần đã được cấp phép', state: 'NEEDS_OWNER', detail: 'Chỉ thực thi thay đổi sau khi Owner xác nhận rõ ràng.', reusedResource: null, missingItems: [], ownerAction: 'Chuyển sang tab Owner Checkpoints nếu có mục cần duyệt.' },
    { order: 11, code: 'VERIFY_LIVE', labelVi: 'Xác minh bằng chứng sau kết nối', state: gh?.status === 'verified' && vc?.status === 'verified' ? 'VERIFIED' : 'UNKNOWN', detail: 'Không đánh dấu VERIFIED khi thiếu probe live.', reusedResource: null, missingItems: [], ownerAction: null },
    { order: 12, code: 'SAVE_AUDIT', labelVi: 'Lưu bằng chứng & lịch sử audit', state: 'READY', detail: 'Tự động ghi vào lịch sử audit hiện hữu của Hub.', reusedResource: null, missingItems: [], ownerAction: null },
  ];

  const completedStepsCount = steps.filter((s) => s.state === 'VERIFIED' || s.state === 'NOT_REQUIRED').length;

  return {
    id: makeV38Id('setup12'),
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    registryClass,
    generatedAt: new Date().toISOString(),
    integrations,
    steps,
    completedStepsCount,
    totalStepsCount: 12,
    neverDuplicateGuard: true,
    dryRunDefault: true,
  };
}

/**
 * Connection Center (Section E):
 * Cleanly separates 5 layers and fixes legacy `16/17` / `5%` distortion.
 */
export function buildConnectionCenterReport(params: {
  store: HubStore;
  runtime: RuntimeCapabilitySnapshot;
  schemaVersion: string;
  envPresentSet?: Set<string>;
}): ConnectionCenterReport {
  const { store, runtime, schemaVersion, envPresentSet } = params;
  const isKeyPresent = (envName: string): boolean => {
    if (envPresentSet) return envPresentSet.has(envName);
    return Boolean(process.env[envName] && String(process.env[envName]).trim().length > 0);
  };

  const nonDeleted = store.projects.filter((p) => !p.isDeleted);
  const lifecycleBreakdown: ConnectionCenterReport['lifecycleBreakdown'] = {
    active: 0,
    consolidated_pro: 0,
    historical: 0,
    no_source: 0,
    non_software: 0,
  };
  const activeProjects: Project[] = [];
  for (const p of nonDeleted) {
    const cls = getCanonicalRegistryEntry(p.code)?.registryClass || 'active';
    if (cls === 'consolidated') lifecycleBreakdown.consolidated_pro += 1;
    else lifecycleBreakdown[cls] = (lifecycleBreakdown[cls] || 0) + 1;
    if (cls === 'active') activeProjects.push(p);
  }

  const integrations: ConnectionCenterReport['integrations'] = ONE_TIME_SETUP_INTEGRATIONS_9.map((def) => {
    const missingEnvNames = def.envNames.filter((n) => !isKeyPresent(n));
    const persisted = store.adapterVerifications?.[def.id];
    let systemState: 'CONNECTED' | 'CONFIGURED' | 'NOT_CONFIGURED' | 'ERROR' = 'NOT_CONFIGURED';
    if (persisted?.state === 'CONNECTED') systemState = 'CONNECTED';
    else if (persisted?.state === 'ERROR') systemState = 'ERROR';
    else if (
      missingEnvNames.length < def.envNames.length ||
      (def.id === 'gemini' && runtime.geminiConfigured) ||
      (def.id === 'supabase' && runtime.persistenceMode === 'supabase_postgres') ||
      (def.id === 'github' && runtime.githubTokenPresent) ||
      (def.id === 'vercel' && runtime.vercelTokenPresent)
    ) {
      systemState = 'CONFIGURED';
    }

    let projectMappingsCount = 0;
    if (def.id === 'github') projectMappingsCount = nonDeleted.filter((p) => Boolean(p.resources?.github?.repoFullName)).length;
    else if (def.id === 'vercel') projectMappingsCount = nonDeleted.filter((p) => Boolean(p.resources?.vercel?.projectName)).length;
    else if (def.id === 'supabase') projectMappingsCount = nonDeleted.filter((p) => Boolean(p.resources?.supabase?.projectRef)).length;
    else if (def.id === 'firebase') projectMappingsCount = nonDeleted.filter((p) => p.resources?.database?.provider === 'firebase_firestore' || p.resources?.database?.provider === 'firebase_rtdb').length;
    else if (def.id === 'google_drive') projectMappingsCount = store.driveRegistry.filter((d) => Boolean(d.projectId)).length;
    else projectMappingsCount = nonDeleted.filter((p) => p.services.some((s) => def.serviceMatchIds.includes(s.toLowerCase()))).length;

    const credentialPresent = systemState === 'CONNECTED' || systemState === 'CONFIGURED';
    const permissionVerified: 'VERIFIED' | 'UNVERIFIED' | 'NOT_CONFIGURED' =
      systemState === 'CONNECTED' ? 'VERIFIED' : credentialPresent ? 'UNVERIFIED' : 'NOT_CONFIGURED';
    const runtimeConnectivity: 'ONLINE' | 'NOT_PROBED' | 'OFFLINE' | 'UNKNOWN' =
      systemState === 'CONNECTED' ? 'ONLINE' : systemState === 'ERROR' ? 'OFFLINE' : credentialPresent ? 'NOT_PROBED' : 'UNKNOWN';

    return {
      id: def.id,
      label: def.label,
      systemState,
      credentialPresent,
      permissionVerified,
      runtimeConnectivity,
      projectMappingsCount,
      missingEnvNames,
      lastCheckedAt: persisted?.lastVerifiedAt || null,
      note:
        systemState === 'CONNECTED'
          ? 'Đã probe thành công cấp hệ thống.'
          : systemState === 'CONFIGURED'
            ? 'Đã có biến môi trường nhưng chưa xác minh probe live.'
            : 'Chưa cấu hình khóa phía server.',
    };
  });

  const systemConnectedOrConfigured = integrations.filter((i) => i.systemState === 'CONNECTED' || i.systemState === 'CONFIGURED').length;
  const credCount = integrations.filter((i) => i.credentialPresent).length;
  const permVerified = integrations.filter((i) => i.permissionVerified === 'VERIFIED').length;
  const runtimeOnline = integrations.filter((i) => i.runtimeConnectivity === 'ONLINE').length;

  const activeLinkedVerified = activeProjects.filter((p) => {
    const ghOk = p.resources?.github?.status === 'verified';
    const vcOk = p.resources?.vercel?.status === 'verified';
    return ghOk || vcOk;
  }).length;

  const activeOperationalScoreSum = activeProjects.reduce((sum, p) => {
    const gh = p.resources?.github?.status === 'verified' ? 40 : p.resources?.github?.repoFullName ? 20 : 0;
    const vc = p.resources?.vercel?.status === 'verified' ? 40 : p.resources?.vercel?.projectName ? 20 : 0;
    const db = p.resources?.supabase?.status === 'verified' ? 20 : p.resources?.supabase?.projectRef ? 10 : 0;
    return sum + Math.min(100, gh + vc + db);
  }, 0);
  const activeOnlyOperationalReadinessPct = activeProjects.length > 0
    ? Math.round(activeOperationalScoreSum / activeProjects.length)
    : 0;

  // Legacy score across ALL 44 profiles (explicitly shown only for transparency comparison)
  const legacyAll44Sum = nonDeleted.reduce((sum, p) => {
    const gh = p.resources?.github?.status === 'verified' ? 40 : 0;
    const vc = p.resources?.vercel?.status === 'verified' ? 40 : 0;
    const db = p.resources?.supabase?.status === 'verified' ? 20 : 0;
    return sum + gh + vc + db;
  }, 0);
  const legacyAll44ReadinessPct = nonDeleted.length > 0 ? Math.round(legacyAll44Sum / nonDeleted.length) : 0;

  const layers: ConnectionCenterLayerMetric[] = [
    {
      id: 'system',
      labelVi: '1. Tích hợp cấp hệ thống',
      connectedOrReady: systemConnectedOrConfigured,
      total: integrations.length,
      unknownOrUnverified: integrations.length - systemConnectedOrConfigured,
      detailVi: 'Số dịch vụ trong 9 tích hợp lõi có kết nối/cấu hình cấp hệ thống (tách riêng dịch vụ tùy chọn của dự án con).',
    },
    {
      id: 'mapping',
      labelVi: '2. Ánh xạ cấp dự án (Active)',
      connectedOrReady: activeLinkedVerified,
      total: activeProjects.length,
      unknownOrUnverified: Math.max(0, activeProjects.length - activeLinkedVerified),
      detailVi: 'Chỉ tính trên các dự án Active canonical — không gộp hồ sơ phi phần mềm hoặc lưu trữ.',
    },
    {
      id: 'credentials',
      labelVi: '3. Khóa / Credentials sẵn có',
      connectedOrReady: credCount,
      total: integrations.length,
      unknownOrUnverified: integrations.length - credCount,
      detailVi: 'Chỉ kiểm tra trạng thái tồn tại tên biến môi trường phía server — tuyệt đối không lộ giá trị secret.',
    },
    {
      id: 'permissions',
      labelVi: '4. Xác minh quyền truy cập',
      connectedOrReady: permVerified,
      total: integrations.length,
      unknownOrUnverified: integrations.length - permVerified,
      detailVi: 'Cần probe live xác nhận token đủ quyền đọc/ghi đúng phạm vi.',
    },
    {
      id: 'runtime',
      labelVi: '5. Kết nối Runtime live',
      connectedOrReady: runtimeOnline,
      total: integrations.length,
      unknownOrUnverified: integrations.length - runtimeOnline,
      detailVi: 'Phản ánh kết quả kiểm tra kết nối thật gần nhất.',
    },
  ];

  return {
    schemaVersion,
    generatedAt: new Date().toISOString(),
    layers,
    integrations,
    metricsComparison: {
      legacyAll44ReadinessPct,
      activeOnlyOperationalReadinessPct,
      activeProjectsCount: activeProjects.length,
      totalRecordsCount: nonDeleted.length,
      nonSoftwareOrExcludedCount: nonDeleted.length - activeProjects.length,
      systemAdaptersConnected: systemConnectedOrConfigured,
      systemAdaptersTotal: integrations.length,
      explanationVi: `Số liệu cũ tính trên cả ${nonDeleted.length} hồ sơ (gồm ${lifecycleBreakdown.non_software} phi phần mềm, ${lifecycleBreakdown.no_source} không mã nguồn, ${lifecycleBreakdown.historical} lịch sử) nên bị kéo thấp. Mức sẵn sàng thực tế phải tách riêng trên ${activeProjects.length} dự án Active.`,
    },
    lifecycleBreakdown,
  };
}

/**
 * Safe Env Import Preview (Section E):
 * Parses `.env` text, returns key names ONLY (never plaintext values), never overwrites existing keys.
 */
export function planSafeEnvImport(params: {
  rawEnvText: string;
  existingKeys: Set<string>;
  actor: string;
}): EnvImportAuditEntry {
  const { rawEnvText, existingKeys, actor } = params;
  const lines = String(rawEnvText || '').split(/\r?\n/);
  const keysToAdd: string[] = [];
  const skippedExisting: string[] = [];
  const seen = new Set<string>();
  let invalidLinesCount = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) {
      invalidLinesCount += 1;
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim().replace(/^export\s+/, '');
    if (!/^[A-Z_][A-Z0-9_]{1,80}$/.test(key)) {
      invalidLinesCount += 1;
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    if (existingKeys.has(key)) {
      skippedExisting.push(key);
    } else {
      keysToAdd.push(key);
    }
  }

  return {
    id: makeV38Id('envimp'),
    keysToAdd,
    skippedExisting,
    invalidLinesCount,
    dryRun: true,
    importedBy: actor,
    at: new Date().toISOString(),
  };
}

/**
 * Owner Checkpoint Center (Section G):
 * Groups all pending owner-required items into the 6 required classes in Vietnamese.
 */
export function buildOwnerCheckpointCenterReport(params: {
  store: HubStore;
  runtime: RuntimeCapabilitySnapshot;
}): OwnerCheckpointCenterReport {
  const { store, runtime } = params;
  const items: OwnerCheckpointClassifiedItem[] = [];
  const byCategory: Record<OwnerCheckpointCategory, number> = {
    missing_permission: 0,
    missing_credentials: 0,
    ambiguous_resource_mapping: 0,
    otp_account_verification: 0,
    paid_service_approval: 0,
    production_change_approval: 0,
  };
  const pushItem = (item: Omit<OwnerCheckpointClassifiedItem, 'id' | 'categoryLabelVi'>) => {
    byCategory[item.category] += 1;
    items.push({
      id: makeV38Id('ownchk'),
      categoryLabelVi: OWNER_CHECKPOINT_CATEGORY_LABELS_VI[item.category],
      ...item,
    });
  };

  // 1. Existing pending approval gates (never auto-approved or repeated!)
  for (const gate of store.approvalGates) {
    if (gate.status !== 'pending') continue;
    const isProd = gate.gateCode === 'GATE_04' || /production|golive|go-live/i.test(gate.title);
    const isPaid = /payos|thanh toán|paid|billing|chi phí/i.test(gate.title + ' ' + gate.scopeSummary);
    const cat: OwnerCheckpointCategory = isPaid
      ? 'paid_service_approval'
      : isProd
        ? 'production_change_approval'
        : 'production_change_approval';
    const proj = gate.projectId ? store.projects.find((p) => p.id === gate.projectId) : null;
    pushItem({
      category: cat,
      priority: isProd ? 'P0' : 'P1',
      projectId: gate.projectId,
      projectCode: proj?.code || null,
      title: gate.title,
      reasonVi: `Cổng phê duyệt ${gate.gateCode} đang ở trạng thái chờ Owner.`,
      instructionVi: 'Mở mục Phê duyệt để kiểm tra chi tiết rồi bấm Duyệt hoặc Yêu cầu sửa (hệ thống không tự duyệt).',
      sourceType: 'gate',
      sourceId: gate.id,
      createdAt: gate.requestedAt,
    });
  }

  // 2. Missing system credentials (names only, never secret values)
  if (!runtime.githubTokenPresent) {
    pushItem({
      category: 'missing_credentials',
      priority: 'P1',
      projectId: null,
      projectCode: null,
      title: 'Thiếu GITHUB_TOKEN phía server',
      reasonVi: 'Không có token GitHub để truy vấn commit HEAD và GitHub Actions live.',
      instructionVi: 'Thêm GITHUB_TOKEN (quyền chỉ đọc repo/actions) vào biến môi trường server rồi bấm Force Refresh.',
      sourceType: 'service',
      sourceId: 'github',
      createdAt: new Date().toISOString(),
    });
  }
  if (!runtime.vercelTokenPresent) {
    pushItem({
      category: 'missing_credentials',
      priority: 'P1',
      projectId: null,
      projectCode: null,
      title: 'Thiếu VERCEL_TOKEN phía server',
      reasonVi: 'Không thể xác minh live deployment Vercel và độ khớp commit.',
      instructionVi: 'Thêm VERCEL_TOKEN (read-only) vào biến môi trường server rồi kiểm tra lại Connection Center.',
      sourceType: 'service',
      sourceId: 'vercel',
      createdAt: new Date().toISOString(),
    });
  }

  // 3. Ambiguous resource mappings among active/consolidated software projects
  for (const p of store.projects) {
    if (p.isDeleted) continue;
    const cls = getCanonicalRegistryEntry(p.code)?.registryClass || 'active';
    if (cls !== 'active' && cls !== 'consolidated') continue;
    const ghStatus = p.resources?.github?.status;
    const vcStatus = p.resources?.vercel?.status;
    if (ghStatus === 'ambiguous' || vcStatus === 'ambiguous' || ghStatus === 'error' || vcStatus === 'error') {
      pushItem({
        category: 'ambiguous_resource_mapping',
        priority: 'P0',
        projectId: p.id,
        projectCode: p.code,
        title: `${p.code}: Tài nguyên GitHub/Vercel cần chốt ánh xạ`,
        reasonVi: `GitHub=${ghStatus || 'unlinked'} · Vercel=${vcStatus || 'unlinked'}.`,
        instructionVi: `Mở dự án ${p.code} trong Resource Mapping và chọn đúng Repository ID / Vercel Project ID (không chọn theo tên tương tự).`,
        sourceType: 'resource',
        sourceId: p.id,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // 4. Open human checkpoints marked as OTP / permission / verification
  for (const cp of store.checkpoints) {
    if (cp.status !== 'awaiting_authentication' && cp.status !== 'awaiting_approval') continue;
    const text = `${cp.title} ${cp.note || ''} ${cp.reason}`.toLowerCase();
    const cat: OwnerCheckpointCategory = /otp|2fa|authenticator|login|xác minh tài khoản|captcha/.test(text)
      ? 'otp_account_verification'
      : /quyền|permission|scope|oauth|access/.test(text)
        ? 'missing_permission'
        : /thanh toán|paid|billing|gói trả phí/.test(text)
          ? 'paid_service_approval'
          : /key|token|credential|env/.test(text)
            ? 'missing_credentials'
            : 'ambiguous_resource_mapping';
    const proj = cp.projectId ? store.projects.find((p) => p.id === cp.projectId) : null;
    pushItem({
      category: cat,
      priority: 'P1',
      projectId: cp.projectId || null,
      projectCode: proj?.code || null,
      title: cp.title,
      reasonVi: cp.note || 'Cần Owner xử lý bước thủ công bên ngoài API.',
      instructionVi: 'Thực hiện đúng bước còn thiếu rồi bấm đánh dấu hoàn tất để không bị nhắc lại.',
      sourceType: 'setup',
      sourceId: cp.id,
      createdAt: cp.requestedAt || new Date().toISOString(),
    });
  }

  // 5. Open repair incidents requiring approval
  for (const inc of store.repairIncidents || []) {
    if (inc.status === 'closed' || inc.status === 'dismissed' || inc.ownerApproved) continue;
    if (inc.status !== 'awaiting_approval' && inc.autonomyLevel < 5) continue;
    pushItem({
      category: 'production_change_approval',
      priority: inc.severity === 'critical' ? 'P0' : 'P1',
      projectId: inc.projectId || null,
      projectCode: inc.projectCode || null,
      title: `Duyệt sửa sự cố: ${inc.category} (${inc.projectCode})`,
      reasonVi: `Sự cố mức ${inc.severity} yêu cầu Owner phê duyệt trước khi áp dụng.`,
      instructionVi: 'Mở tab Auto Repair trong Operations Center để xem chẩn đoán và duyệt hướng xử lý.',
      sourceType: 'repair',
      sourceId: inc.id,
      createdAt: inc.lastSeenAt || inc.detectedAt,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    totalItems: items.length,
    byCategory,
    items,
    preservedCompletedNoteVi: 'Các bước Owner đã xác nhận trước đây (TIM002 → TIM004, NEXA, PURE-GLOBAL, 18 AI Agents, 44 hồ sơ) được bảo toàn và KHÔNG yêu cầu làm lại.',
  };
}

/**
 * Batch Audit Job Queue creation (Section F)
 */
export function createBatchAuditJob(params: {
  scope: 'SELECTED_PROJECTS' | 'ALL_ACTIVE_PROJECTS';
  mode: OneCommandMode;
  targetProjects: Project[];
  concurrency?: number;
  actor: string;
}): V38BatchAuditJob {
  const nowIso = new Date().toISOString();
  const boundedConcurrency = Math.min(5, Math.max(1, Math.floor(params.concurrency || 3)));
  const items: V38BatchAuditItem[] = params.targetProjects.map((p) => ({
    projectId: p.id,
    projectCode: p.code,
    projectName: p.name,
    status: 'queued',
    attempts: 0,
    reportId: null,
    operationalReadiness: null,
    error: null,
    updatedAt: nowIso,
  }));

  return {
    id: makeV38Id('bjob38'),
    scope: params.scope,
    mode: params.mode,
    status: items.length > 0 ? 'queued' : 'completed',
    concurrency: boundedConcurrency,
    totalCount: items.length,
    completedCount: 0,
    failedCount: 0,
    skippedCount: 0,
    deduplicatedIncidentsCount: 0,
    cancelRequested: false,
    items,
    consolidatedReportId: null,
    createdBy: params.actor,
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: items.length === 0 ? nowIso : null,
  };
}

export function guardSafeInput(text: string): { ok: boolean; error?: string } {
  if (containsPlaintextSecret(text)) {
    return {
      ok: false,
      error: 'Bị chặn: Không được nhập API key, mật khẩu hoặc token bí mật vào yêu cầu.',
    };
  }
  return { ok: true };
}
