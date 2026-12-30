/**
 * TIM TECH HUB V3.8.2 — Resource Cleanup Center & Cost Control Engine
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
  CleanupDependencyEvidence,
  CleanupResourceItem,
  CleanupRiskLevel,
  CleanupScanReport,
  HubStore,
  Project,
  RoleId,
} from './src/types.ts';
import { redactErrorMessage } from './storage.ts';

export const V382_VERSION = '3.8.2';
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

function isExplicitTestName(name: string): boolean {
  return /(^|[-_/])(test|sandbox|tmp|temp|scratch|playground|experiment|demo-old|bak|backup-old)($|[-_/])/i.test(
    name
  );
}

function isProPreservedProject(project: Project): boolean {
  return project.code === 'TIM016' || project.code === 'TIM018';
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
}): CleanupResourceItem {
  const { kind, exactId, name, ownerOrTeam, url, matchedProjects, duplicateGroupSize, dep, checkedAtIso } = params;
  const id = `${kind === 'github_repo' ? 'gh' : 'vc'}:${exactId}`;
  const matchedCodes = [...new Set(matchedProjects.map((p) => p.code))].sort();
  const hasProPreserved = matchedProjects.some(isProPreservedProject) || dep.proPreservedFlag;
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

  let classification: CleanupClassification;
  let recommendedAction: CleanupActionType;
  let riskLevel: CleanupRiskLevel;
  let reasonVi: string;
  let backupPlanVi: string;
  let canDelete = false;
  let blockedReasonVi: string | null = null;

  // 1. Absolute protection: TTH-V1 core, Pro preservation (TIM016/TIM018), Active projects, Vercel custom domain
  if (isHubCore) {
    classification = 'ACTIVE_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = 'Tài nguyên lõi của TIM TECH HUB (TIM001 / TTH-V1) — được bảo vệ tuyệt đối.';
    backupPlanVi = 'Không áp dụng (luôn bảo vệ).';
    blockedReasonVi = 'Chặn xóa tài nguyên lõi hệ thống.';
  } else if (hasProPreserved) {
    classification = 'SHARED_PROTECTED';
    recommendedAction = 'none_protected';
    riskLevel = 'critical';
    reasonVi = 'Bảo toàn độc lập phiên bản Pro (TIM016 NESTRA Pro / TIM018 NTRIP Pro) theo quyết định hiện hữu.';
    backupPlanVi = 'Không áp dụng (giữ độc lập, không gộp, không xóa).';
    blockedReasonVi = 'Chặn xóa tài nguyên Pro được bảo toàn.';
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
  else if (!dep.evidenceComplete) {
    classification = 'UNKNOWN_BLOCKED';
    recommendedAction = 'review_manual';
    riskLevel = 'high';
    const missing = dep.missingEvidenceReasons.join('; ') || 'Thiếu quyền hoặc bằng chứng phụ thuộc trực tiếp.';
    reasonVi = `Thiếu bằng chứng phụ thuộc để kết luận an toàn: ${missing}`;
    backupPlanVi = 'Cấp quyền read-only đầy đủ và quét lại trước khi đánh giá.';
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
    dep,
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
    dependencyEvidence: dep,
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
        summaryVi: 'Database chính của TIM TECH HUB — KHÔNG xóa trong V3.8.2.',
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
        summaryVi: 'Bảo vệ hoàn toàn — KHÔNG xóa Firebase/GCP trong V3.8.2.',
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
      })
    );
  }

  const countsByClass: Record<CleanupClassification, number> = {
    ACTIVE_PROTECTED: 0,
    SHARED_PROTECTED: 0,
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
    databaseDeletionBlockedNoteVi: 'Supabase, Neon và Firebase bị khóa xóa hoàn toàn trong V3.8.2.',
  };
}

export function createCleanupProposal(params: {
  scan: CleanupScanReport;
  resourceIds: string[];
  actionOverrides?: Record<string, CleanupActionType>;
  reasonVi: string;
  actor: string;
  role: RoleId;
}): { ok: true; proposal: CleanupApprovalProposal } | { ok: false; error: string; blockedIds?: string[] } {
  const uniqueIds = [...new Set(params.resourceIds.map((x) => String(x || '').trim()).filter(Boolean))];
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Vui lòng chọn ít nhất một tài nguyên bằng ID chính xác.' };
  }

  // Strictly block any database provider resource IDs
  const dbBlocked = uniqueIds.filter((id) => /^(sb:|supabase:|neon:|fb:|firebase:|db:)/i.test(id));
  if (dbBlocked.length > 0) {
    return {
      ok: false,
      error: 'KHÔNG được phép đề xuất xóa Supabase, Neon hoặc Firebase trong V3.8.2.',
      blockedIds: dbBlocked,
    };
  }

  const byId = new Map(params.scan.items.map((item) => [item.id, item]));
  const blockedIds: string[] = [];
  const actionByResourceId: Record<string, CleanupActionType> = {};
  const fingerprintByResourceId: Record<string, string> = {};

  for (const id of uniqueIds) {
    const item = byId.get(id);
    if (!item || !item.canDelete) {
      blockedIds.push(id);
      continue;
    }
    const desiredAction = params.actionOverrides?.[id] || item.recommendedAction;
    if (desiredAction === 'none_protected' || desiredAction === 'review_manual') {
      blockedIds.push(id);
      continue;
    }
    actionByResourceId[id] = desiredAction;
    fingerprintByResourceId[id] = item.evidenceFingerprint;
  }

  if (blockedIds.length > 0) {
    return {
      ok: false,
      error: `Bị chặn: các tài nguyên sau được bảo vệ, thiếu bằng chứng (UNKNOWN_BLOCKED) hoặc không tìm thấy trong lần quét hiện tại: ${blockedIds.join(', ')}.`,
      blockedIds,
    };
  }

  return {
    ok: true,
    proposal: {
      id: makeCleanupId('clnprop'),
      scanId: params.scan.scanId,
      createdAt: new Date().toISOString(),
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
      rejectedReason: null,
      executedAt: null,
      executionSummary: null,
      postCheckStatus: null,
    },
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
