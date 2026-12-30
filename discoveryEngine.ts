import { redactSecrets } from './security.ts';
import { readWorkspacePackageEvidence, detectStackFromDependencies, TIM_ECOSYSTEM_APPS } from './ecosystemEngine.ts';
import { computeVersionStatus, normalizeVersionToken } from './resourceEngine.ts';
import type {
  DatabaseProviderKind,
  DatabaseResourceStatus,
  GlobalInventoryReport,
  HubStore,
  PaymentProviderDetection,
  Project,
  ProjectAiMode,
  ProjectDatabaseResource,
  RepositoryDiscoveryReport,
  ServiceAccessCheckItem,
  UniversalVercelDiscoveryReport,
  UniversalVercelProjectEntry,
  UniversalVercelTeam,
  VercelMatchRule,
} from './src/types.ts';

type FetchLike = typeof fetch;

// --- TH76: Universal Multi-Team & Personal Vercel Discovery ---

export function normalizeVercelProjectItem(
  raw: Record<string, unknown>,
  teamId: string | null,
  teamSlug: string | null
): UniversalVercelProjectEntry {
  const link = (raw.link || {}) as {
    org?: string;
    repo?: string;
    repoId?: string | number;
    productionBranch?: string;
  };
  const targets = (raw.targets || {}) as {
    production?: {
      id?: string;
      url?: string;
      readyState?: string;
      meta?: {
        githubCommitSha?: string;
        gitCommitSha?: string;
        githubOrg?: string;
        githubRepo?: string;
        githubCommitRepo?: string;
        githubRepoId?: string | number;
      };
      alias?: string[];
    };
  };
  const latestDeps = Array.isArray(raw.latestDeployments)
    ? (raw.latestDeployments as Array<{
        id?: string;
        url?: string;
        readyState?: string;
        meta?: {
          githubCommitSha?: string;
          gitCommitSha?: string;
          githubOrg?: string;
          githubRepo?: string;
          githubCommitRepo?: string;
          githubRepoId?: string | number;
        };
        alias?: string[];
      }>)
    : [];
  const prod = targets.production || latestDeps[0];
  const aliasSet = new Set<string>();
  if (Array.isArray(raw.alias)) {
    for (const a of raw.alias) {
      if (typeof a === 'string' && a.trim()) aliasSet.add(a.trim().toLowerCase());
      else if (a && typeof a === 'object' && typeof (a as { domain?: string }).domain === 'string') {
        aliasSet.add((a as { domain: string }).domain.trim().toLowerCase());
      }
    }
  }
  if (prod?.alias && Array.isArray(prod.alias)) {
    for (const a of prod.alias) {
      if (typeof a === 'string' && a.trim()) aliasSet.add(a.trim().toLowerCase());
    }
  }
  const prodHost = prod?.url ? String(prod.url).replace(/^https?:\/\//i, '').replace(/\/+$/, '') : '';
  const domains = [...aliasSet];
  const primaryDomain = domains.find((d) => !d.endsWith('.vercel.app')) || domains[0] || prodHost;
  const repoFullName =
    link.org && link.repo
      ? `${link.org}/${link.repo}`
      : typeof link.repo === 'string' && link.repo.includes('/')
      ? link.repo
      : null;

  const prodMeta = prod?.meta || {};
  const sourceRepoFullName =
    prodMeta.githubOrg && prodMeta.githubRepo
      ? `${prodMeta.githubOrg}/${prodMeta.githubRepo}`
      : prodMeta.githubOrg && prodMeta.githubCommitRepo
      ? `${prodMeta.githubOrg}/${prodMeta.githubCommitRepo}`
      : typeof prodMeta.githubCommitRepo === 'string' && prodMeta.githubCommitRepo.includes('/')
      ? prodMeta.githubCommitRepo
      : null;

  const rawRepoId = link.repoId ?? prodMeta.githubRepoId;
  const githubRepoId =
    typeof rawRepoId === 'number' && Number.isFinite(rawRepoId)
      ? rawRepoId
      : typeof rawRepoId === 'string' && /^\d+$/.test(rawRepoId.trim())
      ? Number(rawRepoId.trim())
      : null;

  return {
    id: String(raw.id || ''),
    name: String(raw.name || ''),
    teamId,
    teamSlug,
    scopeType: teamId || teamSlug ? 'team' : 'personal',
    repoFullName,
    githubRepoId,
    sourceRepoFullName,
    productionBranch: typeof link.productionBranch === 'string' ? link.productionBranch : null,
    productionUrl: primaryDomain ? `https://${primaryDomain}` : null,
    domains,
    latestDeploymentId: prod?.id ? String(prod.id) : null,
    latestCommitSha: prodMeta.githubCommitSha || prodMeta.gitCommitSha || null,
    readyState: prod?.readyState ? String(prod.readyState) : null,
  };
}

export async function discoverVercelAllTeamsAndProjects(
  token: string,
  options?: { fetcher?: FetchLike; env?: NodeJS.ProcessEnv; apiBase?: string }
): Promise<UniversalVercelDiscoveryReport> {
  const discoveredAt = new Date().toISOString();
  const env = options?.env ?? process.env;
  const envTeamId = env.VERCEL_TEAM_ID?.trim() || null;
  const envTeamSlug = env.VERCEL_TEAM_SLUG?.trim() || null;
  const configuredScope = { teamId: envTeamId, teamSlug: envTeamSlug };
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    return {
      ok: false,
      tokenConfigured: false,
      tokenValid: null,
      userIdentity: null,
      configuredScope,
      teamsApiError: null,
      teamsChecked: [],
      projects: [],
      diagnosis: 'Chưa cấu hình VERCEL_TOKEN trên máy chủ.',
      diagnosisCode: 'TOKEN_MISSING',
      checkpointNeeded: true,
      checkpointReason: 'Cần cấu hình VERCEL_TOKEN có quyền đọc danh sách team/project.',
      discoveredAt,
    };
  }

  const fetcher = options?.fetcher || fetch;
  const apiBase = (options?.apiBase || 'https://api.vercel.com').replace(/\/+$/, '');
  const headers = { Authorization: `Bearer ${cleanToken}` };

  // 1. Validate token & fetch user identity
  let userIdentity: string | null = null;
  let userScopeNote: string | null = null;
  try {
    const userRes = await fetcher(`${apiBase}/v2/user`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
    if (userRes.status === 401) {
      return {
        ok: false,
        tokenConfigured: true,
        tokenValid: false,
        userIdentity: null,
        configuredScope,
        teamsApiError: null,
        teamsChecked: [],
        projects: [],
        diagnosis: 'Vercel trả HTTP 401 khi kiểm tra /v2/user — Token không hợp lệ hoặc đã bị thu hồi.',
        diagnosisCode: 'TOKEN_INVALID',
        checkpointNeeded: true,
        checkpointReason: 'Cần kiểm tra hoặc gia hạn VERCEL_TOKEN (quyền tối thiểu: Read User, Teams & Projects).',
        discoveredAt,
      };
    }
    if (userRes.ok) {
      const uJson = (await userRes.json()) as { user?: { username?: string; email?: string } };
      userIdentity = uJson.user?.username || uJson.user?.email || null;
    } else {
      userScopeNote = `GET /v2/user trả HTTP ${userRes.status} (tiếp tục quét các phạm vi đã cấu hình).`;
    }
  } catch (err) {
    return {
      ok: false,
      tokenConfigured: true,
      tokenValid: null,
      userIdentity: null,
      configuredScope,
      teamsApiError: null,
      teamsChecked: [],
      projects: [],
      diagnosis: `Không kết nối được Vercel API /v2/user: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
      diagnosisCode: 'UNKNOWN',
      checkpointNeeded: false,
      checkpointReason: null,
      discoveredAt,
    };
  }

  // 2. Discover ALL accessible teams (never hardcode a single team; always honor configured VERCEL_TEAM_ID / VERCEL_TEAM_SLUG!)
  const teamsToScan: Array<{ id: string | null; slug: string | null; name: string; scopeType: 'personal' | 'team' }> = [
    { id: null, slug: null, name: userIdentity ? `Personal (${userIdentity})` : 'Personal Account', scopeType: 'personal' },
  ];
  const teamIdMap = new Map<string, number>();
  const teamSlugMap = new Map<string, number>();

  if (envTeamId || envTeamSlug) {
    const idx = teamsToScan.length;
    teamsToScan.push({
      id: envTeamId,
      slug: envTeamSlug,
      name: envTeamSlug || envTeamId || 'Configured Team',
      scopeType: 'team',
    });
    if (envTeamId) teamIdMap.set(envTeamId, idx);
    if (envTeamSlug) teamSlugMap.set(envTeamSlug.toLowerCase(), idx);
  }

  // Paginate /v2/teams and NEVER swallow errors silently!
  let teamsApiError: string | null = null;
  let anyAccessError = false;
  let teamsUntil: string | number | undefined;
  const seenTeamCursors = new Set<string>();
  for (let page = 0; page < 10; page++) {
    const teamsUrl = new URL(`${apiBase}/v2/teams`);
    teamsUrl.searchParams.set('limit', '100');
    if (teamsUntil !== undefined) teamsUrl.searchParams.set('until', String(teamsUntil));
    try {
      const teamsRes = await fetcher(teamsUrl, {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      });
      if (!teamsRes.ok) {
        anyAccessError = true;
        teamsApiError =
          teamsRes.status === 401 || teamsRes.status === 403
            ? `GET /v2/teams trả HTTP ${teamsRes.status} — Token không đủ quyền liệt kê tất cả teams (vẫn quét personal và team đã cấu hình).`
            : teamsRes.status === 429
            ? 'GET /v2/teams trả HTTP 429 — Vercel API tạm giới hạn tốc độ.'
            : `GET /v2/teams trả HTTP ${teamsRes.status} — Không thể liệt kê đầy đủ teams.`;
        break;
      }
      const tJson = (await teamsRes.json()) as {
        teams?: Array<{ id?: string; slug?: string; name?: string }>;
        pagination?: { next?: number | string | null };
      };
      const teamItems = Array.isArray(tJson.teams) ? tJson.teams : [];
      for (const t of teamItems) {
        const tid = t.id?.trim() || null;
        const tslug = t.slug?.trim() || null;
        const tslugKey = tslug ? tslug.toLowerCase() : null;
        const existingIdx =
          (tid && teamIdMap.has(tid) ? teamIdMap.get(tid) : undefined) ??
          (tslugKey && teamSlugMap.has(tslugKey) ? teamSlugMap.get(tslugKey) : undefined);

        if (existingIdx !== undefined) {
          // Enrich pre-configured team entry with missing id/slug/name returned by /v2/teams
          const existing = teamsToScan[existingIdx];
          if (!existing.id && tid) {
            existing.id = tid;
            teamIdMap.set(tid, existingIdx);
          }
          if (!existing.slug && tslug) {
            existing.slug = tslug;
            teamSlugMap.set(tslug.toLowerCase(), existingIdx);
          }
          if (t.name && (!existing.name || existing.name === existing.id || existing.name === existing.slug)) {
            existing.name = t.name;
          }
          continue;
        }
        if (!tid && !tslug) continue;
        const newIdx = teamsToScan.length;
        teamsToScan.push({
          id: tid,
          slug: tslug,
          name: t.name || tslug || tid || 'Team',
          scopeType: 'team',
        });
        if (tid) teamIdMap.set(tid, newIdx);
        if (tslugKey) teamSlugMap.set(tslugKey, newIdx);
      }
      const next = tJson.pagination?.next;
      if (next === null || next === undefined || teamItems.length === 0) break;
      const cursorKey = String(next);
      if (seenTeamCursors.has(cursorKey)) break;
      seenTeamCursors.add(cursorKey);
      teamsUntil = next;
    } catch (err) {
      anyAccessError = true;
      teamsApiError = `Lỗi kết nối GET /v2/teams: ${redactSecrets(err instanceof Error ? err.message : String(err))}`;
      break;
    }
  }

  // 3. Paginate /v10/projects across EVERY discovered scope (personal + configured + all teams)
  const teamsChecked: UniversalVercelTeam[] = [];
  const projectMap = new Map<string, UniversalVercelProjectEntry>();

  for (const scope of teamsToScan) {
    let until: string | number | undefined;
    const seenCursors = new Set<string>();
    let countForScope = 0;
    let scopeErr: string | null = null;
    let accessible = true;

    for (let page = 0; page < 10; page++) {
      const url = new URL(`${apiBase}/v10/projects`);
      url.searchParams.set('limit', '100');
      if (scope.id) url.searchParams.set('teamId', scope.id);
      else if (scope.slug) url.searchParams.set('slug', scope.slug);
      if (until !== undefined) url.searchParams.set('until', String(until));

      try {
        const res = await fetcher(url, {
          headers,
          redirect: 'error',
          signal: AbortSignal.timeout(8_000),
        });
        if (!res.ok) {
          accessible = false;
          anyAccessError = true;
          scopeErr =
            res.status === 401 || res.status === 403
              ? `HTTP ${res.status} (${scope.name}) — Token thiếu quyền đọc project trong phạm vi này.`
              : res.status === 404
              ? `HTTP 404 (${scope.name}) — Không tìm thấy team/slug hoặc Token không thuộc phạm vi này.`
              : `HTTP ${res.status} (${scope.name})`;
          break;
        }
        const json = (await res.json()) as {
          projects?: Array<Record<string, unknown>>;
          pagination?: { next?: number | string | null };
        };
        const items = Array.isArray(json.projects) ? json.projects : [];
        for (const raw of items) {
          const entry = normalizeVercelProjectItem(raw, scope.id, scope.slug);
          if (!entry.id) continue;
          const existing = projectMap.get(entry.id);
          // Prefer team-scoped record over personal-scoped duplicate when both appear
          const preferNew =
            !existing ||
            (scope.scopeType === 'team' && existing.scopeType === 'personal') ||
            (!existing.teamId && Boolean(entry.teamId)) ||
            (!existing.teamSlug && Boolean(entry.teamSlug));
          if (preferNew) {
            projectMap.set(entry.id, entry);
          }
          countForScope += 1;
        }
        const next = json.pagination?.next;
        if (next === null || next === undefined || items.length === 0) break;
        const cursorKey = String(next);
        if (seenCursors.has(cursorKey)) break;
        seenCursors.add(cursorKey);
        until = next;
      } catch (err) {
        accessible = false;
        anyAccessError = true;
        scopeErr = redactSecrets(err instanceof Error ? err.message : String(err));
        break;
      }
    }

    teamsChecked.push({
      id: scope.id,
      slug: scope.slug,
      name: scope.name,
      scopeType: scope.scopeType,
      accessible,
      projectCount: countForScope,
      error: scopeErr,
    });
  }

  const projects = [...projectMap.values()];
  const accessibleScopes = teamsChecked.filter((t) => t.accessible).length;
  const diagnosisCode: UniversalVercelDiscoveryReport['diagnosisCode'] = anyAccessError
    ? projects.length > 0
      ? 'PARTIAL_ACCESS'
      : 'UNKNOWN'
    : 'OK';

  const detailNotes = [
    teamsApiError,
    userScopeNote,
    ...teamsChecked.filter((t) => t.error).map((t) => t.error!),
  ].filter(Boolean);

  return {
    ok: projects.length > 0 || !anyAccessError,
    tokenConfigured: true,
    tokenValid: true,
    userIdentity,
    configuredScope,
    teamsApiError,
    teamsChecked,
    projects,
    diagnosis:
      projects.length > 0
        ? `Đã quét ${teamsChecked.length} phạm vi Vercel (${accessibleScopes} truy cập được), phát hiện ${projects.length} project.${detailNotes.length ? ` Lưu ý: ${detailNotes.join(' ')}` : ''}`
        : anyAccessError
        ? `Token hợp lệ nhưng có phạm vi bị từ chối hoặc giới hạn quyền truy cập. ${detailNotes.join(' ')}`.trim()
        : `Token hợp lệ nhưng không tìm thấy project nào trong ${teamsChecked.length} phạm vi được cấp quyền.`,
    diagnosisCode,
    checkpointNeeded: anyAccessError && projects.length === 0,
    checkpointReason: anyAccessError
      ? teamsApiError || 'Mở rộng phạm vi VERCEL_TOKEN cho team chứa project bị thiếu (quyền Read Projects / Read Teams).'
      : null,
    discoveredAt,
  };
}

export function matchVercelProjectForRepo(params: {
  inventory: UniversalVercelProjectEntry[];
  vercelProjectId?: string | null;
  githubRepoId?: number | null;
  repoFullName?: string | null;
  commitSha?: string | null;
  branch?: string | null;
  domain?: string | null;
  projectNameHint?: string | null;
}): {
  status: 'matched' | 'ambiguous' | 'not_found';
  project: UniversalVercelProjectEntry | null;
  candidates: UniversalVercelProjectEntry[];
  reason: string;
  matchRule: VercelMatchRule;
  confidence: number;
  autoLinkSafe: boolean;
} {
  const { inventory } = params;
  const targetProjectId = (params.vercelProjectId || '').trim();
  const repoId = typeof params.githubRepoId === 'number' && Number.isFinite(params.githubRepoId) ? params.githubRepoId : null;
  const repoNorm = (params.repoFullName || '').trim().toLowerCase();
  const commitNorm = (params.commitSha || '').trim().toLowerCase();
  const branchNorm = (params.branch || '').trim().toLowerCase();
  const domainNorm = (params.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const hintNorm = (params.projectNameHint || '').trim().toLowerCase();

  const matchesExactDomain = (p: UniversalVercelProjectEntry): boolean => {
    if (!domainNorm) return false;
    const urlHost = p.productionUrl
      ? p.productionUrl.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
      : '';
    return p.domains.some((d) => d.toLowerCase() === domainNorm) || urlHost === domainNorm;
  };

  // Exact metadata tie-breaker ONLY (never guesses by similar/fuzzy name!)
  const tieBreakAmbiguous = (candidates: UniversalVercelProjectEntry[], baseRule: VercelMatchRule) => {
    if (targetProjectId) {
      const byPid = candidates.filter((p) => p.id === targetProjectId);
      if (byPid.length === 1) {
        return {
          project: byPid[0],
          reason: `Đã đối chiếu chính xác Vercel Project ID ${targetProjectId} (${byPid[0].name}) trong ${candidates.length} ứng viên ${baseRule}.`,
          matchRule: baseRule,
          confidence: 100,
          autoLinkSafe: true,
        };
      }
    }
    if (domainNorm) {
      const byDom = candidates.filter(matchesExactDomain);
      if (byDom.length === 1) {
        return {
          project: byDom[0],
          reason: `Đã phân biệt ${candidates.length} ứng viên ${baseRule} bằng exact domain ${domainNorm} → ${byDom[0].name} (${byDom[0].id}).`,
          matchRule: 'domain_metadata' as VercelMatchRule,
          confidence: 99,
          autoLinkSafe: true,
        };
      }
    }
    if (commitNorm.length >= 7) {
      const bySha = candidates.filter((p) => {
        if (!p.latestCommitSha) return false;
        const pSha = p.latestCommitSha.toLowerCase();
        const shaOk = pSha === commitNorm || pSha.startsWith(commitNorm) || commitNorm.startsWith(pSha);
        const branchOk = !branchNorm || !p.productionBranch || p.productionBranch.toLowerCase() === branchNorm;
        return shaOk && branchOk;
      });
      if (bySha.length === 1) {
        return {
          project: bySha[0],
          reason: `Đã phân biệt ${candidates.length} ứng viên ${baseRule} bằng deployment commit SHA ${commitNorm.slice(0, 7)} → ${bySha[0].name} (${bySha[0].id}).`,
          matchRule: 'commit_sha_branch' as VercelMatchRule,
          confidence: 96,
          autoLinkSafe: true,
        };
      }
    }
    if (repoNorm) {
      const byReadyProd = candidates.filter(
        (p) =>
          p.sourceRepoFullName?.toLowerCase() === repoNorm &&
          p.readyState === 'READY' &&
          (!branchNorm || !p.productionBranch || p.productionBranch.toLowerCase() === branchNorm)
      );
      if (byReadyProd.length === 1) {
        return {
          project: byReadyProd[0],
          reason: `Đã phân biệt ${candidates.length} ứng viên ${baseRule} bằng production deployment READY từ ${repoNorm} → ${byReadyProd[0].name} (${byReadyProd[0].id}).`,
          matchRule: 'prod_deploy_source' as VercelMatchRule,
          confidence: 95,
          autoLinkSafe: true,
        };
      }
    }
    return null;
  };

  // 0. Strongest when explicitly stored/confirmed: exact Vercel Project ID
  if (targetProjectId) {
    const exactPid = inventory.filter((p) => p.id === targetProjectId);
    if (exactPid.length === 1) {
      const matched = exactPid[0];
      return {
        status: 'matched',
        project: matched,
        candidates: exactPid,
        reason: `Khớp chính xác Vercel Project ID ${targetProjectId} (${matched.name}).`,
        matchRule: repoId !== null && matched.githubRepoId === repoId ? 'github_repo_id' : 'domain_metadata',
        confidence: 100,
        autoLinkSafe: true,
      };
    }
  }

  // 1. Strongest: Immutable GitHub Repository ID
  if (repoId !== null) {
    const idMatches = inventory.filter((p) => p.githubRepoId === repoId);
    if (idMatches.length === 1) {
      return {
        status: 'matched',
        project: idMatches[0],
        candidates: idMatches,
        reason: `Khớp trực tiếp GitHub Repository ID #${repoId} trên Vercel (${idMatches[0].name}).`,
        matchRule: 'github_repo_id',
        confidence: 100,
        autoLinkSafe: true,
      };
    }
    if (idMatches.length > 1) {
      const broken = tieBreakAmbiguous(idMatches, 'github_repo_id');
      if (broken) {
        return {
          status: 'matched',
          project: broken.project,
          candidates: idMatches,
          reason: broken.reason,
          matchRule: broken.matchRule,
          confidence: broken.confidence,
          autoLinkSafe: broken.autoLinkSafe,
        };
      }
      return {
        status: 'ambiguous',
        project: null,
        candidates: idMatches,
        reason: `Có ${idMatches.length} Vercel project gắn cùng GitHub Repository ID #${repoId} (${idMatches.map((m) => m.name).join(', ')}) — cần Owner chọn chính xác Vercel project.`,
        matchRule: 'github_repo_id',
        confidence: 50,
        autoLinkSafe: false,
      };
    }
  }

  // 2. Vercel Git repository link metadata
  if (repoNorm) {
    const repoMatches = inventory.filter((p) => p.repoFullName && p.repoFullName.toLowerCase() === repoNorm);
    if (repoMatches.length === 1) {
      return {
        status: 'matched',
        project: repoMatches[0],
        candidates: repoMatches,
        reason: `Khớp trực tiếp repository ${repoFullNameOr(repoNorm)} trên Vercel (${repoMatches[0].name}).`,
        matchRule: 'vercel_git_link',
        confidence: 97,
        autoLinkSafe: true,
      };
    }
    if (repoMatches.length > 1) {
      const broken = tieBreakAmbiguous(repoMatches, 'vercel_git_link');
      if (broken) {
        return {
          status: 'matched',
          project: broken.project,
          candidates: repoMatches,
          reason: broken.reason,
          matchRule: broken.matchRule,
          confidence: broken.confidence,
          autoLinkSafe: broken.autoLinkSafe,
        };
      }
      return {
        status: 'ambiguous',
        project: null,
        candidates: repoMatches,
        reason: `Có ${repoMatches.length} Vercel project gắn cùng repository ${repoNorm} (${repoMatches.map((m) => m.name).join(', ')}) — cần Owner chọn chính xác Vercel project.`,
        matchRule: 'vercel_git_link',
        confidence: 50,
        autoLinkSafe: false,
      };
    }
  }

  // 3. Production deployment source repository metadata
  if (repoNorm) {
    const srcMatches = inventory.filter((p) => p.sourceRepoFullName && p.sourceRepoFullName.toLowerCase() === repoNorm);
    if (srcMatches.length === 1) {
      return {
        status: 'matched',
        project: srcMatches[0],
        candidates: srcMatches,
        reason: `Khớp nguồn Production deployment (${repoNorm}) trên Vercel (${srcMatches[0].name}).`,
        matchRule: 'prod_deploy_source',
        confidence: 94,
        autoLinkSafe: true,
      };
    }
    if (srcMatches.length > 1) {
      return {
        status: 'ambiguous',
        project: null,
        candidates: srcMatches,
        reason: `Có ${srcMatches.length} Vercel project có Production deployment từ ${repoNorm}.`,
        matchRule: 'prod_deploy_source',
        confidence: 50,
        autoLinkSafe: false,
      };
    }
  }

  // 4. Commit SHA + branch match
  if (commitNorm.length >= 7) {
    const shaMatches = inventory.filter((p) => {
      if (!p.latestCommitSha) return false;
      const pSha = p.latestCommitSha.toLowerCase();
      const shaOk = pSha === commitNorm || pSha.startsWith(commitNorm) || commitNorm.startsWith(pSha);
      const branchOk = !branchNorm || !p.productionBranch || p.productionBranch.toLowerCase() === branchNorm;
      return shaOk && branchOk;
    });
    if (shaMatches.length === 1) {
      return {
        status: 'matched',
        project: shaMatches[0],
        candidates: shaMatches,
        reason: `Khớp commit SHA ${commitNorm.slice(0, 7)}${branchNorm ? ` (${branchNorm})` : ''} trên Vercel (${shaMatches[0].name}).`,
        matchRule: 'commit_sha_branch',
        confidence: 91,
        autoLinkSafe: true,
      };
    }
    if (shaMatches.length > 1) {
      return {
        status: 'ambiguous',
        project: null,
        candidates: shaMatches,
        reason: `Có ${shaMatches.length} Vercel project trùng commit SHA ${commitNorm.slice(0, 7)}.`,
        matchRule: 'commit_sha_branch',
        confidence: 50,
        autoLinkSafe: false,
      };
    }
  }

  // 5. Domain association (exact host match)
  if (domainNorm) {
    const domMatches = inventory.filter((p) => {
      const urlHost = p.productionUrl
        ? p.productionUrl.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
        : '';
      return p.domains.some((d) => d.toLowerCase() === domainNorm) || urlHost === domainNorm;
    });
    if (domMatches.length === 1) {
      return {
        status: 'matched',
        project: domMatches[0],
        candidates: domMatches,
        reason: `Khớp trực tiếp domain ${domainNorm} trên Vercel (${domMatches[0].name}).`,
        matchRule: 'domain_metadata',
        confidence: 88,
        autoLinkSafe: true,
      };
    }
    if (domMatches.length > 1) {
      return {
        status: 'ambiguous',
        project: null,
        candidates: domMatches,
        reason: `Có ${domMatches.length} Vercel project cùng chứa domain ${domainNorm}.`,
        matchRule: 'domain_metadata',
        confidence: 45,
        autoLinkSafe: false,
      };
    }
  }

  // 6. Exact/variant project name hint (SUGGESTION ONLY — never auto-link purely on name similarity!)
  if (hintNorm) {
    const exactMatches = inventory.filter((p) => p.name.toLowerCase() === hintNorm);
    const variantMatches = inventory.filter((p) => {
      const n = p.name.toLowerCase();
      return n === hintNorm || n.startsWith(`${hintNorm}-`) || n.startsWith(`${hintNorm}_`);
    });
    if (variantMatches.length > 1) {
      return {
        status: 'ambiguous',
        project: null,
        candidates: variantMatches,
        reason: `Có ${variantMatches.length} Vercel project tương tự tên "${hintNorm}" (${variantMatches.map((v) => v.name).join(', ')}) — cần Owner chọn chính xác.`,
        matchRule: 'name_hint',
        confidence: 40,
        autoLinkSafe: false,
      };
    }
    if (exactMatches.length === 1) {
      return {
        status: 'matched',
        project: exactMatches[0],
        candidates: exactMatches,
        reason: `Khớp tên Vercel project "${exactMatches[0].name}" (cần bằng chứng metadata repo/domain để tự liên kết).`,
        matchRule: 'name_hint',
        confidence: 70,
        autoLinkSafe: false,
      };
    }
  }

  return {
    status: 'not_found',
    project: null,
    candidates: [],
    reason: 'Không tìm thấy Vercel project tương ứng trong các phạm vi truy cập được hiện tại.',
    matchRule: 'none',
    confidence: 0,
    autoLinkSafe: false,
  };
}

