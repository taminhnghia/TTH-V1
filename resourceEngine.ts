import { redactSecrets, validatePublicHttpsTarget } from './security.ts';
import { readWorkspacePackageEvidence, syncProjectServicesFromResources } from './ecosystemEngine.ts';
import type {
  AutomationCheckpoint,
  CanonicalProjectEntry,
  HubStore,
  LifecycleStatus,
  MappingChangeLogEntry,
  MappingResourceSnapshot,
  Project,
  ProjectResourceConfig,
  ProjectResourceLinkState,
  ProjectVerificationMatrix,
  ProjectVersionStatus,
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
 * V3.5.1: 5 verified links that MUST be preserved and never overwritten by batch/auto-mapping.
 */
export const PRESERVED_VERIFIED_PROJECT_CODES = [
  'TIM001',
  'TIM003',
  'TIM005',
  'TIM006',
  'TIM009',
] as const;

export const PRESERVED_VERIFIED_SET = new Set<string>(PRESERVED_VERIFIED_PROJECT_CODES);

export function isPreservedVerifiedProject(code?: string | null): boolean {
  return PRESERVED_VERIFIED_SET.has(String(code || '').trim().toUpperCase());
}

/**
 * V3.5.1: Canonical Project Registry for TIM001–TIM044.
 * Classifies every project into active | consolidated | historical | no_source | non_software.
 * Priority candidate repos are STRICTLY candidates — NEVER assumed verified!
 * NESTRA (TIM015) and NTRIP (TIM017) prioritize Unified platform while preserving Pro profiles (TIM016/TIM018).
 */
export const CANONICAL_PROJECT_REGISTRY: CanonicalProjectEntry[] = [
  { code: 'TIM001', name: 'TIM TECH HUB', registryClass: 'active', platformPreference: 'standard', preservedVerified: true, candidateRepo: 'taminhnghia/TTH-V1', domainHint: 'tth-v1.vercel.app', note: 'Nền tảng lõi điều phối hệ sinh thái TIM. Bảo toàn liên kết đã xác minh; tách riêng đồng bộ version, deployment SHA và runtime.' },
  { code: 'TIM002', name: 'NEXO ERP', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, sharedPlatformWith: 'TIM004', domainHint: 'nexoerp.asia', note: 'Rà soát Shared Platform Mapping với TIM004 (NEXO VinaOffice Suite · nexo-vinaoffice-suite · nexoerp.asia). Ứng viên legacy: NEXO-ERP-Suite, NEXO-ERP-V1.0 — không tự hợp nhất hoặc xóa hồ sơ.' },
  { code: 'TIM003', name: 'VinaOffice', registryClass: 'active', platformPreference: 'standard', preservedVerified: true, candidateRepo: 'taminhnghia/VinaOffice', note: 'Bảo toàn liên kết đã xác minh — đồng bộ CI mới nhất theo commit SHA (không dùng cache cũ).' },
  { code: 'TIM004', name: 'NEXO VinaOffice Suite', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/NEXO-VinaOffice-Suite', sharedPlatformWith: 'TIM002', domainHint: 'nexoerp.asia', note: 'Ứng viên ưu tiên — hỗ trợ Shared Platform Mapping với TIM002 (NEXO ERP). Không tự chọn nhầm repository legacy.' },
  { code: 'TIM005', name: 'NEXO ONE', registryClass: 'active', platformPreference: 'standard', preservedVerified: true, candidateRepo: 'taminhnghia/NEXOONE-ASIA', domainHint: 'nexoone.asia', note: 'Bảo toàn liên kết đã xác minh (Firebase/Firestore, không ép Supabase). Hỗ trợ điều tra Vercel HTTP 404 theo Project ID / Team ID.' },
  { code: 'TIM006', name: 'BIZBOX', registryClass: 'active', platformPreference: 'standard', preservedVerified: true, candidateRepo: 'taminhnghia/BIZBOX', note: 'Bảo toàn liên kết đã xác minh của BIZBOX.' },
  { code: 'TIM007', name: 'TIM BOS', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Cần Owner rà soát xem có mã nguồn độc lập hay thuộc hệ thống nội bộ.' },
  { code: 'TIM008', name: 'TIM Investment Holdings', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Pháp nhân/đầu tư — không yêu cầu GitHub, Vercel hay database.' },
  { code: 'TIM009', name: 'ROAR Coffee', registryClass: 'active', platformPreference: 'standard', preservedVerified: true, candidateRepo: 'taminhnghia/ROAR-Coffee-V3', note: 'Bảo toàn liên kết đã xác minh ROAR-Coffee-V3 (giữ nguyên repo cũ để tham chiếu).' },
  { code: 'TIM010', name: 'BAKERA', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/BAKERA', note: 'Ứng viên ưu tiên — chưa mặc định xác minh, cần bằng chứng inventory.' },
  { code: 'TIM011', name: 'NEXA', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Ứng dụng AI đang kiểm thử — rà inventory/deployment metadata; nếu không đủ bằng chứng thì giữ UNKNOWN và tạo 1 checkpoint rõ ràng.' },
  { code: 'TIM012', name: 'VietSource', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/VietSource', note: 'Ứng viên ưu tiên — chưa mặc định xác minh, cần đối chiếu metadata.' },
  { code: 'TIM013', name: 'Mama Care 360', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Chưa xác nhận repository mã nguồn.' },
  { code: 'TIM014', name: 'PureOils', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, domainHint: 'pure-global-360.vercel.app', note: 'Truy ngược Vercel project pure-global-360 (Git Link / deployment metadata) để xác định GitHub repository thực tế.' },
  { code: 'TIM015', name: 'NESTRA', registryClass: 'active', platformPreference: 'unified', preservedVerified: false, candidateRepo: 'taminhnghia/NESTRA', note: 'Ưu tiên nền tảng Unified (NESTRA). Ứng viên ưu tiên — giữ nguyên hồ sơ NESTRA Pro (TIM016).' },
  { code: 'TIM016', name: 'NESTRA Pro', registryClass: 'consolidated', platformPreference: 'pro_preserved', preservedVerified: false, candidateRepo: null, consolidatedInto: 'TIM015', note: 'Bảo toàn repository, deployment và database riêng biệt của NESTRA Pro — không hợp nhất với bản consumer khi chưa có quyết định của Owner.' },
  { code: 'TIM017', name: 'NTRIP', registryClass: 'active', platformPreference: 'unified', preservedVerified: false, candidateRepo: 'taminhnghia/NTrip', note: 'Ưu tiên nền tảng Unified (NTrip). Ứng viên ưu tiên — giữ nguyên hồ sơ NTRIP Pro (TIM018).' },
  { code: 'TIM018', name: 'NTRIP Pro', registryClass: 'consolidated', platformPreference: 'pro_preserved', preservedVerified: false, candidateRepo: null, consolidatedInto: 'TIM017', note: 'Bảo toàn repository, deployment và database riêng biệt của NTRIP Pro — không hợp nhất với bản consumer khi chưa có quyết định của Owner.' },
  { code: 'TIM019', name: 'Malay House', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/Malay-House', note: 'Ứng viên ưu tiên — cần kiểm tra GitHub ID và Vercel Git Link.' },
  { code: 'TIM020', name: 'VIVORA', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/VIVORA', note: 'Ứng viên ưu tiên — chưa mặc định xác minh.' },
  { code: 'TIM021', name: 'DENHUB', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/DENHUB', note: 'Ứng viên ưu tiên — chưa mặc định xác minh.' },
  { code: 'TIM022', name: 'Học Hành', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/thongtinhochanh', note: 'Ứng viên ưu tiên thongtinhochanh — chưa mặc định xác minh.' },
  { code: 'TIM023', name: 'ViecAI', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/ViecAI', note: 'Ứng viên ưu tiên — chưa mặc định xác minh.' },
  { code: 'TIM024', name: 'SOCIVI', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/SOCIVI', note: 'Ứng viên ưu tiên — cần kiểm tra cả SOCIVI/SocialFlow trong inventory.' },
  { code: 'TIM025', name: 'VISTA24', registryClass: 'active', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/Tin-Moi-24h', note: 'Ứng viên ưu tiên Tin-Moi-24h — cần bằng chứng metadata trước khi xác minh.' },
  { code: 'TIM026', name: 'iMix', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: 'taminhnghia/iMix-', note: 'Ứng viên taminhnghia/iMix- — chỉ chuyển sang active khi xác minh live GitHub có đủ bằng chứng.' },
  { code: 'TIM027', name: 'Thông Tin Cà Phê', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Cần Owner phân loại nguồn nội dung/mã nguồn.' },
  { code: 'TIM028', name: 'AG Invest', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Danh mục đầu tư/kinh doanh — không yêu cầu GitHub, Vercel hay database.' },
  { code: 'TIM029', name: 'AG Capital Advisory', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Tư vấn tài chính — không yêu cầu GitHub, Vercel hay database.' },
  { code: 'TIM030', name: 'AG', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Thương hiệu/đơn vị mẹ — không yêu cầu GitHub, Vercel hay database.' },
  { code: 'TIM031', name: 'Pottery', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Dự án thương mại/sản phẩm vật lý — không yêu cầu repo.' },
  { code: 'TIM032', name: 'Sourcing', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Nghiệp vụ thu mua/nguồn hàng — không yêu cầu GitHub/Vercel/DB.' },
  { code: 'TIM033', name: 'FrameCam', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Chưa phát hiện mã nguồn trong inventory hiện hữu.' },
  { code: 'TIM034', name: 'ARROW Cube Away', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Chưa phát hiện mã nguồn trong inventory hiện hữu.' },
  { code: 'TIM035', name: 'Triệu Phú Trẻ', registryClass: 'historical', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Hồ sơ lịch sử được bảo toàn — không bắt buộc kết nối lại.' },
  { code: 'TIM036', name: 'Motion Studio', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Chưa phát hiện repository mã nguồn.' },
  { code: 'TIM037', name: 'Luma', registryClass: 'no_source', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Chưa phát hiện repository mã nguồn.' },
  { code: 'TIM038', name: 'DOCMAC', registryClass: 'historical', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Hồ sơ lịch sử được bảo toàn.' },
  { code: 'TIM039', name: 'CUBE', registryClass: 'historical', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Hồ sơ lịch sử được bảo toàn.' },
  { code: 'TIM040', name: 'Nét Việt', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Thương hiệu/dự án sáng tạo — không mặc định có mã nguồn.' },
  { code: 'TIM041', name: 'AgriGrow', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Dự án nông nghiệp/thương mại — không mặc định có mã nguồn.' },
  { code: 'TIM042', name: 'TPCN', registryClass: 'non_software', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Danh mục thực phẩm chức năng — không yêu cầu GitHub/Vercel/DB.' },
  { code: 'TIM043', name: 'CV-TMN', registryClass: 'historical', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Hồ sơ cá nhân/lịch sử — không ép liên kết triển khai.' },
  { code: 'TIM044', name: 'Biệt Mã', registryClass: 'historical', platformPreference: 'standard', preservedVerified: false, candidateRepo: null, note: 'Hồ sơ lịch sử được bảo toàn.' },
];

export const CANONICAL_REGISTRY_MAP = new Map<string, CanonicalProjectEntry>(
  CANONICAL_PROJECT_REGISTRY.map((entry) => [entry.code.toUpperCase(), entry])
);

export function getCanonicalRegistryEntry(code?: string | null): CanonicalProjectEntry | null {
  if (!code) return null;
  return CANONICAL_REGISTRY_MAP.get(String(code).trim().toUpperCase()) || null;
}

/**
 * Candidate repositories for Owner review during Discovery/Batch Setup.
 * NOT hardcoded as verified — must be matched against live inventory or Owner confirmation!
 */
export const KNOWN_ECOSYSTEM_REPO_CANDIDATES: Record<string, { repoCandidate: string; domainHint?: string; note: string }> = {
  TIM003: { repoCandidate: 'taminhnghia/VinaOffice', note: 'Liên kết đã xác minh — bảo toàn, hỗ trợ kiểm tra lại CI mới nhất.' },
  TIM004: { repoCandidate: 'taminhnghia/NEXO-VinaOffice-Suite', note: 'Ứng viên ưu tiên — hỗ trợ quan hệ dùng chung nền tảng với TIM002 nếu Owner xác nhận.' },
  TIM006: { repoCandidate: 'taminhnghia/BIZBOX', note: 'Liên kết đã xác minh — bảo toàn, không tự ghi đè.' },
  TIM009: { repoCandidate: 'taminhnghia/ROAR-Coffee-V3', note: 'Liên kết đã xác minh — bảo toàn ROAR-Coffee-V3.' },
  TIM010: { repoCandidate: 'taminhnghia/BAKERA', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM012: { repoCandidate: 'taminhnghia/VietSource', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM014: { repoCandidate: '', domainHint: 'pure-global-360.vercel.app', note: 'Truy ngược Vercel pure-global-360 để xác định GitHub repository thực tế.' },
  TIM015: { repoCandidate: 'taminhnghia/NESTRA', note: 'Ứng viên ưu tiên (Unified) — giữ nguyên hồ sơ NESTRA Pro (TIM016).' },
  TIM017: { repoCandidate: 'taminhnghia/NTrip', note: 'Ứng viên ưu tiên (Unified) — giữ nguyên hồ sơ NTRIP Pro (TIM018).' },
  TIM019: { repoCandidate: 'taminhnghia/Malay-House', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM020: { repoCandidate: 'taminhnghia/VIVORA', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM021: { repoCandidate: 'taminhnghia/DENHUB', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM022: { repoCandidate: 'taminhnghia/thongtinhochanh', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM023: { repoCandidate: 'taminhnghia/ViecAI', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM024: { repoCandidate: 'taminhnghia/SOCIVI', note: 'Ứng viên ưu tiên — đối chiếu inventory trước khi xác nhận.' },
  TIM025: { repoCandidate: 'taminhnghia/Tin-Moi-24h', note: 'Ứng viên ưu tiên — không mặc định đã xác minh.' },
  TIM026: { repoCandidate: 'taminhnghia/iMix-', note: 'Ứng viên taminhnghia/iMix- — chỉ chuyển sang active khi xác minh live GitHub.' },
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
      // TH68 & V3.5.2: Sync actual sourceVersion & verifiedStack from workspace package.json (fix v0.1.0 / stale 3.4.x / 3.5.0 / 3.5.1!)
      // Deployment SHA & runtimeHealth remain strictly independent.
      const wsEvidence = readWorkspacePackageEvidence();
      if (wsEvidence.sourceVersion) {
        if (r.github.sourceVersion !== wsEvidence.sourceVersion) {
          r.github.sourceVersion = wsEvidence.sourceVersion;
          changed = true;
        }
        const staleTim001Versions = new Set(['', '0.1.0', '3.4.0', '3.4.1', '3.4.2', '3.5.0', '3.5.1']);
        if (!project.version || staleTim001Versions.has(project.version.trim())) {
          if (project.version !== wsEvidence.sourceVersion) {
            project.version = wsEvidence.sourceVersion;
            changed = true;
          }
        }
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

    // V3.5.1: Hydrate canonical registry class & platform preference + 7-dimension verification matrix
    const canonicalEntry = getCanonicalRegistryEntry(project.code);
    if (canonicalEntry && project.resources) {
      if (project.resources.registryClass !== canonicalEntry.registryClass) {
        project.resources.registryClass = canonicalEntry.registryClass;
        changed = true;
      }
      if (project.resources.platformPreference !== canonicalEntry.platformPreference) {
        project.resources.platformPreference = canonicalEntry.platformPreference;
        changed = true;
      }
    }
    if (project.resources) {
      project.resources.verificationMatrix = computeProjectVerificationMatrix(project);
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
  { code: 'TIM002', rx: /nexo[-_]?erp/i, reason: 'Ứng viên khớp tên NEXO ERP (cần đối chiếu metadata).', boost: 82 },
  { code: 'TIM003', rx: /^vinaoffice$/i, reason: 'Khớp chính xác VinaOffice (bảo toàn liên kết đã xác minh).', boost: 90 },
  { code: 'TIM004', rx: /^nexo[-_]?vinaoffice[-_]?suite$/i, reason: 'Ứng viên ưu tiên NEXO-VinaOffice-Suite (chưa mặc định xác minh).', boost: 84 },
  { code: 'TIM005', rx: /^nexoone[-_]?asia$/i, reason: 'Khớp chính xác NEXOONE-ASIA (bảo toàn liên kết đã xác minh).', boost: 96 },
  { code: 'TIM006', rx: /^bizbox$/i, reason: 'Khớp chính xác BIZBOX (bảo toàn liên kết đã xác minh).', boost: 90 },
  { code: 'TIM009', rx: /^roar[-_]?coffee[-_]?v3$/i, reason: 'Ưu tiên phiên bản ROAR-Coffee-V3 mới nhất.', boost: 92 },
  { code: 'TIM010', rx: /^bakera$/i, reason: 'Ứng viên ưu tiên BAKERA (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM012', rx: /^vietsource$/i, reason: 'Ứng viên ưu tiên VietSource (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM015', rx: /^nestra(?!.*pro)/i, reason: 'Ứng viên ưu tiên Unified NESTRA (giữ nguyên hồ sơ Pro TIM016).', boost: 84 },
  { code: 'TIM016', rx: /nestra[-_]?pro/i, reason: 'Repository lịch sử NESTRA Pro (chỉ bảo toàn tham chiếu, ưu tiên Unified TIM015).', boost: 78 },
  { code: 'TIM017', rx: /^ntrip(?!.*pro)/i, reason: 'Ứng viên ưu tiên Unified NTrip (giữ nguyên hồ sơ Pro TIM018).', boost: 84 },
  { code: 'TIM018', rx: /ntrip[-_]?pro/i, reason: 'Repository lịch sử NTRIP Pro (chỉ bảo toàn tham chiếu, ưu tiên Unified TIM017).', boost: 78 },
  { code: 'TIM019', rx: /^malay[-_]?house$/i, reason: 'Ứng viên ưu tiên Malay-House (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM020', rx: /^vivora$/i, reason: 'Ứng viên ưu tiên VIVORA (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM021', rx: /^denhub$/i, reason: 'Ứng viên ưu tiên DENHUB (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM022', rx: /^thongtinhochanh$/i, reason: 'Ứng viên ưu tiên thongtinhochanh cho Học Hành (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM023', rx: /^viecai$/i, reason: 'Ứng viên ưu tiên ViecAI (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM024', rx: /^socivi$|socialflow/i, reason: 'Ứng viên ưu tiên SOCIVI / SocialFlow (cần bằng chứng inventory).', boost: 84 },
  { code: 'TIM025', rx: /^tin[-_]?moi[-_]?24h$/i, reason: 'Ứng viên ưu tiên Tin-Moi-24h cho VISTA24 (cần bằng chứng inventory).', boost: 83 },
  { code: 'TIM026', rx: /kairo[-_]?v1|imix/i, reason: 'Ứng viên tham chiếu iMix / Kairo-V1.', boost: 76 },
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

      // Priority 1: Immutable GitHub Repository ID already linked officially
      if (res?.github.githubRepoId && repo.githubRepoId && res.github.githubRepoId === repo.githubRepoId) {
        score = Math.max(score, 99);
        reasons.push(`Khớp trực tiếp GitHub Repository ID (${repo.githubRepoId}).`);
      }

      // Priority 2: Exact match to project's already-configured repoFullName
      if (currentRepo && repo.fullName.toLowerCase() === currentRepo.toLowerCase()) {
        score = Math.max(score, 96);
        reasons.push('Khớp cấu hình repository hiện tại của dự án.');
      }

      // Priority 3: Match from Vercel deployment link metadata
      if (linkedDeploymentRepos.has(repo.fullName.toLowerCase())) {
        score = Math.max(score, 94);
        reasons.push('Khớp repository được gắn trên Vercel deployment.');
      }

      // Priority 4: Domain cross-check
      if (projectDomains.some((dom) => dom.length >= 4 && rCompact.includes(dom.replace(/\s+/g, '')))) {
        score = Math.max(score, 82);
        reasons.push('Khớp domain đã liên kết của dự án.');
      }

      // Priority 5: Known Owner ecosystem rule (exact repo candidate only; never auto-pick legacy ROAR v1/v2!)
      if (project.code.toUpperCase() === 'TIM009' && /roar/i.test(repo.name) && !/v3/i.test(repo.name)) {
        // Legacy ROAR repos stay lower than V3 so V3 is not confused with older versions
        score = Math.max(score, 68);
        reasons.push('Repository ROAR phiên bản cũ — chỉ dùng tham chiếu, không tự chọn làm primary.');
      }
      for (const rule of KNOWN_ALIAS_RULES) {
        if (rule.code === project.code.toUpperCase() && rule.rx.test(repo.name)) {
          score = Math.max(score, rule.boost);
          reasons.push(rule.reason);
        }
      }

      // Priority 6: Name similarity ONLY as suggestion signal (never >= 90 auto-link score!)
      if (pCompact.length >= 3 && rCompact === pCompact) {
        score = Math.max(score, 79);
        reasons.push('Tên repository trùng tên dự án (chỉ dùng làm đề xuất, cần bằng chứng metadata).');
      } else if (pCompact.length >= 4 && (rCompact.includes(pCompact) || (rCompact.length >= 4 && pCompact.includes(rCompact)))) {
        score = Math.max(score, 72);
        reasons.push('Tên repository chứa tên dự án (cần xác nhận Owner).');
      }

      // Token overlap against repo name/description
      if (pTokens.length >= 2) {
        const hits = pTokens.filter((t) => rNameNorm.includes(t) || rDescNorm.includes(t)).length;
        const ratio = hits / pTokens.length;
        if (ratio >= 0.7) {
          score = Math.max(score, 70 + Math.round(ratio * 8));
          reasons.push(`Khớp ${hits}/${pTokens.length} từ khóa metadata.`);
        }
      }

      // Avoid suggesting stale TIM-TECH-HUB as primary for TIM001 or legacy NEXO-One for TIM005
      if (project.code.toUpperCase() === 'TIM001' && /\/tim-tech-hub$/i.test(repo.fullName)) {
        continue;
      }
      if (project.code.toUpperCase() === 'TIM005' && /\/nexo-one$/i.test(repo.fullName)) {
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

// --- V3.5.0: Version Status, Profile Sync, Lifecycle Suggestion & Checkpoint Dedup ---

const SEMVER_LIKE_RX = /^v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/i;

export function normalizeVersionToken(v?: string | null): string {
  return String(v || '').trim().replace(/^v/i, '');
}

export function isDefaultPlaceholderVersion(v?: string | null): boolean {
  const n = normalizeVersionToken(v).toLowerCase();
  return !n || n === '0.1.0' || n === '0.1.0-exp' || n === '0.0.0' || n === 'unverified' || n === 'unknown';
}

export function computeVersionStatus(project: Project): ProjectVersionStatus {
  const profileVersion = String(project.version || '').trim() || 'unverified';
  const sourceVersion = project.resources?.github.sourceVersion?.trim() || null;
  const deploymentVersion = project.resources?.vercel.deploymentVersion?.trim() || null;

  const pNorm = normalizeVersionToken(profileVersion);
  const sNorm = sourceVersion ? normalizeVersionToken(sourceVersion) : null;
  const dNorm = deploymentVersion ? normalizeVersionToken(deploymentVersion) : null;

  const notes: string[] = [];
  let mismatch = false;
  if (sNorm && pNorm !== sNorm) {
    mismatch = true;
    notes.push(`Hồ sơ (${profileVersion}) ≠ mã nguồn (${sourceVersion})`);
  }
  if (dNorm && sNorm && SEMVER_LIKE_RX.test(dNorm) && dNorm !== sNorm) {
    mismatch = true;
    notes.push(`Mã nguồn (${sourceVersion}) ≠ đang triển khai (${deploymentVersion})`);
  }
  if (dNorm && !sNorm && SEMVER_LIKE_RX.test(dNorm) && dNorm !== pNorm) {
    mismatch = true;
    notes.push(`Hồ sơ (${profileVersion}) ≠ đang triển khai (${deploymentVersion})`);
  }
  return {
    profileVersion,
    sourceVersion,
    deploymentVersion,
    mismatch,
    note: notes.length > 0 ? notes.join(' · ') : null,
    syncedAt: project.resources?.versionStatus?.syncedAt || null,
  };
}

/**
 * In TIM TECH HUB schema, `project.version` stores the application version recorded in the project profile
 * (initialized as `0.1.0` / `0.1.0-exp` / `unverified` in seed data).
 * Syncs `project.version` = `sourceVersion` after live/workspace source evidence is verified,
 * recording the previous version in lifecycleHistory without ever overwriting arbitrary non-semver labels silently.
 */
export function syncProfileVersionFromSource(
  project: Project,
  sourceVersion: string | null | undefined,
  options?: { actor?: string; evidenceVerified?: boolean; now?: string }
): { updated: boolean; previousVersion: string; nextVersion: string } {
  const prev = String(project.version || '').trim();
  const cleanSource = String(sourceVersion || '').trim();
  if (!cleanSource || !SEMVER_LIKE_RX.test(cleanSource)) {
    return { updated: false, previousVersion: prev, nextVersion: prev };
  }
  const canSync =
    isDefaultPlaceholderVersion(prev) ||
    Boolean(options?.evidenceVerified && SEMVER_LIKE_RX.test(prev));
  if (!canSync || normalizeVersionToken(prev) === normalizeVersionToken(cleanSource)) {
    return { updated: false, previousVersion: prev, nextVersion: prev };
  }
  const now = options?.now || new Date().toISOString();
  project.version = cleanSource;
  if (project.resources) {
    project.resources.versionStatus = {
      profileVersion: cleanSource,
      sourceVersion: cleanSource,
      deploymentVersion: project.resources.vercel.deploymentVersion || null,
      mismatch: false,
      note: null,
      syncedAt: now,
    };
  }
  if (Array.isArray(project.lifecycleHistory)) {
    project.lifecycleHistory.unshift({
      from: project.status,
      to: project.status,
      at: now,
      by: options?.actor || 'system-sync',
      note: `Đồng bộ phiên bản hồ sơ từ mã nguồn: ${prev || 'unverified'} → ${cleanSource}`,
    });
    project.lifecycleHistory = project.lifecycleHistory.slice(0, 40);
  }
  return { updated: true, previousVersion: prev, nextVersion: cleanSource };
}

/**
 * Proposes a lifecycle status purely from verified evidence & readiness gates.
 * NEVER auto-upgrades to PRODUCTION (LIVE) just because a Vercel deployment exists!
 */
export function suggestLifecycleStatus(project: Project): LifecycleStatus {
  const res = project.resources;
  if (!res) return project.status;
  const ghOk = res.github.status === 'verified';
  const vcOk = res.vercel.status === 'verified';
  const ciOk = res.github.ciStatus === 'success';
  const healthOk = res.runtimeHealth?.status === 'healthy';
  const dbOk =
    res.database?.status === 'RUNTIME_VERIFIED' ||
    res.database?.status === 'VERIFIED' ||
    res.database?.status === 'NOT_REQUIRED' ||
    res.supabase.status === 'verified';

  if (ghOk && vcOk && ciOk && healthOk && dbOk) return 'TESTING';
  if (ghOk && vcOk) return 'INTEGRATION';
  if (ghOk) return 'DEVELOPMENT';
  if (res.github.repoFullName || res.vercel.projectName) return 'EXPERIENCE';
  return project.status === 'PRODUCTION' ? 'PRODUCTION' : 'NEEDS_REVIEW';
}

/**
 * Deduplicates waiting_owner checkpoints by (projectId, provider, reason).
 * Never creates duplicate checkpoints across repeated One-Click/Batch runs.
 */
export function upsertUniqueCheckpoint(
  store: HubStore,
  candidate: AutomationCheckpoint
): { checkpoint: AutomationCheckpoint; created: boolean } {
  if (!Array.isArray(store.automationCheckpoints)) store.automationCheckpoints = [];
  const existing = store.automationCheckpoints.find(
    (c) =>
      c.status === 'waiting_owner' &&
      c.projectId === candidate.projectId &&
      c.provider === candidate.provider &&
      c.reason === candidate.reason
  );
  if (existing) {
    existing.title = candidate.title;
    existing.instructions = candidate.instructions;
    if (candidate.jobId) existing.jobId = candidate.jobId;
    if (candidate.actionUrl) existing.actionUrl = candidate.actionUrl;
    return { checkpoint: existing, created: false };
  }
  store.automationCheckpoints.unshift(candidate);
  store.automationCheckpoints = store.automationCheckpoints.slice(0, 120);
  return { checkpoint: candidate, created: true };
}

// --- V3.5.1: 7-Dimension Separate Verification Matrix & Mapping Change Log / Rollback ---

/**
 * Resolves an Owner-confirmed shared platform partner (e.g. TIM002 NEXO ERP -> TIM004 NEXO-VinaOffice-Suite)
 * without duplicating deployments, databases, or profiles.
 */
export function resolveSharedPlatformPartner(
  projects: Project[],
  project: Project
): {
  partner: Project;
  partnerCode: string;
  partnerRepo: string;
  partnerGithubRepoId: number | null;
  partnerVercelProjectId: string | null;
  partnerVercelProjectName: string | null;
  partnerProductionUrl: string;
  partnerDomain: string;
  isLiveVerified: boolean;
  evidenceSummary: string;
} | null {
  const res = project.resources;
  if (!res?.sharedPlatformConfirmed || !res.sharedPlatformWith) return null;
  const partnerCode = res.sharedPlatformWith.trim().toUpperCase();
  if (!partnerCode || partnerCode === project.code.toUpperCase()) return null;
  const partner = projects.find((p) => !p.isDeleted && p.code.toUpperCase() === partnerCode);
  if (!partner) return null;
  const pRes = partner.resources;
  const partnerRepo = pRes?.github.repoFullName || partner.repository || '';
  const partnerVercelProjectName = pRes?.vercel.projectName || null;
  const isLiveVerified =
    pRes?.github.status === 'verified' &&
    Boolean(partnerRepo) &&
    (pRes?.vercel.status === 'verified' || !partnerVercelProjectName);
  const evidenceSummary = partnerRepo
    ? `Kế thừa từ ${partner.code} (${partnerRepo}${partnerVercelProjectName ? ` · Vercel ${partnerVercelProjectName}` : ''}) — không nhân bản deployment/database.`
    : `Đã xác nhận dùng chung ${partner.code} (${partner.name}) — đối tác chưa liên kết repository live.`;
  return {
    partner,
    partnerCode: partner.code,
    partnerRepo,
    partnerGithubRepoId: pRes?.github.githubRepoId ?? null,
    partnerVercelProjectId: pRes?.vercel.vercelProjectId ?? null,
    partnerVercelProjectName,
    partnerProductionUrl: pRes?.vercel.productionUrl || partner.deploymentUrl || '',
    partnerDomain: pRes?.vercel.domain || partner.domain || '',
    isLiveVerified,
    evidenceSummary,
  };
}

/**
 * Computes 7 strictly separated verification dimensions for a project.
 * NEVER marks the whole project VERIFIED purely because GitHub & Vercel match!
 */
export function computeProjectVerificationMatrix(
  project: Project,
  now = new Date().toISOString(),
  options?: { partnerProject?: Project | null }
): ProjectVerificationMatrix {
  const res = project.resources;
  const entry = getCanonicalRegistryEntry(project.code);
  const isNonSoftware = entry?.registryClass === 'non_software';
  const isHistorical = entry?.registryClass === 'historical';

  // 1. Repository
  const gh = res?.github;
  const repository: ProjectVerificationMatrix['repository'] = isNonSoftware && !gh?.repoFullName
    ? { status: 'NOT_APPLICABLE', note: 'Dự án phi phần mềm — không yêu cầu repository.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
    : gh?.status === 'verified'
    ? { status: 'VERIFIED', note: `Đã xác minh ${gh.repoFullName}${gh.githubRepoId ? ` (#${gh.githubRepoId})` : ''}.`, verifiedAt: gh.verifiedAt, checkedAt: gh.verifiedAt || now, evidence: `${gh.repoFullName}@${gh.branch || 'main'}${gh.latestCommitSha ? ` (${gh.latestCommitSha.slice(0, 7)})` : ''}`, source: gh.source || 'github_api', latencyMs: null, unverifiedReason: null, nextAction: null }
    : gh?.status === 'error'
    ? { status: 'FAILED', note: gh.lastError || 'Lỗi xác minh GitHub repository.', evidence: gh.repoFullName || null, checkedAt: now, source: gh.source || 'github_api', latencyMs: null, unverifiedReason: gh.lastError || 'GitHub API trả lỗi.', nextAction: 'Kiểm tra quyền GITHUB_TOKEN hoặc tên repository.' }
    : gh?.repoFullName
    ? { status: 'PARTIAL', note: `Đã liên kết ${gh.repoFullName} nhưng chưa xác minh live API.`, evidence: gh.repoFullName, checkedAt: now, source: gh.source || 'manual', latencyMs: null, unverifiedReason: 'Chưa gọi GitHub API xác minh live.', nextAction: 'Chạy xác minh GitHub độc lập.' }
    : entry?.candidateRepo
    ? { status: 'DETECTED', note: `Có ứng viên ưu tiên ${entry.candidateRepo} (chưa xác minh).`, evidence: entry.candidateRepo, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: 'Chưa được Owner xác nhận và xác minh live.', nextAction: 'Xác nhận ứng viên trong Batch Setup.' }
    : { status: isHistorical ? 'NOT_APPLICABLE' : 'UNKNOWN', note: isHistorical ? 'Hồ sơ lịch sử — chờ Owner rà soát.' : 'Chưa liên kết repository.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: isHistorical ? null : 'Thiếu liên kết GitHub repository.', nextAction: isHistorical ? null : 'Chọn repository chính thức hoặc truy ngược từ Vercel.' };

  // 2. Deployment
  const vc = res?.vercel;
  const deployment: ProjectVerificationMatrix['deployment'] = isNonSoftware && !vc?.projectName
    ? { status: 'NOT_APPLICABLE', note: 'Dự án phi phần mềm — không yêu cầu deployment.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
    : vc?.status === 'verified' && vc.lastDeploymentStatus === 'ready'
    ? { status: 'VERIFIED', note: `Vercel ${vc.projectName} (${vc.teamId ? `team ${vc.teamId}` : 'personal'}) đang READY.`, verifiedAt: vc.verifiedAt, checkedAt: vc.verifiedAt || now, evidence: `${vc.vercelProjectId || vc.projectName}${vc.productionUrl ? ` · ${vc.productionUrl}` : ''}`, source: vc.source || 'vercel_api', latencyMs: null, unverifiedReason: null, nextAction: null }
    : vc?.status === 'verified'
    ? { status: 'PARTIAL', note: `Đã liên kết Vercel ${vc.projectName}, trạng thái deploy: ${vc.lastDeploymentStatus || 'unknown'}.`, verifiedAt: vc.verifiedAt, checkedAt: vc.verifiedAt || now, evidence: vc.vercelProjectId || vc.projectName, source: vc.source || 'vercel_api', latencyMs: null, unverifiedReason: `Trạng thái deployment là ${vc.lastDeploymentStatus || 'unknown'}.`, nextAction: 'Chờ deployment READY hoặc kiểm tra build log Vercel.' }
    : vc?.status === 'error'
    ? { status: 'FAILED', note: vc.lastError || 'Lỗi truy cập Vercel project.', evidence: vc.vercelProjectId || vc.projectName || null, checkedAt: now, source: vc.source || 'vercel_api', latencyMs: null, unverifiedReason: vc.lastError || 'Vercel API trả lỗi.', nextAction: 'Chạy Điều tra Vercel 404 / kiểm tra Team ID & quyền token.' }
    : vc?.projectName || vc?.productionUrl
    ? { status: 'PARTIAL', note: `Đã cấu hình ${vc.projectName || vc.productionUrl}, chưa xác minh live Vercel.`, evidence: vc.projectName || vc.productionUrl || null, checkedAt: now, source: vc.source || 'manual', latencyMs: null, unverifiedReason: 'Chưa xác minh live qua Vercel API.', nextAction: 'Quét Universal Vercel Inventory và xác minh bằng Project ID/Team ID.' }
    : { status: 'UNKNOWN', note: 'Chưa xác minh Vercel deployment.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: 'Chưa gắn Vercel project.', nextAction: 'Đối chiếu Vercel theo GitHub Repo ID / domain.' };

  // 3. Runtime (HTTP 200 on homepage alone NEVER proves full backend readiness!)
  const rt = res?.runtimeHealth;
  const runtime: ProjectVerificationMatrix['runtime'] = isNonSoftware && !vc?.productionUrl
    ? { status: 'NOT_APPLICABLE', note: 'Không áp dụng runtime check cho dự án phi phần mềm.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
    : rt?.status === 'healthy'
    ? { status: 'PARTIAL', note: `HTTP ${rt.httpStatus ?? 200} (${rt.latencyMs ?? 0}ms) tại ${rt.url || vc?.productionUrl || 'production'} — mới kiểm tra bề mặt, chưa xác minh toàn bộ backend.`, verifiedAt: null, checkedAt: rt.checkedAt || now, evidence: `HTTP ${rt.httpStatus ?? 200} @ ${rt.url || vc?.productionUrl || ''}`, source: 'public_http_probe', latencyMs: rt.latencyMs ?? null, unverifiedReason: 'HTTP 200 trang chủ không đủ chứng minh toàn bộ API/backend hoạt động.', nextAction: 'Bổ sung health/readiness endpoint chuyên sâu (/api/health/ready).' }
    : rt?.status === 'degraded'
    ? { status: 'PARTIAL', note: rt.note || `Runtime suy giảm (HTTP ${rt.httpStatus ?? '?'}).`, checkedAt: rt.checkedAt || now, evidence: rt.url || null, source: 'public_http_probe', latencyMs: rt.latencyMs ?? null, unverifiedReason: rt.note || 'Phản hồi suy giảm.', nextAction: 'Kiểm tra log Production runtime.' }
    : rt?.status === 'unreachable'
    ? { status: 'FAILED', note: rt.note || 'Không truy cập được URL Production.', checkedAt: rt.checkedAt || now, evidence: rt.url || null, source: 'public_http_probe', latencyMs: rt.latencyMs ?? null, unverifiedReason: rt.note || 'Không thể kết nối.', nextAction: 'Kiểm tra DNS, deployment và TLS.' }
    : { status: 'PENDING', note: 'Chưa kiểm tra HTTP runtime live trên domain Production.', evidence: null, checkedAt: now, source: 'public_http_probe', latencyMs: null, unverifiedReason: 'Chưa thực thi probe runtime.', nextAction: 'Chạy Tự động hoàn tất thiết lập để kiểm tra URL Production.' };

  // 4. Database (dependency/env names NEVER prove live DB connection!)
  const db = res?.database;
  const database: ProjectVerificationMatrix['database'] = !db || db.provider === 'unknown'
    ? isNonSoftware
      ? { status: 'NOT_APPLICABLE', note: 'Dự án phi phần mềm.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
      : { status: 'UNKNOWN', note: 'Chưa phát hiện database provider từ mã nguồn.', evidence: null, checkedAt: now, source: 'source_scan', latencyMs: null, unverifiedReason: 'Chưa quét cấu hình database.', nextAction: 'Chạy DISCOVER từ GitHub.' }
    : db.status === 'NOT_REQUIRED' || db.provider === 'none'
    ? { status: 'NOT_APPLICABLE', note: db.note || 'Không yêu cầu database.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
    : db.status === 'RUNTIME_VERIFIED'
    ? { status: 'VERIFIED', note: `${db.provider} đã xác minh truy vấn runtime.`, verifiedAt: db.verifiedAt || null, checkedAt: db.verifiedAt || now, evidence: db.supabaseProjectRef || db.gcpProjectId || db.provider, source: 'runtime_db_probe', latencyMs: null, unverifiedReason: null, nextAction: null }
    : db.status === 'VERIFIED' || (db.provider === 'supabase_postgres' && res?.supabase.status === 'verified')
    ? { status: 'VERIFIED', note: `${db.provider} đã xác minh kết nối.`, verifiedAt: db.verifiedAt || res?.supabase.verifiedAt || null, checkedAt: db.verifiedAt || res?.supabase.verifiedAt || now, evidence: db.supabaseProjectRef || db.provider, source: 'supabase_api', latencyMs: null, unverifiedReason: null, nextAction: null }
    : db.status === 'CONFIGURED' || db.status === 'LINKED'
    ? { status: 'CONFIGURED', note: db.note || `${db.provider} đã cấu hình, chưa xác minh truy vấn runtime.`, evidence: db.supabaseProjectRef || db.gcpProjectId || db.provider, checkedAt: now, source: 'config_metadata', latencyMs: null, unverifiedReason: 'Biến môi trường/cấu hình không chứng minh kết nối database live.', nextAction: 'Thực hiện kiểm tra kết nối/health DB live.' }
    : db.status === 'NEEDS_AUTHORIZATION'
    ? { status: 'PENDING', note: db.note || `${db.provider} cần cấp quyền/WIF để xác minh.`, evidence: db.gcpProjectId || db.provider, checkedAt: now, source: 'source_scan', latencyMs: null, unverifiedReason: 'Thiếu quyền truy cập provider.', nextAction: 'Owner cấp quyền đọc/probe tối thiểu.' }
    : { status: 'DETECTED', note: db.note || `Phát hiện ${db.provider} từ mã nguồn (chưa xác minh runtime).`, evidence: db.provider, checkedAt: now, source: 'source_scan', latencyMs: null, unverifiedReason: 'Chỉ phát hiện dependency/cấu hình — chưa chứng minh DB đã kết nối.', nextAction: 'Giữ nguyên provider hiện hữu và cấu hình health probe DB.' };

  // 5. Authentication & RBAC
  const authItem = project.readiness.find((i) => i.category === 'auth');
  const authentication: ProjectVerificationMatrix['authentication'] = isNonSoftware
    ? { status: 'NOT_APPLICABLE', note: 'Không áp dụng xác thực phần mềm.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
    : authItem?.stage === 'accepted' || authItem?.stage === 'tested'
    ? { status: 'VERIFIED', note: authItem.note || 'Đã kiểm thử luồng xác thực/RBAC.', verifiedAt: authItem.updatedAt, checkedAt: authItem.updatedAt || now, evidence: authItem.label, source: 'readiness_record', latencyMs: null, unverifiedReason: null, nextAction: null }
    : authItem?.stage === 'connected' || authItem?.stage === 'configured'
    ? { status: 'CONFIGURED', note: authItem.note || 'Đã cấu hình xác thực, chưa nghiệm thu end-to-end.', evidence: authItem.label, checkedAt: authItem.updatedAt || now, source: 'readiness_record', latencyMs: null, unverifiedReason: 'Chưa nghiệm thu E2E phân quyền RBAC.', nextAction: 'Chạy kiểm thử đăng nhập & RBAC 403.' }
    : { status: 'PENDING', note: 'Chưa có bằng chứng kiểm thử xác thực/RBAC độc lập.', evidence: null, checkedAt: now, source: 'readiness_record', latencyMs: null, unverifiedReason: 'Thiếu bằng chứng kiểm thử Auth/RBAC.', nextAction: 'Thực hiện kiểm thử xác thực và phân quyền.' };

  // 6. CI/CD
  const ciStatus = gh?.ciStatus || 'unknown';
  const ci: ProjectVerificationMatrix['ci'] = isNonSoftware
    ? { status: 'NOT_APPLICABLE', note: 'Không áp dụng CI cho dự án phi phần mềm.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
    : ciStatus === 'success'
    ? { status: 'VERIFIED', note: 'GitHub Actions / CI gần nhất PASS.', verifiedAt: gh?.lastSyncedAt || null, checkedAt: gh?.lastSyncedAt || now, evidence: gh?.latestCommitSha ? `SHA ${gh.latestCommitSha.slice(0, 7)}: success` : 'actions: success', source: 'github_actions_api', latencyMs: null, unverifiedReason: null, nextAction: null }
    : ciStatus === 'failure'
    ? { status: 'FAILED', note: 'GitHub Actions / CI gần nhất FAILED.', evidence: gh?.latestCommitSha ? `SHA ${gh.latestCommitSha.slice(0, 7)}: failure` : 'actions: failure', checkedAt: gh?.lastSyncedAt || now, source: 'github_actions_api', latencyMs: null, unverifiedReason: 'Workflow CI thất bại.', nextAction: 'Mở log GitHub Actions và xử lý lỗi.' }
    : ciStatus === 'pending'
    ? { status: 'PENDING', note: 'CI đang chạy hoặc chờ hoàn tất.', evidence: gh?.latestCommitSha ? `SHA ${gh.latestCommitSha.slice(0, 7)}: pending` : 'actions: pending', checkedAt: gh?.lastSyncedAt || now, source: 'github_actions_api', latencyMs: null, unverifiedReason: 'Workflow chưa hoàn tất.', nextAction: 'Kiểm tra lại CI mới sau khi workflow kết thúc.' }
    : { status: 'UNKNOWN', note: 'Chưa có dữ liệu CI live từ GitHub Actions.', evidence: null, checkedAt: now, source: 'github_actions_api', latencyMs: null, unverifiedReason: 'Chưa đọc được GitHub Actions theo commit SHA.', nextAction: 'Chạy Kiểm tra CI mới (bỏ cache).' };

  // 7. Commercial Readiness (PayOS/payments strictly guarded — never activated automatically)
  const paymentItem = project.readiness.find((i) => i.category === 'payment');
  const pay = res?.payments;
  const commercialReadiness: ProjectVerificationMatrix['commercialReadiness'] = isNonSoftware
    ? { status: 'NOT_APPLICABLE', note: 'Không áp dụng sẵn sàng thương mại phần mềm.', evidence: null, checkedAt: now, source: 'canonical_registry', latencyMs: null, unverifiedReason: null, nextAction: null }
    : pay?.provider === 'payos'
    ? { status: 'DETECTED', note: 'Phát hiện PayOS trong mã nguồn (chỉ đọc metadata — KHÔNG kích hoạt thanh toán thật).', evidence: (pay.envKeysFound || []).join(', ') || 'payos_dependency', checkedAt: now, source: 'source_scan', latencyMs: null, unverifiedReason: 'Chưa bật thanh toán thật và chưa nghiệm thu thương mại.', nextAction: 'Owner rà soát pháp lý, sandbox và phê duyệt riêng khi Go Live.' }
    : paymentItem?.stage === 'accepted' || paymentItem?.stage === 'tested'
    ? { status: 'VERIFIED', note: paymentItem.note || 'Đã kiểm thử sẵn sàng thương mại.', verifiedAt: paymentItem.updatedAt, checkedAt: paymentItem.updatedAt || now, evidence: paymentItem.label, source: 'readiness_record', latencyMs: null, unverifiedReason: null, nextAction: null }
    : paymentItem?.stage === 'configured' || paymentItem?.stage === 'connected'
    ? { status: 'CONFIGURED', note: paymentItem.note || 'Đã cấu hình thương mại, chờ kiểm thử & phê duyệt Owner.', evidence: paymentItem.label, checkedAt: paymentItem.updatedAt || now, source: 'readiness_record', latencyMs: null, unverifiedReason: 'Chờ phê duyệt thương mại từ Owner.', nextAction: 'Kiểm thử sandbox & nghiệm thu Owner.' }
    : { status: 'PENDING', note: 'Chưa xác minh thanh toán/pháp lý/vận hành thương mại.', evidence: null, checkedAt: now, source: 'readiness_record', latencyMs: null, unverifiedReason: 'Thiếu bằng chứng sẵn sàng thương mại.', nextAction: 'Hoàn thiện checklist thương mại khi chuẩn bị Go Live.' };

  // Optional read-only evidence inheritance for Owner-confirmed shared platform (e.g. TIM002 -> TIM004)
  let effRepository = repository;
  let effDeployment = deployment;
  let effRuntime = runtime;
  let effDatabase = database;
  let effAuth = authentication;
  let effCi = ci;
  let effCommercial = commercialReadiness;
  let inheritedFrom: string | null = null;
  let inheritedFromRepo: string | null = null;

  const partner = options?.partnerProject;
  if (
    res?.sharedPlatformConfirmed &&
    partner &&
    partner.code.toUpperCase() !== project.code.toUpperCase()
  ) {
    const partnerMatrix = computeProjectVerificationMatrix(partner, now);
    const partnerRepo = partner.resources?.github.repoFullName || partner.repository || '';
    inheritedFrom = partner.code;
    inheritedFromRepo = partnerRepo || null;
    const inheritDim = (
      own: ProjectVerificationMatrix['repository'],
      fromPartner: ProjectVerificationMatrix['repository'],
      label: string
    ) => {
      const ownWeak = own.status === 'UNKNOWN' || own.status === 'PENDING' || own.status === 'DETECTED';
      const partnerStronger =
        fromPartner.status === 'VERIFIED' ||
        fromPartner.status === 'PARTIAL' ||
        fromPartner.status === 'CONFIGURED' ||
        fromPartner.status === 'DETECTED';
      if (!ownWeak || !partnerStronger) return own;
      return {
        ...fromPartner,
        note: `[Kế thừa từ ${partner.code}${partnerRepo ? ` · ${partnerRepo}` : ''}] ${fromPartner.note}`,
        source: `shared_platform_inherited:${partner.code}`,
        evidence: fromPartner.evidence || partnerRepo || label,
      };
    };
    effRepository = inheritDim(repository, partnerMatrix.repository, 'repository');
    effDeployment = inheritDim(deployment, partnerMatrix.deployment, 'deployment');
    effRuntime = inheritDim(runtime, partnerMatrix.runtime, 'runtime');
    effDatabase = inheritDim(database, partnerMatrix.database, 'database');
    effAuth = inheritDim(authentication, partnerMatrix.authentication, 'authentication');
    effCi = inheritDim(ci, partnerMatrix.ci, 'ci');
    effCommercial = inheritDim(commercialReadiness, partnerMatrix.commercialReadiness, 'commercialReadiness');
  }

  const dims = [effRepository, effDeployment, effRuntime, effDatabase, effAuth, effCi, effCommercial];
  const verifiedDimensionCount = dims.filter((d) => d.status === 'VERIFIED').length;
  const failedCount = dims.filter((d) => d.status === 'FAILED').length;

  // Honest summary: never declare entire project VERIFIED just because repo + deployment matched!
  const inheritSuffix = inheritedFrom
    ? ` (kế thừa bằng chứng kỹ thuật từ ${inheritedFrom}${inheritedFromRepo ? ` · ${inheritedFromRepo}` : ''})`
    : '';
  const overallHonestSummary =
    verifiedDimensionCount === 7
      ? `Đạt 7/7 chiều xác minh độc lập${inheritSuffix}.`
      : failedCount > 0
      ? `${verifiedDimensionCount}/7 chiều đã xác minh · ${failedCount} chiều lỗi cần xử lý${inheritSuffix}.`
      : `${verifiedDimensionCount}/7 chiều đã xác minh${inheritSuffix} (không tự đánh dấu VERIFIED toàn dự án khi chưa đủ 7/7 bằng chứng).`;

  return {
    repository: effRepository,
    deployment: effDeployment,
    runtime: effRuntime,
    database: effDatabase,
    authentication: effAuth,
    ci: effCi,
    commercialReadiness: effCommercial,
    overallHonestSummary,
    verifiedDimensionCount,
    totalDimensions: 7,
    evaluatedAt: now,
    inheritedFrom,
    inheritedFromRepo,
  };
}

export function snapshotMappingResources(project: Project): MappingResourceSnapshot {
  return {
    repository: project.resources?.github.repoFullName || project.repository || '',
    branch: project.resources?.github.branch || 'main',
    vercelProjectName: project.resources?.vercel.projectName || '',
    vercelProjectId: project.resources?.vercel.vercelProjectId || null,
    vercelTeamId: project.resources?.vercel.teamId || null,
    productionUrl: project.resources?.vercel.productionUrl || project.deploymentUrl || '',
    domain: project.resources?.vercel.domain || project.domain || '',
    githubStatus: project.resources?.github.status || 'unlinked',
    vercelStatus: project.resources?.vercel.status || 'unlinked',
  };
}

export function mappingSnapshotsDiffer(a: MappingResourceSnapshot, b: MappingResourceSnapshot): boolean {
  return (
    a.repository !== b.repository ||
    a.branch !== b.branch ||
    a.vercelProjectName !== b.vercelProjectName ||
    (a.vercelProjectId || '') !== (b.vercelProjectId || '') ||
    (a.vercelTeamId || '') !== (b.vercelTeamId || '') ||
    a.productionUrl !== b.productionUrl ||
    a.domain !== b.domain ||
    a.githubStatus !== b.githubStatus ||
    a.vercelStatus !== b.vercelStatus
  );
}

export function recordMappingChangeLog(
  store: HubStore,
  entry: Omit<MappingChangeLogEntry, 'id' | 'at'> & { id?: string; at?: string }
): MappingChangeLogEntry | null {
  const alwaysLogActions = new Set([
    'rollback',
    'vercel_project_confirm',
    'shared_platform_confirm',
    'owner_decision_confirm',
    'owner_decision_defer',
    'owner_decision_no_source',
    'owner_decision_reopen',
  ]);
  if (!mappingSnapshotsDiffer(entry.before, entry.after) && !alwaysLogActions.has(entry.action)) {
    return null;
  }
  if (!Array.isArray(store.mappingChangeLog)) store.mappingChangeLog = [];
  const full: MappingChangeLogEntry = {
    ...entry,
    id: entry.id || `mcl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: entry.at || new Date().toISOString(),
  };
  store.mappingChangeLog.unshift(full);
  store.mappingChangeLog = store.mappingChangeLog.slice(0, 200);
  return full;
}

export function applyMappingRollback(
  store: HubStore,
  logId: string,
  actor: string,
  now = new Date().toISOString()
): { ok: true; project: Project; rollbackEntry: MappingChangeLogEntry; originalEntry: MappingChangeLogEntry } | { ok: false; status: number; error: string } {
  const list = Array.isArray(store.mappingChangeLog) ? store.mappingChangeLog : [];
  const target = list.find((item) => item.id === logId);
  if (!target) {
    return { ok: false, status: 404, error: 'Không tìm thấy bản ghi nhật ký thay đổi liên kết.' };
  }
  if (target.action === 'rollback') {
    return { ok: false, status: 400, error: 'Không thể hoàn tác trực tiếp một thao tác hoàn tác trước đó.' };
  }
  if (target.rolledBackAt) {
    return { ok: false, status: 409, error: 'Bản ghi thay đổi này đã được hoàn tác trước đó.' };
  }
  const project = store.projects.find((p) => p.id === target.projectId && !p.isDeleted);
  if (!project) {
    return { ok: false, status: 404, error: 'Không tìm thấy dự án tương ứng để hoàn tác.' };
  }
  if (!project.resources) {
    project.resources = createEmptyResourceConfig(actor);
  }
  const currentSnap = snapshotMappingResources(project);
  project.resources.github.repoFullName = target.before.repository;
  project.resources.github.branch = target.before.branch || 'main';
  project.resources.github.status = target.before.githubStatus;
  if (!target.before.repository) {
    project.resources.github.verifiedAt = null;
  }
  project.resources.vercel.projectName = target.before.vercelProjectName;
  project.resources.vercel.vercelProjectId = target.before.vercelProjectId;
  project.resources.vercel.teamId = target.before.vercelTeamId;
  project.resources.vercel.productionUrl = target.before.productionUrl;
  project.resources.vercel.domain = target.before.domain;
  project.resources.vercel.status = target.before.vercelStatus;
  if (!target.before.vercelProjectName) {
    project.resources.vercel.verifiedAt = null;
  }
  project.resources.updatedAt = now;
  project.resources.updatedBy = actor;
  project.resources.verificationMatrix = computeProjectVerificationMatrix(project, now);
  syncLegacyFieldsFromResources(project);
  syncProjectServicesFromResources(store, project, now);
  project.updatedAt = now;

  target.rolledBackAt = now;
  target.rolledBackBy = actor;

  const rollbackEntry = recordMappingChangeLog(store, {
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    action: 'rollback',
    actor,
    reason: `Hoàn tác liên kết về trạng thái trước thay đổi ${target.id} (không xóa tài nguyên bên ngoài).`,
    before: currentSnap,
    after: target.before,
    rollbackOfId: target.id,
    at: now,
  })!;

  return { ok: true, project, rollbackEntry, originalEntry: target };
}

// --- V3.5.2: Active Projects First Summary, Shared Platform Relation & Evidence-Based Reclassification ---

export const REGISTRY_CLASS_SORT_ORDER: Record<string, number> = {
  active: 0,
  consolidated: 1,
  no_source: 2,
  historical: 3,
  non_software: 4,
};

export function sortBatchItemsActiveFirst<T extends { registryClass?: string; preservedVerified?: boolean; projectCode: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const ra = REGISTRY_CLASS_SORT_ORDER[a.registryClass || 'no_source'] ?? 9;
    const rb = REGISTRY_CLASS_SORT_ORDER[b.registryClass || 'no_source'] ?? 9;
    if (ra !== rb) return ra - rb;
    const pa = a.preservedVerified ? 0 : 1;
    const pb = b.preservedVerified ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return a.projectCode.localeCompare(b.projectCode);
  });
}

export function computeActivePortfolioSummary<T extends { registryClass?: string; status: string; verificationMatrix?: ProjectVerificationMatrix }>(
  items: T[]
): {
  total: number;
  activeTotal: number;
  activeCounts: Record<string, number>;
  activeVerified: number;
  activeReady: number;
  activeNeedsOwner: number;
  activeUnknown: number;
  nonSoftwareCount: number;
  historicalCount: number;
  consolidatedCount: number;
  noSourceCount: number;
  notRequiredCount: number;
  nonSoftwareNotRequired: number;
  historicalNotRequired: number;
  activeRepoVerified: number;
  activeDeployVerified: number;
  activeFullyVerified7: number;
} {
  const activeItems = items.filter((i) => i.registryClass === 'active');
  const activeCounts: Record<string, number> = {};
  for (const item of activeItems) {
    activeCounts[item.status] = (activeCounts[item.status] || 0) + 1;
  }
  const nonSoftwareCount = items.filter((i) => i.registryClass === 'non_software').length;
  const historicalCount = items.filter((i) => i.registryClass === 'historical').length;
  const consolidatedCount = items.filter((i) => i.registryClass === 'consolidated').length;
  const noSourceCount = items.filter((i) => i.registryClass === 'no_source').length;
  const notRequiredCount = items.filter((i) => i.status === 'NOT_REQUIRED').length;
  return {
    total: items.length,
    activeTotal: activeItems.length,
    activeCounts,
    activeVerified: activeCounts.VERIFIED || 0,
    activeReady: activeCounts.READY_FOR_ONE_CLICK || 0,
    activeNeedsOwner: (activeCounts.NEEDS_OWNER_RESOLUTION || 0) + (activeCounts.NEEDS_AUTHORIZATION || 0),
    activeUnknown: activeCounts.UNKNOWN || 0,
    nonSoftwareCount,
    historicalCount,
    consolidatedCount,
    noSourceCount,
    notRequiredCount,
    nonSoftwareNotRequired: nonSoftwareCount,
    historicalNotRequired: historicalCount,
    activeRepoVerified: activeItems.filter((i) => i.verificationMatrix?.repository.status === 'VERIFIED').length,
    activeDeployVerified: activeItems.filter((i) => i.verificationMatrix?.deployment.status === 'VERIFIED').length,
    activeFullyVerified7: activeItems.filter((i) => (i.verificationMatrix?.verifiedDimensionCount ?? 0) === 7).length,
  };
}

/**
 * Only promotes a `no_source` profile (e.g. TIM026 iMix with candidate taminhnghia/iMix-)
 * to `active` when REAL live GitHub evidence confirms the repository exists.
 */
export function maybeReclassifyFromLiveEvidence(
  project: Project,
  evidenceLevel: 'live_api' | 'local_workspace' | 'snapshot_only' | 'unknown'
): { reclassified: boolean; from: string; to: string } {
  const entry = getCanonicalRegistryEntry(project.code);
  const current = project.resources?.registryClass || entry?.registryClass || 'no_source';
  if (current === 'no_source' && evidenceLevel === 'live_api' && project.resources?.github.status === 'verified') {
    if (project.resources) {
      project.resources.registryClass = 'active';
    }
    return { reclassified: true, from: current, to: 'active' };
  }
  return { reclassified: false, from: current, to: current };
}

// --- V3.5.3: Batch Mode Normalization & Separated Processing vs Verification Metrics ---

export const BATCH_EXECUTION_STAGES: ReadonlyArray<import('./src/types.ts').BatchStageId> = [
  'DISCOVER',
  'MATCH',
  'LINK',
  'VERIFY',
  'SYNC',
  'REPORT',
];

export function classifyBatchMode(rawMode: unknown): {
  mode: 'apply_safe' | 'verify_sync' | 'auto_complete';
  shouldLink: boolean;
  shouldVerifyLive: boolean;
  shouldSync: boolean;
} {
  const m = String(rawMode || '').trim().toLowerCase();
  if (m === 'apply_safe' || m === 'link_safe') {
    return { mode: 'apply_safe', shouldLink: true, shouldVerifyLive: false, shouldSync: true };
  }
  if (m === 'auto_complete') {
    return { mode: 'auto_complete', shouldLink: true, shouldVerifyLive: true, shouldSync: true };
  }
  return { mode: 'verify_sync', shouldLink: true, shouldVerifyLive: true, shouldSync: true };
}

/**
 * Strictly separates processing progress (processed / total, e.g. 44/44 = 100%)
 * from live verification success rate (verified / eligible).
 */
export function computeBatchExecutionMetrics(params: {
  totalCount: number;
  processedCount: number;
  verifiedCount: number;
  unverifiedLinkedCount: number;
  readyCount: number;
  notRequiredCount: number;
  checkpointCount: number;
  failedCount: number;
  elapsedMs: number;
  currentProjectCode?: string | null;
  currentService?: string | null;
}): import('./src/types.ts').BatchExecutionMetrics {
  const totalCount = Math.max(0, params.totalCount);
  const processedCount = Math.max(0, Math.min(totalCount, params.processedCount));
  const processingProgressPct = totalCount > 0 ? Math.round((processedCount / totalCount) * 100) : 0;
  const eligibleCount = Math.max(0, totalCount - params.notRequiredCount);
  const verificationRatePct = eligibleCount > 0 ? Math.round((params.verifiedCount / eligibleCount) * 100) : 0;
  return {
    totalCount,
    processedCount,
    processingProgressPct,
    eligibleCount,
    verificationRatePct,
    verifiedCount: params.verifiedCount,
    unverifiedLinkedCount: params.unverifiedLinkedCount,
    readyCount: params.readyCount,
    notRequiredCount: params.notRequiredCount,
    checkpointCount: params.checkpointCount,
    failedCount: params.failedCount,
    elapsedMs: Math.max(0, params.elapsedMs),
    currentProjectCode: params.currentProjectCode ?? null,
    currentService: params.currentService ?? null,
  };
}





