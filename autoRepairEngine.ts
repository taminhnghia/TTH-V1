import crypto from 'node:crypto';
import type {
  AgentCapabilityKey,
  AgentCollaborationTask,
  AutonomyLevel,
  AutonomyPolicyLevelDef,
  AutomationScheduleConfig,
  GoLiveReadinessRow,
  GoLiveReport,
  HubStore,
  OneCommandPlan,
  OpsEventLogEntry,
  Project,
  RepairIncident,
  RepairIncidentCategory,
  RepairJob,
  RepairPipelineStage,
  RoleId,
} from './src/types.ts';
import {
  OPS_AGENT_ROLES_18,
  V36_VERSION,
} from './operationsEngine.ts';
import {
  computeProjectVerificationMatrix,
  getCanonicalRegistryEntry,
  resolveSharedPlatformPartner,
} from './resourceEngine.ts';
import { containsPlaintextSecret, redactSecrets } from './security.ts';

export const V37_VERSION = '3.8.2.1';

export const REPAIR_PIPELINE_STAGES: RepairPipelineStage[] = [
  'DETECT',
  'ANALYZE',
  'PLAN',
  'GENERATE_PATCH',
  'REVIEW',
  'TEST',
  'APPROVAL',
  'DEPLOY',
  'VERIFY',
  'CLOSE',
];

export const REPAIR_INCIDENT_CATEGORIES: RepairIncidentCategory[] = [
  'github_actions_failure',
  'typescript_build_error',
  'vercel_deploy_failure',
  'http_error_404_500_503',
  'runtime_health_failure',
  'github_ais_sync_conflict',
  'missing_env_config',
  'database_connectivity_failure',
  'auth_authorization_failure',
  'security_secret_hygiene',
  'dependency_vulnerability',
  'deployment_version_mismatch',
];

export const AUTONOMY_LEVELS_5: AutonomyPolicyLevelDef[] = [
  {
    level: 1,
    code: 'OBSERVE',
    nameVi: 'Cấp 1 — Quan sát',
    nameEn: 'Level 1 — Observe',
    descriptionVi: 'Tự động khám phá, đọc metadata và giám sát chỉ đọc trên hệ sinh thái.',
    autoPermitted: true,
    requiresApproval: false,
    examplesVi: ['Kiểm tra GitHub/Vercel metadata', 'Đọc /api/health/ready', 'Phát hiện sự cố chỉ đọc'],
  },
  {
    level: 2,
    code: 'ANALYZE',
    nameVi: 'Cấp 2 — Phân tích',
    nameEn: 'Level 2 — Analyze',
    descriptionVi: 'Tự động chẩn đoán nguyên nhân gốc và đề xuất hướng sửa dựa trên bằng chứng thật.',
    autoPermitted: true,
    requiresApproval: false,
    examplesVi: ['Phân loại 12 nhóm sự cố', 'Gộp sự cố trùng lặp', 'Báo cáo Go Live 7 chiều'],
  },
  {
    level: 3,
    code: 'PREPARE',
    nameVi: 'Cấp 3 — Chuẩn bị',
    nameEn: 'Level 3 — Prepare',
    descriptionVi: 'Sinh bản vá đề xuất, prompt sửa lỗi cho AIS và chuẩn bị nhánh/PR cô lập khi có quyền.',
    autoPermitted: true,
    requiresApproval: false,
    examplesVi: ['Tạo prompt sửa lỗi AIS', 'Chuẩn bị tên nhánh & nội dung PR', 'Lập kế hoạch rollback'],
  },
  {
    level: 4,
    code: 'EXECUTE',
    nameVi: 'Cấp 4 — Thực thi an toàn',
    nameEn: 'Level 4 — Execute',
    descriptionVi: 'Chỉ chạy các thay đổi rủi ro thấp đã được cấp phép tường minh và luôn hỗ trợ dry-run.',
    autoPermitted: false,
    requiresApproval: true,
    examplesVi: ['Lưu bản ghi sự cố', 'Chuyển bước kiểm thử', 'Giao nhiệm vụ phối hợp giữa 18 agent'],
  },
  {
    level: 5,
    code: 'PRODUCTION',
    nameVi: 'Cấp 5 — Production',
    nameEn: 'Level 5 — Production',
    descriptionVi: 'Bắt buộc Owner phê duyệt riêng trước mọi thao tác ảnh hưởng Production.',
    autoPermitted: false,
    requiresApproval: true,
    examplesVi: [
      'Triển khai Production',
      'Migration hoặc xóa database',
      'Thay đổi bảo mật / RBAC / secret',
      'Bật thanh toán thật / DNS / thao tác phá hủy',
    ],
  },
];

/**
 * Maps the EXISTING 18 agent roles (no duplicate agents!) across all 12 V3.7.0 capabilities.
 */
export const AGENT_CAPABILITY_MAP: Record<string, AgentCapabilityKey[]> = {
  'agent-01': ['project_coordination'],
  'agent-02': ['project_coordination', 'documentation'],
  'agent-03': ['architecture'],
  'agent-04': ['architecture', 'backend'],
  'agent-05': ['frontend'],
  'agent-06': ['backend'],
  'agent-07': ['database'],
  'agent-08': ['security'],
  'agent-09': ['code_review', 'qa'],
  'agent-10': ['qa'],
  'agent-11': ['deployment'],
  'agent-12': ['performance', 'incident_response'],
  'agent-13': ['documentation'],
  'agent-14': ['backend', 'architecture'],
  'agent-15': ['database', 'performance'],
  'agent-16': ['security', 'code_review'],
  'agent-17': ['deployment', 'qa'],
  'agent-18': ['incident_response'],
};

const CATEGORY_AGENT_MAP: Record<RepairIncidentCategory, string> = {
  github_actions_failure: 'agent-10',
  typescript_build_error: 'agent-09',
  vercel_deploy_failure: 'agent-11',
  http_error_404_500_503: 'agent-18',
  runtime_health_failure: 'agent-12',
  github_ais_sync_conflict: 'agent-02',
  missing_env_config: 'agent-11',
  database_connectivity_failure: 'agent-07',
  auth_authorization_failure: 'agent-08',
  security_secret_hygiene: 'agent-16',
  dependency_vulnerability: 'agent-08',
  deployment_version_mismatch: 'agent-17',
};

export function getEnrichedAgentRoles18() {
  return OPS_AGENT_ROLES_18.map((r) => ({
    ...r,
    capabilities: AGENT_CAPABILITY_MAP[r.id] || ['project_coordination'],
  }));
}

