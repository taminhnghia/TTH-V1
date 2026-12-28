import { redactSecrets, validatePublicHttpsTarget } from './security.ts';
import { readWorkspacePackageEvidence, syncProjectServicesFromResources } from './ecosystemEngine.ts';
import type {
  HubStore,
  Project,
  ProjectResourceConfig,
  ProjectResourceLinkState,
  SmartMappingCandidate,
  SmartMappingOption,
} from './src/types.ts';

export const TIM001_CANONICAL_RESOURCES = {
  code: 'TIM001',
  name: 'TIM TECH HUB',
  githubRepo: 'taminhnghia/TTH-V1',
  githubBranch: 'main',
  vercelProject: 'tth-v1',
  vercelTeamId: 'team_Skt6pTIWrN1ZEXc7ebtyx3vE',
  productionUrl: 'https://tth-v1.vercel.app/',
  domain: 'tth-v1.vercel.app',
  supabaseProjectRef: 'wgtlknioxjpnbbtehaoq',
  supabaseUrl: 'https://wgtlknioxjpnbbtehaoq.supabase.co',
  aiProvider: 'gemini' as const,
  verifiedModelHint: 'gemini-3.5-flash-lite',
};

export const TIM005_CANONICAL_RESOURCES = {
  code: 'TIM005',
  name: 'NEXO ONE',
  githubRepo: 'taminhnghia/NEXOONE-ASIA',
  githubBranch: 'main',
  vercelProject: 'nexoone-asia',
  productionUrl: 'https://nexoone.asia/',
  domain: 'nexoone.asia',
  databaseProvider: 'firebase_firestore' as const,
};

/**
 * Candidate repositories for Owner review during Discovery/Batch Setup.
 * NOT hardcoded as verified — must be matched against live inventory or Owner confirmation!
 */
export const KNOWN_ECOSYSTEM_REPO_CANDIDATES: Record<string, { repoCandidate: string; domainHint?: string; note: string }> = {
  TIM003: { repoCandidate: 'taminhnghia/VinaOffice', note: 'Cần đối chiếu inventory trước khi xác nhận.' },
  TIM006: { repoCandidate: 'taminhnghia/BIZBOX', note: 'Cần đối chiếu inventory trước khi xác nhận.' },
  TIM009: { repoCandidate: 'taminhnghia/ROAR-Coffee-V3', note: 'Kiểm tra ROAR-Coffee-V3 và các repository ROAR hiện hữu.' },
  TIM014: { repoCandidate: '', domainHint: 'pure-global-360.vercel.app', note: 'Đối chiếu deployment pure-global-360.vercel.app với repository thực tế.' },
  TIM024: { repoCandidate: 'taminhnghia/SOCIVI', note: 'Cần đối chiếu inventory trước khi xác nhận.' },
};

export function createEmptyResourceConfig(actor = 'system'): ProjectResourceConfig {
  return {
    github: {
      repoFullName: '',
      branch: 'main',
      repositoryId: null,
      status: 'unlinked',
      verifiedAt: null,
      latestCommitSha: null,
      ciStatus: 'unknown',
      lastError: null,
      source: 'manual',
    },
    vercel: {
      projectName: '',
      vercelProjectId: null,
      productionUrl: '',
      domain: '',
      status: 'unlinked',
      verifiedAt: null,
      lastDeploymentStatus: 'unknown',
      lastError: null,
      source: 'manual',
    },
    supabase: {
      projectRef: '',
      url: null,
      status: 'unlinked',
      verifiedAt: null,
      lastError: null,
      source: 'manual',
    },
    gemini: {
      provider: 'none',
      mode: 'not_required',
      model: '',
      status: 'unlinked',
      verifiedAt: null,
      latencyMs: null,
      detectedInSource: false,
      runtimeVerified: false,
      sharedPolicyApproved: false,
      lastError: null,
      source: 'manual',
    },
    database: {
      provider: 'unknown',
      status: 'UNKNOWN',
      authMode: 'unknown',
      note: 'Chưa xác định database provider từ mã nguồn.',
    },
    aiMode: 'not_required',
    updatedAt: new Date().toISOString(),
    updatedBy: actor,
  };
}

