/**
 * TIM TECH HUB V3.8.2.1 — Resource Cleanup Center & Cost Control Engine
 *
 * Strict safety guarantees:
 * - Read-only scan by default; ZERO real deletions during development.
 * - Paginated GitHub & Vercel inventory scan with graceful honest fallback.
 * - NEVER assumes unlinked == orphan; missing permissions/metadata => UNKNOWN_BLOCKED.
 * - Protects TTH-V1/TIM001, ALL Active/Consolidated projects, shared platforms (TIM002<->TIM004),
 *   and independent Pro products (TIM016 NESTRA Pro, TIM018 NTRIP Pro).
 * - NEVER deletes Supabase, Neon, or Firebase in this version.
 * - NEVER allows Gemini / ai_agent to execute destructive cleanup commands.
 * - Re-verifies dependency evidence fingerprint immediately before execution.
 * - Cost Control NEVER invents savings or billing figures.
 */

import crypto from 'node:crypto';
import type {
  CleanupActionType,
  CleanupApprovalProposal,
  CleanupAuditLogEntry,
  CleanupClassification,
  CleanupCostControlSummary,
  CleanupDeepScanDimension,
  CleanupDeepScanItem,
  CleanupDeepScanResult,
  CleanupDependencyEvidence,
  CleanupDryRunPreview,
  CleanupDryRunPreviewItem,
  CleanupEvidenceState,
  CleanupExportScope,
  CleanupResourceItem,
  CleanupRiskLevel,
  CleanupScanReport,
  DeepScanQueueBatch,
  DeepScanQueueState,
  HubStore,
  InventoryReconciliationItem,
  InventoryReconciliationSummary,
  Project,
  RoleId,
} from './src/types.ts';
import { redactErrorMessage } from './storage.ts';

export const V382_VERSION = '3.8.3';
export const APPROVAL_TTL_HOURS = 24;
export const REFERENCE_REPORTED_INVENTORY_COUNT = 198;
const MAX_GITHUB_PAGES = 20;
const MAX_VERCEL_PAGES = 20;

export interface RawScannedGithubRepo {
  id: number | string;
  name: string;
  fullName: string;
  owner: string;
  htmlUrl: string | null;
  archived: boolean;
  defaultBranch: string;
  pushedAt: string | null;
  latestCommitSha: string | null;
  webhooksCount: number | null;
  workflowsCount: number | null;
  evidenceComplete: boolean;
  missingEvidenceReasons: string[];
}

export interface RawScannedVercelProject {
  id: string;
  name: string;
  teamId: string | null;
  accountId: string | null;
  linkedRepoId: number | string | null;
  linkedRepoFullName: string | null;
  deploymentUrl: string | null;
  deploymentState: string | null;
  domains: string[];
  aliases: string[];
  cronJobsCount: number | null;
  hasEnvIntegration: boolean | 'unknown';
  updatedAt: string | null;
  evidenceComplete: boolean;
  missingEvidenceReasons: string[];
}

export interface CleanupEngineOptions {
  fetcher?: typeof fetch;
  githubToken?: string;
  vercelToken?: string;
  vercelTeamId?: string;
  mainSiteUrl?: string;
  githubApiBaseUrl?: string;
  vercelApiBaseUrl?: string;
  now?: () => Date;
  // Injectable overrides for deterministic mocked testing
  mockGithubRepos?: RawScannedGithubRepo[];
  mockVercelProjects?: RawScannedVercelProject[];
  mockPaginationWarnings?: string[];
  mockSource?: 'live_api' | 'cached_inventory' | 'mixed';
}

function makeCleanupId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function computeResourceFingerprint(params: {
  id: string;
  exactId: string;
  classification: CleanupClassification;
  matchedProjectCodes: string[];
  dep: CleanupDependencyEvidence;
}): string {
  const payload = JSON.stringify({
    id: params.id,
    exactId: params.exactId,
    classification: params.classification,
    matchedProjectCodes: [...params.matchedProjectCodes].sort(),
    domains: [...params.dep.domains].sort(),
    aliases: [...params.dep.aliases].sort(),
    webhooksCount: params.dep.webhooksCount,
    workflowsCount: params.dep.workflowsCount,
    cronJobsCount: params.dep.cronJobsCount,
    hasDatabaseDependency: params.dep.hasDatabaseDependency,
    linkedRepoId: params.dep.linkedRepoId,
    isArchived: params.dep.isArchived,
    evidenceComplete: params.dep.evidenceComplete,
  });
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 24);
}

/**
 * Prevents CSV formula injection when exporting reports.
 */
export function csvEscapeCell(val: unknown): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function formatCleanupReportCsv(report: CleanupScanReport): string {
  const headers = [
    'id',
    'kind',
    'exactId',
    'name',
    'ownerOrTeam',
    'classification',
    'recommendedAction',
    'riskLevel',
    'canDelete',
    'matchedProjectCodes',
    'domains',
    'webhooksCount',
    'workflowsCount',
    'cronJobsCount',
    'reasonVi',
    'backupPlanVi',
    'blockedReasonVi',
    'evidenceFingerprint',
  ];
  const rows = report.items.map((item) =>
    [
      item.id,
      item.kind,
      item.exactId,
      item.name,
      item.ownerOrTeam || '',
      item.classification,
      item.recommendedAction,
      item.riskLevel,
      item.canDelete ? 'true' : 'false',
      item.matchedProjectCodes.join('; '),
      item.dependencyEvidence.domains.join('; '),
      item.dependencyEvidence.webhooksCount ?? 'UNKNOWN',
      item.dependencyEvidence.workflowsCount ?? 'UNKNOWN',
      item.dependencyEvidence.cronJobsCount ?? 'UNKNOWN',
      item.reasonVi,
      item.backupPlanVi,
      item.blockedReasonVi || '',
      item.evidenceFingerprint,
    ]
      .map(csvEscapeCell)
      .join(',')
  );
  return [headers.map(csvEscapeCell).join(','), ...rows].join('\n');
}

function isProtectedHubName(name: string): boolean {
  const n = name.toLowerCase();
  return n === 'tth-v1' || n.endsWith('/tth-v1') || n === 'tim-tech-hub';
}

