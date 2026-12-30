import crypto from 'node:crypto';
import { redactSecrets } from './security.ts';
import type {
  ContextFact,
  EvidenceConfidence,
  HubStore,
  NormalizedProjectContext,
  OneCommandMode,
  Project,
} from './src/types.ts';

export interface OneCommandModeDefinition {
  id: OneCommandMode;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  requiresExistingProject: boolean;
  allowsNewProject360: boolean;
  primaryAgents: string[];
}

export const ONE_COMMAND_MODES: Record<OneCommandMode, OneCommandModeDefinition> = {
  new_project: {
    id: 'new_project',
    labelVi: 'Khởi tạo dự án mới',
    labelEn: 'NEW PROJECT',
    descriptionVi: 'Tạo Blueprint mới từ ý tưởng, đưa vào GATE 01 trước khi tạo Project 360.',
    requiresExistingProject: false,
    allowsNewProject360: true,
    primaryAgents: ['agt-director', 'agt-research', 'agt-business', 'agt-arch', 'agt-uiux'],
  },
  upgrade_project: {
    id: 'upgrade_project',
    labelVi: 'Nâng cấp dự án hiện hữu',
    labelEn: 'UPGRADE PROJECT',
    descriptionVi: 'Phân tích nâng cấp trực tiếp trên Project ID hiện có — không tạo Project 360 trùng.',
    requiresExistingProject: true,
    allowsNewProject360: false,
    primaryAgents: ['agt-director', 'agt-arch', 'agt-prompt', 'agt-coding', 'agt-review'],
  },
  audit_project: {
    id: 'audit_project',
    labelVi: 'Rà soát & kiểm toán',
    labelEn: 'AUDIT PROJECT',
    descriptionVi: 'Kiểm toán kiến trúc, bảo mật, RLS, bằng chứng thật trên dự án đã chọn.',
    requiresExistingProject: true,
    allowsNewProject360: false,
    primaryAgents: ['agt-security', 'agt-compliance', 'agt-review', 'agt-db'],
  },
  fix_project: {
    id: 'fix_project',
    labelVi: 'Phát hiện & sửa lỗi',
    labelEn: 'FIX PROJECT',
    descriptionVi: 'Khoanh vùng nguyên nhân lỗi, lập kế hoạch vá an toàn trên nhánh dev.',
    requiresExistingProject: true,
    allowsNewProject360: false,
    primaryAgents: ['agt-coding', 'agt-testing', 'agt-review', 'agt-devops'],
  },
  golive_project: {
    id: 'golive_project',
    labelVi: 'Hoàn thiện triển khai',
    labelEn: 'GOLIVE PROJECT',
    descriptionVi: 'Kiểm tra checklist Production Readiness, env names, rollback trước GATE 04.',
    requiresExistingProject: true,
    allowsNewProject360: false,
    primaryAgents: ['agt-release', 'agt-devops', 'agt-security', 'agt-config'],
  },
  operate_project: {
    id: 'operate_project',
    labelVi: 'Vận hành & giám sát',
    labelEn: 'OPERATE PROJECT',
    descriptionVi: 'Đánh giá sức khỏe vận hành, chi phí API, hạn mức và đề xuất cải tiến.',
    requiresExistingProject: true,
    allowsNewProject360: false,
    primaryAgents: ['agt-monitor', 'agt-cost', 'agt-docs'],
  },
};

export interface PipelineStageAssignment {
  stage: string;
  labelVi: string;
  agentIds: string[];
  gate?: string;
}

// Canonical non-overlapping assignment of all 18 AI agents across the Factory pipeline.
export const FACTORY_PIPELINE_STAGES: PipelineStageAssignment[] = [
  { stage: 'one_command', labelVi: 'One Command 2.0', agentIds: ['agt-director'] },
  { stage: 'context', labelVi: 'Project Context Engine', agentIds: ['agt-research', 'agt-config'] },
  { stage: 'blueprint', labelVi: 'Blueprint & Kiến trúc', agentIds: ['agt-business', 'agt-arch', 'agt-uiux', 'agt-db'], gate: 'GATE_01' },
  { stage: 'prompt', labelVi: 'Super Mega Prompt', agentIds: ['agt-prompt'], gate: 'GATE_02' },
  { stage: 'handoff', labelVi: 'AI Studio Handoff', agentIds: ['agt-coding'] },
  { stage: 'verification', labelVi: 'GitHub Verification & Review', agentIds: ['agt-review'] },
  { stage: 'qa', labelVi: 'Build & QA', agentIds: ['agt-testing', 'agt-security'], gate: 'GATE_03' },
  { stage: 'readiness', labelVi: 'Production Readiness', agentIds: ['agt-compliance', 'agt-release'], gate: 'GATE_04' },
  { stage: 'golive', labelVi: 'GoLive & Rollback', agentIds: ['agt-devops'] },
  { stage: 'operations', labelVi: 'Operations & Cost', agentIds: ['agt-monitor', 'agt-cost', 'agt-docs'] },
];