export function validateRepoFullName(raw: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!trimmed) return { ok: true, normalized: '' };
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return {
      ok: false,
      normalized: '',
      error: 'Repository phải có định dạng owner/repo (ví dụ: taminhnghia/TTH-V1).',
    };
  }
  const [owner, repo] = trimmed.split('/');
  if (!owner || !repo || owner === '.' || owner === '..' || repo === '.' || repo === '..' || trimmed.includes('..')) {
    return {
      ok: false,
      normalized: '',
      error: 'Tên owner hoặc repository không hợp lệ.',
    };
  }
  return { ok: true, normalized: trimmed };
}

export function validateBranchName(raw: string): string {
  const cleaned = raw.trim().replace(/[^\w./-]/g, '');
  return cleaned.slice(0, 80) || 'main';
}

export function validateVercelProjectName(raw: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { ok: true, normalized: '' };
  if (!/^[a-z0-9][a-z0-9._-]{0,99}$/.test(trimmed)) {
    return {
      ok: false,
      normalized: '',
      error: 'Tên Vercel project chỉ được chứa chữ thường, số, dấu gạch ngang, gạch dưới hoặc dấu chấm.',
    };
  }
  return { ok: true, normalized: trimmed };
}

export function validateSupabaseProjectRef(raw: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim().toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/\.supabase\.co.*$/i, '')
    .replace(/\/+$/, '');
  if (!trimmed) return { ok: true, normalized: '' };
  if (!/^[a-z0-9]{6,40}$/.test(trimmed)) {
    return {
      ok: false,
      normalized: '',
      error: 'Supabase Project Ref không hợp lệ (ví dụ: wgtlknioxjpnbbtehaoq).',
    };
  }
  return { ok: true, normalized: trimmed };
}

export function validateOptionalHttpsUrl(raw: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, normalized: '' };
  const check = validatePublicHttpsTarget(trimmed);
  if (!check.ok) {
    return {
      ok: false,
      normalized: '',
      error: check.reason || 'URL phải là HTTPS công khai hợp lệ.',
    };
  }
  return { ok: true, normalized: check.url ? check.url.toString() : trimmed };
}

export function extractDomainFromUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    return new URL(trimmed).hostname;
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').split('/')[0] || '';
  }
}