export function computeBackoffMs(attempt: number): number {
  const safe = Math.max(1, Math.min(8, Math.floor(attempt)));
  return Math.min(60_000, 1000 * Math.pow(2, safe - 1));
}

export function buildRepairAisPrompt(params: {
  projectCode: string;
  projectName: string;
  repoFullName: string;
  category: RepairIncidentCategory;
  evidence: string;
  suspectedCause: string;
  recommendedRepair: string;
}): string {
  return [
    `[TIM TECH HUB V${V37_VERSION} — AI AUTO REPAIR PROMPT]`,
    `Dự án: ${params.projectCode} — ${params.projectName}`,
    `Repository: ${params.repoFullName || 'CHƯA XÁC ĐỊNH'}`,
    `Nhóm lỗi: ${params.category}`,
    `Bằng chứng thực tế: ${redactSecrets(params.evidence)}`,
    `Nguyên nhân nghi ngờ: ${params.suspectedCause}`,
    `Hướng sửa đề xuất: ${params.recommendedRepair}`,
    `Ràng buộc an toàn: Không tạo repo/DB/Vercel mới, không hardcode secret, không xóa dữ liệu, giữ nguyên hành vi cũ, chạy typecheck + build + test trước khi báo cáo.`,
  ].join('\n');
}

export function upsertRepairIncident(
  existing: RepairIncident[],
  input: {
    projectId: string;
    projectCode: string;
    projectName: string;
    repoFullName: string;
    category: RepairIncidentCategory;
    severity: RepairIncident['severity'];
    source: string;
    evidence: string;
    suspectedCause: string;
    recommendedRepair: string;
    verificationStatus: RepairIncident['verificationStatus'];
    githubTokenConfigured: boolean;
    nowIso: string;
    evidenceKey?: string;
    rollbackRef?: string;
  }
): { incident: RepairIncident; created: boolean } {
  const safeEvidence = redactSecrets(input.evidence);
  const fingerprint = crypto
    .createHash('sha1')
    .update(`${input.projectCode.toUpperCase()}:${input.category}:${(input.evidenceKey || input.source).toLowerCase()}`)
    .digest('hex')
    .slice(0, 16);

  const openMatch = existing.find(
    (x) => x.fingerprint === fingerprint && x.status !== 'closed' && x.status !== 'dismissed'
  );
  if (openMatch) {
    openMatch.occurrences += 1;
    openMatch.lastSeenAt = input.nowIso;
    openMatch.evidence = safeEvidence;
    openMatch.severity = input.severity;
    openMatch.verificationStatus = input.verificationStatus;
    return { incident: openMatch, created: false };
  }

  const agentId = CATEGORY_AGENT_MAP[input.category] || 'agent-18';
  const agent = OPS_AGENT_ROLES_18.find((a) => a.id === agentId) || OPS_AGENT_ROLES_18[17];
  const branchSlug = `fix/${input.projectCode.toLowerCase()}-${input.category.replace(/_/g, '-')}`;
  const isProdSensitive =
    input.category === 'database_connectivity_failure' ||
    input.category === 'auth_authorization_failure' ||
    input.category === 'security_secret_hygiene' ||
    input.category === 'vercel_deploy_failure';

  const incident: RepairIncident = {
    id: `rinc_${fingerprint}_${Date.now().toString(36)}`,
    fingerprint,
    projectId: input.projectId,
    projectCode: input.projectCode,
    projectName: input.projectName,
    category: input.category,
    severity: input.severity,
    source: input.source,
    detectedAt: input.nowIso,
    lastSeenAt: input.nowIso,
    occurrences: 1,
    evidence: safeEvidence,
    suspectedCause: input.suspectedCause,
    recommendedRepair: input.recommendedRepair,
    responsibleAgentId: agent.id,
    responsibleAgentCode: agent.code,
    responsibleAgentNameVi: agent.nameVi,
    verificationStatus: input.verificationStatus,
    verificationEvidence: null,
    pipelineStage: 'DETECT',
    status: 'open',
    autonomyLevel: isProdSensitive ? 5 : 3,
    ownerApproved: false,
    ownerApprovedBy: null,
    ownerApprovedAt: null,
    aisPrompt: buildRepairAisPrompt({
      projectCode: input.projectCode,
      projectName: input.projectName,
      repoFullName: input.repoFullName,
      category: input.category,
      evidence: safeEvidence,
      suspectedCause: input.suspectedCause,
      recommendedRepair: input.recommendedRepair,
    }),
    branchPrep: {
      suggestedBranch: branchSlug,
      canCreateRemote: input.githubTokenConfigured && Boolean(input.repoFullName),
      status: input.githubTokenConfigured && Boolean(input.repoFullName) ? 'planned' : 'requires_token',
      note:
        input.githubTokenConfigured && input.repoFullName
          ? `Có thể tạo nhánh cô lập ${branchSlug} trên ${input.repoFullName} sau khi Owner duyệt.`
          : 'Thiếu GITHUB_TOKEN hoặc repository chưa liên kết — chưa tạo nhánh từ xa.',
    },
    prPrep: {
      title: `fix(${input.projectCode}): ${input.category.replace(/_/g, ' ')}`,
      canCreateRemote: input.githubTokenConfigured && Boolean(input.repoFullName),
      status: input.githubTokenConfigured && Boolean(input.repoFullName) ? 'planned' : 'requires_token',
      url: null,
      note: 'Chưa tạo Pull Request thật trên GitHub cho đến khi có quyền ghi và xác nhận Owner.',
    },
    rollbackRef: input.rollbackRef || `last-verified-${input.projectCode.toLowerCase()}`,
    retryCount: 0,
    maxRetries: 3,
    backoffMs: computeBackoffMs(1),
    stageHistory: [
      {
        stage: 'DETECT',
        actor: 'system:detector',
        at: input.nowIso,
        note: `Phát hiện từ nguồn ${input.source} (${input.verificationStatus}).`,
      },
    ],
    closedAt: null,
  };
  existing.unshift(incident);
  return { incident, created: true };
}

