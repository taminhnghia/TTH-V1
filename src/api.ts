import type {
  HubStore,
  Project,
  ProjectResourceConfig,
  RoleId,
  SmartMappingCandidate,
} from './types.ts';

export interface RuntimeMetadata {
  appMode?: 'experience' | 'production';
  authMode?: 'supabase_jwt' | 'experience_demo_isolated';
  persistenceMode?: 'local_json' | 'experience_ephemeral' | 'supabase_postgres' | 'production_unconfigured';
  persistenceLabel?: string;
  isEphemeral?: boolean;
  isVercel?: boolean;
  dbReady?: boolean;
  dbHealthy?: boolean;
  dbInitialized?: boolean;
  snapshotLoaded?: boolean;
  storeVersion?: number;
  lastHealthCheckAt?: string | null;
  lastDbError?: string | null;
  productionFailClosed?: boolean;
  externalMutationsDisabled?: boolean;
  schemaVersion?: string;
  geminiConfigured: boolean;
  geminiModelLabel?: string;
  geminiModelOverride?: boolean;
  openaiConfigured?: boolean;
  anthropicConfigured?: boolean;
  openaiCompatConfigured?: boolean;
  supabaseConfigured?: boolean;
  supabaseUrlConfigured?: boolean;
  supabaseAnonKeyConfigured?: boolean;
  supabaseServiceKeyConfigured?: boolean;
  supabaseAuthConfigured?: boolean;
  supabaseProjectHost?: string | null;
  missingProductionEnv?: string[];
  githubTokenConfigured?: boolean;
  vercelTokenConfigured?: boolean;
}

export interface StoreResponse extends HubStore {
  runtime?: RuntimeMetadata;
}

export type AdapterStatus =
  | 'NOT_CONFIGURED'
  | 'CONFIGURED'
  | 'CONNECTED'
  | 'DISCONNECTED'
  | 'ERROR'
  | 'MANUAL_HANDOFF';

export type AdapterKind =
  | 'ai_api'
  | 'studio_handoff'
  | 'git_platform'
  | 'deploy_platform'
  | 'database'
  | 'storage_docs'
  | 'automation'
  | 'social_ops'
  | 'payment'
  | 'app_builder';

export interface ExternalAdapterStatus {
  id: string;
  name: string;
  kind: AdapterKind;
  state: AdapterStatus;
  keyPresent: boolean;
  permissionStatus: 'verified' | 'unverified' | 'missing' | 'manual_only';
  lastVerifiedAt: string | null;
  lastError: string | null;
  errorCode?: string | null;
  httpStatus?: number | null;
  remediation?: string | null;
  model?: string | null;
  availableFlashModels?: string[];
  latencyMs?: number | null;
  capabilities: string[];
  costConstraint: string;
  setupInstructions: string;
  envKeys: string[];
  supportsLiveProbe: boolean;
  note: string;
}

export interface AdaptersStatusResponse {
  schemaVersion: string;
  appMode: 'experience' | 'production';
  adapters: ExternalAdapterStatus[];
}

export interface ProbeProviderResponse {
  id: string;
  name: string;
  state: AdapterStatus;
  probed: boolean;
  persisted?: boolean;
  persistenceWarning?: string;
  latencyMs?: number;
  model?: string;
  availableFlashModels?: string[];
  errorCode?: string | null;
  httpStatus?: number | null;
  remediation?: string | null;
  lastVerifiedAt?: string | null;
  message: string;
}

export interface TestingMatrixCheck {
  id: string;
  name: string;
  category: string;
  status: string;
  note: string;
}

export interface TestingMatrixResponse {
  schemaVersion: string;
  generatedAt: string;
  checks: TestingMatrixCheck[];
}

export interface VersionConflictEvent {
  path: string;
  expectedVersion?: number;
  currentVersion?: number;
  message: string;
  at: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, data: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

let currentRole: RoleId = 'owner';
let authBearerToken: string | null = null;
let currentStoreVersion: number | null = null;

type ConflictListener = (event: VersionConflictEvent) => void;
const conflictListeners = new Set<ConflictListener>();

export function setApiRole(role: RoleId) {
  currentRole = role;
}

export function setAuthBearerToken(token: string | null) {
  authBearerToken = token;
}

export function getCurrentStoreVersion(): number | null {
  return currentStoreVersion;
}

export function setCurrentStoreVersion(version: number | null) {
  if (version === null || (Number.isInteger(version) && version >= 0)) {
    currentStoreVersion = version;
  }
}

export function onVersionConflict(listener: ConflictListener): () => void {
  conflictListeners.add(listener);
  return () => {
    conflictListeners.delete(listener);
  };
}

function captureStoreVersion(res: Response) {
  const raw = res.headers.get('x-store-version');
  if (!raw) return;
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && parsed >= 0) {
    currentStoreVersion = parsed;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-tim-session': '1',
    'x-tim-role': currentRole,
    'x-tim-actor': `${currentRole}@tim.demo`,
    ...((options.headers as Record<string, string>) || {}),
  };

  if (
    isMutation &&
    currentStoreVersion !== null &&
    !headers['x-expected-version'] &&
    !headers['If-Match']
  ) {
    headers['x-expected-version'] = String(currentStoreVersion);
  }

  if (authBearerToken) {
    headers.Authorization = `Bearer ${authBearerToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 401 && !path.startsWith('/api/session/')) {
    window.dispatchEvent(new Event('tim-login-required'));
  }
  if (res.ok && path === '/api/store') {
    const role = res.headers.get('x-tim-verified-role');
    if (role) window.dispatchEvent(new CustomEvent('tim-verified-role', { detail: role }));
  }
  captureStoreVersion(res);

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = typeof data.code === 'string' ? data.code : undefined;
    const message =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${res.status})`;

    if (res.status === 409 && code === 'VERSION_CONFLICT') {
      const event: VersionConflictEvent = {
        path,
        expectedVersion:
          typeof data.expectedVersion === 'number' ? data.expectedVersion : undefined,
        currentVersion:
          typeof data.currentVersion === 'number' ? data.currentVersion : undefined,
        message,
        at: new Date().toISOString(),
      };
      if (typeof event.currentVersion === 'number') {
        currentStoreVersion = event.currentVersion;
      }
      conflictListeners.forEach((fn) => fn(event));
    }

    throw new ApiError(message, res.status, code, data);
  }

  return data as T;
}

export async function fetchStore(): Promise<StoreResponse> {
  const data = await apiRequest<StoreResponse>('/api/store');
  if (typeof data.runtime?.storeVersion === 'number') {
    currentStoreVersion = data.runtime.storeVersion;
  }
  return data;
}

export function fetchAdaptersStatus(): Promise<AdaptersStatusResponse> {
  return apiRequest<AdaptersStatusResponse>('/api/adapters/status');
}

export const CLIENT_PROBE_TIMEOUT_MS = 15_000;