function isProtectedRoarProduction(name: string, domains: string[], aliases: string[]): boolean {
  const baseName = name.toLowerCase().split('/').pop() || name.toLowerCase();
  if (baseName === 'roar-coffee-v3') return true;
  const allHosts = [...domains, ...aliases].map((d) => d.toLowerCase().replace(/^https?:\/\//, '').split('/')[0]);
  return allHosts.some((h) => h === 'roarcoffee.vn' || h.endsWith('.roarcoffee.vn'));
}

function isExplicitTestName(name: string): boolean {
  return /(^|[-_/])(test|sandbox|tmp|temp|scratch|playground|experiment|demo-old|bak|backup-old)($|[-_/])/i.test(
    name
  );
}

function isProPreservedProject(project: Project): boolean {
  return project.code === 'TIM016' || project.code === 'TIM018';
}

/**
 * Extracts exact GitHub / Vercel resource IDs tied to TIM016 (NESTRA Pro) and TIM018 (NTRIP Pro)
 * so protection holds even if a resource name is renamed or missing fuzzy match.
 */
export function getProtectedProExactResourceIds(store: HubStore, extraIds: string[] = []): Set<string> {
  const exactIds = new Set<string>(extraIds.map((x) => String(x || '').trim()).filter(Boolean));
  for (const project of store.projects || []) {
    if (!isProPreservedProject(project)) continue;
    const ghId = project.resources?.github?.githubRepoId;
    if (ghId) exactIds.add(`gh:${String(ghId)}`);
    const vcId = project.resources?.vercel?.vercelProjectId;
    if (vcId) exactIds.add(`vc:${String(vcId)}`);
  }
  return exactIds;
}

/**
 * Strict V3.8.3 rule: evidenceComplete is TRUE ONLY when zero required dependency
 * dimensions are 'unknown' / null and missingEvidenceReasons is empty.
 */
export function computeStrictEvidenceComplete(params: {
  kind: 'github_repo' | 'vercel_project';
  dep: Pick<
    CleanupDependencyEvidence,
    | 'webhooksCount'
    | 'workflowsCount'
    | 'cronJobsCount'
    | 'hasApiIntegration'
    | 'hasDatabaseDependency'
    | 'missingEvidenceReasons'
    | 'evidenceComplete'
  >;
}): { complete: boolean; missingReasons: string[] } {
  const missing = [...(params.dep.missingEvidenceReasons || [])];
  if (params.dep.hasDatabaseDependency === 'unknown' && !missing.some((m) => /database|db/i.test(m))) {
    missing.push('Phụ thuộc database chưa xác minh (UNKNOWN).');
  }
  if (params.kind === 'github_repo') {
    if (params.dep.webhooksCount === null && !missing.some((m) => /webhook/i.test(m))) {
      missing.push('Chưa đọc được số lượng webhooks GitHub (UNKNOWN).');
    }
    if (params.dep.workflowsCount === null && !missing.some((m) => /workflow/i.test(m))) {
      missing.push('Chưa đọc được số lượng workflows GitHub (UNKNOWN).');
    }
  } else {
    if (params.dep.cronJobsCount === null && !missing.some((m) => /cron/i.test(m))) {
      missing.push('Chưa đọc được cấu hình cron jobs Vercel (UNKNOWN).');
    }
    if (params.dep.hasApiIntegration === 'unknown' && !missing.some((m) => /env|api|integration/i.test(m))) {
      missing.push('Phụ thuộc API/Env integration Vercel chưa xác minh (UNKNOWN).');
    }
  }
  const complete = Boolean(params.dep.evidenceComplete) && missing.length === 0;
  return { complete, missingReasons: [...new Set(missing)] };
}

const ACTIVE_LIFECYCLE_STATUSES = new Set([
  'DEVELOPMENT',
  'EXPERIENCE',
  'INTEGRATION',
  'TESTING',
  'PRODUCTION',
  'GROWTH',
  'MAINTENANCE',
]);

function getProjectRegistryClass(project: Project): string | undefined {
  return project.resources?.registryClass;
}

function isActiveOrConsolidatedClass(project: Project): boolean {
  const cls = getProjectRegistryClass(project);
  if (cls === 'active' || cls === 'consolidated') return true;
  return ACTIVE_LIFECYCLE_STATUSES.has(project.status) && !project.isDeleted;
}

/**
 * Core deterministic classifier honoring every protection rule.
 * NEVER assumes unlinked == orphan when dependency evidence is incomplete.
 */
export function classifyCleanupResource(params: {
  kind: 'github_repo' | 'vercel_project';
  exactId: string;
  name: string;
  ownerOrTeam: string | null;
  url: string | null;
  matchedProjects: Project[];
  duplicateGroupSize: number;
  dep: CleanupDependencyEvidence;
  checkedAtIso: string;
  protectedProExactIds?: Set<string>;
}): CleanupResourceItem {
  const { kind, exactId, name, ownerOrTeam, url, matchedProjects, duplicateGroupSize, dep, checkedAtIso, protectedProExactIds } = params;
  const id = `${kind === 'github_repo' ? 'gh' : 'vc'}:${exactId}`;
  const matchedCodes = [...new Set(matchedProjects.map((p) => p.code))].sort();
  const isExactProId = Boolean(protectedProExactIds?.has(id));
  const hasProPreserved = isExactProId || matchedProjects.some(isProPreservedProject) || dep.proPreservedFlag;
  const strictEvidence = computeStrictEvidenceComplete({ kind, dep });
  const normalizedDep: CleanupDependencyEvidence = {
    ...dep,
    evidenceComplete: strictEvidence.complete,
    missingEvidenceReasons: strictEvidence.missingReasons,
  };
  const hasActiveProject = matchedProjects.some((p) => {
    const cls = getProjectRegistryClass(p);
    return cls === 'active' || (!cls && ACTIVE_LIFECYCLE_STATUSES.has(p.status));
  });
  const hasConsolidatedProject = matchedProjects.some((p) => getProjectRegistryClass(p) === 'consolidated');
  const hasHistoricalOnly =
    matchedProjects.length > 0 &&
    matchedProjects.every((p) => getProjectRegistryClass(p) === 'historical' || p.status === 'ARCHIVED');
  const isSharedPlatformCode = matchedCodes.includes('TIM002') || matchedCodes.includes('TIM004');
  const hasCustomDomain = dep.domains.some((d) => !/\.vercel\.app$/i.test(d));
  const isHubCore = isProtectedHubName(name) || matchedCodes.includes('TIM001');
  const isRoarProd = isProtectedRoarProduction(name, dep.domains, dep.aliases);

  let classification: CleanupClassification;
  let recommendedAction: CleanupActionType;
  let riskLevel: CleanupRiskLevel;
  let reasonVi: string;
  let backupPlanVi: string;
  let canDelete = false;
  let blockedReasonVi: string | null = null;

  // 1. Absolute protection: TTH-V1 core, ROAR-Coffee-V3 / roarcoffee.vn, Pro preservation (TIM016/TIM018), Shared, Active, custom domains
  if (isHubCore) {
    classification = 'ACTIVE_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = 'Tài nguyên lõi của TIM TECH HUB (TIM001 / TTH-V1) — được bảo vệ tuyệt đối.';
    backupPlanVi = 'Không áp dụng (luôn bảo vệ).';
    blockedReasonVi = 'Chặn tác động tài nguyên lõi hệ thống.';
  } else if (isRoarProd) {
    classification = 'ACTIVE_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = 'Tài nguyên Production được bảo vệ tuyệt đối (ROAR-Coffee-V3 / roar-coffee-v3 / roarcoffee.vn).';
    backupPlanVi = 'Không áp dụng (luôn bảo vệ).';
    blockedReasonVi = 'Chặn tác động hệ thống ROAR Coffee V3 Production.';
  } else if (hasProPreserved) {
    classification = 'PRO_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = 'Bảo toàn độc lập phiên bản Pro (TIM016 NESTRA Pro / TIM018 NTRIP Pro) theo quyết định hiện hữu.';
    backupPlanVi = 'Không áp dụng (giữ độc lập, không gộp, không xóa).';
    blockedReasonVi = 'Chặn tác động tài nguyên Pro được bảo toàn (PRO_PROTECTED).';
  } else if (matchedProjects.length >= 2 || isSharedPlatformCode) {
    classification = 'SHARED_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = `Tài nguyên dùng chung giữa nhiều dự án (${matchedCodes.join(', ')}) — bảo vệ chống xóa nhầm.`;
    backupPlanVi = 'Không áp dụng (đang dùng chung).';
    blockedReasonVi = 'Chặn xóa tài nguyên dùng chung.';
  } else if (hasActiveProject || hasConsolidatedProject) {
    classification = 'ACTIVE_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = `Đang phục vụ dự án chính thức (${matchedCodes.join(', ')}).`;
    backupPlanVi = 'Không áp dụng (đang hoạt động).';
    blockedReasonVi = 'Chặn xóa tài nguyên của dự án Active/Consolidated.';
  } else if (kind === 'vercel_project' && hasCustomDomain) {
    classification = 'ACTIVE_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = `Vercel project đang gắn tên miền tùy chỉnh (${dep.domains.slice(0, 3).join(', ')}) — không được xóa mù.`;
    backupPlanVi = 'Rà soát DNS/domain và xuất cấu hình dự án trước mọi thay đổi.';
    blockedReasonVi = 'Chặn xóa Vercel project đang gắn domain tùy chỉnh.';
  }
  // 2. Missing evidence / permissions => ALWAYS UNKNOWN_BLOCKED (never assume orphan!)
  else if (!normalizedDep.evidenceComplete) {
    classification = 'UNKNOWN_BLOCKED';
    recommendedAction = 'review_manual';
    riskLevel = 'high';
    const missing = normalizedDep.missingEvidenceReasons.join('; ') || 'Thiếu quyền hoặc bằng chứng phụ thuộc trực tiếp.';
    reasonVi = `Thiếu bằng chứng phụ thuộc để kết luận an toàn: ${missing}`;
    backupPlanVi = 'Cấp quyền read-only đầy đủ và chạy Deep Scan Queue trước khi đánh giá.';
    blockedReasonVi = 'Chặn xóa do thiếu bằng chứng xác minh (UNKNOWN_BLOCKED).';
  }
  // 3. Historical / already archived
  else if (hasHistoricalOnly || dep.isArchived) {
    classification = 'HISTORICAL_ARCHIVE';
    recommendedAction = kind === 'github_repo'
      ? (dep.isArchived ? 'none_protected' : 'archive_repo')
      : 'pause_vercel';
    riskLevel = 'low';
    reasonVi = dep.isArchived
      ? 'Repository đã được lưu trữ (archived); giữ lại làm hồ sơ lịch sử.'
      : `Chỉ liên kết dự án lịch sử (${matchedCodes.join(', ') || 'archived'}) — ưu tiên ${kind === 'github_repo' ? 'Archive' : 'Tạm dừng'}.`;
    backupPlanVi = kind === 'github_repo'
      ? 'Sao lưu Git bundle đầy đủ + metadata trước khi Archive/xóa.'
      : 'Xuất metadata project, domain, aliases và env key names (không lưu secret).';
    if (kind === 'github_repo' && dep.isArchived) {
      canDelete = false;
      blockedReasonVi = 'Repository đã ở trạng thái Archived (chỉ giữ làm hồ sơ lịch sử).';
    } else {
      canDelete = true;
    }
  }
  // 4. Duplicate candidate (same repo link / normalized duplicate group)
  else if (duplicateGroupSize >= 2) {
    classification = 'DUPLICATE_CANDIDATE';
    recommendedAction = kind === 'github_repo' ? 'archive_repo' : 'pause_vercel';
    riskLevel = 'medium';
    reasonVi = `Phát hiện nhóm ${duplicateGroupSize} tài nguyên nghi ngờ tạo trùng theo liên kết hoặc tên chuẩn hóa — ưu tiên Archive/Tạm dừng.`;
    backupPlanVi = kind === 'github_repo'
      ? 'Đối chiếu commit SHA mới nhất và sao lưu Git đầy đủ trước khi xử lý.'
      : 'Xuất cấu hình project và kiểm tra deployment URL/alias trước khi tạm dừng.';
    canDelete = true;
  }
  // 5. Explicit test / sandbox candidate (unlinked + evidence complete + no active deps)
  else if (
    matchedProjects.length === 0 &&
    isExplicitTestName(name) &&
    (dep.webhooksCount ?? 0) === 0 &&
    (dep.cronJobsCount ?? 0) === 0 &&
    dep.hasDatabaseDependency !== true
  ) {
    classification = 'TEST_CANDIDATE';
    recommendedAction = kind === 'github_repo' ? 'archive_repo' : 'pause_vercel';
    riskLevel = 'low';
    reasonVi = 'Tài nguyên thử nghiệm/sandbox không liên kết dự án chính thức, không có webhook/cron/DB phụ thuộc.';
    backupPlanVi = kind === 'github_repo'
      ? 'Sao lưu Git bundle trước khi Archive.'
      : 'Xuất snapshot cấu hình dự án trước khi tạm dừng.';
    canDelete = true;
  }
  // 6. Verified unlinked orphan candidate (only when ALL dependencies checked and clean!)
  else if (
    matchedProjects.length === 0 &&
    dep.domains.length === 0 &&
    (dep.webhooksCount ?? 0) === 0 &&
    (dep.cronJobsCount ?? 0) === 0 &&
    dep.hasDatabaseDependency === false
  ) {
    classification = 'ORPHAN_CANDIDATE';
    recommendedAction = kind === 'github_repo' ? 'archive_repo' : 'pause_vercel';
    riskLevel = 'medium';
    reasonVi = 'Chưa liên kết danh mục TTH và đã kiểm tra không có domain, webhook, cron hoặc DB phụ thuộc. Ưu tiên Archive/Tạm dừng.';
    backupPlanVi = kind === 'github_repo'
      ? 'Sao lưu Git đầy đủ + metadata trước khi Archive.'
      : 'Xuất kế hoạch tái tạo cấu hình (không chứa secret) trước khi tạm dừng.';
    canDelete = true;
  }
  // 7. Everything else with active deps remains blocked for manual Owner review
  else {
    classification = 'UNKNOWN_BLOCKED';
    recommendedAction = 'review_manual';
    riskLevel = 'high';
    reasonVi = 'Chưa liên kết TTH nhưng có phụ thuộc tiềm ẩn (domain/webhook/cron/DB hoặc chưa đủ cơ sở).';
    backupPlanVi = 'Rà soát thủ công cùng Owner trước khi tạo đề xuất xử lý.';
    blockedReasonVi = 'Chặn xóa do còn phụ thuộc tiềm ẩn cần xác minh.';
  }

  const evidenceFingerprint = computeResourceFingerprint({
    id,
    exactId,
    classification,
    matchedProjectCodes: matchedCodes,
    dep: normalizedDep,
  });

  return {
    id,
    kind,
    exactId,
    name,
    ownerOrTeam,
    url,
    classification,
    recommendedAction,
    riskLevel,
    reasonVi,
    backupPlanVi,
    canDelete,
    blockedReasonVi,
    matchedProjectCodes: matchedCodes,
    dependencyEvidence: normalizedDep,
    evidenceFingerprint,
    lastCheckedAt: checkedAtIso,
  };
}

/**
 * Paginated read-only GitHub repository scan.
 */
export async function scanGithubRepositoriesPaginated(
  opts: CleanupEngineOptions = {}
): Promise<{ repos: RawScannedGithubRepo[]; pages: number; warnings: string[]; live: boolean }> {
  if (opts.mockGithubRepos) {
    return {
      repos: opts.mockGithubRepos,
      pages: Math.max(1, Math.ceil(opts.mockGithubRepos.length / 100)),
      warnings: opts.mockPaginationWarnings || [],
      live: opts.mockSource !== 'cached_inventory',
    };
  }
  const token = (opts.githubToken ?? process.env.GITHUB_TOKEN ?? '').trim();
  if (!token) {
    return { repos: [], pages: 0, warnings: ['Thiếu GITHUB_TOKEN — dùng inventory cục bộ và đánh dấu UNKNOWN_BLOCKED cho bằng chứng sống.'], live: false };
  }
  const fetcher = opts.fetcher || fetch;
  const baseUrl = (opts.githubApiBaseUrl || 'https://api.github.com').replace(/\/+$/, '');
  const repos: RawScannedGithubRepo[] = [];
  const warnings: string[] = [];
  let pages = 0;

  try {
    for (let page = 1; page <= MAX_GITHUB_PAGES; page++) {
      pages = page;
      const res = await fetcher(
        `${baseUrl}/user/repos?per_page=100&page=${page}&affiliation=owner,collaborator,organization_member&sort=updated`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': `TIM-TECH-HUB/${V382_VERSION}`,
          },
          redirect: 'error',
          signal: AbortSignal.timeout(8_000),
        }
      );
      if (!res.ok) {
        warnings.push(`GitHub API HTTP ${res.status} ở trang ${page} (không tự mở rộng quyền).`);
        break;
      }
      const batch = (await res.json()) as Array<Record<string, unknown>>;
      if (!Array.isArray(batch) || batch.length === 0) break;
      for (const r of batch) {
        const missing: string[] = [];
        // Note: listing repos does not return webhook/workflow counts without per-repo calls; keep honest!
        missing.push('Chưa quét chi tiết webhooks/workflows của repository (tránh vượt rate limit).');
        repos.push({
          id: String(r.id || r.full_name || ''),
          name: String(r.name || ''),
          fullName: String(r.full_name || r.name || ''),
          owner: String((r.owner as Record<string, unknown> | undefined)?.login || ''),
          htmlUrl: typeof r.html_url === 'string' ? r.html_url : null,
          archived: Boolean(r.archived),
          defaultBranch: String(r.default_branch || 'main'),
          pushedAt: typeof r.pushed_at === 'string' ? r.pushed_at : null,
          latestCommitSha: null,
          webhooksCount: null,
          workflowsCount: null,
          evidenceComplete: false,
          missingEvidenceReasons: missing,
        });
      }
      if (batch.length < 100) break;
    }
    return { repos, pages, warnings, live: true };
  } catch (err) {
    warnings.push(`Lỗi quét GitHub API: ${redactErrorMessage(err)}`);
    return { repos, pages, warnings, live: repos.length > 0 };
  }
}