export function canAdvanceRepairStage(params: {
  incident: RepairIncident;
  nextStage: RepairPipelineStage;
  ownerApproved?: boolean;
  verificationEvidence?: string | null;
}): { ok: boolean; error?: string; status?: number } {
  const { incident, nextStage } = params;
  if (!REPAIR_PIPELINE_STAGES.includes(nextStage)) {
    return { ok: false, error: 'Giai đoạn quy trình sửa lỗi không hợp lệ.', status: 400 };
  }
  const approved = Boolean(params.ownerApproved || incident.ownerApproved);
  if ((nextStage === 'DEPLOY' || nextStage === 'VERIFY') && !approved) {
    return {
      ok: false,
      error: `Bắt buộc Owner phê duyệt ở bước APPROVAL trước khi chuyển sang ${nextStage}.`,
      status: 403,
    };
  }
  if (nextStage === 'CLOSE') {
    const ev = String(params.verificationEvidence ?? incident.verificationEvidence ?? '').trim();
    if (!ev) {
      return {
        ok: false,
        error: 'Không thể đóng sự cố (CLOSE) khi chưa có bằng chứng xác minh thực tế.',
        status: 400,
      };
    }
    if (containsPlaintextSecret(ev)) {
      return {
        ok: false,
        error: 'Bị chặn: Bằng chứng xác minh chứa chuỗi giống secret.',
        status: 400,
      };
    }
  }
  return { ok: true };
}

/**
 * Evidence-based incident detector across all 12 V3.7.0 categories.
 * Strictly avoids fabricating failures or passing results when integrations are unconfigured.
 */
export function detectProjectIncidents(params: {
  store: HubStore;
  projects: Project[];
  env?: NodeJS.ProcessEnv;
  nowIso?: string;
}): Array<Omit<Parameters<typeof upsertRepairIncident>[1], 'nowIso'>> {
  const env = params.env || process.env;
  const nowIso = params.nowIso || new Date().toISOString();
  const ghToken = Boolean((env.GITHUB_TOKEN || env.GH_TOKEN || '').trim());
  const vcToken = Boolean((env.VERCEL_TOKEN || '').trim());
  const sbConfigured = Boolean((env.SUPABASE_URL || '').trim() && (env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
  const findings: Array<Omit<Parameters<typeof upsertRepairIncident>[1], 'nowIso'>> = [];

  for (const project of params.projects) {
    if (project.isDeleted) continue;
    const entry = getCanonicalRegistryEntry(project.code);
    if (entry?.registryClass === 'non_software' || entry?.registryClass === 'historical') continue;

    const partner = resolveSharedPlatformPartner(params.store.projects, project);
    const matrix = computeProjectVerificationMatrix(project, nowIso, {
      partnerProject: partner?.partner || null,
    });
    const repo =
      project.resources?.github?.repoFullName ||
      project.repository ||
      partner?.partnerRepo ||
      '';
    const ci = String(project.resources?.github?.ciStatus || 'unknown').toLowerCase();
    const depState = String(project.resources?.vercel?.lastDeploymentStatus || 'unknown').toLowerCase();
    const httpStatus = project.resources?.runtimeHealth?.httpStatus;
    const runtimeStatus = String(project.resources?.runtimeHealth?.status || 'unknown').toLowerCase();
    const ghSha = project.resources?.github?.latestCommitSha || null;
    const vcSha = project.resources?.vercel?.deploymentVersion || null;

    // 1. GitHub Actions CI failure
    if (ci === 'failure' || ci === 'failed' || ci === 'error') {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'github_actions_failure',
        severity: 'high',
        source: 'github_actions',
        evidence: `CI status=${ci} (repo=${repo || 'unknown'}, sha=${ghSha || 'n/a'})`,
        suspectedCause: 'Workflow GitHub Actions thất bại ở bước build, lint, test hoặc secret scan.',
        recommendedRepair: 'Đọc log run gần nhất trên GitHub Actions, tái hiện lỗi cục bộ và tạo bản vá cô lập.',
        verificationStatus: 'FAILED',
        githubTokenConfigured: ghToken,
      });
    }

    // 2. Vercel build/deploy failure
    if (depState === 'error' || depState === 'failed' || depState === 'canceled') {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'vercel_deploy_failure',
        severity: 'high',
        source: 'vercel_deployments',
        evidence: `Vercel deployment status=${depState} (project=${project.resources?.vercel?.projectName || 'unlinked'})`,
        suspectedCause: 'Lỗi build hoặc thiếu biến môi trường trên Vercel.',
        recommendedRepair: 'Kiểm tra log build Vercel (không tự sửa biến môi trường Production khi chưa duyệt).',
        verificationStatus: 'FAILED',
        githubTokenConfigured: ghToken,
      });
    }

    // 3. HTTP 404 / 500 / 503
    if (httpStatus === 404 || httpStatus === 500 || httpStatus === 503) {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'http_error_404_500_503',
        severity: httpStatus >= 500 ? 'critical' : 'high',
        source: 'runtime_http_probe',
        evidence: `HTTP ${httpStatus} tại ${project.resources?.runtimeHealth?.url || project.resources?.vercel?.productionUrl || 'url không rõ'}`,
        suspectedCause:
          httpStatus === 404
            ? 'Domain hoặc Vercel deployment chưa gắn bản READY hoặc đường dẫn sai.'
            : 'Lỗi runtime server hoặc database tạm thời không khả dụng.',
        recommendedRepair:
          httpStatus === 404
            ? 'Chạy chẩn đoán chỉ đọc Vercel 404, đối chiếu Team/Project ID và alias domain.'
            : 'Kiểm tra log serverless function và kết nối database.',
        verificationStatus: 'FAILED',
        githubTokenConfigured: ghToken,
      });
    } else if (runtimeStatus === 'down' || runtimeStatus === 'error' || runtimeStatus === 'degraded') {
      // 4. Runtime health failure
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'runtime_health_failure',
        severity: 'high',
        source: 'runtime_health',
        evidence: `runtimeHealth=${runtimeStatus}, httpStatus=${httpStatus ?? 'n/a'}`,
        suspectedCause: 'Endpoint sức khỏe phản hồi lỗi hoặc timeout.',
        recommendedRepair: 'Kiểm tra /api/health/ready và trạng thái tài nguyên runtime.',
        verificationStatus: 'FAILED',
        githubTokenConfigured: ghToken,
      });
    }

    // 5. Deployment version / commit SHA mismatch
    if (
      ghSha &&
      vcSha &&
      vcSha.length >= 7 &&
      !ghSha.toLowerCase().startsWith(vcSha.toLowerCase().slice(0, 7)) &&
      !vcSha.toLowerCase().startsWith(ghSha.toLowerCase().slice(0, 7))
    ) {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'deployment_version_mismatch',
        severity: 'medium',
        source: 'sha_reconciliation',
        evidence: `GitHub SHA=${ghSha.slice(0, 8)} != Vercel SHA=${vcSha.slice(0, 8)}`,
        suspectedCause: 'Bản triển khai Production chưa đồng bộ với commit mới nhất trên nhánh chính.',
        recommendedRepair: 'Đối chiếu lịch sử deploy Vercel và chạy CI trước khi Owner phê duyệt phát hành.',
        verificationStatus: 'FAILED',
        githubTokenConfigured: ghToken,
      });
    }

    // 6. Missing environment configuration (honest NOT_CONFIGURED for hub-level integrations on TIM001)
    if (project.code === 'TIM001' && (!ghToken || !vcToken || !sbConfigured)) {
      const missing: string[] = [];
      if (!ghToken) missing.push('GITHUB_TOKEN');
      if (!vcToken) missing.push('VERCEL_TOKEN');
      if (!sbConfigured) missing.push('SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY');
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'missing_env_config',
        severity: 'medium',
        source: 'env_presence_check',
        evidence: `Thiếu biến môi trường server: ${missing.join(', ')} (chỉ kiểm tra tên biến, không đọc giá trị).`,
        suspectedCause: 'Môi trường hiện tại chưa được cấp token live hoặc kết nối database.',
        recommendedRepair: 'Owner cấu hình biến môi trường an toàn trên Vercel/runtime — không lưu secret trong code.',
        verificationStatus: 'NOT_CONFIGURED',
        githubTokenConfigured: ghToken,
        evidenceKey: missing.join('|'),
      });
    }

    // 7. Database connectivity failure (only when matrix explicitly FAILED)
    if (matrix.database.status === 'FAILED') {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'database_connectivity_failure',
        severity: 'critical',
        source: 'database_probe',
        evidence: matrix.database.evidence || 'Database status=FAILED',
        suspectedCause: 'Mất kết nối hoặc thông tin xác thực database hết hạn.',
        recommendedRepair: 'Kiểm tra trạng thái Supabase/Firebase hiện hữu (không tự migrate hoặc reset DB).',
        verificationStatus: 'FAILED',
        githubTokenConfigured: ghToken,
      });
    }

    // 8. Auth / RBAC failure (only when explicitly FAILED)
    if (matrix.authentication.status === 'FAILED') {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'auth_authorization_failure',
        severity: 'critical',
        source: 'auth_probe',
        evidence: matrix.authentication.evidence || 'Authentication status=FAILED',
        suspectedCause: 'Lỗi xác minh phiên, JWT hoặc cấu hình RBAC.',
        recommendedRepair: 'Rà soát middleware auth và kiểm thử RBAC server-side trước khi Owner phê duyệt.',
        verificationStatus: 'FAILED',
        githubTokenConfigured: ghToken,
      });
    }

    // 9. GitHub/AIS sync conflict (when TIM001 version differs from V37_VERSION or explicit conflict)
    if (project.code === 'TIM001' && project.version && project.version !== V37_VERSION && project.version !== V36_VERSION) {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'github_ais_sync_conflict',
        severity: 'medium',
        source: 'sync_reconciliation',
        evidence: `TIM001 profile version=${project.version}, Hub runtime=${V37_VERSION}`,
        suspectedCause: 'Phiên bản hồ sơ nội bộ lệch với mã nguồn đang chạy.',
        recommendedRepair: 'Đồng bộ GitHub main với AIS workspace và xác minh lại SHA sau deploy.',
        verificationStatus: 'UNKNOWN',
        githubTokenConfigured: ghToken,
      });
    }

    // 10. Open sync conflict/error evidence on GitHub link
    const ghErr = String(project.resources?.github?.lastError || '');
    if (project.resources?.github?.status === 'error' || /conflict|mismatch|xung đột/i.test(ghErr)) {
      findings.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        repoFullName: repo,
        category: 'github_ais_sync_conflict',
        severity: 'low',
        source: 'mapping_audit',
        evidence: ghErr ? ghErr.slice(0, 180) : `github.status=${project.resources?.github?.status}`,
        suspectedCause: 'Liên kết repo có dấu hiệu xung đột hoặc lỗi truy vấn cần đối chiếu GitHub ID.',
        recommendedRepair: 'Kiểm tra repository ID và xác nhận Owner trước khi cập nhật.',
        verificationStatus: 'UNKNOWN',
        githubTokenConfigured: ghToken,
      });
    }
  }

  return findings;
}