export async function probeAiProvider(
  providerId: string,
  options?: { timeoutMs?: number }
): Promise<ProbeProviderResponse> {
  const timeoutMs = Math.min(20_000, Math.max(1_000, options?.timeoutMs ?? CLIENT_PROBE_TIMEOUT_MS));
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await apiRequest<ProbeProviderResponse>(
      `/api/adapters/${encodeURIComponent(providerId)}/probe`,
      { method: 'POST', signal: controller.signal }
    );
  } catch (err) {
    if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
      throw new ApiError(
        `Yêu cầu kiểm tra ${providerId} quá thời gian chờ (${Math.round(timeoutMs / 1000)}s) và đã tự hủy phía trình duyệt.`,
        504,
        'TIMEOUT',
        {
          remediation: 'Kiểm tra mạng hoặc độ trễ máy chủ rồi nhấn Thử lại.',
        }
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchTestingMatrix(): Promise<TestingMatrixResponse> {
  return apiRequest<TestingMatrixResponse>('/api/testing/matrix');
}

export const CLIENT_ONE_COMMAND_TIMEOUT_MS = 35_000;

export interface OneCommandPreviewResponse {
  intent: {
    mode: string;
    intentSource: 'explicit' | 'auto_detected';
    matchedProjectId: string | null;
    matchedProjectCode: string | null;
    confidence: 'high' | 'medium' | 'low';
    reasonVi: string;
  };
  modeDef: {
    id: string;
    labelVi: string;
    labelEn: string;
    descriptionVi: string;
    requiresExistingProject: boolean;
    allowsNewProject360: boolean;
    primaryAgents: string[];
  };
  context: {
    generatedAt: string;
    scope: 'project' | 'ecosystem';
    projectId: string | null;
    projectCode: string | null;
    projectName: string | null;
    cacheHit: boolean;
    summaryLine: string;
    counts: { verified: number; inferred: number; unknown: number };
    facts: Array<{ source: string; label: string; value: string; confidence: 'VERIFIED' | 'INFERRED' | 'UNKNOWN' }>;
  };
}

export function previewOneCommandIntent(payload: {
  requestText: string;
  mode?: string | null;
  targetProjectId?: string | null;
}): Promise<OneCommandPreviewResponse> {
  return apiRequest<OneCommandPreviewResponse>('/api/factory/one-command/preview-intent', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchFactoryProjectContext(projectId: string | null, refresh = false) {
  const id = projectId ? encodeURIComponent(projectId) : 'ecosystem';
  return apiRequest<{
    context: OneCommandPreviewResponse['context'];
    modes: OneCommandPreviewResponse['modeDef'][];
    pipelineStages: Array<{ stage: string; labelVi: string; agentIds: string[]; gate?: string }>;
  }>(`/api/factory/context/${id}${refresh ? '?refresh=1' : ''}`);
}

export async function runOneCommandV2(
  payload: {
    requestText: string;
    mode?: string | null;
    scope?: import('./types.ts').OneCommandScope | null;
    targetProjectId?: string | null;
    selectedProjectIds?: string[];
    forceRefresh?: boolean;
    includeNonSoftware?: boolean;
  },
  options?: { timeoutMs?: number }
): Promise<{
  blueprint: Record<string, unknown> | null;
  gate: Record<string, unknown> | null;
  run: import('./types.ts').OneCommandRun;
  outputKind?: import('./types.ts').ModeOutputKind;
  requiresGate01?: boolean;
  modeOutput?: import('./types.ts').ModeSpecificOutput | null;
  consolidatedReport?: import('./types.ts').ConsolidatedPortfolioAuditReport | null;
  projectContext: OneCommandPreviewResponse['context'];
  mode: string;
  scope?: import('./types.ts').OneCommandScope;
  modelUsed: string | null;
  usageTokens: number | null;
  elapsedMs: number;
}> {
  const timeoutMs = Math.min(45_000, Math.max(5_000, options?.timeoutMs ?? CLIENT_ONE_COMMAND_TIMEOUT_MS));
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await apiRequest('/api/factory/one-command', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
      throw new ApiError(
        `Yêu cầu One Command quá thời gian chờ (${Math.round(timeoutMs / 1000)}s) và đã tự hủy phía trình duyệt.`,
        504,
        'TIMEOUT',
        { remediation: 'Kiểm tra lịch sử chạy để xem tác vụ đã lưu hoặc thử lại với yêu cầu ngắn gọn hơn.' }
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export interface ProjectSystemAdapterSummary {
  github: { id: string; name: string; state: string; lastVerifiedAt: string | null; model: string | null; lastError: string | null };
  vercel: { id: string; name: string; state: string; lastVerifiedAt: string | null; model: string | null; lastError: string | null };
  supabase: { id: string; name: string; state: string; lastVerifiedAt: string | null; connected: boolean; configuredRef: string | null; lastError: string | null };
  gemini: { id: string; name: string; state: string; lastVerifiedAt: string | null; model: string | null; activeModelLabel: string; lastError: string | null };
}

export interface ProjectResourcesResponse {
  projectId: string;
  projectCode: string;
  projectName: string;
  resources: ProjectResourceConfig;
  systemStatus: ProjectSystemAdapterSummary;
}

export function fetchProjectResources(projectId: string): Promise<ProjectResourcesResponse> {
  return apiRequest<ProjectResourcesResponse>(`/api/projects/${encodeURIComponent(projectId)}/resources`);
}

export function saveProjectResources(
  projectId: string,
  payload: {
    github?: { repoFullName?: string; branch?: string; repositoryId?: string | null };
    vercel?: { projectName?: string; vercelProjectId?: string | null; productionUrl?: string; domain?: string };
    supabase?: { projectRef?: string };
    gemini?: { model?: string; enabled?: boolean };
  }
): Promise<{ project: Project; resources: ProjectResourceConfig; systemStatus: ProjectSystemAdapterSummary }> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/resources`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function unlinkProjectResource(
  projectId: string,
  kind: 'github' | 'vercel' | 'supabase' | 'gemini'
): Promise<{ project: Project; resources: ProjectResourceConfig; externalResourcesUntouched: boolean }> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/resources/${kind}/unlink`, {
    method: 'POST',
  });
}

export function verifyProjectResources(
  projectId: string,
  targets?: Array<'github' | 'vercel' | 'supabase' | 'gemini'>,
  options?: { forceFreshCi?: boolean }
): Promise<{
  projectId: string;
  resources: ProjectResourceConfig;
  results: Record<string, { ok: boolean; status: string; message: string; freshCi?: boolean }>;
  forceFreshCi?: boolean;
  vercel404Investigation?: {
    projectCode: string;
    causeCode: string;
    scopesChecked: number;
    projectsDiscovered: number;
    matchedElsewhere: import('./types.ts').UniversalVercelProjectEntry | null;
    diagnosis: string;
    remediation: string;
  } | null;
  persisted: boolean;
  systemStatus: ProjectSystemAdapterSummary;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/resources/verify`, {
    method: 'POST',
    body: JSON.stringify({ targets, forceFreshCi: options?.forceFreshCi === true }),
  });
}

export function syncProjectResources(
  projectId: string
): Promise<{
  projectId: string;
  resources: ProjectResourceConfig;
  notes: string[];
  persisted: boolean;
  systemStatus: ProjectSystemAdapterSummary;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/resources/sync`, {
    method: 'POST',
  });
}

export function fetchSmartMappings(): Promise<{
  summary: { verified: number; suggested: number; ambiguous: number; unknown: number; total: number };
  candidates: SmartMappingCandidate[];
  generatedAt: string;
}> {
  return apiRequest('/api/portfolio/smart-mappings');
}

export function approveSmartMappings(
  items: Array<{ projectId: string; repositoryId: string; force?: boolean }>
): Promise<{ approved: number; skippedVerified: number; skippedMissing: number }> {
  return apiRequest('/api/portfolio/smart-mappings/approve', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
}

// --- V3.4.0 TH61–TH75 Client API Helpers ---

export function fetchSetupAccounts(): Promise<{
  accounts: import('./types.ts').ProviderAccountConnection[];
  schemaVersion: string;
}> {
  return apiRequest('/api/ecosystem/setup-accounts');
}

export function fetchUniversalAdapters(): Promise<{
  adapters: import('./types.ts').ServiceAdapterContract[];
  schemaVersion: string;
}> {
  return apiRequest('/api/ecosystem/adapters');
}

export function fetchEcosystemApps(): Promise<{
  apps: Array<{ id: string; name: string; status: string; category: string; ownsDatabase: boolean }>;
  schemaVersion: string;
}> {
  return apiRequest('/api/ecosystem/apps');
}

export function fetchProjectConfigDiff(projectId: string): Promise<import('./types.ts').ProjectConfigDiffReport> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/config-diff`);
}

export function fetchProjectGoLiveReadiness(projectId: string): Promise<import('./types.ts').GoLiveReadinessReport> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/golive-readiness`);
}

export function runOneClickSetup(payload: {
  projectId: string;
  services?: string[];
  dryRun?: boolean;
  retryJobId?: string;
}): Promise<{
  job: import('./types.ts').AutomationJob;
  stages: string[];
  checkpoints: import('./types.ts').AutomationCheckpoint[];
  evidence: import('./types.ts').VerificationEvidenceRecord[];
  persisted: boolean;
}> {
  return apiRequest('/api/setup/one-click', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runBatchSetup(payload: {
  projectIds: string[];
  services?: string[];
  dryRun?: boolean;
  mode?: 'preview' | 'link_safe' | 'verify_and_sync' | 'auto_complete';
  verifyLive?: boolean;
  concurrency?: number;
  allowDuplicate?: boolean;
  repoOverrides?: Record<string, string>;
}): Promise<{
  schemaVersion?: string;
  job: import('./types.ts').AutomationJob;
  dryRun: boolean;
  executionMetrics?: import('./types.ts').BatchExecutionMetrics;
  stageResults?: import('./types.ts').BatchStageResult[];
  report: Array<{ projectId: string; projectCode?: string; status: string; resolutionStatus?: string; message: string; missingRequired?: string[]; proposedChanges?: string[] }>;
  items?: import('./types.ts').BatchResolutionItem[];
}> {
  return apiRequest('/api/setup/batch', {
    method: 'POST',
    body: JSON.stringify({ dryRun: true, ...payload }),
  });
}

export function fetchAutomationJobs(): Promise<{ jobs: import('./types.ts').AutomationJob[] }> {
  return apiRequest('/api/jobs');
}

export function fetchAutomationCheckpoints(): Promise<{ checkpoints: import('./types.ts').AutomationCheckpoint[] }> {
  return apiRequest('/api/checkpoints');
}

export function resolveAutomationCheckpoint(
  checkpointId: string,
  decision: 'approved' | 'rejected',
  note?: string
): Promise<{ checkpoint: import('./types.ts').AutomationCheckpoint }> {
  return apiRequest(`/api/checkpoints/${encodeURIComponent(checkpointId)}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ decision, note }),
  });
}

// --- V3.4.1 TH76–TH87 Client API Helpers ---

export function discoverVercelUniversal(): Promise<import('./types.ts').UniversalVercelDiscoveryReport> {
  return apiRequest('/api/inventory/vercel/discover');
}

export function fetchGlobalInventory(): Promise<import('./types.ts').GlobalInventoryReport> {
  return apiRequest('/api/inventory/global');
}

export function fetchServiceAccessCheck(): Promise<{
  checks: import('./types.ts').ServiceAccessCheckItem[];
  vercelReport: import('./types.ts').UniversalVercelDiscoveryReport | null;
  checkedAt: string;
}> {
  return apiRequest('/api/services/access-check');
}

export function discoverProjectFromRepo(
  projectId: string,
  payload?: { repoFullName?: string; branch?: string; apply?: boolean; syncProfileVersion?: boolean }
): Promise<{
  report: import('./types.ts').RepositoryDiscoveryReport;
  applied: boolean;
  persisted: boolean;
  project?: Project | null;
  resources?: ProjectResourceConfig | null;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/discover-from-repo`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export function analyzeBatchSetup(payload: {
  projectIds?: string[];
  repoOverrides?: Record<string, string>;
  includeLiveInventory?: boolean;
}): Promise<{
  schemaVersion?: string;
  dryRun: boolean;
  total: number;
  counts: Record<string, number>;
  activeSummary?: {
    activeTotal: number;
    activeVerified: number;
    activeReady: number;
    activeNeedsOwner: number;
    activeUnknown: number;
    nonSoftwareCount: number;
    historicalCount: number;
    consolidatedCount: number;
    noSourceCount: number;
    notRequiredCount: number;
  };
  items: import('./types.ts').BatchResolutionItem[];
  vercelInventoryCount?: number;
  vercelDiagnosisCode?: string | null;
  analyzedAt: string;
}> {
  return apiRequest('/api/batch/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resumeAutomationJob(jobId: string): Promise<{
  job: import('./types.ts').AutomationJob;
  resumedInPlace: boolean;
  duplicateJobCreated: boolean;
  skippedCompleted: string[];
  resumedSteps: string[];
}> {
  return apiRequest(`/api/jobs/${encodeURIComponent(jobId)}/resume`, {
    method: 'POST',
  });
}

export function fetchCanonicalRegistry(): Promise<{
  schemaVersion: string;
  total: number;
  preservedVerifiedCodes: string[];
  classCounts: Record<string, number>;
  candidateCount: number;
  items: Array<
    import('./types.ts').CanonicalProjectEntry & {
      projectId: string | null;
      lifecycleStatus: string | null;
      version: string | null;
      currentRepo: string;
      githubStatus: string;
      vercelProjectName: string;
      vercelStatus: string;
      databaseProvider: string;
      paymentProvider: string;
      verificationMatrix: import('./types.ts').ProjectVerificationMatrix | null;
    }
  >;
  generatedAt: string;
}> {
  return apiRequest('/api/portfolio/canonical-registry');
}

export function fetchMappingChangeLog(projectId?: string): Promise<{
  schemaVersion: string;
  total: number;
  entries: import('./types.ts').MappingChangeLogEntry[];
}> {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return apiRequest(`/api/mapping/changelog${qs}`);
}

export function rollbackMappingChange(logId: string): Promise<{
  ok: boolean;
  persisted: boolean;
  externalResourcesUntouched: boolean;
  project: Project;
  rollbackEntry: import('./types.ts').MappingChangeLogEntry;
  originalEntry: import('./types.ts').MappingChangeLogEntry;
}> {
  return apiRequest(`/api/mapping/changelog/${encodeURIComponent(logId)}/rollback`, {
    method: 'POST',
  });
}

// --- V3.5.2 Helpers ---
export function confirmBatchCandidates(payload: {
  confirmations: Array<{ projectId: string; repoFullName: string }>;
  dryRun?: boolean;
}): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted?: boolean;
  planned: Array<{
    projectId: string;
    projectCode: string;
    repoFullName: string;
    action: 'will_link' | 'skip_verified' | 'skip_invalid' | 'skip_not_found' | 'skip_same';
    reason: string;
  }>;
  willLinkCount: number;
  appliedCount: number;
  skippedCount: number;
  changelogEntries: import('./types.ts').MappingChangeLogEntry[];
}> {
  return apiRequest('/api/batch/confirm-candidates', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function reverseLookupVercelProject(
  projectId: string,
  payload?: { vercelProjectNameOrId?: string; apply?: boolean; dryRun?: boolean }
): Promise<{
  ok: boolean;
  dryRun?: boolean;
  projectId: string;
  projectCode: string;
  query: string;
  found: boolean;
  applied: boolean;
  cachedRepoAdded?: boolean;
  discoveredCandidate?: import('./types.ts').DiscoveredRepoCandidate | null;
  vercelProject: import('./types.ts').UniversalVercelProjectEntry | null;
  repoFullName: string | null;
  githubRepoId: number | null;
  source: 'vercel_git_link' | 'prod_deploy_source' | 'inventory_none' | 'api_error';
  evidence: string;
  changelogEntry: import('./types.ts').MappingChangeLogEntry | null;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/reverse-lookup-vercel`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export function investigateProjectVercel404(projectId: string): Promise<{
  ok: boolean;
  projectId: string;
  projectCode: string;
  queriedProjectId: string | null;
  queriedProjectName: string | null;
  projectTeamId: string | null;
  projectTeamSlug: string | null;
  configuredTeamId: string | null;
  configuredTeamSlug: string | null;
  causeCode: string;
  scopesChecked: number;
  projectsDiscovered: number;
  matchedElsewhere: import('./types.ts').UniversalVercelProjectEntry | null;
  diagnosis: string;
  remediation: string;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/vercel/investigate-404`, {
    method: 'POST',
  });
}

export function updateProjectSharedPlatform(
  projectId: string,
  payload: { sharedPlatformWith: string | null; confirmed?: boolean; note?: string; dryRun?: boolean }
): Promise<{
  ok: boolean;
  dryRun?: boolean;
  persisted: boolean;
  project: Project;
  sharedPlatformWith: string | null;
  sharedPlatformConfirmed: boolean;
  partnerRepo?: string | null;
  changelogEntry?: import('./types.ts').MappingChangeLogEntry | null;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/shared-platform`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- V3.5.3 Helpers ---
export function retryFailedJob(jobId: string): Promise<{
  ok: boolean;
  job: import('./types.ts').AutomationJob;
  retriedCount: number;
  resolvedCount: number;
  stillFailed?: string[];
  message?: string;
}> {
  return apiRequest(`/api/jobs/${encodeURIComponent(jobId)}/retry-failed`, {
    method: 'POST',
  });
}

export function cancelAutomationJob(jobId: string): Promise<{
  job: import('./types.ts').AutomationJob;
}> {
  return apiRequest(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
  });
}

export function resolveProjectCandidate(
  projectId: string,
  createCheckpoint = true,
  dryRun = false
): Promise<{
  ok: boolean;
  dryRun?: boolean;
  projectId: string;
  projectCode: string;
  checkpointId: string | null;
  discoveredCandidate?: import('./types.ts').DiscoveredRepoCandidate | null;
  status: 'FOUND_SINGLE' | 'AMBIGUOUS' | 'UNKNOWN';
  repoCandidates: string[];
  vercelCandidates: import('./types.ts').UniversalVercelProjectEntry[];
  matchedGithubRepoId?: number | null;
  source?: string;
  evidence: string;
  checkpointInstruction: string | null;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/resolve-candidate`, {
    method: 'POST',
    body: JSON.stringify({ createCheckpoint, dryRun }),
  });
}

export function fetchEcosystemContracts(): Promise<{
  schemaVersion: string;
  contracts: Array<Record<string, unknown>>;
  total: number;
  autoCrossProjectAccess: boolean;
}> {
  return apiRequest('/api/ecosystem/contracts');
}

export function validateEcosystemContract(payload: Record<string, unknown>): Promise<{
  schemaVersion: string;
  ok: boolean;
  errors: string[];
  contractId?: string;
}> {
  return apiRequest('/api/ecosystem/contracts/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- V3.5.4 Helpers: Paginated Inventory, Lookup by GitHub ID, Owner Resolution Center ---
export function fetchGithubRepositories(params?: {
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  ok: boolean;
  schemaVersion: string;
  q: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  totalInventory: number;
  items: import('./types.ts').RepositoryRecord[];
}> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/api/inventory/github/repositories${suffix}`);
}

export function lookupGithubRepositoryById(
  githubRepoId: number,
  options?: { addToCache?: boolean; dryRun?: boolean }
): Promise<{
  ok: boolean;
  dryRun?: boolean;
  githubRepoId: number;
  found: boolean;
  accessStatus: 'accessible' | 'not_found' | 'forbidden' | 'token_missing';
  cached: import('./types.ts').RepositoryRecord | null;
  addedToCache: boolean;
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
  return apiRequest('/api/inventory/github/lookup-by-id', {
    method: 'POST',
    body: JSON.stringify({ githubRepoId, ...(options || {}) }),
  });
}

export function submitOwnerDecision(
  projectId: string,
  payload: {
    decision: import('./types.ts').OwnerDecisionKind;
    note?: string;
    repoFullName?: string;
    githubRepoId?: number | null;
    sharedPlatformWith?: string | null;
    dryRun?: boolean;
  }
): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  project: Project;
  decision: import('./types.ts').OwnerDecisionKind;
  resolvedCheckpoints?: number;
  externalResourcesUntouched?: boolean;
  changelogEntry?: import('./types.ts').MappingChangeLogEntry | null;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/owner-decision`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchOwnerResolutionQueue(includeResolved = false): Promise<{
  ok: boolean;
  schemaVersion: string;
  includeResolved: boolean;
  waitingCount: number;
  total: number;
  items: import('./types.ts').OwnerResolutionQueueItem[];
  generatedAt: string;
}> {
  const qs = includeResolved ? '?includeResolved=1' : '';
  return apiRequest(`/api/owner/resolution-queue${qs}`);
}

export function confirmVercelProject(
  projectId: string,
  payload: {
    vercelProjectId: string;
    projectName: string;
    teamId?: string | null;
    teamSlug?: string | null;
    productionUrl?: string | null;
    domain?: string | null;
    note?: string;
    dryRun?: boolean;
  }
): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  project: Project;
  vercelProjectId: string | null;
  projectName: string;
  teamId: string | null;
  teamSlug: string | null;
  productionUrl: string | null;
  domain: string | null;
  resolvedCheckpoints?: number;
  evidence: string;
  changelogEntry?: import('./types.ts').MappingChangeLogEntry | null;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/vercel/confirm`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- V3.6.0 Autonomous Project Operations Helpers ---
export function fetchOpsOverview(): Promise<import('./types.ts').OpsDashboardResponse> {
  return apiRequest('/api/ops/overview');
}

export function fetchOwnerFinalization(): Promise<{
  ok: boolean;
  schemaVersion: string;
  total: number;
  pendingCount: number;
  proPreservationCount: number;
  deferredCandidateCount: number;
  records: import('./types.ts').OwnerFinalizationRecord[];
  generatedAt: string;
}> {
  return apiRequest('/api/ops/owner-finalization');
}

export function confirmOwnerFinalization(payload: {
  dryRun?: boolean;
  decisions: Array<{
    projectCode: string;
    action: import('./types.ts').OwnerFinalizationAction;
    note?: string;
    confirmPermanentNoSource?: boolean;
  }>;
}): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  schemaVersion: string;
  plannedCount?: number;
  appliedCount?: number;
  resolvedCheckpoints?: number;
  auditEntriesTotal?: number;
  message?: string;
  records?: import('./types.ts').OwnerFinalizationRecord[];
}> {
  return apiRequest('/api/ops/owner-finalization/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runOpsHealthCheck(payload?: {
  projectIds?: string[];
  probeLive?: boolean;
  dryRun?: boolean;
  force?: boolean;
}): Promise<{
  ok: boolean;
  dryRun: boolean;
  schemaVersion: string;
  checkedCount: number;
  healthyCount: number;
  degradedCount: number;
  newIncidentsCount: number;
  durationMs: number;
  findings: Array<{ projectCode: string; status: string; issue?: string }>;
  config: import('./types.ts').HealthMonitorConfig;
}> {
  return apiRequest('/api/ops/health-check', {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export function updateOpsHealthMonitorConfig(payload: {
  pollingIntervalMinutes?: number;
  paused?: boolean;
  enabled?: boolean;
}): Promise<{
  ok: boolean;
  schemaVersion: string;
  config: import('./types.ts').HealthMonitorConfig;
}> {
  return apiRequest('/api/ops/health-monitor/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function transitionOpsIncident(
  incidentId: string,
  payload: {
    approve?: boolean;
    nextStage?: import('./types.ts').OpsIncidentWorkflowStage;
    resolve?: boolean;
  }
): Promise<{
  ok: boolean;
  schemaVersion: string;
  incident: import('./types.ts').OpsIncident;
}> {
  return apiRequest(`/api/ops/incidents/${encodeURIComponent(incidentId)}/transition`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function dispatchOpsAgentTask(
  agentId: string,
  payload: { projectId?: string; taskTitle?: string }
): Promise<{
  ok: boolean;
  schemaVersion: string;
  task: import('./types.ts').AgentRoleTaskEntry;
}> {
  return apiRequest(`/api/ops/agents/${encodeURIComponent(agentId)}/run-task`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchProjectSetupChecklist(projectId: string): Promise<{
  ok: boolean;
  schemaVersion: string;
  checklist: import('./types.ts').ProjectSetupChecklist;
}> {
  return apiRequest(`/api/ops/setup-checklist/${encodeURIComponent(projectId)}`);
}

export function fetchOperationalExport(): Promise<Record<string, unknown>> {
  return apiRequest('/api/ops/export');
}

// --- V3.7.0 Autonomous Operations & AI Auto Repair Helpers ---
export function fetchV37OpsOverview(): Promise<import('./types.ts').V37OpsOverviewResponse> {
  return apiRequest('/api/ops/v37/overview');
}

export function detectRepairIncidents(payload?: {
  projectIds?: string[];
  dryRun?: boolean;
  idempotencyKey?: string;
}): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  schemaVersion: string;
  scannedCount: number;
  detectedCount: number;
  createdCount: number;
  dedupedCount: number;
  preview?: unknown[];
  incidents?: import('./types.ts').RepairIncident[];
  job: import('./types.ts').RepairJob | null;
}> {
  return apiRequest('/api/ops/repairs/detect', {
    method: 'POST',
    body: JSON.stringify(payload || { dryRun: true }),
  });
}

export function advanceRepairIncident(
  incidentId: string,
  payload: {
    nextStage?: import('./types.ts').RepairPipelineStage;
    approve?: boolean;
    note?: string;
    verificationEvidence?: string;
    dryRun?: boolean;
  }
): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  schemaVersion: string;
  incident: import('./types.ts').RepairIncident;
}> {
  return apiRequest(`/api/ops/repairs/incidents/${encodeURIComponent(incidentId)}/advance`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function retryRepairJob(jobId: string): Promise<{
  ok: boolean;
  schemaVersion: string;
  backoffMs: number;
  job: import('./types.ts').RepairJob;
}> {
  return apiRequest(`/api/ops/repairs/jobs/${encodeURIComponent(jobId)}/retry`, { method: 'POST' });
}

export function resumeRepairJob(jobId: string): Promise<{
  ok: boolean;
  idempotent: boolean;
  schemaVersion: string;
  job: import('./types.ts').RepairJob;
}> {
  return apiRequest(`/api/ops/repairs/jobs/${encodeURIComponent(jobId)}/resume`, { method: 'POST' });
}

export function createAgentCollabTask(payload: {
  title: string;
  agentId: string;
  projectId?: string;
  incidentId?: string;
  dependsOnTaskIds?: string[];
  dryRun?: boolean;
}): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  schemaVersion: string;
  task: import('./types.ts').AgentCollaborationTask;
}> {
  return apiRequest('/api/ops/orchestration/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function handoverAgentCollabTask(
  taskId: string,
  payload: { toAgentId: string; message: string; evidenceRef?: string }
): Promise<{
  ok: boolean;
  schemaVersion: string;
  task: import('./types.ts').AgentCollaborationTask;
  handover: import('./types.ts').AgentHandoverMessage;
}> {
  return apiRequest(`/api/ops/orchestration/tasks/${encodeURIComponent(taskId)}/handover`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runOneCommandOps(payload: {
  command: string;
  dryRun?: boolean;
}): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  schemaVersion: string;
  plan: import('./types.ts').OneCommandPlan;
}> {
  return apiRequest('/api/ops/one-command', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAutomationSchedule(
  scheduleId: string,
  payload: { enabled?: boolean; intervalMinutes?: number }
): Promise<{
  ok: boolean;
  schemaVersion: string;
  schedule: import('./types.ts').AutomationScheduleConfig;
}> {
  return apiRequest(`/api/ops/schedules/${encodeURIComponent(scheduleId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function runAutomationScheduleNow(
  scheduleId: string,
  payload?: { dryRun?: boolean }
): Promise<{
  ok: boolean;
  dryRun: boolean;
  persisted: boolean;
  schemaVersion: string;
  scheduleId: string;
  summary: string;
}> {
  return apiRequest(`/api/ops/schedules/${encodeURIComponent(scheduleId)}/run`, {
    method: 'POST',
    body: JSON.stringify(payload || { dryRun: true }),
  });
}

// --- V3.8.0 One-Time Setup Engine, Connection Center, Owner Checkpoints & Batch Audits ---
export function fetchV38ConnectionCenter(): Promise<import('./types.ts').ConnectionCenterReport> {
  return apiRequest('/api/v38/connection-center');
}

export function previewSafeEnvImport(rawEnvText: string): Promise<
  import('./types.ts').EnvImportAuditEntry & { securityNote: string }
> {
  return apiRequest('/api/v38/env-import/preview', {
    method: 'POST',
    body: JSON.stringify({ rawEnvText }),
  });
}

export function fetchV38SetupEnginePlan(projectId: string): Promise<import('./types.ts').SetupEngineProjectPlan> {
  return apiRequest(`/api/v38/setup-engine/${encodeURIComponent(projectId)}`);
}

export function planAllV38SetupEngine(): Promise<{
  schemaVersion: string;
  plansCount: number;
  excludedCount: number;
  dryRunDefault: true;
  plans: import('./types.ts').SetupEngineProjectPlan[];
}> {
  return apiRequest('/api/v38/setup-engine/plan-all', { method: 'POST' });
}

export function fetchV38OwnerCheckpoints(): Promise<import('./types.ts').OwnerCheckpointCenterReport> {
  return apiRequest('/api/v38/owner-checkpoints');
}

export function fetchV38BatchAudits(): Promise<{ jobs: import('./types.ts').V38BatchAuditJob[] }> {
  return apiRequest('/api/v38/batch-audits');
}

export function startV38BatchAudit(payload: {
  scope?: 'SELECTED_PROJECTS' | 'ALL_ACTIVE_PROJECTS';
  selectedProjectIds?: string[];
  concurrency?: number;
}): Promise<{
  job: import('./types.ts').V38BatchAuditJob;
  consolidatedReport: import('./types.ts').ConsolidatedPortfolioAuditReport;
}> {
  return apiRequest('/api/v38/batch-audits', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function cancelV38BatchAudit(jobId: string): Promise<{ job: import('./types.ts').V38BatchAuditJob }> {
  return apiRequest(`/api/v38/batch-audits/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
}

export function resumeV38BatchAudit(jobId: string): Promise<{
  job: import('./types.ts').V38BatchAuditJob;
  resumedCount: number;
}> {
  return apiRequest(`/api/v38/batch-audits/${encodeURIComponent(jobId)}/resume`, { method: 'POST' });
}

export function fetchV38ModeReports(params?: {
  mode?: string;
  projectId?: string;
}): Promise<{ total: number; reports: import('./types.ts').ModeSpecificOutput[] }> {
  const qs = new URLSearchParams();
  if (params?.mode) qs.set('mode', params.mode);
  if (params?.projectId) qs.set('projectId', params.projectId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/api/v38/mode-reports${suffix}`);
}

// --- V3.8.1 Neon PostgreSQL Read-Only Live Integration Helpers ---
export function fetchNeonStatus(): Promise<{
  schemaVersion: string;
  snapshot: import('./types.ts').NeonStatusSnapshot;
  logsCount: number;
}> {
  return apiRequest('/api/v38/neon/status');
}

export function verifyNeonConnection(): Promise<{
  schemaVersion: string;
  snapshot: import('./types.ts').NeonStatusSnapshot;
  log: import('./types.ts').NeonLogEntry;
}> {
  return apiRequest('/api/v38/neon/verify', { method: 'POST' });
}

export function refreshNeonMetadata(): Promise<{
  schemaVersion: string;
  snapshot: import('./types.ts').NeonStatusSnapshot;
  log: import('./types.ts').NeonLogEntry;
}> {
  return apiRequest('/api/v38/neon/refresh', { method: 'POST' });
}

export function fetchNeonResources(): Promise<{
  schemaVersion: string;
  provider: 'neon_postgres';
  authorizedScope: 'project_scoped';
  projectId: string | null;
  projectName: string | null;
  regionId: string | null;
  apiStatus: import('./types.ts').NeonApiVerificationStatus;
  branches: import('./types.ts').NeonBranchInfo[];
  databases: import('./types.ts').NeonDatabaseInfo[];
  endpoints: import('./types.ts').NeonEndpointInfo[];
  note: string;
}> {
  return apiRequest('/api/v38/neon/resources');
}

export function fetchNeonQuota(): Promise<{
  schemaVersion: string;
  provider: 'neon_postgres';
  projectId: string | null;
  plan: string | null;
  apiStatus: import('./types.ts').NeonApiVerificationStatus;
  usageQuota: import('./types.ts').NeonUsageQuota;
}> {
  return apiRequest('/api/v38/neon/quota');
}

export function fetchNeonLogs(): Promise<{
  schemaVersion: string;
  logs: import('./types.ts').NeonLogEntry[];
}> {
  return apiRequest('/api/v38/neon/logs');
}

export function fetchDatabaseProviders(): Promise<{
  schemaVersion: string;
  primaryHubProvider: 'supabase_postgres';
  secondaryLabProvider: 'neon_postgres';
  autoSwitchAllowed: false;
  providers: Array<{ id: string; label: string; role: string; projectCount: number; status?: string }>;
  recommendationSampleForNewPostgresApp: import('./types.ts').DatabaseProviderRecommendation;
  otherOrUnknownCount: number;
}> {
  return apiRequest('/api/v38/database-providers');
}

// --- V3.8.2 Resource Cleanup Center & Cost Control Helpers ---
export function fetchCleanupStatus(): Promise<{
  schemaVersion: string;
  cleanupState: {
    lastScan: import('./types.ts').CleanupScanReport | null;
    proposals: import('./types.ts').CleanupApprovalProposal[];
    logs: import('./types.ts').CleanupAuditLogEntry[];
  };
  databaseDeletionBlocked: boolean;
  dryRunDefault: boolean;
}> {
  return apiRequest('/api/v38/cleanup/status');
}

export function runCleanupScan(): Promise<{
  schemaVersion: string;
  report: import('./types.ts').CleanupScanReport;
  log: import('./types.ts').CleanupAuditLogEntry;
}> {
  return apiRequest('/api/v38/cleanup/scan', { method: 'POST' });
}

export function createCleanupProposalApi(payload: {
  resourceIds: string[];
  reasonVi: string;
  actionOverrides?: Record<string, import('./types.ts').CleanupActionType>;
}): Promise<{
  schemaVersion: string;
  proposal: import('./types.ts').CleanupApprovalProposal;
  log: import('./types.ts').CleanupAuditLogEntry;
}> {
  return apiRequest('/api/v38/cleanup/proposals', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function approveCleanupProposalApi(proposalId: string): Promise<{
  schemaVersion: string;
  proposal: import('./types.ts').CleanupApprovalProposal;
  log: import('./types.ts').CleanupAuditLogEntry;
}> {
  return apiRequest(`/api/v38/cleanup/proposals/${encodeURIComponent(proposalId)}/approve`, {
    method: 'POST',
  });
}

export function rejectCleanupProposalApi(proposalId: string, reason: string): Promise<{
  schemaVersion: string;
  proposal: import('./types.ts').CleanupApprovalProposal;
  log: import('./types.ts').CleanupAuditLogEntry;
}> {
  return apiRequest(`/api/v38/cleanup/proposals/${encodeURIComponent(proposalId)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function executeCleanupProposalApi(
  proposalId: string,
  payload: { dryRun?: boolean; confirmExactIds?: string[] }
): Promise<{
  schemaVersion: string;
  dryRun: boolean;
  executed: boolean;
  proposal: import('./types.ts').CleanupApprovalProposal;
  simulatedActions?: Array<{ id: string; action: string; fingerprint: string }>;
  results?: Array<{ id: string; action: string; ok: boolean; detail: string }>;
  postCheckStatus?: string | null;
  log: import('./types.ts').CleanupAuditLogEntry;
}> {
  return apiRequest(`/api/v38/cleanup/proposals/${encodeURIComponent(proposalId)}/execute`, {
    method: 'POST',
    body: JSON.stringify({ dryRun: payload.dryRun !== false, confirmExactIds: payload.confirmExactIds }),
  });
}

export function runCleanupDeepScan(resourceIds: string[]): Promise<{
  schemaVersion: string;
  result: import('./types.ts').CleanupDeepScanResult;
  log: import('./types.ts').CleanupAuditLogEntry;
}> {
  return apiRequest('/api/v38/cleanup/deep-scan', {
    method: 'POST',
    body: JSON.stringify({ resourceIds }),
  });
}

export function previewCleanupDryRun(payload: {
  resourceIds: string[];
  actionOverrides?: Record<string, import('./types.ts').CleanupActionType>;
}): Promise<{
  schemaVersion: string;
  preview: import('./types.ts').CleanupDryRunPreview;
  log: import('./types.ts').CleanupAuditLogEntry;
}> {
  return apiRequest('/api/v38/cleanup/dry-run', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function downloadCleanupExportBlob(payload: {
  scope: import('./types.ts').CleanupExportScope;
  format: 'json' | 'csv';
  filteredIds?: string[];
  selectedIds?: string[];
  dryRunPreview?: import('./types.ts').CleanupDryRunPreview | null;
}): Promise<{ filename: string; bytes: number }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-tim-session': '1',
    'x-tim-role': currentRole,
    'x-tim-actor': `${currentRole}@tim.demo`,
  };
  if (authBearerToken) {
    headers.Authorization = `Bearer ${authBearerToken}`;
  }
  const res = await fetch('/api/v38/cleanup/export', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Xuất báo cáo thất bại (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const headerName = res.headers.get('x-export-filename');
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename="([^"]+)"/i);
  const filename = headerName || match?.[1] || `tth-cleanup-${payload.scope}.${payload.format}`;
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }
  return { filename, bytes: blob.size };
}

// --- V3.8.2 One Command 2.0 Hotfix Helper ---
export function reverifyOneCommandEvidence(payload: {
  scope: 'SINGLE_PROJECT' | 'SELECTED_PROJECTS' | 'ALL_ACTIVE_PROJECTS';
  projectId?: string | null;
  selectedProjectIds?: string[];
}): Promise<{
  ok: boolean;
  readOnly: true;
  requiresGate01: false;
  schemaVersion: string;
  reports: import('./types.ts').TechnicalAuditReport[];
  consolidatedReport: import('./types.ts').ConsolidatedPortfolioAuditReport;
}> {
  return apiRequest('/api/v38/one-command/reverify', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- V3.8.3: Final Resource Hardening, Product DNA & Autonomous Factory Foundation Helpers ---
export function fetchCleanupReconciliation(): Promise<{
  schemaVersion: string;
  reconciliation: import('./types.ts').InventoryReconciliationSummary;
}> {
  return apiRequest('/api/v38/cleanup/reconciliation');
}

export function fetchDeepScanQueue(): Promise<{
  schemaVersion: string;
  queue: import('./types.ts').DeepScanQueueState | null;
}> {
  return apiRequest('/api/v38/cleanup/deep-scan/queue');
}

export function createDeepScanQueueApi(payload: {
  resourceIds?: string[];
  batchSize?: number;
  rateLimitDelayMs?: number;
  maxRequestsPerMinute?: number;
}): Promise<{
  schemaVersion: string;
  queue: import('./types.ts').DeepScanQueueState;
}> {
  return apiRequest('/api/v38/cleanup/deep-scan/queue', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function stepDeepScanQueueApi(): Promise<{
  schemaVersion: string;
  queue: import('./types.ts').DeepScanQueueState;
  processedBatch: import('./types.ts').DeepScanQueueBatch | null;
  batchItemsCount: number;
}> {
  return apiRequest('/api/v38/cleanup/deep-scan/queue/step', { method: 'POST' });
}

export function controlDeepScanQueueApi(action: 'pause' | 'resume' | 'reset'): Promise<{
  schemaVersion: string;
  queue: import('./types.ts').DeepScanQueueState;
}> {
  return apiRequest('/api/v38/cleanup/deep-scan/queue/control', {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export function fetchProductDnaConfig(): Promise<{
  schemaVersion: string;
  vision: string;
  targetScore: number;
  coreEngines: Array<{ id: string; order: number; nameVi: string; nameEn: string; roleVi: string; currentStatus: string }>;
  rubric: import('./types.ts').ProductDnaCriterion[];
  defaultEvaluation: import('./types.ts').ProductDnaEvaluation;
}> {
  return apiRequest('/api/v38/product-dna');
}

export function fetchFactoryCapabilities(): Promise<{
  schemaVersion: string;
  capabilityLabels: Array<{ key: import('./types.ts').AgentExecutionCapabilityKey; labelVi: string; labelEn: string }>;
  inventory: {
    schemaVersion: string;
    totalAgents: number;
    summaryCounts: Record<import('./types.ts').AgentExecutionCapabilityKey, Record<import('./types.ts').AgentCapabilityStatus, number>>;
    agents: Array<{
      roleCode: string;
      roleNameVi: string;
      executionMode: string;
      capabilities: Record<import('./types.ts').AgentExecutionCapabilityKey, import('./types.ts').AgentCapabilityStatus>;
      currentRealityVi: string;
      gapForV39Vi: string;
    }>;
    workedCapabilitiesVi: string[];
    missingCapabilitiesVi: string[];
    v39Architecture: {
      targetVersion: string;
      titleVi: string;
      eliminatesMandatoryAisCopyPaste: boolean;
      components: Array<{ id: string; nameVi: string; provider: string; status: string; noteVi: string }>;
      executionFlowVi: string[];
      safetyRulesVi: string[];
    };
  };
}> {
  return apiRequest('/api/v38/factory/capabilities');
}

// --- V3.9.0: Autonomous AI Orchestrator & Real Execution Engine Helpers ---
export interface OrchestratorPortfolioSummary {
  schemaVersion: string;
  totalRuns: number;
  activeRuns: number;
  waitingOwnerRuns: number;
  completedRuns: number;
  deadLetterCount: number;
  latestRunId: string | null;
  latestProgressPct: number;
  latestStatus: string | null;
  totalTokensUsed: number;
  globalTokenBudget: number;
}

export function fetchOrchestratorOverview(): Promise<{
  schemaVersion: string;
  summary: OrchestratorPortfolioSummary;
  adapters: import('./types.ts').ExecutionAdapterSpec[];
  agents: import('./types.ts').AgentContractV39[];
  runs: import('./types.ts').OrchestratorRun[];
  backgroundExecution?: {
    persistentAfterBrowserClose: boolean;
    runtimeMode: string;
    singleRequestPipelineCompletesOnNode: boolean;
    externalWorkerConfigured: boolean;
    reasonVi: string;
    recommendedFreePathVi: string;
  };
  costControl: {
    totalTokensUsed: number;
    globalTokenBudget: number;
    globalApiCallsUsed: number;
    globalApiCallsLimit: number;
    autoUpgradeAllowed: false;
    freeTierPriority: true;
  };
}> {
  return apiRequest('/api/v39/orchestrator/overview');
}

export function probeOrchestratorAdapters(): Promise<{
  schemaVersion: string;
  adapters: import('./types.ts').ExecutionAdapterSpec[];
  probedAt: string;
}> {
  return apiRequest('/api/v39/orchestrator/adapters');
}

export function createOrchestratorRunApi(payload: {
  idea: string;
  projectId?: string;
  mode?: import('./types.ts').OrchestratorExecutionMode;
  idempotencyKey?: string;
  concurrencyLimit?: number;
}): Promise<{ schemaVersion: string; run: import('./types.ts').OrchestratorRun; deduplicated?: boolean }> {
  return apiRequest('/api/v39/orchestrator/runs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function stepOrchestratorRunApi(runId: string): Promise<{
  schemaVersion: string;
  run: import('./types.ts').OrchestratorRun;
  step: { task: import('./types.ts').OrchestratorTask | null; blockedReasonVi: string | null; runCompleted: boolean };
}> {
  return apiRequest(`/api/v39/orchestrator/runs/${encodeURIComponent(runId)}/step`, { method: 'POST' });
}

export function controlOrchestratorRunApi(
  runId: string,
  action: 'pause' | 'resume' | 'cancel' | 'recover' | 'rollback' | 'simulate_quota_pause' | 'restore_quota',
  checkpointId?: string
): Promise<{ schemaVersion: string; run: import('./types.ts').OrchestratorRun }> {
  return apiRequest(`/api/v39/orchestrator/runs/${encodeURIComponent(runId)}/control`, {
    method: 'POST',
    body: JSON.stringify(checkpointId ? { action, checkpointId } : { action }),
  });
}

export function approveOrchestratorCheckpointApi(
  runId: string,
  taskId?: string
): Promise<{ schemaVersion: string; run: import('./types.ts').OrchestratorRun }> {
  return apiRequest(`/api/v39/orchestrator/runs/${encodeURIComponent(runId)}/approve`, {
    method: 'POST',
    body: JSON.stringify({ taskId }),
  });
}

export function runCustomerZeroApi(idea?: string): Promise<{
  schemaVersion: string;
  run: import('./types.ts').OrchestratorRun;
}> {
  return apiRequest('/api/v39/orchestrator/customer-zero', {
    method: 'POST',
    body: JSON.stringify({ idea }),
  });
}

export function runSandboxAppApi(idea: string): Promise<{
  schemaVersion: string;
  run: import('./types.ts').OrchestratorRun;
}> {
  return apiRequest('/api/v39/orchestrator/sandbox-app', {
    method: 'POST',
    body: JSON.stringify({ idea }),
  });
}

// --- V3.9.1: Signature Premium Design Engine API ---

export interface DesignOverviewResponse {
  schemaVersion: string;
  targetScore: number;
  industries: import('./types.ts').DesignIndustryProfile[];
  reviewAgents: import('./types.ts').DesignReviewAgentMapping[];
  rubric: import('./types.ts').SignatureQualityCriterion[];
  imageGenerationCapability: 'CONFIGURED_NOT_LIVE_VERIFIED' | 'MANUAL_REQUIRED';
  state: import('./types.ts').DesignStudioState;
  latestPreviewHtml: string | null;
}

export function fetchDesignOverview(): Promise<DesignOverviewResponse> {
  return apiRequest('/api/v391/design/overview');
}

export function generateDesignKitApi(payload: {
  idea: string;
  projectId?: string | null;
  industryId?: import('./types.ts').DesignIndustryId | null;
  preserveExistingCip?: boolean;
  existingLogoUrl?: string | null;
  existingAccentHex?: string | null;
}): Promise<{
  schemaVersion: string;
  brandKit: import('./types.ts').DesignBrandKit;
  designSystem: import('./types.ts').DesignSystemSpec;
  uxReport: import('./types.ts').UxIntelligenceSpec;
  assetPlan: import('./types.ts').VisualAssetPlan;
  previewHtml: string;
}> {
  return apiRequest('/api/v391/design/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function auditDesignQualityApi(payload?: {
  scores?: Record<string, { score: number | null; evidenceRef?: string | null; noteVi?: string }>;
  criticalSecurityIssue?: boolean;
  criticalFunctionalIssue?: boolean;
  dataLossRisk?: boolean;
}): Promise<{
  schemaVersion: string;
  evaluation: import('./types.ts').SignatureQualityEvaluation;
}> {
  return apiRequest('/api/v391/design/audit', {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export function improveDesignLoopApi(payload: {
  brandKitId?: string;
  maxIterations?: number;
  tokenBudget?: number;
  evidenceScores?: Record<string, { score: number | null; evidenceRef?: string | null; noteVi?: string }>;
}): Promise<{
  schemaVersion: string;
  run: import('./types.ts').DesignImprovementRun;
}> {
  return apiRequest('/api/v391/design/improve', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// --- V3.9.2: Autonomous Software Factory — 16-Stage End-to-End Execution ---

export interface FactoryV392OverviewResponse {
  schemaVersion: string;
  stagesBlueprint: Array<{
    stageNumber: number;
    code: string;
    titleVi: string;
    titleEn: string;
    agentIds: string[];
    acceptanceCriteriaVi: string;
  }>;
  canonicalAgents: Array<{ id: string; code: string; nameVi: string; nameEn: string }>;
  capabilityMatrix: import('./types.ts').FactoryCapabilityMatrixItem[];
  summary: {
    totalRuns: number;
    waitingApprovalCount: number;
    completedCount: number;
    failedCount: number;
    totalTokensUsed: number;
    globalTokenBudget: number;
    canonicalAgentsCount: number;
    stagesPerPipeline: number;
    autoUpgradeAllowed: boolean;
  };
  state: import('./types.ts').FactoryV392State;
}

export function fetchFactoryV392Overview(): Promise<FactoryV392OverviewResponse> {
  return apiRequest('/api/v392/factory/overview');
}

export function launchFactoryV392Run(payload: {
  idea: string;
  projectCode?: string | null;
  industryId?: import('./types.ts').DesignIndustryId | null;
  forceNew?: boolean;
}): Promise<{ schemaVersion: string; idempotent: boolean; run: import('./types.ts').FactoryPipelineRun }> {
  return apiRequest('/api/v392/factory/runs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function launchFactoryV392CustomerZero(payload?: {
  forceNew?: boolean;
}): Promise<{ schemaVersion: string; idempotent: boolean; run: import('./types.ts').FactoryPipelineRun }> {
  return apiRequest('/api/v392/factory/customer-zero', {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export function fetchFactoryV392Artifact(runId: string, relativePath: string): Promise<{
  schemaVersion: string;
  runId: string;
  relativePath: string;
  content: string;
  bytes: number;
  sha256: string;
  contentType: string;
}> {
  return apiRequest(`/api/v392/factory/runs/${encodeURIComponent(runId)}/artifact?file=${encodeURIComponent(relativePath)}`);
}

export function controlFactoryV392Run(
  runId: string,
  action: 'pause' | 'resume' | 'cancel' | 'retry'
): Promise<{ schemaVersion: string; run: import('./types.ts').FactoryPipelineRun }> {
  return apiRequest(`/api/v392/factory/runs/${encodeURIComponent(runId)}/control`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export function approveFactoryV392Run(runId: string): Promise<{
  schemaVersion: string;
  run: import('./types.ts').FactoryPipelineRun;
}> {
  return apiRequest(`/api/v392/factory/runs/${encodeURIComponent(runId)}/approve`, {
    method: 'POST',
  });
}

// --- V4.0: Real Autonomous Software Factory — Idea to Production ---

export interface FactoryV400OverviewResponse {
  schemaVersion: string;
  engineVersion?: string;
  industries: Array<{
    id: import('./types.ts').V400IndustryId;
    nameVi: string;
    nameEn: string;
    layoutArchetype: import('./types.ts').V400LayoutArchetype;
    defaultProductName: string;
    accentLight: string;
    accentDark: string;
    displayFont: string;
  }>;
  customerZeroPresets: Array<{
    slot: import('./types.ts').V400CustomerZeroSlot;
    industryId: import('./types.ts').V400IndustryId;
    productName: string;
    idea: string;
    badgeVi?: string;
  }>;
  canonicalAgents: Array<{ id: string; code: string; nameVi: string; nameEn: string }>;
  dagBlueprint: import('./types.ts').V400DagNode[];
  serviceReadiness: import('./types.ts').V400ServiceReadinessItem[];
  reportSlotsVn: import('./types.ts').V400PortfolioReportSlot[];
  summary: {
    totalRuns: number;
    completedSandboxCount: number;
    customerZeroCount: number;
    durableArtifactsCount: number;
    openImprovementsCount: number;
    industriesCount: number;
    canonicalAgentsCount: number;
    autoUpgradeAllowed: false;
  };
  state: import('./types.ts').FactoryV400State;
}

export function fetchFactoryV400Overview(): Promise<FactoryV400OverviewResponse> {
  return apiRequest('/api/v400/overview');
}

export function analyzeV400Idea(payload: {
  idea: string;
  industryId?: import('./types.ts').V400IndustryId | null;
  productName?: string | null;
  useAi?: boolean;
  confirmFallback?: boolean;
}): Promise<{ schemaVersion: string; engineVersion?: string; spec: import('./types.ts').V400ProductSpecification }> {
  return apiRequest('/api/v400/analyze-idea', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function launchFactoryV400Run(payload: {
  idea: string;
  industryId?: import('./types.ts').V400IndustryId | null;
  productName?: string | null;
  forceNew?: boolean;
  useAi?: boolean;
  confirmFallback?: boolean;
}): Promise<{ schemaVersion: string; engineVersion?: string; idempotent: boolean; run: import('./types.ts').V400RunRecord }> {
  return apiRequest('/api/v400/runs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function launchV400CustomerZero(
  slot: import('./types.ts').V400CustomerZeroSlot | 'ALL',
  forceNew = false
): Promise<{
  schemaVersion: string;
  engineVersion?: string;
  idempotent?: boolean;
  run?: import('./types.ts').V400RunRecord;
  runs?: import('./types.ts').V400RunRecord[];
}> {
  return apiRequest(`/api/v400/customer-zero/${encodeURIComponent(slot)}`, {
    method: 'POST',
    body: JSON.stringify({ forceNew }),
  });
}

export function fetchV400Artifact(runId: string, relativePath: string): Promise<{
  schemaVersion: string;
  runId: string;
  relativePath: string;
  content: string;
  contentType: string;
  source: 'sandbox' | 'regenerated_from_spec';
}> {
  return apiRequest(`/api/v400/runs/${encodeURIComponent(runId)}/artifact?file=${encodeURIComponent(relativePath)}`);
}

export function controlV400Run(
  runId: string,
  action: 'pause' | 'resume' | 'cancel'
): Promise<{ schemaVersion: string; run: import('./types.ts').V400RunRecord }> {
  return apiRequest(`/api/v400/runs/${encodeURIComponent(runId)}/control`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export function approveV400Run(runId: string): Promise<{
  schemaVersion: string;
  run: import('./types.ts').V400RunRecord;
}> {
  return apiRequest(`/api/v400/runs/${encodeURIComponent(runId)}/approve`, {
    method: 'POST',
  });
}

export function checkV400EnvNames(names?: string[]): Promise<{
  schemaVersion: string;
  checkedAt: string;
  items: Array<{ name: string; present: boolean; noteVi: string }>;
  allReady: boolean;
  missingCount: number;
}> {
  return apiRequest('/api/v400/setup/check-env', {
    method: 'POST',
    body: JSON.stringify({ names }),
  });
}

export function prepareV400ReportSlot(slotTimeVn: '08:30' | '13:30' | '21:00'): Promise<{
  schemaVersion: string;
  slot: import('./types.ts').V400PortfolioReportSlot;
  reportSlotsVn: import('./types.ts').V400PortfolioReportSlot[];
}> {
  return apiRequest('/api/v400/portfolio/prepare-report', {
    method: 'POST',
    body: JSON.stringify({ slotTimeVn }),
  });
}

export function updateV400ImprovementStatus(
  id: string,
  status: 'approved' | 'applied_sandbox' | 'dismissed'
): Promise<{ schemaVersion: string; improvement: import('./types.ts').V400ImprovementProposal }> {
  return apiRequest(`/api/v400/improvements/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export function recordV400QaEvidence(
  runId: string,
  evidence: {
    desktopOverflowX: boolean;
    mobileOverflowX: boolean;
    consoleErrors: number;
    screenshots?: string[];
  }
): Promise<{ schemaVersion: string; run: import('./types.ts').V400RunRecord }> {
  return apiRequest(`/api/v400/runs/${encodeURIComponent(runId)}/qa-evidence`, {
    method: 'POST',
    body: JSON.stringify(evidence),
  });
}

// --- V4.1.0: Persistent Autonomous Worker Queue & Real Execution Contract ---

export interface V410WorkerStatusResponse {
  schemaVersion: string;
  engineVersion: string;
  globalTokenBudget: number;
  totalTokensUsed: number;
  queue: import('./types.ts').V410WorkerQueueState;
}

export function fetchV410WorkerStatus(): Promise<V410WorkerStatusResponse> {
  return apiRequest('/api/v410/worker/status');
}

export function enqueueV410WorkerJob(payload: {
  idea: string;
  productNameOverride?: string | null;
  industryId?: import('./types.ts').V400IndustryId | null;
  customerZeroSlot?: import('./types.ts').V400CustomerZeroSlot | null;
  useAi?: boolean;
  confirmFallback?: boolean;
  forceNew?: boolean;
}): Promise<{
  engineVersion: string;
  job: import('./types.ts').V410WorkerQueueJob;
  deduplicated: boolean;
}> {
  return apiRequest('/api/v410/worker/enqueue', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function executeNextV410WorkerJob(workerId?: string): Promise<{
  executed: boolean;
  ok?: boolean;
  budgetBlocked?: boolean;
  recoveredIds?: string[];
  error?: string;
  job: import('./types.ts').V410WorkerQueueJob | null;
  run: import('./types.ts').V400RunRecord | null;
  artifactDigest?: string;
}> {
  return apiRequest('/api/v410/worker/execute-next', {
    method: 'POST',
    body: JSON.stringify({ workerId: workerId || 'tth-ui-executor' }),
  });
}

export function recoverV410WorkerLeases(): Promise<{
  ok: boolean;
  requeuedIds: string[];
  deadLetterIds: string[];
}> {
  return apiRequest('/api/v410/worker/recover', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function controlV410WorkerJob(
  jobId: string,
  action: 'pause' | 'resume' | 'cancel'
): Promise<{
  ok: boolean;
  error?: string;
  job?: import('./types.ts').V410WorkerQueueJob;
}> {
  return apiRequest('/api/v410/worker/control', {
    method: 'POST',
    body: JSON.stringify({ jobId, action }),
  });
}