function repoFullNameOr(s: string): string {
  return s || '(unknown)';
}

// --- TH78 & TH79: Multi-Cloud Database & Firebase/GCP Detection ---

export function detectDatabaseProvidersFromEvidence(params: {
  deps?: Record<string, unknown> | string[] | null;
  configFiles?: string[];
  firebaserc?: Record<string, unknown> | null;
  firebaseJson?: Record<string, unknown> | null;
  envKeyNames?: string[];
  projectTags?: string[];
}): Array<{
  provider: DatabaseProviderKind;
  status: DatabaseResourceStatus;
  evidence: string;
  gcpProjectId?: string | null;
  firestoreDatabaseId?: string | null;
  firebaseAppId?: string | null;
  authMode?: ProjectDatabaseResource['authMode'];
}> {
  const keys = Array.isArray(params.deps)
    ? params.deps.map((k) => String(k).toLowerCase())
    : params.deps && typeof params.deps === 'object'
    ? Object.keys(params.deps).map((k) => k.toLowerCase())
    : [];
  const files = (params.configFiles || []).map((f) => f.toLowerCase());
  const envKeys = (params.envKeyNames || []).map((k) => k.toUpperCase());
  const results: Array<{
    provider: DatabaseProviderKind;
    status: DatabaseResourceStatus;
    evidence: string;
    gcpProjectId?: string | null;
    firestoreDatabaseId?: string | null;
    firebaseAppId?: string | null;
    authMode?: ProjectDatabaseResource['authMode'];
  }> = [];

  const rcDefault =
    params.firebaserc && typeof params.firebaserc.projects === 'object' && params.firebaserc.projects
      ? String((params.firebaserc.projects as Record<string, unknown>).default || '').trim() || null
      : null;

  // Firebase / Firestore / RTDB
  const hasFirestoreDep =
    keys.some((k) => k.includes('@google-cloud/firestore') || k === 'firebase' || k === 'firebase-admin');
  const hasFirebaseConfig = files.some((f) => f.includes('firebase.json') || f.includes('.firebaserc'));
  const hasFirebaseEnv = envKeys.some((k) => k.startsWith('FIREBASE_') || k.startsWith('NEXT_PUBLIC_FIREBASE_') || k.startsWith('VITE_FIREBASE_'));
  if (hasFirestoreDep || hasFirebaseConfig || hasFirebaseEnv) {
    const authMode: ProjectDatabaseResource['authMode'] = keys.includes('firebase-admin')
      ? 'admin_sdk'
      : envKeys.some((k) => k.includes('WIF') || k.includes('OIDC'))
      ? 'workload_identity_oidc'
      : 'client_sdk';
    const fsDbId =
      params.firebaseJson &&
      params.firebaseJson.firestore &&
      typeof params.firebaseJson.firestore === 'object' &&
      !Array.isArray(params.firebaseJson.firestore)
        ? String((params.firebaseJson.firestore as Record<string, unknown>).database || '(default)')
        : '(default)';
    results.push({
      provider: 'firebase_firestore',
      status: 'DETECTED',
      evidence: `Phát hiện Firebase/Firestore từ ${[
        hasFirestoreDep ? 'dependencies' : null,
        hasFirebaseConfig ? 'firebase.json/.firebaserc' : null,
        hasFirebaseEnv ? 'env keys' : null,
      ]
        .filter(Boolean)
        .join(', ')} (chỉ chứng minh có trong mã nguồn — chưa xác minh runtime Production).`,
      gcpProjectId: rcDefault,
      firestoreDatabaseId: fsDbId,
      authMode,
    });
  }

  // Supabase / PostgreSQL
  const hasSupabaseDep = keys.some((k) => k.startsWith('@supabase/'));
  const hasSupabaseConfig = files.some((f) => f.includes('supabase/config.toml') || f.includes('supabase/migrations'));
  const hasSupabaseEnv = envKeys.some((k) => k.startsWith('SUPABASE_') || k.startsWith('VITE_SUPABASE_') || k.startsWith('NEXT_PUBLIC_SUPABASE_'));
  if (hasSupabaseDep || hasSupabaseConfig || hasSupabaseEnv) {
    results.push({
      provider: 'supabase_postgres',
      status: 'DETECTED',
      evidence: `Phát hiện Supabase từ ${[
        hasSupabaseDep ? 'dependencies' : null,
        hasSupabaseConfig ? 'supabase/' : null,
        hasSupabaseEnv ? 'env keys' : null,
      ]
        .filter(Boolean)
        .join(', ')}.`,
      authMode: 'server_env',
    });
  }

  // Neon Serverless PostgreSQL (isolated secondary provider detection; never overwrites Supabase)
  const hasNeonDep = keys.includes('@neondatabase/serverless');
  const hasNeonEnv = envKeys.some((k) => k.startsWith('NEON_'));
  if (hasNeonDep || hasNeonEnv) {
    results.push({
      provider: 'neon_postgres',
      status: 'DETECTED',
      evidence: `Phát hiện Neon PostgreSQL từ ${[
        hasNeonDep ? '@neondatabase/serverless' : null,
        hasNeonEnv ? 'NEON_* env keys' : null,
      ]
        .filter(Boolean)
        .join(', ')}.`,
      authMode: 'server_env',
    });
  }

  // Standalone PostgreSQL
  if (!hasSupabaseDep && !hasNeonDep && keys.some((k) => ['pg', 'postgres', 'drizzle-orm'].includes(k))) {
    results.push({
      provider: 'postgres',
      status: 'DETECTED',
      evidence: 'Phát hiện PostgreSQL driver/ORM trong dependencies.',
      authMode: 'server_env',
    });
  }

  // MySQL
  if (keys.some((k) => ['mysql', 'mysql2'].includes(k))) {
    results.push({
      provider: 'mysql',
      status: 'DETECTED_IN_SOURCE',
      evidence: 'Phát hiện MySQL driver trong dependencies.',
      authMode: 'server_env',
    });
  }

  // SQLite / LibSQL
  if (keys.some((k) => ['better-sqlite3', 'sqlite3', 'sql.js', '@libsql/client'].includes(k))) {
    results.push({
      provider: 'sqlite',
      status: 'DETECTED_IN_SOURCE',
      evidence: 'Phát hiện SQLite/LibSQL driver trong dependencies.',
      authMode: 'none',
    });
  }

  // MongoDB
  if (keys.some((k) => ['mongodb', 'mongoose'].includes(k))) {
    results.push({
      provider: 'mongodb',
      status: 'DETECTED_IN_SOURCE',
      evidence: 'Phát hiện MongoDB driver trong dependencies.',
      authMode: 'server_env',
    });
  }

  // Redis / Upstash
  if (keys.some((k) => ['redis', 'ioredis', '@upstash/redis'].includes(k)) || envKeys.some((k) => k.includes('REDIS_URL') || k.includes('UPSTASH_REDIS'))) {
    results.push({
      provider: 'redis',
      status: 'DETECTED_IN_SOURCE',
      evidence: 'Phát hiện Redis/Upstash trong dependencies hoặc env key names.',
      authMode: 'server_env',
    });
  }

  // External / generic DATABASE_URL
  if (results.length === 0 && envKeys.some((k) => k === 'DATABASE_URL' || k.endsWith('_DATABASE_URL'))) {
    results.push({
      provider: 'external',
      status: 'DETECTED_IN_SOURCE',
      evidence: 'Phát hiện biến DATABASE_URL trong .env.example (chưa rõ loại database cụ thể).',
      authMode: 'server_env',
    });
  }

  if (results.length === 0) {
    results.push({
      provider: 'unknown',
      status: 'UNKNOWN',
      evidence: 'Chưa phát hiện dấu hiệu database provider từ mã nguồn hoặc file cấu hình.',
      authMode: 'unknown',
    });
  }
  return results;
}