export function getDefaultAutomationSchedules(nowIso = new Date().toISOString()): AutomationScheduleConfig[] {
  return [
    {
      id: 'sched-health',
      kind: 'health_check_periodic',
      labelVi: 'Kiểm tra sức khỏe dự án định kỳ',
      labelEn: 'Periodic project health checks',
      enabled: true,
      intervalMinutes: 60,
      cronHint: '0 * * * *',
      schedulerRuntime: 'manual_or_external_cron',
      lastRunAt: null,
      lastRunStatus: 'never',
      lastRunSummary: null,
      updatedAt: nowIso,
      updatedBy: 'system',
    },
    {
      id: 'sched-ci-deploy',
      kind: 'ci_deploy_monitor',
      labelVi: 'Theo dõi CI & triển khai Vercel',
      labelEn: 'CI and deployment monitoring',
      enabled: true,
      intervalMinutes: 120,
      cronHint: '0 */2 * * *',
      schedulerRuntime: 'manual_or_external_cron',
      lastRunAt: null,
      lastRunStatus: 'never',
      lastRunSummary: null,
      updatedAt: nowIso,
      updatedBy: 'system',
    },
    {
      id: 'sched-daily-incidents',
      kind: 'daily_incident_summary',
      labelVi: 'Tổng hợp sự cố hằng ngày',
      labelEn: 'Daily incident summaries',
      enabled: true,
      intervalMinutes: 1440,
      cronHint: '0 8 * * *',
      schedulerRuntime: 'manual_or_external_cron',
      lastRunAt: null,
      lastRunStatus: 'never',
      lastRunSummary: null,
      updatedAt: nowIso,
      updatedBy: 'system',
    },
    {
      id: 'sched-weekly-readiness',
      kind: 'weekly_readiness_report',
      labelVi: 'Báo cáo sẵn sàng hằng tuần',
      labelEn: 'Weekly readiness reports',
      enabled: true,
      intervalMinutes: 10080,
      cronHint: '0 9 * * 1',
      schedulerRuntime: 'manual_or_external_cron',
      lastRunAt: null,
      lastRunStatus: 'never',
      lastRunSummary: null,
      updatedAt: nowIso,
      updatedBy: 'system',
    },
  ];
}