export interface IntentDetectionResult {
  mode: OneCommandMode;
  intentSource: 'explicit' | 'auto_detected';
  matchedProjectId: string | null;
  matchedProjectCode: string | null;
  confidence: 'high' | 'medium' | 'low';
  reasonVi: string;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export function classifyOneCommandIntent(params: {
  requestText: string;
  explicitMode?: string | null;
  targetProjectId?: string | null;
  projects: Project[];
}): IntentDetectionResult {
  const { requestText, explicitMode, targetProjectId, projects } = params;
  const active = projects.filter((p) => !p.isDeleted);
  const norm = normalizeText(requestText);

  let matchedProject: Project | undefined;
  if (targetProjectId) {
    matchedProject = active.find((p) => p.id === targetProjectId || p.code.toLowerCase() === targetProjectId.toLowerCase());
  }
  if (!matchedProject) {
    // Match explicit TIM code or distinctive project name mentioned in prompt
    matchedProject = active.find((p) => {
      const code = p.code.toLowerCase();
      if (code.length >= 4 && new RegExp(`\\b${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(requestText)) {
        return true;
      }
      const pName = normalizeText(p.name);
      return pName.length >= 6 && norm.includes(pName);
    });
  }

  const validExplicit =
    typeof explicitMode === 'string' && explicitMode in ONE_COMMAND_MODES
      ? (explicitMode as OneCommandMode)
      : null;

  if (validExplicit) {
    return {
      mode: validExplicit,
      intentSource: 'explicit',
      matchedProjectId: matchedProject?.id || null,
      matchedProjectCode: matchedProject?.code || null,
      confidence: 'high',
      reasonVi: `Người dùng chọn trực tiếp chế độ ${ONE_COMMAND_MODES[validExplicit].labelEn}.`,
    };
  }

  const rules: Array<{ mode: OneCommandMode; patterns: RegExp[]; reasonVi: string }> = [
    {
      mode: 'fix_project',
      patterns: [/\b(fix|sua loi|bug|error|hotfix|crash|timeout|hong|loi|khac phuc|va loi|502|503|404|409)\b/],
      reasonVi: 'Phát hiện từ khóa sửa lỗi / khắc phục sự cố.',
    },
    {
      mode: 'audit_project',
      patterns: [/\b(audit|kiem toan|ra soat|danh gia|review|bao mat|security|rls|rbac|check)\b/],
      reasonVi: 'Phát hiện từ khóa kiểm toán / rà soát / bảo mật.',
    },
    {
      mode: 'golive_project',
      patterns: [/\b(go[\s-]?live|trien khai|deploy|production|release|phat hanh|cutover|readiness)\b/],
      reasonVi: 'Phát hiện từ khóa triển khai / Production GoLive.',
    },
    {
      mode: 'operate_project',
      patterns: [/\b(operate|van hanh|giam sat|monitor|chi phi|cost|quota|han muc|hieu nang|performance|slo)\b/],
      reasonVi: 'Phát hiện từ khóa vận hành / giám sát / tối ưu chi phí.',
    },
    {
      mode: 'upgrade_project',
      patterns: [/\b(upgrade|nang cap|cai tien|bo sung|mo rong|update|refactor|toi uu|v\d+\.\d+|cap nhat|hien huu|them tinh nang)\b/],
      reasonVi: 'Phát hiện từ khóa nâng cấp / cải tiến dự án hiện hữu.',
    },
  ];

  for (const rule of rules) {
    if (rule.patterns.some((rx) => rx.test(norm))) {
      return {
        mode: rule.mode,
        intentSource: 'auto_detected',
        matchedProjectId: matchedProject?.id || null,
        matchedProjectCode: matchedProject?.code || null,
        confidence: matchedProject ? 'high' : 'medium',
        reasonVi: rule.reasonVi,
      };
    }
  }

  // If user selected a project without an explicit mode, default safely to upgrade_project (never duplicate!).
  if (matchedProject && targetProjectId) {
    return {
      mode: 'upgrade_project',
      intentSource: 'auto_detected',
      matchedProjectId: matchedProject.id,
      matchedProjectCode: matchedProject.code,
      confidence: 'medium',
      reasonVi: `Đã gắn dự án hiện hữu ${matchedProject.code} nên ưu tiên nâng cấp thay vì tạo mới trùng lặp.`,
    };
  }

  return {
    mode: 'new_project',
    intentSource: 'auto_detected',
    matchedProjectId: matchedProject?.id || null,
    matchedProjectCode: matchedProject?.code || null,
    confidence: 'medium',
    reasonVi: 'Không có dấu hiệu chỉnh sửa dự án hiện hữu — mặc định khởi tạo dự án mới.',
  };
}

export function findPotentialDuplicateProject(
  projects: Project[],
  title: string,
  code: string
): Project | null {
  const normCode = code.trim().toLowerCase();
  const normTitle = normalizeText(title.trim());
  const titleTokens = new Set(normTitle.split(/[^a-z0-9]+/).filter((t) => t.length >= 2));
  return (
    projects.find((p) => {
      if (p.isDeleted) return false;
      if (normCode && p.code.toLowerCase() === normCode) return true;
      const pn = normalizeText(p.name.trim());
      if (normTitle.length >= 6 && pn === normTitle) return true;
      if (titleTokens.size >= 2) {
        const pTokens = new Set(pn.split(/[^a-z0-9]+/).filter((t) => t.length >= 2));
        if (pTokens.size >= 2) {
          let inter = 0;
          for (const t of titleTokens) {
            if (pTokens.has(t)) inter += 1;
          }
          const union = new Set([...titleTokens, ...pTokens]).size;
          if (union > 0 && inter / union >= 0.75) return true;
        }
      }
      return false;
    }) || null
  );
}

export function computeOneCommandFingerprint(params: {
  mode: OneCommandMode;
  targetProjectId: string | null;
  requestText: string;
}): string {
  const normalized = `${params.mode}|${params.targetProjectId || 'ecosystem'}|${params.requestText.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 20);
}

// Short-TTL normalized context cache to cut latency & token work on repeated requests.
const CONTEXT_CACHE_TTL_MS = 60_000;
const contextCache = new Map<string, { expiresAt: number; value: NormalizedProjectContext }>();

export function clearProjectContextCache(): void {
  contextCache.clear();
}

function safeStr(raw: unknown, maxLen = 140): string {
  return redactSecrets(String(raw ?? '')).replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export interface BuildContextParams {
  store: HubStore;
  storeVersion: number;
  projectId: string | null;
  runtime: {
    appMode: string;
    persistenceMode: string;
    dbReady: boolean;
    dbHealthy: boolean;
    supabaseProjectHost: string | null;
    geminiModelLabel: string;
    geminiConfigured: boolean;
  };
  skipCache?: boolean;
}

export function buildNormalizedProjectContext(params: BuildContextParams): NormalizedProjectContext {
  const { store, storeVersion, projectId, runtime, skipCache } = params;
  const cacheKey = `${projectId || '__ecosystem__'}::v${storeVersion}::${runtime.geminiModelLabel}::${runtime.persistenceMode}`;
  const nowMs = Date.now();
  const STALE_MS = 6 * 60 * 60 * 1000;
  if (!skipCache) {
    const cached = contextCache.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) {
      const generatedMs = Date.parse(cached.value.generatedAt);
      const cacheAgeMs = Number.isFinite(generatedMs) ? Math.max(0, nowMs - generatedMs) : 0;
      return { ...cached.value, cacheHit: true, cacheAgeMs, forceRefreshed: false };
    }
  }

  const project = projectId ? store.projects.find((p) => p.id === projectId && !p.isDeleted) || null : null;
  const facts: ContextFact[] = [];
  const checkFresh = (iso?: string | null): { stale: boolean; ageMs: number | null } => {
    if (!iso) return { stale: false, ageMs: null };
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return { stale: false, ageMs: null };
    const ageMs = Math.max(0, nowMs - t);
    return { stale: ageMs > STALE_MS, ageMs };
  };
  const pushFact = (
    source: ContextFact['source'],
    label: string,
    value: string,
    confidence: EvidenceConfidence,
    checkedAt?: string | null,
    sourceRef?: string | null
  ) => {
    const { stale, ageMs } = checkFresh(checkedAt);
    const effectiveConfidence: EvidenceConfidence =
      confidence === 'VERIFIED' && stale ? 'STALE' : confidence;
    facts.push({
      source,
      label,
      value: safeStr(value, 180),
      confidence: effectiveConfidence,
      checkedAt: checkedAt || null,
      cacheAgeMs: ageMs,
      sourceRef: sourceRef || null,
    });
  };

  const nowIso = new Date(nowMs).toISOString();

  // --- Project 360 metadata ---
  if (project) {
    const srcVer = project.resources?.github.sourceVersion;
    const depVer = project.resources?.vercel.deploymentVersion;
    const verSummary = [
      `hồ sơ=v${project.version}`,
      srcVer ? `source=v${srcVer}` : 'source=UNKNOWN',
      depVer ? `deploy=${depVer}` : null,
    ].filter(Boolean).join(', ');
    pushFact('project360', 'Project', `${project.code} – ${project.name} (${project.status}, ${verSummary}, ${project.progress}%)`, 'VERIFIED', nowIso, 'store.projects');
    const verifiedStack = project.resources?.github.verifiedStack || [];
    if (verifiedStack.length > 0) {
      pushFact('project360', 'Verified Stack', `${verifiedStack.join(', ')} (nguồn: package.json)`, 'VERIFIED', project.resources?.github.lastSyncedAt || project.resources?.github.verifiedAt || nowIso, 'package.json');
    } else if (project.techStack.length > 0) {
      pushFact('project360', 'Stack (chưa xác minh package.json)', `${project.techStack.join(', ')} — KHÔNG khẳng định nếu chưa đọc repo`, 'INFERRED', null, 'project.techStack');
    } else {
      pushFact('project360', 'Stack', 'Chưa xác minh — cần đọc package.json/config thực tế (không suy đoán framework)', 'UNKNOWN');
    }
    pushFact('project360', 'Services', project.services.length ? project.services.join(', ') : 'Chưa gắn dịch vụ', project.services.length ? 'VERIFIED' : 'UNKNOWN', nowIso, 'project.services');
    const envNamesOnly = store.envVars
      .filter((e) => e.projectId === project.id)
      .slice(0, 12)
      .map((e) => `${e.key}:${e.status}`);
    pushFact(
      'project360',
      'Env metadata (names only)',
      envNamesOnly.length ? envNamesOnly.join(', ') : 'Chưa đăng ký env metadata',
      envNamesOnly.length ? 'VERIFIED' : 'UNKNOWN',
      nowIso,
      'store.envVars'
    );
    const kbCount = store.knowledgeBase.filter((k) => k.projectId === project.id).length;
    const testCount = store.testRuns.filter((t) => t.projectId === project.id).length;
    pushFact('project360', 'KB / Tests', `${kbCount} tài liệu KB · ${testCount} lượt test`, 'VERIFIED', nowIso, 'store.kb_tests');
  } else {
    const activeCount = store.projects.filter((p) => !p.isDeleted).length;
    pushFact('project360', 'Portfolio', `${activeCount} hồ sơ hiện hữu · ${store.factoryAgents.length} AI agents`, 'VERIFIED', nowIso, 'store.projects');
  }

  // --- GitHub verified adapter + project-level resource context ---
  const ghVerify = store.adapterVerifications?.github;
  const ghRes = project?.resources?.github;
  const linkedRepoIds = project
    ? new Set(store.projectRepositoryLinks.filter((l) => l.projectId === project.id && l.status !== 'rejected').map((l) => l.repositoryId))
    : null;
  const repos = project
    ? store.repositories.filter((r) => linkedRepoIds?.has(r.id))
    : store.repositories.slice(0, 5);

  const branchHeadSha = ghRes?.latestCommitSha || null;
  const ciCommitSha = ghRes?.ciStatus && ghRes.ciStatus !== 'unknown' ? (ghRes.latestCommitSha || null) : null;
  const vercelCommitSha: string | null = null;
  const shaAligned = branchHeadSha && ciCommitSha ? branchHeadSha === ciCommitSha : null;

  if (project && ghRes?.repoFullName) {
    const sysLabel = ghVerify?.state === 'CONNECTED' ? 'SYS:CONNECTED' : 'SYS:UNVERIFIED';
    const shaInfo = ghRes.latestCommitSha ? ` sha=${ghRes.latestCommitSha.slice(0, 7)}` : '';
    const ciInfo = ghRes.ciStatus && ghRes.ciStatus !== 'unknown' ? ` ci=${ghRes.ciStatus}` : '';
    pushFact(
      'github',
      'Repository',
      `${ghRes.repoFullName}@${ghRes.branch || 'main'}${shaInfo}${ciInfo} [PRJ:${ghRes.status} · ${sysLabel}]`,
      ghRes.status === 'verified' ? 'VERIFIED' : 'INFERRED',
      ghRes.lastSyncedAt || ghRes.verifiedAt || null,
      'project.resources.github'
    );
  } else if (repos.length > 0) {
    const topRepo = repos[0];
    pushFact(
      'github',
      'Repository',
      project
        ? repos.slice(0, 3).map((r) => `${r.fullName}@${r.defaultBranch} (${r.visibility})`).join('; ')
        : `${store.repositories.length} repo đã đồng bộ (mới nhất: ${topRepo.fullName})`,
      ghVerify?.state === 'CONNECTED' ? 'VERIFIED' : 'INFERRED',
      ghVerify?.lastVerifiedAt || null,
      'store.repositories'
    );
  } else if (ghVerify?.state === 'CONNECTED') {
    pushFact('github', 'Repository', 'GitHub cấp hệ thống CONNECTED nhưng dự án chưa liên kết repo', 'UNKNOWN', ghVerify.lastVerifiedAt, 'github');
  } else {
    pushFact('github', 'Repository', 'GitHub chưa đồng bộ / chưa liên kết dự án', 'UNKNOWN');
  }

  // --- Vercel verified adapter + project-level resource context ---
  const vcVerify = store.adapterVerifications?.vercel;
  const vcRes = project?.resources?.vercel;
  const deps = project
    ? store.deployments.filter((d) => d.projectId === project.id)
    : store.deployments.slice(0, 5);
  if (project && (vcRes?.projectName || vcRes?.productionUrl)) {
    const sysLabel = vcVerify?.state === 'CONNECTED' ? 'SYS:CONNECTED' : 'SYS:UNVERIFIED';
    const urlPart = vcRes.productionUrl || vcRes.domain || 'chưa có URL';
    pushFact(
      'vercel',
      'Deployment',
      `${vcRes.projectName || 'vercel'} · ${urlPart} [PRJ:${vcRes.status} · ${sysLabel}]`,
      vcRes.status === 'verified' ? 'VERIFIED' : 'INFERRED',
      vcRes.lastSyncedAt || vcRes.verifiedAt || null,
      'project.resources.vercel'
    );
  } else if (deps.length > 0) {
    const latest = deps[0];
    const prodLabel = latest.deploymentUrl || 'chưa có URL';
    pushFact(
      'vercel',
      'Deployment',
      project
        ? `${latest.vercelProjectName} · ${latest.status} · ${prodLabel}`
        : `${store.deployments.length} Vercel project đã đồng bộ (${latest.vercelProjectName})`,
      vcVerify?.state === 'CONNECTED' ? 'VERIFIED' : 'INFERRED',
      vcVerify?.lastVerifiedAt || null,
      'store.deployments'
    );
    if (project) {
      const doms = store.domains.filter((d) => d.projectId === project.id).map((d) => d.domain).slice(0, 4);
      if (doms.length) pushFact('vercel', 'Domains', doms.join(', '), vcVerify?.state === 'CONNECTED' ? 'VERIFIED' : 'INFERRED', vcVerify?.lastVerifiedAt || null, 'store.domains');
    }
  } else if (vcVerify?.state === 'CONNECTED') {
    pushFact('vercel', 'Deployment', 'Vercel cấp hệ thống CONNECTED nhưng dự án chưa liên kết project', 'UNKNOWN', vcVerify.lastVerifiedAt, 'vercel');
  } else {
    pushFact('vercel', 'Deployment', 'Vercel chưa đồng bộ / chưa liên kết dự án', 'UNKNOWN');
  }

  // --- Supabase verified storage + project-level ref context (NO keys) ---
  const sbRes = project?.resources?.supabase;
  if (project && sbRes?.projectRef) {
    const sysConnected = runtime.persistenceMode === 'supabase_postgres' && runtime.dbReady && runtime.dbHealthy;
    pushFact(
      'supabase',
      'Database',
      `ref=${sbRes.projectRef} [PRJ:${sbRes.status} · SYS:${sysConnected ? 'CONNECTED' : runtime.persistenceMode}]`,
      sbRes.status === 'verified' && sysConnected ? 'VERIFIED' : 'INFERRED',
      sbRes.verifiedAt || null,
      'project.resources.supabase'
    );
  } else if (runtime.persistenceMode === 'supabase_postgres' && runtime.dbReady && runtime.dbHealthy) {
    pushFact('supabase', 'Database', `Supabase PostgreSQL CONNECTED (${runtime.supabaseProjectHost || 'host configured'}, v${storeVersion})`, 'VERIFIED', nowIso, 'supabase_postgres');
  } else {
    pushFact('supabase', 'Database', `Mode: ${runtime.persistenceMode} (ready=${runtime.dbReady}, healthy=${runtime.dbHealthy})`, runtime.dbReady ? 'INFERRED' : 'UNKNOWN', nowIso, runtime.persistenceMode);
  }

  // --- Gemini verified adapter + project-level AI config (NO key) ---
  const gmVerify = store.adapterVerifications?.gemini;
  const gmRes = project?.resources?.gemini;
  if (project && gmRes && gmRes.status !== 'unlinked') {
    const modelLabel = gmRes.model || gmVerify?.model || runtime.geminiModelLabel;
    const sysLabel = gmVerify?.state === 'CONNECTED' ? 'SYS:CONNECTED' : runtime.geminiConfigured ? 'SYS:CONFIGURED' : 'SYS:NOT_CONFIGURED';
    pushFact(
      'gemini',
      'AI Gateway',
      `Gemini · model=${modelLabel} [PRJ:${gmRes.status} · ${sysLabel}]`,
      gmRes.status === 'verified' ? 'VERIFIED' : gmVerify?.state === 'CONNECTED' ? 'INFERRED' : 'UNKNOWN',
      gmVerify?.lastVerifiedAt || null,
      'gemini'
    );
  } else if (gmVerify?.state === 'CONNECTED') {
    pushFact('gemini', 'AI Gateway', `Gemini CONNECTED · model=${gmVerify.model || runtime.geminiModelLabel} · ${gmVerify.latencyMs ?? '?'}ms`, 'VERIFIED', gmVerify.lastVerifiedAt, 'gemini');
  } else if (runtime.geminiConfigured) {
    pushFact('gemini', 'AI Gateway', `Gemini CONFIGURED (${runtime.geminiModelLabel}) — chưa có probe gần đây`, 'INFERRED', null, 'gemini_env');
  } else {
    pushFact('gemini', 'AI Gateway', 'Chưa cấu hình GEMINI_API_KEY phía server', 'UNKNOWN');
  }

  const counts = facts.reduce(
    (acc, f) => {
      if (f.confidence === 'VERIFIED') acc.verified += 1;
      else if (f.confidence === 'INFERRED') acc.inferred += 1;
      else if (f.confidence === 'STALE') acc.stale += 1;
      else acc.unknown += 1;
      return acc;
    },
    { verified: 0, inferred: 0, unknown: 0, stale: 0 }
  );

  const evidenceFreshness: 'FRESH' | 'STALE' | 'UNKNOWN' =
    counts.stale > 0 ? 'STALE' : counts.verified > 0 ? 'FRESH' : 'UNKNOWN';

  // Compact prompt block capped tightly to keep Gemini fast & frugal on tokens.
  const compactLines = [
    ...facts.map((f) => `[${f.confidence}] ${f.source.toUpperCase()} ${f.label}: ${f.value}`),
    '[RULE] Không tự suy đoán framework, chi phí, thị trường hoặc đối thủ nếu thiếu bằng chứng. Không tự gắn nhãn VERIFIED cho nhận xét AI; đánh dấu dữ liệu thiếu là UNKNOWN.',
  ];
  const compactPromptText = redactSecrets(compactLines.join('\n')).slice(0, 1600);
  const summaryLine = `${counts.verified} VERIFIED · ${counts.inferred} INFERRED · ${counts.stale} STALE · ${counts.unknown} UNKNOWN`;

  const result: NormalizedProjectContext = {
    generatedAt: nowIso,
    scope: project ? 'project' : 'ecosystem',
    projectId: project?.id || null,
    projectCode: project?.code || null,
    projectName: project?.name || null,
    cacheHit: false,
    cacheAgeMs: 0,
    forceRefreshed: Boolean(skipCache),
    evidenceFreshness,
    branchHeadSha,
    ciCommitSha,
    vercelCommitSha,
    shaAligned,
    summaryLine,
    counts,
    facts,
    compactPromptText,
  };

  if (contextCache.size > 120) contextCache.clear();
  contextCache.set(cacheKey, { expiresAt: nowMs + CONTEXT_CACHE_TTL_MS, value: result });
  return result;
}