/**
 * Paginated read-only Vercel project scan.
 */
export async function scanVercelProjectsPaginated(
  opts: CleanupEngineOptions = {}
): Promise<{ projects: RawScannedVercelProject[]; pages: number; warnings: string[]; live: boolean }> {
  if (opts.mockVercelProjects) {
    return {
      projects: opts.mockVercelProjects,
      pages: Math.max(1, Math.ceil(opts.mockVercelProjects.length / 100)),
      warnings: opts.mockPaginationWarnings || [],
      live: opts.mockSource !== 'cached_inventory',
    };
  }
  const token = (opts.vercelToken ?? process.env.VERCEL_TOKEN ?? '').trim();
  if (!token) {
    return { projects: [], pages: 0, warnings: ['Thiếu VERCEL_TOKEN — dùng cache cục bộ và đánh dấu UNKNOWN_BLOCKED cho bằng chứng sống.'], live: false };
  }
  const fetcher = opts.fetcher || fetch;
  const baseUrl = (opts.vercelApiBaseUrl || 'https://api.vercel.com').replace(/\/+$/, '');
  const teamId = (opts.vercelTeamId ?? process.env.VERCEL_TEAM_ID ?? '').trim();
  const projects: RawScannedVercelProject[] = [];
  const warnings: string[] = [];
  let pages = 0;
  let until: string | number | null = null;

  try {
    for (let page = 1; page <= MAX_VERCEL_PAGES; page++) {
      pages = page;
      const qs = new URLSearchParams({ limit: '100' });
      if (teamId) qs.set('teamId', teamId);
      if (until !== null) qs.set('until', String(until));
      const res = await fetcher(`${baseUrl}/v9/projects?${qs.toString()}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'User-Agent': `TIM-TECH-HUB/${V382_VERSION}`,
        },
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        warnings.push(`Vercel API HTTP ${res.status} ở trang ${page}.`);
        break;
      }
      const json = (await res.json()) as {
        projects?: Array<Record<string, unknown>>;
        pagination?: { next?: number | null };
      };
      const batch = Array.isArray(json.projects) ? json.projects : [];
      if (batch.length === 0) break;

      for (const p of batch) {
        const link = (p.link || {}) as Record<string, unknown>;
        const latestProd = ((p.targets as Record<string, unknown> | undefined)?.production || {}) as Record<string, unknown>;
        const aliases = Array.isArray(latestProd.alias) ? latestProd.alias.map(String) : [];
        const crons = (p.crons as Record<string, unknown> | undefined);
        const cronJobsCount = Array.isArray(crons?.definitions) ? crons.definitions.length : null;
        const missing: string[] = [];
        if (cronJobsCount === null) missing.push('Chưa xác minh được cron jobs trên Vercel.');
        projects.push({
          id: String(p.id || p.name || ''),
          name: String(p.name || ''),
          teamId: typeof p.accountId === 'string' ? p.accountId : teamId || null,
          accountId: typeof p.accountId === 'string' ? p.accountId : null,
          linkedRepoId: typeof link.repoId === 'number' || typeof link.repoId === 'string' ? link.repoId : null,
          linkedRepoFullName: typeof link.org === 'string' && typeof link.repo === 'string' ? `${link.org}/${link.repo}` : null,
          deploymentUrl: typeof latestProd.url === 'string' ? `https://${latestProd.url}` : null,
          deploymentState: typeof latestProd.readyState === 'string' ? latestProd.readyState : null,
          domains: aliases.filter(Boolean),
          aliases,
          cronJobsCount,
          hasEnvIntegration: 'unknown',
          updatedAt: typeof p.updatedAt === 'number' ? new Date(p.updatedAt).toISOString() : null,
          evidenceComplete: missing.length === 0,
          missingEvidenceReasons: missing,
        });
      }

      if (json.pagination?.next) until = json.pagination.next;
      else break;
    }
    return { projects, pages, warnings, live: true };
  } catch (err) {
    warnings.push(`Lỗi quét Vercel API: ${redactErrorMessage(err)}`);
    return { projects, pages, warnings, live: projects.length > 0 };
  }
}

function buildFallbackCachedGithub(store: HubStore): RawScannedGithubRepo[] {
  return (store.repositories || []).map((r) => ({
    id: String(r.githubRepoId || r.id),
    name: r.name,
    fullName: r.fullName,
    owner: r.owner,
    htmlUrl: r.url || null,
    archived: false,
    defaultBranch: r.defaultBranch || 'main',
    pushedAt: r.updatedAt || null,
    latestCommitSha: r.latestCommitSha || null,
    webhooksCount: null,
    workflowsCount: null,
    evidenceComplete: false,
    missingEvidenceReasons: ['Dữ liệu cache cục bộ — chưa xác minh live webhooks/workflows/commit mới nhất.'],
  }));
}