export function buildGoLiveReport(store: HubStore, version = V37_VERSION, nowIso = new Date().toISOString()): GoLiveReport {
  const rows: GoLiveReadinessRow[] = [];
  let activeTotal = 0;
  let resourceLinkageVerified = 0;
  let ciVerified = 0;
  let deploymentHealthy = 0;
  let runtimeVerified = 0;
  let databaseVerified = 0;
  let authVerified = 0;
  let commercialVerified = 0;
  let productionReadyCount = 0;

  for (const project of store.projects) {
    if (project.isDeleted) continue;
    const entry = getCanonicalRegistryEntry(project.code);
    const cls = entry?.registryClass || 'active';
    if (cls !== 'active' && cls !== 'consolidated') continue;
    if (cls === 'active') activeTotal += 1;

    const partner = resolveSharedPlatformPartner(store.projects, project);
    const m = computeProjectVerificationMatrix(project, nowIso, {
      partnerProject: partner?.partner || null,
    });

    const linkage: GoLiveReadinessRow['resourceLinkage'] =
      m.repository.status === 'VERIFIED' || Boolean(partner?.isLiveVerified)
        ? 'VERIFIED'
        : m.repository.status === 'NOT_APPLICABLE'
        ? 'NOT_APPLICABLE'
        : m.repository.status === 'PARTIAL'
        ? 'PARTIAL'
        : 'PENDING';

    const ciStatus: GoLiveReadinessRow['ciStatus'] =
      m.ci.status === 'VERIFIED'
        ? 'VERIFIED'
        : m.ci.status === 'FAILED'
        ? 'FAILED'
        : m.ci.status === 'NOT_APPLICABLE'
        ? 'NOT_APPLICABLE'
        : m.ci.status === 'PENDING'
        ? 'PENDING'
        : 'UNKNOWN';

    const deploymentHealth: GoLiveReadinessRow['deploymentHealth'] =
      m.deployment.status === 'VERIFIED'
        ? 'VERIFIED'
        : m.deployment.status === 'FAILED'
        ? 'FAILED'
        : m.deployment.status === 'PARTIAL'
        ? 'PARTIAL'
        : m.deployment.status === 'NOT_APPLICABLE'
        ? 'NOT_APPLICABLE'
        : 'PENDING';

    const runtimeReadiness: GoLiveReadinessRow['runtimeReadiness'] =
      m.runtime.status === 'VERIFIED'
        ? 'VERIFIED'
        : m.runtime.status === 'FAILED'
        ? 'FAILED'
        : m.runtime.status === 'PARTIAL'
        ? 'PARTIAL'
        : m.runtime.status === 'NOT_APPLICABLE'
        ? 'NOT_APPLICABLE'
        : 'PENDING';

    const databaseReadiness: GoLiveReadinessRow['databaseReadiness'] =
      m.database.status === 'VERIFIED'
        ? 'VERIFIED'
        : m.database.status === 'CONFIGURED'
        ? 'CONFIGURED'
        : m.database.status === 'DETECTED'
        ? 'DETECTED'
        : m.database.status === 'NOT_APPLICABLE'
        ? 'NOT_APPLICABLE'
        : 'PENDING';

    const authReadiness: GoLiveReadinessRow['authReadiness'] =
      m.authentication.status === 'VERIFIED'
        ? 'VERIFIED'
        : m.authentication.status === 'CONFIGURED'
        ? 'CONFIGURED'
        : m.authentication.status === 'DETECTED'
        ? 'DETECTED'
        : m.authentication.status === 'NOT_APPLICABLE'
        ? 'NOT_APPLICABLE'
        : 'PENDING';

    const commercialReadiness: GoLiveReadinessRow['commercialReadiness'] =
      m.commercialReadiness.status === 'VERIFIED'
        ? 'VERIFIED'
        : m.commercialReadiness.status === 'NOT_APPLICABLE'
        ? 'NOT_APPLICABLE'
        : 'PENDING';

    const dims = [linkage, ciStatus, deploymentHealth, runtimeReadiness, databaseReadiness, authReadiness, commercialReadiness];
    const applicable = dims.filter((x) => x !== 'NOT_APPLICABLE');
    const productionReady = applicable.length > 0 && applicable.every((x) => x === 'VERIFIED');

    if (cls === 'active') {
      if (linkage === 'VERIFIED') resourceLinkageVerified += 1;
      if (ciStatus === 'VERIFIED') ciVerified += 1;
      if (deploymentHealth === 'VERIFIED') deploymentHealthy += 1;
      if (runtimeReadiness === 'VERIFIED') runtimeVerified += 1;
      if (databaseReadiness === 'VERIFIED') databaseVerified += 1;
      if (authReadiness === 'VERIFIED') authVerified += 1;
      if (commercialReadiness === 'VERIFIED') commercialVerified += 1;
      if (productionReady) productionReadyCount += 1;
    }

    const blockers: string[] = [];
    if (linkage !== 'VERIFIED') blockers.push('Chưa xác minh liên kết repo');
    if (ciStatus !== 'VERIFIED' && ciStatus !== 'NOT_APPLICABLE') blockers.push(`CI: ${ciStatus}`);
    if (deploymentHealth !== 'VERIFIED' && deploymentHealth !== 'NOT_APPLICABLE') blockers.push(`Deploy: ${deploymentHealth}`);
    if (runtimeReadiness !== 'VERIFIED' && runtimeReadiness !== 'NOT_APPLICABLE') blockers.push(`Runtime: ${runtimeReadiness}`);
    if (databaseReadiness !== 'VERIFIED' && databaseReadiness !== 'NOT_APPLICABLE') blockers.push(`DB: ${databaseReadiness}`);
    if (authReadiness !== 'VERIFIED' && authReadiness !== 'NOT_APPLICABLE') blockers.push(`Auth: ${authReadiness}`);
    if (commercialReadiness !== 'VERIFIED' && commercialReadiness !== 'NOT_APPLICABLE') blockers.push('Thương mại chưa nghiệm thu');

    rows.push({
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      registryClass: cls,
      resourceLinkage: linkage,
      ciStatus,
      deploymentHealth,
      runtimeReadiness,
      databaseReadiness,
      authReadiness,
      commercialReadiness,
      productionReady,
      blockers,
    });
  }

  return {
    schemaVersion: version,
    generatedAt: nowIso,
    honestyBannerVi:
      'Chỉ số xác minh liên kết tài nguyên được tách riêng hoàn toàn khỏi CI, Deploy, Runtime, Database, Auth và Thương mại. Không bao giờ coi VERIFIED repo/link là sẵn sàng Production.',
    metrics: {
      activeTotal,
      resourceLinkageVerified,
      ciVerified,
      deploymentHealthy,
      runtimeVerified,
      databaseVerified,
      authVerified,
      commercialVerified,
      productionReadyCount,
    },
    rows,
  };
}