// --- TH80: Project-Level AI Provider Detection (zero system Gemini bleed!) ---

export function detectAiProvidersFromEvidence(params: {
  deps?: Record<string, unknown> | string[] | null;
  envKeyNames?: string[];
}): Array<{
  provider: 'gemini' | 'openai' | 'anthropic' | 'openai_compatible' | 'none' | 'unknown';
  mode: ProjectAiMode;
  evidence: string;
}> {
  const keys = Array.isArray(params.deps)
    ? params.deps.map((k) => String(k).toLowerCase())
    : params.deps && typeof params.deps === 'object'
    ? Object.keys(params.deps).map((k) => k.toLowerCase())
    : [];
  const envKeys = (params.envKeyNames || []).map((k) => k.toUpperCase());
  const out: Array<{
    provider: 'gemini' | 'openai' | 'anthropic' | 'openai_compatible' | 'none' | 'unknown';
    mode: ProjectAiMode;
    evidence: string;
  }> = [];

  if (keys.includes('@google/genai') || keys.includes('@google/generative-ai') || envKeys.some((k) => k.includes('GEMINI_API_KEY'))) {
    out.push({
      provider: 'gemini',
      mode: 'detected_in_source',
      evidence: 'Phát hiện SDK/env Gemini trong mã nguồn dự án (chưa xác minh runtime cấp dự án — không dùng key hệ thống).',
    });
  }
  if (keys.includes('openai') || envKeys.some((k) => k.includes('OPENAI_API_KEY'))) {
    out.push({
      provider: 'openai',
      mode: 'detected_in_source',
      evidence: 'Phát hiện SDK/env OpenAI trong mã nguồn dự án.',
    });
  }
  if (keys.includes('@anthropic-ai/sdk') || envKeys.some((k) => k.includes('ANTHROPIC_API_KEY'))) {
    out.push({
      provider: 'anthropic',
      mode: 'detected_in_source',
      evidence: 'Phát hiện SDK/env Anthropic trong mã nguồn dự án.',
    });
  }
  if (envKeys.some((k) => k.includes('OPENAI_BASE_URL') || k.includes('OPENAI_COMPATIBLE') || k.includes('OPENROUTER_API_KEY') || k.includes('GROQ_API_KEY'))) {
    out.push({
      provider: 'openai_compatible',
      mode: 'detected_in_source',
      evidence: 'Phát hiện biến môi trường OpenAI-compatible provider trong mã nguồn dự án.',
    });
  }
  if (out.length === 0) {
    out.push({
      provider: 'none',
      mode: 'not_required',
      evidence: 'Không phát hiện dependency AI trong mã nguồn — không yêu cầu Gemini.',
    });
  }
  return out;
}