export function extractSupabaseRefFromEnvUrl(envUrl?: string | null): string | null {
  const raw = String(envUrl || '').trim();
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    const match = host.match(/^([a-z0-9]+)\.supabase\.co$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/**
 * Keeps legacy flat Project fields synced strictly from the unified project.resources source of truth.
 */
export function syncLegacyFieldsFromResources(project: Project): void {
  if (!project.resources) return;
  project.repository = project.resources.github.repoFullName || '';
  project.deploymentUrl = project.resources.vercel.productionUrl || '';
  project.domain =
    project.resources.vercel.domain || extractDomainFromUrl(project.resources.vercel.productionUrl || '');
}

/**
 * Ensures every project has a unified `resources` object without overwriting Owner-confirmed links.
 * Applies canonical TIM001 target metadata (taminhnghia/TTH-V1) as honestly `linked_unverified`
 * until live verification succeeds. Never deletes legacy TIM-TECH-HUB records.
 */
export function ensureProjectResourceDefaults(store: HubStore): { updatedCount: number } {
  let updatedCount = 0;
  const now = new Date().toISOString();

  for (const project of store.projects) {
    let changed = false;
    if (!project.resources) {
      const cfg = createEmptyResourceConfig('system-migration-v3.3.1');

      // Hydrate from existing verified/suggested repo links first (if not TIM001 stale TIM-TECH-HUB)
      const existingRepoLink = store.projectRepositoryLinks.find(
        (l) => l.projectId === project.id && l.status === 'verified'
      );
      if (existingRepoLink) {
        const repo = store.repositories.find((r) => r.id === existingRepoLink.repositoryId);
        if (repo) {
          cfg.github = {
            repoFullName: repo.fullName,
            branch: repo.defaultBranch || 'main',
            repositoryId: repo.id,
            status: 'verified',
            verifiedAt: existingRepoLink.updatedAt,
            latestCommitSha: repo.latestCommitSha || null,
            ciStatus: repo.buildStatus || 'unknown',
            lastError: null,
            source: 'owner_confirmed',
          };
        }
      } else if (project.repository) {
        const check = validateRepoFullName(project.repository);
        if (check.ok && check.normalized) {
          cfg.github = {
            repoFullName: check.normalized,
            branch: 'main',
            repositoryId: null,
            status: 'linked_unverified',
            verifiedAt: null,
            latestCommitSha: null,
            ciStatus: 'unknown',
            lastError: null,
            source: 'manual',
          };
        }
      }

      // Hydrate Vercel from existing deployment if linked
      const existingDep = store.deployments.find((d) => d.projectId === project.id);
      if (existingDep) {
        cfg.vercel = {
          projectName: existingDep.vercelProjectName,
          vercelProjectId: existingDep.vercelProjectId,
          productionUrl: existingDep.deploymentUrl || project.deploymentUrl || '',
          domain: project.domain || extractDomainFromUrl(existingDep.deploymentUrl || ''),
          status: existingDep.status === 'ready' ? 'linked_unverified' : 'error',
          verifiedAt: null,
          lastDeploymentStatus: existingDep.status === 'not_connected' ? 'unknown' : existingDep.status,
          lastError: null,
          source: existingDep.source === 'vercel_api' ? 'vercel_api' : 'manual',
        };
      } else if (project.deploymentUrl || project.domain) {
        cfg.vercel = {
          projectName: '',
          vercelProjectId: null,
          productionUrl: project.deploymentUrl || '',
          domain: project.domain || extractDomainFromUrl(project.deploymentUrl || ''),
          status: 'linked_unverified',
          verifiedAt: null,
          lastDeploymentStatus: 'unknown',
          lastError: null,
          source: 'manual',
        };
      }

      // TH80: NEVER auto-inherit TIM TECH HUB's system Gemini model onto unrelated projects!
      if (project.code.toUpperCase() !== TIM001_CANONICAL_RESOURCES.code && project.services.includes('gemini')) {
        cfg.gemini = {
          provider: 'gemini',
          mode: 'detected_in_source',
          model: '',
          status: 'linked_unverified',
          verifiedAt: null,
          latencyMs: null,
          detectedInSource: false,
          runtimeVerified: false,
          sharedPolicyApproved: false,
          lastError: null,
          source: 'manual',
        };
        cfg.aiMode = 'detected_in_source';
      }

      project.resources = cfg;
      changed = true;
    }

    // Ensure canonical Owner-confirmed targets for TIM001 (fix stale TIM-TECH-HUB link safely!)
    if (project.code.toUpperCase() === TIM001_CANONICAL_RESOURCES.code && !project.isDeleted) {
      const r = project.resources;
      const staleGh =
        !r.github.repoFullName || /\/tim-tech-hub$/i.test(r.github.repoFullName);
      if (staleGh) {
        r.github = {
          ...r.github,
          repoFullName: TIM001_CANONICAL_RESOURCES.githubRepo,
          branch: TIM001_CANONICAL_RESOURCES.githubBranch,
          repositoryId:
            store.repositories.find(
              (repo) => repo.fullName.toLowerCase() === TIM001_CANONICAL_RESOURCES.githubRepo.toLowerCase()
            )?.id || null,
          status: 'linked_unverified',
          verifiedAt: null,
          lastError: null,
          source: 'owner_confirmed',
        };
        changed = true;
      }
      if (!r.vercel.projectName || !r.vercel.productionUrl || !r.vercel.teamId) {
        r.vercel = {
          ...r.vercel,
          projectName: r.vercel.projectName || TIM001_CANONICAL_RESOURCES.vercelProject,
          teamId: r.vercel.teamId || TIM001_CANONICAL_RESOURCES.vercelTeamId,
          productionUrl: r.vercel.productionUrl || TIM001_CANONICAL_RESOURCES.productionUrl,
          domain: r.vercel.domain || TIM001_CANONICAL_RESOURCES.domain,
          status: r.vercel.status === 'verified' ? 'verified' : 'linked_unverified',
          source: 'owner_confirmed',
        };
        changed = true;
      }
      // TH68: Sync actual sourceVersion & verifiedStack from workspace package.json (fix v0.1.0 & Next.js bugs!)
      const wsEvidence = readWorkspacePackageEvidence();
      if (wsEvidence.sourceVersion && r.github.sourceVersion !== wsEvidence.sourceVersion) {
        r.github.sourceVersion = wsEvidence.sourceVersion;
        if (project.version === '0.1.0' || !project.version) {
          project.version = wsEvidence.sourceVersion;
        }
        changed = true;
      }
      if (wsEvidence.detectedStack.length > 0 && (!r.github.verifiedStack || r.github.verifiedStack.length === 0)) {
        r.github.verifiedStack = wsEvidence.detectedStack;
        // Replace stale unverified Next.js guess with verified workspace stack for TIM001
        if (project.techStack.some((t) => /^next\.?js$/i.test(t)) || project.techStack.length <= 2) {
          project.techStack = wsEvidence.detectedStack;
        }
        changed = true;
      }
      if (!r.supabase.projectRef) {
        r.supabase = {
          ...r.supabase,
          projectRef: TIM001_CANONICAL_RESOURCES.supabaseProjectRef,
          url: TIM001_CANONICAL_RESOURCES.supabaseUrl,
          status: r.supabase.status === 'verified' ? 'verified' : 'linked_unverified',
          source: 'owner_confirmed',
        };
        changed = true;
      }
      if (r.gemini.status === 'unlinked') {
        r.gemini = {
          provider: 'gemini',
          model: store.adapterVerifications?.gemini?.model || TIM001_CANONICAL_RESOURCES.verifiedModelHint,
          status: 'linked_unverified',
          verifiedAt: null,
          latencyMs: null,
          lastError: null,
          source: 'owner_confirmed',
        };
        changed = true;
      }
      if (!project.services.includes('supabase')) {
        project.services.push('supabase');
        changed = true;
      }
      for (const reqSvc of ['github', 'vercel', 'gemini']) {
        if (!project.services.includes(reqSvc)) {
          project.services.push(reqSvc);
          changed = true;
        }
      }
      // Also ensure any legacy TIM-TECH-HUB verified link is demoted to companion (NEVER deleted!)
      for (const link of store.projectRepositoryLinks) {
        if (link.projectId !== project.id) continue;
        const repo = store.repositories.find((x) => x.id === link.repositoryId);
        if (repo && /\/tim-tech-hub$/i.test(repo.fullName) && link.role === 'primary') {
          link.role = 'companion';
          link.reason = 'Repository cũ TIM-TECH-HUB (giữ nguyên để tham chiếu, đã thay primary sang TTH-V1).';
          link.updatedAt = now;
          changed = true;
        }
      }
      if (!r.database || r.database.provider !== 'supabase_postgres') {
        r.database = {
          provider: 'supabase_postgres',
          status: r.supabase.status === 'verified' ? 'VERIFIED' : 'CONFIGURED',
          supabaseProjectRef: TIM001_CANONICAL_RESOURCES.supabaseProjectRef,
          authMode: 'server_env',
          note: 'Cơ sở dữ liệu lõi của TIM TECH HUB (giữ nguyên Supabase).',
          verifiedAt: r.supabase.verifiedAt || null,
        };
        changed = true;
      }
      r.aiMode = 'project_own';
      if (changed) {
        r.updatedAt = now;
        r.updatedBy = 'owner-canonical-v3.4.1';
      }
    }

    // TH82: Canonical Owner-confirmed mapping for TIM005 (NEXO ONE)
    // Official repo: taminhnghia/NEXOONE-ASIA@main, Vercel: nexoone-asia, Domain: nexoone.asia
    // Database: Firebase/Firestore (DETECTED, NOT requiring Supabase, NOT inheriting system Gemini!)
    if (project.code.toUpperCase() === TIM005_CANONICAL_RESOURCES.code && !project.isDeleted) {
      const r = project.resources;
      const staleLegacy = !r.github.repoFullName || /\/nexo-one$/i.test(r.github.repoFullName);
      if (staleLegacy) {
        r.github = {
          ...r.github,
          repoFullName: TIM005_CANONICAL_RESOURCES.githubRepo,
          branch: TIM005_CANONICAL_RESOURCES.githubBranch,
          repositoryId:
            store.repositories.find(
              (repo) => repo.fullName.toLowerCase() === TIM005_CANONICAL_RESOURCES.githubRepo.toLowerCase()
            )?.id || null,
          status: 'linked_unverified',
          verifiedAt: null,
          lastError: null,
          source: 'owner_confirmed',
        };
        changed = true;
      }
      if (!r.vercel.projectName || !r.vercel.domain) {
        r.vercel = {
          ...r.vercel,
          projectName: r.vercel.projectName || TIM005_CANONICAL_RESOURCES.vercelProject,
          productionUrl: r.vercel.productionUrl || TIM005_CANONICAL_RESOURCES.productionUrl,
          domain: r.vercel.domain || TIM005_CANONICAL_RESOURCES.domain,
          status: r.vercel.status === 'verified' ? 'verified' : 'linked_unverified',
          source: 'owner_confirmed',
        };
        changed = true;
      }
      if (!r.database || r.database.provider === 'unknown' || r.database.provider === 'supabase_postgres') {
        r.database = {
          provider: 'firebase_firestore',
          status: 'DETECTED',
          firestoreDatabaseId: '(default)',
          authMode: 'unknown',
          detectedFrom: ['owner_confirmed_profile'],
          note: 'NEXO ONE sử dụng Firebase/Firestore (không yêu cầu Supabase). Chờ xác minh tài nguyên Google Cloud/Firebase cụ thể.',
        };
        changed = true;
      }
      // Ensure TIM005 does NOT carry TIM TECH HUB's system Gemini model or Supabase requirement
      if (r.gemini.source === 'server_env' || r.gemini.model === TIM001_CANONICAL_RESOURCES.verifiedModelHint) {
        r.gemini = {
          provider: 'unknown',
          mode: 'not_required',
          model: '',
          status: 'unlinked',
          verifiedAt: null,
          detectedInSource: false,
          runtimeVerified: false,
          sharedPolicyApproved: false,
          lastError: null,
          source: 'manual',
        };
        r.aiMode = 'not_required';
        changed = true;
      }
      // Demote legacy NEXO-One repo link to 'legacy' (NEVER delete!)
      for (const link of store.projectRepositoryLinks) {
        if (link.projectId !== project.id) continue;
        const repo = store.repositories.find((x) => x.id === link.repositoryId);
        if (repo && /\/nexo-one$/i.test(repo.fullName) && link.role === 'primary') {
          link.role = 'companion';
          link.reason = 'Repository lịch sử NEXO-One (giữ nguyên để tham chiếu, đã thay primary sang NEXOONE-ASIA).';
          link.updatedAt = now;
          changed = true;
        }
      }
      if (changed) {
        r.updatedAt = now;
        r.updatedBy = 'owner-canonical-v3.4.1';
      }
    }

    // TH69/TH83: Keep projectServices aligned with project.resources (Single Source of Truth)
    syncProjectServicesFromResources(store, project, now);

    if (changed) {
      syncLegacyFieldsFromResources(project);
      updatedCount += 1;
    }
  }

  return { updatedCount };
}

function normTokenStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const KNOWN_ALIAS_RULES: Array<{ code: string; rx: RegExp; reason: string; boost: number }> = [
  { code: 'TIM001', rx: /^tth[-_]?v1$/i, reason: 'Khớp đích Owner xác nhận TTH-V1.', boost: 98 },
  { code: 'TIM002', rx: /nexo[-_]?erp/i, reason: 'Khớp tên NEXO ERP.', boost: 92 },
  { code: 'TIM003', rx: /^vinaoffice/i, reason: 'Khớp tên VinaOffice.', boost: 88 },
  { code: 'TIM004', rx: /vinaoffice[-_]?suite|nexo[-_]?vinaoffice/i, reason: 'Khớp tên NEXO VinaOffice Suite.', boost: 92 },
  { code: 'TIM005', rx: /nexo[-_]?one|nexoone[-_]?asia/i, reason: 'Khớp họ repository NEXO-One.', boost: 84 },
  { code: 'TIM009', rx: /roar/i, reason: 'Khớp hệ sinh thái ROAR Coffee.', boost: 86 },
  { code: 'TIM015', rx: /^nestra(?!.*pro)/i, reason: 'Khớp tên NESTRA.', boost: 88 },
  { code: 'TIM016', rx: /nestra[-_]?pro/i, reason: 'Khớp tên NESTRA Pro.', boost: 92 },
  { code: 'TIM017', rx: /^ntrip(?!.*pro)/i, reason: 'Khớp tên NTRIP.', boost: 88 },
  { code: 'TIM018', rx: /ntrip[-_]?pro/i, reason: 'Khớp tên NTRIP Pro.', boost: 92 },
  { code: 'TIM024', rx: /socialflow|socivi/i, reason: 'Khớp SOCIVI / SocialFlow.', boost: 86 },
  { code: 'TIM026', rx: /kairo[-_]?v1|imix/i, reason: 'Khớp iMix / Kairo-V1.', boost: 76 },
];

/**
 * Smart Auto Mapping across all active projects (44+) and synced GitHub repositories + deployments + domains.
 * Classifies into strictly 4 buckets: verified | suggested | ambiguous | unknown.
 * NEVER mutates or overwrites Owner-verified links.
 */
export function computeSmartAutoMappings(store: HubStore): {
  summary: { verified: number; suggested: number; ambiguous: number; unknown: number; total: number };
  candidates: SmartMappingCandidate[];
} {
  const activeProjects = store.projects.filter((p) => !p.isDeleted);
  const candidates: SmartMappingCandidate[] = [];

  for (const project of activeProjects) {
    const res = project.resources;
    const currentRepo = res?.github.repoFullName || project.repository || '';
    const currentStatus: ProjectResourceLinkState = res?.github.status || (currentRepo ? 'linked_unverified' : 'unlinked');

    // Already verified by Owner / live probe -> keep untouched in `verified` bucket
    if (currentRepo && currentStatus === 'verified') {
      const matchedRepo = store.repositories.find((r) => r.fullName.toLowerCase() === currentRepo.toLowerCase());
      candidates.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        bucket: 'verified',
        currentRepo,
        currentStatus,
        options: matchedRepo
          ? [{
              repositoryId: matchedRepo.id,
              fullName: matchedRepo.fullName,
              defaultBranch: matchedRepo.defaultBranch,
              confidence: 100,
              reason: 'Liên kết đã xác minh — Smart Auto Mapping không tự ghi đè.',
            }]
          : [],
        note: `Đã xác minh ${currentRepo}`,
      });
      continue;
    }

    const pNameNorm = normTokenStr(project.name);
    const pCompact = pNameNorm.replace(/\s+/g, '');
    const pTokens = pNameNorm.split(' ').filter((t) => t.length >= 3);
    const linkedDeploymentRepos = new Set(
      store.deployments
        .filter((d) => d.projectId === project.id && d.repositoryFullName)
        .map((d) => d.repositoryFullName.toLowerCase())
    );
    const projectDomains = store.domains
      .filter((d) => d.projectId === project.id)
      .map((d) => normTokenStr(d.domain.replace(/\.vercel\.app|\.com|\.vn|\.io/g, '')));

    const scored: SmartMappingOption[] = [];

    for (const repo of store.repositories) {
      let score = 0;
      const reasons: string[] = [];
      const rNameNorm = normTokenStr(repo.name);
      const rCompact = rNameNorm.replace(/\s+/g, '');
      const rDescNorm = normTokenStr(`${repo.description} ${repo.readmeSnippet}`);

      // Exact match to project's already-configured repoFullName
      if (currentRepo && repo.fullName.toLowerCase() === currentRepo.toLowerCase()) {
        score = Math.max(score, 96);
        reasons.push('Khớp cấu hình repository hiện tại của dự án.');
      }

      // Match from Vercel deployment link metadata
      if (linkedDeploymentRepos.has(repo.fullName.toLowerCase())) {
        score = Math.max(score, 94);
        reasons.push('Khớp repository được gắn trên Vercel deployment.');
      }

      // Known Owner ecosystem rule
      for (const rule of KNOWN_ALIAS_RULES) {
        if (rule.code === project.code.toUpperCase() && rule.rx.test(repo.name)) {
          score = Math.max(score, rule.boost);
          reasons.push(rule.reason);
        }
      }

      // Exact / strong compact name similarity
      if (pCompact.length >= 3 && rCompact === pCompact) {
        score = Math.max(score, 93);
        reasons.push('Tên repository trùng khớp hoàn toàn tên dự án.');
      } else if (pCompact.length >= 4 && (rCompact.includes(pCompact) || (rCompact.length >= 4 && pCompact.includes(rCompact)))) {
        score = Math.max(score, 74);
        reasons.push('Tên repository chứa tên dự án.');
      }

      // Token overlap against repo name/description
      if (pTokens.length >= 2) {
        const hits = pTokens.filter((t) => rNameNorm.includes(t) || rDescNorm.includes(t)).length;
        const ratio = hits / pTokens.length;
        if (ratio >= 0.7) {
          score = Math.max(score, 70 + Math.round(ratio * 15));
          reasons.push(`Khớp ${hits}/${pTokens.length} từ khóa metadata.`);
        }
      }

      // Domain cross-check
      if (projectDomains.some((dom) => dom.length >= 4 && rCompact.includes(dom.replace(/\s+/g, '')))) {
        score = Math.max(score, 78);
        reasons.push('Khớp domain đã liên kết của dự án.');
      }

      // Avoid suggesting stale TIM-TECH-HUB as primary for TIM001
      if (project.code.toUpperCase() === 'TIM001' && /\/tim-tech-hub$/i.test(repo.fullName)) {
        continue;
      }

      if (score >= 70) {
        scored.push({
          repositoryId: repo.id,
          fullName: repo.fullName,
          defaultBranch: repo.defaultBranch || 'main',
          confidence: Math.min(99, score),
          reason: reasons[0] || 'Khớp metadata.',
        });
      }
    }

    scored.sort((a, b) => b.confidence - a.confidence || a.fullName.localeCompare(b.fullName));

    if (scored.length === 0) {
      candidates.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        bucket: 'unknown',
        currentRepo,
        currentStatus,
        options: [],
        note: currentRepo
          ? `Đang nhập thủ công ${currentRepo} (chưa có trong danh sách GitHub đã đồng bộ).`
          : 'Chưa tìm thấy repository phù hợp — cần đồng bộ GitHub hoặc nhập thủ công.',
      });
    } else if (scored.length >= 2 && scored[0].confidence - scored[1].confidence < 12) {
      candidates.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        bucket: 'ambiguous',
        currentRepo,
        currentStatus,
        options: scored.slice(0, 5),
        note: `Có ${scored.length} repository tương đồng — Owner cần chọn thủ công.`,
      });
    } else {
      candidates.push({
        projectId: project.id,
        projectCode: project.code,
        projectName: project.name,
        bucket: 'suggested',
        currentRepo,
        currentStatus,
        options: scored.slice(0, 3),
        note: `Đề xuất ${scored[0].fullName} (${scored[0].confidence}%).`,
      });
    }
  }

  const summary = candidates.reduce(
    (acc, c) => {
      acc[c.bucket] += 1;
      acc.total += 1;
      return acc;
    },
    { verified: 0, suggested: 0, ambiguous: 0, unknown: 0, total: 0 }
  );

  return { summary, candidates };
}

export function sanitizeResourceError(err: unknown): string {
  return redactSecrets(err instanceof Error ? err.message : String(err || 'Lỗi xác minh')).slice(0, 300);
}