const PROJECT_ALIASES: Array<{ rx: RegExp; code?: string; nameIncludes?: string }> = [
  { rx: /\bTIM\d{3}\b/i },
  { rx: /\b(tth|tim\s*tech\s*hub|customer\s*zero)\b/i, code: 'TIM001' },
  { rx: /\b(nexo\s*erp)\b/i, code: 'TIM002' },
  { rx: /\b(vinaoffice|nexo\s*vinaoffice)\b/i, code: 'TIM004' },
  { rx: /\b(nexo\s*one)\b/i, code: 'TIM005' },
  { rx: /\b(bizbox)\b/i, code: 'TIM006' },
  { rx: /\b(roar(\s*coffee)?)\b/i, nameIncludes: 'roar' },
  { rx: /\b(pure[\s-]?global|pureoils)\b/i, code: 'TIM014' },
  { rx: /\b(nestra\s*pro)\b/i, code: 'TIM016' },
  { rx: /\b(nestra)\b/i, code: 'TIM015' },
  { rx: /\b(ntrip\s*pro)\b/i, code: 'TIM018' },
  { rx: /\b(ntrip)\b/i, code: 'TIM017' },
  { rx: /\b(nexa)\b/i, nameIncludes: 'nexa' },
  { rx: /\b(socivi)\b/i, code: 'TIM024' },
  { rx: /\b(bakera)\b/i, code: 'TIM010' },
  { rx: /\b(vietsource)\b/i, code: 'TIM012' },
];

export function resolveProjectFromCommand(store: HubStore, rawCommand: string): Project | null {
  const cmd = rawCommand.trim();
  const codeMatch = cmd.match(/\b(TIM\d{3})\b/i);
  if (codeMatch) {
    const found = store.projects.find((p) => !p.isDeleted && p.code.toUpperCase() === codeMatch[1].toUpperCase());
    if (found) return found;
  }
  for (const alias of PROJECT_ALIASES) {
    if (!alias.rx.test(cmd)) continue;
    if (alias.code) {
      const found = store.projects.find((p) => !p.isDeleted && p.code === alias.code);
      if (found) return found;
    }
    if (alias.nameIncludes) {
      const found = store.projects.find(
        (p) => !p.isDeleted && p.name.toLowerCase().includes(alias.nameIncludes!)
      );
      if (found) return found;
    }
  }
  // Fallback exact/substring match against project names (length >= 4)
  const lower = cmd.toLowerCase();
  return (
    store.projects.find(
      (p) => !p.isDeleted && p.name.length >= 4 && lower.includes(p.name.toLowerCase())
    ) || null
  );
}