// --- V3.5.1: PayOS Detection (read-only metadata & env key names only — NEVER activates real payments!) ---

const PAYOS_ENV_KEYS = ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY', 'PAYOS_WEBHOOK_URL'] as const;

export function detectPaymentProvidersFromEvidence(params: {
  deps?: Record<string, unknown> | string[] | null;
  envKeyNames?: string[];
}): PaymentProviderDetection[] {
  const keys = Array.isArray(params.deps)
    ? params.deps.map((k) => String(k).toLowerCase())
    : params.deps && typeof params.deps === 'object'
    ? Object.keys(params.deps).map((k) => k.toLowerCase())
    : [];
  const envKeys = (params.envKeyNames || []).map((k) => k.toUpperCase());

  const hasPayosDep = keys.some((k) => k === '@payos/node' || k === 'payos' || k.startsWith('@payos/'));
  const matchedEnvKeys = envKeys.filter((k) => PAYOS_ENV_KEYS.some((pk) => k === pk || k.includes('PAYOS_')));

  if (hasPayosDep || matchedEnvKeys.length > 0) {
    const detectedFrom = [
      hasPayosDep ? 'dependencies (@payos/node / payos)' : null,
      matchedEnvKeys.length > 0 ? `.env.example keys (${matchedEnvKeys.join(', ')})` : null,
    ].filter(Boolean) as string[];
    return [
      {
        provider: 'payos',
        status: 'DETECTED_IN_SOURCE',
        detectedFrom,
        envKeysFound: matchedEnvKeys,
        livePaymentsEnabled: false,
        note: `Phát hiện PayOS từ ${detectedFrom.join(' + ')}. Chỉ ghi nhận tên biến/dependency — KHÔNG đọc giá trị secret, KHÔNG kích hoạt thanh toán thật.`,
      },
    ];
  }

  return [
    {
      provider: 'none',
      status: 'NOT_REQUIRED',
      detectedFrom: [],
      envKeysFound: [],
      livePaymentsEnabled: false,
      note: 'Chưa phát hiện cấu hình PayOS trong dependencies hoặc .env.example.',
    },
  ];
}

// --- V3.5.1: Vercel HTTP 404 Root-Cause & Remediation Diagnosis ---

export function diagnoseVercelHttp404(params: {
  projectName?: string | null;
  projectId?: string | null;
  teamId?: string | null;
  teamSlug?: string | null;
  configuredTeamId?: string | null;
  configuredTeamSlug?: string | null;
}): { code: 'MISSING_TEAM_SCOPE' | 'TEAM_MISMATCH' | 'WRONG_IDENTIFIER' | 'UNKNOWN_404'; message: string; remediation: string } {
  const target = params.projectId || params.projectName || '(không rõ)';
  const hasProjectTeam = Boolean(params.teamId?.trim() || params.teamSlug?.trim());
  const hasEnvTeam = Boolean(params.configuredTeamId?.trim() || params.configuredTeamSlug?.trim());

  if (!hasProjectTeam && !hasEnvTeam) {
    return {
      code: 'MISSING_TEAM_SCOPE',
      message: `Vercel trả HTTP 404 cho "${target}" do thiếu Team ID / Team Slug khi truy vấn API.`,
      remediation: 'Bổ sung VERCEL_TEAM_ID hoặc VERCEL_TEAM_SLUG (hoặc chọn đúng team trong Project 360) rồi xác minh lại.',
    };
  }

  if (params.teamId && params.configuredTeamId && params.teamId.trim() !== params.configuredTeamId.trim()) {
    return {
      code: 'TEAM_MISMATCH',
      message: `Vercel trả HTTP 404 cho "${target}": Team ID của dự án (${params.teamId}) khác VERCEL_TEAM_ID cấu hình (${params.configuredTeamId}).`,
      remediation: 'Truy vấn đúng teamId gắn trên dự án (hoặc mở rộng quyền VERCEL_TOKEN cho cả hai team).',
    };
  }

  if (params.projectName && /\s|[A-Z]/.test(params.projectName)) {
    return {
      code: 'WRONG_IDENTIFIER',
      message: `Vercel trả HTTP 404 cho "${target}": tên project chứa chữ hoa hoặc khoảng trắng (Vercel API yêu cầu slug chữ thường hoặc prj_...).`,
      remediation: 'Dùng Vercel Project ID (prj_...) hoặc slug chữ thường chính xác lấy từ Universal Discovery.',
    };
  }

  return {
    code: 'WRONG_IDENTIFIER',
    message: `Vercel trả HTTP 404 cho "${target}" trong phạm vi ${params.teamId || params.teamSlug || params.configuredTeamId || params.configuredTeamSlug || 'personal'}. Có thể sai tên/Project ID hoặc dự án nằm ở team khác.`,
    remediation: 'Chạy Universal Vercel Discovery để lấy đúng Project ID, Team ID và liên kết lại trước khi xác minh.',
  };
}

// --- V3.5.2: Reverse Lookup GitHub Repo from Vercel Project (e.g. TIM014 pure-global-360) & Deep 404 Investigation ---