function buildFallbackCachedVercel(store: HubStore): RawScannedVercelProject[] {
  return (store.deployments || []).map((d) => ({
    id: d.vercelProjectId || d.id,
    name: d.vercelProjectName,
    teamId: null,
    accountId: null,
    linkedRepoId: null,
    linkedRepoFullName: d.repositoryFullName || null,
    deploymentUrl: d.deploymentUrl || null,
    deploymentState: d.status || null,
    domains: d.deploymentUrl ? [d.deploymentUrl.replace(/^https?:\/\//i, '').split('/')[0]] : [],
    aliases: [],
    cronJobsCount: null,
    hasEnvIntegration: 'unknown',
    updatedAt: d.deployedAt || null,
    evidenceComplete: false,
    missingEvidenceReasons: ['Chỉ có bản ghi deployment cục bộ — thiếu bằng chứng live Vercel API.'],
  }));
}

export function buildCostControlSummary(params: {
  store: HubStore;
  ghCount: number;
  vcCount: number;
}): CleanupCostControlSummary {
  const neonQuota = params.store.neonState?.lastSnapshot?.usageQuota;
  return {
    actualMonthlyCostUsd: null,
    estimatedMonthlyCostUsd: null,
    actualSavingsUsd: null,
    estimatedSavingsUsd: null,
    savingsNoteVi: 'Không tự suy đoán hoặc bịa số tiền tiết kiệm — chỉ hiển thị số liệu khi nhà cung cấp trả về billing thực tế.',
    autoUpgradeAllowed: false,
    providerUsage: [
      {
        provider: 'github',
        status: params.ghCount > 0 ? 'PARTIAL' : 'NOT_CONFIGURED',
        summaryVi: `Đang theo dõi ${params.ghCount} repository (Free tier; API không trả billing trong phạm vi read-only).`,
      },
      {
        provider: 'vercel',
        status: params.vcCount > 0 ? 'PARTIAL' : 'NOT_CONFIGURED',
        summaryVi: `Đang theo dõi ${params.vcCount} Vercel project (Hobby/Pro; không tự bịa số tiền tiết kiệm).`,
      },
      {
        provider: 'supabase',
        status: process.env.DATABASE_URL || process.env.SUPABASE_URL ? 'PARTIAL' : 'NOT_CONFIGURED',
        summaryVi: 'Database chính của TIM TECH HUB — KHÔNG xóa trong V3.8.2.1.',
      },
      {
        provider: 'neon',
        status: neonQuota?.status === 'AVAILABLE' ? 'AVAILABLE' : neonQuota?.status === 'NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'UNKNOWN',
        summaryVi: neonQuota?.status === 'AVAILABLE'
          ? `Neon Compute ${neonQuota.computeTimeSeconds ?? 'UNKNOWN'}s · Storage ${neonQuota.syntheticStorageSizeBytes ?? 'UNKNOWN'} B (database LAB, KHÔNG xóa).`
          : 'Chưa có số liệu consumption/quota Neon hoặc chưa cấp quyền (database LAB, KHÔNG xóa).',
      },
      {
        provider: 'firebase',
        status: 'UNKNOWN',
        summaryVi: 'Bảo vệ hoàn toàn — KHÔNG xóa Firebase/GCP trong V3.8.2.1.',
      },
    ],
  };
}

/**
 * Runs a full read-only Resource Cleanup scan reconciling GitHub & Vercel with TTH canonical registry.
 */
export async function runResourceCleanupScan(
  store: HubStore,
  opts: CleanupEngineOptions = {}
): Promise<CleanupScanReport> {
  const checkedAtIso = (opts.now ? opts.now() : new Date()).toISOString();
  const nonDeletedProjects = (store.projects || []).filter((p) => !p.isDeleted);

  const ghScan = await scanGithubRepositoriesPaginated(opts);
  const vcScan = await scanVercelProjectsPaginated(opts);

  const ghRepos = ghScan.live || opts.mockGithubRepos ? ghScan.repos : buildFallbackCachedGithub(store);
  const vcProjects = vcScan.live || opts.mockVercelProjects ? vcScan.projects : buildFallbackCachedVercel(store);

  const source: CleanupScanReport['source'] = opts.mockSource
    ? opts.mockSource
    : ghScan.live && vcScan.live
      ? 'live_api'
      : ghScan.live || vcScan.live
        ? 'mixed'
        : 'cached_inventory';

  // Duplicate group counting (exact normalized repo name or linked repoId)
  const ghDupCounts = new Map<string, number>();
  for (const r of ghRepos) {
    const key = r.name.toLowerCase().replace(/[-_](copy|dup|old|v\d+)$/i, '');
    ghDupCounts.set(key, (ghDupCounts.get(key) || 0) + 1);
  }
  const vcDupCounts = new Map<string, number>();
  for (const v of vcProjects) {
    const key = v.linkedRepoId
      ? `repo:${v.linkedRepoId}`
      : `name:${v.name.toLowerCase().replace(/[-_](copy|dup|old|v\d+)$/i, '')}`;
    vcDupCounts.set(key, (vcDupCounts.get(key) || 0) + 1);
  }

  const protectedProExactIds = getProtectedProExactResourceIds(store);
  const items: CleanupResourceItem[] = [];

  for (const r of ghRepos) {
    const matched = nonDeletedProjects.filter((p) => {
      const gh = p.resources?.github;
      if (!gh) return false;
      if (gh.githubRepoId && String(gh.githubRepoId) === String(r.id)) return true;
      if (gh.repoFullName && gh.repoFullName.toLowerCase() === r.fullName.toLowerCase()) return true;
      return false;
    });
    const dupKey = r.name.toLowerCase().replace(/[-_](copy|dup|old|v\d+)$/i, '');
    const dep: CleanupDependencyEvidence = {
      exactId: String(r.id),
      ownerOrTeam: r.owner || null,
      linkedRepoId: r.id,
      linkedRepoFullName: r.fullName,
      latestCommitSha: r.latestCommitSha,
      latestCommitAt: r.pushedAt,
      deploymentUrl: null,
      deploymentState: null,
      domains: [],
      aliases: [],
      webhooksCount: r.webhooksCount,
      workflowsCount: r.workflowsCount,
      cronJobsCount: null,
      hasApiIntegration: 'unknown',
      hasDatabaseDependency: matched.some((p) => p.resources?.database && p.resources.database.provider !== 'none' && p.resources.database.provider !== 'unknown')
        ? true
        : r.evidenceComplete
          ? false
          : 'unknown',
      sharedProjectCodes: matched.map((p) => p.code),
      proPreservedFlag: matched.some(isProPreservedProject),
      isArchived: r.archived,
      evidenceComplete: r.evidenceComplete,
      missingEvidenceReasons: r.missingEvidenceReasons,
    };
    items.push(
      classifyCleanupResource({
        kind: 'github_repo',
        exactId: String(r.id),
        name: r.fullName,
        ownerOrTeam: r.owner || null,
        url: r.htmlUrl,
        matchedProjects: matched,
        duplicateGroupSize: ghDupCounts.get(dupKey) || 1,
        dep,
        checkedAtIso,
        protectedProExactIds,
      })
    );
  }

  for (const v of vcProjects) {
    const matched = nonDeletedProjects.filter((p) => {
      const vc = p.resources?.vercel;
      if (!vc) return false;
      if (vc.vercelProjectId && vc.vercelProjectId === v.id) return true;
      if (vc.projectName && vc.projectName.toLowerCase() === v.name.toLowerCase()) return true;
      if (v.linkedRepoId && p.resources?.github?.githubRepoId && String(p.resources.github.githubRepoId) === String(v.linkedRepoId)) return true;
      return false;
    });
    const dupKey = v.linkedRepoId
      ? `repo:${v.linkedRepoId}`
      : `name:${v.name.toLowerCase().replace(/[-_](copy|dup|old|v\d+)$/i, '')}`;
    const dep: CleanupDependencyEvidence = {
      exactId: v.id,
      ownerOrTeam: v.teamId || v.accountId || null,
      linkedRepoId: v.linkedRepoId,
      linkedRepoFullName: v.linkedRepoFullName,
      latestCommitSha: null,
      latestCommitAt: v.updatedAt,
      deploymentUrl: v.deploymentUrl,
      deploymentState: v.deploymentState,
      domains: v.domains,
      aliases: v.aliases,
      webhooksCount: null,
      workflowsCount: null,
      cronJobsCount: v.cronJobsCount,
      hasApiIntegration: v.hasEnvIntegration,
      hasDatabaseDependency: matched.some((p) => p.resources?.database && p.resources.database.provider !== 'none' && p.resources.database.provider !== 'unknown')
        ? true
        : v.evidenceComplete
          ? false
          : 'unknown',
      sharedProjectCodes: matched.map((p) => p.code),
      proPreservedFlag: matched.some(isProPreservedProject),
      isArchived: false,
      evidenceComplete: v.evidenceComplete,
      missingEvidenceReasons: v.missingEvidenceReasons,
    };
    items.push(
      classifyCleanupResource({
        kind: 'vercel_project',
        exactId: v.id,
        name: v.name,
        ownerOrTeam: v.teamId || v.accountId || null,
        url: v.deploymentUrl,
        matchedProjects: matched,
        duplicateGroupSize: vcDupCounts.get(dupKey) || 1,
        dep,
        checkedAtIso,
        protectedProExactIds,
      })
    );
  }

  const countsByClass: Record<CleanupClassification, number> = {
    ACTIVE_PROTECTED: 0,
    SHARED_PROTECTED: 0,
    PRO_PROTECTED: 0,
    HISTORICAL_ARCHIVE: 0,
    DUPLICATE_CANDIDATE: 0,
    TEST_CANDIDATE: 0,
    ORPHAN_CANDIDATE: 0,
    UNKNOWN_BLOCKED: 0,
  };
  for (const item of items) {
    countsByClass[item.classification] += 1;
  }

  return {
    scanId: makeCleanupId('clnscan'),
    schemaVersion: V382_VERSION,
    scannedAt: checkedAtIso,
    source,
    readOnly: true,
    paginationSummary: {
      githubPages: ghScan.pages,
      githubCount: ghRepos.length,
      vercelPages: vcScan.pages,
      vercelCount: vcProjects.length,
      warnings: [...ghScan.warnings, ...vcScan.warnings],
    },
    countsByClass,
    totalResources: items.length,
    items,
    costControl: buildCostControlSummary({ store, ghCount: ghRepos.length, vcCount: vcProjects.length }),
    databaseDeletionBlockedNoteVi: 'Supabase, Neon và Firebase bị khóa xóa hoàn toàn. Xóa (Delete) GitHub/Vercel bị tắt trong V3.8.2.1.',
  };
}

export function createCleanupProposal(params: {
  scan: CleanupScanReport;
  resourceIds: string[];
  actionOverrides?: Record<string, CleanupActionType>;
  reasonVi: string;
  actor: string;
  role: RoleId;
  now?: Date;
}): { ok: true; proposal: CleanupApprovalProposal } | { ok: false; error: string; code?: string; blockedIds?: string[] } {
  const uniqueIds = [...new Set(params.resourceIds.map((x) => String(x || '').trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Vui lòng chọn ít nhất một tài nguyên bằng ID chính xác.' };
  }

  // Strictly block any database provider resource IDs
  const dbBlocked = uniqueIds.filter((id) => /^(sb:|supabase:|neon:|fb:|firebase:|db:)/i.test(id));
  if (dbBlocked.length > 0) {
    return {
      ok: false,
      code: 'DATABASE_DELETION_BLOCKED',
      error: 'KHÔNG được phép đề xuất tác động Supabase, Neon hoặc Firebase trong V3.8.2.1.',
      blockedIds: dbBlocked,
    };
  }

  const byId = new Map(params.scan.items.map((item) => [item.id, item]));
  const blockedIds: string[] = [];
  const deleteBlockedIds: string[] = [];
  const actionByResourceId: Record<string, CleanupActionType> = {};
  const fingerprintByResourceId: Record<string, string> = {};

  for (const id of uniqueIds) {
    const item = byId.get(id);
    if (!item) {
      blockedIds.push(id);
      continue;
    }
    const desiredAction = params.actionOverrides?.[id] || item.recommendedAction;
    if (desiredAction === 'delete_repo' || desiredAction === 'delete_vercel') {
      deleteBlockedIds.push(id);
      continue;
    }
    // Allow unarchive_repo on already-archived GitHub repos that are not protected
    const isUnarchiveAllowed =
      desiredAction === 'unarchive_repo' &&
      item.kind === 'github_repo' &&
      item.dependencyEvidence.isArchived &&
      item.classification !== 'ACTIVE_PROTECTED' &&
      item.classification !== 'SHARED_PROTECTED' &&
      item.classification !== 'PRO_PROTECTED';

    if (!isUnarchiveAllowed && (!item.canDelete || desiredAction === 'none_protected' || desiredAction === 'review_manual')) {
      blockedIds.push(id);
      continue;
    }
    actionByResourceId[id] = desiredAction;
    fingerprintByResourceId[id] = item.evidenceFingerprint;
  }

  if (deleteBlockedIds.length > 0) {
    return {
      ok: false,
      code: 'DELETE_DISABLED_IN_V3821',
      error: `Chức năng Delete bị vô hiệu hóa trong V3.8.2.1 (chỉ hỗ trợ Archive/Unarchive GitHub và Pause/Resume Vercel an toàn): ${deleteBlockedIds.join(', ')}.`,
      blockedIds: deleteBlockedIds,
    };
  }

  if (blockedIds.length > 0) {
    return {
      ok: false,
      code: 'RESOURCE_PROTECTED_OR_UNKNOWN',
      error: `Bị chặn: các tài nguyên sau được bảo vệ, thiếu bằng chứng (UNKNOWN_BLOCKED) hoặc không tìm thấy trong lần quét hiện tại: ${blockedIds.join(', ')}.`,
      blockedIds,
    };
  }

  const createdAtDate = params.now || new Date();
  const expiresAtDate = new Date(createdAtDate.getTime() + APPROVAL_TTL_HOURS * 60 * 60 * 1000);

  return {
    ok: true,
    proposal: {
      id: makeCleanupId('clnprop'),
      scanId: params.scan.scanId,
      createdAt: createdAtDate.toISOString(),
      createdBy: params.actor,
      createdRole: params.role,
      status: 'pending_owner_approval',
      dryRunDefault: true,
      resourceIds: uniqueIds,
      actionByResourceId,
      fingerprintByResourceId,
      reasonVi: params.reasonVi.trim() || 'Đề xuất dọn dẹp tài nguyên an toàn (ưu tiên Archive / Tạm dừng).',
      ownerApprovedBy: null,
      ownerApprovedAt: null,
      expiresAt: expiresAtDate.toISOString(),
      approvalTtlHours: APPROVAL_TTL_HOURS,
      rejectedReason: null,
      executedAt: null,
      executionSummary: null,
      postCheckStatus: null,
    },
  };
}

/**
 * V3.8.2.1 Deep Evidence Scan (read-only).
 * Tags every dimension honestly as VERIFIED | INFERRED | UNKNOWN | STALE | NOT_APPLICABLE.
 * NEVER converts UNKNOWN into FALSE or treats STALE as fresh.
 */
export function runDeepEvidenceScan(params: {
  scan: CleanupScanReport;
  resourceIds: string[];
  now?: Date;
  staleAfterHours?: number;
}): CleanupDeepScanResult {
  const nowDate = params.now || new Date();
  const staleMs = (params.staleAfterHours ?? 24) * 60 * 60 * 1000;
  const requestedIds = [...new Set(params.resourceIds.map((x) => String(x || '').trim()).filter(Boolean))];
  const byId = new Map(params.scan.items.map((item) => [item.id, item]));
  const targets = requestedIds.length > 0
    ? requestedIds.map((id) => byId.get(id)).filter((x): x is CleanupResourceItem => Boolean(x))
    : params.scan.items;

  let verifiedCount = 0;
  let inferredCount = 0;
  let unknownCount = 0;
  let staleCount = 0;
  let notApplicableCount = 0;

  const bump = (state: CleanupEvidenceState) => {
    if (state === 'VERIFIED') verifiedCount++;
    else if (state === 'INFERRED') inferredCount++;
    else if (state === 'UNKNOWN') unknownCount++;
    else if (state === 'STALE') staleCount++;
    else notApplicableCount++;
  };

  const scanAgeMs = Math.max(0, nowDate.getTime() - new Date(params.scan.scannedAt).getTime());
  const isScanStale = Number.isFinite(scanAgeMs) && scanAgeMs > staleMs;

  const items: CleanupDeepScanItem[] = targets.map((item) => {
    const dep = item.dependencyEvidence;
    const isFreshLive = params.scan.source === 'live_api' && !isScanStale;
    const freshnessState: CleanupEvidenceState = isScanStale
      ? 'STALE'
      : params.scan.source === 'live_api'
        ? 'VERIFIED'
        : params.scan.source === 'mixed'
          ? 'INFERRED'
          : 'STALE';

    const dims: CleanupDeepScanDimension[] = [
      {
        key: 'identity',
        labelVi: 'Định danh & Chủ sở hữu',
        state: item.exactId ? (freshnessState === 'STALE' ? 'STALE' : 'VERIFIED') : 'UNKNOWN',
        value: `${item.exactId} (${item.ownerOrTeam || 'UNKNOWN'})`,
        detailVi: item.exactId ? `ID chính xác từ ${item.kind}.` : 'Thiếu ID chính xác.',
      },
      {
        key: 'project_mapping',
        labelVi: 'Liên kết danh mục TTH',
        state: item.matchedProjectCodes.length > 0 ? 'VERIFIED' : isFreshLive ? 'VERIFIED' : 'INFERRED',
        value: item.matchedProjectCodes.length > 0 ? item.matchedProjectCodes.join(', ') : 'Chưa liên kết',
        detailVi:
          item.matchedProjectCodes.length > 0
            ? `Đang khớp ${item.matchedProjectCodes.length} dự án TTH.`
            : 'Chưa liên kết không đồng nghĩa mồ côi — cần kiểm tra đủ phụ thuộc.',
      },
      {
        key: 'domains_aliases',
        labelVi: 'Tên miền & Alias',
        state:
          item.kind === 'github_repo'
            ? 'NOT_APPLICABLE'
            : dep.evidenceComplete || dep.domains.length > 0
              ? isScanStale
                ? 'STALE'
                : 'VERIFIED'
              : 'UNKNOWN',
        value:
          item.kind === 'github_repo'
            ? 'N/A'
            : dep.domains.length > 0 || dep.aliases.length > 0
              ? [...new Set([...dep.domains, ...dep.aliases])].join(', ')
              : 'Không phát hiện',
        detailVi:
          item.kind === 'github_repo'
            ? 'Repository GitHub không giữ DNS trực tiếp.'
            : dep.domains.length > 0
              ? 'Phát hiện domain/alias gắn trực tiếp.'
              : 'Cần xác nhận từ Live Vercel API trước khi hành động.',
      },
      {
        key: 'webhooks_workflows',
        labelVi: 'Webhooks & CI Workflows',
        state:
          item.kind === 'vercel_project'
            ? 'NOT_APPLICABLE'
            : dep.webhooksCount === null || dep.workflowsCount === null
              ? 'UNKNOWN'
              : isScanStale
                ? 'STALE'
                : 'VERIFIED',
        value:
          item.kind === 'vercel_project'
            ? 'N/A'
            : `webhooks=${dep.webhooksCount ?? 'UNKNOWN'}, workflows=${dep.workflowsCount ?? 'UNKNOWN'}`,
        detailVi:
          item.kind === 'vercel_project'
            ? 'Chỉ áp dụng cho GitHub repository.'
            : dep.webhooksCount === null
              ? 'Chưa có dữ liệu webhooks/workflows sống — KHÔNG coi là 0.'
              : 'Đã đọc số lượng trực tiếp.',
      },
      {
        key: 'cron_jobs',
        labelVi: 'Vercel Cron Jobs',
        state:
          item.kind === 'github_repo'
            ? 'NOT_APPLICABLE'
            : dep.cronJobsCount === null
              ? 'UNKNOWN'
              : isScanStale
                ? 'STALE'
                : 'VERIFIED',
        value: item.kind === 'github_repo' ? 'N/A' : String(dep.cronJobsCount ?? 'UNKNOWN'),
        detailVi:
          item.kind === 'github_repo'
            ? 'Chỉ áp dụng cho Vercel project.'
            : dep.cronJobsCount === null
              ? 'Chưa xác minh cron jobs — KHÔNG coi là 0.'
              : 'Đã xác minh cron jobs.',
      },
      {
        key: 'database_dependency',
        labelVi: 'Phụ thuộc Database (Supabase / Neon / Firebase)',
        state:
          dep.hasDatabaseDependency === 'unknown'
            ? 'UNKNOWN'
            : isScanStale
              ? 'STALE'
              : 'VERIFIED',
        value:
          dep.hasDatabaseDependency === 'unknown'
            ? 'UNKNOWN'
            : dep.hasDatabaseDependency
              ? 'CÓ PHỤ THUỘC'
              : 'Không phát hiện',
        detailVi:
          dep.hasDatabaseDependency === 'unknown'
            ? 'Chưa đủ bằng chứng DB — bị chặn hành động.'
            : dep.hasDatabaseDependency
              ? 'Có liên kết cơ sở dữ liệu — bảo vệ nghiêm ngặt.'
              : 'Không thấy phụ thuộc DB trong hồ sơ và scan.',
      },
      {
        key: 'archive_protection',
        labelVi: 'Quy tắc bảo vệ hệ thống',
        state: 'VERIFIED',
        value: item.classification,
        detailVi: item.reasonVi,
      },
    ];

    const blockingReasonsVi: string[] = [];
    if (!item.canDelete) {
      blockingReasonsVi.push(item.blockedReasonVi || 'Tài nguyên được bảo vệ hoặc chưa đủ bằng chứng.');
    }
    for (const d of dims) {
      bump(d.state);
      if (d.state === 'UNKNOWN') blockingReasonsVi.push(`Chiều "${d.labelVi}" đang UNKNOWN.`);
      if (d.state === 'STALE') blockingReasonsVi.push(`Chiều "${d.labelVi}" đang STALE (cần quét lại live).`);
    }

    return {
      resourceId: item.id,
      exactId: item.exactId,
      name: item.name,
      kind: item.kind,
      classification: item.classification,
      checkedAt: nowDate.toISOString(),
      dimensions: dims,
      canProceedSafeAction: item.canDelete && blockingReasonsVi.length === 0,
      blockingReasonsVi: [...new Set(blockingReasonsVi)],
      evidenceFingerprint: item.evidenceFingerprint,
    };
  });

  return {
    scanId: params.scan.scanId,
    schemaVersion: V382_VERSION,
    deepScannedAt: nowDate.toISOString(),
    readOnly: true,
    requestedIds,
    items,
    summary: { verifiedCount, inferredCount, unknownCount, staleCount, notApplicableCount },
  };
}

/**
 * V3.8.2.1 Dry-Run Preview Engine (always read-only, default ON).
 * Never invents cost savings; returns null when provider billing API is unavailable.
 */
export function buildDryRunPreview(params: {
  scan: CleanupScanReport;
  resourceIds: string[];
  actionOverrides?: Record<string, CleanupActionType>;
  now?: Date;
}): CleanupDryRunPreview {
  const byId = new Map(params.scan.items.map((item) => [item.id, item]));
  const uniqueIds = [...new Set(params.resourceIds.map((x) => String(x || '').trim()).filter(Boolean))];
  const items: CleanupDryRunPreviewItem[] = [];
  const blockedIds: string[] = [];

  for (const id of uniqueIds) {
    const item = byId.get(id);
    if (!item) {
      blockedIds.push(id);
      continue;
    }
    const requested = params.actionOverrides?.[id] || item.recommendedAction;
    const isDelete = requested === 'delete_repo' || requested === 'delete_vercel';
    const isProtected =
      item.classification === 'ACTIVE_PROTECTED' ||
      item.classification === 'SHARED_PROTECTED' ||
      item.classification === 'PRO_PROTECTED';
    const missingConditionsVi: string[] = [];

    if (isProtected) missingConditionsVi.push(`Tài nguyên thuộc nhóm bảo vệ (${item.classification}).`);
    if (isDelete) missingConditionsVi.push('Hành động Delete bị vô hiệu hóa trong V3.8.2.1.');
    if (!item.dependencyEvidence.evidenceComplete) {
      missingConditionsVi.push(...item.dependencyEvidence.missingEvidenceReasons);
    }
    if (!item.canDelete && requested !== 'unarchive_repo') {
      missingConditionsVi.push(item.blockedReasonVi || 'Không đủ điều kiện hành động.');
    }

    const eligible = !isProtected && !isDelete && missingConditionsVi.length === 0;
    if (!eligible) blockedIds.push(id);

    const expectedImpactVi =
      requested === 'archive_repo'
        ? 'Chuyển repository sang trạng thái chỉ đọc (Archived). Mã nguồn và lịch sử Git vẫn được giữ nguyên.'
        : requested === 'unarchive_repo'
          ? 'Mở khóa lại repository (Unarchive) về trạng thái có thể ghi.'
          : requested === 'pause_vercel'
            ? 'Tạm dừng project Vercel (nếu API hỗ trợ); nếu gói/API không hỗ trợ sẽ trả hướng dẫn thủ công, KHÔNG xóa.'
            : requested === 'resume_vercel'
              ? 'Khôi phục hoạt động project Vercel (nếu API hỗ trợ); nếu không hỗ trợ sẽ trả hướng dẫn thủ công.'
              : isDelete
                ? 'Bị chặn: không thực thi Delete trong V3.8.2.1.'
                : 'Giữ nguyên hiện trạng (chỉ đọc).';

    const rollbackPlanVi =
      requested === 'archive_repo'
        ? 'Chạy Unarchive (PATCH { archived: false }) trên GitHub.'
        : requested === 'unarchive_repo'
          ? 'Chạy Archive lại (PATCH { archived: true }) trên GitHub.'
          : requested === 'pause_vercel'
            ? 'Bấm Unpause / Resume trong Vercel Dashboard hoặc gọi Resume API.'
            : 'Không cần hoàn tác (không thay đổi).';

    items.push({
      resourceId: item.id,
      exactId: item.exactId,
      name: item.name,
      kind: item.kind,
      classification: item.classification,
      plannedAction: requested,
      riskLevel: item.riskLevel,
      dependencies: {
        matchedProjectCodes: item.matchedProjectCodes,
        domains: item.dependencyEvidence.domains,
        aliases: item.dependencyEvidence.aliases,
        webhooksCount: item.dependencyEvidence.webhooksCount,
        workflowsCount: item.dependencyEvidence.workflowsCount,
        cronJobsCount: item.dependencyEvidence.cronJobsCount,
        hasDatabaseDependency: item.dependencyEvidence.hasDatabaseDependency,
      },
      evidenceSummary: item.dependencyEvidence.evidenceComplete
        ? `Đầy đủ bằng chứng (fingerprint: ${item.evidenceFingerprint})`
        : `Thiếu bằng chứng (${item.dependencyEvidence.missingEvidenceReasons.length} mục)`,
      expectedImpactVi,
      backupPlanVi: item.backupPlanVi,
      rollbackPlanVi,
      missingConditionsVi,
      actualMonthlyCostUsd: null,
      eligibleForApproval: eligible,
      evidenceFingerprint: item.evidenceFingerprint,
    });
  }

  return {
    previewId: makeCleanupId('clndry'),
    schemaVersion: V382_VERSION,
    generatedAt: (params.now || new Date()).toISOString(),
    dryRun: true,
    sourceScanId: params.scan.scanId,
    items,
    blockedIds,
    deleteDisabledNoteVi: 'Delete bị tắt hoàn toàn trong V3.8.2.1 — chỉ hỗ trợ Archive/Unarchive GitHub & Pause/Resume Vercel an toàn.',
    costNoteVi: 'Chi phí thực tế để null khi nhà cung cấp chưa trả billing API — tuyệt đối không bịa số tiền tiết kiệm.',
  };
}

function sanitizeExportString(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/apikey[=:]\s*[^\s&]+/gi, 'apikey=[REDACTED]')
    .replace(/postgres(ql)?:\/\/[^/\s]+:[^@\s]+@/gi, 'postgresql://[REDACTED]@')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
    .replace(/\b(gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{16,}|vcp_[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,})\b/g, '[REDACTED_TOKEN]');
}

function stripSecretsDeep(value: unknown): unknown {
  if (typeof value === 'string') return sanitizeExportString(value);
  if (Array.isArray(value)) return value.map(stripSecretsDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/(token|secret|password|api_?key|authorization|cookie|connection_?string|database_?url)/i.test(k)) {
        continue;
      }
      out[k] = stripSecretsDeep(v);
    }
    return out;
  }
  return value;
}

/**
 * V3.8.2.1 Export Hotfix: builds clean, secret-stripped JSON or CSV exports across all 6 scopes.
 */
export function formatCleanupExportPayload(params: {
  scope: CleanupExportScope;
  format: 'json' | 'csv';
  report: CleanupScanReport;
  filteredIds?: string[];
  selectedIds?: string[];
  dryRunPreview?: CleanupDryRunPreview | null;
  proposals?: CleanupApprovalProposal[];
  logs?: CleanupAuditLogEntry[];
}): { filename: string; contentType: string; body: string } {
  const { scope, format, report } = params;
  const proposals = params.proposals || [];
  const logs = params.logs || [];

  const approvalStatusByResource = new Map<string, string>();
  for (const prop of proposals) {
    for (const rid of prop.resourceIds) {
      if (!approvalStatusByResource.has(rid)) {
        approvalStatusByResource.set(rid, `${prop.status} (${prop.id})`);
      }
    }
  }

  let itemsToExport = report.items;
  if (scope === 'filtered' && Array.isArray(params.filteredIds)) {
    const set = new Set(params.filteredIds);
    itemsToExport = report.items.filter((i) => set.has(i.id));
  } else if (scope === 'selected' && Array.isArray(params.selectedIds)) {
    const set = new Set(params.selectedIds);
    itemsToExport = report.items.filter((i) => set.has(i.id));
  } else if (scope === 'unknown_evidence') {
    itemsToExport = report.items.filter(
      (i) => i.classification === 'UNKNOWN_BLOCKED' || !i.dependencyEvidence.evidenceComplete
    );
  }

  const baseName = `tth-cleanup-${scope}-v${V382_VERSION}-${report.scanId}`;

  if (scope === 'logs') {
    if (format === 'csv') {
      const headers = ['id', 'at', 'actor', 'role', 'action', 'dryRun', 'targetIds', 'resultSummary', 'postCheckStatus'];
      const rows = logs.map((l) =>
        [l.id, l.at, l.actor, l.role, l.action, l.dryRun, l.targetIds.join('; '), l.resultSummary, l.postCheckStatus || '']
          .map(csvEscapeCell)
          .join(',')
      );
      return {
        filename: `${baseName}.csv`,
        contentType: 'text/csv; charset=utf-8',
        body: [headers.map(csvEscapeCell).join(','), ...rows].join('\n'),
      };
    }
    return {
      filename: `${baseName}.json`,
      contentType: 'application/json; charset=utf-8',
      body: JSON.stringify(
        stripSecretsDeep({
          version: V382_VERSION,
          scope,
          scannedAt: report.scannedAt,
          source: report.source,
          proposals,
          logs,
        }),
        null,
        2
      ),
    };
  }

  if (scope === 'dry_run') {
    const preview = params.dryRunPreview || buildDryRunPreview({
      scan: report,
      resourceIds: params.selectedIds && params.selectedIds.length > 0 ? params.selectedIds : itemsToExport.map((i) => i.id),
    });
    if (format === 'csv') {
      const headers = ['version', 'scannedAt', 'source', 'resourceId', 'provider', 'projectMapping', 'classification', 'action', 'risk', 'eligibleForApproval', 'expectedImpactVi', 'backupPlanVi', 'rollbackPlanVi', 'missingConditionsVi'];
      const rows = preview.items.map((it) =>
        [
          V382_VERSION,
          report.scannedAt,
          report.source,
          it.resourceId,
          it.kind,
          it.dependencies.matchedProjectCodes.join('; '),
          it.classification,
          it.plannedAction,
          it.riskLevel,
          it.eligibleForApproval,
          it.expectedImpactVi,
          it.backupPlanVi,
          it.rollbackPlanVi,
          it.missingConditionsVi.join('; '),
        ]
          .map(csvEscapeCell)
          .join(',')
      );
      return {
        filename: `${baseName}.csv`,
        contentType: 'text/csv; charset=utf-8',
        body: [headers.map(csvEscapeCell).join(','), ...rows].join('\n'),
      };
    }
    return {
      filename: `${baseName}.json`,
      contentType: 'application/json; charset=utf-8',
      body: JSON.stringify(
        stripSecretsDeep({
          version: V382_VERSION,
          scope,
          scannedAt: report.scannedAt,
          source: report.source,
          dryRunPreview: preview,
        }),
        null,
        2
      ),
    };
  }

  const normalizedRows = itemsToExport.map((item) => ({
    version: V382_VERSION,
    scannedAt: report.scannedAt,
    source: report.source,
    resourceId: item.id,
    exactId: item.exactId,
    name: item.name,
    provider: item.kind === 'github_repo' ? 'github' : 'vercel',
    projectMapping: item.matchedProjectCodes,
    classification: item.classification,
    dependencies: {
      domains: item.dependencyEvidence.domains,
      aliases: item.dependencyEvidence.aliases,
      webhooksCount: item.dependencyEvidence.webhooksCount,
      workflowsCount: item.dependencyEvidence.workflowsCount,
      cronJobsCount: item.dependencyEvidence.cronJobsCount,
      hasDatabaseDependency: item.dependencyEvidence.hasDatabaseDependency,
      evidenceComplete: item.dependencyEvidence.evidenceComplete,
    },
    risk: item.riskLevel,
    action: item.recommendedAction,
    approvalStatus: approvalStatusByResource.get(item.id) || 'none',
    reasonVi: item.reasonVi,
    backupPlanVi: item.backupPlanVi,
    blockedReasonVi: item.blockedReasonVi || '',
    evidenceFingerprint: item.evidenceFingerprint,
  }));

  if (format === 'csv') {
    const headers = [
      'version',
      'scannedAt',
      'source',
      'resourceId',
      'exactId',
      'name',
      'provider',
      'projectMapping',
      'classification',
      'domains',
      'webhooksCount',
      'workflowsCount',
      'cronJobsCount',
      'hasDatabaseDependency',
      'evidenceComplete',
      'risk',
      'action',
      'approvalStatus',
      'reasonVi',
      'backupPlanVi',
      'blockedReasonVi',
      'evidenceFingerprint',
    ];
    const rows = normalizedRows.map((r) =>
      [
        r.version,
        r.scannedAt,
        r.source,
        r.resourceId,
        r.exactId,
        r.name,
        r.provider,
        r.projectMapping.join('; '),
        r.classification,
        r.dependencies.domains.join('; '),
        r.dependencies.webhooksCount ?? 'UNKNOWN',
        r.dependencies.workflowsCount ?? 'UNKNOWN',
        r.dependencies.cronJobsCount ?? 'UNKNOWN',
        r.dependencies.hasDatabaseDependency,
        r.dependencies.evidenceComplete,
        r.risk,
        r.action,
        r.approvalStatus,
        r.reasonVi,
        r.backupPlanVi,
        r.blockedReasonVi,
        r.evidenceFingerprint,
      ]
        .map(csvEscapeCell)
        .join(',')
    );
    return {
      filename: `${baseName}.csv`,
      contentType: 'text/csv; charset=utf-8',
      body: [headers.map(csvEscapeCell).join(','), ...rows].join('\n'),
    };
  }

  return {
    filename: `${baseName}.json`,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(
      stripSecretsDeep({
        version: V382_VERSION,
        scope,
        scannedAt: report.scannedAt,
        source: report.source,
        totalExported: normalizedRows.length,
        items: normalizedRows,
      }),
      null,
      2
    ),
  };
}

export function createCleanupLogEntry(params: {
  actor: string;
  role: RoleId;
  action: CleanupAuditLogEntry['action'];
  dryRun: boolean;
  targetIds: string[];
  resultSummary: string;
  postCheckStatus?: CleanupAuditLogEntry['postCheckStatus'];
  warnings?: string[];
}): CleanupAuditLogEntry {
  return {
    id: makeCleanupId('clnlog'),
    at: new Date().toISOString(),
    actor: params.actor,
    role: params.role,
    action: params.action,
    dryRun: params.dryRun,
    targetIds: params.targetIds,
    resultSummary: redactErrorMessage(params.resultSummary).slice(0, 400),
    postCheckStatus: params.postCheckStatus ?? null,
    warnings: (params.warnings || []).map((w) => redactErrorMessage(w).slice(0, 200)),
  };
}

export async function checkMainWebsiteHealth(
  url = 'https://tth-v1.vercel.app/',
  fetcher: typeof fetch = fetch
): Promise<'healthy' | 'warning' | 'skipped'> {
  if (!url || !/^https:\/\//i.test(url)) return 'skipped';
  try {
    const res = await fetcher(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(5_000) });
    return res.ok ? 'healthy' : 'warning';
  } catch {
    return 'warning';
  }
}

/**
 * V3.8.3 Reconciliation: compares reference inventory (198) vs live GitHub/Vercel scan (e.g. 178)
 * and surfaces exact audit status for TIM016 (NESTRA Pro), TIM018 (NTRIP Pro), TIM026 (iMix), and TIM038 (DOCMAC).
 */
export function buildInventoryReconciliation(
  store: HubStore,
  scan: CleanupScanReport | null,
  options?: { referenceReportedInventoryCount?: number; now?: Date }
): InventoryReconciliationSummary {
  const nonDeleted = (store.projects || []).filter((p) => !p.isDeleted);
  const activeCount = nonDeleted.filter(isActiveOrConsolidatedClass).length;
  const refCount = options?.referenceReportedInventoryCount ?? REFERENCE_REPORTED_INVENTORY_COUNT;
  const liveCount = scan ? scan.totalResources : null;
  const liveGh = scan ? scan.paginationSummary.githubCount : null;
  const liveVc = scan ? scan.paginationSummary.vercelCount : null;
  const delta = liveCount !== null ? refCount - liveCount : null;
  const proExactIds = [...getProtectedProExactResourceIds(store)];
  const unknownCount = scan ? scan.countsByClass.UNKNOWN_BLOCKED : 0;

  const targetCodes = ['TIM016', 'TIM018', 'TIM026', 'TIM038'];
  const keyAudits: InventoryReconciliationItem[] = [];
  for (const code of targetCodes) {
    const p = nonDeleted.find((x) => x.code === code) || nonDeleted.find((x) => /docmac/i.test(x.name) && code === 'TIM038');
    if (!p) continue;
    const gh = p.resources?.github;
    const vc = p.resources?.vercel;
    const isPro = isProPreservedProject(p);
    let protectionStatus: InventoryReconciliationItem['protectionStatus'] = 'REVIEW_REQUIRED';
    let noteVi = 'Cần kiểm tra vai trò và mã nguồn thực tế trước khi kết luận.';

    if (isPro) {
      protectionStatus = 'PRO_PROTECTED_EXACT';
      noteVi = gh?.githubRepoId || vc?.vercelProjectId
        ? 'Bảo toàn độc lập bằng exact resource ID — không gộp vào bản tiêu dùng, không xóa.'
        : 'Đã đánh dấu bảo toàn độc lập (PRO_PROTECTED); sẽ tự động khóa exact ID ngay khi mapping GitHub/Vercel hoàn tất.';
    } else if (p.code === 'TIM026') {
      protectionStatus = 'NEEDS_VERIFICATION';
      noteVi = gh?.repoFullName
        ? `Đang liên kết ${gh.repoFullName}; cần xác minh bằng chứng trực tiếp trước khi chốt.`
        : 'iMix (TIM026) đang chờ xác minh liên kết repository Kairo-V1 — tuyệt đối không tự gán theo tên.';
    } else if (/docmac/i.test(p.name) || p.code === 'TIM038') {
      protectionStatus = 'REVIEW_REQUIRED';
      noteVi = 'DOCMAC (TIM038) ở trạng thái NEEDS_REVIEW — chưa tự kết nối hoặc đánh dấu mồ côi khi chưa có bằng chứng DOCMAC-V1.';
    } else if (isActiveOrConsolidatedClass(p)) {
      protectionStatus = 'ACTIVE_PROTECTED';
      noteVi = 'Dự án đang hoạt động chính thức — luôn bảo vệ.';
    }

    keyAudits.push({
      code: p.code,
      name: p.name,
      status: p.status,
      registryClass: getProjectRegistryClass(p) || 'unclassified',
      linkedGithub: gh?.repoFullName || null,
      linkedGithubId: gh?.githubRepoId ? String(gh.githubRepoId) : null,
      linkedVercel: vc?.projectName || null,
      linkedVercelId: vc?.vercelProjectId || null,
      protectionStatus,
      noteVi,
    });
  }

  const explanationVi =
    delta === null
      ? `Chưa có bản quét trực tiếp GitHub/Vercel trong phiên hiện tại. Số tham chiếu kho: ${refCount} mục; dịch vụ cấu hình trong Hub: ${(store.services || []).length}.`
      : delta === 0
        ? `Khớp hoàn toàn: ${liveCount}/${refCount} tài nguyên GitHub (${liveGh}) + Vercel (${liveVc}).`
        : `Chênh lệch ${delta > 0 ? '+' : ''}${delta} mục giữa kho tham chiếu (${refCount}) và báo cáo quét trực tiếp GitHub (${liveGh}) + Vercel (${liveVc}) = ${liveCount}. Chênh lệch thường đến từ dịch vụ ngoài GitHub/Vercel (database, payment, AI, DNS, Drive), repo thiếu quyền đọc, hoặc dự án lưu trữ/chờ xác minh (TIM026 iMix, TIM038 DOCMAC).`;

  return {
    schemaVersion: V382_VERSION,
    generatedAt: (options?.now || new Date()).toISOString(),
    canonicalProjectCount: nonDeleted.length,
    activeProjectCount: activeCount,
    servicesInventoryCount: (store.services || []).length,
    referenceReportedInventoryCount: refCount,
    liveScanCount: liveCount,
    liveGithubCount: liveGh,
    liveVercelCount: liveVc,
    deltaInventoryVsLive: delta,
    explanationVi,
    unknownEvidenceCount: unknownCount,
    proProtectedExactIds: proExactIds,
    keyAudits,
  };
}

/**
 * V3.8.3 Batched, rate-limited Deep Scan Queue (read-only, persistent progress, zero manual per-item clicks).
 */
export function createDeepScanQueue(params: {
  scan: CleanupScanReport;
  resourceIds?: string[];
  batchSize?: number;
  rateLimitDelayMs?: number;
  maxRequestsPerMinute?: number;
  actor: string;
  now?: Date;
}): DeepScanQueueState {
  const nowIso = (params.now || new Date()).toISOString();
  const requested = Array.isArray(params.resourceIds) && params.resourceIds.length > 0
    ? new Set(params.resourceIds)
    : null;
  const ids = params.scan.items
    .filter((i) => !requested || requested.has(i.id))
    .map((i) => i.id);
  const batchSize = Math.max(1, Math.min(50, Math.floor(params.batchSize || 10)));
  const rateLimitDelayMs = Math.max(0, Math.min(10_000, Math.floor(params.rateLimitDelayMs ?? 300)));
  const maxRequestsPerMinute = Math.max(5, Math.min(120, Math.floor(params.maxRequestsPerMinute || 30)));

  const batches: DeepScanQueueBatch[] = [];
  for (let i = 0; i < ids.length; i += batchSize) {
    batches.push({
      batchIndex: batches.length,
      resourceIds: ids.slice(i, i + batchSize),
      status: 'pending',
      processedAt: null,
      error: null,
    });
  }

  return {
    queueId: makeCleanupId('dsq'),
    schemaVersion: V382_VERSION,
    sourceScanId: params.scan.scanId,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: params.actor,
    status: batches.length === 0 ? 'completed' : 'idle',
    batchSize,
    rateLimitDelayMs,
    maxRequestsPerMinute,
    totalResources: ids.length,
    processedCount: 0,
    progressPct: batches.length === 0 ? 100 : 0,
    currentBatchIndex: 0,
    batches,
    results: [],
    lastError: null,
  };
}

export function processNextDeepScanBatch(params: {
  queue: DeepScanQueueState;
  scan: CleanupScanReport;
  now?: Date;
}): { queue: DeepScanQueueState; processedBatch: DeepScanQueueBatch | null; batchItems: CleanupDeepScanItem[] } {
  const nowDate = params.now || new Date();
  const nowIso = nowDate.toISOString();

  if (params.queue.status === 'paused' || params.queue.status === 'completed') {
    return { queue: params.queue, processedBatch: null, batchItems: [] };
  }

  const nextBatch = params.queue.batches.find((b) => b.status === 'pending');
  if (!nextBatch) {
    return {
      queue: {
        ...params.queue,
        status: 'completed',
        progressPct: 100,
        updatedAt: nowIso,
      },
      processedBatch: null,
      batchItems: [],
    };
  }

  const deepRes = runDeepEvidenceScan({
    scan: params.scan,
    resourceIds: nextBatch.resourceIds,
    now: nowDate,
  });

  const updatedBatch: DeepScanQueueBatch = {
    ...nextBatch,
    status: 'completed',
    processedAt: nowIso,
    error: null,
  };

  const updatedBatches = params.queue.batches.map((b) =>
    b.batchIndex === nextBatch.batchIndex ? updatedBatch : b
  );
  const existingById = new Map(params.queue.results.map((r) => [r.resourceId, r]));
  for (const item of deepRes.items) {
    existingById.set(item.resourceId, item);
  }
  const mergedResults = [...existingById.values()];
  const processedCount = mergedResults.length;
  const hasMore = updatedBatches.some((b) => b.status === 'pending');
  const progressPct = params.queue.totalResources > 0
    ? Math.min(100, Math.round((processedCount / params.queue.totalResources) * 100))
    : 100;

  return {
    queue: {
      ...params.queue,
      status: hasMore ? 'running' : 'completed',
      updatedAt: nowIso,
      processedCount,
      progressPct,
      currentBatchIndex: nextBatch.batchIndex + (hasMore ? 1 : 0),
      batches: updatedBatches,
      results: mergedResults,
      lastError: null,
    },
    processedBatch: updatedBatch,
    batchItems: deepRes.items,
  };
}

export function controlDeepScanQueue(params: {
  queue: DeepScanQueueState;
  action: 'pause' | 'resume' | 'reset';
  now?: Date;
}): DeepScanQueueState {
  const nowIso = (params.now || new Date()).toISOString();
  if (params.action === 'pause') {
    return {
      ...params.queue,
      status: params.queue.status === 'completed' ? 'completed' : 'paused',
      updatedAt: nowIso,
    };
  }
  if (params.action === 'resume') {
    const hasMore = params.queue.batches.some((b) => b.status === 'pending');
    return {
      ...params.queue,
      status: hasMore ? 'running' : 'completed',
      updatedAt: nowIso,
    };
  }
  return {
    ...params.queue,
    status: params.queue.batches.length === 0 ? 'completed' : 'idle',
    processedCount: 0,
    progressPct: params.queue.batches.length === 0 ? 100 : 0,
    currentBatchIndex: 0,
    updatedAt: nowIso,
    batches: params.queue.batches.map((b) => ({ ...b, status: 'pending', processedAt: null, error: null })),
    results: [],
    lastError: null,
  };
}