export function parseAndPlanOneCommand(params: {
  store: HubStore;
  command: string;
  env?: NodeJS.ProcessEnv;
  nowIso?: string;
}): OneCommandPlan {
  const command = redactSecrets(params.command.trim());
  const lower = command.toLowerCase();
  const env = params.env || process.env;
  const nowIso = params.nowIso || new Date().toISOString();
  const lang: 'vi' | 'en' = /[àáạảãâăđèéẹẻẽêìíịỉĩòóọỏõôơùúụủũưỳýỵỷỹ]|kiểm tra|phân tích|tổng hợp|báo cáo|bảo mật|lỗi/i.test(command)
    ? 'vi'
    : 'en';

  const project = resolveProjectFromCommand(params.store, command);
  const goLive = buildGoLiveReport(params.store, V37_VERSION, nowIso);
  const ghLive = Boolean((env.GITHUB_TOKEN || env.GH_TOKEN || '').trim());
  const vcLive = Boolean((env.VERCEL_TOKEN || '').trim());

  let intent: OneCommandPlan['intent'] = 'unknown';
  if (/prompt|ais/i.test(lower)) intent = 'generate_ais_prompt';
  else if (/go\s*live|sẵn sàng|readiness/i.test(lower)) intent = 'check_go_live';
  else if (/bảo mật|security|secret|rbac/i.test(lower)) intent = 'security_audit';
  else if (/github|vercel/i.test(lower)) intent = 'check_github_vercel';
  else if (/phân tích lỗi|lỗi|error|bug|incident|sự cố|analyze/i.test(lower)) intent = 'analyze_project_errors';
  else if (/hôm nay|daily|tổng hợp|báo cáo vận hành|summary/i.test(lower)) intent = 'daily_ops_summary';
  else if (/toàn bộ dự án|active|tất cả|check all/i.test(lower)) intent = 'check_active_projects';

  const base: Omit<OneCommandPlan, 'intent' | 'autonomyLevel' | 'requiresApproval' | 'requiredPermissions' | 'expectedChanges' | 'executionSteps' | 'resultSummary' | 'aisPrompt' | 'evidenceSnapshot'> = {
    command,
    language: lang,
    resolvedProjectId: project?.id || null,
    resolvedProjectCode: project?.code || null,
    resolvedProjectName: project?.name || null,
    dryRunDefault: true,
  };

  if (intent === 'check_active_projects') {
    return {
      ...base,
      intent,
      autonomyLevel: 1,
      requiresApproval: false,
      requiredPermissions: ['read:projects', 'read:verification_matrix'],
      expectedChanges: ['Không ghi dữ liệu (chỉ đọc).'],
      executionSteps: ['Lọc 20 dự án active từ Canonical Registry', 'Tổng hợp trạng thái 7 chiều tách biệt', 'Đếm sự cố mở'],
      resultSummary: `Đã rà soát ${goLive.metrics.activeTotal} dự án active: liên kết repo ${goLive.metrics.resourceLinkageVerified}/${goLive.metrics.activeTotal}, CI ${goLive.metrics.ciVerified}, Deploy ${goLive.metrics.deploymentHealthy}, Runtime ${goLive.metrics.runtimeVerified}, DB ${goLive.metrics.databaseVerified}, Auth ${goLive.metrics.authVerified}, Production Ready ${goLive.metrics.productionReadyCount}.`,
      aisPrompt: null,
      evidenceSnapshot: { ...goLive.metrics },
    };
  }

  if (intent === 'check_go_live' && project) {
    const row = goLive.rows.find((r) => r.projectCode === project.code);
    return {
      ...base,
      intent,
      autonomyLevel: 2,
      requiresApproval: false,
      requiredPermissions: ['read:project', 'read:verification_matrix'],
      expectedChanges: ['Không ghi dữ liệu (chỉ đọc).'],
      executionSteps: [`Định danh ${project.code} (${project.name})`, 'Đánh giá độc lập 7 chiều Go Live', 'Liệt kê blocker còn thiếu'],
      resultSummary: row
        ? `${project.code} (${project.name}): Production Ready = ${row.productionReady ? 'CÓ' : 'CHƯA'}. Blockers (${row.blockers.length}): ${row.blockers.join(', ') || 'Không có'}.`
        : `${project.code} (${project.name}) không nằm trong nhóm active/consolidated Go Live.`,
      aisPrompt: null,
      evidenceSnapshot: row
        ? {
            linkage: row.resourceLinkage,
            ci: row.ciStatus,
            deploy: row.deploymentHealth,
            runtime: row.runtimeReadiness,
            database: row.databaseReadiness,
            auth: row.authReadiness,
            productionReady: row.productionReady,
          }
        : {},
    };
  }

  if (intent === 'security_audit') {
    const targetCode = project?.code || 'ALL';
    const secIncs = (params.store.repairIncidents || []).filter(
      (i) =>
        (targetCode === 'ALL' || i.projectCode === targetCode) &&
        (i.category === 'security_secret_hygiene' ||
          i.category === 'auth_authorization_failure' ||
          i.category === 'dependency_vulnerability')
    );
    return {
      ...base,
      intent,
      autonomyLevel: 2,
      requiresApproval: false,
      requiredPermissions: ['read:security_findings', 'read:env_names_only'],
      expectedChanges: ['Không ghi dữ liệu, không hiển thị giá trị secret.'],
      executionSteps: ['Rà soát tên biến môi trường (ẩn giá trị)', 'Kiểm tra sự cố auth/security/dependency đang mở', 'Đề xuất cổng duyệt Owner nếu có rủi ro cao'],
      resultSummary: `Rà soát bảo mật ${targetCode}: ${secIncs.length} sự cố security/auth/dependency ghi nhận. Không phát hiện yêu cầu xoay vòng tự động (mọi thay đổi bảo mật thuộc Cấp 5 cần Owner duyệt).`,
      aisPrompt: null,
      evidenceSnapshot: { target: targetCode, openSecurityIncidents: secIncs.length, githubLive: ghLive },
    };
  }

  if (intent === 'check_github_vercel') {
    const repo = project?.resources?.github?.repoFullName || project?.repository || 'chưa liên kết';
    const vc = project?.resources?.vercel?.projectName || 'chưa liên kết';
    return {
      ...base,
      intent,
      autonomyLevel: 1,
      requiresApproval: false,
      requiredPermissions: ['read:github_metadata', 'read:vercel_metadata'],
      expectedChanges: ['Không ghi dữ liệu (chỉ đọc).'],
      executionSteps: ['Đối chiếu repository & GitHub ID', 'Đối chiếu Vercel Project ID & deployment SHA', 'Báo cáo giới hạn token nếu thiếu'],
      resultSummary: project
        ? `${project.code} (${project.name}) — GitHub: ${repo} (live=${ghLive ? 'SẴN SÀNG' : 'NOT_CONFIGURED'}) · Vercel: ${vc} (live=${vcLive ? 'SẴN SÀNG' : 'NOT_CONFIGURED'}).`
        : `Trạng thái kết nối live: GitHub=${ghLive ? 'SẴN SÀNG' : 'NOT_CONFIGURED'}, Vercel=${vcLive ? 'SẴN SÀNG' : 'NOT_CONFIGURED'}.`,
      aisPrompt: null,
      evidenceSnapshot: { repo, vercel: vc, githubLive: ghLive, vercelLive: vcLive },
    };
  }

  if (intent === 'generate_ais_prompt') {
    const target = project || params.store.projects.find((p) => p.code === 'TIM001');
    const latestInc = (params.store.repairIncidents || []).find(
      (i) => i.status !== 'closed' && (!target || i.projectCode === target.code)
    );
    const prompt = latestInc
      ? latestInc.aisPrompt
      : buildRepairAisPrompt({
          projectCode: target?.code || 'TIM001',
          projectName: target?.name || 'TIM TECH HUB',
          repoFullName: target?.resources?.github?.repoFullName || target?.repository || 'taminhnghia/TTH-V1',
          category: 'github_ais_sync_conflict',
          evidence: 'Chưa có sự cố mở; prompt chuẩn hóa kiểm tra đồng bộ & build.',
          suspectedCause: 'Cần xác minh build, typecheck, test và đồng bộ SHA trước khi Go Live.',
          recommendedRepair: 'Chạy npm run lint, npm run build, npm test, npm run test:reliability.',
        });
    return {
      ...base,
      intent,
      autonomyLevel: 3,
      requiresApproval: false,
      requiredPermissions: ['read:incidents', 'prepare:ais_prompt'],
      expectedChanges: ['Chỉ sinh prompt văn bản; chưa sửa mã hoặc tạo PR.'],
      executionSteps: ['Chọn sự cố mở gần nhất của dự án', 'Đóng gói bằng chứng đã ẩn secret', 'Sinh prompt sửa lỗi sẵn sàng dán vào AIS'],
      resultSummary: `Đã tạo prompt sửa lỗi AIS cho ${target?.code || 'TIM001'} (${latestInc ? `từ sự cố ${latestInc.category}` : 'mẫu rà soát chuẩn'}).`,
      aisPrompt: prompt,
      evidenceSnapshot: { hasOpenIncident: Boolean(latestInc), projectCode: target?.code || 'TIM001' },
    };
  }

  if (intent === 'analyze_project_errors') {
    const targetProjects = project ? [project] : params.store.projects.filter((p) => getCanonicalRegistryEntry(p.code)?.registryClass === 'active');
    const detected = detectProjectIncidents({ store: params.store, projects: targetProjects, env, nowIso });
    return {
      ...base,
      intent,
      autonomyLevel: 2,
      requiresApproval: false,
      requiredPermissions: ['read:projects', 'analyze:incidents'],
      expectedChanges: ['Không ghi dữ liệu (dry-run phân tích). Dùng Trung tâm sự cố để lưu.'],
      executionSteps: [`Quét 12 nhóm lỗi trên ${project ? project.code : `${targetProjects.length} dự án active`}`, 'Gộp bằng chứng thực tế', 'Đề xuất tác nhân phụ trách & hướng sửa'],
      resultSummary: `Phân tích ${project ? `${project.code} (${project.name})` : 'toàn bộ active'}: phát hiện ${detected.length} dấu hiệu sự cố từ bằng chứng hiện có${!ghLive || !vcLive ? ' (một số kiểm tra live đang NOT_CONFIGURED)' : ''}.`,
      aisPrompt: detected[0]
        ? buildRepairAisPrompt({
            projectCode: detected[0].projectCode,
            projectName: detected[0].projectName,
            repoFullName: detected[0].repoFullName,
            category: detected[0].category,
            evidence: detected[0].evidence,
            suspectedCause: detected[0].suspectedCause,
            recommendedRepair: detected[0].recommendedRepair,
          })
        : null,
      evidenceSnapshot: { detectedCount: detected.length, githubLive: ghLive, vercelLive: vcLive },
    };
  }

  if (intent === 'daily_ops_summary') {
    const openInc = (params.store.repairIncidents || []).filter((i) => i.status !== 'closed' && i.status !== 'dismissed').length;
    const jobsOpen = (params.store.repairJobs || []).filter((j) => j.status === 'paused_interrupted' || j.status === 'awaiting_approval').length;
    return {
      ...base,
      intent,
      autonomyLevel: 1,
      requiresApproval: false,
      requiredPermissions: ['read:portfolio', 'read:incidents', 'read:jobs'],
      expectedChanges: ['Không ghi dữ liệu (chỉ đọc).'],
      executionSteps: ['Tổng hợp 7 chỉ số Go Live', 'Đếm sự cố mở và job chờ duyệt', 'Xuất tóm tắt vận hành trong ngày'],
      resultSummary: `Báo cáo vận hành hôm nay (V${V37_VERSION}): ${goLive.metrics.activeTotal} dự án active · Liên kết ${goLive.metrics.resourceLinkageVerified}/${goLive.metrics.activeTotal} · Production Ready ${goLive.metrics.productionReadyCount} · Sự cố mở: ${openInc} · Job chờ xử lý/duyệt: ${jobsOpen} · Audit log bảo toàn: ${(params.store.auditLogs || []).length}.`,
      aisPrompt: null,
      evidenceSnapshot: { ...goLive.metrics, openInc, jobsOpen },
    };
  }

  return {
    ...base,
    intent: 'unknown',
    autonomyLevel: 1,
    requiresApproval: false,
    requiredPermissions: ['read:portfolio'],
    expectedChanges: ['Không ghi dữ liệu.'],
    executionSteps: ['Chưa khớp mẫu lệnh cụ thể — hãy chọn một lệnh mẫu Tiếng Việt hoặc English.'],
    resultSummary: 'Không nhận diện được ý định cụ thể. Ví dụ hợp lệ: "Kiểm tra toàn bộ dự án đang hoạt động", "Phân tích lỗi BIZBOX", "Kiểm tra khả năng Go Live của ROAR Coffee", "Rà soát bảo mật NTRIP", "Tổng hợp báo cáo vận hành hôm nay".',
    aisPrompt: null,
    evidenceSnapshot: {},
  };
}