export async function reverseLookupRepoFromVercelProject(params: {
  vercelProjectNameOrId: string;
  vercelInventory?: UniversalVercelProjectEntry[];
  vercelToken?: string;
  teamId?: string | null;
  teamSlug?: string | null;
  fetcher?: FetchLike;
}): Promise<{
  found: boolean;
  vercelProject: UniversalVercelProjectEntry | null;
  repoFullName: string | null;
  githubRepoId: number | null;
  source: 'vercel_git_link' | 'prod_deploy_source' | 'inventory_none' | 'api_error';
  evidence: string;
}> {
  const query = String(params.vercelProjectNameOrId || '').trim().toLowerCase();
  if (!query) {
    return {
      found: false,
      vercelProject: null,
      repoFullName: null,
      githubRepoId: null,
      source: 'inventory_none',
      evidence: 'Chưa cung cấp tên hoặc Project ID Vercel để truy ngược.',
    };
  }
  const inv = params.vercelInventory || [];
  let entry = inv.find((p) => p.id.toLowerCase() === query || p.name.toLowerCase() === query) || null;
  if (!entry) {
    const partial = inv.filter((p) => p.name.toLowerCase().includes(query) || p.domains.some((d) => d.toLowerCase().includes(query)));
    if (partial.length === 1) entry = partial[0];
  }

  // Fallback to direct Vercel API query by ID/name with explicit team scope when token available
  if (!entry && params.vercelToken?.trim()) {
    const fetcher = params.fetcher || fetch;
    const url = new URL(`https://api.vercel.com/v9/projects/${encodeURIComponent(params.vercelProjectNameOrId.trim())}`);
    if (params.teamId?.trim()) url.searchParams.set('teamId', params.teamId.trim());
    else if (params.teamSlug?.trim()) url.searchParams.set('slug', params.teamSlug.trim());
    try {
      const res = await fetcher(url, {
        headers: { Authorization: `Bearer ${params.vercelToken.trim()}` },
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      });
      if (res.ok) {
        const raw = (await res.json()) as Record<string, unknown>;
        entry = normalizeVercelProjectItem(raw, params.teamId?.trim() || null, params.teamSlug?.trim() || null);
      } else {
        return {
          found: false,
          vercelProject: null,
          repoFullName: null,
          githubRepoId: null,
          source: 'api_error',
          evidence: `Vercel trả HTTP ${res.status} khi truy ngược "${params.vercelProjectNameOrId}".`,
        };
      }
    } catch (err) {
      return {
        found: false,
        vercelProject: null,
        repoFullName: null,
        githubRepoId: null,
        source: 'api_error',
        evidence: redactSecrets(err instanceof Error ? err.message : String(err)),
      };
    }
  }

  if (!entry) {
    return {
      found: false,
      vercelProject: null,
      repoFullName: null,
      githubRepoId: null,
      source: 'inventory_none',
      evidence: `Không tìm thấy Vercel project "${params.vercelProjectNameOrId}" trong phạm vi được cấp quyền.`,
    };
  }
  if (entry.repoFullName) {
    return {
      found: true,
      vercelProject: entry,
      repoFullName: entry.repoFullName,
      githubRepoId: entry.githubRepoId ?? null,
      source: 'vercel_git_link',
      evidence: `Truy ngược từ Vercel Git Link của ${entry.name}${entry.githubRepoId ? ` (GitHub ID #${entry.githubRepoId})` : ''}: ${entry.repoFullName}.`,
    };
  }
  if (entry.sourceRepoFullName) {
    return {
      found: true,
      vercelProject: entry,
      repoFullName: entry.sourceRepoFullName,
      githubRepoId: entry.githubRepoId ?? null,
      source: 'prod_deploy_source',
      evidence: `Truy ngược từ Production deployment metadata của ${entry.name}: ${entry.sourceRepoFullName}.`,
    };
  }
  return {
    found: true,
    vercelProject: entry,
    repoFullName: null,
    githubRepoId: null,
    source: 'inventory_none',
    evidence: `Đã tìm thấy Vercel project "${entry.name}" (${entry.id}) nhưng không có Git Link hoặc commit repo metadata.`,
  };
}

// --- V3.5.3: Exponential Backoff Fetch Helper (retries 429/5xx/timeout; NEVER retries 401/403/404) ---

export async function fetchWithRetryBackoff(
  fetcher: FetchLike,
  url: string | URL,
  init: RequestInit,
  options?: { maxRetries?: number; baseDelayMs?: number }
): Promise<Response> {
  const maxRetries = Math.max(0, Math.min(3, options?.maxRetries ?? 2));
  const baseDelayMs = Math.max(10, Math.min(2_000, options?.baseDelayMs ?? 150));
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetcher(url, init);
      if (res.status === 401 || res.status === 403 || res.status === 404) return res;
      if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
        const retryAfterRaw = res.headers?.get?.('retry-after');
        const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
        const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(2_000, Math.round(retryAfterSec * 1_000))
          : Math.min(2_000, baseDelayMs * 2 ** attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delayMs = Math.min(2_000, baseDelayMs * 2 ** attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Request failed after retry/backoff.');
}

// --- V3.5.4: Direct GitHub Repository Lookup by Numeric ID (handles repos missing from inventory cache) ---

export async function fetchGithubRepositoryById(params: {
  githubRepoId: number;
  githubToken?: string;
  fetcher?: FetchLike;
}): Promise<{
  found: boolean;
  accessStatus: 'accessible' | 'not_found' | 'forbidden' | 'token_missing';
  repository: {
    githubRepoId: number;
    owner: string;
    name: string;
    fullName: string;
    url: string;
    defaultBranch: string;
    visibility: 'public' | 'private';
    language: string;
    description: string;
    pushedAt: string | null;
    updatedAt: string;
  } | null;
  httpStatus: number | null;
  evidence: string;
}> {
  const repoId = Number(params.githubRepoId);
  if (!Number.isInteger(repoId) || repoId <= 0) {
    return {
      found: false,
      accessStatus: 'not_found',
      repository: null,
      httpStatus: null,
      evidence: `GitHub repository ID không hợp lệ: ${String(params.githubRepoId)}.`,
    };
  }
  const token = (params.githubToken || '').trim();
  const fetcher = params.fetcher || fetch;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'TIM-TECH-HUB/3.8.2.1',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetchWithRetryBackoff(
      fetcher,
      `https://api.github.com/repositories/${repoId}`,
      { headers, redirect: 'error', signal: AbortSignal.timeout(8_000) },
      { maxRetries: 1, baseDelayMs: 120 }
    );
    if (res.status === 404) {
      return {
        found: false,
        accessStatus: token ? 'not_found' : 'token_missing',
        repository: null,
        httpStatus: 404,
        evidence: token
          ? `GitHub trả HTTP 404 cho repository ID #${repoId} (không tồn tại hoặc token không có quyền truy cập private repo).`
          : `Chưa có GITHUB_TOKEN — không thể kiểm tra private repository ID #${repoId}.`,
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        found: false,
        accessStatus: 'forbidden',
        repository: null,
        httpStatus: res.status,
        evidence: `GitHub trả HTTP ${res.status} khi truy vấn repository ID #${repoId} — kiểm tra quyền truy cập của token.`,
      };
    }
    if (!res.ok) {
      return {
        found: false,
        accessStatus: 'not_found',
        repository: null,
        httpStatus: res.status,
        evidence: `GitHub trả HTTP ${res.status} khi truy vấn repository ID #${repoId}.`,
      };
    }
    const r = (await res.json()) as Record<string, unknown>;
    const fullName = String(r.full_name || '').trim();
    if (!fullName) {
      return {
        found: false,
        accessStatus: 'not_found',
        repository: null,
        httpStatus: res.status,
        evidence: `GitHub API không trả về full_name cho repository ID #${repoId}.`,
      };
    }
    return {
      found: true,
      accessStatus: 'accessible',
      httpStatus: res.status,
      repository: {
        githubRepoId: Number(r.id || repoId),
        owner: String((r.owner as { login?: string } | undefined)?.login || fullName.split('/')[0] || ''),
        name: String(r.name || fullName.split('/')[1] || ''),
        fullName,
        url: String(r.html_url || `https://github.com/${fullName}`),
        defaultBranch: String(r.default_branch || 'main'),
        visibility: r.private ? 'private' : 'public',
        language: String(r.language || 'Unknown'),
        description: String(r.description || ''),
        pushedAt: r.pushed_at ? String(r.pushed_at) : null,
        updatedAt: String(r.updated_at || new Date().toISOString()),
      },
      evidence: `Đã xác minh quyền truy cập GitHub repository ID #${repoId}: ${fullName} (${r.private ? 'private' : 'public'}).`,
    };
  } catch (err) {
    return {
      found: false,
      accessStatus: token ? 'not_found' : 'token_missing',
      repository: null,
      httpStatus: null,
      evidence: redactSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}

// --- V3.5.3 / V3.5.4: Unified Inventory Candidate Resolver (supports Vercel reverse lookup & GitHub ID!) ---

export function resolveCandidateFromInventory(params: {
  projectCode: string;
  projectName: string;
  repositories: Array<{ id?: string; githubRepoId?: number | null; fullName: string; name?: string }>;
  vercelInventory: UniversalVercelProjectEntry[];
  vercelProjectHint?: string | null;
  preferredCandidateRepo?: string | null;
  discoveredRepoFullName?: string | null;
  discoveredGithubRepoId?: number | null;
}): {
  status: 'FOUND_SINGLE' | 'AMBIGUOUS' | 'UNKNOWN';
  repoCandidates: string[];
  vercelCandidates: UniversalVercelProjectEntry[];
  matchedGithubRepoId: number | null;
  source: 'vercel_git_link' | 'prod_deploy_source' | 'github_id_cache' | 'preferred_candidate' | 'inventory_name' | 'none';
  evidence: string;
  checkpointInstruction: string | null;
} {
  const token = params.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '').trim();
  const vcHint = String(params.vercelProjectHint || '').trim().toLowerCase();

  // Priority 1: Already-discovered repository from Vercel reverse lookup / GitHub ID lookup
  if (params.discoveredRepoFullName?.trim()) {
    const discRepo = params.discoveredRepoFullName.trim();
    const matchedVc = vcHint
      ? params.vercelInventory.filter((v) => v.name.toLowerCase() === vcHint || v.id.toLowerCase() === vcHint)
      : params.vercelInventory.filter((v) => (v.repoFullName || '').toLowerCase() === discRepo.toLowerCase());
    return {
      status: 'FOUND_SINGLE',
      repoCandidates: [discRepo],
      vercelCandidates: matchedVc,
      matchedGithubRepoId: params.discoveredGithubRepoId ?? null,
      source: 'vercel_git_link',
      evidence: `Đối chiếu thống nhất từ Vercel reverse lookup: ${discRepo}${params.discoveredGithubRepoId ? ` (GitHub ID #${params.discoveredGithubRepoId})` : ''}.`,
      checkpointInstruction: `Owner nhấn “Xác nhận repository tìm được” (${discRepo}) cho ${params.projectCode} — không cần tìm lại trong dropdown.`,
    };
  }

  // Priority 2: Numeric GitHub repo ID match in inventory cache
  if (params.discoveredGithubRepoId) {
    const byId = params.repositories.find((r) => r.githubRepoId === params.discoveredGithubRepoId);
    if (byId) {
      return {
        status: 'FOUND_SINGLE',
        repoCandidates: [byId.fullName],
        vercelCandidates: vcHint
          ? params.vercelInventory.filter((v) => v.name.toLowerCase() === vcHint || v.id.toLowerCase() === vcHint)
          : [],
        matchedGithubRepoId: params.discoveredGithubRepoId,
        source: 'github_id_cache',
        evidence: `Khớp trực tiếp GitHub ID #${params.discoveredGithubRepoId}: ${byId.fullName}.`,
        checkpointInstruction: `Owner xác nhận liên kết ${byId.fullName} cho ${params.projectCode}.`,
      };
    }
  }

  // Priority 3: Vercel project hint reverse lookup inside live Vercel inventory (solves PureOils TIM014!)
  if (vcHint) {
    const hintMatches = params.vercelInventory.filter(
      (v) => v.id.toLowerCase() === vcHint || v.name.toLowerCase() === vcHint
    );
    if (hintMatches.length === 1) {
      const vc = hintMatches[0];
      const linkedRepo = vc.repoFullName || vc.sourceRepoFullName || null;
      if (linkedRepo) {
        return {
          status: 'FOUND_SINGLE',
          repoCandidates: [linkedRepo],
          vercelCandidates: [vc],
          matchedGithubRepoId: vc.githubRepoId ?? null,
          source: vc.repoFullName ? 'vercel_git_link' : 'prod_deploy_source',
          evidence: `Truy ngược từ Vercel project "${vc.name}" (${vc.repoFullName ? 'Git Link' : 'Production deploy'}): ${linkedRepo}${vc.githubRepoId ? ` (GitHub ID #${vc.githubRepoId})` : ''}.`,
          checkpointInstruction: `Owner nhấn “Xác nhận repository tìm được” (${linkedRepo}) cho ${params.projectCode}.`,
        };
      }
    }
  }

  // Priority 4: Preferred canonical candidate repo (never auto-verified)
  if (params.preferredCandidateRepo?.trim()) {
    const pref = params.preferredCandidateRepo.trim();
    return {
      status: 'FOUND_SINGLE',
      repoCandidates: [pref],
      vercelCandidates: vcHint
        ? params.vercelInventory.filter((v) => v.name.toLowerCase() === vcHint || v.id.toLowerCase() === vcHint)
        : [],
      matchedGithubRepoId: params.repositories.find((r) => r.fullName.toLowerCase() === pref.toLowerCase())?.githubRepoId ?? null,
      source: 'preferred_candidate',
      evidence: `Có ứng viên ưu tiên cho ${params.projectCode}: ${pref} (chưa mặc định xác minh).`,
      checkpointInstruction: `Owner xác nhận liên kết ${pref} cho ${params.projectCode} hoặc chọn repository khác.`,
    };
  }

  // Priority 5: Name-token inventory search (never auto-links when ambiguous or unknown)
  const repoMatches = token.length >= 3
    ? params.repositories
        .filter((r) => r.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(token))
        .map((r) => r.fullName)
    : [];
  const vcMatches = token.length >= 3
    ? params.vercelInventory.filter(
        (v) =>
          v.name.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(token) ||
          (v.repoFullName || '').toLowerCase().replace(/[^a-z0-9]+/g, '').includes(token)
      )
    : [];

  if (repoMatches.length === 0 && vcMatches.length === 0) {
    return {
      status: 'UNKNOWN',
      repoCandidates: [],
      vercelCandidates: [],
      matchedGithubRepoId: null,
      source: 'none',
      evidence: `Không tìm thấy bằng chứng repository hay Vercel project khớp "${params.projectName}" (${params.projectCode}) trong inventory hiện hữu.`,
      checkpointInstruction: `Owner có thể: (1) Chỉ định repository chính thức, (2) Đánh dấu tạm chưa có mã nguồn, hoặc (3) Tạm hoãn thiết lập cho ${params.projectCode}.`,
    };
  }
  if (repoMatches.length === 1 && vcMatches.length <= 1) {
    const matched = params.repositories.find((r) => r.fullName === repoMatches[0]);
    return {
      status: 'FOUND_SINGLE',
      repoCandidates: repoMatches,
      vercelCandidates: vcMatches,
      matchedGithubRepoId: matched?.githubRepoId ?? vcMatches[0]?.githubRepoId ?? null,
      source: 'inventory_name',
      evidence: `Phát hiện 1 ứng viên inventory khớp ${params.projectCode}: ${repoMatches[0]}${vcMatches[0] ? ` (Vercel: ${vcMatches[0].name})` : ''}.`,
      checkpointInstruction: `Cần Owner xác nhận liên kết ${repoMatches[0]} cho ${params.projectCode} trước khi xác minh live.`,
    };
  }
  return {
    status: 'AMBIGUOUS',
    repoCandidates: repoMatches,
    vercelCandidates: vcMatches,
    matchedGithubRepoId: null,
    source: 'inventory_name',
    evidence: `Tìm thấy ${repoMatches.length} repo và ${vcMatches.length} Vercel project khớp một phần "${params.projectName}".`,
    checkpointInstruction: `Owner chọn đúng 1 repository chính thức cho ${params.projectCode} — hệ thống không tự đoán theo tên.`,
  };
}

export async function investigateVercel404ForProject(params: {
  project: Project;
  vercelToken?: string;
  env?: NodeJS.ProcessEnv;
  fetcher?: FetchLike;
}): Promise<{
  projectCode: string;
  queriedProjectId: string | null;
  queriedProjectName: string | null;
  projectTeamId: string | null;
  projectTeamSlug: string | null;
  configuredTeamId: string | null;
  configuredTeamSlug: string | null;
  causeCode: 'MISSING_TEAM_SCOPE' | 'TEAM_MISMATCH' | 'WRONG_IDENTIFIER' | 'FOUND_IN_OTHER_SCOPE' | 'TOKEN_MISSING' | 'TOKEN_INVALID' | 'UNKNOWN_404';
  scopesChecked: number;
  projectsDiscovered: number;
  matchedElsewhere: UniversalVercelProjectEntry | null;
  diagnosis: string;
  remediation: string;
}> {
  const env = params.env ?? process.env;
  const resCfg = params.project.resources;
  const queriedProjectId = resCfg?.vercel.vercelProjectId || null;
  const queriedProjectName = resCfg?.vercel.projectName || null;
  const projectTeamId = resCfg?.vercel.teamId || null;
  const projectTeamSlug = resCfg?.vercel.teamSlug || null;
  const configuredTeamId = env.VERCEL_TEAM_ID?.trim() || null;
  const configuredTeamSlug = env.VERCEL_TEAM_SLUG?.trim() || null;
  const token = (params.vercelToken ?? env.VERCEL_TOKEN ?? '').trim();

  if (!token) {
    return {
      projectCode: params.project.code,
      queriedProjectId,
      queriedProjectName,
      projectTeamId,
      projectTeamSlug,
      configuredTeamId,
      configuredTeamSlug,
      causeCode: 'TOKEN_MISSING',
      scopesChecked: 0,
      projectsDiscovered: 0,
      matchedElsewhere: null,
      diagnosis: 'Chưa cấu hình VERCEL_TOKEN phía server nên không thể điều tra trực tiếp HTTP 404.',
      remediation: 'Cấu hình VERCEL_TOKEN có quyền đọc User/Teams/Projects rồi chạy lại điều tra.',
    };
  }

  const universal = await discoverVercelAllTeamsAndProjects(token, { env, fetcher: params.fetcher });
  if (universal.diagnosisCode === 'TOKEN_INVALID') {
    return {
      projectCode: params.project.code,
      queriedProjectId,
      queriedProjectName,
      projectTeamId,
      projectTeamSlug,
      configuredTeamId,
      configuredTeamSlug,
      causeCode: 'TOKEN_INVALID',
      scopesChecked: universal.teamsChecked.length,
      projectsDiscovered: 0,
      matchedElsewhere: null,
      diagnosis: universal.diagnosis,
      remediation: universal.checkpointReason || 'Gia hạn hoặc cấp lại VERCEL_TOKEN hợp lệ.',
    };
  }

  const match = matchVercelProjectForRepo({
    inventory: universal.projects,
    githubRepoId: resCfg?.github.githubRepoId,
    repoFullName: resCfg?.github.repoFullName || params.project.repository,
    commitSha: resCfg?.github.latestCommitSha,
    branch: resCfg?.github.branch,
    domain: resCfg?.vercel.domain || params.project.domain,
    projectNameHint: queriedProjectName || params.project.name,
  });

  if (match.project) {
    return {
      projectCode: params.project.code,
      queriedProjectId,
      queriedProjectName,
      projectTeamId,
      projectTeamSlug,
      configuredTeamId,
      configuredTeamSlug,
      causeCode: 'FOUND_IN_OTHER_SCOPE',
      scopesChecked: universal.teamsChecked.length,
      projectsDiscovered: universal.projects.length,
      matchedElsewhere: match.project,
      diagnosis: `Đã tìm thấy "${match.project.name}" (${match.project.id}) tại phạm vi ${match.project.teamId || match.project.teamSlug || 'personal'} bằng quy tắc ${match.matchRule}.`,
      remediation: 'Cập nhật lại Project ID và Team ID trên hồ sơ dự án để tránh lỗi HTTP 404.',
    };
  }

  const diag = diagnoseVercelHttp404({
    projectName: queriedProjectName,
    projectId: queriedProjectId,
    teamId: projectTeamId,
    teamSlug: projectTeamSlug,
    configuredTeamId,
    configuredTeamSlug,
  });

  return {
    projectCode: params.project.code,
    queriedProjectId,
    queriedProjectName,
    projectTeamId,
    projectTeamSlug,
    configuredTeamId,
    configuredTeamSlug,
    causeCode: diag.code,
    scopesChecked: universal.teamsChecked.length,
    projectsDiscovered: universal.projects.length,
    matchedElsewhere: null,
    diagnosis: `${diag.message} (Đã quét ${universal.teamsChecked.length} phạm vi, ${universal.projects.length} project.)`,
    remediation: diag.remediation,
  };
}

// --- TH77: Repository-First Auto Discovery ---

export function extractEnvKeyNamesFromExample(rawContent: string): string[] {
  const names = new Set<string>();
  for (const line of String(rawContent || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const m = trimmed.match(/^(?:export\s+)?([A-Z][A-Z0-9_]{1,64})\s*=/);
    if (m) names.add(m[1]);
  }
  return [...names].slice(0, 80);
}

export async function discoverProjectFromRepository(params: {
  project: Project;
  repoFullName: string;
  branch?: string;
  githubToken?: string;
  vercelInventory?: UniversalVercelProjectEntry[];
  forceFreshCi?: boolean;
  fetcher?: FetchLike;
}): Promise<RepositoryDiscoveryReport> {
  const { project } = params;
  const repoFullName = params.repoFullName.trim();
  let branch = (params.branch || project.resources?.github.branch || 'main').trim() || 'main';
  let defaultBranch: string | null = project.resources?.github.defaultBranch || null;
  let githubRepoId: number | null = project.resources?.github.githubRepoId ?? null;
  let ciStatus: 'success' | 'failure' | 'pending' | 'unknown' = project.resources?.github.ciStatus || 'unknown';
  const fetcher = params.fetcher || fetch;
  const discoveredAt = new Date().toISOString();

  let sourceVersion: string | null = project.resources?.github.sourceVersion || null;
  let latestCommitSha: string | null = project.resources?.github.latestCommitSha || null;
  let deps: Record<string, unknown> = {};
  let configFilesDetected: string[] = [];
  let envKeyNames: string[] = [];
  let firebaserc: Record<string, unknown> | null = null;
  let firebaseJson: Record<string, unknown> | null = null;
  let evidenceLevel: RepositoryDiscoveryReport['evidenceLevel'] = 'snapshot_only';

  // Local workspace shortcut strictly for TIM001 (TTH-V1)
  if (project.code.toUpperCase() === 'TIM001' && /\/tth-v1$/i.test(repoFullName)) {
    const ws = readWorkspacePackageEvidence();
    if (ws.sourceVersion) sourceVersion = ws.sourceVersion;
    if (ws.detectedStack.length > 0) {
      evidenceLevel = 'local_workspace';
    }
  }

  // Live GitHub discovery (reads metadata, repoId, default_branch, CI status by commit SHA, package.json, config filenames, .env.example names only!)
  const ghHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'TIM-TECH-HUB/3.8.2.1',
    ...(params.forceFreshCi ? { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } : {}),
    ...(params.githubToken?.trim() ? { Authorization: `Bearer ${params.githubToken.trim()}` } : {}),
  };

  if (repoFullName.includes('/')) {
    try {
      const repoRes = await fetcher(`https://api.github.com/repos/${repoFullName}`, {
        headers: ghHeaders,
        redirect: 'error',
        signal: AbortSignal.timeout(7_000),
      });
      if (repoRes.ok) {
        evidenceLevel = 'live_api';
        const repoJson = (await repoRes.json()) as { id?: number; default_branch?: string };
        if (typeof repoJson.id === 'number' && Number.isFinite(repoJson.id)) {
          githubRepoId = repoJson.id;
        }
        if (typeof repoJson.default_branch === 'string' && repoJson.default_branch.trim()) {
          defaultBranch = repoJson.default_branch.trim();
          if (!params.branch?.trim()) branch = defaultBranch;
        }

        const contentsRes = await fetcher(
          `https://api.github.com/repos/${repoFullName}/contents?ref=${encodeURIComponent(branch)}`,
          { headers: ghHeaders, redirect: 'error', signal: AbortSignal.timeout(7_000) }
        );
        if (contentsRes.ok) {
          const list = (await contentsRes.json()) as Array<{ name?: string; type?: string }>;
          if (Array.isArray(list)) {
            configFilesDetected = list
              .map((i) => String(i.name || ''))
              .filter((n) => /^(package\.json|vercel\.json|firebase\.json|\.firebaserc|next\.config\.|vite\.config\.|supabase|prisma|\.env\.example)/i.test(n));
          }
        }

        const commitRes = await fetcher(
          `https://api.github.com/repos/${repoFullName}/commits/${encodeURIComponent(branch)}`,
          { headers: ghHeaders, redirect: 'error', signal: AbortSignal.timeout(7_000) }
        );
        if (commitRes.ok) {
          const cJson = (await commitRes.json()) as { sha?: string };
          if (typeof cJson.sha === 'string') latestCommitSha = cJson.sha;
        }

        // CI status via GitHub Actions runs filtered by commit SHA when known (solves TIM003 stale cache!)
        try {
          const ciBust = params.forceFreshCi ? `&_ts=${Date.now()}` : '';
          const ciFilter = latestCommitSha
            ? `head_sha=${encodeURIComponent(latestCommitSha)}`
            : `branch=${encodeURIComponent(branch)}`;
          const ciRes = await fetchWithRetryBackoff(
            fetcher,
            `https://api.github.com/repos/${repoFullName}/actions/runs?${ciFilter}&per_page=1${ciBust}`,
            { headers: ghHeaders, redirect: 'error', signal: AbortSignal.timeout(5_000) },
            { maxRetries: 1, baseDelayMs: 120 }
          );
          if (ciRes.ok) {
            const ciJson = (await ciRes.json()) as {
              workflow_runs?: Array<{ status?: string; conclusion?: string | null; head_sha?: string }>;
            };
            const latestRun = ciJson.workflow_runs?.[0];
            if (latestRun) {
              if (latestRun.conclusion === 'success') ciStatus = 'success';
              else if (latestRun.conclusion === 'failure' || latestRun.conclusion === 'timed_out') ciStatus = 'failure';
              else if (latestRun.status === 'queued' || latestRun.status === 'in_progress') ciStatus = 'pending';
            }
          }
        } catch {
          // Keep existing/unknown CI status
        }

        const readJsonFile = async (filePath: string) => {
          const r = await fetcher(
            `https://api.github.com/repos/${repoFullName}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,
            {
              headers: { ...ghHeaders, Accept: 'application/vnd.github.raw+json' },
              redirect: 'error',
              signal: AbortSignal.timeout(7_000),
            }
          );
          if (!r.ok) return null;
          return r.text();
        };

        const pkgText = await readJsonFile('package.json');
        if (pkgText) {
          const pkg = JSON.parse(pkgText) as {
            version?: string;
            dependencies?: Record<string, string>;
            devDependencies?: Record<string, string>;
          };
          if (typeof pkg.version === 'string' && pkg.version.trim()) sourceVersion = pkg.version.trim();
          deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
        }

        if (configFilesDetected.includes('.env.example')) {
          const envText = await readJsonFile('.env.example');
          if (envText) envKeyNames = extractEnvKeyNamesFromExample(envText);
        }
        if (configFilesDetected.includes('.firebaserc')) {
          const rcText = await readJsonFile('.firebaserc');
          if (rcText) firebaserc = JSON.parse(rcText) as Record<string, unknown>;
        }
        if (configFilesDetected.includes('firebase.json')) {
          const fjText = await readJsonFile('firebase.json');
          if (fjText) firebaseJson = JSON.parse(fjText) as Record<string, unknown>;
        }
      }
    } catch {
      // Keep honest snapshot/local_workspace fallback
    }
  }

  const stackCheck =
    Object.keys(deps).length > 0
      ? detectStackFromDependencies(deps)
      : project.resources?.github.verifiedStack?.length
      ? { stack: project.resources.github.verifiedStack, confidence: 'VERIFIED' as const }
      : { stack: [] as string[], confidence: 'UNKNOWN' as const };

  // Also include project's already-known database hint when GitHub token is absent
  const dbProviders =
    Object.keys(deps).length > 0 || configFilesDetected.length > 0
      ? detectDatabaseProvidersFromEvidence({ deps, configFiles: configFilesDetected, firebaserc, firebaseJson, envKeyNames })
      : project.resources?.database && project.resources.database.provider !== 'unknown'
      ? [{
          provider: project.resources.database.provider,
          status: project.resources.database.status,
          evidence: project.resources.database.note || `Từ hồ sơ dự án (${project.resources.database.provider}).`,
          gcpProjectId: project.resources.database.gcpProjectId || null,
          firestoreDatabaseId: project.resources.database.firestoreDatabaseId || null,
          firebaseAppId: project.resources.database.firebaseAppId || null,
          authMode: project.resources.database.authMode || 'unknown',
        }]
      : [{
          provider: 'unknown' as DatabaseProviderKind,
          status: 'UNKNOWN' as DatabaseResourceStatus,
          evidence: 'Chưa đọc được package.json / file cấu hình để xác định database.',
          authMode: 'unknown' as const,
        }];

  const aiProviders =
    Object.keys(deps).length > 0 || envKeyNames.length > 0
      ? detectAiProvidersFromEvidence({ deps, envKeyNames })
      : [{
          provider: (project.resources?.gemini.provider === 'gemini' && project.resources.gemini.status === 'verified' ? 'gemini' : 'unknown') as 'gemini' | 'unknown',
          mode: (project.resources?.aiMode || 'not_required') as ProjectAiMode,
          evidence: 'Chưa quét được dependencies AI từ repository.',
        }];

  const paymentProviders =
    Object.keys(deps).length > 0 || envKeyNames.length > 0
      ? detectPaymentProvidersFromEvidence({ deps, envKeyNames })
      : project.resources?.payments
      ? [project.resources.payments]
      : [{
          provider: 'unknown' as const,
          status: 'UNKNOWN' as const,
          detectedFrom: [],
          envKeysFound: [],
          livePaymentsEnabled: false as const,
          note: 'Chưa đọc được package.json / .env.example để phát hiện PayOS.',
        }];

  const vercelInventory = params.vercelInventory || [];
  const vercelMatch =
    vercelInventory.length > 0
      ? matchVercelProjectForRepo({
          inventory: vercelInventory,
          vercelProjectId: project.resources?.vercel.vercelProjectId || null,
          githubRepoId,
          repoFullName,
          commitSha: latestCommitSha,
          branch,
          domain:
            project.resources?.vercel.domain ||
            project.domain ||
            (project.code.toUpperCase() === 'TIM014' ? 'pure-global-360.vercel.app' : ''),
          projectNameHint: project.resources?.vercel.projectName,
        })
      : {
          status: 'unknown' as const,
          project: null,
          candidates: [],
          reason: 'Chưa tải được Vercel Inventory (cần kiểm tra quyền VERCEL_TOKEN).',
          matchRule: 'none' as VercelMatchRule,
          confidence: 0,
          autoLinkSafe: false,
        };

  const deploymentVersion = vercelMatch.project?.latestDeploymentId || project.resources?.vercel.deploymentVersion || null;
  const vStatus = computeVersionStatus({
    ...project,
    resources: project.resources
      ? {
          ...project.resources,
          github: { ...project.resources.github, sourceVersion },
          vercel: { ...project.resources.vercel, deploymentVersion },
        }
      : undefined,
  });
  const versionMismatch = Boolean(
    sourceVersion && normalizeVersionToken(sourceVersion) !== normalizeVersionToken(project.version)
  ) || vStatus.mismatch;

  const proposedServices = new Set<string>(['github']);
  if (vercelMatch.status === 'matched' || project.resources?.vercel.projectName) proposedServices.add('vercel');
  for (const db of dbProviders) {
    if (db.provider === 'supabase_postgres') proposedServices.add('supabase');
    if (db.provider === 'firebase_firestore' || db.provider === 'firebase_rtdb') proposedServices.add('firebase');
  }
  for (const ai of aiProviders) {
    if (ai.provider === 'gemini' && ai.mode === 'detected_in_source') proposedServices.add('gemini');
    if (ai.provider === 'openai') proposedServices.add('openai');
    if (ai.provider === 'anthropic') proposedServices.add('anthropic');
  }

  return {
    projectId: project.id,
    projectCode: project.code,
    repoFullName,
    branch,
    defaultBranch,
    githubRepoId,
    sourceVersion,
    profileVersion: project.version,
    deploymentVersion,
    versionMismatch,
    versionMismatchNote: vStatus.note,
    latestCommitSha: vercelMatch.project?.latestCommitSha || latestCommitSha,
    ciStatus,
    detectedStack: stackCheck.stack,
    databaseProviders: dbProviders,
    aiProviders,
    paymentProviders,
    envKeyNames,
    configFilesDetected,
    vercelMatch,
    proposedServices: [...proposedServices],
    evidenceLevel,
    discoveredAt,
  };
}

// --- TH86: Global Resource Inventory ---

export function buildGlobalResourceInventory(
  store: HubStore,
  vercelInventory?: UniversalVercelProjectEntry[],
  vercelReport?: UniversalVercelDiscoveryReport | null
): GlobalInventoryReport {
  const activeProjects = store.projects.filter((p) => !p.isDeleted);
  const vcList = vercelInventory || vercelReport?.projects || [];

  const repoToProjects = new Map<string, string[]>();
  for (const p of activeProjects) {
    const repo = (p.resources?.github.repoFullName || p.repository || '').toLowerCase();
    if (!repo) continue;
    repoToProjects.set(repo, [...(repoToProjects.get(repo) || []), p.code]);
  }

  const githubItems = store.repositories.map((r) => {
    const codes = repoToProjects.get(r.fullName.toLowerCase()) || [];
    const link = store.projectRepositoryLinks.find((l) => l.repositoryId === r.id);
    return {
      id: r.id,
      name: r.fullName,
      state: (codes.length > 1 ? 'duplicate' : codes.length === 1 ? 'linked' : 'unlinked') as
        | 'linked'
        | 'unlinked'
        | 'duplicate'
        | 'ambiguous',
      projectCodes: codes,
      role: link?.role || 'unassigned',
    };
  });

  const vercelItems: GlobalInventoryReport['categories']['vercel'] = [];
  const seenVcIds = new Set<string>();
  const seenVcNames = new Set<string>();
  for (const v of vcList) {
    const idKey = (v.id || v.name).toLowerCase();
    if (seenVcIds.has(idKey)) continue;
    seenVcIds.add(idKey);
    seenVcNames.add(v.name.toLowerCase());
    const codes = activeProjects
      .filter(
        (p) =>
          (p.resources?.vercel.vercelProjectId && p.resources.vercel.vercelProjectId === v.id) ||
          (p.resources?.vercel.projectName && p.resources.vercel.projectName.toLowerCase() === v.name.toLowerCase())
      )
      .map((p) => p.code);
    vercelItems.push({
      id: v.id,
      name: v.name,
      teamId: v.teamId,
      repoFullName: v.repoFullName,
      domain: v.domains[0] || null,
      state: codes.length > 0 ? 'linked' : 'unlinked',
      projectCodes: codes,
    });
  }
  for (const d of store.deployments) {
    const idKey = (d.vercelProjectId || d.vercelProjectName).toLowerCase();
    if (seenVcIds.has(idKey) || seenVcNames.has(d.vercelProjectName.toLowerCase())) continue;
    seenVcIds.add(idKey);
    const codes = activeProjects
      .filter((p) => p.id === d.projectId || p.resources?.vercel.projectName.toLowerCase() === d.vercelProjectName.toLowerCase())
      .map((p) => p.code);
    vercelItems.push({
      id: d.vercelProjectId || d.id,
      name: d.vercelProjectName,
      teamId: null,
      repoFullName: d.repositoryFullName || null,
      domain: d.deploymentUrl || null,
      state: codes.length > 0 ? 'linked' : 'unlinked',
      projectCodes: codes,
    });
  }

  const supabaseMap = new Map<string, string[]>();
  const firebaseMap = new Map<string, string[]>();
  const gcpMap = new Map<string, string[]>();
  const domainMap = new Map<string, string[]>();

  for (const p of activeProjects) {
    const sbRef = p.resources?.supabase.projectRef || p.resources?.database?.supabaseProjectRef;
    if (sbRef) supabaseMap.set(sbRef, [...(supabaseMap.get(sbRef) || []), p.code]);

    const db = p.resources?.database;
    if (db && (db.provider === 'firebase_firestore' || db.provider === 'firebase_rtdb')) {
      const key = db.gcpProjectId || db.firebaseAppId || `${p.code}:firebase-detected`;
      firebaseMap.set(key, [...(firebaseMap.get(key) || []), p.code]);
    }
    if (db?.gcpProjectId) {
      gcpMap.set(db.gcpProjectId, [...(gcpMap.get(db.gcpProjectId) || []), p.code]);
    }
    const dom = p.resources?.vercel.domain || p.domain;
    if (dom) domainMap.set(dom.toLowerCase(), [...(domainMap.get(dom.toLowerCase()) || []), p.code]);
  }
  for (const dom of store.domains) {
    const k = dom.domain.toLowerCase();
    if (!domainMap.has(k)) {
      const p = activeProjects.find((x) => x.id === dom.projectId);
      domainMap.set(k, p ? [p.code] : []);
    }
  }

  const aiItems: GlobalInventoryReport['categories']['aiProviders'] = [
    {
      id: 'sys-gemini',
      name: `Gemini (System Hub${store.adapterVerifications?.gemini?.model ? `: ${store.adapterVerifications.gemini.model}` : ''})`,
      scope: 'system_hub',
      state: store.adapterVerifications?.gemini?.state || 'NOT_VERIFIED',
      projectCodes: activeProjects.filter((p) => p.code === 'TIM001').map((p) => p.code),
    },
  ];
  for (const p of activeProjects) {
    if (p.resources?.aiMode === 'project_own' || p.resources?.aiMode === 'detected_in_source' || p.resources?.aiMode === 'shared_tim_gateway') {
      aiItems.push({
        id: `ai-${p.id}`,
        name: `${p.code}: ${p.resources.gemini.provider}${p.resources.gemini.model ? ` (${p.resources.gemini.model})` : ''}`,
        scope: p.resources.aiMode === 'shared_tim_gateway' ? 'shared_tim_gateway' : 'project_own',
        state: p.resources.gemini.runtimeVerified ? 'RUNTIME_VERIFIED' : p.resources.gemini.status.toUpperCase(),
        projectCodes: [p.code],
      });
    }
  }

  const allItemsCount =
    githubItems.length + vercelItems.length + supabaseMap.size + firebaseMap.size + gcpMap.size + domainMap.size;
  const linkedCount =
    githubItems.filter((i) => i.state === 'linked').length +
    vercelItems.filter((i) => i.state === 'linked').length +
    [...supabaseMap.values()].filter((c) => c.length > 0).length +
    [...domainMap.values()].filter((c) => c.length > 0).length;
  const duplicateCount = githubItems.filter((i) => i.state === 'duplicate').length;
  const unlinkedCount = Math.max(0, allItemsCount - linkedCount - duplicateCount);
  const accessDeniedScopes = vercelReport
    ? vercelReport.teamsChecked.filter((t) => !t.accessible).length + (vercelReport.teamsApiError ? 1 : 0)
    : 0;

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      totalResources: allItemsCount,
      linked: linkedCount,
      unlinked: unlinkedCount,
      ambiguous: 0,
      duplicate: duplicateCount,
      accessDenied: accessDeniedScopes,
    },
    categories: {
      github: githubItems,
      vercel: vercelItems,
      supabase: [...supabaseMap.entries()].map(([id, codes]) => ({
        id,
        name: id,
        state: codes.length > 0 ? 'linked' : 'unlinked',
        projectCodes: codes,
      })),
      firebase: [...firebaseMap.entries()].map(([id, codes]) => ({
        id,
        name: id,
        state: 'detected',
        projectCodes: codes,
      })),
      gcp: [...gcpMap.entries()].map(([id, codes]) => ({
        id,
        name: id,
        state: 'needs_authorization',
        projectCodes: codes,
      })),
      domains: [...domainMap.entries()].map(([id, codes]) => ({
        id,
        name: id,
        state: codes.length > 0 ? 'linked' : 'unlinked',
        projectCodes: codes,
      })),
      aiProviders: aiItems,
      internalApps: TIM_ECOSYSTEM_APPS.map((a) => ({
        id: a.id,
        name: a.name,
        state: a.status,
        category: a.category,
      })),
      externalServices: store.services.map((s) => ({
        id: s.id,
        name: s.name,
        state: s.status.toUpperCase(),
        category: s.category,
      })),
    },
  };
}

export function buildServiceAccessMatrix(params: {
  store: HubStore;
  vercelReport: UniversalVercelDiscoveryReport | null;
  env: NodeJS.ProcessEnv;
}): ServiceAccessCheckItem[] {
  const { store, vercelReport, env } = params;
  const ghConfigured = Boolean(env.GITHUB_TOKEN?.trim());
  const vcConfigured = Boolean(env.VERCEL_TOKEN?.trim());
  const sbConfigured = Boolean(env.SUPABASE_URL?.trim() && (env.SUPABASE_SERVICE_ROLE_KEY?.trim() || env.DATABASE_URL?.trim()));
  const gcpConfigured = Boolean(env.GOOGLE_CLOUD_PROJECT_ID?.trim() || env.FIREBASE_PROJECT_ID?.trim());
  const gmConfigured = Boolean(env.GEMINI_API_KEY?.trim());

  return [
    {
      serviceId: 'github',
      name: 'GitHub',
      category: 'Source Code',
      tier: 'system_account',
      state: store.adapterVerifications?.github?.state === 'CONNECTED' ? 'VERIFIED' : ghConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      scopeChecked: 'repo (read metadata, contents)',
      identity: store.repositories[0]?.fullName ? store.repositories[0].fullName.split('/')[0] : null,
      accessibleCount: store.repositories.length,
      minimalPermissionNeeded: ghConfigured ? null : 'Cần GITHUB_TOKEN quyền read:repo metadata & contents.',
      note: ghConfigured ? `Đã đồng bộ ${store.repositories.length} repository.` : 'Chưa cấu hình GITHUB_TOKEN trên server.',
    },
    {
      serviceId: 'vercel',
      name: 'Vercel (Universal Multi-Team)',
      category: 'Hosting & Deploy',
      tier: 'system_account',
      state: !vcConfigured
        ? 'NOT_CONFIGURED'
        : vercelReport?.diagnosisCode === 'TOKEN_INVALID'
        ? 'ERROR'
        : vercelReport?.diagnosisCode === 'PARTIAL_ACCESS'
        ? 'NEEDS_AUTHORIZATION'
        : vercelReport?.ok
        ? 'VERIFIED'
        : 'CONFIGURED',
      scopeChecked: vercelReport ? `${vercelReport.teamsChecked.length} phạm vi (personal + teams)` : 'Personal + Teams',
      identity: vercelReport?.userIdentity || null,
      accessibleCount: vercelReport ? vercelReport.projects.length : store.deployments.length,
      minimalPermissionNeeded: vercelReport?.checkpointNeeded ? vercelReport.checkpointReason : null,
      note: vercelReport?.diagnosis || (vcConfigured ? 'Sẵn sàng quét đa team.' : 'Chưa cấu hình VERCEL_TOKEN trên server.'),
    },
    {
      serviceId: 'supabase',
      name: 'Supabase (TIM TECH HUB Core DB)',
      category: 'Database',
      tier: 'system_account',
      state: sbConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      scopeChecked: 'PostgreSQL snapshot & RLS',
      identity: env.SUPABASE_URL ? new URL(env.SUPABASE_URL).hostname : null,
      accessibleCount: null,
      minimalPermissionNeeded: sbConfigured ? null : 'Cần SUPABASE_URL và DATABASE_URL / SUPABASE_SERVICE_ROLE_KEY cho TIM001.',
      note: 'Giữ nguyên cho TIM TECH HUB (không ép dự án Firebase/khác dùng Supabase).',
    },
    {
      serviceId: 'firebase',
      name: 'Firebase / Firestore / Google Cloud',
      category: 'Multi-Cloud Database',
      tier: 'project_resource',
      state: gcpConfigured ? 'CONFIGURED' : 'NEEDS_AUTHORIZATION',
      scopeChecked: 'Phát hiện qua mã nguồn + WIF/OIDC (không lưu private key)',
      identity: env.GOOGLE_CLOUD_PROJECT_ID || env.FIREBASE_PROJECT_ID || null,
      accessibleCount: store.projects.filter((p) => !p.isDeleted && (p.resources?.database?.provider === 'firebase_firestore' || p.resources?.database?.provider === 'firebase_rtdb')).length,
      minimalPermissionNeeded: gcpConfigured ? null : 'Chỉ cần Workload Identity Federation/OIDC hoặc quyền đọc metadata khi xác minh runtime.',
      note: 'Không tự tạo Firebase Project, không sửa Firestore Rules/IAM Production.',
    },
    {
      serviceId: 'gemini',
      name: 'Gemini AI Gateway (System Hub)',
      category: 'AI Provider',
      tier: 'system_account',
      state: store.adapterVerifications?.gemini?.state === 'CONNECTED' ? 'VERIFIED' : gmConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      scopeChecked: 'Cấp TIM TECH HUB (tách riêng AI cấp dự án)',
      identity: store.adapterVerifications?.gemini?.model || null,
      accessibleCount: null,
      minimalPermissionNeeded: gmConfigured ? null : 'Cần GEMINI_API_KEY phía server cho TIM TECH HUB.',
      note: 'Không tự động gắn model hệ thống thành AI đã xác minh của các dự án khác.',
    },
  ];
}