export function appendOpsEventLog(
  store: HubStore,
  input: {
    level: OpsEventLogEntry['level'];
    category: OpsEventLogEntry['category'];
    projectCode?: string | null;
    actor: string;
    role: RoleId;
    summary: string;
    detail?: string;
    timestamp?: string;
  }
) {
  const entry: OpsEventLogEntry = {
    id: `oev_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    level: input.level,
    category: input.category,
    projectCode: input.projectCode || null,
    actor: input.actor,
    role: input.role,
    summary: redactSecrets(input.summary).slice(0, 240),
    detail: redactSecrets(input.detail || '').slice(0, 600),
    timestamp: input.timestamp || new Date().toISOString(),
  };
  store.opsEventLogs = [entry, ...(store.opsEventLogs || [])].slice(0, 200);
  return entry;
}

export function buildV37OpsOverview(params: {
  store: HubStore;
  version?: string;
  env?: NodeJS.ProcessEnv;
  nowIso?: string;
}) {
  const env = params.env || process.env;
  const nowIso = params.nowIso || new Date().toISOString();
  const version = params.version || V37_VERSION;
  const tim002 = params.store.projects.find((p) => !p.isDeleted && p.code === 'TIM002');
  const activeCount = params.store.projects.filter(
    (p) => !p.isDeleted && getCanonicalRegistryEntry(p.code)?.registryClass === 'active'
  ).length;
  const proCount = params.store.projects.filter(
    (p) => !p.isDeleted && getCanonicalRegistryEntry(p.code)?.registryClass === 'consolidated'
  ).length;

  return {
    schemaVersion: version,
    generatedAt: nowIso,
    integrationCapabilities: {
      githubLive: Boolean((env.GITHUB_TOKEN || env.GH_TOKEN || '').trim()),
      vercelLive: Boolean((env.VERCEL_TOKEN || '').trim()),
      supabaseConfigured: Boolean((env.SUPABASE_URL || '').trim() && (env.SUPABASE_SERVICE_ROLE_KEY || '').trim()),
      geminiConfigured: Boolean((env.GEMINI_API_KEY || '').trim()),
      durableScheduler: false as const,
      schedulerLimitationNote:
        'Trên Vercel serverless không có scheduler chạy nền bền vững. Các lịch dưới đây lưu cấu hình & chạy thủ công hoặc qua cron/webhook bên ngoài.',
      aiExecutionNote:
        '18 vai trò AI tái sử dụng nguyên bản từ V3.6 (không nhân bản). Ở chế độ chưa có API live, mọi tác vụ là đề xuất logic & bàn giao có bằng chứng — không giả lập hoàn thành AI.',
    },
    autonomyLevels: AUTONOMY_LEVELS_5,
    pipelineStages: REPAIR_PIPELINE_STAGES,
    incidentCategories: REPAIR_INCIDENT_CATEGORIES,
    goLiveReport: buildGoLiveReport(params.store, version, nowIso),
    repairIncidents: (params.store.repairIncidents || []).slice(0, 100),
    repairJobs: (params.store.repairJobs || []).slice(0, 80),
    agentRoles: getEnrichedAgentRoles18(),
    agentCollabTasks: (params.store.agentCollabTasks || []).slice(0, 80),
    automationSchedules: params.store.automationSchedules || getDefaultAutomationSchedules(nowIso),
    oneCommandHistory: (params.store.oneCommandHistory || []).slice(0, 40),
    opsEventLogs: (params.store.opsEventLogs || []).slice(0, 100),
    baselineCounts: {
      totalRecords: params.store.projects.filter((p) => !p.isDeleted).length,
      activeProjects: activeCount,
      consolidatedPro: proCount,
      agentsCount: OPS_AGENT_ROLES_18.length,
      auditLogsCount: (params.store.auditLogs || []).length,
      tim002SharedWith: tim002?.resources?.sharedPlatformWith || null,
    },
  };
}
