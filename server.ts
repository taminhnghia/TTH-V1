import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import {
  AsyncMutationMutex,
  computeIdempotencyFingerprint,
  createStorageAdapter,
  DatabaseUnavailableError,
  IdempotencyCache,
  isValidHubStoreSnapshot,
  isVercelRuntime,
  OptimisticLockError,
  redactErrorMessage,
  type StorageAdapter,
} from './storage.ts';
import {
  containsPlaintextSecret,
  redactSecrets,
  safePublicHttpsFetch,
  validatePublicHttpsTarget,
  validatePublicHttpsTargetWithDns,
} from './security.ts';
import {
  apiRateLimitMiddleware,
  areExternalMutationsAllowed,
  attachVerifiedActor,
  canApproveOwnerGate,
  filterStoreByProjectScope,
  getAppMode,
  getAuthMode,
  getVerifiedActor,
  hasProjectAccess,
  isSupabaseAuthConfigured,
  securityHeadersMiddleware,
} from './auth.ts';
import {
  GEMINI_PROBE_TIMEOUT_MS,
  classifyHttpProviderError,
  getActiveGeminiModelLabel,
  getConfiguredGeminiModel,
  listAiProviderStatuses,
  listAllAdapterStatuses,
  normalizeGatewayError,
  probeGeminiLive,
  recordAdapterProbeResult,
  runAiCompletion,
  runGeminiGenerateContent,
  type AiProviderId,
} from './aiGateway.ts';
import {
  FACTORY_PIPELINE_STAGES,
  ONE_COMMAND_MODES,
  buildNormalizedProjectContext,
  classifyOneCommandIntent,
  clearProjectContextCache,
  computeOneCommandFingerprint,
  findPotentialDuplicateProject,
} from './contextEngine.ts';
import {
  BATCH_EXECUTION_STAGES,
  CANONICAL_PROJECT_REGISTRY,
  KNOWN_ECOSYSTEM_REPO_CANDIDATES,
  PRESERVED_VERIFIED_PROJECT_CODES,
  TIM001_CANONICAL_RESOURCES,
  TIM005_CANONICAL_RESOURCES,
  applyMappingRollback,
  classifyBatchMode,
  computeActivePortfolioSummary,
  computeBatchExecutionMetrics,
  computeProjectVerificationMatrix,
  computeSmartAutoMappings,
  computeVersionStatus,
  createEmptyResourceConfig,
  ensureProjectResourceDefaults,
  extractDomainFromUrl,
  extractSupabaseRefFromEnvUrl,
  getCanonicalRegistryEntry,
  isPreservedVerifiedProject,
  maybeReclassifyFromLiveEvidence,
  recordMappingChangeLog,
  resolveSharedPlatformPartner,
  sanitizeResourceError,
  snapshotMappingResources,
  sortBatchItemsActiveFirst,
  suggestLifecycleStatus,
  syncLegacyFieldsFromResources,
  syncProfileVersionFromSource,
  upsertUniqueCheckpoint,
  validateBranchName,
  validateOptionalHttpsUrl,
  validateRepoFullName,
  validateSupabaseProjectRef,
  validateVercelProjectName,
} from './resourceEngine.ts';
import {
  buildGlobalResourceInventory,
  buildServiceAccessMatrix,
  diagnoseVercelHttp404,
  discoverProjectFromRepository,
  discoverVercelAllTeamsAndProjects,
  investigateVercel404ForProject,
  matchVercelProjectForRepo,
  resolveCandidateFromInventory,
  fetchGithubRepositoryById,
  reverseLookupRepoFromVercelProject,
} from './discoveryEngine.ts';
import {
  OPS_AGENT_ROLES_18,
  buildOperationalExport,
  buildOpsDashboardResponse,
  buildOwnerFinalizationRecords,
  buildProjectSetupChecklist,
  buildSyncGovernanceStatus,
  buildTim001PilotReport,
  canTransitionIncidentStage,
  dedupeAndUpsertIncident,
  getDefaultHealthMonitorConfig,
} from './operationsEngine.ts';
import {
  buildInitialNeonStatusSnapshot,
  createNeonLogEntry,
  recommendDatabaseProvider,
  redactNeonSecretText,
  verifyNeonFull,
  type NeonAdapterOptions,
} from './neonAdapter.ts';
import {
  V382_VERSION,
  buildDryRunPreview,
  buildInventoryReconciliation,
  checkMainWebsiteHealth,
  controlDeepScanQueue,
  createCleanupLogEntry,
  createCleanupProposal,
  createDeepScanQueue,
  formatCleanupExportPayload,
  formatCleanupReportCsv,
  processNextDeepScanBatch,
  runDeepEvidenceScan,
  runResourceCleanupScan,
  type CleanupEngineOptions,
} from './cleanupEngine.ts';
import {
  EXECUTION_CAPABILITY_LABELS,
  PRODUCT_DNA_CORE_ENGINES,
  PRODUCT_DNA_RUBRIC_100,
  PRODUCT_DNA_TARGET_SCORE,
  PRODUCT_DNA_VISION,
  buildAgentCapabilityInventory,
  evaluateProductDna,
} from './productDnaEngine.ts';
import {
  V39_VERSION,
  approveOrchestratorCheckpoint,
  buildAgentContractsV39,
  buildOrchestratorPortfolioSummary,
  computeIdeaIdempotencyKey,
  controlOrchestratorRun,
  createDefaultOrchestratorState,
  createOrchestratorRunFromIdea,
  executeNextOrchestratorStep,
  inspectExecutionAdapters,
  runFullOrchestratorPipeline,
} from './orchestratorEngine.ts';
import {
  FACTORY_V392_VERSION,
  FACTORY_16_STAGES,
  approveFactoryOwnerGate,
  buildFactoryCapabilityMatrix,
  buildFactoryIdempotencyKey,
  buildFactoryV392Summary,
  buildInMemoryPreviewDataJson,
  controlFactoryRun,
  createDefaultFactoryV392State,
  createFactoryPipelineRun,
  executeFactoryPipeline,
  readSandboxArtifactContent,
} from './factoryExecutionEngine.ts';
import {
  DESIGN_ENGINE_VERSION,
  DESIGN_REVIEW_AGENT_ROLES_8,
  INDUSTRY_DESIGN_RULES_12,
  SIGNATURE_QUALITY_RUBRIC_V391,
  SIGNATURE_TARGET_SCORE,
  analyzeUxIntelligence,
  buildVisualAssetPlan,
  createDefaultDesignStudioState,
  evaluateSignatureQualityGate,
  generateBrandIdentity,
  generateDesignSystem,
  renderDesignSystemPreviewHtml,
  runDesignImprovementLoop,
} from './designEngine.ts';
import {
  V400_CUSTOMER_ZERO_IDEAS,
  V400_INDUSTRY_PROFILES_20,
  V400_VERSION,
  V401_ENGINE_VERSION,
  V410_ENGINE_VERSION,
  analyzeIdeaToSpec,
  enrichSpecWithGemini,
} from './v400IdeaEngine.ts';
import { buildPreviewSeedForSpec, buildUniversalAppFiles } from './v400UniversalGenerator.ts';
import {
  approveV400OwnerGate,
  buildV400DagNodes,
  buildV400HandoffMarkdown,
  buildV400PortfolioReportSlots,
  buildV400ServiceReadiness,
  computeV400ReadinessFlags,
  computeV410BundleDigest,
  computeV410QualityGateFlags,
  controlV400Run,
  createDefaultFactoryV400State,
  createV400ImprovementProposals,
  evaluateV400IdeaFidelityGate,
  evaluateV400SignatureGate95,
  executeV400DagRun,
  prepareV400PortfolioReportSlot,
  readV400Artifact,
  validateV400EnvNamesOnly,
} from './v400DurableFactory.ts';
import {
  buildEvidenceFromRun,
  buildV410UnifiedEnvBundle,
  claimV410Job,
  completeV410Job,
  controlV410Job,
  enqueueV410Job,
  ensureV410WorkerQueue,
  failV410Job,
  heartbeatV410Job,
  isValidRealDigest,
  reclaimExpiredV410Leases,
} from './v410QueueAndWorker.ts';
import {
  AGENT_CAPABILITY_MAP,
  AUTONOMY_LEVELS_5,
  REPAIR_PIPELINE_STAGES,
  appendOpsEventLog,
  buildGoLiveReport,
  buildV37OpsOverview,
  canAdvanceRepairStage,
  computeBackoffMs,
  detectProjectIncidents,
  getDefaultAutomationSchedules,
  getEnrichedAgentRoles18,
  parseAndPlanOneCommand,
  upsertRepairIncident,
} from './autoRepairEngine.ts';
import {
  MODE_TO_OUTPUT_KIND,
  V38_VERSION,
  buildConnectionCenterReport,
  buildConsolidatedPortfolioAuditReport,
  buildFixPlanReport,
  buildGoLiveAssessmentReport,
  buildModeJsonSchema,
  buildOperateMonitorReport,
  buildOwnerCheckpointCenterReport,
  buildProjectSetupPlan12,
  buildTechnicalAuditReport,
  buildUpgradeGapReport,
  formatConsolidatedAuditCsv,
  createBatchAuditJob,
  guardSafeInput,
  isReadOnlyOneCommandMode,
  normalizeOneCommandScope,
  planSafeEnvImport,
  requiresGate01ForMode,
  resolveOneCommandScope,
} from './modeOutputEngine.ts';
import type { ModeSpecificOutput, TechnicalAuditReport } from './src/types.ts';
import {
  ECOSYSTEM_PRIORITY_CONTRACTS,
  ONE_CLICK_PIPELINE_STAGES,
  SOCIVI_CONTRACT,
  TIM_ECOSYSTEM_APPS,
  VINAOFFICE_VINASHEET_CONTRACT,
  buildProjectConfigDiff,
  buildVerificationEvidence,
  classifySmartMapping6,
  createAutomationJob,
  createHumanCheckpoint,
  detectStackFromDependencies,
  ensureEcosystemAccounts,
  evaluateProjectGoLiveReadiness,
  generateConnectOpenApiSpec,
  getUniversalServiceAdapters,
  parseConfiguredConnectClients,
  readWorkspacePackageEvidence,
  syncProjectServicesFromResources,
  validateEcosystemContractPayload,
  verifyConnectWebhookSignature,
} from './ecosystemEngine.ts';
import {
  buildDefaultReadiness,
  createSeedStore,
  INITIAL_OWNER_IDENTITY,
  INITIAL_SERVICE_ACCOUNTS,
  INITIAL_SESSIONS,
  INITIAL_LOGIN_HISTORY,
  INITIAL_SECURITY_ALERTS,
  INITIAL_CHECKPOINTS,
  INITIAL_SYNC_PIPELINES,
  INITIAL_BATCH_JOBS,
  INITIAL_DISCOVERIES,
  INITIAL_FACTORY_BLUEPRINTS,
  INITIAL_FACTORY_AGENTS,
  INITIAL_KNOWLEDGE_BASE,
  INITIAL_PROMPT_VERSIONS,
  INITIAL_DEV_GATEWAYS,
  INITIAL_ITERATIONS,
  INITIAL_WORKFLOWS,
  INITIAL_APPROVAL_GATES,
  INITIAL_COST_BUDGETS,
  INITIAL_RELEASES,
  INITIAL_IMPROVEMENTS,
} from './src/seedData.ts';
import { ensureMasterPortfolio, INITIAL_DISCOVERY_SYNC, INITIAL_PROJECT_GROUPS } from './src/portfolioSeed.ts';
import {
  V3_INITIAL_DRIVE_REGISTRY,
  V3_INITIAL_SOCIVI_PACKAGES,
  V3_LOGICAL_DRIVE_FOLDERS,
  V3_SOCIVI_QUOTA_POLICY,
} from './src/v3Data.ts';
import type {
  AiTask,
  ApprovalGateItem,
  ApprovalRequest,
  AuditLogEntry,
  AutomatedFixRun,
  BatchConfigJob,
  BatchDevelopmentPlan,
  DeploymentRecord,
  DomainRecord,
  DriveRegistryEntry,
  DurableWorkflow,
  EnvVarEntry,
  FactoryBlueprint,
  FactoryExecutionLog,
  FixErrorCategory,
  GateDecisionStatus,
  GeneratedPromptVersion,
  HonestExecutionStatus,
  HubStore,
  HumanCheckpoint,
  KnowledgeEntry,
  LifecycleStatus,
  OneCommandMode,
  OneCommandRun,
  OneCommandStep,
  PersistedAdapterVerification,
  PortfolioAuditReport,
  Project,
  ProjectClassification,
  ProjectGroup,
  ProjectRelationship,
  ProjectRepositoryLink,
  PromptDoc,
  ReleaseRecord,
  RepositoryRecord,
  RiskLevel,
  RoleId,
  ServiceAccountProfile,
  ServiceDiscoveryResult,
  SetupAcceptanceReport,
  SociviPackage,
  TestCategory,
  TestRun,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SCHEMA_VERSION = '4.0.0';
const SERVER_STARTED_AT = Date.now();
const defaultStorageAdapter = createStorageAdapter();

function computeRevisionHash(payload: unknown): string {
  return `sha256:${crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16)}`;
}

const SMP03_WORKFLOW_STATES = [
  'CREATED',
  'ANALYZING',
  'AWAITING_APPROVAL',
  'GENERATING_PROMPT',
  'EXECUTING',
  'REVIEWING',
  'TESTING',
  'FIXING',
  'DEPLOYING_PREVIEW',
  'AWAITING_ACCEPTANCE',
  'CONFIGURING_SERVICES',
  'READY_FOR_RELEASE',
  'COMPLETED',
  'FAILED',
  'PAUSED',
  'CANCELLED',
] as const;

// Secret detection & redaction imported from ./security.ts

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function hashPasscode(passcode: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPasscode(passcode: string, storedHash: string | null, storedSalt: string | null): boolean {
  if (!storedHash || !storedSalt) return false;
  const computed = crypto.scryptSync(passcode, storedSalt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Public HTTPS SSRF guards (sync structural + async DNS-resolved) imported from ./security.ts

function appendExecutionLog(
  targetStore: HubStore,
  entry: Omit<FactoryExecutionLog, 'id' | 'at'>
): FactoryExecutionLog {
  const item: FactoryExecutionLog = {
    ...entry,
    id: makeId('xlog'),
    at: new Date().toISOString(),
  };
  if (!Array.isArray(targetStore.factoryExecutionLogs)) {
    targetStore.factoryExecutionLogs = [];
  }
  targetStore.factoryExecutionLogs.unshift(item);
  if (targetStore.factoryExecutionLogs.length > 500) {
    targetStore.factoryExecutionLogs.length = 500;
  }
  return item;
}

function classifyBuildLog(rawLog: string): {
  category: FixErrorCategory;
  severity: RiskLevel;
  rootCause: string;
  matchedSignals: string[];
  remediationPlan: string[];
  suggestedCommand: string | null;
} {
  const lower = rawLog.toLowerCase();
  const rules: Array<{
    category: FixErrorCategory;
    severity: RiskLevel;
    rootCause: string;
    patterns: Array<{ label: string; regex: RegExp }>;
    plan: string[];
    command: string | null;
  }> = [
    {
      category: 'SECURITY_ALERT',
      severity: 'critical',
      rootCause: 'Phát hiện tín hiệu rò rỉ khóa bí mật hoặc cảnh báo lỗ hổng bảo mật.',
      patterns: [
        { label: 'secret/token leak', regex: /secret|api[_-]?key.*detected|sk-[a-z0-9]{10,}|ghp_[a-z0-9]{10,}/i },
        { label: 'SSRF / XSS / SQLi warning', regex: /ssrf|xss|sql injection|vulnerable/i },
      ],
      plan: [
        'Dừng triển khai ngay nếu phát hiện rò rỉ khóa bí mật.',
        'Thu hồi và xoay vòng key bị lộ trên nhà cung cấp dịch vụ.',
        'Chuyển bí mật sang biến môi trường phía server và kiểm tra lại lịch sử commit.',
      ],
      command: 'npm audit --omit=dev',
    },
    {
      category: 'AUTH_ERROR',
      severity: 'high',
      rootCause: 'Xác thực JWT/session hoặc phân quyền RBAC/RLS từ chối truy cập.',
      patterns: [
        { label: '401/403 auth failure', regex: /\b(401|403|unauthorized|forbidden|jwt expired|invalid token|rls)\b/i },
      ],
      plan: [
        'Kiểm tra Bearer JWT hoặc session cookie và SUPABASE_ANON_KEY.',
        'Kiểm tra app_metadata.role / allowed_projects và chính sách RLS trên Supabase.',
        'Đảm bảo production không tin tưởng header x-tim-role từ client.',
      ],
      command: 'npm run test:reliability',
    },
    {
      category: 'DATABASE_ERROR',
      severity: 'critical',
      rootCause: 'Kết nối cơ sở dữ liệu, migration hoặc xung đột phiên bản optimistic lock.',
      patterns: [
        { label: 'db/supabase/postgres failure', regex: /supabase|postgres|optimisticlock|version_conflict|pgrst|relation .* does not exist|database unavailable/i },
      ],
      plan: [
        'Kiểm tra trạng thái /api/health/ready và kết nối Supabase PostgreSQL.',
        'Xác nhận migration 0001_tim_tech_hub_schema.sql & 0002 đã chạy đầy đủ.',
        'Nếu gặp HTTP 409 VERSION_CONFLICT, tải lại phiên bản mới nhất trước khi thử lại.',
      ],
      command: 'GET /api/health/ready',
    },
    {
      category: 'PEER_DEP_CONFLICT',
      severity: 'high',
      rootCause: 'Xung đột phiên bản peer dependencies trong cây gói npm.',
      patterns: [
        { label: 'ERESOLVE', regex: /eresolve/i },
        { label: 'peer dependency conflict', regex: /peer\s+(dep|dependency)|unable to resolve dependency tree/i },
      ],
      plan: [
        'Không dùng --force hoặc --legacy-peer-deps để che giấu lỗi.',
        'So sánh phiên bản React / Vite / plugin xung đột trong package.json.',
        'Cập nhật về phiên bản stable tương thích rồi tái tạo package-lock.json.',
      ],
      command: 'npm explain <conflicting-package> && npm install --package-lock-only',
    },
    {
      category: 'MISSING_DEPENDENCY',
      severity: 'high',
      rootCause: 'Thiếu gói phụ thuộc hoặc sai đường dẫn import (case-sensitive trên Linux).',
      patterns: [
        { label: 'Cannot find module', regex: /cannot find module|module not found/i },
        { label: 'command not found', regex: /vite:\s*not found|tsc:\s*not found|tsx:\s*not found/i },
      ],
      plan: [
        'Kiểm tra package thiếu trong dependencies/devDependencies của package.json.',
        'Kiểm tra đường dẫn import (phân biệt chữ hoa/thường trên Linux CI).',
        'Cài lại sạch bằng npm ci trước khi build lại.',
      ],
      command: 'npm ci && npm run build',
    },
    {
      category: 'TS_ERROR',
      severity: 'medium',
      rootCause: 'Lỗi kiểm tra kiểu dữ liệu tĩnh TypeScript.',
      patterns: [
        { label: 'TypeScript error TSxxxx', regex: /\berror\s+ts\d{4}:/i },
        { label: 'Type incompatibility', regex: /is not assignable to type|property .* does not exist on type/i },
      ],
      plan: [
        'Mở đúng file/dòng báo mã lỗi TSxxxx.',
        'Đồng bộ interface/type dùng chung giữa server và client (không dùng any bừa bãi).',
        'Chạy lại kiểm tra kiểu dữ liệu tsc --noEmit.',
      ],
      command: 'npx tsc --noEmit',
    },
    {
      category: 'ENV_MISSING',
      severity: 'high',
      rootCause: 'Thiếu biến môi trường bắt buộc ở phạm vi Dev / Preview / Production.',
      patterns: [
        { label: 'missing env variable', regex: /missing.*(env|supabase_url|api_key|database_url)|env.*not set|undefined.*process\.env/i },
      ],
      plan: [
        'Đối chiếu tên biến (KHÔNG ghi giá trị) trong tab Env Checklist.',
        'Bổ sung đúng phạm vi Development / Preview / Production trên Vercel.',
        'Kiểm tra fail-closed trong môi trường Production trước khi redeploy.',
      ],
      command: 'GET /api/smp05/env-checklist',
    },
    {
      category: 'DEPLOY_FAILURE',
      severity: 'high',
      rootCause: 'Lỗi triển khai Vercel / serverless function hoặc runtime cấu hình.',
      patterns: [
        { label: 'vercel/deploy error', regex: /vercel|deployment failed|function_invocation_failed|serverless|build command .* exited/i },
      ],
      plan: [
        'Kiểm tra Vercel build logs theo đúng commit SHA và nhánh preview.',
        'Xác nhận vercel.json, Node.js 22 runtime và env vars phạm vi Preview/Production.',
        'Chỉ merge sau khi Preview URL vượt qua kiểm thử smoke + health.',
      ],
      command: 'npm run build && npm run test',
    },
    {
      category: 'API_ERROR',
      severity: 'medium',
      rootCause: 'Lỗi phản hồi HTTP 4xx/5xx từ API nội bộ hoặc dịch vụ tích hợp ngoài.',
      patterns: [
        { label: 'HTTP 5xx/429/timeout', regex: /\b(http\s*[45]\d{2}|bad gateway|service unavailable|rate limit|econnreset|fetch failed)\b/i },
      ],
      plan: [
        'Kiểm tra trạng thái dịch vụ tại Service Connection Center.',
        'Kiểm tra retry có giới hạn và timeout hợp lý; không lặp vô hạn.',
        'Xác minh payload request/response và quota free-tier.',
      ],
      command: 'GET /api/adapters/status',
    },
    {
      category: 'UI_DEFECT',
      severity: 'low',
      rootCause: 'Lỗi hiển thị, hydration, tràn khung mobile hoặc selector Playwright E2E.',
      patterns: [
        { label: 'UI/Playwright defect', regex: /hydration|layout shift|overflow|playwright|locator\.click|tobevisible|cannot read properties of (null|undefined)/i },
      ],
      plan: [
        'Tái hiện lỗi trên cả viewport Desktop (1280x720) và Mobile (390x844).',
        'Kiểm tra null-guard khi dữ liệu API rỗng hoặc đang tải.',
        'Chạy lại kiểm thử E2E sau khi vá giao diện.',
      ],
      command: 'npm run test:e2e',
    },
    {
      category: 'PERFORMANCE_DEGRADATION',
      severity: 'medium',
      rootCause: 'Độ trễ phản hồi cao, bundle quá lớn hoặc bộ nhớ vượt ngưỡng.',
      patterns: [
        { label: 'perf/oom/slow', regex: /slow query|high latency|bundle size|chunk larger than|heap out of memory|out of memory/i },
      ],
      plan: [
        'Kiểm tra kích thước chunk sau vite build và tách lazy-load các view nặng.',
        'Bổ sung index hoặc caching cho truy vấn lớn.',
        'Đo lại độ trễ endpoint /api/health/ready sau tối ưu.',
      ],
      command: 'npm run build',
    },
    {
      category: 'BUILD_TIMEOUT',
      severity: 'medium',
      rootCause: 'Quá trình build vượt thời gian cho phép.',
      patterns: [
        { label: 'timeout', regex: /timed out|timeout/i },
      ],
      plan: [
        'Kiểm tra vòng lặp tải dữ liệu/plugin nặng khi Vite build.',
        'Tách bundle lớn hoặc tăng bộ nhớ build nếu cần trong CI.',
      ],
      command: 'NODE_OPTIONS=--max-old-space-size=4096 npm run build',
    },
    {
      category: 'BUILD_FAILURE',
      severity: 'high',
      rootCause: 'Lỗi đóng gói Vite/esbuild khi tạo bản build production.',
      patterns: [
        { label: 'build failed', regex: /build failed|rollup|esbuild|vite build|syntaxerror/i },
      ],
      plan: [
        'Đọc dòng lỗi đầu tiên từ trình biên dịch Vite/esbuild.',
        'Sửa cú pháp hoặc import hỏng trên branch riêng.',
        'Chạy lại npm run lint && npm run build.',
      ],
      command: 'npm run lint && npm run build',
    },
    {
      category: 'ESLINT_ERROR',
      severity: 'low',
      rootCause: 'Vi phạm quy tắc lint hoặc cú pháp mã nguồn.',
      patterns: [
        { label: 'eslint error', regex: /eslint|no-unused-vars|parsing error/i },
      ],
      plan: [
        'Rà soát biến/import không sử dụng và lỗi cú pháp được nêu trong log.',
        'Chạy lint sau khi sửa trong branch riêng, không đẩy thẳng lên main.',
      ],
      command: 'npm run lint',
    },
  ];

  for (const rule of rules) {
    const matched = rule.patterns.filter((p) => p.regex.test(lower)).map((p) => p.label);
    if (matched.length > 0) {
      return {
        category: rule.category,
        severity: rule.severity,
        rootCause: rule.rootCause,
        matchedSignals: matched,
        remediationPlan: rule.plan,
        suggestedCommand: rule.command,
      };
    }
  }
  return {
    category: 'UNKNOWN',
    severity: 'medium',
    rootCause: 'Chưa khớp mẫu lỗi chuẩn — cần kiểm tra log gốc đã lọc secret.',
    matchedSignals: ['Không khớp mẫu lỗi chuẩn'],
    remediationPlan: [
      'Gửi log đầy đủ (đã lọc bỏ secret) vào AI Review thủ công hoặc kiểm tra trên GitHub Actions.',
      'Ghi lại branch, commit SHA và mã lỗi để truy vết.',
    ],
    suggestedCommand: 'npm run lint && npm test && npm run build',
  };
}


// Scope server-side Vercel reads to TIM's team; never fall back to personal scope.
export function buildVercelScopedUrl(
  endpoint: '/v10/projects' | '/v9/projects/tth-v1' | `/v9/projects/${string}`,
  params: Record<string, string> = {},
  env: NodeJS.ProcessEnv = process.env,
): URL {
  const url = new URL(endpoint, 'https://api.vercel.com');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const teamId = env.VERCEL_TEAM_ID?.trim();
  const teamSlug = env.VERCEL_TEAM_SLUG?.trim() || 'tims-projects-e911dbce';
  if (teamId) url.searchParams.set('teamId', teamId);
  else url.searchParams.set('slug', teamSlug);
  return url;
}

export async function fetchVercelTeamProjects(
  token: string,
  fetcher: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Array<Record<string, unknown>>> {
  const collected: Array<Record<string, unknown>> = [];
  const seen = new Set<number>();
  let until: number | undefined;
  for (let page = 0; page < 10; page++) {
    const params: Record<string, string> = { limit: '20' };
    if (until !== undefined) params.until = String(until);
    const response = await fetcher(buildVercelScopedUrl('/v10/projects', params, env), {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Vercel API HTTP ${response.status}`);
    const data = await response.json() as {
      projects?: Array<Record<string, unknown>>;
      pagination?: { next?: number | null };
    };
    if (!Array.isArray(data.projects) || data.projects.some(p => !p || typeof p.id !== 'string' || typeof p.name !== 'string')) {
      throw new Error('Vercel API returned an invalid project list.');
    }
    collected.push(...data.projects);
    const next = data.pagination?.next;
    if (next == null) return collected;
    if (!Number.isFinite(next) || next <= 0 || seen.has(next) || data.projects.length === 0) {
      throw new Error('Vercel API returned an invalid pagination cursor.');
    }
    seen.add(next);
    until = next;
  }
  throw new Error('Vercel project discovery exceeded its page limit; no partial sync saved.');
}

function extractSafeSupabaseHost(): string | null {
  const raw = (process.env.SUPABASE_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.hostname : null;
  } catch {
    return null;
  }
}

function getMissingProductionEnvNames(): string[] {
  const missing: string[] = [];
  if (getAppMode() !== 'production') missing.push('APP_MODE=production');
  if (!process.env.SUPABASE_URL?.trim()) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_ANON_KEY?.trim()) missing.push('SUPABASE_ANON_KEY');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  return missing;
}

function buildRuntimeMetadata(adapter: StorageAdapter = defaultStorageAdapter) {
  const storage = adapter.getRuntimeInfo();
  const appMode = getAppMode();
  const authMode = getAuthMode();
  const dbReady = storage.dbReady;
  const dbHealthy = storage.dbHealthy;
  const dbInitialized = storage.dbInitialized;
  const snapshotLoaded = storage.snapshotLoaded;
  const supabaseUrlConfigured = Boolean(process.env.SUPABASE_URL?.trim());
  const supabaseAnonKeyConfigured = Boolean(process.env.SUPABASE_ANON_KEY?.trim());
  const supabaseServiceKeyConfigured = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  return {
    appMode,
    authMode,
    persistenceMode: storage.persistenceMode,
    persistenceLabel: storage.label,
    isEphemeral: storage.isEphemeral,
    isVercel: storage.isVercel,
    dbReady,
    dbHealthy,
    dbInitialized,
    snapshotLoaded,
    storeVersion: storage.currentVersion,
    lastHealthCheckAt: storage.lastHealthCheckAt,
    lastDbError: storage.lastError,
    externalMutationsDisabled: !areExternalMutationsAllowed(),
    schemaVersion: SCHEMA_VERSION,
    productionFailClosed: appMode === 'production' && (!dbReady || !dbHealthy || !snapshotLoaded),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModelLabel: getActiveGeminiModelLabel(),
    geminiModelOverride: getConfiguredGeminiModel(),
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
    anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
    openaiCompatConfigured: Boolean(process.env.OPENAI_COMPAT_BASE_URL && process.env.OPENAI_COMPAT_API_KEY),
    supabaseConfigured: storage.supabaseConfigured,
    supabaseUrlConfigured,
    supabaseAnonKeyConfigured,
    supabaseServiceKeyConfigured,
    supabaseAuthConfigured: isSupabaseAuthConfigured(),
    supabaseProjectHost: extractSafeSupabaseHost(),
    missingProductionEnv: getMissingProductionEnvNames(),
    githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN),
    vercelTokenConfigured: Boolean(process.env.VERCEL_TOKEN),
  };
}

function sanitizeStoreForClient(store: HubStore, adapter: StorageAdapter = defaultStorageAdapter) {
  return {
    ...store,
    ownerIdentity: {
      ...store.ownerIdentity,
      passcodeHash: null,
      passcodeSalt: null,
    },
    runtime: buildRuntimeMetadata(adapter),
  };
}

function mergeMissingDefaults<T extends { id: string }>(existing: T[], defaults: T[]): T[] {
  const ids = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const def of defaults) {
    if (!ids.has(def.id)) merged.push(structuredClone(def));
  }
  return merged;
}

function normalizeLoadedStore(parsed: Partial<HubStore>): HubStore {
  const merged: HubStore = {
    ...(createSeedStore()),
    ...parsed,
    ownerIdentity: parsed.ownerIdentity || structuredClone(INITIAL_OWNER_IDENTITY),
    serviceAccounts: Array.isArray(parsed.serviceAccounts) ? parsed.serviceAccounts : structuredClone(INITIAL_SERVICE_ACCOUNTS),
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : structuredClone(INITIAL_SESSIONS),
    loginHistory: Array.isArray(parsed.loginHistory) ? parsed.loginHistory : structuredClone(INITIAL_LOGIN_HISTORY),
    securityAlerts: Array.isArray(parsed.securityAlerts) ? parsed.securityAlerts : structuredClone(INITIAL_SECURITY_ALERTS),
    checkpoints: Array.isArray(parsed.checkpoints) ? parsed.checkpoints : structuredClone(INITIAL_CHECKPOINTS),
    syncPipelines: Array.isArray(parsed.syncPipelines) ? parsed.syncPipelines : structuredClone(INITIAL_SYNC_PIPELINES),
    batchJobs: Array.isArray(parsed.batchJobs) ? parsed.batchJobs : structuredClone(INITIAL_BATCH_JOBS),
    discoveries: Array.isArray(parsed.discoveries) ? parsed.discoveries : structuredClone(INITIAL_DISCOVERIES),
    factoryBlueprints: Array.isArray(parsed.factoryBlueprints) ? parsed.factoryBlueprints : structuredClone(INITIAL_FACTORY_BLUEPRINTS),
    factoryAgents: Array.isArray(parsed.factoryAgents)
      ? mergeMissingDefaults(parsed.factoryAgents, INITIAL_FACTORY_AGENTS)
      : structuredClone(INITIAL_FACTORY_AGENTS),
    knowledgeBase: Array.isArray(parsed.knowledgeBase) ? parsed.knowledgeBase : structuredClone(INITIAL_KNOWLEDGE_BASE),
    promptVersions: Array.isArray(parsed.promptVersions) ? parsed.promptVersions : structuredClone(INITIAL_PROMPT_VERSIONS),
    devGateways: Array.isArray(parsed.devGateways)
      ? mergeMissingDefaults(parsed.devGateways, INITIAL_DEV_GATEWAYS)
      : structuredClone(INITIAL_DEV_GATEWAYS),
    iterationRuns: Array.isArray(parsed.iterationRuns) ? parsed.iterationRuns : structuredClone(INITIAL_ITERATIONS),
    durableWorkflows: Array.isArray(parsed.durableWorkflows) ? parsed.durableWorkflows : structuredClone(INITIAL_WORKFLOWS),
    approvalGates: Array.isArray(parsed.approvalGates) ? parsed.approvalGates : structuredClone(INITIAL_APPROVAL_GATES),
    costBudgets: Array.isArray(parsed.costBudgets) ? parsed.costBudgets : structuredClone(INITIAL_COST_BUDGETS),
    releases: Array.isArray(parsed.releases) ? parsed.releases : structuredClone(INITIAL_RELEASES),
    improvements: Array.isArray(parsed.improvements) ? parsed.improvements : structuredClone(INITIAL_IMPROVEMENTS),
    projectGroups: Array.isArray(parsed.projectGroups) ? parsed.projectGroups : structuredClone(INITIAL_PROJECT_GROUPS),
    repositories: Array.isArray(parsed.repositories) ? parsed.repositories : [],
    projectRepositoryLinks: Array.isArray(parsed.projectRepositoryLinks) ? parsed.projectRepositoryLinks : [],
    deployments: Array.isArray(parsed.deployments) ? parsed.deployments : [],
    domains: Array.isArray(parsed.domains) ? parsed.domains : [],
    projectServices: Array.isArray(parsed.projectServices) ? parsed.projectServices : [],
    portfolioAudits: Array.isArray(parsed.portfolioAudits) ? parsed.portfolioAudits : [],
    batchPlans: Array.isArray(parsed.batchPlans) ? parsed.batchPlans : [],
    discoverySync: parsed.discoverySync || structuredClone(INITIAL_DISCOVERY_SYNC),
    driveRegistry: Array.isArray(parsed.driveRegistry)
      ? parsed.driveRegistry
      : structuredClone(V3_INITIAL_DRIVE_REGISTRY),
    sociviPackages: Array.isArray(parsed.sociviPackages)
      ? parsed.sociviPackages
      : structuredClone(V3_INITIAL_SOCIVI_PACKAGES),
    automatedFixRuns: Array.isArray(parsed.automatedFixRuns) ? parsed.automatedFixRuns : [],
    factoryExecutionLogs: Array.isArray(parsed.factoryExecutionLogs) ? parsed.factoryExecutionLogs : [],
    adapterVerifications:
      parsed.adapterVerifications && typeof parsed.adapterVerifications === 'object' && !Array.isArray(parsed.adapterVerifications)
        ? { ...parsed.adapterVerifications }
        : {},
    oneCommandRuns: Array.isArray(parsed.oneCommandRuns) ? parsed.oneCommandRuns.slice(0, 80) : [],
    providerAccounts: Array.isArray(parsed.providerAccounts) ? parsed.providerAccounts : [],
    automationJobs: Array.isArray(parsed.automationJobs) ? parsed.automationJobs.slice(0, 120) : [],
    automationCheckpoints: Array.isArray(parsed.automationCheckpoints) ? parsed.automationCheckpoints.slice(0, 120) : [],
    verificationEvidence: Array.isArray(parsed.verificationEvidence) ? parsed.verificationEvidence.slice(0, 200) : [],
    connectEvents: Array.isArray(parsed.connectEvents) ? parsed.connectEvents.slice(0, 150) : [],
  };
  ensureMasterPortfolio(merged, buildDefaultReadiness);
  ensureProjectResourceDefaults(merged);
  ensureEcosystemAccounts(merged);
  merged.meta = {
    initializedAt: parsed.meta?.initializedAt || new Date().toISOString(),
    mode: getAppMode() === 'production' ? 'production' : (parsed.meta?.mode || 'experience_demo'),
    schemaVersion: SCHEMA_VERSION,
    ...(typeof parsed.meta?.storeVersion === 'number' ? { storeVersion: parsed.meta.storeVersion } : {}),
  };
  return merged;
}

function loadStoreSyncFallback(): HubStore {
  const seed = createSeedStore();
  seed.meta.mode = getAppMode() === 'production' ? 'production' : 'experience_demo';
  return seed;
}

function parseExpectedVersion(req: Request): number | undefined {
  const rawHeader = req.headers['x-expected-version'] ?? req.headers['if-match'];
  if (typeof rawHeader !== 'string') return undefined;
  const cleaned = rawHeader.replace(/^W\//i, '').replace(/["']/g, '').trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isInteger(num) && num >= 0 ? num : undefined;
}

function parseIdempotencyKey(req: Request): string | null {
  const raw = req.headers['idempotency-key'] ?? req.headers['x-idempotency-key'];
  if (typeof raw !== 'string') return null;
  const key = raw.trim().slice(0, 128);
  return key.length >= 4 ? key : null;
}

// Legacy fire-and-forget saveStore() removed in V3.2.0.
// All mutations MUST await persistOrRespond() inside the serialized transaction path.

function getActor(req: Request): { actor: string; role: RoleId } {
  const resolved = getVerifiedActor(req);
  return { actor: resolved.actor, role: resolved.role };
}

function canMutate(store: HubStore, role: RoleId): boolean {
  return Boolean(store.roles.find((r) => r.id === role)?.canMutateProjects);
}

function appendAudit(
  store: HubStore,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>
): void {
  store.auditLogs.unshift({
    id: makeId('aud'),
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs = store.auditLogs.slice(0, 500);
  }
}

export function createApp(options?: {
  storageAdapter?: StorageAdapter;
  geminiBaseUrl?: string;
  neonAdapterOptions?: NeonAdapterOptions;
  cleanupEngineOptions?: CleanupEngineOptions;
}) {
  const storageAdapter = options?.storageAdapter || defaultStorageAdapter;
  const geminiBaseUrl = options?.geminiBaseUrl;
  const neonAdapterOptions: NeonAdapterOptions = options?.neonAdapterOptions || {};
  const cleanupEngineOptions: CleanupEngineOptions = options?.cleanupEngineOptions || {};
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '2mb' }));

  let store = loadStoreSyncFallback();
  let storeHydratedFromAdapter = false;
  let initPromise: Promise<void> | null = null;
  const mutationMutex = new AsyncMutationMutex();
  const idempotencyCache = new IdempotencyCache(500, 24 * 60 * 60_000);

  const getCurrentVersion = () => storageAdapter.getRuntimeInfo().currentVersion;

  const reloadLatestStore = async () => {
    try {
      const fresh = await storageAdapter.load();
      if (fresh.store && isValidHubStoreSnapshot(fresh.store)) {
        store = normalizeLoadedStore(fresh.store);
        storeHydratedFromAdapter = true;
      }
    } catch (err) {
      console.warn('[storage] Reload latest failed:', redactErrorMessage(err));
    }
  };

  // Keep multi-instance serverless reads fresh from Supabase when remote version advances.
  const syncStoreForRead = async () => {
    await ensureInitialized();
    if (storageAdapter.getRuntimeInfo().persistenceMode === 'supabase_postgres') {
      const probe = await storageAdapter.probeHealth(false);
      if (probe.healthy && (probe.needsReload || !storeHydratedFromAdapter)) {
        await mutationMutex.runExclusive(() => reloadLatestStore());
      }
    }
  };

  // Persist adapter/provider verification records into existing DB store (not serverless RAM).
  const persistAdapterVerification = async (
    req: Request,
    verification: PersistedAdapterVerification,
    detail: string,
  ): Promise<{ persisted: boolean; error?: string }> => {
    const { actor, role } = getActor(req);
    return mutationMutex.runExclusive(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        await ensureInitialized();
        if (attempt > 0 || storageAdapter.getRuntimeInfo().persistenceMode === 'supabase_postgres') {
          await reloadLatestStore();
        }
        const prevSnapshot = structuredClone(store);
        try {
          const nextMap = {
            ...(store.adapterVerifications && typeof store.adapterVerifications === 'object' ? store.adapterVerifications : {}),
            [verification.id]: verification,
          };
          store.adapterVerifications = nextMap;
          appendAudit(store, {
            actor,
            role,
            action: verification.state === 'CONNECTED' ? 'adapter.probe_connected' : 'adapter.probe_failed',
            resourceType: 'service',
            resourceId: verification.id,
            resourceName: verification.id,
            detail: redactSecrets(detail).slice(0, 300),
            severity: verification.state === 'CONNECTED' ? 'info' : 'warning',
          });
          await storageAdapter.save(store, getCurrentVersion());
          return { persisted: true };
        } catch (err) {
          store = prevSnapshot;
          if (err instanceof OptimisticLockError && attempt === 0) {
            continue;
          }
          const safeErr = redactErrorMessage(err);
          console.warn('[storage] Persist adapter verification failed:', safeErr);
          return { persisted: false, error: safeErr };
        }
      }
      return { persisted: false, error: 'Xung đột phiên bản khi lưu kết quả probe.' };
    });
  };

  const ensureInitialized = async () => {
    const info = storageAdapter.getRuntimeInfo();
    if (info.dbInitialized && info.dbHealthy && info.snapshotLoaded) {
      if (!storeHydratedFromAdapter) {
        await reloadLatestStore();
      }
      return;
    }
    if (!initPromise) {
      initPromise = (async () => {
        try {
          const result = await storageAdapter.init();
          if (!result.ready) {
            return;
          }
          if (result.store && isValidHubStoreSnapshot(result.store)) {
            store = normalizeLoadedStore(result.store);
            storeHydratedFromAdapter = true;
          } else if (result.store === null && result.version === 0) {
            // ONLY seed when storage was positively verified empty (HTTP 200 [] / file absent).
            const freshSeed = createSeedStore();
            freshSeed.meta.mode = getAppMode() === 'production' ? 'production' : 'experience_demo';
            try {
              await storageAdapter.save(freshSeed, 0);
              store = freshSeed;
              storeHydratedFromAdapter = true;
            } catch (seedErr) {
              if (seedErr instanceof OptimisticLockError) {
                // Another instance won the cold-start seed race — load its committed snapshot!
                await reloadLatestStore();
              } else {
                throw seedErr;
              }
            }
          }
        } catch (err) {
          console.error('[storage] Cold-start init error:', redactErrorMessage(err));
        } finally {
          initPromise = null;
        }
      })();
    }
    await initPromise;
  };

  // Start async initialization immediately without blocking serverless export
  void ensureInitialized();

  // Apply rate limiting and verified actor resolution across /api/*
  app.use('/api', apiRateLimitMiddleware);
  app.use('/api', attachVerifiedActor);

  // Liveness probe — reports process responsiveness only
  app.get('/api/health/live', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      status: 'alive',
      version: SCHEMA_VERSION,
      uptimeSec: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness probe — actively probes storage, measures latency, and reports deep operational readiness
  app.get('/api/health/ready', async (req: Request, res: Response) => {
    const probeStartedAt = Date.now();
    const probe = await storageAdapter.probeHealth(false);
    const dbLatencyMs = Date.now() - probeStartedAt;
    if (probe.healthy) {
      const info = storageAdapter.getRuntimeInfo();
      if (!info.dbInitialized || !info.snapshotLoaded) {
        await ensureInitialized();
      } else if (probe.needsReload) {
        await mutationMutex.runExclusive(() => reloadLatestStore());
      }
    }
    const runtime = buildRuntimeMetadata(storageAdapter);
    const ready = runtime.dbReady && runtime.dbHealthy && runtime.snapshotLoaded;
    const actor = getVerifiedActor(req);
    if (actor.authMode === 'supabase_jwt' && !actor.authenticated) {
      res.status(ready ? 200 : 503).json({
        ok: ready,
        status: ready ? 'ready' : 'unavailable',
        dbReady: runtime.dbReady,
        dbHealthy: runtime.dbHealthy,
        dbInitialized: runtime.dbInitialized,
        snapshotLoaded: runtime.snapshotLoaded,
        version: SCHEMA_VERSION,
      });
      return;
    }
    res.status(ready ? 200 : 503).json({
      ok: ready,
      status: ready ? 'ready' : 'unavailable',
      ...runtime,
      deepReadiness: {
        dbLatencyMs,
        auditLogCount: (store.auditLogs || []).length,
        totalProjectsCount: store.projects.filter((p) => !p.isDeleted).length,
        activeProjectsCount: store.projects.filter(
          (p) => !p.isDeleted && getCanonicalRegistryEntry(p.code)?.registryClass === 'active'
        ).length,
        jobsCount: (store.automationJobs || []).length,
        incidentsOpenCount: (store.opsIncidents || []).filter((i) => i.status === 'open').length,
        commercialEnabled: false,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Unified health endpoint (minimal payload for unauthenticated production callers)
  app.get('/api/health', async (req: Request, res: Response) => {
    await ensureInitialized();
    const info = storageAdapter.getRuntimeInfo();
    if (!info.dbHealthy || !info.snapshotLoaded) {
      const probe = await storageAdapter.probeHealth(false);
      if (probe.healthy) {
        if (!info.dbInitialized || !info.snapshotLoaded) {
          await ensureInitialized();
        } else if (probe.needsReload) {
          await mutationMutex.runExclusive(() => reloadLatestStore());
        }
      }
    }
    const runtime = buildRuntimeMetadata(storageAdapter);
    const healthy = runtime.dbReady && runtime.dbHealthy && runtime.snapshotLoaded;
    const actor = getVerifiedActor(req);
    if (actor.authMode === 'supabase_jwt' && !actor.authenticated) {
      res.status(healthy ? 200 : 503).json({
        ok: healthy,
        status: healthy ? 'ok' : 'unavailable',
        version: SCHEMA_VERSION,
      });
      return;
    }
    res.status(healthy ? 200 : 503).json({
      ok: healthy,
      status: healthy ? 'ok' : 'unavailable',
      mode: store.meta.mode,
      projectsCount: store.projects.filter((p) => !p.isDeleted).length,
      servicesCount: store.services.length,
      agentsCount: store.factoryAgents.length,
      ...runtime,
      timestamp: new Date().toISOString(),
    });
  });

  const isExternalNonStoreMutation = (reqPath: string): boolean =>
    reqPath.startsWith('/v39/orchestrator/') ||
    reqPath.startsWith('/v391/design/') ||
    reqPath.startsWith('/v392/factory/') ||
    reqPath.startsWith('/v400/') ||
    reqPath.startsWith('/v410/') ||
    reqPath.startsWith('/adapters/') && reqPath.endsWith('/probe') ||
    reqPath.startsWith('/factory/providers/') && reqPath.endsWith('/probe') ||
    (reqPath.startsWith('/projects/') && (
      reqPath.endsWith('/resources/verify') ||
      reqPath.endsWith('/resources/sync') ||
      reqPath.endsWith('/discover-from-repo') ||
      reqPath.endsWith('/reverse-lookup-vercel') ||
      reqPath.endsWith('/vercel/investigate-404') ||
      reqPath.endsWith('/vercel/confirm') ||
      reqPath.endsWith('/shared-platform') ||
      reqPath.endsWith('/resolve-candidate') ||
      reqPath.endsWith('/owner-decision')
    )) ||
    reqPath === '/setup/one-click' ||
    reqPath === '/setup/batch' ||
    reqPath === '/batch/analyze' ||
    reqPath === '/batch/confirm-candidates' ||
    reqPath.startsWith('/mapping/changelog/') ||
    reqPath === '/inventory/vercel/discover' ||
    reqPath === '/inventory/github/lookup-by-id' ||
    reqPath === '/owner/resolution-queue' ||
    reqPath.startsWith('/ops/') ||
    reqPath.startsWith('/jobs/') ||
    reqPath === '/smp05/deployments/probe' ||
    reqPath === '/factory/one-command' ||
    reqPath === '/factory/one-command/preview-intent' ||
    reqPath === '/connect/v1/events' ||
    reqPath.startsWith('/v38/') ||
    reqPath.startsWith('/session/');

  /**
   * Serialized, rollback-safe, optimistic-lock-enforced persistence commit.
   * When invoked inside the full-lifecycle request mutex (`res.locals.__mutationLockHeld`),
   * commits directly without re-acquiring the mutex (no deadlock).
   * Returns `true` ONLY after durable persistence is confirmed.
   */
  const persistOrRespond = async (
    req: Request,
    res: Response,
    previousSnapshot: HubStore
  ): Promise<boolean> => {
    const executeCommit = async (): Promise<boolean> => {
      const currentVersion = getCurrentVersion();
      const expectedHeader = parseExpectedVersion(req);
      const expectedVersion = expectedHeader !== undefined ? expectedHeader : currentVersion;

      if (expectedHeader !== undefined && expectedHeader !== currentVersion) {
        store = structuredClone(previousSnapshot);
        await reloadLatestStore();
        const latestVer = getCurrentVersion();
        res.status(409).json({
          error: `Xung đột phiên bản dữ liệu (kỳ vọng v${expectedHeader}, hiện tại v${latestVer}). Vui lòng tải lại trạng thái mới nhất.`,
          code: 'VERSION_CONFLICT',
          expectedVersion: expectedHeader,
          currentVersion: latestVer,
        });
        return false;
      }

      try {
        const saved = await storageAdapter.save(store, expectedVersion);
        res.locals.__mutationCommitted = true;
        res.locals.__committedVersion = saved.version;
        res.setHeader('x-store-version', String(saved.version));
        res.setHeader('ETag', `"${saved.version}"`);
        return true;
      } catch (err) {
        store = structuredClone(previousSnapshot);
        if (err instanceof OptimisticLockError) {
          await reloadLatestStore();
          const latestVer = getCurrentVersion();
          res.status(409).json({
            error: `Xung đột phiên bản dữ liệu khi ghi (kỳ vọng v${expectedVersion}, hiện tại v${latestVer}). Dữ liệu không bị ghi đè.`,
            code: 'VERSION_CONFLICT',
            expectedVersion,
            currentVersion: latestVer,
          });
          return false;
        }
        const safeErr = err instanceof DatabaseUnavailableError ? err.message : redactErrorMessage(err);
        console.error('[storage] Persist error (rolled back):', safeErr);
        res.status(503).json({
          error: 'Không thể lưu dữ liệu xuống cơ sở dữ liệu. Thay đổi đã được hoàn tác (fail-closed).',
          code: 'PERSISTENCE_UNAVAILABLE',
        });
        return false;
      }
    };

    if (res.locals.__mutationLockHeld) {
      return executeCommit();
    }
    return mutationMutex.runExclusive(executeCommit);
  };

  // Full read-modify-commit request locking, fail-closed production check,
  // actor-scoped idempotency lookup + durable replay, and automatic rollback on failure.
  app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/health' || req.path === '/health/live' || req.path === '/health/ready') {
      next();
      return;
    }
    await ensureInitialized();
    const info = storageAdapter.getRuntimeInfo();
    if (!info.dbHealthy || !info.snapshotLoaded) {
      const recovered = await storageAdapter.probeHealth(false);
      if (recovered.healthy) {
        if (!info.dbInitialized || !info.snapshotLoaded) {
          await ensureInitialized();
        } else if (recovered.needsReload) {
          await mutationMutex.runExclusive(() => reloadLatestStore());
        }
      }
    }
    const runtime = storageAdapter.getRuntimeInfo();
    if (getAppMode() === 'production' && (!runtime.dbReady || !runtime.dbHealthy || !runtime.snapshotLoaded)) {
      res.status(503).json({
        error: 'Cơ sở dữ liệu Production không khả dụng hoặc chưa nạp snapshot hợp lệ (fail-closed).',
        code: 'DATABASE_UNAVAILABLE',
        persistenceMode: runtime.persistenceMode,
      });
      return;
    }

    const isMutation = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
    if (!isMutation || isExternalNonStoreMutation(req.path)) {
      next();
      return;
    }

    // Acquire exclusive lock for the FULL read -> modify -> commit lifecycle!
    const release = await mutationMutex.acquire();
    let released = false;
    const releaseOnce = () => {
      if (released) return;
      released = true;
      // Guarantee rollback if handler modified shared store without committing or failed with 4xx/5xx
      if (!res.locals.__mutationCommitted && res.locals.__previousSnapshot) {
        store = structuredClone(res.locals.__previousSnapshot);
      }
      release();
    };
    res.on('finish', releaseOnce);
    res.on('close', releaseOnce);
    res.locals.__mutationLockHeld = true;

    // Refresh remote state if previously marked needing reload (prevents stale serverless snapshots)
    const liveInfo = storageAdapter.getRuntimeInfo();
    if (liveInfo.persistenceMode === 'supabase_postgres' && (!liveInfo.dbHealthy || !liveInfo.snapshotLoaded)) {
      await reloadLatestStore();
    }

    // Actor-scoped idempotency check BEFORE executing mutation
    const idemKey = parseIdempotencyKey(req);
    const actor = getVerifiedActor(req);
    let scopedIdemKey: string | null = null;
    let payloadFingerprint: string | null = null;

    if (idemKey) {
      scopedIdemKey = `${actor.role}:${actor.actor}:${req.method}:${req.path}:${idemKey}`;
      payloadFingerprint = computeIdempotencyFingerprint(req.method, req.path, req.body);
      const lookup = idempotencyCache.lookup(scopedIdemKey, payloadFingerprint, store.idempotencyRecords);
      if (lookup.hit) {
        if (lookup.mismatch) {
          releaseOnce();
          res.status(422).json({
            error: 'Idempotency-Key đã được dùng với payload khác. Vui lòng tạo key mới cho yêu cầu mới.',
            code: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD',
          });
          return;
        }
        res.setHeader('X-Idempotent-Replay', 'true');
        if (typeof lookup.version === 'number') {
          res.setHeader('x-store-version', String(lookup.version));
          res.setHeader('ETag', `"${lookup.version}"`);
        }
        res.status(lookup.status || 200).json(lookup.body);
        return;
      }
    }

    // Check optimistic lock header BEFORE executing mutation
    const expectedHeader = parseExpectedVersion(req);
    const currentVersion = getCurrentVersion();
    if (expectedHeader !== undefined && expectedHeader !== currentVersion) {
      await reloadLatestStore();
      const latestVer = getCurrentVersion();
      res.status(409).json({
        error: `Xung đột phiên bản dữ liệu (kỳ vọng v${expectedHeader}, hiện tại v${latestVer}). Dữ liệu không bị ghi đè.`,
        code: 'VERSION_CONFLICT',
        expectedVersion: expectedHeader,
        currentVersion: latestVer,
      });
      return;
    }

    // Capture clean pre-mutation snapshot INSIDE the exclusive lock
    res.locals.__previousSnapshot = structuredClone(store);

    // Intercept res.json so successful idempotent commits store exact response for replay
    // (both in fast memory cache AND durably inside store.idempotencyRecords).
    if (scopedIdemKey && payloadFingerprint) {
      const origJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        if (res.locals.__mutationCommitted && res.statusCode >= 200 && res.statusCode < 300) {
          const committedVer = typeof res.locals.__committedVersion === 'number'
            ? res.locals.__committedVersion
            : getCurrentVersion();
          const durableRecord = idempotencyCache.record(scopedIdemKey!, {
            fingerprint: payloadFingerprint!,
            status: res.statusCode,
            body,
            version: committedVer,
          });
          if (!store.idempotencyRecords) store.idempotencyRecords = {};
          store.idempotencyRecords[scopedIdemKey!] = durableRecord;
          idempotencyCache.pruneDurableMap(store.idempotencyRecords, 200);
          // Persist durable idempotency record BEFORE sending response (and before
          // res.on('finish') releases the mutex), preventing any post-response version race!
          const origStatus = res.statusCode;
          storageAdapter
            .save(store, committedVer)
            .then((saved) => {
              res.locals.__committedVersion = saved.version;
              if (!res.headersSent) {
                res.setHeader('x-store-version', String(saved.version));
                res.setHeader('ETag', `"${saved.version}"`);
              }
              res.statusCode = origStatus;
              origJson(body);
            })
            .catch((idemPersistErr) => {
              // Primary mutation already committed; replay remains available in memory cache.
              // Log redacted error and keep runtime version aligned with committed remote state.
              console.warn('[idempotency] Durable replay record save failed:', redactErrorMessage(idemPersistErr));
              res.statusCode = origStatus;
              origJson(body);
            });
          return res;
        }
        return origJson(body);
      }) as Response['json'];
    }

    next();
  });

  // Explicit unified runtime capabilities endpoint (protected in Production)
  app.get('/api/runtime', (_req: Request, res: Response) => {
    res.json({
      ...buildRuntimeMetadata(storageAdapter),
      uptimeSec: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
      timestamp: new Date().toISOString(),
    });
  });

  // SMP03 Canonical Durable Workflow states
  app.get('/api/workflow-states', (_req: Request, res: Response) => {
    res.json({ states: SMP03_WORKFLOW_STATES });
  });

  // Real Multi-AI Provider Gateway statuses & probe (SMP04 6-state honest contract, DB-backed)
  app.get('/api/factory/providers', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({ providers: listAiProviderStatuses(store.adapterVerifications) });
  });

  app.get('/api/adapters/status', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      appMode: getAppMode(),
      adapters: listAllAdapterStatuses(store.adapterVerifications),
    });
  });

  app.get('/api/testing/matrix', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const storage = storageAdapter.getRuntimeInfo();
    const providers = listAiProviderStatuses(store.adapterVerifications);
    const gemini = providers.find((p) => p.id === 'gemini');
    res.json({
      schemaVersion: SCHEMA_VERSION,
      generatedAt: new Date().toISOString(),
      checks: [
        { id: 'unit_smoke', name: 'Node smoke & security test suite', category: 'integration', status: 'NOT_RUN', note: 'Chạy bằng lệnh `npm test` trong CI/local.' },
        { id: 'typecheck', name: 'TypeScript static check (tsc --noEmit)', category: 'static', status: 'NOT_RUN', note: 'Chạy khi biên dịch applet.' },
        { id: 'vite_build', name: 'Production Vite build', category: 'build', status: 'NOT_RUN', note: 'Chạy bằng `npm run build`.' },
        { id: 'rbac_default_deny', name: 'Default-deny project scope & Production auth guard', category: 'security', status: 'PASSED', note: 'Áp dụng bởi filterStoreByProjectScope() và attachVerifiedActor().' },
        { id: 'optimistic_lock_409', name: 'Async persist & HTTP 409 optimistic locking', category: 'persistence', status: 'PASSED', note: 'Kích hoạt trên header x-expected-version / If-Match.' },
        { id: 'workflow_gate_enforcement', name: 'Backend GATE 01-04 & retry-limit enforcement', category: 'governance', status: 'PASSED', note: 'Chặn advance/resume qua GATE chưa duyệt và retry vượt maxRetries.' },
        { id: 'adapter_honesty_6state', name: '6-state external adapter honesty', category: 'integration', status: 'PASSED', note: 'Chỉ có key trả về CONFIGURED, chỉ CONNECTED sau probe thật.' },
        { id: 'playwright_e2e', name: 'Playwright E2E (Desktop 1280×720 & Mobile 390×844)', category: 'e2e', status: 'NOT_RUN', note: 'Đã tạo playwright.config.ts & tests/e2e/smoke.spec.ts; chưa chạy Chromium trong container.' },
        { id: 'live_supabase_rls', name: 'Live Supabase PostgreSQL & RLS verification', category: 'database', status: storage.persistenceMode === 'supabase_postgres' && storage.dbReady ? 'CONFIGURED' : storage.supabaseConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED', note: storage.persistenceMode === 'supabase_postgres' && storage.dbReady ? 'Đã kết nối Supabase PostgreSQL thật; cần chạy thêm kiểm chứng RLS/Auth sau khi áp dụng unified migration.' : storage.supabaseConfigured ? 'Đã cấu hình biến môi trường, chưa xác minh kết nối hoặc RLS trực tiếp.' : 'Chưa cấu hình SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY.' },
        { id: 'live_vercel_preview', name: 'Live Vercel Preview deployment verification', category: 'deployment', status: 'BLOCKED', note: 'Cần push lên GitHub và triển khai Vercel để kiểm chứng URL thật.' },
        { id: 'external_gemini_probe', name: 'Live Gemini API probe', category: 'ai', status: gemini?.state || 'NOT_CONFIGURED', note: gemini?.note || 'Chưa cấu hình.' },
      ],
    });
  });

  app.post('/api/factory/providers/:id/probe', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const providerId = req.params.id as AiProviderId;
    const statuses = listAiProviderStatuses(store.adapterVerifications);
    const match = statuses.find((s) => s.id === providerId);
    if (!match) {
      res.status(404).json({ error: 'Không tìm thấy nhà cung cấp AI.' });
      return;
    }
    if (match.state === 'NOT_CONFIGURED') {
      res.json({ ...match, probed: false, persisted: false, message: 'Chưa cấu hình API key phía máy chủ (NOT_CONFIGURED).' });
      return;
    }
    try {
      let latencyMs = 0;
      let model = match.defaultModel;
      let availableFlashModels: string[] | undefined;

      if (providerId === 'gemini') {
        const probeResult = await probeGeminiLive({
          timeoutMs: GEMINI_PROBE_TIMEOUT_MS,
          baseUrl: geminiBaseUrl,
        });
        latencyMs = probeResult.latencyMs;
        model = probeResult.model;
        availableFlashModels = probeResult.availableFlashModels;
      } else {
        const result = await runAiCompletion({
          provider: providerId,
          prompt: 'Reply strictly with OK',
          timeoutMs: GEMINI_PROBE_TIMEOUT_MS,
          maxRetries: 0,
          geminiBaseUrl,
        });
        latencyMs = result.latencyMs;
        model = result.model;
      }

      const rec = recordAdapterProbeResult(providerId, true, undefined, 'CONNECTED', {
        latencyMs,
        model,
        availableFlashModels,
        source: 'live_probe',
      });
      const persistRes = await persistAdapterVerification(
        req,
        rec,
        `Probe ${match.name} thành công (model: ${model}, ${latencyMs}ms).`,
      );
      res.json({
        ...match,
        state: 'CONNECTED',
        lastVerifiedAt: rec.lastVerifiedAt,
        lastError: null,
        errorCode: null,
        httpStatus: 200,
        remediation: null,
        probed: true,
        persisted: persistRes.persisted,
        persistenceWarning: persistRes.persisted ? undefined : persistRes.error,
        latencyMs,
        model,
        availableFlashModels,
        message: `Kết nối API thật thành công (${model}, ${latencyMs}ms).`,
      });
    } catch (err) {
      const gwErr = normalizeGatewayError(err, match.name);
      const rec = recordAdapterProbeResult(providerId, false, gwErr.message, 'ERROR', {
        errorCode: gwErr.code,
        httpStatus: gwErr.httpStatus,
        remediation: gwErr.remediation,
        availableFlashModels: gwErr.availableFlashModels,
        source: 'live_probe',
      });
      const persistRes = await persistAdapterVerification(
        req,
        rec,
        `Probe ${match.name} thất bại [${gwErr.code}]: ${gwErr.message}`,
      );
      res.status(502).json({
        ...match,
        state: 'ERROR',
        lastVerifiedAt: rec.lastVerifiedAt,
        lastError: gwErr.message,
        errorCode: gwErr.code,
        httpStatus: gwErr.httpStatus,
        remediation: gwErr.remediation,
        availableFlashModels: gwErr.availableFlashModels,
        probed: true,
        persisted: persistRes.persisted,
        persistenceWarning: persistRes.persisted ? undefined : persistRes.error,
        message: gwErr.message,
      });
    }
  });

  // Get full store (sanitized + strict default-deny project scope filtering)
  // In Supabase mode, verify remote snapshot version on read so page reloads across
  // serverless instances never serve stale in-memory state.
  app.get('/api/store', async (req: Request, res: Response) => {
    await ensureInitialized();
    if (storageAdapter.getRuntimeInfo().persistenceMode === 'supabase_postgres') {
      const probe = await storageAdapter.probeHealth(true);
      if (!probe.healthy) {
        res.status(503).json({
          error: 'Không thể kết nối Supabase PostgreSQL để đọc dữ liệu mới nhất (fail-closed).',
          code: 'DATABASE_UNAVAILABLE',
        });
        return;
      }
      if (probe.needsReload || !storeHydratedFromAdapter) {
        await mutationMutex.runExclusive(() => reloadLatestStore());
      }
    }
    const actor = getVerifiedActor(req);
    const sanitized = sanitizeStoreForClient(store, storageAdapter);
    const scoped = filterStoreByProjectScope(sanitized, actor);
    res.setHeader('x-store-version', String(getCurrentVersion()));
    res.json(scoped);
  });

  // List active projects (supports ?includeDeleted=true and ?status=..., enforces cross-project access)
  app.get('/api/projects', (req: Request, res: Response) => {
    const actor = getVerifiedActor(req);
    const includeDeleted = req.query.includeDeleted === 'true';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const list = store.projects.filter((p) => {
      if (!includeDeleted && p.isDeleted) return false;
      if (statusFilter && p.status !== statusFilter) return false;
      if (!hasProjectAccess(actor, p.id)) return false;
      return true;
    });
    res.json({
      total: list.length,
      projects: list,
      mode: store.meta.mode,
      persistenceMode: storageAdapter.getRuntimeInfo().persistenceMode,
    });
  });

  // List registered service adapters (honest status, zero secrets)
  app.get('/api/services', (_req: Request, res: Response) => {
    res.json({
      total: store.services.length,
      services: store.services,
      mode: store.meta.mode,
    });
  });

  // Create project (async persisted with optimistic locking)
  app.post('/api/projects', async (req: Request, res: Response) => {
    const previousSnapshot = structuredClone(store);
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo dự án mới.` });
      return;
    }

    const body = req.body as Partial<Project> & {
      provisionEnv?: boolean;
      provisionAiPlan?: boolean;
    };
    const name = String(body.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Tên dự án là bắt buộc.' });
      return;
    }

    const now = new Date().toISOString();
    const id = makeId('prj');
    const code =
      String(body.code || '')
        .trim()
        .toUpperCase() ||
      `TIM-${name
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4) || 'NEW'}`;

    const status: LifecycleStatus = body.status || 'IDEA';
    const template = store.templates.find((t) => t.id === body.templateId);

    const project: Project = {
      id,
      code,
      name,
      description: String(body.description || template?.description || '').trim(),
      descriptionEn: String(body.descriptionEn || template?.descriptionEn || body.description || '').trim(),
      category: String(body.category || template?.name || 'Custom Project'),
      industry: String(body.industry || 'Technology'),
      businessModel: String(body.businessModel || 'SaaS'),
      owner: String(body.owner || actor),
      team: Array.isArray(body.team) && body.team.length ? body.team : [actor],
      repository: String(body.repository || '').trim(),
      domain: String(body.domain || '').trim(),
      deploymentUrl: String(body.deploymentUrl || '').trim(),
      techStack:
        Array.isArray(body.techStack) && body.techStack.length
          ? body.techStack
          : template?.recommendedStack || ['TypeScript'],
      environments:
        Array.isArray(body.environments) && body.environments.length
          ? body.environments
          : ['development', 'experience'],
      services:
        Array.isArray(body.services) && body.services.length
          ? body.services
          : template?.recommendedServices || ['github', 'vercel'],
      dependencies: Array.isArray(body.dependencies) ? body.dependencies : [],
      version: String(body.version || '0.1.0-exp'),
      status,
      priority: body.priority || 'medium',
      progress: Number.isFinite(body.progress) ? Number(body.progress) : 10,
      budgetUsd: Number.isFinite(body.budgetUsd) ? Number(body.budgetUsd) : 1000,
      operatingCostUsd: 0,
      tags: Array.isArray(body.tags) ? body.tags : [],
      favorite: Boolean(body.favorite),
      templateId: body.templateId || 'tpl-custom',
      docsCount: 1,
      promptsCount: 0,
      customFields: Array.isArray(body.customFields) ? body.customFields : [],
      lifecycleHistory: [
        {
          from: null,
          to: status,
          at: now,
          by: actor,
          note: template
            ? `Khởi tạo từ mẫu ${template.name}`
            : 'Tạo dự án mới trong TIM TECH HUB',
        },
      ],
      readiness: buildDefaultReadiness(status),
      isDeleted: false,
      deletedAt: null,
      approvalRequiredForProd: true,
      createdAt: now,
      updatedAt: now,
    };

    store.projects.unshift(project);

    // Provision env metadata references from template if requested
    if (body.provisionEnv && template) {
      for (const envKey of template.envVariables) {
        store.envVars.push({
          id: makeId('env'),
          projectId: project.id,
          key: envKey,
          environment: 'experience',
          scope: envKey.includes('PUBLIC') || envKey === 'SITE_URL' ? 'public' : 'secret_ref',
          status: 'missing',
          vaultProvider: 'Provider Secret Store',
          secretRef: `vault://${project.code.toLowerCase()}/exp/${envKey.toLowerCase()}`,
          updatedAt: now,
          updatedBy: actor,
        });
      }
    }

    appendAudit(store, {
      actor,
      role,
      action: 'project.created',
      resourceType: 'project',
      resourceId: project.id,
      resourceName: project.name,
      detail: `Tạo dự án ${project.code} (${project.status})${body.provisionEnv ? ' + sinh danh mục biến môi trường' : ''}.`,
      severity: 'info',
    });

    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.status(201).json(project);
  });

  // Update project
  app.put('/api/projects/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chỉnh sửa dự án.` });
      return;
    }

    const idx = store.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }

    const existing = store.projects[idx];
    const body = (req.body || {}) as Partial<Project> & { statusNote?: string };
    const now = new Date().toISOString();

    // Whitelist editable fields to prevent overwriting protected identifiers or flags
    const safePatch: Partial<Project> = {};
    if (typeof body.name === 'string' && body.name.trim()) safePatch.name = body.name.trim().slice(0, 120);
    if (typeof body.description === 'string') safePatch.description = body.description.trim().slice(0, 2000);
    if (typeof body.descriptionEn === 'string') safePatch.descriptionEn = body.descriptionEn.trim().slice(0, 2000);
    if (typeof body.version === 'string' && body.version.trim()) safePatch.version = body.version.trim().slice(0, 60);
    if (typeof body.category === 'string' && body.category.trim()) safePatch.category = body.category.trim().slice(0, 80);
    if (typeof body.industry === 'string' && body.industry.trim()) safePatch.industry = body.industry.trim().slice(0, 80);
    if (typeof body.businessModel === 'string' && body.businessModel.trim()) safePatch.businessModel = body.businessModel.trim().slice(0, 80);
    if (typeof body.owner === 'string' && body.owner.trim()) safePatch.owner = body.owner.trim().slice(0, 80);
    if (Array.isArray(body.team)) safePatch.team = body.team.map((t) => String(t).trim()).filter(Boolean).slice(0, 30);
    if (body.status) safePatch.status = body.status;
    if (body.priority) safePatch.priority = body.priority;
    if (typeof body.progress === 'number' && Number.isFinite(body.progress)) {
      safePatch.progress = Math.min(100, Math.max(0, Math.round(body.progress)));
    }
    if (typeof body.budgetUsd === 'number' && Number.isFinite(body.budgetUsd)) {
      safePatch.budgetUsd = Math.max(0, Number(body.budgetUsd));
    }
    if (typeof body.operatingCostUsd === 'number' && Number.isFinite(body.operatingCostUsd)) {
      safePatch.operatingCostUsd = Math.max(0, Number(body.operatingCostUsd));
    }
    if (Array.isArray(body.services)) {
      safePatch.services = Array.from(new Set(body.services.map((s) => String(s).trim()).filter(Boolean)));
    }
    if (Array.isArray(body.techStack)) {
      safePatch.techStack = Array.from(new Set(body.techStack.map((s) => String(s).trim()).filter(Boolean))).slice(0, 30);
    }
    if (Array.isArray(body.tags)) {
      safePatch.tags = Array.from(new Set(body.tags.map((s) => String(s).trim()).filter(Boolean))).slice(0, 30);
    }
    if (typeof body.favorite === 'boolean') safePatch.favorite = body.favorite;
    if (Array.isArray(body.readiness)) safePatch.readiness = body.readiness;
    if (Array.isArray(body.customFields)) safePatch.customFields = body.customFields;
    if (body.classification) safePatch.classification = body.classification;
    if (typeof body.groupId === 'string') safePatch.groupId = body.groupId;

    const nextHistory = [...existing.lifecycleHistory];
    let previousStatus = existing.previousStatus;

    if (safePatch.status && safePatch.status !== existing.status) {
      if (safePatch.status === 'PAUSED') {
        previousStatus = existing.status;
      }
      nextHistory.push({
        from: existing.status,
        to: safePatch.status,
        at: now,
        by: actor,
        note: String(body.statusNote || `Chuyển trạng thái sang ${safePatch.status}`),
      });
    }

    const updated: Project = {
      ...existing,
      ...safePatch,
      id: existing.id,
      code: existing.code,
      isDeleted: existing.isDeleted,
      deletedAt: existing.deletedAt,
      previousStatus,
      lifecycleHistory: nextHistory,
      updatedAt: now,
    };

    // Keep projectServices join records synced when services list changes
    if (safePatch.services) {
      const sharedIds = new Set(['github', 'vercel', 'supabase', 'cloudflare', 'gemini', 'sentry', 'upstash', 'n8n']);
      const existingSet = new Set(store.projectServices.filter((ps) => ps.projectId === updated.id).map((ps) => ps.serviceId));
      for (const sid of safePatch.services) {
        if (!existingSet.has(sid)) {
          store.projectServices.push({
            id: `ps-${updated.id}-${sid}`,
            projectId: updated.id,
            serviceId: sid,
            isolation: sharedIds.has(sid) ? 'shared' : 'dedicated',
            status: sid === 'gemini' && store.adapterVerifications?.gemini?.state === 'CONNECTED' ? 'verified' : 'unconfigured',
            envKeysRequired: store.envVars.filter((e) => e.projectId === updated.id).map((e) => e.key),
            updatedAt: now,
          });
        }
      }
      // If Gemini removed/added, reflect gently without deleting external resources
      if (!updated.resources) updated.resources = createEmptyResourceConfig(actor);
    }

    syncLegacyFieldsFromResources(updated);
    store.projects[idx] = updated;
    clearProjectContextCache();
    appendAudit(store, {
      actor,
      role,
      action:
        safePatch.status && safePatch.status !== existing.status
          ? 'project.status_changed'
          : 'project.updated',
      resourceType: 'project',
      resourceId: updated.id,
      resourceName: `${updated.code} ${updated.name}`,
      detail:
        safePatch.status && safePatch.status !== existing.status
          ? `Chuyển vòng đời: ${existing.status} → ${safePatch.status}.`
          : 'Cập nhật hồ sơ Project 360.',
      severity: safePatch.status === 'PRODUCTION' ? 'warning' : 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(updated);
  });

  // --- V3.3.1 PROJECT 360 RESOURCE MAPPING ENGINE ---

  const getSystemAdapterSummary = () => {
    const all = listAllAdapterStatuses(store.adapterVerifications);
    const pick = (id: string) => {
      const a = all.find((x) => x.id === id);
      return a
        ? { id: a.id, name: a.name, state: a.state, lastVerifiedAt: a.lastVerifiedAt, model: a.model || null, lastError: a.lastError || null }
        : { id, name: id, state: 'NOT_CONFIGURED', lastVerifiedAt: null, model: null, lastError: null };
    };
    const runtime = buildRuntimeMetadata(storageAdapter);
    return {
      github: pick('github'),
      vercel: pick('vercel'),
      supabase: {
        ...pick('supabase'),
        connected: runtime.persistenceMode === 'supabase_postgres' && runtime.dbReady && runtime.dbHealthy,
        configuredRef: extractSupabaseRefFromEnvUrl(process.env.SUPABASE_URL),
      },
      gemini: {
        ...pick('gemini'),
        activeModelLabel: runtime.geminiModelLabel,
      },
    };
  };

  app.get('/api/projects/:id/resources', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    if (!project.resources) {
      ensureProjectResourceDefaults(store);
    }
    const repoLinks = store.projectRepositoryLinks.filter((l) => l.projectId === project.id);
    const deployments = store.deployments.filter((d) => d.projectId === project.id);
    const domains = store.domains.filter((d) => d.projectId === project.id);
    res.json({
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      resources: project.resources || createEmptyResourceConfig('read'),
      systemStatus: getSystemAdapterSummary(),
      linkedRecords: { repoLinks, deployments, domains },
    });
  });

  app.put('/api/projects/:id/resources', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền liên kết tài nguyên dự án.` });
      return;
    }
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    if (!project.resources) project.resources = createEmptyResourceConfig(actor);
    const now = new Date().toISOString();
    const body = (req.body || {}) as {
      github?: { repoFullName?: string; branch?: string; repositoryId?: string | null; source?: 'manual' | 'github_api' | 'owner_confirmed' };
      vercel?: { projectName?: string; vercelProjectId?: string | null; productionUrl?: string; domain?: string; source?: 'manual' | 'vercel_api' | 'owner_confirmed' };
      supabase?: { projectRef?: string; url?: string; source?: 'manual' | 'supabase_api' | 'owner_confirmed' };
      gemini?: { model?: string; enabled?: boolean; source?: 'server_env' | 'manual' | 'owner_confirmed' };
    };

    if (body.github) {
      const checkRepo = validateRepoFullName(String(body.github.repoFullName ?? ''));
      if (!checkRepo.ok) {
        res.status(400).json({ error: checkRepo.error });
        return;
      }
      const nextBranch = validateBranchName(String(body.github.branch || project.resources.github.branch || 'main'));
      const changed =
        checkRepo.normalized !== project.resources.github.repoFullName ||
        nextBranch !== project.resources.github.branch;
      const syncedRepo = checkRepo.normalized
        ? store.repositories.find((r) => r.fullName.toLowerCase() === checkRepo.normalized.toLowerCase())
        : null;
      project.resources.github = {
        ...project.resources.github,
        repoFullName: checkRepo.normalized,
        branch: nextBranch,
        repositoryId: body.github.repositoryId ?? syncedRepo?.id ?? null,
        status: !checkRepo.normalized ? 'unlinked' : changed ? 'linked_unverified' : project.resources.github.status,
        verifiedAt: !checkRepo.normalized || changed ? null : project.resources.github.verifiedAt,
        lastError: changed || !checkRepo.normalized ? null : project.resources.github.lastError,
        source: body.github.source || (syncedRepo ? 'github_api' : 'owner_confirmed'),
      };
      // Sync normalized projectRepositoryLinks safely (demote old primary to companion, never delete!)
      if (syncedRepo) {
        for (const l of store.projectRepositoryLinks) {
          if (l.projectId === project.id && l.repositoryId !== syncedRepo.id && l.role === 'primary') {
            l.role = 'companion';
            l.updatedAt = now;
            l.updatedBy = actor;
          }
        }
        const existingLink = store.projectRepositoryLinks.find(
          (l) => l.projectId === project.id && l.repositoryId === syncedRepo.id
        );
        if (existingLink) {
          existingLink.role = 'primary';
          existingLink.status = 'suggested';
          existingLink.updatedBy = actor;
          existingLink.updatedAt = now;
        } else {
          store.projectRepositoryLinks.unshift({
            id: makeId('prl'),
            projectId: project.id,
            repositoryId: syncedRepo.id,
            role: 'primary',
            confidence: 100,
            status: 'suggested',
            reason: `Owner liên kết trực tiếp từ Project 360 (${nextBranch}).`,
            updatedBy: actor,
            updatedAt: now,
          });
        }
      }
      if (checkRepo.normalized && !project.services.includes('github')) project.services.push('github');
    }

    if (body.vercel) {
      const checkName = validateVercelProjectName(String(body.vercel.projectName ?? ''));
      if (!checkName.ok) {
        res.status(400).json({ error: checkName.error });
        return;
      }
      const checkUrl = validateOptionalHttpsUrl(String(body.vercel.productionUrl ?? ''));
      if (!checkUrl.ok) {
        res.status(400).json({ error: checkUrl.error });
        return;
      }
      const domain = String(body.vercel.domain || '').trim() || extractDomainFromUrl(checkUrl.normalized);
      const changed =
        checkName.normalized !== project.resources.vercel.projectName ||
        checkUrl.normalized !== project.resources.vercel.productionUrl ||
        domain !== project.resources.vercel.domain;
      const hasAny = Boolean(checkName.normalized || checkUrl.normalized || domain);
      project.resources.vercel = {
        ...project.resources.vercel,
        projectName: checkName.normalized,
        vercelProjectId: body.vercel.vercelProjectId ?? project.resources.vercel.vercelProjectId ?? null,
        productionUrl: checkUrl.normalized,
        domain,
        status: !hasAny ? 'unlinked' : changed ? 'linked_unverified' : project.resources.vercel.status,
        verifiedAt: !hasAny || changed ? null : project.resources.vercel.verifiedAt,
        lastError: changed || !hasAny ? null : project.resources.vercel.lastError,
        source: body.vercel.source || 'owner_confirmed',
      };
      if (hasAny && !project.services.includes('vercel')) project.services.push('vercel');
    }

    if (body.supabase) {
      const checkRef = validateSupabaseProjectRef(String(body.supabase.projectRef ?? ''));
      if (!checkRef.ok) {
        res.status(400).json({ error: checkRef.error });
        return;
      }
      const urlVal = checkRef.normalized ? `https://${checkRef.normalized}.supabase.co` : null;
      const changed = checkRef.normalized !== project.resources.supabase.projectRef;
      project.resources.supabase = {
        ...project.resources.supabase,
        projectRef: checkRef.normalized,
        url: urlVal,
        status: !checkRef.normalized ? 'unlinked' : changed ? 'linked_unverified' : project.resources.supabase.status,
        verifiedAt: !checkRef.normalized || changed ? null : project.resources.supabase.verifiedAt,
        lastError: changed || !checkRef.normalized ? null : project.resources.supabase.lastError,
        source: body.supabase.source || 'owner_confirmed',
      };
      if (checkRef.normalized && !project.services.includes('supabase')) project.services.push('supabase');
    }

    if (body.gemini) {
      const enabled = body.gemini.enabled !== false;
      const model = String(body.gemini.model || '').trim().slice(0, 80);
      const changed = model !== project.resources.gemini.model || !enabled;
      project.resources.gemini = {
        ...project.resources.gemini,
        provider: 'gemini',
        model,
        status: !enabled ? 'unlinked' : changed ? 'linked_unverified' : project.resources.gemini.status,
        verifiedAt: !enabled || changed ? null : project.resources.gemini.verifiedAt,
        lastError: null,
        source: body.gemini.source || 'server_env',
      };
      if (enabled && !project.services.includes('gemini')) project.services.push('gemini');
    }

    project.resources.updatedAt = now;
    project.resources.updatedBy = actor;
    project.updatedAt = now;
    syncLegacyFieldsFromResources(project);
    clearProjectContextCache();

    appendAudit(store, {
      actor,
      role,
      action: 'project.resources_updated',
      resourceType: 'project',
      resourceId: project.id,
      resourceName: `${project.code} ${project.name}`,
      detail: `Cập nhật liên kết tài nguyên (GitHub=${project.resources.github.repoFullName || '—'}, Vercel=${project.resources.vercel.projectName || '—'}, Supabase=${project.resources.supabase.projectRef || '—'}, Gemini=${project.resources.gemini.status}). Chưa giả lập xác minh.`,
      severity: 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({
      project,
      resources: project.resources,
      systemStatus: getSystemAdapterSummary(),
    });
  });

  app.post('/api/projects/:id/resources/:kind/unlink', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền hủy liên kết tài nguyên.` });
      return;
    }
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const kind = String(req.params.kind || '').toLowerCase();
    if (!['github', 'vercel', 'supabase', 'gemini'].includes(kind)) {
      res.status(400).json({ error: 'Loại tài nguyên không hợp lệ.' });
      return;
    }
    if (!project.resources) project.resources = createEmptyResourceConfig(actor);
    const now = new Date().toISOString();
    const empty = createEmptyResourceConfig(actor);
    if (kind === 'github') {
      project.resources.github = empty.github;
      // Keep external repo intact; only mark local link rejected if unlinked
      for (const l of store.projectRepositoryLinks) {
        if (l.projectId === project.id && l.role === 'primary') {
          l.role = 'companion';
          l.status = 'rejected';
          l.updatedAt = now;
          l.updatedBy = actor;
        }
      }
    } else if (kind === 'vercel') {
      project.resources.vercel = empty.vercel;
    } else if (kind === 'supabase') {
      project.resources.supabase = empty.supabase;
    } else if (kind === 'gemini') {
      project.resources.gemini = empty.gemini;
    }
    project.resources.updatedAt = now;
    project.resources.updatedBy = actor;
    project.updatedAt = now;
    syncLegacyFieldsFromResources(project);
    clearProjectContextCache();

    appendAudit(store, {
      actor,
      role,
      action: `project.resource_unlinked_${kind}`,
      resourceType: 'project',
      resourceId: project.id,
      resourceName: `${project.code} ${project.name}`,
      detail: `Hủy liên kết nội bộ tài nguyên ${kind.toUpperCase()} — tài nguyên bên ngoài được giữ nguyên hoàn toàn.`,
      severity: 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ project, resources: project.resources, externalResourcesUntouched: true });
  });

  app.post('/api/projects/:id/resources/verify', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xác minh tài nguyên.` });
      return;
    }
    await syncStoreForRead();
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    if (!project.resources) ensureProjectResourceDefaults(store);
    const snapshot = structuredClone(project.resources || createEmptyResourceConfig(actor));
    const targets: string[] = Array.isArray(req.body?.targets) && req.body.targets.length
      ? req.body.targets.map((t: unknown) => String(t).toLowerCase())
      : ['github', 'vercel', 'supabase', 'gemini'];
    const forceFreshCi = req.body?.forceFreshCi === true;
    const now = new Date().toISOString();
    const results: Record<string, { ok: boolean; status: string; message: string; freshCi?: boolean }> = {};
    let vercel404Investigation: Awaited<ReturnType<typeof investigateVercel404ForProject>> | null = null;

    // 1. Verify GitHub repo & branch (independent of Vercel/DB; real API call, zero fake success)
    if (targets.includes('github') && snapshot.github.repoFullName) {
      const checkRepo = validateRepoFullName(snapshot.github.repoFullName);
      if (!checkRepo.ok || !checkRepo.normalized) {
        snapshot.github.status = 'error';
        snapshot.github.lastError = checkRepo.error || 'Repository không hợp lệ.';
        results.github = { ok: false, status: 'error', message: snapshot.github.lastError };
      } else {
        const ghToken = process.env.GITHUB_TOKEN?.trim() || '';
        const ghHeaders: Record<string, string> = {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'TIM-TECH-HUB/4.0.0',
          ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
        };
        try {
          const repoRes = await fetch(`https://api.github.com/repos/${checkRepo.normalized}`, {
            headers: ghHeaders,
            redirect: 'error',
            signal: AbortSignal.timeout(8_000),
          });
          if (!repoRes.ok) {
            throw new Error(`GitHub trả HTTP ${repoRes.status} cho ${checkRepo.normalized}.`);
          }
          const repoData = (await repoRes.json()) as { default_branch?: string; id?: number; full_name?: string; html_url?: string; private?: boolean; language?: string; description?: string; pushed_at?: string; updated_at?: string; owner?: { login?: string }; name?: string };
          const branch = snapshot.github.branch || repoData.default_branch || 'main';
          const commitRes = await fetch(
            `https://api.github.com/repos/${checkRepo.normalized}/commits/${encodeURIComponent(branch)}`,
            { headers: ghHeaders, redirect: 'error', signal: AbortSignal.timeout(8_000) }
          );
          let latestSha: string | null = null;
          if (commitRes.ok) {
            const commitJson = (await commitRes.json()) as { sha?: string };
            latestSha = commitJson.sha || null;
          }
          let ciStatus: 'success' | 'failure' | 'pending' | 'unknown' = 'unknown';
          try {
            const ciFilter = latestSha ? `head_sha=${encodeURIComponent(latestSha)}` : `branch=${encodeURIComponent(branch)}`;
            const ciUrl = `https://api.github.com/repos/${checkRepo.normalized}/actions/runs?${ciFilter}&per_page=1${forceFreshCi ? `&_ts=${Date.now()}` : ''}`;
            const ciHeaders: Record<string, string> = forceFreshCi
              ? { ...ghHeaders, 'Cache-Control': 'no-cache', Pragma: 'no-cache' }
              : ghHeaders;
            const runRes = await fetch(ciUrl, {
              headers: ciHeaders,
              redirect: 'error',
              signal: AbortSignal.timeout(6_000),
            });
            if (runRes.ok) {
              const runJson = (await runRes.json()) as { workflow_runs?: Array<{ status?: string; conclusion?: string | null }> };
              const latestRun = runJson.workflow_runs?.[0];
              if (latestRun) {
                ciStatus = latestRun.status !== 'completed'
                  ? 'pending'
                  : latestRun.conclusion === 'success'
                  ? 'success'
                  : latestRun.conclusion === 'failure'
                  ? 'failure'
                  : 'unknown';
              }
            }
          } catch {
            // Actions check optional
          }
          snapshot.github = {
            ...snapshot.github,
            repoFullName: repoData.full_name || checkRepo.normalized,
            githubRepoId: typeof repoData.id === 'number' ? repoData.id : snapshot.github.githubRepoId ?? null,
            branch,
            status: 'verified',
            verifiedAt: now,
            latestCommitSha: latestSha,
            ciStatus,
            lastError: null,
            source: 'github_api',
          };
          results.github = {
            ok: true,
            status: 'verified',
            freshCi: forceFreshCi,
            message: `Đã xác minh ${snapshot.github.repoFullName}@${branch}${latestSha ? ` (${latestSha.slice(0, 7)})` : ''}${forceFreshCi ? ` · CI mới: ${ciStatus}` : ''}.`,
          };
        } catch (err) {
          const msg = sanitizeResourceError(err);
          snapshot.github.status = 'error';
          snapshot.github.verifiedAt = null;
          snapshot.github.lastError = msg;
          results.github = { ok: false, status: 'error', message: msg };
        }
      }
    }

    // 2. Verify Vercel project (reuses buildVercelScopedUrl from commit 3bf65ff)
    if (targets.includes('vercel') && (snapshot.vercel.projectName || snapshot.vercel.productionUrl)) {
      const vcToken = process.env.VERCEL_TOKEN?.trim() || '';
      if (!vcToken) {
        snapshot.vercel.status = 'linked_unverified';
        snapshot.vercel.lastError = 'Chưa cấu hình VERCEL_TOKEN phía server nên chưa thể xác minh API trực tiếp.';
        results.vercel = { ok: false, status: 'linked_unverified', message: snapshot.vercel.lastError };
      } else if (!snapshot.vercel.projectName) {
        snapshot.vercel.status = 'linked_unverified';
        snapshot.vercel.lastError = 'Chưa nhập tên Vercel project để xác minh.';
        results.vercel = { ok: false, status: 'linked_unverified', message: snapshot.vercel.lastError };
      } else {
        try {
          const vcUrl = buildVercelScopedUrl(`/v9/projects/${encodeURIComponent(snapshot.vercel.projectName)}`);
          let vcRes = await fetch(vcUrl, {
            headers: { Authorization: `Bearer ${vcToken}` },
            redirect: 'error',
            signal: AbortSignal.timeout(8_000),
          });
          let vcJson: {
            id?: string;
            name?: string;
            teamId?: string | null;
            teamSlug?: string | null;
            targets?: { production?: { url?: string; readyState?: string } };
            latestDeployments?: Array<{ url?: string; readyState?: string; meta?: { githubCommitSha?: string } }>;
          } | null = null;
          let resolvedTeamId = process.env.VERCEL_TEAM_ID?.trim() || snapshot.vercel.teamId || null;
          let resolvedTeamSlug = process.env.VERCEL_TEAM_SLUG?.trim() || snapshot.vercel.teamSlug || null;
          if (vcRes.ok) {
            vcJson = (await vcRes.json()) as typeof vcJson;
          } else if (vcRes.status === 404) {
            // TH76: Never fail prematurely on hardcoded team — scan personal + ALL accessible teams!
            const universal = await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env });
            const matched = matchVercelProjectForRepo({
              inventory: universal.projects,
              repoFullName: snapshot.github.repoFullName || null,
              domain: snapshot.vercel.domain || null,
              projectNameHint: snapshot.vercel.projectName || project.name,
            });
            if (matched.project) {
              const ep = matched.project;
              vcJson = {
                id: ep.id,
                name: ep.name,
                teamId: ep.teamId,
                teamSlug: ep.teamSlug,
                targets: ep.productionUrl ? { production: { url: ep.productionUrl.replace(/^https?:\/\//, ''), readyState: ep.readyState || undefined } } : undefined,
              };
              resolvedTeamId = ep.teamId;
              resolvedTeamSlug = ep.teamSlug;
              snapshot.vercel.commitSha = ep.latestCommitSha || snapshot.vercel.commitSha || null;
              snapshot.vercel.diagnosis = 'ok';
            } else {
              vercel404Investigation = await investigateVercel404ForProject({
                project: { ...project, resources: snapshot },
                vercelToken: vcToken,
                env: process.env,
              });
              const diag = diagnoseVercelHttp404({
                projectName: snapshot.vercel.projectName,
                projectId: snapshot.vercel.vercelProjectId,
                teamId: snapshot.vercel.teamId,
                teamSlug: snapshot.vercel.teamSlug,
                configuredTeamId: process.env.VERCEL_TEAM_ID,
                configuredTeamSlug: process.env.VERCEL_TEAM_SLUG,
              });
              snapshot.vercel.diagnosis = diag.code === 'TEAM_MISMATCH' ? 'team_mismatch' : 'not_found_across_accessible_teams';
              throw new Error(`${diag.message} ${diag.remediation} (Đã quét ${universal.teamsChecked.length} phạm vi, ${universal.projects.length} projects.)`);
            }
          } else {
            throw new Error(`Vercel API trả HTTP ${vcRes.status} cho project "${snapshot.vercel.projectName}".`);
          }
          if (!vcJson) throw new Error('Không đọc được metadata Vercel project.');
          const prod = vcJson.targets?.production || vcJson.latestDeployments?.[0];
          const liveUrl = prod?.url ? `https://${prod.url}` : snapshot.vercel.productionUrl;
          const depState = prod?.readyState === 'READY' ? 'ready' : prod?.readyState === 'ERROR' ? 'error' : 'building';
          snapshot.vercel = {
            ...snapshot.vercel,
            vercelProjectId: vcJson.id || snapshot.vercel.vercelProjectId || null,
            projectName: vcJson.name || snapshot.vercel.projectName,
            teamId: resolvedTeamId,
            teamSlug: resolvedTeamSlug,
            productionUrl: snapshot.vercel.productionUrl || liveUrl,
            domain: snapshot.vercel.domain || extractDomainFromUrl(snapshot.vercel.productionUrl || liveUrl),
            status: 'verified',
            verifiedAt: now,
            lastDeploymentStatus: depState,
            lastError: null,
            source: 'vercel_api',
          };
          results.vercel = {
            ok: true,
            status: 'verified',
            message: `Đã xác minh Vercel project ${snapshot.vercel.projectName} (${depState}${resolvedTeamSlug ? ` · ${resolvedTeamSlug}` : ''}).`,
          };
        } catch (err) {
          const msg = sanitizeResourceError(err);
          snapshot.vercel.status = 'error';
          snapshot.vercel.verifiedAt = null;
          snapshot.vercel.lastError = msg;
          results.vercel = { ok: false, status: 'error', message: msg };
        }
      }
    }

    // 3. Verify Supabase project ref against real configured host + live health probe
    if (targets.includes('supabase') && snapshot.supabase.projectRef) {
      const configuredRef = extractSupabaseRefFromEnvUrl(process.env.SUPABASE_URL);
      if (!configuredRef || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
        snapshot.supabase.status = 'linked_unverified';
        snapshot.supabase.lastError = 'Chưa cấu hình biến kết nối Supabase trên server để xác minh live.';
        results.supabase = { ok: false, status: 'linked_unverified', message: snapshot.supabase.lastError };
      } else if (configuredRef !== snapshot.supabase.projectRef.toLowerCase()) {
        snapshot.supabase.status = 'error';
        snapshot.supabase.verifiedAt = null;
        snapshot.supabase.lastError = `Project Ref "${snapshot.supabase.projectRef}" không khớp máy chủ Supabase đang cấu hình (${configuredRef}).`;
        results.supabase = { ok: false, status: 'error', message: snapshot.supabase.lastError };
      } else {
        const probe = await storageAdapter.probeHealth(true);
        if (probe.healthy) {
          snapshot.supabase.status = 'verified';
          snapshot.supabase.verifiedAt = now;
          snapshot.supabase.lastError = null;
          snapshot.supabase.source = 'supabase_api';
          results.supabase = {
            ok: true,
            status: 'verified',
            message: `Đã xác minh Supabase project ${snapshot.supabase.projectRef} (DB healthy).`,
          };
        } else {
          snapshot.supabase.status = 'error';
          snapshot.supabase.verifiedAt = null;
          snapshot.supabase.lastError = probe.error || 'Supabase health probe thất bại.';
          results.supabase = { ok: false, status: 'error', message: snapshot.supabase.lastError };
        }
      }
    }

    // 4. Verify Gemini live via official V3.2.3 probeGeminiLive (zero retry, <=12s)
    if (targets.includes('gemini') && snapshot.gemini.status !== 'unlinked') {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        snapshot.gemini.status = 'linked_unverified';
        snapshot.gemini.lastError = 'Chưa cấu hình GEMINI_API_KEY phía server.';
        results.gemini = { ok: false, status: 'linked_unverified', message: snapshot.gemini.lastError };
      } else {
        try {
          const probe = await probeGeminiLive({ timeoutMs: GEMINI_PROBE_TIMEOUT_MS, baseUrl: options?.geminiBaseUrl });
          snapshot.gemini = {
            provider: 'gemini',
            model: probe.model,
            status: 'verified',
            verifiedAt: now,
            latencyMs: probe.latencyMs,
            lastError: null,
            source: 'server_env',
          };
          results.gemini = {
            ok: true,
            status: 'verified',
            message: `Đã xác minh Gemini (${probe.model}, ${probe.latencyMs}ms).`,
          };
        } catch (err) {
          const gwErr = normalizeGatewayError(err, 'Google Gemini', process.env.GEMINI_API_KEY);
          snapshot.gemini.status = 'error';
          snapshot.gemini.verifiedAt = null;
          snapshot.gemini.lastError = gwErr.message;
          results.gemini = { ok: false, status: 'error', message: gwErr.message };
        }
      }
    }

    snapshot.updatedAt = now;
    snapshot.updatedBy = actor;

    const persisted = await commitStorePatch(() => {
      const target = store.projects.find((p) => p.id === project.id);
      if (!target) return;
      target.resources = snapshot;
      target.updatedAt = now;
      syncLegacyFieldsFromResources(target);
      if (results.gemini) {
        const gmRec = recordAdapterProbeResult(
          'gemini',
          results.gemini.ok,
          results.gemini.ok ? undefined : results.gemini.message,
          results.gemini.ok ? 'CONNECTED' : 'ERROR',
          { model: snapshot.gemini.model || null, latencyMs: snapshot.gemini.latencyMs ?? null, source: 'live_probe' }
        );
        if (!store.adapterVerifications) store.adapterVerifications = {};
        store.adapterVerifications.gemini = gmRec;
      }
      if (results.github?.ok && snapshot.github.repoFullName) {
        maybeReclassifyFromLiveEvidence(target, 'live_api');
        const repoObj = store.repositories.find(
          (r) => r.fullName.toLowerCase() === snapshot.github.repoFullName.toLowerCase()
        );
        if (repoObj) {
          repoObj.latestCommitSha = snapshot.github.latestCommitSha || repoObj.latestCommitSha;
          repoObj.buildStatus = snapshot.github.ciStatus || repoObj.buildStatus;
          repoObj.syncedAt = now;
          const link = store.projectRepositoryLinks.find(
            (l) => l.projectId === target.id && l.repositoryId === repoObj.id
          );
          if (link) {
            link.status = 'verified';
            link.role = 'primary';
            link.updatedAt = now;
            link.updatedBy = actor;
          }
        }
      }
      target.resources.verificationMatrix = computeProjectVerificationMatrix(target);
      appendAudit(store, {
        actor,
        role,
        action: 'project.resources_verified',
        resourceType: 'project',
        resourceId: target.id,
        resourceName: `${target.code} ${target.name}`,
        detail: `${Object.entries(results).map(([k, v]) => `${k}:${v.status}`).join(' · ')}${forceFreshCi ? ' [freshCI]' : ''}`,
        severity: 'info',
      });
    });

    clearProjectContextCache();
    res.json({
      projectId: project.id,
      resources: snapshot,
      results,
      forceFreshCi,
      vercel404Investigation,
      persisted,
      systemStatus: getSystemAdapterSummary(),
    });
  });

  app.post('/api/projects/:id/resources/sync', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền đồng bộ dữ liệu dự án.` });
      return;
    }
    await syncStoreForRead();
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    if (!project.resources) ensureProjectResourceDefaults(store);
    const now = new Date().toISOString();
    const notes: string[] = [];

    const snap = structuredClone(project.resources!);
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const ghToken = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    let liveVercelDep: Record<string, unknown> | null = null;
    let liveVercelError: string | null = null;

    if (snap.vercel.projectName && vcToken) {
      try {
        const directUrl = buildVercelScopedUrl(`/v9/projects/${encodeURIComponent(snap.vercel.projectName)}`);
        const directRes = await fetch(directUrl, {
          headers: { Authorization: `Bearer ${vcToken}` },
          redirect: 'error',
          signal: AbortSignal.timeout(8_000),
        });
        if (directRes.ok) {
          liveVercelDep = (await directRes.json()) as Record<string, unknown>;
        } else if (directRes.status === 404) {
          // TH76/V3.4.2: Multi-team + personal fallback matching by repo → domain → projectName!
          const universal = await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env });
          const wantedName = snap.vercel.projectName.toLowerCase();
          const wantedId = (snap.vercel.vercelProjectId || '').toLowerCase();
          const repoMatched = matchVercelProjectForRepo({
            inventory: universal.projects,
            repoFullName: snap.github.repoFullName || null,
            domain: snap.vercel.domain || null,
            projectNameHint: snap.vercel.projectName || project.name,
          });
          const matchedEntry =
            repoMatched.project ||
            universal.projects.find(
              (p) =>
                p.name.toLowerCase() === wantedName ||
                (wantedId && p.id.toLowerCase() === wantedId)
            );
          if (matchedEntry) {
            liveVercelDep = {
              id: matchedEntry.id,
              name: matchedEntry.name,
              teamId: matchedEntry.teamId,
              teamSlug: matchedEntry.teamSlug,
              targets: matchedEntry.productionUrl
                ? { production: { id: matchedEntry.latestDeploymentId, url: matchedEntry.productionUrl.replace(/^https?:\/\//, ''), readyState: matchedEntry.readyState } }
                : undefined,
            };
            const viaReason = repoMatched.project ? ` (${repoMatched.reason})` : '';
            notes.push(`Đã quét ${universal.teamsChecked.length} phạm vi Vercel (${universal.projects.length} projects) và tìm thấy "${matchedEntry.name}" (${matchedEntry.scopeType === 'personal' ? 'Personal' : matchedEntry.teamSlug || matchedEntry.teamId})${viaReason}.`);
          } else {
            const legacyProjects = await fetchVercelTeamProjects(vcToken);
            const legacyMatched = legacyProjects.find(
              (p) =>
                String(p.name || '').toLowerCase() === wantedName ||
                (wantedId && String(p.id || '').toLowerCase() === wantedId)
            );
            if (legacyMatched) {
              liveVercelDep = legacyMatched;
              notes.push(`Đã làm mới inventory Vercel (${legacyProjects.length} projects) và tìm thấy "${String(legacyMatched.name)}".`);
            } else {
              liveVercelError = `Không tìm thấy Vercel project "${snap.vercel.projectName}" sau khi quét ${universal.teamsChecked.length} phạm vi (${universal.projects.length} projects). ${universal.diagnosis}`;
            }
          }
        } else if (directRes.status === 401 || directRes.status === 403) {
          liveVercelError = `Lỗi xác thực/quyền Vercel (HTTP ${directRes.status}) khi đọc team scope — không yêu cầu tạo lại Token nếu vẫn hợp lệ cho dự án khác.`;
        } else if (directRes.status === 429) {
          liveVercelError = 'Vercel API tạm giới hạn tốc độ (HTTP 429). Vui lòng thử lại sau ít phút.';
        } else {
          liveVercelError = `Vercel API trả HTTP ${directRes.status} khi đồng bộ "${snap.vercel.projectName}".`;
        }
      } catch (err) {
        liveVercelError = sanitizeResourceError(err);
      }
    }

    let liveGhPkg: { version?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> } | null = null;
    if (snap.github.repoFullName && ghToken) {
      try {
        const pkgRes = await fetch(
          `https://api.github.com/repos/${snap.github.repoFullName}/contents/package.json?ref=${encodeURIComponent(snap.github.branch || 'main')}`,
          {
            headers: {
              Authorization: `Bearer ${ghToken}`,
              Accept: 'application/vnd.github.raw+json',
              'User-Agent': 'TIM-TECH-HUB/4.0.0',
            },
            redirect: 'error',
            signal: AbortSignal.timeout(8_000),
          }
        );
        if (pkgRes.ok) {
          liveGhPkg = (await pkgRes.json()) as { version?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
        }
      } catch {
        // leave null; honest fallback below
      }
    }

    const persisted = await commitStorePatch(() => {
      const target = store.projects.find((p) => p.id === project.id);
      if (!target || !target.resources) return;
      const resCfg = target.resources;

      if (resCfg.github.repoFullName) {
        const repo = store.repositories.find(
          (r) => r.fullName.toLowerCase() === resCfg.github.repoFullName.toLowerCase()
        );
        if (repo) {
          resCfg.github.repositoryId = repo.id;
          resCfg.github.latestCommitSha = repo.latestCommitSha || resCfg.github.latestCommitSha;
          resCfg.github.ciStatus = repo.buildStatus || resCfg.github.ciStatus;
          notes.push(`Đã đồng bộ metadata GitHub từ ${repo.fullName}.`);
        } else {
          notes.push(`Chưa tìm thấy ${resCfg.github.repoFullName} trong danh sách GitHub đã đồng bộ.`);
        }
        if (liveGhPkg) {
          if (typeof liveGhPkg.version === 'string' && liveGhPkg.version.trim()) {
            resCfg.github.sourceVersion = liveGhPkg.version.trim();
            target.version = liveGhPkg.version.trim();
          }
          const detected = detectStackFromDependencies({
            ...(liveGhPkg.dependencies || {}),
            ...(liveGhPkg.devDependencies || {}),
          });
          if (detected.stack.length > 0) {
            resCfg.github.verifiedStack = detected.stack;
            target.techStack = detected.stack;
            notes.push(`Đã xác minh stack từ GitHub package.json: ${detected.stack.join(', ')}.`);
          }
        } else if (target.code.toUpperCase() === TIM001_CANONICAL_RESOURCES.code) {
          const ws = readWorkspacePackageEvidence();
          if (ws.sourceVersion) {
            resCfg.github.sourceVersion = ws.sourceVersion;
            target.version = ws.sourceVersion;
            notes.push(`Đã đồng bộ sourceVersion v${ws.sourceVersion} từ package.json workspace.`);
          }
          if (ws.detectedStack.length > 0) {
            resCfg.github.verifiedStack = ws.detectedStack;
            target.techStack = ws.detectedStack;
            notes.push(`Đã xác minh stack thực tế: ${ws.detectedStack.join(', ')}.`);
          }
        }
        resCfg.github.lastSyncedAt = now;
      }

      if (resCfg.vercel.projectName) {
        if (liveVercelDep) {
          const vcId = String(liveVercelDep.id || '');
          const vcName = String(liveVercelDep.name || resCfg.vercel.projectName);
          const vcTargets = liveVercelDep.targets as { production?: { id?: string; url?: string; readyState?: string } } | undefined;
          const latestDeps = Array.isArray(liveVercelDep.latestDeployments)
            ? (liveVercelDep.latestDeployments as Array<{ id?: string; url?: string; readyState?: string }>)
            : [];
          const prod = vcTargets?.production || latestDeps[0];
          const prodUrl = prod?.url ? `https://${prod.url}` : resCfg.vercel.productionUrl;
          const depStatus = prod?.readyState === 'READY' ? 'ready' : prod?.readyState === 'ERROR' ? 'error' : 'building';

          resCfg.vercel.vercelProjectId = vcId || resCfg.vercel.vercelProjectId;
          resCfg.vercel.projectName = vcName;
          resCfg.vercel.teamId = process.env.VERCEL_TEAM_ID?.trim() || TIM001_CANONICAL_RESOURCES.vercelTeamId;
          resCfg.vercel.deploymentVersion = prod?.id ? String(prod.id).slice(0, 12) : resCfg.vercel.deploymentVersion || null;
          resCfg.vercel.lastDeploymentStatus = depStatus;
          if (!resCfg.vercel.productionUrl && prodUrl) resCfg.vercel.productionUrl = prodUrl;
          if (!resCfg.vercel.domain && resCfg.vercel.productionUrl) resCfg.vercel.domain = extractDomainFromUrl(resCfg.vercel.productionUrl);
          resCfg.vercel.status = 'verified';
          resCfg.vercel.verifiedAt = now;
          resCfg.vercel.lastError = null;
          resCfg.vercel.source = 'vercel_api';
          resCfg.vercel.lastSyncedAt = now;

          const existingDep = store.deployments.find(
            (d) => d.vercelProjectName.toLowerCase() === vcName.toLowerCase()
          );
          if (existingDep) {
            existingDep.projectId = target.id;
            existingDep.vercelProjectId = vcId || existingDep.vercelProjectId;
            existingDep.deploymentUrl = prodUrl || existingDep.deploymentUrl;
            existingDep.status = depStatus;
            existingDep.deployedAt = now;
          } else {
            store.deployments.unshift({
              id: makeId('dep'),
              projectId: target.id,
              vercelProjectId: vcId || makeId('vc'),
              vercelProjectName: vcName,
              repositoryFullName: resCfg.github.repoFullName || '',
              deploymentUrl: prodUrl || '',
              status: depStatus,
              environment: 'production',
              envVarNames: [],
              source: 'vercel_api',
              deployedAt: now,
            });
          }
          notes.push(`Đã đồng bộ trực tiếp Vercel project "${vcName}" (${depStatus}).`);
        } else {
          const dep = store.deployments.find(
            (d) => d.vercelProjectName.toLowerCase() === resCfg.vercel.projectName.toLowerCase()
          );
          if (dep) {
            dep.projectId = target.id;
            resCfg.vercel.vercelProjectId = dep.vercelProjectId;
            resCfg.vercel.lastDeploymentStatus = dep.status === 'not_connected' ? 'unknown' : dep.status;
            if (!resCfg.vercel.productionUrl && dep.deploymentUrl) resCfg.vercel.productionUrl = dep.deploymentUrl;
            resCfg.vercel.lastSyncedAt = now;
            notes.push(`Đã gắn Vercel deployment ${dep.vercelProjectName} từ snapshot.`);
          } else if (liveVercelError) {
            notes.push(liveVercelError);
          } else {
            notes.push(`Chưa tìm thấy Vercel project ${resCfg.vercel.projectName} trong bản đồng bộ gần nhất.`);
          }
        }
      }

      if (store.adapterVerifications?.gemini?.state === 'CONNECTED') {
        resCfg.gemini.model = store.adapterVerifications.gemini.model || resCfg.gemini.model;
        notes.push(`Đã đồng bộ model Gemini hệ thống (${resCfg.gemini.model}).`);
      }

      resCfg.updatedAt = now;
      resCfg.updatedBy = actor;
      target.updatedAt = now;
      syncLegacyFieldsFromResources(target);
      syncProjectServicesFromResources(store, target, now);
      appendAudit(store, {
        actor,
        role,
        action: 'project.resources_synced',
        resourceType: 'project',
        resourceId: target.id,
        resourceName: `${target.code} ${target.name}`,
        detail: notes.join(' ') || 'Đã làm mới dữ liệu liên kết nội bộ.',
        severity: 'info',
      });
    });

    clearProjectContextCache();
    const updated = store.projects.find((p) => p.id === project.id);
    res.json({
      projectId: project.id,
      version: updated?.version,
      resources: updated?.resources,
      notes,
      persisted,
      systemStatus: getSystemAdapterSummary(),
    });
  });

  // Smart Auto Mapping (4 buckets + TH65 6-class labels + V3.4.1 canonical & candidate hints) — read-only preview
  app.get('/api/portfolio/smart-mappings', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const result = computeSmartAutoMappings(store);
    const enrichedCandidates = result.candidates.map((c) => {
      const topConfidence = c.options[0]?.confidence ?? 0;
      const classification6 = classifySmartMapping6({
        currentStatus: c.currentStatus,
        optionCount: c.options.length,
        topConfidence,
      });
      const proj = store.projects.find((p) => p.id === c.projectId);
      const code = (proj?.code || c.projectCode || '').toUpperCase();
      const candidateHint = KNOWN_ECOSYSTEM_REPO_CANDIDATES[code] || null;
      const candidateVercel = store.deployments
        .filter((d) => d.projectId === c.projectId || (candidateHint?.domainHint && d.deploymentUrl.includes(candidateHint.domainHint)))
        .slice(0, 5)
        .map((d) => ({
          id: d.vercelProjectId,
          name: d.vercelProjectName,
          teamId: proj?.resources?.vercel.teamId || null,
          productionUrl: d.deploymentUrl || null,
        }));
      return { ...c, classification6, candidateHint, candidateVercel };
    });
    res.json({
      ...result,
      candidates: enrichedCandidates,
      tim001Canonical: TIM001_CANONICAL_RESOURCES,
      tim005Canonical: TIM005_CANONICAL_RESOURCES,
      knownCandidates: KNOWN_ECOSYSTEM_REPO_CANDIDATES,
      generatedAt: new Date().toISOString(),
    });
  });

  // --- V3.4.2 TH76: UNIVERSAL VERCEL MULTI-TEAM DISCOVERY ---
  app.get('/api/inventory/vercel/discover', async (_req: Request, res: Response) => {
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const report = await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env });
    res.json(report);
  });

  // --- V3.4.1 TH86: GLOBAL RESOURCE INVENTORY & SERVICE ACCESS CHECK ---
  app.get('/api/inventory/global', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const vcReport = vcToken ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null) : null;
    const inventory = buildGlobalResourceInventory(store, vcReport?.projects || [], vcReport);
    res.json(inventory);
  });

  app.get('/api/services/access-check', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const vcReport = vcToken ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null) : null;
    const checks = buildServiceAccessMatrix({ store, vercelReport: vcReport, env: process.env });
    res.json({ checks, vercelReport: vcReport, checkedAt: new Date().toISOString() });
  });

  // --- V3.5.0 Shared Discovery Sync & Runtime Health Helpers ---
  const checkPublicRuntimeHealth = async (rawUrl?: string | null): Promise<import('./src/types.ts').ProjectRuntimeHealth> => {
    const urlStr = String(rawUrl || '').trim();
    if (!urlStr) return { status: 'unknown', url: null, checkedAt: new Date().toISOString(), note: 'Chưa có URL Production.' };
    const check = validatePublicHttpsTarget(urlStr);
    if (!check.ok) {
      return { status: 'unknown', url: urlStr, checkedAt: new Date().toISOString(), note: check.reason || 'URL không phải HTTPS công khai.' };
    }
    const t0 = Date.now();
    try {
      const r = await fetch(check.url.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(5_000),
      });
      const latencyMs = Date.now() - t0;
      const ok = r.status >= 200 && r.status < 400;
      return {
        status: ok ? 'healthy' : 'degraded',
        httpStatus: r.status,
        latencyMs,
        url: check.url.toString(),
        checkedAt: new Date().toISOString(),
        note: ok ? `HTTPS ${r.status} (${latencyMs}ms)` : `HTTPS ${r.status} — cần kiểm tra runtime.`,
      };
    } catch (err) {
      return {
        status: 'unreachable',
        httpStatus: null,
        latencyMs: Date.now() - t0,
        url: check.url.toString(),
        checkedAt: new Date().toISOString(),
        note: sanitizeResourceError(err),
      };
    }
  };

  const applyDiscoveryReportToProject = (
    target: Project,
    report: import('./src/types.ts').RepositoryDiscoveryReport,
    actorName: string,
    nowIso: string,
    options?: {
      syncProfileVersion?: boolean;
      onlySafeVercelAutoLink?: boolean;
      changeAction?: 'batch_apply' | 'discover_apply' | 'manual_link';
    }
  ) => {
    if (!target.resources) target.resources = createEmptyResourceConfig(actorName);
    const beforeSnap = snapshotMappingResources(target);
    const preserveGhVerified = target.resources.github.status === 'verified' && Boolean(target.resources.github.repoFullName);
    const preserveVcVerified = target.resources.vercel.status === 'verified' && Boolean(target.resources.vercel.projectName);
    const isSameRepo =
      !report.repoFullName ||
      !target.resources.github.repoFullName ||
      target.resources.github.repoFullName.toLowerCase() === report.repoFullName.toLowerCase();

    // V3.5.1 Safety Guard: Never overwrite an already-verified link (especially TIM001, TIM003, TIM005, TIM006, TIM009)
    if (!preserveGhVerified || isSameRepo) {
      target.resources.github.repoFullName = report.repoFullName || target.resources.github.repoFullName;
      target.resources.github.branch = report.branch || target.resources.github.branch || 'main';
      if (report.defaultBranch) target.resources.github.defaultBranch = report.defaultBranch;
      if (report.githubRepoId) target.resources.github.githubRepoId = report.githubRepoId;
      if (report.sourceVersion) target.resources.github.sourceVersion = report.sourceVersion;
      if (report.latestCommitSha) target.resources.github.latestCommitSha = report.latestCommitSha;
      if (report.ciStatus) target.resources.github.ciStatus = report.ciStatus;
      target.resources.github.lastSyncedAt = nowIso;
      if (report.evidenceLevel === 'live_api') {
        target.resources.github.status = 'verified';
        target.resources.github.verifiedAt = nowIso;
        target.resources.github.lastError = null;
        target.resources.github.source = 'github_api';
      }
      if (report.detectedStack.length > 0) {
        target.resources.github.verifiedStack = report.detectedStack;
        target.techStack = report.detectedStack;
      }
    }
    const primaryDb = report.databaseProviders[0];
    if (primaryDb && primaryDb.provider !== 'unknown') {
      target.resources.database = {
        provider: primaryDb.provider,
        status:
          target.resources.database?.status === 'RUNTIME_VERIFIED' || target.resources.database?.status === 'VERIFIED'
            ? target.resources.database.status
            : primaryDb.status,
        gcpProjectId: primaryDb.gcpProjectId || target.resources.database?.gcpProjectId || null,
        firestoreDatabaseId: primaryDb.firestoreDatabaseId || target.resources.database?.firestoreDatabaseId || null,
        firebaseAppId: primaryDb.firebaseAppId || target.resources.database?.firebaseAppId || null,
        supabaseProjectRef:
          primaryDb.provider === 'supabase_postgres'
            ? target.resources.supabase.projectRef || target.resources.database?.supabaseProjectRef || null
            : null,
        authMode: primaryDb.authMode || 'unknown',
        detectedFrom: report.configFilesDetected.slice(0, 12),
        note: primaryDb.evidence,
      };
    }
    const primaryAi = report.aiProviders[0];
    if (primaryAi) {
      target.resources.aiMode = primaryAi.mode;
      target.resources.gemini.mode = primaryAi.mode;
      target.resources.gemini.provider =
        primaryAi.provider === 'unknown' || primaryAi.provider === 'openai_compatible'
          ? primaryAi.provider === 'openai_compatible'
            ? 'openai'
            : 'none'
          : primaryAi.provider;
      target.resources.gemini.detectedInSource = primaryAi.mode === 'detected_in_source' || primaryAi.mode === 'project_own';
      if (primaryAi.mode === 'not_required' && target.code.toUpperCase() !== TIM001_CANONICAL_RESOURCES.code) {
        target.resources.gemini.status = 'unlinked';
        target.resources.gemini.model = '';
        target.resources.gemini.runtimeVerified = false;
      }
    }
    // V3.5.1: Persist read-only PayOS metadata (never enables live payments)
    const primaryPay = report.paymentProviders?.[0];
    if (primaryPay && primaryPay.provider !== 'unknown') {
      target.resources.payments = primaryPay;
    }
    const canAutoLinkVercel =
      !preserveVcVerified &&
      report.vercelMatch.status === 'matched' &&
      report.vercelMatch.project &&
      (options?.onlySafeVercelAutoLink === false || report.vercelMatch.autoLinkSafe !== false);
    if (canAutoLinkVercel && report.vercelMatch.project) {
      const vp = report.vercelMatch.project;
      target.resources.vercel = {
        ...target.resources.vercel,
        vercelProjectId: vp.id,
        projectName: vp.name,
        teamId: vp.teamId,
        teamSlug: vp.teamSlug,
        productionUrl: target.resources.vercel.productionUrl || vp.productionUrl || '',
        domain: target.resources.vercel.domain || vp.domains[0] || '',
        commitSha: vp.latestCommitSha || target.resources.vercel.commitSha || null,
        deploymentVersion: vp.latestDeploymentId ? vp.latestDeploymentId.slice(0, 12) : target.resources.vercel.deploymentVersion || null,
        lastDeploymentStatus:
          vp.readyState === 'READY'
            ? 'ready'
            : vp.readyState === 'BUILDING'
            ? 'building'
            : vp.readyState === 'ERROR'
            ? 'error'
            : target.resources.vercel.lastDeploymentStatus || 'unknown',
        lastSyncedAt: nowIso,
        source: 'vercel_api',
        status: target.resources.vercel.status === 'verified' ? 'verified' : 'linked_unverified',
      };
    }
    if (options?.syncProfileVersion !== false && report.sourceVersion) {
      syncProfileVersionFromSource(target, report.sourceVersion, {
        actor: actorName,
        evidenceVerified: report.evidenceLevel === 'live_api' || report.evidenceLevel === 'local_workspace',
        now: nowIso,
      });
    }
    const canonicalEntry = getCanonicalRegistryEntry(target.code);
    if (canonicalEntry) {
      target.resources.registryClass = canonicalEntry.registryClass;
      target.resources.platformPreference = canonicalEntry.platformPreference;
    }
    target.resources.versionStatus = computeVersionStatus(target);
    target.resources.suggestedLifecycle = suggestLifecycleStatus(target);
    target.resources.verificationMatrix = computeProjectVerificationMatrix(target, nowIso);
    target.resources.updatedAt = nowIso;
    target.resources.updatedBy = actorName;
    target.updatedAt = nowIso;
    syncLegacyFieldsFromResources(target);
    syncProjectServicesFromResources(store, target, nowIso);

    const afterSnap = snapshotMappingResources(target);
    recordMappingChangeLog(store, {
      projectId: target.id,
      projectCode: target.code,
      projectName: target.name,
      action: options?.changeAction || 'discover_apply',
      actor: actorName,
      reason: `Tự động cập nhật từ ${report.repoFullName}@${report.branch} (${report.evidenceLevel}).`,
      before: beforeSnap,
      after: afterSnap,
      at: nowIso,
    });
  };

  // --- V3.4.1 TH77: REPOSITORY-FIRST AUTO DISCOVERY ---
  app.post('/api/projects/:id/discover-from-repo', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy tự phát hiện từ GitHub.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const repoOverride = typeof req.body?.repoFullName === 'string' ? req.body.repoFullName.trim() : '';
    const repoFullName = repoOverride || project.resources?.github.repoFullName || project.repository || '';
    if (!repoFullName) {
      res.status(400).json({ error: 'Dự án chưa có repository GitHub để quét. Hãy chọn hoặc nhập repo trước.' });
      return;
    }
    const checkRepo = validateRepoFullName(repoFullName);
    if (!checkRepo.ok || !checkRepo.normalized) {
      res.status(400).json({ error: checkRepo.error || 'Tên repository không hợp lệ.' });
      return;
    }
    const ghToken = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const vcReport = vcToken ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null) : null;
    const branch = typeof req.body?.branch === 'string' && req.body.branch.trim()
      ? req.body.branch.trim()
      : project.resources?.github.branch || 'main';

    const report = await discoverProjectFromRepository({
      project,
      repoFullName: checkRepo.normalized,
      branch,
      githubToken: ghToken || undefined,
      vercelInventory: vcReport?.projects || [],
    });

    const apply = req.body?.apply === true;
    const syncProfile = req.body?.syncProfileVersion !== false;
    let persisted = false;
    let updatedProject: Project | null = null;
    if (apply) {
      const now = new Date().toISOString();
      persisted = await commitStorePatch(() => {
        const target = store.projects.find((p) => p.id === project.id);
        if (!target) return;
        applyDiscoveryReportToProject(target, report, actor, now, {
          syncProfileVersion: syncProfile,
          onlySafeVercelAutoLink: true,
        });
        updatedProject = target;
        appendAudit(store, {
          actor,
          role,
          action: 'project.discovered_from_repo',
          resourceType: 'project',
          resourceId: target.id,
          resourceName: `${target.code} ${target.name}`,
          detail: `Quét ${report.repoFullName}@${report.branch} (${report.evidenceLevel}) · vProfile=${target.version} · vSource=${report.sourceVersion || 'n/a'} · DB=${report.databaseProviders[0]?.provider || 'unknown'} · AI=${report.aiProviders[0]?.mode || 'unknown'} · Vercel=${report.vercelMatch.status} (${report.vercelMatch.matchRule || 'none'})`,
          severity: 'info',
        });
      });
      clearProjectContextCache();
    }

    res.json({
      report,
      applied: apply,
      persisted,
      project: updatedProject,
      resources: (updatedProject as Project | null)?.resources || project.resources,
    });
  });

  // --- V3.4.0 TH61–TH75 ONE-TIME SETUP, ONE-CLICK CONNECT, JOB ENGINE & TIM ECOSYSTEM CONNECT ---

  app.get('/api/ecosystem/setup-accounts', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const accounts = ensureEcosystemAccounts(store);
    res.json({ accounts, schemaVersion: SCHEMA_VERSION });
  });

  app.get('/api/ecosystem/adapters', (_req: Request, res: Response) => {
    res.json({ adapters: getUniversalServiceAdapters(), schemaVersion: SCHEMA_VERSION });
  });

  app.get('/api/ecosystem/apps', (_req: Request, res: Response) => {
    res.json({ apps: TIM_ECOSYSTEM_APPS, schemaVersion: SCHEMA_VERSION });
  });

  // --- V3.5.1: Canonical Project Registry (TIM001–TIM044) & Mapping Change Log / Rollback ---
  app.get('/api/portfolio/canonical-registry', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const items = CANONICAL_PROJECT_REGISTRY.map((entry) => {
      const project = store.projects.find((p) => p.code.toUpperCase() === entry.code.toUpperCase() && !p.isDeleted);
      const matrix = project ? computeProjectVerificationMatrix(project) : null;
      return {
        ...entry,
        projectId: project?.id || null,
        lifecycleStatus: project?.status || null,
        version: project?.version || null,
        currentRepo: project?.resources?.github.repoFullName || project?.repository || '',
        githubStatus: project?.resources?.github.status || 'unlinked',
        vercelProjectName: project?.resources?.vercel.projectName || '',
        vercelStatus: project?.resources?.vercel.status || 'unlinked',
        databaseProvider: project?.resources?.database?.provider || 'unknown',
        paymentProvider: project?.resources?.payments?.provider || 'unknown',
        verificationMatrix: matrix,
      };
    });
    const classCounts = items.reduce<Record<string, number>>((acc, item) => {
      acc[item.registryClass] = (acc[item.registryClass] || 0) + 1;
      return acc;
    }, {});
    res.json({
      schemaVersion: SCHEMA_VERSION,
      total: items.length,
      preservedVerifiedCodes: [...PRESERVED_VERIFIED_PROJECT_CODES],
      classCounts,
      candidateCount: items.filter((i) => Boolean(i.candidateRepo) && !i.preservedVerified).length,
      items,
      generatedAt: new Date().toISOString(),
    });
  });

  app.get('/api/mapping/changelog', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const projectId = typeof req.query?.projectId === 'string' ? req.query.projectId.trim() : '';
    const all = Array.isArray(store.mappingChangeLog) ? store.mappingChangeLog : [];
    const entries = projectId ? all.filter((e) => e.projectId === projectId) : all;
    res.json({
      schemaVersion: SCHEMA_VERSION,
      total: entries.length,
      entries,
    });
  });

  app.post('/api/mapping/changelog/:id/rollback', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền hoàn tác liên kết dự án.` });
      return;
    }
    await syncStoreForRead();
    const logId = String(req.params.id || '').trim();
    const now = new Date().toISOString();
    const box: { outcome: ReturnType<typeof applyMappingRollback> | null } = { outcome: null };
    const persisted = await commitStorePatch(() => {
      const result = applyMappingRollback(store, logId, actor, now);
      box.outcome = result;
      if (result.ok) {
        appendAudit(store, {
          actor,
          role,
          action: 'mapping.rolled_back',
          resourceType: 'project',
          resourceId: result.project.id,
          resourceName: `${result.project.code} ${result.project.name}`,
          detail: `Hoàn tác liên kết về trạng thái trước bản ghi ${logId} (repo=${result.originalEntry.before.repository || '(trống)'}, vercel=${result.originalEntry.before.vercelProjectName || '(trống)'}). Không xóa tài nguyên bên ngoài.`,
          severity: 'warning',
        });
      }
    });
    const finalOutcome = box.outcome;
    if (!finalOutcome) {
      res.status(500).json({ error: 'Không thể xử lý yêu cầu hoàn tác liên kết.' });
      return;
    }
    if (!finalOutcome.ok) {
      res.status(finalOutcome.status).json({ error: finalOutcome.error });
      return;
    }
    clearProjectContextCache();
    res.json({
      ok: true,
      persisted,
      externalResourcesUntouched: true,
      project: finalOutcome.project,
      rollbackEntry: finalOutcome.rollbackEntry,
      originalEntry: finalOutcome.originalEntry,
    });
  });

  // --- V3.5.2: Bulk Confirm Priority Repositories (Dry-run, Changelog, Undo, Preserves 5 Verified Links) ---
  app.post('/api/batch/confirm-candidates', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xác nhận hàng loạt repository.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const rawList = Array.isArray(req.body?.confirmations) ? req.body.confirmations : [];
    const dryRun = req.body?.dryRun === true;
    const now = new Date().toISOString();

    const planned: Array<{
      projectId: string;
      projectCode: string;
      repoFullName: string;
      action: 'will_link' | 'skip_verified' | 'skip_invalid' | 'skip_not_found' | 'skip_same';
      reason: string;
    }> = [];

    for (const item of rawList) {
      const pid = String(item?.projectId || '').trim();
      const repoInput = String(item?.repoFullName || '').trim();
      const project = store.projects.find((p) => p.id === pid && !p.isDeleted);
      if (!project) {
        planned.push({ projectId: pid, projectCode: pid, repoFullName: repoInput, action: 'skip_not_found', reason: 'Không tìm thấy dự án.' });
        continue;
      }
      const checked = validateRepoFullName(repoInput);
      if (!checked.ok || !checked.normalized) {
        planned.push({ projectId: project.id, projectCode: project.code, repoFullName: repoInput, action: 'skip_invalid', reason: checked.error || 'Repository không hợp lệ.' });
        continue;
      }
      const verifiedProtected =
        (isPreservedVerifiedProject(project.code) || project.resources?.github.status === 'verified') &&
        project.resources?.github.status === 'verified' &&
        Boolean(project.resources?.github.repoFullName);
      if (verifiedProtected) {
        planned.push({
          projectId: project.id,
          projectCode: project.code,
          repoFullName: checked.normalized,
          action: 'skip_verified',
          reason: `Bảo toàn liên kết đã xác minh (${project.resources?.github.repoFullName}).`,
        });
        continue;
      }
      if (project.resources?.github.repoFullName?.toLowerCase() === checked.normalized.toLowerCase()) {
        planned.push({
          projectId: project.id,
          projectCode: project.code,
          repoFullName: checked.normalized,
          action: 'skip_same',
          reason: 'Repository này đã được liên kết trước đó.',
        });
        continue;
      }
      planned.push({
        projectId: project.id,
        projectCode: project.code,
        repoFullName: checked.normalized,
        action: 'will_link',
        reason: `Sẽ liên kết ${checked.normalized} (linked_unverified, source=owner_confirmed) — chưa giả mạo VERIFIED.`,
      });
    }

    if (dryRun) {
      res.json({
        ok: true,
        dryRun: true,
        planned,
        willLinkCount: planned.filter((p) => p.action === 'will_link').length,
        skippedCount: planned.filter((p) => p.action !== 'will_link').length,
        appliedCount: 0,
        changelogEntries: [],
      });
      return;
    }

    const toApply = planned.filter((p) => p.action === 'will_link');
    const changelogIds: string[] = [];
    const persisted = await commitStorePatch(() => {
      for (const entry of toApply) {
        const target = store.projects.find((p) => p.id === entry.projectId && !p.isDeleted);
        if (!target) continue;
        if (!target.resources) target.resources = createEmptyResourceConfig(actor);
        const before = snapshotMappingResources(target);
        target.resources.github = {
          ...target.resources.github,
          repoFullName: entry.repoFullName,
          branch: target.resources.github.branch || 'main',
          repositoryId:
            store.repositories.find((r) => r.fullName.toLowerCase() === entry.repoFullName.toLowerCase())?.id || null,
          status: 'linked_unverified',
          verifiedAt: null,
          lastError: null,
          source: 'owner_confirmed',
        };
        target.resources.updatedAt = now;
        target.resources.updatedBy = actor;
        target.updatedAt = now;
        syncLegacyFieldsFromResources(target);
        target.resources.verificationMatrix = computeProjectVerificationMatrix(target);
        const after = snapshotMappingResources(target);
        const logEntry = recordMappingChangeLog(store, {
          projectId: target.id,
          projectCode: target.code,
          projectName: target.name,
          actor,
          action: 'bulk_confirm_candidate',
          before,
          after,
          reason: `Owner xác nhận hàng loạt repository ưu tiên ${entry.repoFullName} (chưa xác minh live API).`,
          at: now,
        });
        if (logEntry) changelogIds.push(logEntry.id);
      }
      if (toApply.length > 0) {
        appendAudit(store, {
          actor,
          role,
          action: 'batch.candidates_confirmed',
          resourceType: 'system',
          resourceId: makeId('bconf'),
          resourceName: `Xác nhận hàng loạt (${toApply.length} dự án)`,
          detail: toApply.map((t) => `${t.projectCode}→${t.repoFullName}`).join(', '),
          severity: 'info',
        });
      }
    });

    clearProjectContextCache();
    const changelogEntries = (store.mappingChangeLog || []).filter((e) => changelogIds.includes(e.id));
    res.json({
      ok: true,
      dryRun: false,
      persisted,
      planned,
      willLinkCount: toApply.length,
      appliedCount: toApply.length,
      skippedCount: planned.length - toApply.length,
      changelogEntries,
    });
  });

  // --- V3.5.2: Reverse Lookup GitHub Repo from Vercel Project (e.g. TIM014 pure-global-360) ---
  app.post('/api/projects/:id/reverse-lookup-vercel', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền truy ngược dự án Vercel.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const defaultHint = project.code.toUpperCase() === 'TIM014' ? 'pure-global-360' : '';
    const query = String(
      req.body?.vercelProjectNameOrId ||
      project.resources?.vercel.vercelProjectId ||
      project.resources?.vercel.projectName ||
      defaultHint
    ).trim();
    const dryRun = req.body?.dryRun === true;
    const apply = !dryRun && req.body?.apply === true;
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const ghToken = (process.env.GITHUB_TOKEN || '').trim();
    const vcReport = vcToken
      ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null)
      : null;

    const lookup = await reverseLookupRepoFromVercelProject({
      vercelProjectNameOrId: query,
      vercelInventory: vcReport?.projects || [],
      vercelToken: vcToken || undefined,
      teamId: project.resources?.vercel.teamId || process.env.VERCEL_TEAM_ID || null,
      teamSlug: project.resources?.vercel.teamSlug || process.env.VERCEL_TEAM_SLUG || null,
    });

    const cachedByName = lookup.repoFullName
      ? store.repositories.find((r) => r.fullName.toLowerCase() === lookup.repoFullName!.toLowerCase())
      : undefined;
    const cachedById = lookup.githubRepoId
      ? store.repositories.find((r) => r.githubRepoId === lookup.githubRepoId)
      : undefined;
    let idLookup: Awaited<ReturnType<typeof fetchGithubRepositoryById>> | null = null;
    if (lookup.githubRepoId && !cachedById && !cachedByName) {
      idLookup = await fetchGithubRepositoryById({
        githubRepoId: lookup.githubRepoId,
        githubToken: ghToken || undefined,
      });
    }

    const effectiveRepoFullName = idLookup?.repository?.fullName || cachedById?.fullName || cachedByName?.fullName || lookup.repoFullName;
    const effectiveGithubRepoId = idLookup?.repository?.githubRepoId ?? cachedById?.githubRepoId ?? cachedByName?.githubRepoId ?? lookup.githubRepoId ?? null;
    const discoveredCandidate: import('./src/types.ts').DiscoveredRepoCandidate | null = effectiveRepoFullName
      ? {
          repoFullName: effectiveRepoFullName,
          githubRepoId: effectiveGithubRepoId,
          defaultBranch: idLookup?.repository?.defaultBranch || cachedById?.defaultBranch || cachedByName?.defaultBranch || 'main',
          url: idLookup?.repository?.url || cachedById?.url || cachedByName?.url || `https://github.com/${effectiveRepoFullName}`,
          visibility: idLookup?.repository?.visibility || (cachedById?.visibility || cachedByName?.visibility) || 'unknown',
          vercelProjectId: lookup.vercelProject?.id || null,
          vercelProjectName: lookup.vercelProject?.name || (query || null),
          teamId: lookup.vercelProject?.teamId || null,
          teamSlug: lookup.vercelProject?.teamSlug || null,
          productionUrl: lookup.vercelProject?.productionUrl || null,
          source: idLookup?.found ? 'github_id_lookup' : lookup.source === 'prod_deploy_source' ? 'prod_deploy_source' : 'vercel_git_link',
          accessStatus: idLookup
            ? idLookup.accessStatus
            : cachedById || cachedByName
            ? 'cached'
            : 'unverified',
          evidence: idLookup?.evidence || lookup.evidence,
          discoveredAt: new Date().toISOString(),
        }
      : null;

    let cachedRepoAdded = false;
    let applied = false;
    let changelogEntry: import('./src/types.ts').MappingChangeLogEntry | null = null;

    const upsertRepoIntoCache = (now: string) => {
      if (!effectiveRepoFullName) return;
      const exists = store.repositories.some(
        (r) =>
          (effectiveGithubRepoId && r.githubRepoId === effectiveGithubRepoId) ||
          r.fullName.toLowerCase() === effectiveRepoFullName.toLowerCase()
      );
      if (exists) return;
      const meta = idLookup?.repository;
      const parts = effectiveRepoFullName.split('/');
      store.repositories.unshift({
        id: effectiveGithubRepoId ? `gh-${effectiveGithubRepoId}` : `gh-rev-${Date.now()}`,
        githubRepoId: effectiveGithubRepoId,
        name: meta?.name || parts[1] || effectiveRepoFullName,
        owner: meta?.owner || parts[0] || '',
        fullName: effectiveRepoFullName,
        url: meta?.url || `https://github.com/${effectiveRepoFullName}`,
        defaultBranch: meta?.defaultBranch || 'main',
        visibility: meta?.visibility || 'private',
        language: meta?.language || 'Unknown',
        description: meta?.description || `Phát hiện từ Vercel reverse lookup (${query}).`,
        latestCommitSha: '',
        pushedAt: meta?.pushedAt || null,
        updatedAt: meta?.updatedAt || now,
        readmeSnippet: '',
        workflowsCount: 0,
        buildStatus: 'unknown',
        source: idLookup?.found ? 'github_api' : 'manual_inventory',
        syncedAt: now,
      });
      cachedRepoAdded = true;
    };

    const resolveProjectWaitingCheckpoints = (targetId: string, note: string, now: string) => {
      for (const chk of store.automationCheckpoints || []) {
        if (chk.projectId === targetId && chk.status === 'waiting_owner') {
          chk.status = 'approved';
          chk.resolvedBy = actor;
          chk.resolvedAt = now;
          chk.resolutionNote = redactSecrets(note);
        }
      }
    };

    if (!dryRun && discoveredCandidate && !apply) {
      const now = new Date().toISOString();
      await commitStorePatch(() => {
        const target = store.projects.find((p) => p.id === project.id && !p.isDeleted);
        if (!target) return;
        if (!target.resources) target.resources = createEmptyResourceConfig(actor);
        target.resources.discoveredCandidate = discoveredCandidate;
        target.resources.updatedAt = now;
        target.resources.updatedBy = actor;
        if (idLookup?.found && idLookup.repository) {
          upsertRepoIntoCache(now);
        }
      });
    }

    if (apply && effectiveRepoFullName) {
      const verifiedProtected =
        (isPreservedVerifiedProject(project.code) || project.resources?.github.status === 'verified') &&
        project.resources?.github.status === 'verified' &&
        Boolean(project.resources?.github.repoFullName);
      if (!verifiedProtected) {
        const now = new Date().toISOString();
        const box: { entry: import('./src/types.ts').MappingChangeLogEntry | null } = { entry: null };
        await commitStorePatch(() => {
          const target = store.projects.find((p) => p.id === project.id && !p.isDeleted);
          if (!target) return;
          if (!target.resources) target.resources = createEmptyResourceConfig(actor);
          const before = snapshotMappingResources(target);
          upsertRepoIntoCache(now);
          target.resources.github = {
            ...target.resources.github,
            repoFullName: effectiveRepoFullName,
            githubRepoId: effectiveGithubRepoId ?? target.resources.github.githubRepoId ?? null,
            branch: idLookup?.repository?.defaultBranch || target.resources.github.branch || 'main',
            status: 'linked_unverified',
            verifiedAt: null,
            lastError: null,
            source: 'vercel_reverse_lookup',
          };
          if (lookup.vercelProject) {
            target.resources.vercel = {
              ...target.resources.vercel,
              vercelProjectId: lookup.vercelProject.id,
              projectName: lookup.vercelProject.name,
              teamId: lookup.vercelProject.teamId,
              teamSlug: lookup.vercelProject.teamSlug,
              productionUrl: target.resources.vercel.productionUrl || lookup.vercelProject.productionUrl || '',
              domain: target.resources.vercel.domain || extractDomainFromUrl(lookup.vercelProject.productionUrl || ''),
              status: target.resources.vercel.status === 'verified' ? 'verified' : 'linked_unverified',
            };
          }
          target.resources.discoveredCandidate = discoveredCandidate
            ? { ...discoveredCandidate, source: 'owner_confirmed' }
            : null;
          target.resources.ownerDecision = 'confirmed';
          target.resources.ownerDecisionAt = now;
          target.resources.ownerDecisionBy = actor;
          target.resources.ownerDecisionNote = `Owner xác nhận repository tìm được từ Vercel (${query}) → ${effectiveRepoFullName}.`;
          target.resources.updatedAt = now;
          target.resources.updatedBy = actor;
          target.updatedAt = now;
          syncLegacyFieldsFromResources(target);
          target.resources.verificationMatrix = computeProjectVerificationMatrix(target);
          const after = snapshotMappingResources(target);
          box.entry = recordMappingChangeLog(store, {
            projectId: target.id,
            projectCode: target.code,
            projectName: target.name,
            actor,
            action: 'vercel_reverse_lookup',
            before,
            after,
            reason: idLookup?.evidence || lookup.evidence,
            at: now,
          });
          resolveProjectWaitingCheckpoints(
            target.id,
            `Owner đã xác nhận repository ${effectiveRepoFullName} từ Vercel reverse lookup (${query}).`,
            now
          );
          appendAudit(store, {
            actor,
            role,
            action: 'project.vercel_reverse_lookup',
            resourceType: 'project',
            resourceId: target.id,
            resourceName: `${target.code} ${target.name}`,
            detail: `Truy ngược ${query} → ${effectiveRepoFullName} (${discoveredCandidate?.source || lookup.source}).`,
            severity: 'info',
          });
        });
        applied = true;
        changelogEntry = box.entry;
        clearProjectContextCache();
      }
    }

    res.json({
      ok: true,
      dryRun,
      projectId: project.id,
      projectCode: project.code,
      query,
      applied,
      cachedRepoAdded,
      discoveredCandidate,
      idLookup,
      changelogEntry,
      ...lookup,
      repoFullName: effectiveRepoFullName || lookup.repoFullName,
      githubRepoId: effectiveGithubRepoId ?? lookup.githubRepoId,
    });
  });

  // --- V3.5.2: Deep Vercel HTTP 404 Investigation (e.g. TIM005 NEXO ONE) ---
  app.post('/api/projects/:id/vercel/investigate-404', async (req: Request, res: Response) => {
    const { role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền điều tra lỗi Vercel 404.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const investigation = await investigateVercel404ForProject({
      project,
      vercelToken: (process.env.VERCEL_TOKEN || '').trim() || undefined,
      env: process.env,
    });
    res.json({
      ok: true,
      projectId: project.id,
      ...investigation,
    });
  });

  // --- V3.5.2 / V3.5.4: Owner Confirm/Clear Shared Platform Relation (e.g. TIM002 NEXO ERP <-> TIM004 NEXO VinaOffice Suite) ---
  app.post('/api/projects/:id/shared-platform', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền cập nhật quan hệ nền tảng dùng chung.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const dryRun = req.body?.dryRun === true;
    const partnerCodeRaw = req.body?.sharedPlatformWith;
    const confirmed = req.body?.confirmed !== false;
    const rawNote = String(req.body?.note || '').trim().slice(0, 300);
    if (containsPlaintextSecret(rawNote)) {
      res.status(400).json({ error: 'Bị chặn: Không nhập token hoặc bí mật vào ghi chú.' });
      return;
    }
    const note = redactSecrets(rawNote);
    const partnerCode = typeof partnerCodeRaw === 'string' && partnerCodeRaw.trim()
      ? partnerCodeRaw.trim().toUpperCase()
      : null;

    const partnerProject = partnerCode
      ? store.projects.find((p) => p.code.toUpperCase() === partnerCode && !p.isDeleted)
      : null;
    if (partnerCode && !partnerProject) {
      res.status(400).json({ error: `Không tìm thấy dự án đối tác "${partnerCode}".` });
      return;
    }
    if (dryRun) {
      res.json({
        ok: true,
        dryRun: true,
        persisted: false,
        project,
        sharedPlatformWith: partnerCode,
        sharedPlatformConfirmed: Boolean(partnerCode && confirmed),
        partnerRepo: partnerProject?.resources?.github.repoFullName || null,
        changelogEntry: null,
      });
      return;
    }

    const now = new Date().toISOString();
    const box: { entry: import('./src/types.ts').MappingChangeLogEntry | null } = { entry: null };
    const persisted = await commitStorePatch(() => {
      const target = store.projects.find((p) => p.id === project.id && !p.isDeleted);
      if (!target) return;
      if (!target.resources) target.resources = createEmptyResourceConfig(actor);
      const before = snapshotMappingResources(target);
      target.resources.sharedPlatformWith = partnerCode;
      target.resources.sharedPlatformConfirmed = Boolean(partnerCode && confirmed);
      target.resources.ownerDecision = partnerCode && confirmed ? 'shared_platform' : 'pending';
      target.resources.ownerDecisionAt = now;
      target.resources.ownerDecisionBy = actor;
      target.resources.ownerDecisionNote =
        note ||
        (partnerCode && confirmed
          ? `Owner xác nhận dùng chung nền tảng kỹ thuật với ${partnerCode} — không nhân bản deployment/database, không tự chọn repo lịch sử.`
          : 'Đã gỡ xác nhận nền tảng dùng chung.');
      target.resources.updatedAt = now;
      target.resources.updatedBy = actor;
      target.updatedAt = now;
      const after = snapshotMappingResources(target);
      box.entry = recordMappingChangeLog(store, {
        projectId: target.id,
        projectCode: target.code,
        projectName: target.name,
        actor,
        action: 'shared_platform_confirm',
        before,
        after,
        reason: target.resources.ownerDecisionNote,
        at: now,
      });
      if (partnerCode && confirmed) {
        for (const chk of store.automationCheckpoints || []) {
          if (chk.projectId === target.id && chk.status === 'waiting_owner') {
            chk.status = 'approved';
            chk.resolvedBy = actor;
            chk.resolvedAt = now;
            chk.resolutionNote = target.resources.ownerDecisionNote;
          }
        }
      }
      appendAudit(store, {
        actor,
        role,
        action: 'project.shared_platform_updated',
        resourceType: 'project',
        resourceId: target.id,
        resourceName: `${target.code} ${target.name}`,
        detail: partnerCode
          ? `Xác nhận dùng chung nền tảng với ${partnerCode} (confirmed=${confirmed}). Không xóa/gộp hồ sơ, không tự chọn repository lịch sử.`
          : 'Đã gỡ quan hệ nền tảng dùng chung.',
        severity: 'info',
      });
    });
    clearProjectContextCache();
    const updated = store.projects.find((p) => p.id === project.id);
    res.json({
      ok: true,
      dryRun: false,
      persisted,
      project: updated,
      sharedPlatformWith: updated?.resources?.sharedPlatformWith ?? null,
      sharedPlatformConfirmed: Boolean(updated?.resources?.sharedPlatformConfirmed),
      partnerRepo: partnerProject?.resources?.github.repoFullName || null,
      changelogEntry: box.entry,
    });
  });

  // --- V3.5.4 Final Hotfix: Explicit Owner Confirmation of Exact Vercel Project (e.g. TIM014 PureOils) ---
  app.post('/api/projects/:id/vercel/confirm', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xác nhận Vercel project.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const dryRun = req.body?.dryRun === true;
    const rawProjectId = String(req.body?.vercelProjectId || '').trim();
    const rawProjectName = String(req.body?.projectName || '').trim();
    const rawTeamId = req.body?.teamId ? String(req.body.teamId).trim() : null;
    const rawTeamSlug = req.body?.teamSlug ? String(req.body.teamSlug).trim() : null;
    const rawProdUrl = req.body?.productionUrl ? String(req.body.productionUrl).trim() : '';
    const rawDomain = req.body?.domain ? String(req.body.domain).trim() : '';
    const rawNote = String(req.body?.note || '').trim().slice(0, 300);

    if (!rawProjectId && !rawProjectName) {
      res.status(400).json({ error: 'Cần cung cấp vercelProjectId hoặc projectName chính xác để xác nhận.' });
      return;
    }
    if (rawProjectName) {
      const vcCheck = validateVercelProjectName(rawProjectName);
      if (!vcCheck.ok) {
        res.status(400).json({ error: vcCheck.error });
        return;
      }
    }
    if (rawProdUrl) {
      const urlCheck = validateOptionalHttpsUrl(rawProdUrl);
      if (!urlCheck.ok) {
        res.status(400).json({ error: urlCheck.error });
        return;
      }
    }
    if (containsPlaintextSecret(rawNote)) {
      res.status(400).json({ error: 'Bị chặn: Không nhập token hoặc bí mật vào ghi chú.' });
      return;
    }
    const cleanDomain = rawDomain || (rawProdUrl ? extractDomainFromUrl(rawProdUrl) : '');
    const note = redactSecrets(
      rawNote ||
        `Owner xác nhận Vercel project ${rawProjectName || rawProjectId}${rawProjectId ? ` (${rawProjectId})` : ''}${cleanDomain ? ` · ${cleanDomain}` : ''}.`
    );

    if (dryRun) {
      res.json({
        ok: true,
        dryRun: true,
        persisted: false,
        project,
        vercelProjectId: rawProjectId || project.resources?.vercel.vercelProjectId || null,
        projectName: rawProjectName || project.resources?.vercel.projectName || '',
        teamId: rawTeamId,
        teamSlug: rawTeamSlug,
        productionUrl: rawProdUrl || null,
        domain: cleanDomain || null,
        evidence: `[Dry-run] Sẽ liên kết Vercel project ${rawProjectName || rawProjectId}${cleanDomain ? ` (${cleanDomain})` : ''} cho ${project.code} (chưa ghi dữ liệu).`,
        changelogEntry: null,
      });
      return;
    }

    const now = new Date().toISOString();
    const box: { entry: import('./src/types.ts').MappingChangeLogEntry | null; resolvedCheckpoints: number } = {
      entry: null,
      resolvedCheckpoints: 0,
    };
    const persisted = await commitStorePatch(() => {
      const target = store.projects.find((p) => p.id === project.id && !p.isDeleted);
      if (!target) return;
      if (!target.resources) target.resources = createEmptyResourceConfig(actor);
      const before = snapshotMappingResources(target);
      const vc = target.resources.vercel;
      if (rawProjectId) vc.vercelProjectId = rawProjectId;
      if (rawProjectName) vc.projectName = rawProjectName;
      if (rawTeamId) vc.teamId = rawTeamId;
      if (rawTeamSlug) vc.teamSlug = rawTeamSlug;
      if (rawProdUrl) vc.productionUrl = rawProdUrl;
      if (cleanDomain) vc.domain = cleanDomain;
      vc.source = 'owner_confirmed';
      vc.status = target.resources.github.status === 'verified' ? 'verified' : 'linked_unverified';
      vc.diagnosis = 'ok';
      vc.lastError = null;
      vc.verifiedAt = now;
      target.resources.updatedAt = now;
      target.resources.updatedBy = actor;
      target.updatedAt = now;
      const sharedPartner = resolveSharedPlatformPartner(store.projects, target);
      target.resources.verificationMatrix = computeProjectVerificationMatrix(target, now, {
        partnerProject: sharedPartner?.partner || null,
      });
      syncLegacyFieldsFromResources(target);
      syncProjectServicesFromResources(store, target, now);
      const after = snapshotMappingResources(target);
      box.entry = recordMappingChangeLog(store, {
        projectId: target.id,
        projectCode: target.code,
        projectName: target.name,
        actor,
        action: 'vercel_project_confirm',
        before,
        after,
        reason: note,
        at: now,
      });
      for (const chk of store.automationCheckpoints || []) {
        if (chk.projectId === target.id && chk.provider === 'vercel' && chk.status === 'waiting_owner') {
          chk.status = 'approved';
          chk.resolvedBy = actor;
          chk.resolvedAt = now;
          chk.resolutionNote = note;
          box.resolvedCheckpoints += 1;
        }
      }
      appendAudit(store, {
        actor,
        role,
        action: 'project.vercel_confirmed',
        resourceType: 'project',
        resourceId: target.id,
        resourceName: `${target.code} ${target.name}`,
        detail: note,
        severity: 'info',
      });
    });
    clearProjectContextCache();
    const updated = store.projects.find((p) => p.id === project.id);
    res.json({
      ok: true,
      dryRun: false,
      persisted,
      project: updated,
      vercelProjectId: updated?.resources?.vercel.vercelProjectId || null,
      projectName: updated?.resources?.vercel.projectName || '',
      teamId: updated?.resources?.vercel.teamId || null,
      teamSlug: updated?.resources?.vercel.teamSlug || null,
      productionUrl: updated?.resources?.vercel.productionUrl || null,
      domain: updated?.resources?.vercel.domain || null,
      resolvedCheckpoints: box.resolvedCheckpoints,
      evidence: `Đã xác nhận Vercel project ${updated?.resources?.vercel.projectName || rawProjectId} cho ${project.code}.`,
      changelogEntry: box.entry,
    });
  });

  // --- V3.5.3 / V3.5.4: Unified Inventory Candidate Resolver (supports Vercel reverse lookup & GitHub ID!) ---
  app.post('/api/projects/:id/resolve-candidate', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền rà soát ứng viên repository.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const dryRun = req.body?.dryRun === true;
    const code = project.code.toUpperCase();
    const canonicalEntry = getCanonicalRegistryEntry(code);
    const vcProjectHint =
      (code === 'TIM014' ? 'pure-global-360' : '') ||
      project.resources?.vercel.projectName ||
      project.resources?.vercel.vercelProjectId ||
      null;
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const ghToken = (process.env.GITHUB_TOKEN || '').trim();
    const vcReport = vcToken
      ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null)
      : null;

    let discoveredCandidate = project.resources?.discoveredCandidate || null;
    if (!discoveredCandidate && vcProjectHint && (vcReport?.projects.length || vcToken)) {
      const lookup = await reverseLookupRepoFromVercelProject({
        vercelProjectNameOrId: vcProjectHint,
        vercelInventory: vcReport?.projects || [],
        vercelToken: vcToken || undefined,
        teamId: project.resources?.vercel.teamId || process.env.VERCEL_TEAM_ID || null,
        teamSlug: project.resources?.vercel.teamSlug || process.env.VERCEL_TEAM_SLUG || null,
      });
      if (lookup.repoFullName) {
        const cached = store.repositories.find(
          (r) =>
            (lookup.githubRepoId && r.githubRepoId === lookup.githubRepoId) ||
            r.fullName.toLowerCase() === lookup.repoFullName!.toLowerCase()
        );
        let idLookup: Awaited<ReturnType<typeof fetchGithubRepositoryById>> | null = null;
        if (lookup.githubRepoId && !cached) {
          idLookup = await fetchGithubRepositoryById({
            githubRepoId: lookup.githubRepoId,
            githubToken: ghToken || undefined,
          });
        }
        discoveredCandidate = {
          repoFullName: idLookup?.repository?.fullName || cached?.fullName || lookup.repoFullName,
          githubRepoId: idLookup?.repository?.githubRepoId ?? cached?.githubRepoId ?? lookup.githubRepoId ?? null,
          defaultBranch: idLookup?.repository?.defaultBranch || cached?.defaultBranch || 'main',
          url: idLookup?.repository?.url || cached?.url || `https://github.com/${lookup.repoFullName}`,
          visibility: idLookup?.repository?.visibility || cached?.visibility || 'unknown',
          vercelProjectId: lookup.vercelProject?.id || null,
          vercelProjectName: lookup.vercelProject?.name || vcProjectHint,
          teamId: lookup.vercelProject?.teamId || null,
          teamSlug: lookup.vercelProject?.teamSlug || null,
          productionUrl: lookup.vercelProject?.productionUrl || null,
          source: idLookup?.found ? 'github_id_lookup' : lookup.source === 'prod_deploy_source' ? 'prod_deploy_source' : 'vercel_git_link',
          accessStatus: idLookup ? idLookup.accessStatus : cached ? 'cached' : 'unverified',
          evidence: idLookup?.evidence || lookup.evidence,
          discoveredAt: new Date().toISOString(),
        };
      }
    }

    const resolution = resolveCandidateFromInventory({
      projectCode: project.code,
      projectName: project.name,
      repositories: store.repositories,
      vercelInventory: vcReport?.projects || [],
      vercelProjectHint: vcProjectHint,
      preferredCandidateRepo: canonicalEntry?.candidateRepo || KNOWN_ECOSYSTEM_REPO_CANDIDATES[code]?.repoCandidate || null,
      discoveredRepoFullName: discoveredCandidate?.repoFullName || null,
      discoveredGithubRepoId: discoveredCandidate?.githubRepoId ?? null,
    });

    let checkpointId: string | null = null;
    if (!dryRun && (discoveredCandidate || resolution.status !== 'FOUND_SINGLE' || req.body?.createCheckpoint !== false)) {
      await commitStorePatch(() => {
        const target = store.projects.find((p) => p.id === project.id && !p.isDeleted);
        if (target && discoveredCandidate && !target.resources?.discoveredCandidate) {
          if (!target.resources) target.resources = createEmptyResourceConfig(actor);
          target.resources.discoveredCandidate = discoveredCandidate;
          target.resources.updatedAt = new Date().toISOString();
          target.resources.updatedBy = actor;
        }
        if (resolution.status !== 'FOUND_SINGLE' || req.body?.createCheckpoint !== false) {
          const chk = upsertUniqueCheckpoint(
            store,
            createHumanCheckpoint({
              jobId: null,
              projectId: project.id,
              provider: 'github',
              reason: 'oauth_consent',
              title: `Xác nhận repository cho ${project.code} (${project.name})`,
              instructions: resolution.checkpointInstruction || resolution.evidence,
            })
          );
          checkpointId = chk.checkpoint.id;
        }
      });
    }
    res.json({
      ok: true,
      dryRun,
      projectId: project.id,
      projectCode: project.code,
      checkpointId,
      discoveredCandidate,
      ...resolution,
    });
  });

  // --- V3.5.4: Searchable & Paginated GitHub Repository Inventory ---
  app.get('/api/inventory/github/repositories', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const rawQ = String(req.query.q || '').trim().toLowerCase();
    const numericIdMatch = rawQ.replace(/^#/, '');
    const numericQuery = /^\d+$/.test(numericIdMatch) ? Number(numericIdMatch) : null;
    const pageSize = Math.max(1, Math.min(200, Number(req.query.pageSize) || 50));
    const page = Math.max(1, Number(req.query.page) || 1);

    const filtered = store.repositories.filter((r) => {
      if (!rawQ) return true;
      if (numericQuery !== null && r.githubRepoId === numericQuery) return true;
      return (
        r.fullName.toLowerCase().includes(rawQ) ||
        r.name.toLowerCase().includes(rawQ) ||
        r.url.toLowerCase().includes(rawQ) ||
        (r.description || '').toLowerCase().includes(rawQ) ||
        String(r.githubRepoId || '').includes(rawQ)
      );
    });
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      q: String(req.query.q || '').trim(),
      page: safePage,
      pageSize,
      total,
      totalPages,
      hasMore: safePage < totalPages,
      totalInventory: store.repositories.length,
      items,
    });
  });

  // --- V3.5.4: Direct GitHub Lookup by Numeric ID (handles repos missing from inventory cache) ---
  app.post('/api/inventory/github/lookup-by-id', async (req: Request, res: Response) => {
    const { role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền truy vấn repository theo GitHub ID.` });
      return;
    }
    await syncStoreForRead();
    const githubRepoId = Number(String(req.body?.githubRepoId || '').replace(/^#/, '').trim());
    const dryRun = req.body?.dryRun === true;
    const addToCache = !dryRun && req.body?.addToCache === true;
    if (!Number.isInteger(githubRepoId) || githubRepoId <= 0) {
      res.status(400).json({ error: 'GitHub repository ID phải là số nguyên dương.' });
      return;
    }

    const cached = store.repositories.find((r) => r.githubRepoId === githubRepoId) || null;
    const ghToken = (process.env.GITHUB_TOKEN || '').trim();
    const lookup = await fetchGithubRepositoryById({
      githubRepoId,
      githubToken: ghToken || undefined,
    });

    let addedToCache = false;
    if (addToCache && lookup.found && lookup.repository && !cached) {
      const repo = lookup.repository;
      await commitStorePatch(() => {
        if (store.repositories.some((r) => r.githubRepoId === repo.githubRepoId || r.fullName.toLowerCase() === repo.fullName.toLowerCase())) {
          return;
        }
        store.repositories.unshift({
          id: `gh-${repo.githubRepoId}`,
          githubRepoId: repo.githubRepoId,
          name: repo.name,
          owner: repo.owner,
          fullName: repo.fullName,
          url: repo.url,
          defaultBranch: repo.defaultBranch,
          visibility: repo.visibility,
          language: repo.language,
          description: repo.description,
          latestCommitSha: '',
          pushedAt: repo.pushedAt,
          updatedAt: repo.updatedAt,
          readmeSnippet: '',
          workflowsCount: 0,
          buildStatus: 'unknown',
          source: 'github_api',
          syncedAt: new Date().toISOString(),
        });
        addedToCache = true;
      });
    }

    res.json({
      ok: true,
      dryRun,
      githubRepoId,
      cached,
      addedToCache,
      ...lookup,
    });
  });

  // --- V3.5.4: Unified Owner Decision Endpoint (confirm / defer / no_source / pending / shared_platform) ---
  app.post('/api/projects/:id/owner-decision', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền ghi nhận quyết định của Owner.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const decision = String(req.body?.decision || '').trim() as import('./src/types.ts').OwnerDecisionKind;
    const allowed: import('./src/types.ts').OwnerDecisionKind[] = ['confirmed', 'deferred', 'no_source', 'pending', 'shared_platform'];
    if (!allowed.includes(decision)) {
      res.status(400).json({ error: `Quyết định không hợp lệ. Chỉ chấp nhận: ${allowed.join(', ')}.` });
      return;
    }
    const dryRun = req.body?.dryRun === true;
    const rawNote = String(req.body?.note || '').trim().slice(0, 400);
    if (containsPlaintextSecret(rawNote)) {
      res.status(400).json({ error: 'Bị chặn: Không nhập token, OTP hoặc mật khẩu vào ghi chú quyết định.' });
      return;
    }
    const note = redactSecrets(rawNote);
    const repoFullName = String(req.body?.repoFullName || '').trim();
    const githubRepoIdRaw = req.body?.githubRepoId;
    const githubRepoId = Number.isInteger(Number(githubRepoIdRaw)) && Number(githubRepoIdRaw) > 0 ? Number(githubRepoIdRaw) : null;
    const sharedWithRaw = String(req.body?.sharedPlatformWith || '').trim().toUpperCase();

    if (decision === 'shared_platform' && sharedWithRaw) {
      if (!store.projects.some((p) => p.code.toUpperCase() === sharedWithRaw && !p.isDeleted)) {
        res.status(400).json({ error: `Không tìm thấy dự án đối tác "${sharedWithRaw}".` });
        return;
      }
    }

    if (dryRun) {
      res.json({
        ok: true,
        dryRun: true,
        persisted: false,
        projectId: project.id,
        projectCode: project.code,
        decision,
        note,
        repoFullName: repoFullName || null,
        sharedPlatformWith: sharedWithRaw || null,
        externalResourcesUntouched: true,
      });
      return;
    }

    const verifiedProtected =
      (isPreservedVerifiedProject(project.code) || project.resources?.github.status === 'verified') &&
      project.resources?.github.status === 'verified' &&
      Boolean(project.resources?.github.repoFullName);

    const now = new Date().toISOString();
    const box: { entry: import('./src/types.ts').MappingChangeLogEntry | null; resolvedCheckpoints: number } = {
      entry: null,
      resolvedCheckpoints: 0,
    };

    const persisted = await commitStorePatch(() => {
      const target = store.projects.find((p) => p.id === project.id && !p.isDeleted);
      if (!target) return;
      if (!target.resources) target.resources = createEmptyResourceConfig(actor);
      const before = snapshotMappingResources(target);

      target.resources.ownerDecision = decision;
      target.resources.ownerDecisionAt = now;
      target.resources.ownerDecisionBy = actor;
      target.resources.ownerDecisionNote =
        note ||
        (decision === 'deferred'
          ? 'Owner tạm hoãn thiết lập — giữ nguyên toàn bộ tài nguyên hiện hữu.'
          : decision === 'no_source'
          ? 'Owner đánh dấu tạm chưa có mã nguồn.'
          : decision === 'shared_platform'
          ? `Owner xác nhận dùng chung nền tảng với ${sharedWithRaw || target.resources.sharedPlatformWith || 'dự án khác'}.`
          : decision === 'pending'
          ? 'Owner mở lại yêu cầu xử lý.'
          : 'Owner đã xác nhận liên kết.');

      if (decision === 'confirmed' && repoFullName && !verifiedProtected) {
        target.resources.github = {
          ...target.resources.github,
          repoFullName,
          githubRepoId: githubRepoId ?? target.resources.github.githubRepoId ?? null,
          branch: target.resources.github.branch || 'main',
          status: 'linked_unverified',
          verifiedAt: null,
          lastError: null,
          source: 'manual',
        };
        if (target.resources.discoveredCandidate?.repoFullName.toLowerCase() === repoFullName.toLowerCase()) {
          target.resources.discoveredCandidate = {
            ...target.resources.discoveredCandidate,
            source: 'owner_confirmed',
          };
        }
        syncLegacyFieldsFromResources(target);
      } else if (decision === 'shared_platform' && sharedWithRaw) {
        target.resources.sharedPlatformWith = sharedWithRaw;
        target.resources.sharedPlatformConfirmed = true;
      } else if (decision === 'no_source') {
        target.resources.registryClass = 'no_source';
      }
      // NOTE: decision === 'deferred' NEVER touches existing github/vercel/database/supabase resources (preserves TIM016/TIM018!).

      target.resources.updatedAt = now;
      target.resources.updatedBy = actor;
      target.updatedAt = now;
      target.resources.verificationMatrix = computeProjectVerificationMatrix(target);
      const after = snapshotMappingResources(target);

      const actionMap: Record<import('./src/types.ts').OwnerDecisionKind, import('./src/types.ts').MappingChangeLogEntry['action']> = {
        confirmed: 'owner_decision_confirm',
        deferred: 'owner_decision_defer',
        no_source: 'owner_decision_no_source',
        pending: 'owner_decision_reopen',
        shared_platform: 'shared_platform_confirm',
      };
      box.entry = recordMappingChangeLog(store, {
        projectId: target.id,
        projectCode: target.code,
        projectName: target.name,
        actor,
        action: actionMap[decision],
        before,
        after,
        reason: target.resources.ownerDecisionNote,
        at: now,
      });

      if (decision !== 'pending') {
        for (const chk of store.automationCheckpoints || []) {
          if (chk.projectId === target.id && chk.status === 'waiting_owner') {
            chk.status = decision === 'deferred' ? 'rejected' : 'approved';
            chk.resolvedBy = actor;
            chk.resolvedAt = now;
            chk.resolutionNote = target.resources.ownerDecisionNote;
            box.resolvedCheckpoints += 1;
          }
        }
      }

      appendAudit(store, {
        actor,
        role,
        action: `project.owner_decision_${decision}`,
        resourceType: 'project',
        resourceId: target.id,
        resourceName: `${target.code} ${target.name}`,
        detail: target.resources.ownerDecisionNote,
        severity: 'info',
      });
    });

    clearProjectContextCache();
    const updated = store.projects.find((p) => p.id === project.id);
    res.json({
      ok: true,
      dryRun: false,
      persisted,
      project: updated,
      decision,
      resolvedCheckpoints: box.resolvedCheckpoints,
      externalResourcesUntouched: decision === 'deferred',
      changelogEntry: box.entry,
    });
  });

  // --- V3.5.4: Unified Owner Resolution Center Queue ---
  app.get('/api/owner/resolution-queue', async (req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const includeResolved = req.query.includeResolved === '1' || req.query.includeResolved === 'true';
    const items = buildBatchResolutionItems({ projectIds: [], vercelInventory: [] });

    const queue: import('./src/types.ts').OwnerResolutionQueueItem[] = [];
    for (const item of items) {
      const decision: import('./src/types.ts').OwnerDecisionKind = item.ownerDecision || 'pending';
      const isAlreadyResolved =
        item.status === 'VERIFIED' ||
        item.preservedVerified ||
        Boolean(item.sharedPlatformConfirmed) ||
        decision === 'deferred' ||
        decision === 'no_source' ||
        decision === 'confirmed' ||
        decision === 'shared_platform';
      const isNotRequiredCanonical =
        item.status === 'NOT_REQUIRED' && decision === 'pending';

      if (!includeResolved && (isAlreadyResolved || isNotRequiredCanonical)) {
        continue;
      }

      const needsOwner =
        item.status === 'NEEDS_OWNER_RESOLUTION' ||
        item.status === 'NEEDS_AUTHORIZATION' ||
        item.status === 'UNKNOWN' ||
        Boolean(item.discoveredCandidate && !item.currentRepo) ||
        Boolean(item.sharedPlatformWith && !item.sharedPlatformConfirmed);

      if (!includeResolved && !needsOwner) {
        continue;
      }

      const allowedActions: import('./src/types.ts').OwnerResolutionQueueItem['allowedActions'] = [];
      if (item.discoveredCandidate && !item.currentRepo) allowedActions.push('confirm_discovered');
      if (item.sharedPlatformWith && !item.sharedPlatformConfirmed) allowedActions.push('confirm_shared_platform');
      if (item.vercelMatchStatus === 'ambiguous' && item.candidateVercel.length > 0) allowedActions.push('confirm_vercel_project');
      if (!item.preservedVerified) allowedActions.push('assign_repo');
      if (decision !== 'deferred') allowedActions.push('defer');
      if (decision !== 'no_source' && !item.preservedVerified) allowedActions.push('mark_no_source');
      if (decision === 'deferred' || decision === 'no_source' || decision === 'shared_platform') allowedActions.push('reopen');

      queue.push({
        projectId: item.projectId,
        projectCode: item.projectCode,
        projectName: item.projectName,
        registryClass: item.registryClass || 'no_source',
        platformPreference: item.platformPreference || 'standard',
        status: item.status,
        ownerDecision: decision,
        ownerDecisionNote: item.ownerDecisionNote || null,
        ownerDecisionAt: item.ownerDecisionAt || null,
        blockerReason: item.blockerReason || item.incompleteReason || 'Chờ Owner xác nhận.',
        evidence: item.discoveredCandidate?.evidence || item.evidenceNote,
        proposedAction: item.proposedAction || 'Chỉ định repository chính thức, tạm hoãn hoặc đánh dấu chưa có mã nguồn.',
        currentRepo: item.currentRepo,
        vercelProjectName: item.vercelProjectName || null,
        vercelMatchStatus: item.vercelMatchStatus || null,
        vercelAmbiguousReason: item.vercelAmbiguousReason || null,
        candidateVercel: item.candidateVercel,
        vercelReverseLookupHint: item.vercelReverseLookupHint || null,
        sharedPlatformWith: item.sharedPlatformWith || null,
        sharedPlatformConfirmed: Boolean(item.sharedPlatformConfirmed),
        inheritedFrom: item.inheritedFrom || null,
        inheritedRepo: item.inheritedRepo || null,
        discoveredCandidate: item.discoveredCandidate || null,
        candidateRepo: item.candidateRepo || null,
        candidateRepos: item.candidateRepos,
        verificationMatrix: item.verificationMatrix,
        checkpointId: item.ownerCheckpointId || null,
        allowedActions,
      });
    }

    // Prioritize items with direct discovered candidates & shared platform suggestions first
    queue.sort((a, b) => {
      const score = (x: import('./src/types.ts').OwnerResolutionQueueItem) =>
        x.discoveredCandidate && !x.currentRepo
          ? 0
          : x.sharedPlatformWith && !x.sharedPlatformConfirmed
          ? 1
          : x.platformPreference === 'pro_preserved'
          ? 3
          : 2;
      return score(a) - score(b) || a.projectCode.localeCompare(b.projectCode);
    });

    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      includeResolved,
      waitingCount: queue.filter((x) => x.ownerDecision === 'pending').length,
      total: queue.length,
      items: queue,
      generatedAt: new Date().toISOString(),
    });
  });

  // --- V3.6.0 AUTONOMOUS PROJECT OPERATIONS APIS ---
  let activeOpsHealthCheckRunning = false;

  app.get('/api/ops/overview', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const runtime = buildRuntimeMetadata(storageAdapter);
    res.json(
      buildOpsDashboardResponse({
        store,
        version: SCHEMA_VERSION,
        dbReady: runtime.dbReady,
        dbHealthy: runtime.dbHealthy,
        env: process.env,
      })
    );
  });

  app.get('/api/ops/owner-finalization', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const records = buildOwnerFinalizationRecords(store);
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      total: records.length,
      pendingCount: records.filter((r) => r.currentDecision === 'pending').length,
      proPreservationCount: records.filter((r) => r.group === 'pro_preservation').length,
      deferredCandidateCount: records.filter((r) => r.group === 'deferred_candidate').length,
      records,
      generatedAt: new Date().toISOString(),
    });
  });

  app.post('/api/ops/owner-finalization/confirm', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chốt quyết định Owner.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const dryRun = req.body?.dryRun !== false;
    const rawDecisions = Array.isArray(req.body?.decisions) ? req.body.decisions : [];
    const allowedMap = new Map(buildOwnerFinalizationRecords(store).map((r) => [r.projectCode.toUpperCase(), r]));

    if (rawDecisions.length === 0) {
      res.status(400).json({ error: 'Vui lòng chọn ít nhất một hồ sơ để xác nhận.' });
      return;
    }

    const plan: Array<{
      projectId: string;
      projectCode: string;
      projectName: string;
      action: string;
      note: string;
      group: string;
    }> = [];

    for (const d of rawDecisions) {
      const code = String(d?.projectCode || '').trim().toUpperCase();
      const rec = allowedMap.get(code);
      if (!rec) continue;
      const requestedAction = String(d?.action || rec.recommendedAction).trim();
      const rawNote = String(d?.note || '').trim().slice(0, 300);
      if (containsPlaintextSecret(rawNote)) {
        res.status(400).json({ error: `Bị chặn: Ghi chú của ${code} chứa chuỗi giống secret.` });
        return;
      }
      // Guardrail: never allow permanent no_source on deferred_candidate unless explicitly passed
      if (requestedAction === 'no_source' && d?.confirmPermanentNoSource !== true) {
        res.status(400).json({
          error: `${code}: Không thể đánh dấu vĩnh viễn no-source khi chưa có xác nhận tường minh.`,
        });
        return;
      }
      // Guardrail: Pro profiles (TIM016/TIM018) preserve independent identities — never merge
      const safeAction =
        rec.group === 'pro_preservation' && requestedAction !== 'deferred' && requestedAction !== 'pending'
          ? 'independent_preservation'
          : requestedAction;

      const defaultNote =
        safeAction === 'independent_preservation'
          ? `Owner chốt bảo toàn độc lập ${rec.projectCode} (${rec.projectName}) — giữ nguyên repo, deployment & DB riêng, không hợp nhất với ${rec.neverAutoMergeWith || 'bản consumer'}.`
          : safeAction === 'deferred'
          ? `Owner chốt tạm hoãn kết nối ${rec.projectCode} (${rec.projectName}) — không chặn dự án active, không đánh dấu vĩnh viễn mất mã nguồn.`
          : safeAction === 'no_source'
          ? `Owner xác nhận tường minh ${rec.projectCode} hiện chưa có mã nguồn.`
          : `Owner cập nhật trạng thái ${rec.projectCode}: ${safeAction}.`;

      plan.push({
        projectId: rec.projectId,
        projectCode: rec.projectCode,
        projectName: rec.projectName,
        action: safeAction,
        note: redactSecrets(rawNote || defaultNote),
        group: rec.group,
      });
    }

    if (dryRun) {
      res.json({
        ok: true,
        dryRun: true,
        persisted: false,
        schemaVersion: SCHEMA_VERSION,
        plannedCount: plan.length,
        plan,
        message: `[Dry-run · chưa ghi] Sẽ cập nhật ${plan.length} quyết định Owner và bảo toàn toàn bộ tài nguyên riêng của TIM016/TIM018.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const box: { applied: number; resolvedCheckpoints: number; auditBefore: number } = {
      applied: 0,
      resolvedCheckpoints: 0,
      auditBefore: (store.auditLogs || []).length,
    };

    const persisted = await commitStorePatch(() => {
      for (const item of plan) {
        const target = store.projects.find((p) => p.id === item.projectId && !p.isDeleted);
        if (!target) continue;
        if (!target.resources) target.resources = createEmptyResourceConfig(actor);
        const before = snapshotMappingResources(target);
        const mappedDecision: import('./src/types.ts').OwnerDecisionKind =
          item.action === 'independent_preservation' || item.action === 'deferred'
            ? 'deferred'
            : item.action === 'no_source'
            ? 'no_source'
            : item.action === 'pending'
            ? 'pending'
            : target.resources.ownerDecision || 'pending';

        target.resources.ownerDecision = mappedDecision;
        target.resources.ownerDecisionAt = now;
        target.resources.ownerDecisionBy = actor;
        target.resources.ownerDecisionNote = item.note;
        target.resources.updatedAt = now;
        target.resources.updatedBy = actor;
        target.updatedAt = now;

        const after = snapshotMappingResources(target);
        recordMappingChangeLog(store, {
          projectId: target.id,
          projectCode: target.code,
          projectName: target.name,
          actor,
          action:
            mappedDecision === 'no_source'
              ? 'owner_decision_no_source'
              : mappedDecision === 'pending'
              ? 'owner_decision_reopen'
              : 'owner_decision_defer',
          before,
          after,
          reason: item.note,
          at: now,
        });

        if (mappedDecision === 'deferred' || mappedDecision === 'no_source') {
          for (const chk of store.automationCheckpoints || []) {
            if (chk.projectId === target.id && chk.status === 'waiting_owner') {
              chk.status = 'approved';
              chk.resolvedBy = actor;
              chk.resolvedAt = now;
              chk.resolutionNote = item.note;
              box.resolvedCheckpoints += 1;
            }
          }
        }
        box.applied += 1;
      }

      appendAudit(store, {
        actor,
        role,
        action: 'ops.owner_finalization_confirmed',
        resourceType: 'system',
        resourceId: 'owner-finalization-9',
        resourceName: `Chốt ${box.applied} hồ sơ checkpoint Owner`,
        detail: `Đã chốt ${box.applied} hồ sơ (${plan.map((p) => `${p.projectCode}:${p.action}`).join(', ')}). Bảo toàn Pro riêng biệt & ${box.auditBefore} bản ghi audit cũ.`,
        severity: 'info',
      });
    });

    clearProjectContextCache();
    res.json({
      ok: true,
      dryRun: false,
      persisted,
      schemaVersion: SCHEMA_VERSION,
      appliedCount: box.applied,
      resolvedCheckpoints: box.resolvedCheckpoints,
      auditEntriesTotal: (store.auditLogs || []).length,
      records: buildOwnerFinalizationRecords(store),
    });
  });

  app.get('/api/ops/health-monitor/config', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      config: store.healthMonitorConfig || getDefaultHealthMonitorConfig(),
    });
  });

  app.put('/api/ops/health-monitor/config', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chỉnh cấu hình giám sát.` });
      return;
    }
    await syncStoreForRead();
    const now = new Date().toISOString();
    const rawInterval = Number(req.body?.pollingIntervalMinutes);
    const interval = Number.isFinite(rawInterval) ? Math.min(1440, Math.max(5, Math.round(rawInterval))) : undefined;
    const paused = typeof req.body?.paused === 'boolean' ? req.body.paused : undefined;
    const enabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined;

    await commitStorePatch(() => {
      const cfg = store.healthMonitorConfig || getDefaultHealthMonitorConfig(now);
      if (interval !== undefined) cfg.pollingIntervalMinutes = interval;
      if (paused !== undefined) cfg.paused = paused;
      if (enabled !== undefined) cfg.enabled = enabled;
      cfg.updatedAt = now;
      cfg.updatedBy = actor;
      store.healthMonitorConfig = cfg;
      appendAudit(store, {
        actor,
        role,
        action: 'ops.health_monitor_configured',
        resourceType: 'system',
        resourceId: 'health-monitor',
        resourceName: 'Cấu hình giám sát sức khỏe',
        detail: `enabled=${cfg.enabled}, paused=${cfg.paused}, interval=${cfg.pollingIntervalMinutes}m`,
        severity: 'info',
      });
    });

    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      config: store.healthMonitorConfig,
    });
  });

  app.post('/api/ops/health-check', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy kiểm tra sức khỏe.` });
      return;
    }
    if (activeOpsHealthCheckRunning) {
      res.status(409).json({
        error: 'Đang có đợt kiểm tra sức khỏe chạy. Đã chặn chạy trùng để bảo vệ rate limit.',
        duplicatePrevented: true,
      });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const dryRun = req.body?.dryRun === true;
    const cfgCurrent = store.healthMonitorConfig || getDefaultHealthMonitorConfig();
    if (cfgCurrent.paused && req.body?.force !== true) {
      res.status(409).json({
        error: 'Giám sát đang tạm dừng. Tiếp tục giám sát hoặc gửi force=true để chạy thủ công.',
        paused: true,
      });
      return;
    }

    activeOpsHealthCheckRunning = true;
    const startedMs = Date.now();
    const nowIso = new Date().toISOString();
    const ghTokenConfigured = Boolean((process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim());
    try {
      const targetIds = Array.isArray(req.body?.projectIds) && req.body.projectIds.length > 0
        ? new Set(req.body.projectIds.map((x: unknown) => String(x)))
        : null;
      const targets = store.projects.filter((p) => {
        if (p.isDeleted) return false;
        if (targetIds) return targetIds.has(p.id) || targetIds.has(p.code);
        const entry = getCanonicalRegistryEntry(p.code);
        return entry?.registryClass === 'active';
      });

      const findings: Array<{ projectCode: string; status: string; issue?: string }> = [];
      let healthyCount = 0;
      let degradedCount = 0;
      const createdIncidents: import('./src/types.ts').OpsIncident[] = [];

      // Bounded rate-limit-aware probe across public URLs (max 3 concurrent)
      const batchSize = 3;
      const probeLive = req.body?.probeLive === true;
      for (let i = 0; i < targets.length; i += batchSize) {
        const chunk = targets.slice(i, i + batchSize);
        await Promise.all(
          chunk.map(async (p) => {
            const url = p.resources?.vercel.productionUrl || p.deploymentUrl || '';
            if (probeLive && url) {
              const health = await checkPublicRuntimeHealth(url);
              if (health.status === 'healthy') {
                healthyCount += 1;
                findings.push({ projectCode: p.code, status: 'healthy' });
              } else {
                degradedCount += 1;
                findings.push({ projectCode: p.code, status: health.status, issue: health.note || `HTTP ${health.httpStatus}` });
              }
            } else {
              const repo = p.resources?.github.repoFullName || p.repository || '';
              const ci = p.resources?.github.ciStatus || 'unknown';
              if (ci === 'failure') {
                degradedCount += 1;
                findings.push({ projectCode: p.code, status: 'ci_failure', issue: `CI thất bại trên ${repo || p.code}` });
              } else if (p.resources?.vercel.lastError) {
                degradedCount += 1;
                findings.push({ projectCode: p.code, status: 'vercel_error', issue: p.resources.vercel.lastError });
              } else {
                healthyCount += 1;
                findings.push({ projectCode: p.code, status: repo ? 'linked_ok' : 'needs_link' });
              }
            }
          })
        );
      }

      const durationMs = Date.now() - startedMs;
      if (!dryRun) {
        await commitStorePatch(() => {
          const list = [...(store.opsIncidents || [])];
          for (const f of findings) {
            if (!f.issue) continue;
            const proj = store.projects.find((p) => !p.isDeleted && p.code === f.projectCode);
            if (!proj) continue;
            const dim: import('./src/types.ts').OpsIncident['dimension'] =
              f.status === 'ci_failure'
                ? 'ci'
                : f.status === 'vercel_error'
                ? 'deployment'
                : 'runtime';
            const resInc = dedupeAndUpsertIncident(list, {
              projectId: proj.id,
              projectCode: proj.code,
              projectName: proj.name,
              repoFullName: proj.resources?.github.repoFullName || proj.repository || '',
              dimension: dim,
              severity: f.status === 'vercel_error' || f.status === 'ci_failure' ? 'high' : 'medium',
              title: `${proj.code}: ${f.status}`,
              evidence: f.issue,
              githubTokenConfigured: ghTokenConfigured,
              nowIso,
            });
            if (resInc.created) createdIncidents.push(resInc.incident);
          }
          store.opsIncidents = list.slice(0, 120);
          const cfg = store.healthMonitorConfig || getDefaultHealthMonitorConfig(nowIso);
          cfg.lastRunAt = nowIso;
          cfg.lastRunDurationMs = durationMs;
          cfg.lastRunCheckedCount = targets.length;
          cfg.lastRunStatus = degradedCount > 0 ? 'partial' : 'ok';
          cfg.consecutiveFailures = degradedCount > 0 ? cfg.consecutiveFailures + 1 : 0;
          cfg.updatedAt = nowIso;
          cfg.updatedBy = actor;
          store.healthMonitorConfig = cfg;

          appendAudit(store, {
            actor,
            role,
            action: 'ops.health_check_executed',
            resourceType: 'system',
            resourceId: 'health-monitor',
            resourceName: `Kiểm tra sức khỏe (${targets.length} dự án)`,
            detail: `probeLive=${probeLive}, ok=${healthyCount}, degraded=${degradedCount}, newIncidents=${createdIncidents.length}, duration=${durationMs}ms`,
            severity: degradedCount > 0 ? 'warning' : 'info',
          });
        });
      }

      res.json({
        ok: true,
        dryRun,
        schemaVersion: SCHEMA_VERSION,
        checkedCount: targets.length,
        healthyCount,
        degradedCount,
        newIncidentsCount: createdIncidents.length,
        durationMs,
        findings,
        config: store.healthMonitorConfig || getDefaultHealthMonitorConfig(nowIso),
      });
    } finally {
      activeOpsHealthCheckRunning = false;
    }
  });

  app.get('/api/ops/incidents', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      incidents: store.opsIncidents || [],
    });
  });

  app.post('/api/ops/incidents/:id/transition', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chuyển trạng thái sự cố.` });
      return;
    }
    await syncStoreForRead();
    const incident = (store.opsIncidents || []).find((i) => i.id === req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Không tìm thấy sự cố.' });
      return;
    }
    const approve = req.body?.approve === true;
    const nextStage = req.body?.nextStage as import('./src/types.ts').OpsIncidentWorkflowStage | undefined;
    const resolve = req.body?.resolve === true;
    const now = new Date().toISOString();

    if (nextStage && !approve) {
      const check = canTransitionIncidentStage(incident, nextStage);
      if (!check.ok) {
        res.status(409).json({ error: check.error });
        return;
      }
    }

    await commitStorePatch(() => {
      const target = (store.opsIncidents || []).find((i) => i.id === incident.id);
      if (!target) return;
      if (approve) {
        target.ownerApproved = true;
        target.ownerApprovedBy = actor;
        target.ownerApprovedAt = now;
        if (target.stage === 'PROPOSE') target.stage = 'REVIEW';
      }
      if (nextStage) {
        target.stage = nextStage;
      }
      if (resolve) {
        target.status = 'resolved';
        target.stage = 'REPORT';
        target.resolvedAt = now;
      }
      appendAudit(store, {
        actor,
        role,
        action: 'ops.incident_transitioned',
        resourceType: 'system',
        resourceId: target.id,
        resourceName: `${target.projectCode} incident`,
        detail: `stage=${target.stage}, approved=${target.ownerApproved}, status=${target.status}`,
        severity: 'info',
      });
    });

    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      incident: (store.opsIncidents || []).find((i) => i.id === incident.id),
    });
  });

  app.get('/api/ops/agents', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      total: OPS_AGENT_ROLES_18.length,
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      honestyNotice:
        '18 vai trò AI là định nghĩa logic có phạm vi quyền và audit history riêng — không chạy nền độc lập khi chưa cấu hình worker/cron.',
      roles: OPS_AGENT_ROLES_18,
      recentTasks: (store.agentTaskLogs || []).slice(0, 40),
    });
  });

  app.post('/api/ops/agents/:id/run-task', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền giao tác vụ cho vai trò AI.` });
      return;
    }
    await syncStoreForRead();
    const agent = OPS_AGENT_ROLES_18.find((a) => a.id === req.params.id || a.code === req.params.id);
    if (!agent) {
      res.status(404).json({ error: 'Không tìm thấy vai trò AI.' });
      return;
    }
    const rawTitle = String(req.body?.taskTitle || '').trim().slice(0, 200);
    if (containsPlaintextSecret(rawTitle)) {
      res.status(400).json({ error: 'Bị chặn: Không nhập secret vào mô tả tác vụ.' });
      return;
    }
    const projectRef = String(req.body?.projectId || 'TIM001').trim();
    const project = store.projects.find(
      (p) => !p.isDeleted && (p.id === projectRef || p.code.toUpperCase() === projectRef.toUpperCase())
    );
    const now = new Date().toISOString();
    const taskTitle = redactSecrets(rawTitle || `Rà soát bằng chứng cho ${project?.code || 'hệ sinh thái'}`);
    const entry: import('./src/types.ts').AgentRoleTaskEntry = {
      id: makeId('atask'),
      agentId: agent.id,
      agentCode: agent.code,
      agentNameVi: agent.nameVi,
      projectId: project?.id || null,
      projectCode: project?.code || null,
      taskTitle,
      executionMode: 'logical_role',
      status: 'completed_proposal',
      summary: `[Vai trò logic ${agent.code}] Đã tạo ghi nhận & đề xuất rà soát dựa trên dữ liệu hiện có (chưa tự động sửa mã hoặc triển khai Production).`,
      evidenceUsed: [
        `project=${project?.code || 'all'}`,
        `scope=${agent.permissionScope}`,
        `geminiConfigured=${Boolean((process.env.GEMINI_API_KEY || '').trim())}`,
      ],
      createdBy: actor,
      createdAt: now,
    };

    await commitStorePatch(() => {
      store.agentTaskLogs = [entry, ...(store.agentTaskLogs || [])].slice(0, 100);
      appendAudit(store, {
        actor,
        role,
        action: 'ops.agent_task_logged',
        resourceType: 'system',
        resourceId: entry.id,
        resourceName: `${agent.code} ${agent.nameVi}`,
        detail: `${taskTitle} (${project?.code || 'portfolio'})`,
        severity: 'info',
      });
    });

    res.status(201).json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      task: entry,
    });
  });

  app.get('/api/ops/setup-checklist/:projectId', async (req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const key = String(req.params.projectId || '').trim();
    const project = store.projects.find(
      (p) => !p.isDeleted && (p.id === key || p.code.toUpperCase() === key.toUpperCase())
    );
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      checklist: buildProjectSetupChecklist(project, process.env),
    });
  });

  app.get('/api/ops/tim001-pilot', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const runtime = buildRuntimeMetadata(storageAdapter);
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      pilot: buildTim001PilotReport({
        store,
        version: SCHEMA_VERSION,
        dbReady: runtime.dbReady,
        dbHealthy: runtime.dbHealthy,
        auditCount: (store.auditLogs || []).length,
        jobsCount: (store.automationJobs || []).length,
        nowIso: new Date().toISOString(),
      }),
    });
  });

  app.get('/api/ops/sync-governance', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      syncGovernance: buildSyncGovernanceStatus(store, SCHEMA_VERSION, process.env),
    });
  });

  app.get('/api/ops/export', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const runtime = buildRuntimeMetadata(storageAdapter);
    res.json(
      buildOperationalExport({
        store,
        version: SCHEMA_VERSION,
        dbReady: runtime.dbReady,
        dbHealthy: runtime.dbHealthy,
        env: process.env,
      })
    );
  });

  // --- V3.7.0: AUTONOMOUS OPERATIONS, AI AUTO REPAIR & MULTI-AGENT ORCHESTRATION ---

  app.get('/api/ops/v37/overview', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    res.json(buildV37OpsOverview({ store, version: SCHEMA_VERSION, env: process.env }));
  });

  app.get('/api/ops/go-live-report', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    res.json(buildGoLiveReport(store, SCHEMA_VERSION));
  });

  app.get('/api/ops/repairs/incidents', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      pipelineStages: REPAIR_PIPELINE_STAGES,
      autonomyLevels: AUTONOMY_LEVELS_5,
      incidents: store.repairIncidents || [],
    });
  });

  app.post('/api/ops/repairs/detect', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const dryRun = req.body?.dryRun !== false;
    if (!dryRun && !canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền lưu kết quả phát hiện sự cố.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const nowIso = new Date().toISOString();
    const projectIds = Array.isArray(req.body?.projectIds) && req.body.projectIds.length > 0
      ? new Set(req.body.projectIds.map((x: unknown) => String(x).toUpperCase()))
      : null;
    const targets = store.projects.filter((p) => {
      if (p.isDeleted) return false;
      if (projectIds) return projectIds.has(p.id.toUpperCase()) || projectIds.has(p.code.toUpperCase());
      const cls = getCanonicalRegistryEntry(p.code)?.registryClass;
      return cls === 'active' || cls === 'consolidated';
    });

    const detected = detectProjectIncidents({ store, projects: targets, env: process.env, nowIso });
    const idempotencyKey = String(req.body?.idempotencyKey || `detect:${targets.length}:${nowIso.slice(0, 16)}`).slice(0, 120);

    if (dryRun) {
      res.json({
        ok: true,
        dryRun: true,
        persisted: false,
        schemaVersion: SCHEMA_VERSION,
        scannedCount: targets.length,
        detectedCount: detected.length,
        createdCount: 0,
        dedupedCount: 0,
        preview: detected,
        job: null,
      });
      return;
    }

    let createdCount = 0;
    let dedupedCount = 0;
    let jobRecord: import('./src/types.ts').RepairJob | null = null;
    await commitStorePatch(() => {
      store.repairIncidents = store.repairIncidents || [];
      store.repairJobs = store.repairJobs || [];
      const existingJob = store.repairJobs.find((j) => j.idempotencyKey === idempotencyKey && j.status === 'completed');
      if (existingJob) {
        jobRecord = existingJob;
        return;
      }
      for (const f of detected) {
        const up = upsertRepairIncident(store.repairIncidents, { ...f, nowIso });
        if (up.created) createdCount += 1;
        else dedupedCount += 1;
      }
      jobRecord = {
        id: makeId('rjob'),
        idempotencyKey,
        incidentId: null,
        projectId: null,
        projectCode: targets.length === 1 ? targets[0].code : 'ACTIVE_ALL',
        jobKind: 'detect_scan',
        status: 'completed',
        currentStage: 'DETECT',
        attempt: 1,
        maxAttempts: 3,
        nextRetryAt: null,
        lastError: null,
        dryRun: false,
        resumable: false,
        resultSummary: `Quét ${targets.length} dự án: ${detected.length} phát hiện (${createdCount} mới, ${dedupedCount} gộp trùng).`,
        verificationEvidence: `env_checked:${nowIso}`,
        createdBy: actor,
        createdAt: nowIso,
        updatedAt: nowIso,
        completedAt: nowIso,
      };
      store.repairJobs = [jobRecord, ...store.repairJobs].slice(0, 120);
      appendOpsEventLog(store, {
        level: detected.some((d) => d.severity === 'critical' || d.severity === 'high') ? 'warn' : 'info',
        category: 'repair',
        actor,
        role,
        summary: `Quét phát hiện sự cố: ${createdCount} mới, ${dedupedCount} trùng`,
        detail: `Scanned ${targets.length} projects (idempotencyKey=${idempotencyKey})`,
        timestamp: nowIso,
      });
      appendAudit(store, {
        actor,
        role,
        action: 'ops.v37_detect_incidents',
        resourceType: 'system',
        resourceId: jobRecord.id,
        resourceName: 'AI Auto Repair Detector',
        detail: `scanned=${targets.length}, detected=${detected.length}, created=${createdCount}, deduped=${dedupedCount}`,
        severity: 'info',
      });
    });

    res.json({
      ok: true,
      dryRun: false,
      persisted: true,
      schemaVersion: SCHEMA_VERSION,
      scannedCount: targets.length,
      detectedCount: detected.length,
      createdCount,
      dedupedCount,
      incidents: store.repairIncidents || [],
      job: jobRecord,
    });
  });

  app.post('/api/ops/repairs/incidents/:id/advance', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chuyển bước sửa lỗi.` });
      return;
    }
    await syncStoreForRead();
    const dryRun = req.body?.dryRun === true;
    const inc = (store.repairIncidents || []).find((x) => x.id === req.params.id);
    if (!inc) {
      res.status(404).json({ error: 'Không tìm thấy sự cố sửa lỗi.' });
      return;
    }
    const nextStage = String(req.body?.nextStage || '').toUpperCase() as import('./src/types.ts').RepairPipelineStage;
    const approveFlag = req.body?.approve === true;
    const rawNote = String(req.body?.note || '').trim().slice(0, 300);
    const rawEvidence = req.body?.verificationEvidence ? String(req.body.verificationEvidence).trim().slice(0, 300) : null;
    if (containsPlaintextSecret(rawNote) || (rawEvidence && containsPlaintextSecret(rawEvidence))) {
      res.status(400).json({ error: 'Bị chặn: Ghi chú hoặc bằng chứng chứa chuỗi giống secret.' });
      return;
    }

    const willApprove = approveFlag || inc.ownerApproved;
    const targetStage = nextStage || inc.pipelineStage;
    const check = canAdvanceRepairStage({
      incident: inc,
      nextStage: targetStage,
      ownerApproved: willApprove,
      verificationEvidence: rawEvidence ?? inc.verificationEvidence,
    });
    if (!check.ok) {
      res.status(check.status || 400).json({ error: check.error });
      return;
    }

    if (dryRun) {
      res.json({
        ok: true,
        dryRun: true,
        persisted: false,
        schemaVersion: SCHEMA_VERSION,
        plannedStage: targetStage,
        willApprove,
        incident: inc,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    let updated: import('./src/types.ts').RepairIncident | null = null;
    await commitStorePatch(() => {
      if (approveFlag && !inc.ownerApproved) {
        inc.ownerApproved = true;
        inc.ownerApprovedBy = actor;
        inc.ownerApprovedAt = nowIso;
      }
      inc.pipelineStage = targetStage;
      if (rawEvidence) {
        inc.verificationEvidence = redactSecrets(rawEvidence);
        inc.verificationStatus = 'VERIFIED';
      }
      if (targetStage === 'APPROVAL') inc.status = 'awaiting_approval';
      else if (targetStage === 'VERIFY') inc.status = 'verifying';
      else if (targetStage === 'CLOSE') {
        inc.status = 'closed';
        inc.closedAt = nowIso;
      } else {
        inc.status = 'open';
      }
      if (targetStage === 'GENERATE_PATCH' && inc.branchPrep.canCreateRemote) {
        inc.branchPrep.status = 'prepared';
        inc.prPrep.status = 'draft_ready';
      }
      inc.stageHistory.push({
        stage: targetStage,
        actor,
        at: nowIso,
        note: redactSecrets(rawNote || (approveFlag ? 'Owner phê duyệt và chuyển bước.' : `Chuyển sang ${targetStage}.`)),
      });
      inc.lastSeenAt = nowIso;
      updated = { ...inc };
      appendOpsEventLog(store, {
        level: approveFlag ? 'warn' : 'info',
        category: approveFlag ? 'approval' : 'repair',
        projectCode: inc.projectCode,
        actor,
        role,
        summary: `${inc.projectCode}: ${targetStage}${approveFlag ? ' (Owner đã duyệt)' : ''}`,
        detail: rawNote || inc.category,
        timestamp: nowIso,
      });
      appendAudit(store, {
        actor,
        role,
        action: 'ops.v37_repair_advance',
        resourceType: 'project',
        resourceId: inc.projectId,
        resourceName: `${inc.projectCode} ${inc.category}`,
        detail: `stage=${targetStage}, approved=${inc.ownerApproved}`,
        severity: approveFlag ? 'warning' : 'info',
      });
    });

    res.json({ ok: true, dryRun: false, persisted: true, schemaVersion: SCHEMA_VERSION, incident: updated });
  });

  app.get('/api/ops/repairs/jobs', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({ ok: true, schemaVersion: SCHEMA_VERSION, jobs: store.repairJobs || [] });
  });

  app.post('/api/ops/repairs/jobs/:id/retry', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thử lại tác vụ.` });
      return;
    }
    await syncStoreForRead();
    const job = (store.repairJobs || []).find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy tác vụ sửa lỗi.' });
      return;
    }
    if (job.attempt >= job.maxAttempts) {
      res.status(409).json({
        error: `Đã vượt giới hạn thử lại (${job.attempt}/${job.maxAttempts}). Cần Owner kiểm tra nguyên nhân gốc.`,
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const nextAttempt = job.attempt + 1;
    const backoffMs = computeBackoffMs(nextAttempt);
    await commitStorePatch(() => {
      job.attempt = nextAttempt;
      job.status = 'queued';
      job.nextRetryAt = new Date(Date.now() + backoffMs).toISOString();
      job.updatedAt = nowIso;
      job.resumable = true;
      appendOpsEventLog(store, {
        level: 'info',
        category: 'repair',
        projectCode: job.projectCode,
        actor,
        role,
        summary: `Đặt lịch thử lại job ${job.id} (lần ${nextAttempt}/${job.maxAttempts})`,
        detail: `Exponential backoff ${backoffMs}ms`,
        timestamp: nowIso,
      });
    });
    res.json({ ok: true, schemaVersion: SCHEMA_VERSION, backoffMs, job });
  });

  app.post('/api/ops/repairs/jobs/:id/resume', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tiếp tục tác vụ.` });
      return;
    }
    await syncStoreForRead();
    const job = (store.repairJobs || []).find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy tác vụ.' });
      return;
    }
    if (job.status === 'completed') {
      res.json({ ok: true, idempotent: true, schemaVersion: SCHEMA_VERSION, job });
      return;
    }
    const nowIso = new Date().toISOString();
    await commitStorePatch(() => {
      job.status = job.currentStage === 'APPROVAL' ? 'awaiting_approval' : 'running';
      job.resumable = true;
      job.updatedAt = nowIso;
      job.resultSummary = `Đã tiếp tục từ bước ${job.currentStage || 'DETECT'} bởi ${actor}.`;
      appendOpsEventLog(store, {
        level: 'info',
        category: 'repair',
        projectCode: job.projectCode,
        actor,
        role,
        summary: `Tiếp tục job bị gián đoạn ${job.id}`,
        detail: `stage=${job.currentStage || 'DETECT'}`,
        timestamp: nowIso,
      });
    });
    res.json({ ok: true, idempotent: false, schemaVersion: SCHEMA_VERSION, job });
  });

  app.get('/api/ops/orchestration/tasks', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      agentRoles: getEnrichedAgentRoles18(),
      tasks: store.agentCollabTasks || [],
    });
  });

  app.post('/api/ops/orchestration/tasks', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo nhiệm vụ phối hợp.` });
      return;
    }
    await syncStoreForRead();
    const rawTitle = String(req.body?.title || '').trim().slice(0, 200);
    if (!rawTitle) {
      res.status(400).json({ error: 'Vui lòng nhập tiêu đề nhiệm vụ.' });
      return;
    }
    if (containsPlaintextSecret(rawTitle)) {
      res.status(400).json({ error: 'Bị chặn: Tiêu đề nhiệm vụ chứa chuỗi giống secret.' });
      return;
    }
    const roles = getEnrichedAgentRoles18();
    const agent = roles.find((a) => a.id === req.body?.agentId || a.code === req.body?.agentId) || roles[0];
    const capability = (AGENT_CAPABILITY_MAP[agent.id]?.[0] || req.body?.capability || 'project_coordination') as import('./src/types.ts').AgentCapabilityKey;
    const projectRef = String(req.body?.projectId || '').trim();
    const project = projectRef
      ? store.projects.find((p) => !p.isDeleted && (p.id === projectRef || p.code.toUpperCase() === projectRef.toUpperCase()))
      : null;
    const dependsOnTaskIds = Array.isArray(req.body?.dependsOnTaskIds)
      ? req.body.dependsOnTaskIds.map((x: unknown) => String(x)).slice(0, 10)
      : [];
    const nowIso = new Date().toISOString();
    const dryRun = req.body?.dryRun === true;
    const task: import('./src/types.ts').AgentCollaborationTask = {
      id: makeId('ctask'),
      projectId: project?.id || null,
      projectCode: project?.code || null,
      incidentId: req.body?.incidentId ? String(req.body.incidentId) : null,
      title: redactSecrets(rawTitle),
      capability,
      assignedAgentId: agent.id,
      assignedAgentCode: agent.code,
      assignedAgentNameVi: agent.nameVi,
      dependsOnTaskIds,
      executionState: 'proposal_ready',
      executionMode: 'logical_role',
      integrationLimitation: Boolean((process.env.GEMINI_API_KEY || '').trim())
        ? null
        : 'Chưa cấu hình GEMINI_API_KEY — tác vụ ghi nhận ở chế độ vai trò logic, không giả lập AI hoàn thành.',
      handoverMessages: [],
      createdBy: actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (dryRun) {
      res.json({ ok: true, dryRun: true, persisted: false, schemaVersion: SCHEMA_VERSION, task });
      return;
    }
    await commitStorePatch(() => {
      store.agentCollabTasks = [task, ...(store.agentCollabTasks || [])].slice(0, 100);
      appendOpsEventLog(store, {
        level: 'info',
        category: 'orchestration',
        projectCode: task.projectCode,
        actor,
        role,
        summary: `Giao nhiệm vụ cho ${agent.code}: ${task.title}`,
        detail: `capability=${capability}, deps=${dependsOnTaskIds.length}`,
        timestamp: nowIso,
      });
    });
    res.status(201).json({ ok: true, dryRun: false, persisted: true, schemaVersion: SCHEMA_VERSION, task });
  });

  app.post('/api/ops/orchestration/tasks/:id/handover', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền bàn giao giữa tác nhân.` });
      return;
    }
    await syncStoreForRead();
    const task = (store.agentCollabTasks || []).find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Không tìm thấy nhiệm vụ phối hợp.' });
      return;
    }
    const rawMsg = String(req.body?.message || '').trim().slice(0, 400);
    if (!rawMsg) {
      res.status(400).json({ error: 'Vui lòng nhập nội dung bàn giao.' });
      return;
    }
    if (containsPlaintextSecret(rawMsg)) {
      res.status(400).json({ error: 'Bị chặn: Nội dung bàn giao chứa chuỗi giống secret.' });
      return;
    }
    const roles = getEnrichedAgentRoles18();
    const toAgent = roles.find((a) => a.id === req.body?.toAgentId || a.code === req.body?.toAgentCode) || roles[1];
    const nowIso = new Date().toISOString();
    const handover: import('./src/types.ts').AgentHandoverMessage = {
      id: makeId('hnd'),
      fromAgentCode: task.assignedAgentCode,
      toAgentCode: toAgent.code,
      message: redactSecrets(rawMsg),
      evidenceRef: req.body?.evidenceRef ? redactSecrets(String(req.body.evidenceRef).slice(0, 160)) : null,
      at: nowIso,
      actor,
    };
    await commitStorePatch(() => {
      task.handoverMessages.push(handover);
      task.assignedAgentId = toAgent.id;
      task.assignedAgentCode = toAgent.code;
      task.assignedAgentNameVi = toAgent.nameVi;
      task.executionState = 'in_review';
      task.updatedAt = nowIso;
      appendOpsEventLog(store, {
        level: 'info',
        category: 'orchestration',
        projectCode: task.projectCode,
        actor,
        role,
        summary: `Bàn giao ${handover.fromAgentCode} → ${handover.toAgentCode}`,
        detail: handover.message,
        timestamp: nowIso,
      });
    });
    res.json({ ok: true, schemaVersion: SCHEMA_VERSION, task, handover });
  });

  app.post('/api/ops/one-command', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const rawCommand = String(req.body?.command || '').trim().slice(0, 300);
    if (!rawCommand) {
      res.status(400).json({ error: 'Vui lòng nhập lệnh điều hành.' });
      return;
    }
    if (containsPlaintextSecret(rawCommand)) {
      res.status(400).json({ error: 'Bị chặn: Lệnh chứa chuỗi giống secret.' });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const dryRun = req.body?.dryRun !== false;
    const plan = parseAndPlanOneCommand({ store, command: rawCommand, env: process.env });

    if (!dryRun && canMutate(store, role)) {
      const nowIso = new Date().toISOString();
      await commitStorePatch(() => {
        store.oneCommandHistory = [
          {
            id: makeId('ocmd'),
            command: plan.command,
            intent: plan.intent,
            projectCode: plan.resolvedProjectCode,
            autonomyLevel: plan.autonomyLevel,
            dryRun: false,
            executedBy: actor,
            executedAt: nowIso,
            summary: plan.resultSummary,
          },
          ...(store.oneCommandHistory || []),
        ].slice(0, 60);
        appendOpsEventLog(store, {
          level: 'info',
          category: 'one_command',
          projectCode: plan.resolvedProjectCode,
          actor,
          role,
          summary: `One-Command: ${plan.intent}${plan.resolvedProjectCode ? ` (${plan.resolvedProjectCode})` : ''}`,
          detail: plan.command,
          timestamp: nowIso,
        });
      });
    }

    res.json({
      ok: true,
      dryRun,
      persisted: !dryRun && canMutate(store, role),
      schemaVersion: SCHEMA_VERSION,
      plan,
    });
  });

  app.get('/api/ops/schedules', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      durableScheduler: false,
      limitationNote: 'Trên Vercel serverless không có scheduler chạy nền bền vững. Lịch được lưu cấu hình để chạy thủ công hoặc qua cron bên ngoài.',
      schedules: store.automationSchedules || getDefaultAutomationSchedules(),
    });
  });

  app.put('/api/ops/schedules/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chỉnh lịch tự động.` });
      return;
    }
    await syncStoreForRead();
    const nowIso = new Date().toISOString();
    let updated: import('./src/types.ts').AutomationScheduleConfig | null = null;
    await commitStorePatch(() => {
      store.automationSchedules = store.automationSchedules || getDefaultAutomationSchedules(nowIso);
      const sch = store.automationSchedules.find((s) => s.id === req.params.id);
      if (!sch) return;
      if (typeof req.body?.enabled === 'boolean') sch.enabled = req.body.enabled;
      const rawInt = Number(req.body?.intervalMinutes);
      if (Number.isFinite(rawInt)) sch.intervalMinutes = Math.min(10080, Math.max(15, Math.round(rawInt)));
      sch.updatedAt = nowIso;
      sch.updatedBy = actor;
      updated = { ...sch };
      appendOpsEventLog(store, {
        level: 'info',
        category: 'scheduler',
        actor,
        role,
        summary: `Cập nhật lịch ${sch.labelVi}`,
        detail: `enabled=${sch.enabled}, interval=${sch.intervalMinutes}m`,
        timestamp: nowIso,
      });
    });
    if (!updated) {
      res.status(404).json({ error: 'Không tìm thấy lịch tự động.' });
      return;
    }
    res.json({ ok: true, schemaVersion: SCHEMA_VERSION, schedule: updated });
  });

  app.post('/api/ops/schedules/:id/run', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const dryRun = req.body?.dryRun !== false;
    if (!dryRun && !canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy lịch tự động.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const nowIso = new Date().toISOString();
    const list = store.automationSchedules || getDefaultAutomationSchedules(nowIso);
    const sch = list.find((s) => s.id === req.params.id);
    if (!sch) {
      res.status(404).json({ error: 'Không tìm thấy lịch tự động.' });
      return;
    }
    const goLive = buildGoLiveReport(store, SCHEMA_VERSION, nowIso);
    const openInc = (store.repairIncidents || []).filter((i) => i.status !== 'closed' && i.status !== 'dismissed').length;
    const summary =
      sch.kind === 'health_check_periodic'
        ? `Chạy thủ công: ${goLive.metrics.activeTotal} dự án active, Runtime VERIFIED ${goLive.metrics.runtimeVerified}.`
        : sch.kind === 'ci_deploy_monitor'
        ? `Theo dõi CI/Deploy: CI VERIFIED ${goLive.metrics.ciVerified}, Deploy VERIFIED ${goLive.metrics.deploymentHealthy}.`
        : sch.kind === 'daily_incident_summary'
        ? `Tổng hợp sự cố: ${openInc} sự cố đang mở, Audit logs ${(store.auditLogs || []).length}.`
        : `Báo cáo sẵn sàng: Liên kết ${goLive.metrics.resourceLinkageVerified}/${goLive.metrics.activeTotal}, Production Ready ${goLive.metrics.productionReadyCount}.`;

    if (!dryRun) {
      await commitStorePatch(() => {
        store.automationSchedules = list;
        const target = store.automationSchedules.find((s) => s.id === req.params.id)!;
        target.lastRunAt = nowIso;
        target.lastRunStatus = 'ok';
        target.lastRunSummary = summary;
        target.updatedAt = nowIso;
        target.updatedBy = actor;
        appendOpsEventLog(store, {
          level: 'info',
          category: 'scheduler',
          actor,
          role,
          summary: `Thực thi lịch ${target.labelVi}`,
          detail: summary,
          timestamp: nowIso,
        });
      });
    }
    res.json({ ok: true, dryRun, persisted: !dryRun, schemaVersion: SCHEMA_VERSION, scheduleId: sch.id, summary });
  });

  // --- V3.5.3: Ecosystem Priority Contracts Registry & Validator ---
  app.get('/api/ecosystem/contracts', (_req: Request, res: Response) => {
    res.json({
      schemaVersion: SCHEMA_VERSION,
      contracts: Object.values(ECOSYSTEM_PRIORITY_CONTRACTS),
      total: Object.keys(ECOSYSTEM_PRIORITY_CONTRACTS).length,
      autoCrossProjectAccess: false,
    });
  });

  app.get('/api/ecosystem/contracts/vinaoffice', (_req: Request, res: Response) => {
    res.json(VINAOFFICE_VINASHEET_CONTRACT);
  });

  app.get('/api/ecosystem/contracts/socivi', (_req: Request, res: Response) => {
    res.json(SOCIVI_CONTRACT);
  });

  app.post('/api/ecosystem/contracts/validate', (req: Request, res: Response) => {
    const result = validateEcosystemContractPayload(req.body);
    res.status(result.ok ? 200 : 400).json({ schemaVersion: SCHEMA_VERSION, ...result });
  });

  app.get('/api/ecosystem/contracts/:id', (req: Request, res: Response) => {
    const key = String(req.params.id || '').trim().toLowerCase();
    const contract = (ECOSYSTEM_PRIORITY_CONTRACTS as Record<string, unknown>)[key]
      || Object.values(ECOSYSTEM_PRIORITY_CONTRACTS).find((c) => c.id.toLowerCase() === key);
    if (!contract) {
      res.status(404).json({ error: `Không tìm thấy hợp đồng ecosystem "${req.params.id}".` });
      return;
    }
    res.json({ schemaVersion: SCHEMA_VERSION, contract });
  });

  app.get('/api/projects/:id/config-diff', async (req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    res.json(buildProjectConfigDiff(store, project));
  });

  app.get('/api/projects/:id/golive-readiness', async (req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const project = store.projects.find((p) => p.id === req.params.id && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const runtime = buildRuntimeMetadata(storageAdapter);
    res.json(
      evaluateProjectGoLiveReadiness({
        store,
        project,
        runtime: {
          persistenceMode: runtime.persistenceMode,
          dbReady: runtime.dbReady,
          dbHealthy: runtime.dbHealthy,
          appMode: runtime.appMode,
        },
      })
    );
  });

  // TH62: Persistent One-Click Setup Job Engine (10 stages, zero duplicate creation, partial success)
  app.post('/api/setup/one-click', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Tự động thiết lập.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    ensureEcosystemAccounts(store);

    const projectId = String(req.body?.projectId || '').trim();
    const project = store.projects.find((p) => p.id === projectId && !p.isDeleted);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án để thiết lập.' });
      return;
    }

    const requestedServices = Array.isArray(req.body?.services)
      ? (req.body.services as string[]).map((s) => s.toLowerCase().trim()).filter(Boolean)
      : ['github', 'vercel', 'supabase', 'gemini'];
    const dryRun = Boolean(req.body?.dryRun);
    const retryOnlyFailedFromJobId = typeof req.body?.retryJobId === 'string' ? req.body.retryJobId : null;
    const idempotencyKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : null;

    if (!Array.isArray(store.automationJobs)) store.automationJobs = [];
    if (!Array.isArray(store.automationCheckpoints)) store.automationCheckpoints = [];
    if (!Array.isArray(store.verificationEvidence)) store.verificationEvidence = [];

    const existingJob = retryOnlyFailedFromJobId
      ? store.automationJobs.find((j) => j.id === retryOnlyFailedFromJobId)
      : null;

    const servicesToRun = existingJob
      ? existingJob.steps.filter((s) => s.status === 'failed' || s.status === 'checkpoint').map((s) => s.service)
      : requestedServices.slice(0, 12);

    const job = createAutomationJob({
      id: makeId('job'),
      type: 'one_click_setup',
      projectId: project.id,
      projectCode: project.code,
      services: servicesToRun.length ? servicesToRun : requestedServices,
      actor,
      idempotencyKey,
      dryRun,
    });

    const snap = structuredClone(project.resources || createEmptyResourceConfig(actor));
    const createdCheckpoints: typeof store.automationCheckpoints = [];
    const createdEvidence: typeof store.verificationEvidence = [];
    const now = new Date().toISOString();

    const ghToken = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const gmKey = (process.env.GEMINI_API_KEY || '').trim();
    const runtime = buildRuntimeMetadata(storageAdapter);

    // Pre-fetch Vercel multi-team inventory ONCE for intelligent auto-matching (never ask Owner to type known Vercel project!)
    const sharedVcReport =
      !dryRun && vcToken && requestedServices.includes('vercel')
        ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null)
        : null;
    let discoveredVersion: string | null = null;
    let discoveredStack: string[] = [];

    // Execute independent service steps concurrently (within bounded timeout & rate limit)
    await Promise.all(
      job.steps.map(async (step) => {
        const t0 = Date.now();
        step.startedAt = new Date().toISOString();
        step.status = 'running';
        step.stage = 'DISCOVER';

        if (dryRun) {
          step.status = 'completed';
          step.stage = 'REPORT';
          step.message = `[Dry-run] Đã kiểm tra điều kiện tiên quyết cho ${step.service} (không thay đổi tài nguyên).`;
          step.latencyMs = Date.now() - t0;
          step.finishedAt = new Date().toISOString();
          return;
        }

        try {
          if (step.service === 'github') {
            if (!snap.github.repoFullName) {
              step.status = 'checkpoint';
              const chk = createHumanCheckpoint({
                jobId: job.id,
                projectId: project.id,
                provider: 'github',
                reason: 'oauth_consent',
                title: `Chọn repository GitHub cho ${project.code}`,
                instructions: 'Chưa có repository liên kết. Chọn repository trong Project 360 hoặc Batch Setup rồi chạy lại bước GitHub.',
                actionUrl: 'https://github.com/taminhnghia',
              });
              createdCheckpoints.push(chk);
              step.checkpointId = chk.id;
              step.message = 'Cần Owner chọn repository GitHub.';
            } else if (!ghToken) {
              step.status = 'checkpoint';
              const chk = createHumanCheckpoint({
                jobId: job.id,
                projectId: project.id,
                provider: 'github',
                reason: 'new_scope',
                title: 'Cần GITHUB_TOKEN phía server',
                instructions: `Đã giữ liên kết ${snap.github.repoFullName}@${snap.github.branch}. Cấu hình GITHUB_TOKEN để tự xác minh & đồng bộ live.`,
                actionUrl: `https://github.com/${snap.github.repoFullName}`,
              });
              createdCheckpoints.push(chk);
              step.checkpointId = chk.id;
              step.message = `Đã gắn ${snap.github.repoFullName}@${snap.github.branch} (chờ GITHUB_TOKEN để xác minh live).`;
            } else {
              const disc = await discoverProjectFromRepository({
                project,
                repoFullName: snap.github.repoFullName,
                branch: snap.github.branch || 'main',
                githubToken: ghToken,
                vercelInventory: sharedVcReport?.projects || [],
              });
              if (disc.evidenceLevel !== 'live_api') {
                throw new Error(`Không xác minh được GitHub API cho ${snap.github.repoFullName}.`);
              }
              snap.github.status = 'verified';
              snap.github.verifiedAt = now;
              snap.github.lastSyncedAt = now;
              snap.github.lastError = null;
              snap.github.source = 'github_api';
              if (disc.githubRepoId) snap.github.githubRepoId = disc.githubRepoId;
              if (disc.defaultBranch) snap.github.defaultBranch = disc.defaultBranch;
              if (disc.latestCommitSha) snap.github.latestCommitSha = disc.latestCommitSha;
              if (disc.ciStatus) snap.github.ciStatus = disc.ciStatus;
              if (disc.sourceVersion) {
                snap.github.sourceVersion = disc.sourceVersion;
                discoveredVersion = disc.sourceVersion;
              }
              if (disc.detectedStack.length) {
                snap.github.verifiedStack = disc.detectedStack;
                discoveredStack = disc.detectedStack;
              }
              const primaryDb = disc.databaseProviders[0];
              if (primaryDb && primaryDb.provider !== 'unknown') {
                snap.database = {
                  provider: primaryDb.provider,
                  status:
                    snap.database?.status === 'RUNTIME_VERIFIED' || snap.database?.status === 'VERIFIED'
                      ? snap.database.status
                      : primaryDb.status,
                  gcpProjectId: primaryDb.gcpProjectId || snap.database?.gcpProjectId || null,
                  firestoreDatabaseId: primaryDb.firestoreDatabaseId || snap.database?.firestoreDatabaseId || null,
                  firebaseAppId: primaryDb.firebaseAppId || snap.database?.firebaseAppId || null,
                  supabaseProjectRef:
                    primaryDb.provider === 'supabase_postgres'
                      ? snap.supabase.projectRef || snap.database?.supabaseProjectRef || null
                      : null,
                  authMode: primaryDb.authMode || 'unknown',
                  detectedFrom: disc.configFilesDetected.slice(0, 12),
                  note: primaryDb.evidence,
                };
              }
              const primaryAi = disc.aiProviders[0];
              if (primaryAi) {
                snap.aiMode = primaryAi.mode;
                snap.gemini.mode = primaryAi.mode;
                snap.gemini.provider = primaryAi.provider === 'openai_compatible' ? 'openai' : primaryAi.provider === 'unknown' ? 'none' : primaryAi.provider;
                snap.gemini.detectedInSource = primaryAi.mode === 'detected_in_source' || primaryAi.mode === 'project_own';
              }
              step.status = 'completed';
              step.stage = 'SYNC';
              step.message = `Đã xác minh & đồng bộ ${snap.github.repoFullName}@${disc.branch}${disc.sourceVersion ? ` (v${disc.sourceVersion})` : ''}${disc.githubRepoId ? ` · id:${disc.githubRepoId}` : ''}.`;
              createdEvidence.push(
                buildVerificationEvidence({
                  projectId: project.id,
                  provider: 'github',
                  resourceId: snap.github.repoFullName,
                  operation: 'one_click.discover_verify_repo',
                  ok: true,
                  level: 'resource_accessible',
                  evidence: `live_api repoId=${disc.githubRepoId || 'n/a'} sha=${(disc.latestCommitSha || '').slice(0, 7)} ci=${disc.ciStatus || 'unknown'}`,
                  latencyMs: Date.now() - t0,
                  scope: 'repo:read',
                })
              );
            }
          } else if (step.service === 'vercel') {
            if (!vcToken) {
              step.status = 'checkpoint';
              const chk = createHumanCheckpoint({
                jobId: job.id,
                projectId: project.id,
                provider: 'vercel',
                reason: 'new_scope',
                title: 'Cần VERCEL_TOKEN phía server',
                instructions: `Đã giữ liên kết "${snap.vercel.projectName || project.code}" (${snap.vercel.productionUrl || 'chưa có URL'}). Cấu hình VERCEL_TOKEN để tự phát hiện và xác minh multi-team.`,
              });
              createdCheckpoints.push(chk);
              step.checkpointId = chk.id;
              step.message = snap.vercel.projectName
                ? `Đã gắn ${snap.vercel.projectName} (chờ VERCEL_TOKEN để xác minh live).`
                : 'Chờ VERCEL_TOKEN để tự phát hiện project từ Vercel inventory.';
            } else {
              // Always try intelligent matching across ALL accessible teams BEFORE asking Owner for manual name!
              let matchedVp: import('./src/types.ts').UniversalVercelProjectEntry | null = null;
              let matchReason = '';
              if (sharedVcReport?.projects.length) {
                const vcMatch = matchVercelProjectForRepo({
                  inventory: sharedVcReport.projects,
                  githubRepoId: snap.github.githubRepoId,
                  repoFullName: snap.github.repoFullName,
                  commitSha: snap.github.latestCommitSha,
                  branch: snap.github.branch,
                  domain: snap.vercel.domain || project.domain,
                  projectNameHint: snap.vercel.projectName,
                });
                if (vcMatch.status === 'matched' && vcMatch.project && (vcMatch.autoLinkSafe || snap.vercel.projectName)) {
                  matchedVp = vcMatch.project;
                  matchReason = vcMatch.reason;
                } else if (vcMatch.status === 'ambiguous') {
                  step.status = 'checkpoint';
                  const chk = createHumanCheckpoint({
                    jobId: job.id,
                    projectId: project.id,
                    provider: 'vercel',
                    reason: 'oauth_consent',
                    title: `Có ${vcMatch.candidates.length} Vercel project ứng viên cho ${project.code}`,
                    instructions: `${vcMatch.reason} Ứng viên: ${vcMatch.candidates.map((c) => c.name).join(', ')}.`,
                  });
                  createdCheckpoints.push(chk);
                  step.checkpointId = chk.id;
                  step.message = vcMatch.reason;
                  return;
                }
              }

              if (matchedVp) {
                snap.vercel.vercelProjectId = matchedVp.id;
                snap.vercel.projectName = matchedVp.name;
                snap.vercel.teamId = matchedVp.teamId;
                snap.vercel.teamSlug = matchedVp.teamSlug;
                snap.vercel.productionUrl = snap.vercel.productionUrl || matchedVp.productionUrl || '';
                snap.vercel.domain = snap.vercel.domain || matchedVp.domains[0] || '';
                snap.vercel.commitSha = matchedVp.latestCommitSha || snap.vercel.commitSha || null;
                snap.vercel.deploymentVersion = matchedVp.latestDeploymentId ? matchedVp.latestDeploymentId.slice(0, 12) : snap.vercel.deploymentVersion || null;
                snap.vercel.lastDeploymentStatus =
                  matchedVp.readyState === 'READY'
                    ? 'ready'
                    : matchedVp.readyState === 'BUILDING'
                    ? 'building'
                    : matchedVp.readyState === 'ERROR'
                    ? 'error'
                    : 'unknown';
                snap.vercel.status = 'verified';
                snap.vercel.verifiedAt = now;
                snap.vercel.lastSyncedAt = now;
                snap.vercel.lastError = null;
                snap.vercel.diagnosis = 'ok';
                snap.vercel.source = 'vercel_api';
                step.status = 'completed';
                step.stage = 'SYNC';
                step.message = `Đã tự khớp & xác minh Vercel "${matchedVp.name}" (${matchReason}).`;
                createdEvidence.push(
                  buildVerificationEvidence({
                    projectId: project.id,
                    provider: 'vercel',
                    resourceId: matchedVp.name,
                    operation: 'one_click.inventory_match_verify',
                    ok: true,
                    level: 'resource_accessible',
                    evidence: `${matchReason} · id=${matchedVp.id} · team=${matchedVp.teamId || matchedVp.teamSlug || 'personal'}`,
                    latencyMs: Date.now() - t0,
                    scope: 'project:read',
                  })
                );
              } else if (!snap.vercel.projectName) {
                step.status = 'checkpoint';
                const chk = createHumanCheckpoint({
                  jobId: job.id,
                  projectId: project.id,
                  provider: 'vercel',
                  reason: 'oauth_consent',
                  title: `Chưa tìm thấy Vercel project tương ứng cho ${project.code}`,
                  instructions: 'Hệ thống đã quét Vercel inventory nhưng chưa tìm thấy liên kết repo/domain đủ chắc chắn. Kiểm tra quyền team hoặc chọn project thủ công trong Project 360.',
                });
                createdCheckpoints.push(chk);
                step.checkpointId = chk.id;
                step.message = 'Chưa tìm thấy Vercel project khớp tự động trong inventory.';
              } else {
                const vcUrl = buildVercelScopedUrl(`/v9/projects/${encodeURIComponent(snap.vercel.projectName)}`);
                const vcRes = await fetch(vcUrl, {
                  headers: { Authorization: `Bearer ${vcToken}` },
                  redirect: 'error',
                  signal: AbortSignal.timeout(8_000),
                });
                if (!vcRes.ok) throw new Error(`Vercel HTTP ${vcRes.status}`);
                const vcJson = (await vcRes.json()) as { id?: string; name?: string };
                snap.vercel.vercelProjectId = vcJson.id || snap.vercel.vercelProjectId;
                snap.vercel.projectName = vcJson.name || snap.vercel.projectName;
                snap.vercel.teamId =
                  snap.vercel.teamId ||
                  process.env.VERCEL_TEAM_ID?.trim() ||
                  (project.code.toUpperCase() === TIM001_CANONICAL_RESOURCES.code ? TIM001_CANONICAL_RESOURCES.vercelTeamId : null);
                snap.vercel.status = 'verified';
                snap.vercel.verifiedAt = now;
                snap.vercel.lastSyncedAt = now;
                snap.vercel.lastError = null;
                snap.vercel.diagnosis = 'ok';
                step.status = 'completed';
                step.stage = 'SYNC';
                step.message = `Đã xác minh & đồng bộ Vercel project "${snap.vercel.projectName}".`;
                createdEvidence.push(
                  buildVerificationEvidence({
                    projectId: project.id,
                    provider: 'vercel',
                    resourceId: snap.vercel.projectName,
                    operation: 'one_click.verify_project',
                    ok: true,
                    level: 'resource_accessible',
                    evidence: `HTTP ${vcRes.status} team-scoped /v9/projects/${snap.vercel.projectName}`,
                    latencyMs: Date.now() - t0,
                    scope: 'project:read',
                  })
                );
              }
            }
          } else if (step.service === 'supabase') {
            const dbProv = snap.database?.provider;
            if (dbProv && dbProv !== 'supabase_postgres' && dbProv !== 'unknown') {
              step.status = 'skipped';
              step.stage = 'REPORT';
              step.message = `Dự án sử dụng ${dbProv} — không ép dùng Supabase Core.`;
            } else if (
              project.code.toUpperCase() === TIM001_CANONICAL_RESOURCES.code &&
              runtime.persistenceMode === 'supabase_postgres' &&
              runtime.dbReady &&
              runtime.dbHealthy
            ) {
              snap.supabase.status = 'verified';
              snap.supabase.verifiedAt = now;
              snap.supabase.lastError = null;
              if (snap.database?.provider === 'supabase_postgres') {
                snap.database.status = 'RUNTIME_VERIFIED';
                snap.database.verifiedAt = now;
              }
              step.status = 'completed';
              step.stage = 'SYNC';
              step.message = `Đã xác minh Supabase Core DB healthy (${snap.supabase.projectRef || 'configured'}).`;
              createdEvidence.push(
                buildVerificationEvidence({
                  projectId: project.id,
                  provider: 'supabase',
                  resourceId: snap.supabase.projectRef || 'env',
                  operation: 'one_click.health',
                  ok: true,
                  level: 'operation_verified',
                  evidence: 'persistenceMode=supabase_postgres dbReady=true dbHealthy=true',
                  latencyMs: Date.now() - t0,
                  scope: 'db:health',
                })
              );
            } else {
              step.status = 'checkpoint';
              const chk = createHumanCheckpoint({
                jobId: job.id,
                projectId: project.id,
                provider: 'supabase',
                reason: 'new_scope',
                title: `Xác minh Supabase riêng cho ${project.code}`,
                instructions: 'Không tự dùng Supabase Core của TIM TECH HUB cho dự án khác. Xác nhận Supabase project ref và biến môi trường riêng nếu dự án dùng Supabase.',
              });
              createdCheckpoints.push(chk);
              step.checkpointId = chk.id;
              step.message = `Chưa xác minh database riêng cho ${project.code} (chế độ hệ thống: ${runtime.persistenceMode}).`;
            }
          } else if (step.service === 'gemini') {
            if (project.code.toUpperCase() !== TIM001_CANONICAL_RESOURCES.code && snap.aiMode === 'not_required') {
              step.status = 'skipped';
              step.stage = 'REPORT';
              step.message = 'Mã nguồn dự án không yêu cầu AI Provider — không gắn Gemini hệ thống.';
            } else if (!gmKey) {
              step.status = 'checkpoint';
              const chk = createHumanCheckpoint({
                jobId: job.id,
                projectId: project.id,
                provider: 'gemini',
                reason: 'new_scope',
                title: 'Cần GEMINI_API_KEY phía server',
                instructions: 'Chưa cấu hình GEMINI_API_KEY. Không gửi API key vào AI prompt hoặc frontend.',
              });
              createdCheckpoints.push(chk);
              step.checkpointId = chk.id;
              step.message = 'Chờ cấu hình GEMINI_API_KEY phía server.';
            } else if (project.code.toUpperCase() === TIM001_CANONICAL_RESOURCES.code) {
              const probe = await probeGeminiLive({ timeoutMs: GEMINI_PROBE_TIMEOUT_MS, baseUrl: options?.geminiBaseUrl });
              snap.gemini.model = probe.model;
              snap.gemini.status = 'verified';
              snap.gemini.runtimeVerified = true;
              snap.gemini.verifiedAt = now;
              snap.gemini.latencyMs = probe.latencyMs;
              snap.gemini.lastError = null;
              step.status = 'completed';
              step.stage = 'SYNC';
              step.message = `Đã xác minh Gemini (${probe.model}, ${probe.latencyMs}ms).`;
              createdEvidence.push(
                buildVerificationEvidence({
                  projectId: project.id,
                  provider: 'gemini',
                  resourceId: probe.model,
                  operation: 'one_click.probe_generate_content',
                  ok: true,
                  level: 'operation_verified',
                  evidence: `generateContent OK model=${probe.model} latency=${probe.latencyMs}ms`,
                  latencyMs: probe.latencyMs,
                  scope: 'generateContent',
                })
              );
            } else {
              step.status = 'checkpoint';
              const chk = createHumanCheckpoint({
                jobId: job.id,
                projectId: project.id,
                provider: 'gemini',
                reason: 'new_scope',
                title: `Xác minh AI Provider riêng cho ${project.code}`,
                instructions: 'Phát hiện AI trong mã nguồn. Không tự động dùng key hệ thống của TIM TECH HUB cho dự án khác — cần cấu hình key riêng hoặc duyệt dùng chung.',
              });
              createdCheckpoints.push(chk);
              step.checkpointId = chk.id;
              step.message = 'Chờ xác nhận AI Provider riêng của dự án (không dùng key hệ thống).';
            }
          } else {
            const adapter = getUniversalServiceAdapters().find((a) => a.id === step.service);
            if (adapter && (adapter.integrationMode === 'contract_ready' || adapter.integrationMode === 'manual_handoff')) {
              step.status = 'checkpoint';
              const chk = createHumanCheckpoint({
                jobId: job.id,
                projectId: project.id,
                provider: step.service,
                reason: adapter.costPolicy === 'requires_approval' ? 'cost_approval' : 'oauth_consent',
                title: `${adapter.name} — ${adapter.integrationMode === 'contract_ready' ? 'Sẵn sàng Contract' : 'Cần thao tác thủ công'}`,
                instructions: adapter.manualNote || 'Cần cấu hình thủ công hoặc kích hoạt endpoint phía đối tác.',
              });
              createdCheckpoints.push(chk);
              step.checkpointId = chk.id;
              step.message = adapter.manualNote || `${adapter.name}: ${adapter.integrationMode}.`;
            } else {
              step.status = 'skipped';
              step.message = `${step.service}: chưa hỗ trợ tự động hóa API.`;
            }
          }
        } catch (err) {
          step.status = 'failed';
          step.stage = 'VERIFY';
          step.retries += 1;
          step.message = sanitizeResourceError(err);
        } finally {
          step.latencyMs = Date.now() - t0;
          step.finishedAt = new Date().toISOString();
        }
      })
    );

    if (!dryRun && snap.vercel.productionUrl) {
      snap.runtimeHealth = await checkPublicRuntimeHealth(snap.vercel.productionUrl);
    }

    const completedCount = job.steps.filter((s) => s.status === 'completed').length;
    const skippedCount = job.steps.filter((s) => s.status === 'skipped').length;
    const failedCount = job.steps.filter((s) => s.status === 'failed').length;
    const checkpointCount = job.steps.filter((s) => s.status === 'checkpoint').length;
    job.progressPct = job.steps.length
      ? Math.round(((completedCount + skippedCount + failedCount) / job.steps.length) * 100)
      : 100;
    job.stage = 'REPORT';
    job.status =
      failedCount > 0 && completedCount === 0
        ? 'failed'
        : failedCount > 0
        ? 'partial_success'
        : checkpointCount > 0
        ? 'waiting_checkpoint'
        : 'completed';
    job.processedCount = job.steps.length;
    job.verifiedCount = completedCount;
    job.checkpointCount = checkpointCount;
    job.failedCount = failedCount;
    job.completedAt = job.status === 'completed' ? new Date().toISOString() : null;
    job.updatedAt = new Date().toISOString();
    job.summary = `${project.code}: ${completedCount}/${job.steps.length} hoàn thành · ${checkpointCount} cần Owner xác nhận · ${failedCount} lỗi${skippedCount ? ` · ${skippedCount} bỏ qua` : ''}.`;

    const uniqueCheckpoints: typeof createdCheckpoints = [];
    const persisted = await commitStorePatch(() => {
      const target = store.projects.find((p) => p.id === project.id);
      if (target && !dryRun) {
        target.resources = snap;
        if (discoveredVersion) {
          syncProfileVersionFromSource(target, discoveredVersion, { actor, evidenceVerified: true, now });
        }
        if (discoveredStack.length > 0) {
          target.techStack = discoveredStack;
        }
        target.resources.versionStatus = computeVersionStatus(target);
        target.resources.suggestedLifecycle = suggestLifecycleStatus(target);
        target.updatedAt = now;
        syncLegacyFieldsFromResources(target);
        syncProjectServicesFromResources(store, target, now);
      }
      store.automationJobs = [job, ...(store.automationJobs || [])].slice(0, 120);
      for (const chk of createdCheckpoints) {
        const resChk = upsertUniqueCheckpoint(store, chk);
        uniqueCheckpoints.push(resChk.checkpoint);
      }
      if (createdEvidence.length) {
        store.verificationEvidence = [...createdEvidence, ...(store.verificationEvidence || [])].slice(0, 200);
      }
      appendAudit(store, {
        actor,
        role,
        action: dryRun ? 'setup.one_click_dry_run' : 'setup.one_click_run',
        resourceType: 'project',
        resourceId: project.id,
        resourceName: `${project.code} ${project.name}`,
        detail: job.summary,
        severity: failedCount > 0 ? 'warning' : 'info',
      });
    });

    clearProjectContextCache();
    res.status(201).json({
      job,
      stages: ONE_CLICK_PIPELINE_STAGES,
      checkpoints: uniqueCheckpoints,
      evidence: createdEvidence,
      persisted,
    });
  });

  // --- V3.5.0 TH81: Smart Batch Resolution Analyzer (READ-ONLY DRY-RUN, supports ALL projects without hardcoding 44!) ---
  const buildBatchResolutionItems = (params: {
    projectIds: string[];
    repoOverrides?: Record<string, string>;
    vercelInventory?: import('./src/types.ts').UniversalVercelProjectEntry[];
  }): import('./src/types.ts').BatchResolutionItem[] => {
    const mapping = computeSmartAutoMappings(store);
    const repoOverrides = params.repoOverrides || {};
    const vercelInventory = params.vercelInventory || [];
    const targetProjects = params.projectIds.length > 0
      ? params.projectIds
          .map((pid) => store.projects.find((p) => p.id === pid && !p.isDeleted))
          .filter((p): p is Project => Boolean(p))
      : store.projects.filter((p) => !p.isDeleted);

    return targetProjects.map((p) => {
      const code = p.code.toUpperCase();
      const cand = mapping.candidates.find((c) => c.projectId === p.id);
      const overrideRepo = (repoOverrides[p.id] || '').trim();
      const currentRepo = overrideRepo || p.resources?.github.repoFullName || p.repository || '';
      const dbProvider = p.resources?.database?.provider || 'unknown';
      const dbStatus = p.resources?.database?.status || 'UNKNOWN';
      const aiMode = p.resources?.aiMode || p.resources?.gemini.mode || 'not_required';
      const aiProvider = p.resources?.gemini.provider || 'none';
      const domain =
        p.resources?.vercel.domain ||
        p.domain ||
        KNOWN_ECOSYSTEM_REPO_CANDIDATES[code]?.domainHint ||
        (code === 'TIM014' ? 'pure-global-360.vercel.app' : '');
      const accessError = p.resources?.vercel.lastError || p.resources?.github.lastError || null;
      const canonicalEntry = getCanonicalRegistryEntry(p.code);
      const isNonSoftware = canonicalEntry?.registryClass === 'non_software';
      const isHistoricalUnlinked = canonicalEntry?.registryClass === 'historical' && !currentRepo && !p.resources?.vercel.projectName;
      const notRequired = isNonSoftware || isHistoricalUnlinked;

      const missingRequired: string[] = [];
      const proposedChanges: string[] = [];

      const vStatus = computeVersionStatus(p);
      const vercelOwnerConfirmed =
        p.resources?.vercel.source === 'owner_confirmed' &&
        Boolean(p.resources?.vercel.vercelProjectId || p.resources?.vercel.projectName);

      // 6-tier Vercel matching against live inventory when available (respects Owner-confirmed Vercel project ID!)
      const vcMatch =
        vercelInventory.length > 0
          ? matchVercelProjectForRepo({
              inventory: vercelInventory,
              vercelProjectId: p.resources?.vercel.vercelProjectId || null,
              githubRepoId: p.resources?.github.githubRepoId,
              repoFullName: currentRepo,
              commitSha: p.resources?.github.latestCommitSha,
              branch: p.resources?.github.branch,
              domain,
              projectNameHint: p.resources?.vercel.projectName,
            })
          : null;
      const effectiveVcStatus =
        vercelOwnerConfirmed && vcMatch?.status === 'ambiguous'
          ? 'matched'
          : vcMatch?.status || (p.resources?.vercel.projectName ? 'configured' : 'unknown');

      const verifiedProtected =
        (isPreservedVerifiedProject(code) || p.resources?.github.status === 'verified') &&
        p.resources?.github.status === 'verified' &&
        Boolean(p.resources?.github.repoFullName);
      const effectiveOverride = verifiedProtected ? '' : overrideRepo;

      if (!notRequired && !currentRepo) missingRequired.push('github_repo');
      if (effectiveOverride && effectiveOverride !== p.resources?.github.repoFullName) {
        proposedChanges.push(`Liên kết GitHub → ${effectiveOverride}`);
      }
      if (vcMatch?.status === 'matched' && vcMatch.project && vcMatch.autoLinkSafe && vcMatch.project.name !== p.resources?.vercel.projectName) {
        proposedChanges.push(`Tự khớp Vercel → ${vcMatch.project.name} (${vcMatch.matchRule})`);
      }
      if (vStatus.mismatch && p.resources?.github.sourceVersion) {
        proposedChanges.push(`Đồng bộ phiên bản hồ sơ ${p.version} → ${p.resources.github.sourceVersion}`);
      }
      if (!notRequired && dbProvider === 'unknown' && !p.resources?.supabase.projectRef) {
        missingRequired.push('database_provider');
      }

      const candidateVercel =
        vcMatch && vcMatch.candidates.length > 0
          ? vcMatch.candidates.slice(0, 6).map((v) => ({
              id: v.id,
              name: v.name,
              teamId: v.teamId,
              teamSlug: v.teamSlug || null,
              productionUrl: v.productionUrl,
              domains: v.domains || [],
              latestDeploymentId: v.latestDeploymentId || null,
              latestCommitSha: v.latestCommitSha || null,
              readyState: v.readyState || null,
              githubRepoId: v.githubRepoId ?? null,
              repoFullName: v.repoFullName || null,
            }))
          : store.deployments
              .filter((d) => d.projectId === p.id || (domain && d.deploymentUrl.includes(domain)))
              .slice(0, 4)
              .map((d) => ({
                id: d.vercelProjectId,
                name: d.vercelProjectName,
                teamId: p.resources?.vercel.teamId || null,
                teamSlug: p.resources?.vercel.teamSlug || null,
                productionUrl: d.deploymentUrl || null,
                domains: domain ? [domain] : [],
                latestDeploymentId: null,
                latestCommitSha: null,
                readyState: null,
                githubRepoId: null,
                repoFullName: null,
              }));

      let status: import('./src/types.ts').BatchResolutionStatus;
      let confidence = cand?.options[0]?.confidence ?? 0;
      let evidenceNote = '';

      const isVerifiedAll =
        p.resources?.github.status === 'verified' &&
        (p.resources?.vercel.status === 'verified' || (!p.resources?.vercel.projectName && vcMatch?.status !== 'matched'));

      const ownerDecision: import('./src/types.ts').OwnerDecisionKind = p.resources?.ownerDecision || 'pending';
      const discoveredCandidate = p.resources?.discoveredCandidate || null;
      const sharedPartner = resolveSharedPlatformPartner(store.projects, p);
      const sharedWith = sharedPartner?.partnerCode ?? p.resources?.sharedPlatformWith ?? canonicalEntry?.sharedPlatformWith ?? null;
      const sharedConfirmed = Boolean(p.resources?.sharedPlatformConfirmed && sharedWith);

      if ((notRequired || ownerDecision === 'deferred' || ownerDecision === 'no_source') && !effectiveOverride) {
        status = 'NOT_REQUIRED';
        confidence = 100;
        evidenceNote =
          ownerDecision === 'deferred'
            ? p.resources?.ownerDecisionNote || 'Owner đã tạm hoãn thiết lập — giữ nguyên tài nguyên hiện hữu.'
            : ownerDecision === 'no_source'
            ? p.resources?.ownerDecisionNote || 'Owner đã đánh dấu tạm chưa có mã nguồn.'
            : isNonSoftware
            ? 'Dự án phi phần mềm — không yêu cầu GitHub, Vercel hay cơ sở dữ liệu.'
            : 'Hồ sơ lịch sử — không yêu cầu GitHub/Vercel/DB trừ khi Owner kích hoạt lại.';
      } else if (sharedConfirmed && sharedWith) {
        status = sharedPartner?.isLiveVerified ? 'VERIFIED' : 'READY_FOR_ONE_CLICK';
        confidence = 100;
        evidenceNote =
          sharedPartner?.evidenceSummary ||
          `Đã xác nhận dùng chung nền tảng kỹ thuật với ${sharedWith} — không nhân bản deployment/database.`;
      } else if (effectiveOverride) {
        status = 'READY_FOR_ONE_CLICK';
        confidence = Math.max(confidence, 90);
        evidenceNote = `Owner đã chọn repository ${effectiveOverride} ngay trong Batch Setup.`;
      } else if (isVerifiedAll && effectiveVcStatus !== 'ambiguous') {
        status = 'VERIFIED';
        confidence = 100;
        evidenceNote = `Đã xác minh GitHub (${currentRepo})${p.resources?.vercel.projectName ? ` & Vercel (${p.resources.vercel.projectName})` : ''}.`;
      } else if (discoveredCandidate?.repoFullName && !currentRepo) {
        status = 'NEEDS_OWNER_RESOLUTION';
        confidence = Math.max(confidence, 95);
        evidenceNote = discoveredCandidate.evidence;
      } else if (accessError && /401|403|token|quyền/i.test(accessError)) {
        status = 'NEEDS_AUTHORIZATION';
        evidenceNote = `Lỗi quyền truy cập: ${accessError}`;
      } else if (effectiveVcStatus === 'ambiguous' && vcMatch) {
        status = 'NEEDS_OWNER_RESOLUTION';
        evidenceNote = vcMatch.reason;
      } else if (cand?.bucket === 'ambiguous') {
        status = 'NEEDS_OWNER_RESOLUTION';
        evidenceNote = `Có ${cand.options.length} repository ứng viên — không tự động liên kết.`;
      } else if (currentRepo && (p.resources?.github.status === 'linked_unverified' || p.resources?.github.status === 'verified')) {
        status = 'READY_FOR_ONE_CLICK';
        confidence = Math.max(confidence, vcMatch?.confidence || 85);
        evidenceNote = `Đã có repo ${currentRepo}${vcMatch?.status === 'matched' && vcMatch.project ? ` · khớp Vercel ${vcMatch.project.name} (${vcMatch.matchRule})` : ''} — sẵn sàng áp dụng & xác minh.`;
      } else if (!currentRepo && (cand?.bucket === 'unknown' || !cand || cand.options.length === 0)) {
        // HARD RULE: UNKNOWN with missing required repo MUST NEVER be READY_FOR_ONE_CLICK!
        status = 'UNKNOWN';
        confidence = 0;
        evidenceNote = KNOWN_ECOSYSTEM_REPO_CANDIDATES[code]?.note || 'Chưa xác định được repository GitHub hoặc dịch vụ tương ứng.';
      } else if (cand?.bucket === 'suggested' && cand.options.length === 1) {
        status = 'NEEDS_OWNER_RESOLUTION';
        evidenceNote = `Đề xuất 1 repository (${cand.options[0].fullName}, ${cand.options[0].confidence}%) — cần Owner xác nhận trước khi liên kết.`;
      } else if (currentRepo) {
        status = 'READY_FOR_ONE_CLICK';
        evidenceNote = `Có thể chạy kiểm tra tự động cho ${currentRepo}.`;
      } else {
        status = 'UNKNOWN';
        evidenceNote = 'Thiếu thông tin liên kết bắt buộc.';
      }

      const matrix = computeProjectVerificationMatrix(p, undefined, {
        partnerProject: sharedPartner?.partner || null,
      });
      const linkVerified = status === 'VERIFIED' || Boolean(sharedConfirmed && sharedPartner?.isLiveVerified);
      const fullOperationalVerified = matrix.verifiedDimensionCount === 7;
      const preservedVerified = isPreservedVerifiedProject(code) && p.resources?.github.status === 'verified';
      const candidateMeta = KNOWN_ECOSYSTEM_REPO_CANDIDATES[code];
      const vercelReverseLookupHint =
        code === 'TIM014'
          ? 'pure-global-360'
          : !currentRepo && p.resources?.vercel.projectName
          ? p.resources.vercel.projectName
          : null;

      // V3.5.4: Unify discoveredCandidate directly inside candidateRepos so it NEVER disappears from dropdowns!
      const mergedCandidateRepos: import('./src/types.ts').SmartMappingOption[] = [...(cand?.options || [])];
      if (
        discoveredCandidate?.repoFullName &&
        !mergedCandidateRepos.some((o) => o.fullName.toLowerCase() === discoveredCandidate.repoFullName.toLowerCase())
      ) {
        mergedCandidateRepos.unshift({
          repositoryId: discoveredCandidate.githubRepoId ? `gh-${discoveredCandidate.githubRepoId}` : `disc-${code}`,
          fullName: discoveredCandidate.repoFullName,
          defaultBranch: discoveredCandidate.defaultBranch || 'main',
          confidence: 98,
          reason: `Tìm thấy từ Vercel reverse lookup${discoveredCandidate.githubRepoId ? ` (GitHub ID #${discoveredCandidate.githubRepoId})` : ''}.`,
        });
      }

      const incompleteReason =
        status === 'NOT_REQUIRED'
          ? null
          : status === 'VERIFIED'
          ? matrix.verifiedDimensionCount < 7
            ? `Đã khớp repo/deploy (${matrix.verifiedDimensionCount}/7 chiều); chưa đủ bằng chứng cho runtime/CI/DB/Auth/thương mại.`
            : null
          : discoveredCandidate?.repoFullName && !currentRepo
          ? `Đã tìm thấy ${discoveredCandidate.repoFullName}${discoveredCandidate.githubRepoId ? ` (#${discoveredCandidate.githubRepoId})` : ''} từ Vercel — chờ Owner xác nhận.`
          : sharedWith && !sharedConfirmed
          ? `Gợi ý dùng chung nền tảng kỹ thuật với ${sharedWith} — chờ Owner xác nhận.`
          : canonicalEntry?.registryClass === 'non_software'
          ? 'Dự án phi phần mềm — không mặc định yêu cầu repository/deployment.'
          : canonicalEntry?.registryClass === 'historical'
          ? 'Hồ sơ lịch sử — chờ Owner quyết định lưu trữ hoặc kích hoạt lại.'
          : canonicalEntry?.registryClass === 'consolidated'
          ? `Hồ sơ Pro được bảo toàn — bảo toàn repo/deploy/DB riêng biệt hoặc tạm hoãn xác minh.`
          : !currentRepo && canonicalEntry?.candidateRepo
          ? `Có ứng viên ưu tiên ${canonicalEntry.candidateRepo} (chưa xác minh — cần kiểm tra inventory hoặc Owner xác nhận).`
          : evidenceNote;

      const blockerReason =
        status === 'NOT_REQUIRED' || status === 'VERIFIED'
          ? null
          : discoveredCandidate?.repoFullName && !currentRepo
          ? `Đã tìm thấy repository ${discoveredCandidate.repoFullName} từ Vercel reverse lookup — chỉ chờ Owner duyệt.`
          : sharedWith && !sharedConfirmed
          ? `Cần Owner xác nhận dùng chung nền tảng kỹ thuật ${sharedWith} (không tự chọn repo lịch sử).`
          : canonicalEntry?.platformPreference === 'pro_preserved'
          ? 'Hồ sơ Pro được giữ riêng biệt với bản consumer — chờ Owner quyết định giữ riêng hoặc tạm hoãn.'
          : !currentRepo
          ? 'Chưa có repository GitHub chính thức được xác nhận.'
          : incompleteReason;

      const proposedAction =
        discoveredCandidate?.repoFullName && !currentRepo
          ? `Nhấn “Xác nhận repository tìm được” (${discoveredCandidate.repoFullName}).`
          : sharedWith && !sharedConfirmed
          ? `Nhấn “Xác nhận dùng chung nền tảng ${sharedWith}”.`
          : canonicalEntry?.platformPreference === 'pro_preserved'
          ? 'Nhấn “Tạm hoãn” để bảo toàn hồ sơ Pro riêng biệt, hoặc chỉ định repository riêng.'
          : canonicalEntry?.candidateRepo && !currentRepo
          ? `Xác nhận ứng viên ưu tiên ${canonicalEntry.candidateRepo} hoặc tìm repo khác.`
          : 'Chỉ định repository chính thức, đánh dấu chưa có mã nguồn, hoặc tạm hoãn.';

      return {
        projectId: p.id,
        projectCode: p.code,
        projectName: p.name,
        status,
        confidence,
        currentRepo,
        candidateRepos: mergedCandidateRepos,
        candidateVercel,
        vercelProjectName: vcMatch?.project?.name || p.resources?.vercel.projectName || sharedPartner?.partnerVercelProjectName || discoveredCandidate?.vercelProjectName || null,
        vercelMatchStatus: effectiveVcStatus,
        vercelMatchRule: vcMatch?.matchRule || (vercelOwnerConfirmed ? 'owner_confirmed' : null),
        vercelAmbiguousReason: effectiveVcStatus === 'ambiguous' && vcMatch ? vcMatch.reason : null,
        databaseProvider: dbProvider,
        databaseStatus: dbStatus,
        aiMode,
        aiProvider,
        sourceVersion: p.resources?.github.sourceVersion || null,
        profileVersion: p.version,
        deploymentVersion: vcMatch?.project?.latestDeploymentId?.slice(0, 12) || p.resources?.vercel.deploymentVersion || null,
        versionMismatch: vStatus.mismatch,
        ciStatus: p.resources?.github.ciStatus || 'unknown',
        runtimeHealth: p.resources?.runtimeHealth?.status || 'unknown',
        lastVerifiedAt: p.resources?.github.verifiedAt || p.resources?.vercel.verifiedAt || null,
        ownerCheckpointId: (store.automationCheckpoints || []).find((c) => c.projectId === p.id && c.status === 'waiting_owner')?.id || null,
        executionStatus: 'planned',
        domain,
        accessError,
        evidenceNote,
        missingRequired,
        proposedChanges,
        registryClass: p.resources?.registryClass || canonicalEntry?.registryClass || 'no_source',
        platformPreference: canonicalEntry?.platformPreference || 'standard',
        preservedVerified,
        candidateRepo: discoveredCandidate?.repoFullName || canonicalEntry?.candidateRepo || candidateMeta?.repoCandidate || null,
        candidateNote: canonicalEntry?.note || candidateMeta?.note || null,
        paymentProvider: p.resources?.payments?.provider || 'unknown',
        paymentStatus: p.resources?.payments?.status || 'UNKNOWN',
        verificationMatrix: matrix,
        incompleteReason,
        sharedPlatformWith: sharedWith,
        sharedPlatformConfirmed: sharedConfirmed,
        inheritedFrom: sharedPartner?.partnerCode || matrix.inheritedFrom || null,
        inheritedRepo: sharedPartner?.partnerRepo || matrix.inheritedFromRepo || null,
        inheritedVercelProject: sharedPartner?.partnerVercelProjectName || null,
        linkVerified,
        fullOperationalVerified,
        vercelReverseLookupHint,
        independentGithubAllowed: true,
        forceFreshCiSupported: true,
        ownerDecision,
        ownerDecisionNote: p.resources?.ownerDecisionNote || null,
        ownerDecisionAt: p.resources?.ownerDecisionAt || null,
        discoveredCandidate,
        proposedAction,
        blockerReason,
      };
    });
  };

  app.post('/api/batch/analyze', async (req: Request, res: Response) => {
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const projectIds = Array.isArray(req.body?.projectIds) ? (req.body.projectIds as string[]) : [];
    const repoOverrides = (req.body?.repoOverrides && typeof req.body.repoOverrides === 'object')
      ? (req.body.repoOverrides as Record<string, string>)
      : {};
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const vcReport = vcToken && req.body?.includeLiveInventory !== false
      ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null)
      : null;
    const rawItems = buildBatchResolutionItems({ projectIds, repoOverrides, vercelInventory: vcReport?.projects || [] });
    const items = sortBatchItemsActiveFirst(rawItems);
    const activeSummary = computeActivePortfolioSummary(items);
    const counts: Record<string, number> = {};
    for (const item of items) counts[item.status] = (counts[item.status] || 0) + 1;
    res.json({
      schemaVersion: SCHEMA_VERSION,
      dryRun: true,
      total: items.length,
      counts,
      activeSummary,
      items,
      vercelInventoryCount: vcReport?.projects.length ?? 0,
      vercelDiagnosisCode: vcReport?.diagnosisCode ?? null,
      analyzedAt: new Date().toISOString(),
    });
  });

  // Real Batch Setup Engine: Dry-run is 100% read-only; Apply runs DISCOVER -> MATCH -> CONNECT -> VERIFY -> SYNC -> REPORT
  // with bounded concurrency, persistent checkpoints, deduplication, and honest job vs verification status!
  app.post('/api/setup/batch', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Batch Setup.` });
      return;
    }
    await syncStoreForRead();
    ensureProjectResourceDefaults(store);
    const projectIds = Array.isArray(req.body?.projectIds)
      ? [...new Set((req.body.projectIds as string[]).map((id) => String(id || '').trim()).filter(Boolean))]
      : [];
    const startedAtMs = Date.now();
    const services = Array.isArray(req.body?.services) ? (req.body.services as string[]) : ['github', 'vercel', 'supabase', 'gemini'];
    const dryRun = req.body?.dryRun !== false; // default Dry-run ON!
    const modeInfo = classifyBatchMode(req.body?.mode);
    const mode = modeInfo.mode;
    const verifyLive = req.body?.verifyLive === false ? false : modeInfo.shouldVerifyLive;
    const concurrency = Math.min(5, Math.max(1, Number(req.body?.concurrency) || 3));
    const allowDuplicate = req.body?.allowDuplicate === true;
    const repoOverrides = (req.body?.repoOverrides && typeof req.body.repoOverrides === 'object')
      ? (req.body.repoOverrides as Record<string, string>)
      : {};

    if (!projectIds.length) {
      res.status(400).json({ error: 'Hãy chọn ít nhất 1 dự án để thiết lập hàng loạt.' });
      return;
    }

    // V3.5.3 Duplicate active job prevention (protects serverless concurrency & idempotency)
    if (!dryRun && !allowDuplicate) {
      const tenMinAgo = Date.now() - 10 * 60 * 1000;
      const running = (store.automationJobs || []).find((j) => {
        if (j.type !== 'batch_setup' || j.status !== 'running') return false;
        const hb = Date.parse(j.lastHeartbeatAt || j.updatedAt || j.createdAt);
        return Number.isFinite(hb) && hb > tenMinAgo;
      });
      if (running) {
        res.status(409).json({
          error: `Đang có tác vụ Batch Setup chạy (${running.id}). Vui lòng chờ hoàn tất hoặc hủy/tiếp tục tác vụ đó.`,
          activeJobId: running.id,
          duplicatePrevented: true,
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const ghToken = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const vcReport = vcToken
      ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null)
      : null;
    const vcInventory = vcReport?.projects || [];

    const analyzed = sortBatchItemsActiveFirst(buildBatchResolutionItems({ projectIds, repoOverrides, vercelInventory: vcInventory }));
    const activeSummary = computeActivePortfolioSummary(analyzed);

    if (dryRun) {
      // STRICT: Dry-run NEVER mutates any project link, version, or resource config!
      const report = analyzed.map((item) => ({
        projectId: item.projectId,
        projectCode: item.projectCode,
        status:
          item.status === 'VERIFIED'
            ? 'already_verified'
            : item.status === 'READY_FOR_ONE_CLICK'
            ? 'ready_for_one_click'
            : item.status === 'NEEDS_OWNER_RESOLUTION'
            ? 'needs_owner_resolution'
            : item.status === 'NEEDS_AUTHORIZATION'
            ? 'needs_authorization'
            : item.status === 'NOT_REQUIRED'
            ? 'not_required'
            : 'unknown',
        resolutionStatus: item.status,
        message: `${item.projectCode}: ${item.evidenceNote}`,
        missingRequired: item.missingRequired,
        proposedChanges: item.proposedChanges,
      }));
      const verifiedCount = report.filter((r) => r.resolutionStatus === 'VERIFIED').length;
      const readyCount = report.filter((r) => r.resolutionStatus === 'READY_FOR_ONE_CLICK').length;
      const notRequiredCount = report.filter((r) => r.resolutionStatus === 'NOT_REQUIRED').length;
      const needsOwnerCount = report.filter((r) => r.resolutionStatus === 'NEEDS_OWNER_RESOLUTION' || r.resolutionStatus === 'UNKNOWN' || r.resolutionStatus === 'NEEDS_AUTHORIZATION').length;
      const unverifiedLinkedCount = analyzed.filter((a) => a.status === 'READY_FOR_ONE_CLICK' && (Boolean(a.currentRepo) || Boolean(a.sharedPlatformConfirmed))).length;
      const elapsedMs = Date.now() - startedAtMs;
      const executionMetrics = computeBatchExecutionMetrics({
        totalCount: projectIds.length,
        processedCount: analyzed.length,
        verifiedCount,
        unverifiedLinkedCount,
        readyCount,
        notRequiredCount,
        checkpointCount: needsOwnerCount,
        failedCount: 0,
        elapsedMs,
        currentProjectCode: null,
        currentService: null,
      });
      const stageResults: import('./src/types.ts').BatchStageResult[] = BATCH_EXECUTION_STAGES.map((st) => ({
        stage: st,
        status: st === 'LINK' || st === 'SYNC' ? 'skipped' : st === 'VERIFY' ? 'partial' : 'completed',
        durationMs: st === 'DISCOVER' ? elapsedMs : 0,
        source: 'dry_run_preview',
        evidence:
          st === 'LINK' || st === 'SYNC'
            ? '[Dry-run] Chưa ghi thay đổi vào dữ liệu.'
            : st === 'REPORT'
            ? `[Dry-run] Đã phân tích ${analyzed.length}/${projectIds.length} (${executionMetrics.processingProgressPct}%) · Đủ điều kiện: ${executionMetrics.eligibleCount}.`
            : st === 'VERIFY'
            ? `[Dry-run] ${verifiedCount}/${executionMetrics.eligibleCount} dự án đã xác minh liên kết (${executionMetrics.verificationRatePct}%).`
            : `[Dry-run] Hoàn tất phân tích ${analyzed.length} hồ sơ.`,
      }));
      const job = createAutomationJob({
        id: makeId('job'),
        type: 'batch_setup',
        projectId: null,
        projectCode: `BATCH(${projectIds.length})`,
        services: services.slice(0, 8),
        actor,
        dryRun: true,
      });
      job.status = needsOwnerCount > 0 ? 'waiting_checkpoint' : 'completed';
      // Always track PROCESSING progress (44/44 = 100%), NEVER conflating with verification rate!
      job.progressPct = executionMetrics.processingProgressPct;
      job.stage = 'REPORT';
      job.processedCount = analyzed.length;
      job.verifiedCount = verifiedCount;
      job.readyCount = readyCount;
      job.checkpointCount = needsOwnerCount;
      job.failedCount = 0;
      job.executionMetrics = executionMetrics;
      job.stageResults = stageResults;
      job.checkpointData = {
        remainingProjectIds: report.filter((r) => r.resolutionStatus === 'NEEDS_OWNER_RESOLUTION' || r.resolutionStatus === 'UNKNOWN' || r.resolutionStatus === 'NEEDS_AUTHORIZATION').map((r) => r.projectId),
        completedProjectIds: report.filter((r) => r.resolutionStatus === 'VERIFIED' || r.resolutionStatus === 'READY_FOR_ONE_CLICK' || r.resolutionStatus === 'NOT_REQUIRED').map((r) => r.projectId),
        failedProjectIds: [],
        repoOverrides,
        services: services.slice(0, 8),
        mode,
        lastBatchCursor: analyzed.length,
        totalTargetCount: projectIds.length,
      };
      job.summary = `[Dry-run] Xử lý ${analyzed.length}/${projectIds.length} (${executionMetrics.processingProgressPct}%) · Xác minh liên kết: ${verifiedCount}/${executionMetrics.eligibleCount} (${executionMetrics.verificationRatePct}%) · Sẵn sàng: ${readyCount} · Không bắt buộc: ${notRequiredCount} · Chờ Owner: ${needsOwnerCount}.`;
      job.updatedAt = now;
      job.completedAt = now;
      // STRICT READ-ONLY: Dry-run never mutates store.projects, store.automationJobs, or store.automationCheckpoints.
      res.status(200).json({ schemaVersion: SCHEMA_VERSION, job, dryRun: true, activeSummary, executionMetrics, stageResults, report, items: analyzed });
      return;
    }

    // APPLY MODE: Execute full DISCOVER -> MATCH -> CONNECT -> VERIFY -> SYNC -> REPORT with bounded concurrency!
    const job = createAutomationJob({
      id: makeId('job'),
      type: 'batch_setup',
      projectId: null,
      projectCode: `BATCH(${projectIds.length})`,
      services: services.slice(0, 8),
      actor,
      dryRun: false,
    });
    job.stage = 'DISCOVER';
    job.status = 'running';

    const resultItems: import('./src/types.ts').BatchResolutionItem[] = [];
    const report: Array<{
      projectId: string;
      projectCode: string;
      status: string;
      resolutionStatus: string;
      message: string;
      missingRequired: string[];
      proposedChanges: string[];
    }> = [];
    const completedProjectIds: string[] = [];
    const remainingProjectIds: string[] = [];
    let verifiedCount = 0;
    let readyCount = 0;
    let checkpointCount = 0;
    let failedCount = 0;
    let linkedCount = 0;
    let sharedLinkedCount = 0;

    for (let i = 0; i < analyzed.length; i += concurrency) {
      const chunk = analyzed.slice(i, i + concurrency);
      const chunkOutcomes = await Promise.all(
        chunk.map(async (item) => {
          const project = store.projects.find((p) => p.id === item.projectId && !p.isDeleted);
          if (!project) return null;
          const overrideRepo = (repoOverrides[project.id] || '').trim();
          const checkRepo = overrideRepo ? validateRepoFullName(overrideRepo) : { ok: true, normalized: item.currentRepo };
          const repoToUse = checkRepo.ok && checkRepo.normalized ? checkRepo.normalized : item.currentRepo;

          if (item.status === 'NOT_REQUIRED' && !overrideRepo) {
            return {
              item: { ...item, executionStatus: 'skipped' as const },
              status: 'NOT_REQUIRED' as const,
              legacyStatus: 'not_required',
              message: `${project.code}: ${item.evidenceNote}`,
              discovery: null,
              sharedPartner: null,
              runtimeHealth: null,
              needsCheckpoint: false,
              checkpointReason: 'oauth_consent' as const,
              checkpointTitle: '',
              checkpointInstructions: '',
              repoToUse: '',
              linkedOnly: false,
              error: null,
            };
          }

          // V3.5.4 Final Hotfix: Handle Owner-confirmed shared platform BEFORE checking !repoToUse
          // so TIM002 inherits verified evidence from TIM004 without duplicating resources or forcing WAITING_CHECKPOINT!
          const sharedPartner = resolveSharedPlatformPartner(store.projects, project);
          if (sharedPartner && !overrideRepo) {
            const inheritedMatrix = computeProjectVerificationMatrix(project, now, {
              partnerProject: sharedPartner.partner,
            });
            const finalSharedStatus: import('./src/types.ts').BatchResolutionStatus = sharedPartner.isLiveVerified
              ? 'VERIFIED'
              : 'READY_FOR_ONE_CLICK';
            return {
              item: {
                ...item,
                status: finalSharedStatus,
                currentRepo: item.currentRepo || '',
                inheritedFrom: sharedPartner.partnerCode,
                inheritedRepo: sharedPartner.partnerRepo,
                inheritedVercelProject: sharedPartner.partnerVercelProjectName,
                vercelProjectName: item.vercelProjectName || sharedPartner.partnerVercelProjectName || null,
                verificationMatrix: inheritedMatrix,
                linkVerified: sharedPartner.isLiveVerified,
                fullOperationalVerified: inheritedMatrix.verifiedDimensionCount === 7,
                executionStatus: sharedPartner.isLiveVerified ? ('verified' as const) : ('linked' as const),
                evidenceNote: sharedPartner.evidenceSummary,
                incompleteReason:
                  inheritedMatrix.verifiedDimensionCount < 7
                    ? `Kế thừa từ ${sharedPartner.partnerCode} (${inheritedMatrix.verifiedDimensionCount}/7 chiều); chưa đủ bằng chứng vận hành đầy đủ.`
                    : null,
                blockerReason: null,
              },
              status: finalSharedStatus,
              legacyStatus: sharedPartner.isLiveVerified ? 'verified' : 'shared_platform_linked',
              message: `${project.code}: ${sharedPartner.evidenceSummary}`,
              discovery: null,
              sharedPartner,
              runtimeHealth: null,
              needsCheckpoint: false,
              checkpointReason: 'oauth_consent' as const,
              checkpointTitle: '',
              checkpointInstructions: '',
              repoToUse: '',
              linkedOnly: !sharedPartner.isLiveVerified,
              error: null,
            };
          }

          if (!repoToUse) {
            return {
              item: { ...item, executionStatus: 'checkpoint' as const },
              status: 'UNKNOWN' as const,
              legacyStatus: 'unknown',
              message: `${project.code}: Thiếu repository chính thức — không thể tự liên kết.`,
              discovery: null,
              sharedPartner: null,
              runtimeHealth: null,
              needsCheckpoint: item.status === 'NEEDS_OWNER_RESOLUTION' || item.status === 'UNKNOWN',
              checkpointReason: 'oauth_consent' as const,
              checkpointTitle: `Chọn repository cho ${project.code}`,
              checkpointInstructions: item.evidenceNote,
              repoToUse: '',
              linkedOnly: false,
              error: null,
            };
          }

          if (item.status === 'NEEDS_OWNER_RESOLUTION' && !overrideRepo) {
            return {
              item: { ...item, executionStatus: 'checkpoint' as const },
              status: 'NEEDS_OWNER_RESOLUTION' as const,
              legacyStatus: 'needs_owner_resolution',
              message: `${project.code}: ${item.evidenceNote}`,
              discovery: null,
              sharedPartner: null,
              runtimeHealth: null,
              needsCheckpoint: true,
              checkpointReason: 'oauth_consent' as const,
              checkpointTitle: `Xác nhận liên kết cho ${project.code}`,
              checkpointInstructions: item.evidenceNote,
              repoToUse,
              linkedOnly: false,
              error: null,
            };
          }

          try {
            const discovery = await discoverProjectFromRepository({
              project,
              repoFullName: repoToUse,
              branch: project.resources?.github.branch || 'main',
              githubToken: ghToken || undefined,
              vercelInventory: vcInventory,
            });
            const urlToProbe =
              discovery.vercelMatch.autoLinkSafe && discovery.vercelMatch.project?.productionUrl
                ? discovery.vercelMatch.project.productionUrl
                : project.resources?.vercel.productionUrl || '';
            const runtimeHealth = verifyLive && urlToProbe ? await checkPublicRuntimeHealth(urlToProbe) : null;

            const ownerConfirmedVercel =
              project.resources?.vercel.source === 'owner_confirmed' &&
              Boolean(project.resources?.vercel.vercelProjectId || project.resources?.vercel.projectName);
            const effectiveDiscoveryVcStatus =
              ownerConfirmedVercel && discovery.vercelMatch.status === 'ambiguous'
                ? 'matched'
                : discovery.vercelMatch.status;
            const isLiveVerified =
              discovery.evidenceLevel === 'live_api' &&
              (effectiveDiscoveryVcStatus !== 'matched' ||
                !discovery.vercelMatch.autoLinkSafe ||
                ownerConfirmedVercel ||
                (Boolean(vcToken) && Boolean(discovery.vercelMatch.project)));

            const finalStatus: import('./src/types.ts').BatchResolutionStatus =
              effectiveDiscoveryVcStatus === 'ambiguous'
                ? 'NEEDS_OWNER_RESOLUTION'
                : isLiveVerified && verifyLive
                ? 'VERIFIED'
                : 'READY_FOR_ONE_CLICK';

            return {
              item: {
                ...item,
                currentRepo: repoToUse,
                status: finalStatus,
                sourceVersion: discovery.sourceVersion,
                profileVersion: discovery.sourceVersion || project.version,
                deploymentVersion: discovery.deploymentVersion,
                versionMismatch: false,
                vercelProjectName:
                  (ownerConfirmedVercel ? project.resources?.vercel.projectName : null) ||
                  discovery.vercelMatch.project?.name ||
                  item.vercelProjectName ||
                  null,
                vercelMatchStatus: effectiveDiscoveryVcStatus,
                vercelMatchRule: discovery.vercelMatch.matchRule || (ownerConfirmedVercel ? 'owner_confirmed' : null),
                vercelAmbiguousReason: effectiveDiscoveryVcStatus === 'ambiguous' ? discovery.vercelMatch.reason : null,
                databaseProvider: discovery.databaseProviders[0]?.provider || item.databaseProvider,
                databaseStatus: discovery.databaseProviders[0]?.status || item.databaseStatus,
                aiMode: discovery.aiProviders[0]?.mode || item.aiMode,
                aiProvider: discovery.aiProviders[0]?.provider || item.aiProvider,
                ciStatus: discovery.ciStatus || 'unknown',
                runtimeHealth: runtimeHealth?.status || item.runtimeHealth || 'unknown',
                lastVerifiedAt: finalStatus === 'VERIFIED' ? now : item.lastVerifiedAt || null,
                linkVerified: finalStatus === 'VERIFIED',
                executionStatus:
                  finalStatus === 'VERIFIED'
                    ? ('verified' as const)
                    : effectiveDiscoveryVcStatus === 'ambiguous'
                    ? ('checkpoint' as const)
                    : ('linked' as const),
                evidenceNote:
                  finalStatus === 'VERIFIED'
                    ? `Đã xác minh & đồng bộ ${repoToUse}${discovery.vercelMatch.project ? ` + Vercel ${discovery.vercelMatch.project.name}` : ownerConfirmedVercel ? ` + Vercel ${project.resources?.vercel.projectName}` : ''}${discovery.sourceVersion ? ` (v${discovery.sourceVersion})` : ''}.`
                    : effectiveDiscoveryVcStatus === 'ambiguous'
                    ? discovery.vercelMatch.reason
                    : `Đã liên kết an toàn ${repoToUse}${discovery.vercelMatch.project && discovery.vercelMatch.autoLinkSafe ? ` + Vercel ${discovery.vercelMatch.project.name}` : ''} (chưa xác minh live đầy đủ${!ghToken ? ' — thiếu GITHUB_TOKEN' : ''}).`,
              },
              status: finalStatus,
              legacyStatus:
                finalStatus === 'VERIFIED'
                  ? 'verified'
                  : finalStatus === 'NEEDS_OWNER_RESOLUTION'
                  ? 'needs_owner_resolution'
                  : 'linked_ready_to_verify',
              message: `${project.code}: ${finalStatus === 'VERIFIED' ? 'Đã xác minh & đồng bộ' : finalStatus === 'NEEDS_OWNER_RESOLUTION' ? discovery.vercelMatch.reason : `Đã liên kết an toàn (${mode}) — chờ xác minh live`}.`,
              discovery,
              sharedPartner: null,
              runtimeHealth,
              needsCheckpoint: finalStatus === 'NEEDS_OWNER_RESOLUTION',
              checkpointReason: 'oauth_consent' as const,
              checkpointTitle: `Chọn Vercel project cho ${project.code}`,
              checkpointInstructions: discovery.vercelMatch.reason,
              repoToUse,
              linkedOnly: finalStatus !== 'VERIFIED',
              error: null,
            };
          } catch (err) {
            return {
              item: {
                ...item,
                status: 'FAILED' as const,
                executionStatus: 'failed' as const,
                accessError: sanitizeResourceError(err),
                evidenceNote: sanitizeResourceError(err),
              },
              status: 'FAILED' as const,
              legacyStatus: 'failed',
              message: `${project.code}: ${sanitizeResourceError(err)}`,
              discovery: null,
              sharedPartner: null,
              runtimeHealth: null,
              needsCheckpoint: false,
              checkpointReason: 'oauth_consent' as const,
              checkpointTitle: '',
              checkpointInstructions: '',
              repoToUse,
              linkedOnly: false,
              error: sanitizeResourceError(err),
            };
          }
        })
      );

      // Persist each batch chunk atomically so Vercel serverless timeouts never lose completed progress!
      await commitStorePatch(() => {
        for (const out of chunkOutcomes) {
          if (!out) continue;
          const target = store.projects.find((p) => p.id === out.item.projectId && !p.isDeleted);
          if (target && out.discovery) {
            applyDiscoveryReportToProject(target, out.discovery, actor, now, {
              syncProfileVersion: true,
              onlySafeVercelAutoLink: true,
              changeAction: 'batch_apply',
            });
            if (out.discovery.vercelMatch.autoLinkSafe && out.discovery.vercelMatch.project && vcToken && verifyLive) {
              target.resources!.vercel.status = 'verified';
              target.resources!.vercel.verifiedAt = now;
              target.resources!.vercel.diagnosis = 'ok';
            }
            if (out.runtimeHealth) {
              target.resources!.runtimeHealth = out.runtimeHealth;
            }
            target.resources!.versionStatus = computeVersionStatus(target);
            target.resources!.verificationMatrix = computeProjectVerificationMatrix(target, now);
            out.item.profileVersion = target.version;
            out.item.versionMismatch = Boolean(target.resources!.versionStatus?.mismatch);
            out.item.verificationMatrix = target.resources!.verificationMatrix;
            target.resources!.suggestedLifecycle = suggestLifecycleStatus(target);
            syncLegacyFieldsFromResources(target);
            syncProjectServicesFromResources(store, target, now);
            if (out.linkedOnly) linkedCount += 1;
          } else if (target && out.sharedPartner) {
            // Persist inherited verification matrix with explicit partner attribution without duplicating resources!
            if (!target.resources) target.resources = createEmptyResourceConfig(actor);
            target.resources.verificationMatrix = computeProjectVerificationMatrix(target, now, {
              partnerProject: out.sharedPartner.partner,
            });
            out.item.verificationMatrix = target.resources.verificationMatrix;
            out.item.fullOperationalVerified = target.resources.verificationMatrix.verifiedDimensionCount === 7;
            target.updatedAt = now;
            sharedLinkedCount += 1;
            if (out.linkedOnly) linkedCount += 1;
          } else if (target && overrideRepoValid(repoOverrides[target.id])) {
            const cleanRepo = validateRepoFullName(repoOverrides[target.id]!).normalized;
            if (!target.resources) target.resources = createEmptyResourceConfig(actor);
            // V3.5.1 Guard: Never overwrite an already-verified link (especially TIM001/TIM003/TIM005/TIM006/TIM009)
            if (target.resources.github.status !== 'verified') {
              const beforeSnap = snapshotMappingResources(target);
              target.resources.github.repoFullName = cleanRepo;
              target.resources.github.status = 'linked_unverified';
              target.resources.github.source = 'owner_confirmed';
              target.resources.verificationMatrix = computeProjectVerificationMatrix(target, now);
              syncLegacyFieldsFromResources(target);
              syncProjectServicesFromResources(store, target, now);
              recordMappingChangeLog(store, {
                projectId: target.id,
                projectCode: target.code,
                projectName: target.name,
                action: 'batch_apply',
                actor,
                reason: `Batch Setup liên kết repository ${cleanRepo} (cần xác minh live API).`,
                before: beforeSnap,
                after: snapshotMappingResources(target),
                at: now,
              });
              linkedCount += 1;
            }
          }

          if (out.needsCheckpoint && target) {
            const chkRes = upsertUniqueCheckpoint(
              store,
              createHumanCheckpoint({
                jobId: job.id,
                projectId: target.id,
                provider: out.discovery?.vercelMatch.status === 'ambiguous' ? 'vercel' : 'github',
                reason: out.checkpointReason,
                title: out.checkpointTitle,
                instructions: out.checkpointInstructions,
              })
            );
            out.item.ownerCheckpointId = chkRes.checkpoint.id;
          }

          resultItems.push(out.item);
          report.push({
            projectId: out.item.projectId,
            projectCode: out.item.projectCode,
            status: out.legacyStatus,
            resolutionStatus: out.status,
            message: out.message,
            missingRequired: out.item.missingRequired,
            proposedChanges: out.item.proposedChanges,
          });
          if (out.status === 'VERIFIED') {
            verifiedCount += 1;
            completedProjectIds.push(out.item.projectId);
          } else if (out.status === 'READY_FOR_ONE_CLICK') {
            readyCount += 1;
            completedProjectIds.push(out.item.projectId);
          } else if (out.status === 'NOT_REQUIRED') {
            completedProjectIds.push(out.item.projectId);
          } else if (out.status === 'FAILED') {
            failedCount += 1;
            remainingProjectIds.push(out.item.projectId);
          } else {
            checkpointCount += 1;
            remainingProjectIds.push(out.item.projectId);
          }
        }
      });
    }

    const totalProcessed = resultItems.length;
    const notRequiredCount = resultItems.filter((i) => i.status === 'NOT_REQUIRED').length;
    const unverifiedLinkedCount = resultItems.filter(
      (i) => i.executionStatus === 'linked' || (i.status === 'READY_FOR_ONE_CLICK' && Boolean(i.currentRepo))
    ).length;
    const failedProjectIds = report
      .filter((r) => r.resolutionStatus === 'FAILED')
      .map((r) => r.projectId);
    const elapsedMs = Date.now() - startedAtMs;

    const executionMetrics = computeBatchExecutionMetrics({
      totalCount: projectIds.length,
      processedCount: totalProcessed,
      verifiedCount,
      unverifiedLinkedCount,
      readyCount,
      notRequiredCount,
      checkpointCount,
      failedCount,
      elapsedMs,
      currentProjectCode: null,
      currentService: null,
    });

    // V3.5.3 Explicit 6-stage aggregate report (never placeholder success)
    const stageResults: import('./src/types.ts').BatchStageResult[] = BATCH_EXECUTION_STAGES.map((st) => {
      if (st === 'DISCOVER') {
        return {
          stage: st,
          status: vcToken || ghToken ? 'completed' : 'partial',
          durationMs: elapsedMs,
          source: vcToken ? 'vercel_api' : ghToken ? 'github_api' : 'local_store',
          evidence: `Đã rà soát ${totalProcessed} hồ sơ${vcInventory.length ? ` · Vercel inventory ${vcInventory.length}` : ' (chưa cấu hình live token)'}.`,
        };
      }
      if (st === 'MATCH') {
        return {
          stage: st,
          status: checkpointCount > 0 ? 'partial' : 'completed',
          durationMs: 0,
          source: 'canonical_registry',
          evidence: `${verifiedCount + readyCount + unverifiedLinkedCount} hồ sơ đủ điều kiện · ${notRequiredCount} không bắt buộc · ${checkpointCount} chờ Owner.`,
        };
      }
      if (st === 'LINK') {
        return {
          stage: st,
          status: linkedCount > 0 || verifiedCount > 0 || sharedLinkedCount > 0 ? 'completed' : 'skipped',
          durationMs: 0,
          source: 'resource_engine',
          evidence: `Đã liên kết an toàn ${linkedCount} hồ sơ${sharedLinkedCount > 0 ? ` · kế thừa nền tảng dùng chung ${sharedLinkedCount}` : ''} (bảo toàn liên kết đã xác minh).`,
        };
      }
      if (st === 'VERIFY') {
        return {
          stage: st,
          status: !verifyLive ? 'skipped' : verifiedCount > 0 ? (failedCount > 0 ? 'partial' : 'completed') : failedCount > 0 ? 'failed' : 'partial',
          durationMs: elapsedMs,
          source: verifyLive ? 'live_api' : 'skipped_by_mode',
          evidence: verifyLive
            ? `${verifiedCount}/${executionMetrics.eligibleCount} dự án đạt xác minh live (${executionMetrics.verificationRatePct}%).`
            : 'Chế độ liên kết an toàn — bỏ qua xác minh live.',
        };
      }
      if (st === 'SYNC') {
        return {
          stage: st,
          status: failedCount > 0 && verifiedCount === 0 ? 'failed' : 'completed',
          durationMs: 0,
          source: 'storage_adapter',
          evidence: `Đã đồng bộ ma trận 7 chiều & nhật ký thay đổi cho ${completedProjectIds.length + remainingProjectIds.length} hồ sơ.`,
        };
      }
      return {
        stage: st,
        status: 'completed',
        durationMs: elapsedMs,
        source: 'batch_engine',
        evidence: `Xử lý ${totalProcessed}/${projectIds.length} (${executionMetrics.processingProgressPct}%) · Xác minh live ${executionMetrics.verificationRatePct}%.`,
      };
    });

    job.stage = 'REPORT';
    job.processedCount = totalProcessed;
    job.verifiedCount = verifiedCount;
    job.readyCount = readyCount;
    job.checkpointCount = checkpointCount;
    job.failedCount = failedCount;
    job.failedProjectIds = failedProjectIds;
    job.executionMetrics = executionMetrics;
    job.stageResults = stageResults;
    job.lastHeartbeatAt = new Date().toISOString();
    // V3.5.3: progressPct tracks PROCESSING progress (44/44 = 100%), while verificationRatePct stays strictly separate!
    job.progressPct = executionMetrics.processingProgressPct;
    job.status =
      failedCount > 0 && verifiedCount === 0 && readyCount === 0
        ? 'failed'
        : failedCount > 0
        ? 'partial_success'
        : checkpointCount > 0
        ? 'waiting_checkpoint'
        : verifiedCount === 0 && readyCount > 0
        ? 'partial_success'
        : 'completed';
    job.checkpointData = {
      remainingProjectIds,
      completedProjectIds,
      failedProjectIds,
      repoOverrides,
      services: services.slice(0, 8),
      mode,
      lastBatchCursor: totalProcessed,
      totalTargetCount: projectIds.length,
    };
    job.summary = `Đã xử lý ${totalProcessed}/${projectIds.length} (${executionMetrics.processingProgressPct}%) · Xác minh live: ${verifiedCount}/${executionMetrics.eligibleCount} (${executionMetrics.verificationRatePct}%) · Liên kết an toàn: ${linkedCount} · Không bắt buộc: ${notRequiredCount} · Chờ Owner: ${checkpointCount} · Lỗi: ${failedCount}.`;
    job.updatedAt = new Date().toISOString();
    job.completedAt = job.status === 'completed' ? job.updatedAt : null;

    await commitStorePatch(() => {
      store.automationJobs = [job, ...(store.automationJobs || [])].slice(0, 120);
      appendAudit(store, {
        actor,
        role,
        action: 'setup.batch_executed',
        resourceType: 'system',
        resourceId: job.id,
        resourceName: `Batch Setup (${totalProcessed} dự án)`,
        detail: job.summary,
        severity: failedCount > 0 ? 'warning' : 'info',
      });
    });

    clearProjectContextCache();
    res.status(201).json({ schemaVersion: SCHEMA_VERSION, job, dryRun: false, executionMetrics, stageResults, report, items: resultItems });
  });

  // --- V3.5.3: Retry Failed Projects Only (re-checks failedProjectIds in place without duplicating completed work) ---
  app.post('/api/jobs/:id/retry-failed', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thử lại dự án lỗi.` });
      return;
    }
    await syncStoreForRead();
    const existing = (store.automationJobs || []).find((j) => j.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy tác vụ để thử lại dự án lỗi.' });
      return;
    }
    const failedIds = existing.failedProjectIds || existing.checkpointData?.failedProjectIds || [];
    if (!failedIds.length) {
      res.json({ ok: true, job: existing, retriedCount: 0, resolvedCount: 0, message: 'Không có dự án lỗi nào cần thử lại.' });
      return;
    }
    const ghToken = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();
    const vcReport = vcToken
      ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null)
      : null;
    const now = new Date().toISOString();
    const stillFailed: string[] = [];
    const resolved: string[] = [];

    for (const pid of failedIds) {
      const project = store.projects.find((p) => p.id === pid && !p.isDeleted);
      if (!project) continue;
      const repo = existing.checkpointData?.repoOverrides?.[pid] || project.resources?.github.repoFullName || '';
      if (!repo) {
        stillFailed.push(pid);
        continue;
      }
      try {
        const disc = await discoverProjectFromRepository({
          project,
          repoFullName: repo,
          branch: project.resources?.github.branch || 'main',
          githubToken: ghToken || undefined,
          vercelInventory: vcReport?.projects || [],
          forceFreshCi: true,
        });
        if (disc.evidenceLevel === 'live_api') {
          await commitStorePatch(() => {
            const target = store.projects.find((p) => p.id === pid && !p.isDeleted);
            if (target) applyDiscoveryReportToProject(target, disc, actor, now, { syncProfileVersion: true, onlySafeVercelAutoLink: true });
          });
          resolved.push(pid);
        } else {
          stillFailed.push(pid);
        }
      } catch {
        stillFailed.push(pid);
      }
    }

    await commitStorePatch(() => {
      const target = (store.automationJobs || []).find((j) => j.id === existing.id);
      if (!target) return;
      target.failedProjectIds = stillFailed;
      target.failedCount = stillFailed.length;
      target.resumedCount = (target.resumedCount || 0) + 1;
      target.lastHeartbeatAt = now;
      target.updatedAt = now;
      target.checkpointData = {
        ...(target.checkpointData || {}),
        failedProjectIds: stillFailed,
        completedProjectIds: [...new Set([...(target.checkpointData?.completedProjectIds || []), ...resolved])],
      };
      target.summary = `[Thử lại dự án lỗi] Đã xử lý ${resolved.length}/${failedIds.length} · Còn lỗi: ${stillFailed.length}.`;
      appendAudit(store, {
        actor,
        role,
        action: 'job.retried_failed',
        resourceType: 'system',
        resourceId: target.id,
        resourceName: `Retry Failed (${failedIds.length})`,
        detail: target.summary,
        severity: stillFailed.length > 0 ? 'warning' : 'info',
      });
    });

    const updated = (store.automationJobs || []).find((j) => j.id === existing.id);
    clearProjectContextCache();
    res.json({ ok: true, job: updated, retriedCount: failedIds.length, resolvedCount: resolved.length, stillFailed });
  });

  function overrideRepoValid(raw?: string): boolean {
    if (!raw || !raw.trim()) return false;
    return Boolean(validateRepoFullName(raw).ok && validateRepoFullName(raw).normalized);
  }

  // --- V3.5.0 TH87: REAL ONE-CLICK RESUME & RECOVERY (re-runs pending/checkpointed steps in place without duplicating job) ---
  app.post('/api/jobs/:id/resume', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tiếp tục job.` });
      return;
    }
    await syncStoreForRead();
    const existing = (store.automationJobs || []).find((j) => j.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy job để tiếp tục.' });
      return;
    }
    const skippedCompleted: string[] = [];
    const resumedSteps: string[] = [];
    const now = new Date().toISOString();
    const ghToken = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    const vcToken = (process.env.VERCEL_TOKEN || '').trim();

    // If this is a batch job with persisted remainingProjectIds, re-check those remaining projects in place
    if (existing.type === 'batch_setup' && existing.checkpointData?.remainingProjectIds?.length) {
      const vcReport = vcToken
        ? await discoverVercelAllTeamsAndProjects(vcToken, { env: process.env }).catch(() => null)
        : null;
      const vcInventory = vcReport?.projects || [];
      const remIds = existing.checkpointData.remainingProjectIds;
      skippedCompleted.push(...(existing.checkpointData.completedProjectIds || []));
      const newlyCompleted: string[] = [];
      const stillRemaining: string[] = [];

      for (const pid of remIds) {
        const project = store.projects.find((p) => p.id === pid && !p.isDeleted);
        if (!project) continue;
        resumedSteps.push(project.code);
        const repo = existing.checkpointData.repoOverrides?.[pid] || project.resources?.github.repoFullName || '';
        if (repo && ghToken) {
          const disc = await discoverProjectFromRepository({
            project,
            repoFullName: repo,
            branch: project.resources?.github.branch || 'main',
            githubToken: ghToken,
            vercelInventory: vcInventory,
          }).catch(() => null);
          if (disc && disc.evidenceLevel === 'live_api') {
            await commitStorePatch(() => {
              const target = store.projects.find((p) => p.id === pid && !p.isDeleted);
              if (target) applyDiscoveryReportToProject(target, disc, actor, now, { syncProfileVersion: true, onlySafeVercelAutoLink: true });
            });
            newlyCompleted.push(pid);
            continue;
          }
        }
        stillRemaining.push(pid);
      }

      await commitStorePatch(() => {
        const target = (store.automationJobs || []).find((j) => j.id === existing.id);
        if (!target) return;
        const completedAll = [...(target.checkpointData?.completedProjectIds || []), ...newlyCompleted];
        target.checkpointData = {
          ...(target.checkpointData || {}),
          completedProjectIds: [...new Set(completedAll)],
          remainingProjectIds: stillRemaining,
        };
        const total = Math.max(1, completedAll.length + stillRemaining.length);
        target.progressPct = Math.round((completedAll.length / total) * 100);
        target.checkpointCount = stillRemaining.length;
        target.status = stillRemaining.length > 0 ? 'waiting_checkpoint' : 'completed';
        target.updatedAt = now;
        if (target.status === 'completed') target.completedAt = now;
        target.summary = `[Resume bởi ${actor}] Giữ nguyên ${skippedCompleted.length} dự án hoàn tất · Đã xử lý thêm ${newlyCompleted.length}/${remIds.length} dự án.`;
        appendAudit(store, {
          actor,
          role,
          action: 'job.resumed',
          resourceType: 'system',
          resourceId: target.id,
          resourceName: `${target.type} (${target.projectCode || target.id})`,
          detail: target.summary,
          severity: 'info',
        });
      });

      const updated = (store.automationJobs || []).find((j) => j.id === existing.id);
      clearProjectContextCache();
      res.json({ job: updated, resumedInPlace: true, duplicateJobCreated: false, skippedCompleted, resumedSteps });
      return;
    }

    await commitStorePatch(() => {
      const target = (store.automationJobs || []).find((j) => j.id === existing.id);
      if (!target) return;
      for (const step of target.steps) {
        if (step.status === 'completed' || step.status === 'skipped') {
          skippedCompleted.push(step.service);
          continue;
        }
        resumedSteps.push(step.service);
        const linkedProj = target.projectId ? store.projects.find((p) => p.id === target.projectId) : null;
        if (linkedProj?.resources && step.service === 'github' && linkedProj.resources.github.status === 'verified') {
          step.status = 'completed';
          step.message = `Đã khôi phục từ trạng thái xác minh hiện hữu (${linkedProj.resources.github.repoFullName}).`;
        } else if (linkedProj?.resources && step.service === 'vercel' && linkedProj.resources.vercel.status === 'verified') {
          step.status = 'completed';
          step.message = `Đã khôi phục từ trạng thái xác minh hiện hữu (${linkedProj.resources.vercel.projectName}).`;
        } else {
          step.status = 'checkpoint';
          step.retries += 1;
          step.message = `Đã thử tiếp tục bước ${step.service} (chờ xác nhận/token thực tế).`;
        }
        step.finishedAt = now;
      }
      const completedCount = target.steps.filter((s) => s.status === 'completed' || s.status === 'skipped').length;
      const checkpointCount = target.steps.filter((s) => s.status === 'checkpoint').length;
      target.progressPct = target.steps.length ? Math.round((completedCount / target.steps.length) * 100) : 100;
      target.status = checkpointCount > 0 ? 'waiting_checkpoint' : 'completed';
      target.updatedAt = now;
      if (target.status === 'completed') target.completedAt = now;
      target.summary = `[Resume bởi ${actor}] Giữ nguyên ${skippedCompleted.length} bước hoàn tất · Thử lại ${resumedSteps.length} bước.`;
      appendAudit(store, {
        actor,
        role,
        action: 'job.resumed',
        resourceType: 'system',
        resourceId: target.id,
        resourceName: `${target.type} (${target.projectCode || target.id})`,
        detail: target.summary,
        severity: 'info',
      });
    });

    const updated = (store.automationJobs || []).find((j) => j.id === existing.id);
    res.json({
      job: updated,
      resumedInPlace: true,
      duplicateJobCreated: false,
      skippedCompleted,
      resumedSteps,
    });
  });

  app.get('/api/jobs', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({ jobs: store.automationJobs || [] });
  });

  app.get('/api/jobs/:id', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const job = (store.automationJobs || []).find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy job.' });
      return;
    }
    res.json({ job });
  });

  app.post('/api/jobs/:id/cancel', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: 'Không có quyền hủy job.' });
      return;
    }
    let cancelledJob = null as (typeof store.automationJobs extends Array<infer T> | undefined ? T : never) | null;
    await commitStorePatch(() => {
      const target = (store.automationJobs || []).find((j) => j.id === req.params.id);
      if (!target) return;
      target.status = 'cancelled';
      target.updatedAt = new Date().toISOString();
      target.summary = `${target.summary} [Đã hủy bởi ${actor}]`.trim();
      cancelledJob = target;
    });
    if (!cancelledJob) {
      res.status(404).json({ error: 'Không tìm thấy job.' });
      return;
    }
    res.json({ job: cancelledJob });
  });

  app.get('/api/checkpoints', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({ checkpoints: store.automationCheckpoints || [] });
  });

  app.post('/api/checkpoints/:id/resolve', async (req: Request, res: Response, next: NextFunction) => {
    const chkExists = (store.automationCheckpoints || []).some((c) => c.id === req.params.id);
    if (!chkExists) {
      next();
      return;
    }
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu/quản trị mới có thể xác nhận checkpoint.' });
      return;
    }
    const decision = req.body?.decision === 'rejected' || req.body?.action === 'cancel' ? 'rejected' : 'approved';
    const rawNote = String(req.body?.note || '').trim().slice(0, 300);
    if (containsPlaintextSecret(rawNote)) {
      res.status(400).json({ error: 'Bị chặn: Không nhập mã OTP, TOTP hoặc mật khẩu vào ghi chú checkpoint.' });
      return;
    }
    const note = redactSecrets(rawNote);
    const chk = (store.automationCheckpoints || []).find((c) => c.id === req.params.id);
    if (!chk) {
      res.status(404).json({ error: 'Không tìm thấy checkpoint.' });
      return;
    }
    chk.status = decision;
    chk.resolvedBy = actor;
    chk.resolvedAt = new Date().toISOString();
    chk.resolutionNote = note || (decision === 'approved' ? 'Owner đã xác nhận tiếp tục.' : 'Owner từ chối thao tác.');
    appendAudit(store, {
      actor,
      role,
      action: `checkpoint.${decision}`,
      resourceType: 'security',
      resourceId: chk.id,
      resourceName: chk.title,
      detail: chk.resolutionNote,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ checkpoint: chk });
  });

  // --- TH71: INTERNAL API GATEWAY (/api/connect/v1/*) ---

  app.get('/api/connect/v1/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      gateway: 'tim-connect-v1',
      version: '1.0.0',
      hubVersion: SCHEMA_VERSION,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/connect/v1/capabilities', (_req: Request, res: Response) => {
    res.json({
      gateway: 'tim-connect-v1',
      authModes: ['scoped_bearer_token', 'hmac_sha256_webhook'],
      replayWindowSec: 300,
      contracts: {
        vinaoffice: VINAOFFICE_VINASHEET_CONTRACT.status,
        vinasheet: VINAOFFICE_VINASHEET_CONTRACT.status,
        socivi: SOCIVI_CONTRACT.status,
      },
      apps: TIM_ECOSYSTEM_APPS,
    });
  });

  app.get('/api/connect/v1/openapi.json', (_req: Request, res: Response) => {
    res.json(generateConnectOpenApiSpec());
  });

  app.get('/api/connect/v1/services', (_req: Request, res: Response) => {
    res.json({ services: getUniversalServiceAdapters() });
  });

  app.get('/api/connect/v1/resources', async (req: Request, res: Response) => {
    const clients = parseConfiguredConnectClients();
    const isProd = getAppMode() === 'production' || process.env.NODE_ENV === 'production';
    const authHeader = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (clients.length === 0 && isProd) {
      // TH85: FAIL-CLOSED in Production!
      res.status(503).json({
        error: 'Chưa cấu hình TIM_CONNECT_CLIENTS_JSON trong môi trường Production (fail-closed).',
        code: 'CONNECT_AUTH_NOT_CONFIGURED',
      });
      return;
    }
    if (clients.length > 0) {
      const client = clients.find(
        (c) => (c.tokenPlainForDev && c.tokenPlainForDev === authHeader) ||
          (c.tokenHash && crypto.createHash('sha256').update(authHeader).digest('hex') === c.tokenHash)
      );
      if (!client || !client.scopes.includes('connect:resources.read')) {
        res.status(401).json({ error: 'Yêu cầu scoped token hợp lệ (scope: connect:resources.read).' });
        return;
      }
      await syncStoreForRead();
      const allowed = client.allowedProjectIds || [];
      const projects = store.projects
        .filter((p) => !p.isDeleted && (allowed.includes('*') || allowed.includes(p.id) || allowed.includes(p.code)))
        .map((p) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          version: p.version,
          status: p.status,
        }));
      res.json({ tenantId: client.tenantId, projects });
      return;
    }
    await syncStoreForRead();
    res.json({
      mode: 'contract_preview',
      note: 'Chưa cấu hình TIM_CONNECT_CLIENTS_JSON — chỉ trả metadata tổng quan (không lộ secret).',
      projectsCount: store.projects.filter((p) => !p.isDeleted).length,
    });
  });

  app.post('/api/connect/v1/events', async (req: Request, res: Response) => {
    const correlationId = String(req.headers['x-correlation-id'] || makeId('corr'));
    const idempotencyKey = String(req.headers['idempotency-key'] || '').trim() || null;
    const rawBody = JSON.stringify(req.body || {});
    const webhookSecret = (process.env.TIM_CONNECT_WEBHOOK_SECRET || '').trim();
    const isProd = getAppMode() === 'production' || process.env.NODE_ENV === 'production';

    if (!webhookSecret && isProd) {
      // TH85: FAIL-CLOSED in Production!
      res.status(503).json({
        error: 'Chưa cấu hình TIM_CONNECT_WEBHOOK_SECRET trong môi trường Production (fail-closed).',
        code: 'CONNECT_AUTH_NOT_CONFIGURED',
        correlationId,
      });
      return;
    }

    if (webhookSecret) {
      const check = verifyConnectWebhookSignature({
        secret: webhookSecret,
        timestampHeader: String(req.headers['x-tim-timestamp'] || ''),
        signatureHeader: String(req.headers['x-tim-signature'] || ''),
        rawBody,
      });
      if (!check.ok) {
        res.status(401).json({ error: check.error, correlationId });
        return;
      }
    }

    const eventType = String(req.body?.eventType || '').trim();
    const sourceApp = String(req.body?.sourceApp || '').trim();
    const tenantId = String(req.body?.tenantId || 'tim').trim();
    if (!eventType || !sourceApp) {
      res.status(400).json({ error: 'Thiếu trường bắt buộc eventType hoặc sourceApp.', correlationId });
      return;
    }

    await syncStoreForRead();
    if (idempotencyKey && (store.connectEvents || []).some((e) => e.idempotencyKey === idempotencyKey)) {
      res.status(409).json({ error: 'Event trùng idempotency-key (đã xử lý trước đó).', correlationId });
      return;
    }

    const evt = {
      id: makeId('evt'),
      eventType: eventType.slice(0, 80),
      sourceApp: sourceApp.slice(0, 50),
      tenantId: tenantId.slice(0, 50),
      correlationId,
      idempotencyKey,
      payload: JSON.parse(redactSecrets(rawBody)) as Record<string, unknown>,
      receivedAt: new Date().toISOString(),
    };

    await commitStorePatch(() => {
      store.connectEvents = [evt, ...(store.connectEvents || [])].slice(0, 150);
      appendAudit(store, {
        actor: `app:${evt.sourceApp}`,
        role: 'ai_agent',
        action: `connect.event:${evt.eventType}`,
        resourceType: 'system',
        resourceId: evt.id,
        resourceName: `${evt.sourceApp} (${evt.tenantId})`,
        detail: `correlationId=${correlationId}`,
        severity: 'info',
      });
    });

    res.status(202).json({ accepted: true, eventId: evt.id, correlationId });
  });

  app.get('/api/connect/v1/jobs', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({ jobs: store.automationJobs || [] });
  });

  app.get('/api/connect/v1/jobs/:id', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const job = (store.automationJobs || []).find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy job.' });
      return;
    }
    res.json({ job });
  });

  // Owner bulk approval for Smart Auto Mapping (NEVER overwrites verified links unless force=true)
  app.post('/api/portfolio/smart-mappings/approve', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền phê duyệt liên kết hàng loạt.` });
      return;
    }
    const items = Array.isArray(req.body?.items) ? (req.body.items as Array<{ projectId: string; repositoryId: string; force?: boolean }>) : [];
    if (!items.length) {
      res.status(400).json({ error: 'Chưa chọn liên kết nào để phê duyệt.' });
      return;
    }
    const now = new Date().toISOString();
    let approved = 0;
    let skippedVerified = 0;
    let skippedMissing = 0;

    for (const item of items.slice(0, 100)) {
      const project = store.projects.find((p) => p.id === item.projectId && !p.isDeleted);
      const repo = store.repositories.find((r) => r.id === item.repositoryId);
      if (!project || !repo) {
        skippedMissing += 1;
        continue;
      }
      if (!project.resources) project.resources = createEmptyResourceConfig(actor);
      if (project.resources.github.status === 'verified' && !item.force) {
        skippedVerified += 1;
        continue;
      }
      project.resources.github = {
        ...project.resources.github,
        repoFullName: repo.fullName,
        branch: repo.defaultBranch || 'main',
        repositoryId: repo.id,
        status: 'linked_unverified',
        verifiedAt: null,
        latestCommitSha: repo.latestCommitSha || null,
        ciStatus: repo.buildStatus || 'unknown',
        lastError: null,
        source: 'owner_confirmed',
      };
      project.resources.updatedAt = now;
      project.resources.updatedBy = actor;
      project.updatedAt = now;
      if (!project.services.includes('github')) project.services.push('github');
      syncLegacyFieldsFromResources(project);

      const existingLink = store.projectRepositoryLinks.find(
        (l) => l.projectId === project.id && l.repositoryId === repo.id
      );
      if (existingLink) {
        existingLink.role = 'primary';
        existingLink.status = 'suggested';
        existingLink.updatedBy = actor;
        existingLink.updatedAt = now;
      } else {
        store.projectRepositoryLinks.unshift({
          id: makeId('prl'),
          projectId: project.id,
          repositoryId: repo.id,
          role: 'primary',
          confidence: 95,
          status: 'suggested',
          reason: 'Owner phê duyệt từ Smart Auto Mapping (chờ xác minh API live).',
          updatedBy: actor,
          updatedAt: now,
        });
      }
      approved += 1;
    }

    clearProjectContextCache();
    appendAudit(store, {
      actor,
      role,
      action: 'portfolio.smart_mapping_approved',
      resourceType: 'project',
      resourceId: 'smart-mapping',
      resourceName: 'Smart Auto Mapping',
      detail: `Owner phê duyệt ${approved} liên kết · bỏ qua ${skippedVerified} liên kết đã xác minh · ${skippedMissing} không tìm thấy.`,
      severity: 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ approved, skippedVerified, skippedMissing });
  });

  // Duplicate project
  app.post('/api/projects/:id/duplicate', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền nhân bản dự án.` });
      return;
    }

    const src = store.projects.find((p) => p.id === req.params.id);
    if (!src) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }

    const now = new Date().toISOString();
    const copy: Project = {
      ...structuredClone(src),
      id: makeId('prj'),
      code: `${src.code}-CLONE`,
      name: `${src.name} (Copy)`,
      repository: '',
      domain: '',
      deploymentUrl: '',
      status: 'PLANNING',
      favorite: false,
      isDeleted: false,
      deletedAt: null,
      lifecycleHistory: [
        {
          from: null,
          to: 'PLANNING',
          at: now,
          by: actor,
          note: `Nhân bản từ hồ sơ ${src.code} (${src.name})`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    store.projects.unshift(copy);
    appendAudit(store, {
      actor,
      role,
      action: 'project.duplicated',
      resourceType: 'project',
      resourceId: copy.id,
      resourceName: copy.name,
      detail: `Nhân bản cấu trúc từ ${src.name} (không sao chép tài nguyên production hay URL thật).`,
      severity: 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(copy);
  });

  // Soft delete -> Recycle Bin
  app.post('/api/projects/:id/soft-delete', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xóa dự án.` });
      return;
    }

    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }

    const now = new Date().toISOString();
    project.isDeleted = true;
    project.deletedAt = now;
    project.updatedAt = now;

    appendAudit(store, {
      actor,
      role,
      action: 'project.soft_deleted',
      resourceType: 'project',
      resourceId: project.id,
      resourceName: project.name,
      detail: 'Chuyển vào Thùng rác nội bộ. Tài nguyên bên ngoài (GitHub/Vercel/Supabase/Base44) KHÔNG bị tác động.',
      severity: 'warning',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(project);
  });

  // Restore from Recycle Bin
  app.post('/api/projects/:id/restore', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền khôi phục dự án.` });
      return;
    }

    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }

    project.isDeleted = false;
    project.deletedAt = null;
    project.updatedAt = new Date().toISOString();

    appendAudit(store, {
      actor,
      role,
      action: 'project.restored',
      resourceType: 'project',
      resourceId: project.id,
      resourceName: project.name,
      detail: 'Khôi phục dự án từ Thùng rác.',
      severity: 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(project);
  });

  // Permanent internal delete (Owner only + explicit confirm flag)
  app.delete('/api/projects/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canDeletePermanently) {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu (Owner) mới có quyền xóa vĩnh viễn hồ sơ nội bộ.' });
      return;
    }

    if (req.body?.confirmInternalOnly !== true) {
      res.status(400).json({ error: 'Cần xác nhận chỉ xóa hồ sơ nội bộ trên TIM TECH HUB.' });
      return;
    }

    const idx = store.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }

    const [removed] = store.projects.splice(idx, 1);
    store.relationships = store.relationships.filter(
      (r) => r.sourceId !== removed.id && r.targetId !== removed.id
    );

    appendAudit(store, {
      actor,
      role,
      action: 'project.permanently_deleted',
      resourceType: 'project',
      resourceId: removed.id,
      resourceName: removed.name,
      detail: 'Xóa vĩnh viễn hồ sơ nội bộ trên TIM TECH HUB. Không xóa repo GitHub, Vercel, Supabase hay Base44.',
      severity: 'critical',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true, id: removed.id });
  });

  // Bulk project actions
  app.post('/api/projects/bulk', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thực hiện thao tác hàng loạt.` });
      return;
    }

    const { ids, action } = req.body as {
      ids: string[];
      action: 'archive' | 'pause' | 'resume' | 'soft_delete' | 'restore';
    };
    if (!Array.isArray(ids) || !ids.length) {
      res.status(400).json({ error: 'Chưa chọn dự án nào.' });
      return;
    }

    const now = new Date().toISOString();
    let count = 0;

    for (const id of ids) {
      const p = store.projects.find((item) => item.id === id);
      if (!p) continue;
      count++;
      if (action === 'archive') {
        p.lifecycleHistory.push({ from: p.status, to: 'ARCHIVED', at: now, by: actor, note: 'Thao tác lưu trữ hàng loạt' });
        p.status = 'ARCHIVED';
      } else if (action === 'pause') {
        if (p.status !== 'PAUSED') {
          p.previousStatus = p.status;
          p.lifecycleHistory.push({ from: p.status, to: 'PAUSED', at: now, by: actor, note: 'Tạm dừng hàng loạt' });
          p.status = 'PAUSED';
        }
      } else if (action === 'resume') {
        if (p.status === 'PAUSED') {
          const target = p.previousStatus || 'DEVELOPMENT';
          p.lifecycleHistory.push({ from: 'PAUSED', to: target, at: now, by: actor, note: 'Tiếp tục hàng loạt' });
          p.status = target;
        }
      } else if (action === 'soft_delete') {
        p.isDeleted = true;
        p.deletedAt = now;
      } else if (action === 'restore') {
        p.isDeleted = false;
        p.deletedAt = null;
      }
      p.updatedAt = now;
    }

    appendAudit(store, {
      actor,
      role,
      action: `project.bulk_${action}`,
      resourceType: 'project',
      resourceId: `${count}_items`,
      resourceName: `${count} dự án`,
      detail: `Thực hiện thao tác hàng loạt "${action}" trên ${count} dự án.`,
      severity: action === 'soft_delete' ? 'warning' : 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true, count });
  });

  // Import CSV/JSON projects with duplicate detection
  app.post('/api/projects/import', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền nhập dữ liệu dự án.` });
      return;
    }

    const { rows } = req.body as {
      rows: Array<{
        code?: string;
        name: string;
        category?: string;
        industry?: string;
        status?: LifecycleStatus;
        description?: string;
      }>;
    };

    if (!Array.isArray(rows) || !rows.length) {
      res.status(400).json({ error: 'Không có dữ liệu hợp lệ để nhập.' });
      return;
    }

    const now = new Date().toISOString();
    const created: Project[] = [];
    const skipped: string[] = [];

    for (const row of rows) {
      const name = String(row.name || '').trim();
      if (!name) continue;
      const code = String(row.code || '').trim().toUpperCase();
      const dup = store.projects.find(
        (p) =>
          p.name.toLowerCase() === name.toLowerCase() ||
          (code && p.code.toUpperCase() === code)
      );
      if (dup) {
        skipped.push(name);
        continue;
      }
      const status: LifecycleStatus = row.status || 'PLANNING';
      const project: Project = {
        id: makeId('prj'),
        code: code || `TIM-${name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4)}`,
        name,
        description: String(row.description || 'Dự án nhập từ CSV/Excel').trim(),
        descriptionEn: String(row.description || 'Imported project record').trim(),
        category: String(row.category || 'Custom Project').trim(),
        industry: String(row.industry || 'Technology').trim(),
        businessModel: 'SaaS',
        owner: actor,
        team: [actor],
        repository: '',
        domain: '',
        deploymentUrl: '',
        techStack: ['TypeScript'],
        environments: ['development'],
        services: ['github', 'vercel'],
        dependencies: [],
        version: '0.1.0-exp',
        status,
        priority: 'medium',
        progress: 10,
        budgetUsd: 1000,
        operatingCostUsd: 0,
        tags: ['Imported'],
        favorite: false,
        templateId: 'tpl-custom',
        docsCount: 0,
        promptsCount: 0,
        customFields: [],
        lifecycleHistory: [{ from: null, to: status, at: now, by: actor, note: 'Nhập từ tệp CSV' }],
        readiness: buildDefaultReadiness(status),
        isDeleted: false,
        deletedAt: null,
        approvalRequiredForProd: true,
        createdAt: now,
        updatedAt: now,
      };
      store.projects.unshift(project);
      created.push(project);
    }

    appendAudit(store, {
      actor,
      role,
      action: 'project.imported',
      resourceType: 'project',
      resourceId: 'csv_import',
      resourceName: `Import ${created.length} dự án`,
      detail: `Nhập mới ${created.length} dự án, bỏ qua ${skipped.length} bản ghi trùng lặp (không ghi đè).`,
      severity: 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ createdCount: created.length, skippedDuplicates: skipped });
  });

  // Relationships
  app.post('/api/relationships', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền sửa sơ đồ quan hệ.` });
      return;
    }
    const body = req.body as Partial<ProjectRelationship>;
    if (!body.sourceId || !body.targetId || body.sourceId === body.targetId) {
      res.status(400).json({ error: 'Vui lòng chọn hai dự án khác nhau.' });
      return;
    }
    const rel: ProjectRelationship = {
      id: makeId('rel'),
      sourceId: body.sourceId,
      targetId: body.targetId,
      type: body.type || 'dependency',
      label: String(body.label || 'Liên kết hệ sinh thái').trim(),
      sharedServiceId: body.sharedServiceId,
      createdAt: new Date().toISOString(),
    };
    store.relationships.push(rel);
    appendAudit(store, {
      actor,
      role,
      action: 'relationship.created',
      resourceType: 'project',
      resourceId: rel.id,
      resourceName: rel.label,
      detail: `Thêm quan hệ ${rel.type} giữa ${rel.sourceId} và ${rel.targetId}.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(rel);
  });

  app.delete('/api/relationships/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xóa liên kết.` });
      return;
    }
    store.relationships = store.relationships.filter((r) => r.id !== req.params.id);
    appendAudit(store, {
      actor,
      role,
      action: 'relationship.deleted',
      resourceType: 'project',
      resourceId: req.params.id,
      resourceName: req.params.id,
      detail: 'Gỡ liên kết giữa hai dự án.',
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true });
  });

  // Service Adapter actions (honest — never fakes external OAuth connection!)
  app.post('/api/services/:id/action', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const service = store.services.find((s) => s.id === req.params.id);
    if (!service) {
      res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });
      return;
    }

    const { action } = req.body as { action: 'test' | 'discover' | 'disconnect' };
    const now = new Date().toISOString();

    let message = '';
    let connected = false;
    let isRealCheck = false;

    if (service.id === 'gemini' && action === 'test') {
      isRealCheck = true;
      connected = Boolean(process.env.GEMINI_API_KEY?.trim());
      service.lastTestedAt = now;
      service.status = connected ? 'configured' : 'not_connected';
      service.lastTestResult = connected
        ? 'Server-side GEMINI_API_KEY đã sẵn sàng (dùng nút Probe để kiểm tra gọi API thật).'
        : 'Chưa phát hiện biến môi trường GEMINI_API_KEY trên máy chủ.';
      message = service.lastTestResult;
    } else if (service.id === 'supabase' && action === 'test') {
      isRealCheck = true;
      const probe = await storageAdapter.probeHealth(true);
      connected = probe.healthy && storageAdapter.getRuntimeInfo().persistenceMode === 'supabase_postgres';
      service.lastTestedAt = now;
      service.status = connected ? 'connected' : storageAdapter.getRuntimeInfo().supabaseConfigured ? 'error' : 'not_connected';
      service.lastTestResult = connected
        ? `Đã xác minh kết nối Supabase PostgreSQL (v${probe.version}).`
        : probe.error || 'Chưa cấu hình SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.';
      message = service.lastTestResult;
    } else if (service.id === 'github' && action === 'test') {
      isRealCheck = true;
      const hasToken = Boolean(process.env.GITHUB_TOKEN?.trim());
      connected = false;
      service.lastTestedAt = now;
      service.status = hasToken ? 'configured' : 'not_connected';
      service.lastTestResult = hasToken
        ? 'Đã phát hiện GITHUB_TOKEN phía máy chủ (chạy Probe để xác minh quyền thật).'
        : 'Chưa cấu hình GITHUB_TOKEN phía máy chủ.';
      message = service.lastTestResult;
    } else if (service.id === 'vercel' && action === 'test') {
      isRealCheck = true;
      const hasToken = Boolean(process.env.VERCEL_TOKEN?.trim());
      connected = false;
      service.lastTestedAt = now;
      service.status = hasToken ? 'configured' : 'not_connected';
      service.lastTestResult = hasToken
        ? 'Đã phát hiện VERCEL_TOKEN phía máy chủ (chạy Probe để xác minh quyền thật).'
        : 'Chưa cấu hình VERCEL_TOKEN phía máy chủ.';
      message = service.lastTestResult;
    } else if ((service.id === 'openai' || service.id === 'anthropic') && action === 'test') {
      isRealCheck = true;
      const hasKey =
        service.id === 'openai'
          ? Boolean(process.env.OPENAI_API_KEY?.trim())
          : Boolean(process.env.ANTHROPIC_API_KEY?.trim());
      service.lastTestedAt = now;
      service.status = hasKey ? 'configured' : 'not_connected';
      service.lastTestResult = hasKey
        ? `Đã phát hiện API key của ${service.name} phía máy chủ (chạy Probe để xác minh thật).`
        : `Chưa cấu hình API key của ${service.name} phía máy chủ.`;
      message = service.lastTestResult;
    } else if (action === 'disconnect') {
      service.status = service.apiCapable ? 'not_connected' : 'manual_only';
      service.lastTestResult = 'Đã ngắt tham chiếu kết nối.';
      message = service.lastTestResult;
    } else if (action === 'discover') {
      message = `Chưa thể quét tài nguyên thật từ ${service.name} vì chưa được cấp quyền OAuth/API. Vui lòng hoàn tất cấu hình thủ công hoặc cung cấp quyền đọc tối thiểu.`;
      service.lastTestedAt = now;
      service.lastTestResult = 'Yêu cầu cấp quyền OAuth/API';
    } else {
      message = service.apiCapable
        ? `Chưa kết nối tới ${service.name}. Hệ thống không giả lập kết nối thành công — vui lòng cấp quyền OAuth/API trong môi trường triển khai.`
        : `${service.name} chưa hỗ trợ API quản trị tự động; vui lòng thực hiện theo hướng dẫn cấu hình thủ công.`;
      service.lastTestedAt = now;
      service.lastTestResult = message;
    }

    appendAudit(store, {
      actor,
      role,
      action: `service.${action}`,
      resourceType: 'service',
      resourceId: service.id,
      resourceName: service.name,
      detail: message,
      severity: 'info',
    });

    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    const isProd = getAppMode() === 'production';
    res.json({
      service,
      connected,
      message,
      simulated: isProd ? false : !isRealCheck && service.id !== 'gemini',
    });
  });

  // Environment variable registry (blocks plaintext secrets!)
  app.post('/api/env-vars', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canManageSecretsMeta && role !== 'developer') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thêm biến môi trường.` });
      return;
    }

    const body = req.body as Partial<EnvVarEntry>;
    const key = String(body.key || '').trim().toUpperCase();
    const secretRef = String(body.secretRef || '').trim();

    if (!key) {
      res.status(400).json({ error: 'Tên biến môi trường là bắt buộc.' });
      return;
    }
    if (containsPlaintextSecret(secretRef) || containsPlaintextSecret(key)) {
      res.status(400).json({
        error: 'Bị chặn: Không được lưu API key, mật khẩu hoặc connection string dạng plaintext. Chỉ nhập đường dẫn tham chiếu secret vault (ví dụ: vault://project/env/key).',
      });
      return;
    }

    const entry: EnvVarEntry = {
      id: makeId('env'),
      projectId: String(body.projectId || store.projects[0]?.id || ''),
      key,
      environment: body.environment || 'development',
      scope: body.scope || 'secret_ref',
      status: body.status || 'missing',
      vaultProvider: String(body.vaultProvider || 'Provider Secret Store'),
      secretRef: secretRef || `vault://ref/${key.toLowerCase()}`,
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    store.envVars.unshift(entry);
    appendAudit(store, {
      actor,
      role,
      action: 'env_var.created',
      resourceType: 'env_var',
      resourceId: entry.id,
      resourceName: entry.key,
      detail: `Đăng ký tham chiếu biến ${entry.key} (${entry.environment}) — không lưu giá trị plaintext.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(entry);
  });

  app.put('/api/env-vars/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canManageSecretsMeta && role !== 'developer') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền cập nhật biến môi trường.` });
      return;
    }
    const item = store.envVars.find((e) => e.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Không tìm thấy biến môi trường.' });
      return;
    }
    if (req.body.secretRef && containsPlaintextSecret(String(req.body.secretRef))) {
      res.status(400).json({ error: 'Bị chặn: Phát hiện chuỗi bí mật plaintext.' });
      return;
    }
    Object.assign(item, req.body, {
      id: item.id,
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    });
    appendAudit(store, {
      actor,
      role,
      action: 'env_var.updated',
      resourceType: 'env_var',
      resourceId: item.id,
      resourceName: item.key,
      detail: `Cập nhật trạng thái tham chiếu biến ${item.key} -> ${item.status}.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(item);
  });

  app.delete('/api/env-vars/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canManageSecretsMeta) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xóa biến môi trường.` });
      return;
    }
    const idx = store.envVars.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy.' });
      return;
    }
    const [removed] = store.envVars.splice(idx, 1);
    appendAudit(store, {
      actor,
      role,
      action: 'env_var.deleted',
      resourceType: 'env_var',
      resourceId: removed.id,
      resourceName: removed.key,
      detail: `Gỡ đăng ký metadata biến ${removed.key}.`,
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true });
  });

  // Approvals
  app.post('/api/approvals', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const body = req.body as Partial<ApprovalRequest>;
    if (!body.title || !body.projectId) {
      res.status(400).json({ error: 'Tiêu đề và dự án là bắt buộc.' });
      return;
    }
    const approval: ApprovalRequest = {
      id: makeId('apr'),
      title: String(body.title).trim(),
      projectId: body.projectId,
      serviceId: body.serviceId,
      actionType: body.actionType || 'production_deploy',
      riskLevel: body.riskLevel || 'high',
      status: 'pending',
      requestedBy: actor,
      requestedAt: new Date().toISOString(),
      changePlan:
        Array.isArray(body.changePlan) && body.changePlan.length
          ? body.changePlan
          : ['Rà soát kế hoạch thay đổi', 'Sao lưu trước thao tác', 'Kiểm tra sau thực hiện'],
      rollbackPlan: String(body.rollbackPlan || 'Khôi phục về cấu hình trước đó.'),
      simulated: true,
    };
    store.approvals.unshift(approval);
    appendAudit(store, {
      actor,
      role,
      action: 'approval.requested',
      resourceType: 'approval',
      resourceId: approval.id,
      resourceName: approval.title,
      detail: `Tạo yêu cầu phê duyệt mức rủi ro ${approval.riskLevel}.`,
      severity: approval.riskLevel === 'critical' ? 'critical' : 'warning',
      simulated: true,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(approval);
  });

  app.post('/api/approvals/:id/decide', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canApproveProd) {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu (Owner) mới được phê duyệt hoặc từ chối tác vụ rủi ro cao.' });
      return;
    }
    const apr = store.approvals.find((a) => a.id === req.params.id);
    if (!apr) {
      res.status(404).json({ error: 'Không tìm thấy yêu cầu phê duyệt.' });
      return;
    }
    const { decision, note } = req.body as { decision: 'approved' | 'rejected' | 'rolled_back'; note?: string };
    apr.status = decision;
    apr.decidedBy = actor;
    apr.decidedAt = new Date().toISOString();
    apr.decisionNote = String(note || '').trim();

    appendAudit(store, {
      actor,
      role,
      action: `approval.${decision}`,
      resourceType: 'approval',
      resourceId: apr.id,
      resourceName: apr.title,
      detail: `Quyết định: ${decision}${apr.decisionNote ? ` — ${apr.decisionNote}` : ''}. (Mô phỏng, không tác động tài khoản thật.)`,
      severity: decision === 'approved' ? 'warning' : 'info',
      simulated: true,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(apr);
  });

  // Testing Center (Simulated checks clearly labeled)
  app.post('/api/tests/run', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const { projectId, category } = req.body as { projectId: string; category: TestCategory };
    const project = store.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }

    const projectEnvs = store.envVars.filter((e) => e.projectId === projectId);
    const hasMissingEnv = projectEnvs.some((e) => e.status === 'missing');
    const now = new Date().toISOString();

    let status: TestRun['status'] = 'passed';
    let summary = 'Mô phỏng kiểm tra hoàn tất ở chế độ trải nghiệm cô lập.';
    let errorDetail: string | undefined;

    if (category === 'payment_sandbox' && hasMissingEnv) {
      status = 'warning';
      summary = 'Phát hiện biến môi trường thanh toán đang thiếu trên Environment Registry.';
    } else if (category === 'database_connection' || category === 'email' || category === 'storage') {
      status = 'warning';
      summary = 'Dịch vụ bên ngoài chưa kết nối OAuth/API thật — chỉ hoàn tất kiểm tra cấu trúc mô phỏng.';
    } else if (category === 'domain' && !project.domain) {
      status = 'failed';
      summary = 'Dự án chưa gắn tên miền thực tế.';
      errorDetail = 'Domain field is empty in Project 360 profile.';
    } else if (category === 'ssl' && !project.domain) {
      status = 'failed';
      summary = 'Không thể xác minh chứng chỉ SSL khi chưa có tên miền.';
      errorDetail = 'No domain configured for TLS handshake check.';
    }

    const run: TestRun = {
      id: makeId('tst'),
      projectId,
      category,
      name: `${category.replace(/_/g, ' ').toUpperCase()} — ${project.code}`,
      status,
      durationMs: 120 + Math.floor(Math.random() * 260),
      executedAt: now,
      simulated: true,
      summary,
      errorDetail,
    };
    store.testRuns.unshift(run);

    appendAudit(store, {
      actor,
      role,
      action: 'test.simulated_run',
      resourceType: 'test',
      resourceId: run.id,
      resourceName: run.name,
      detail: `Chạy kiểm thử mô phỏng (${status}): ${summary}`,
      severity: status === 'failed' ? 'warning' : 'info',
      simulated: true,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(run);
  });

  // Prompts & Docs Hub
  app.post('/api/prompts', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thêm tài liệu/prompt.` });
      return;
    }
    const body = req.body as Partial<PromptDoc>;
    if (!body.title || !body.content) {
      res.status(400).json({ error: 'Tiêu đề và nội dung là bắt buộc.' });
      return;
    }
    if (containsPlaintextSecret(body.content)) {
      res.status(400).json({
        error: 'Bị chặn: Phát hiện chuỗi giống API key hoặc thông tin xác thực trong prompt. Không được lưu credentials trong tài liệu.',
      });
      return;
    }
    const doc: PromptDoc = {
      id: makeId('prm'),
      projectId: body.projectId || null,
      kind: body.kind || 'tech_doc',
      title: String(body.title).trim(),
      version: String(body.version || '1.0.0').trim(),
      tags: Array.isArray(body.tags) ? body.tags : [],
      content: String(body.content).trim(),
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    store.prompts.unshift(doc);
    appendAudit(store, {
      actor,
      role,
      action: 'prompt.created',
      resourceType: 'prompt',
      resourceId: doc.id,
      resourceName: doc.title,
      detail: `Lưu ${doc.kind} phiên bản ${doc.version}.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(doc);
  });

  app.delete('/api/prompts/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xóa tài liệu.` });
      return;
    }
    const idx = store.prompts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy.' });
      return;
    }
    const [removed] = store.prompts.splice(idx, 1);
    appendAudit(store, {
      actor,
      role,
      action: 'prompt.deleted',
      resourceType: 'prompt',
      resourceId: removed.id,
      resourceName: removed.title,
      detail: 'Xóa tài liệu/prompt khỏi thư viện.',
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true });
  });

  // Setup Wizard Acceptance Report (honest live/partial/simulated status from actual project resources)
  app.post('/api/wizard/accept', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const body = req.body as Omit<SetupAcceptanceReport, 'id' | 'createdAt' | 'createdBy'>;
    const project = store.projects.find((p) => p.id === body.projectId);
    const prjRes = project?.resources;
    const states = prjRes
      ? [
          { key: 'github', st: prjRes.github.status },
          { key: 'vercel', st: prjRes.vercel.status },
          { key: 'supabase', st: prjRes.supabase.status },
          { key: 'gemini', st: prjRes.gemini.status },
        ]
      : [];
    const verifiedCount = states.filter((s) => s.st === 'verified').length;
    const mode: SetupAcceptanceReport['mode'] =
      verifiedCount === states.length && states.length === 4 && (body.missingEnvCount || 0) === 0
        ? 'live_verified'
        : verifiedCount > 0
        ? 'partial_verified'
        : 'simulated';
    const evidenceSummary = states.map((s) => `${s.key.toUpperCase()}:${s.st}`).join(' · ');

    const report: SetupAcceptanceReport = {
      id: makeId('rpt'),
      projectId: body.projectId,
      serviceIds: body.serviceIds || [],
      simulated: mode === 'simulated',
      mode,
      checklistCompleted: body.checklistCompleted || 0,
      checklistTotal: body.checklistTotal || 0,
      missingEnvCount: body.missingEnvCount || 0,
      evidenceSummary,
      summary: String(
        body.summary ||
          `Báo cáo nghiệm thu (${mode === 'live_verified' ? 'ĐÃ XÁC MINH THỰC TẾ' : mode === 'partial_verified' ? 'XÁC MINH MỘT PHẦN' : 'CHƯA XÁC MINH LIVE'}) cho ${project?.code || body.projectId}: ${verifiedCount}/4 tài nguyên verified, ${body.missingEnvCount || 0} env thiếu.`
      ),
      createdAt: new Date().toISOString(),
      createdBy: actor,
    };
    store.acceptanceReports.unshift(report);
    appendAudit(store, {
      actor,
      role,
      action: 'wizard.report_saved',
      resourceType: 'wizard',
      resourceId: report.id,
      resourceName: `Nghiệm thu ${project?.code || report.projectId}`,
      detail: `Chế độ: ${mode} · ${evidenceSummary} · ${report.checklistCompleted}/${report.checklistTotal} checklist.`,
      severity: 'info',
      simulated: report.simulated,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(report);
  });

  // Real Server-Side Gemini AI Operations Center
  app.post('/api/ai/run', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canRunAiOps) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy tác vụ AI Operations.` });
      return;
    }

    const { projectId, type, title, prompt } = req.body as {
      projectId: string | null;
      type: AiTask['type'];
      title: string;
      prompt: string;
    };

    const userPrompt = String(prompt || '').trim();
    if (!userPrompt) {
      res.status(400).json({ error: 'Nội dung yêu cầu tác vụ AI là bắt buộc.' });
      return;
    }
    if (containsPlaintextSecret(userPrompt)) {
      res.status(400).json({
        error: 'Bị chặn: Không được gửi API key, mật khẩu hoặc connection string vào AI prompt.',
      });
      return;
    }

    const project = projectId ? store.projects.find((p) => p.id === projectId) : undefined;
    const projectEnvs = project
      ? store.envVars.filter((e) => e.projectId === project.id).map((e) => `${e.key} (${e.environment}: ${e.status})`)
      : [];
    const connectedServices = store.services
      .filter((s) => s.status === 'connected' || s.status === 'configured')
      .map((s) => s.name);

    const task: AiTask = {
      id: makeId('ai'),
      projectId: projectId || null,
      type: type || 'configuration_planning',
      title: String(title || `${type} task`).trim(),
      prompt: userPrompt,
      tools: ['Project Registry Reader', 'Env Metadata Scanner', 'Gemini Server API'],
      permissionScope: 'Read-only metadata (Zero secret access, zero external mutation)',
      status: 'running',
      createdBy: actor,
      createdAt: new Date().toISOString(),
    };

    const contextLines = [
      `Ecosystem: TIM TECH HUB (20 seed projects, experience_demo mode).`,
      `Active services with config/server access: ${connectedServices.join(', ') || 'None'}.`,
      project
        ? [
            `Selected project: ${project.name} (${project.code})`,
            `Category: ${project.category} | Status: ${project.status} | Progress: ${project.progress}%`,
            `Tech stack: ${project.techStack.join(', ')}`,
            `Linked services: ${project.services.join(', ')}`,
            `Env metadata (names/statuses only, no secrets): ${projectEnvs.join(', ') || 'None registered'}`,
            `Readiness items: ${project.readiness.map((r) => `${r.label}: ${r.stage}`).join('; ')}`,
          ].join('\n')
        : 'Scope: Entire TIM ecosystem overview.',
    ].join('\n');

    try {
      const result = await runGeminiGenerateContent({
        system:
          'Bạn là kỹ sư kiến trúc trưởng vận hành nền tảng TIM TECH HUB. Hãy trả lời ngắn gọn, có cấu trúc rõ ràng, thực tế bằng tiếng Việt (hoặc theo ngôn ngữ câu hỏi). Luôn phân biệt rõ việc đã kết nối thật và việc chưa kết nối/cần cấp quyền. Tuyệt đối không yêu cầu người dùng gửi mật khẩu, OTP hoặc API key, và không tuyên bố có thể điều khiển máy tính người dùng hay tài khoản bên ngoài chưa được cấp quyền.',
        prompt: `${contextLines}\n\nTask type: ${task.type}\nUser request:\n${userPrompt}`,
        timeoutMs: 30_000,
        baseUrl: geminiBaseUrl,
        requireText: true,
      });

      task.status = 'completed';
      task.result = result.text;
      task.modelUsed = result.model;
      task.completedAt = new Date().toISOString();

      store.aiTasks.unshift(task);
      appendAudit(store, {
        actor,
        role,
        action: 'ai_task.completed',
        resourceType: 'ai_task',
        resourceId: task.id,
        resourceName: task.title,
        detail: `Hoàn tất tác vụ AI (${task.type}) bằng ${result.model} trên metadata chỉ đọc.`,
        severity: 'info',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(201).json(task);
    } catch (err) {
      const gwErr = normalizeGatewayError(err, 'Gemini');
      task.status = 'failed';
      task.result = gwErr.message;
      task.completedAt = new Date().toISOString();
      store.aiTasks.unshift(task);
      appendAudit(store, {
        actor,
        role,
        action: 'ai_task.failed',
        resourceType: 'ai_task',
        resourceId: task.id,
        resourceName: task.title,
        detail: `Tác vụ AI lỗi [${gwErr.code}]: ${gwErr.message}`,
        severity: 'warning',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      const statusCode =
        gwErr.code === 'NOT_CONFIGURED' ? 503 :
        gwErr.code === 'QUOTA_429' ? 429 :
        gwErr.code === 'TIMEOUT' ? 504 :
        502;
      res.status(statusCode).json({
        error: gwErr.message,
        errorCode: gwErr.code,
        remediation: gwErr.remediation,
        httpStatus: gwErr.httpStatus,
        task,
      });
    }
  });

  // --- TH37-TH45: IDENTITY, AUTH & SECURITY MANAGEMENT ---

  // One-time secure Master Admin Owner Bootstrap (NO hardcoded email auto-grant)
  app.post('/api/identity/claim', async (req: Request, res: Response) => {
    if (store.ownerIdentity.initialized) {
      res.status(409).json({
        error: 'Chủ sở hữu (Master Admin) đã được khởi tạo trước đó. Hãy dùng chức năng đổi email có xác thực mật khẩu.',
      });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const ownerName = String(req.body?.ownerName || 'TIM').trim();
    const passcode = String(req.body?.passcode || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Địa chỉ email quản trị không hợp lệ.' });
      return;
    }
    if (passcode.length < 10) {
      res.status(400).json({ error: 'Mật khẩu bảo vệ Owner phải có tối thiểu 10 ký tự.' });
      return;
    }

    const { hash, salt } = hashPasscode(passcode);
    const now = new Date().toISOString();
    store.ownerIdentity = {
      ...store.ownerIdentity,
      initialized: true,
      ownerName,
      adminEmail: email,
      passcodeHash: hash,
      passcodeSalt: salt,
      emailVerified: false,
      initializedAt: now,
    };

    store.loginHistory.unshift({
      id: makeId('lgn'),
      at: now,
      email,
      method: 'owner_claim',
      deviceLabel: 'Current Browser Session',
      status: 'success',
      note: 'Hoàn tất khởi tạo Chủ sở hữu (băm mật khẩu bằng scrypt phía máy chủ).',
    });

    const bootstrapAlert = store.securityAlerts.find((a) => a.id === 'alt-1');
    if (bootstrapAlert) bootstrapAlert.acknowledged = true;

    appendAudit(store, {
      actor: email,
      role: 'owner',
      action: 'identity.owner_claimed',
      resourceType: 'security',
      resourceId: 'master-admin',
      resourceName: ownerName,
      detail: `Khởi tạo quyền Super Administrator cho ${email} thông qua quy trình xác lập một lần an toàn.`,
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({
      ownerIdentity: { ...store.ownerIdentity, passcodeHash: null, passcodeSalt: null },
    });
  });

  // Change Admin Email inside Settings (requires current passcode verification!)
  app.post('/api/identity/change-email', async (req: Request, res: Response) => {
    const { role } = getActor(req);
    if (role !== 'owner') {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu (Owner) mới được thay đổi email quản trị.' });
      return;
    }
    if (!store.ownerIdentity.initialized) {
      res.status(400).json({ error: 'Vui lòng hoàn tất khởi tạo Chủ sở hữu trước.' });
      return;
    }
    const newEmail = String(req.body?.newEmail || '').trim().toLowerCase();
    const currentPasscode = String(req.body?.currentPasscode || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      res.status(400).json({ error: 'Email mới không hợp lệ.' });
      return;
    }
    if (!verifyPasscode(currentPasscode, store.ownerIdentity.passcodeHash, store.ownerIdentity.passcodeSalt)) {
      appendAudit(store, {
        actor: store.ownerIdentity.adminEmail || 'unknown',
        role,
        action: 'identity.email_change_blocked',
        resourceType: 'security',
        resourceId: 'master-admin',
        resourceName: newEmail,
        detail: 'Chặn yêu cầu đổi email quản trị do sai mật khẩu xác thực.',
        severity: 'critical',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(401).json({ error: 'Mật khẩu xác thực không đúng.' });
      return;
    }

    const oldEmail = store.ownerIdentity.adminEmail;
    const now = new Date().toISOString();
    store.ownerIdentity.adminEmail = newEmail;
    store.ownerIdentity.emailVerified = false;
    store.ownerIdentity.lastEmailChangedAt = now;

    store.securityAlerts.unshift({
      id: makeId('alt'),
      at: now,
      severity: 'warning',
      title: 'Email quản trị vừa được thay đổi',
      detail: `Chuyển từ ${oldEmail} sang ${newEmail}. Yêu cầu xác minh lại email mới trước khi cấp quyền sản xuất.`,
      acknowledged: false,
    });

    appendAudit(store, {
      actor: oldEmail,
      role: 'owner',
      action: 'identity.email_changed',
      resourceType: 'security',
      resourceId: 'master-admin',
      resourceName: newEmail,
      detail: `Đổi email quản trị từ ${oldEmail} sang ${newEmail} (yêu cầu xác minh lại).`,
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({
      ownerIdentity: { ...store.ownerIdentity, passcodeHash: null, passcodeSalt: null },
    });
  });

  // Update MFA / OAuth enrollment readiness status (never stores TOTP seeds or OTP codes!)
  app.post('/api/identity/mfa-status', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner') {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu mới được cập nhật trạng thái xác thực.' });
      return;
    }
    const { field } = req.body as { field: 'totp_prepare' | 'sms_provider' | 'recovery_checklist' };
    if (field === 'totp_prepare') {
      store.ownerIdentity.totpMfaStatus = 'awaiting_enrollment';
    } else if (field === 'sms_provider') {
      store.ownerIdentity.smsOtpStatus = 'provider_required';
    } else if (field === 'recovery_checklist') {
      store.ownerIdentity.recoveryReady = true;
    }
    appendAudit(store, {
      actor,
      role,
      action: `identity.mfa_${field}`,
      resourceType: 'security',
      resourceId: 'master-admin',
      resourceName: 'MFA & Recovery Readiness',
      detail: 'Cập nhật trạng thái sẵn sàng xác thực (không lưu TOTP seed, OTP hay mã khôi phục).',
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({
      ownerIdentity: { ...store.ownerIdentity, passcodeHash: null, passcodeSalt: null },
    });
  });

  // Sessions & Trusted Devices
  app.post('/api/sessions/:id/toggle-trust', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Không có quyền quản lý thiết bị tin cậy.' });
      return;
    }
    const s = store.sessions.find((x) => x.id === req.params.id);
    if (!s) {
      res.status(404).json({ error: 'Không tìm thấy phiên.' });
      return;
    }
    s.trusted = !s.trusted;
    appendAudit(store, {
      actor,
      role,
      action: s.trusted ? 'session.trusted' : 'session.untrusted',
      resourceType: 'security',
      resourceId: s.id,
      resourceName: s.deviceLabel,
      detail: `Cập nhật thiết bị tin cậy: ${s.trusted ? 'Tin cậy' : 'Bỏ tin cậy'}.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(s);
  });

  app.post('/api/sessions/:id/revoke', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Không có quyền thu hồi phiên.' });
      return;
    }
    const s = store.sessions.find((x) => x.id === req.params.id);
    if (!s) {
      res.status(404).json({ error: 'Không tìm thấy phiên.' });
      return;
    }
    s.revoked = true;
    s.trusted = false;
    appendAudit(store, {
      actor,
      role,
      action: 'session.revoked',
      resourceType: 'security',
      resourceId: s.id,
      resourceName: s.deviceLabel,
      detail: 'Đã thu hồi phiên đăng nhập.',
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(s);
  });

  app.post('/api/sessions/revoke-others', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Không có quyền thu hồi phiên.' });
      return;
    }
    let count = 0;
    for (const s of store.sessions) {
      if (!s.current && !s.revoked) {
        s.revoked = true;
        s.trusted = false;
        count++;
      }
    }
    appendAudit(store, {
      actor,
      role,
      action: 'session.revoked_others',
      resourceType: 'security',
      resourceId: 'all-other-sessions',
      resourceName: `${count} phiên`,
      detail: `Thu hồi toàn bộ ${count} phiên ngoài phiên hiện tại.`,
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true, count });
  });

  app.post('/api/security-alerts/:id/ack', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const alert = store.securityAlerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Không tìm thấy cảnh báo.' });
      return;
    }
    alert.acknowledged = true;
    appendAudit(store, {
      actor,
      role,
      action: 'security_alert.acknowledged',
      resourceType: 'security',
      resourceId: alert.id,
      resourceName: alert.title,
      detail: 'Đã xác nhận đã đọc cảnh báo bảo mật.',
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(alert);
  });

  // Centralized Service Account Profiles CRUD + Token Rotation (no plaintext secrets!)
  app.post('/api/service-accounts', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu hoặc Quản trị viên mới được thêm hồ sơ tài khoản dịch vụ.' });
      return;
    }
    const body = req.body as Partial<ServiceAccountProfile>;
    const vaultRef = String(body.secretVaultRef || '').trim();
    const notes = String(body.notes || '').trim();
    if (containsPlaintextSecret(vaultRef) || containsPlaintextSecret(notes)) {
      res.status(400).json({
        error: 'Bị chặn: Không được lưu mật khẩu, OTP hoặc API token dạng plaintext trong hồ sơ tài khoản dịch vụ.',
      });
      return;
    }
    const serviceId = String(body.serviceId || 'custom');
    const accountLabel = String(body.accountLabel || '').trim();
    if (!accountLabel) {
      res.status(400).json({ error: 'Tên hồ sơ tài khoản dịch vụ là bắt buộc.' });
      return;
    }
    const profile: ServiceAccountProfile = {
      id: makeId('acc'),
      serviceId,
      accountLabel,
      organization: String(body.organization || 'TIM').trim(),
      accountEmail: String(body.accountEmail || '').trim(),
      environmentScope: body.environmentScope || 'development',
      authMethod: body.authMethod || 'OAuth',
      status: serviceId === 'base44' ? 'manual_action_required' : 'not_connected',
      tokenExpiresAt: body.tokenExpiresAt || null,
      lastRotatedAt: null,
      lastCheckedAt: null,
      projectIds: Array.isArray(body.projectIds) ? body.projectIds : [],
      secretVaultRef: vaultRef || `vault://accounts/${serviceId}/${makeId('ref')}`,
      notes,
    };
    store.serviceAccounts.unshift(profile);
    appendAudit(store, {
      actor,
      role,
      action: 'service_account.created',
      resourceType: 'service',
      resourceId: profile.id,
      resourceName: profile.accountLabel,
      detail: `Tạo hồ sơ tài khoản dịch vụ ${serviceId} (trạng thái chưa kết nối).`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(profile);
  });

  app.post('/api/service-accounts/:id/action', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const acc = store.serviceAccounts.find((a) => a.id === req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ tài khoản dịch vụ.' });
      return;
    }
    const { action } = req.body as { action: 'connect' | 'disconnect' | 'check' | 'rotate_token' };
    const now = new Date().toISOString();
    let message = '';

    if (action === 'connect') {
      if (acc.serviceId === 'gemini' && process.env.GEMINI_API_KEY) {
        acc.status = 'configured';
        message = 'Gemini được quản lý qua biến môi trường máy chủ (không cần OAuth trình duyệt).';
      } else {
        acc.status = 'awaiting_authentication';
        store.checkpoints.unshift({
          id: makeId('chk-pt'),
          projectId: acc.projectIds[0] || null,
          serviceId: acc.serviceId,
          title: `Xác thực tài khoản ${acc.accountLabel}`,
          reason: 'login_required',
          status: 'awaiting_authentication',
          officialProviderUrl: store.services.find((s) => s.id === acc.serviceId)?.docsUrl || 'https://github.com',
          requestedAt: now,
          resolvedAt: null,
          resolvedBy: null,
          note: 'Đã tạm dừng tại Human Authentication Checkpoint. Vui lòng đăng nhập trực tiếp trên trang chính thức.',
        });
        message = `Chưa giả lập kết nối thật: đã tạo Human Authentication Checkpoint cho ${acc.accountLabel}.`;
      }
    } else if (action === 'disconnect') {
      acc.status = 'not_connected';
      message = `Đã ngắt tham chiếu kết nối cho ${acc.accountLabel}.`;
    } else if (action === 'rotate_token') {
      if (role !== 'owner' && role !== 'administrator') {
        res.status(403).json({ error: 'Chỉ Owner/Admin mới được ghi nhận yêu cầu xoay vòng token.' });
        return;
      }
      acc.lastRotatedAt = now;
      acc.tokenExpiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
      message = `Đã ghi nhận chu kỳ xoay vòng API Token (90 ngày) cho ${acc.accountLabel} (chỉ cập nhật metadata, hãy thay giá trị mới trong Secret Vault).`;
    } else {
      acc.lastCheckedAt = now;
      message =
        acc.serviceId === 'gemini' && process.env.GEMINI_API_KEY
          ? 'Gemini Server Runtime sẵn sàng (khóa bảo vệ phía máy chủ).'
          : `${acc.accountLabel}: ${acc.status} — cần hoàn tất xác thực chính thức để kiểm tra trực tiếp.`;
    }
    acc.lastCheckedAt = now;

    appendAudit(store, {
      actor,
      role,
      action: `service_account.${action}`,
      resourceType: 'service',
      resourceId: acc.id,
      resourceName: acc.accountLabel,
      detail: message,
      severity: action === 'rotate_token' ? 'warning' : 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ account: acc, message });
  });

  app.delete('/api/service-accounts/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Không có quyền xóa hồ sơ tài khoản dịch vụ.' });
      return;
    }
    const idx = store.serviceAccounts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy.' });
      return;
    }
    const [removed] = store.serviceAccounts.splice(idx, 1);
    appendAudit(store, {
      actor,
      role,
      action: 'service_account.deleted',
      resourceType: 'service',
      resourceId: removed.id,
      resourceName: removed.accountLabel,
      detail: 'Xóa hồ sơ nội bộ (không xóa tài khoản bên ngoài).',
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true });
  });

  // --- TH46-TH60: AI AUTO CONFIGURATION & AUTOMATION ENGINE ---

  // Human Authentication Checkpoints
  app.post('/api/checkpoints/:id/resolve', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu/Quản trị viên mới được xác nhận Checkpoint.' });
      return;
    }
    const cp = store.checkpoints.find((c) => c.id === req.params.id);
    if (!cp) {
      res.status(404).json({ error: 'Không tìm thấy checkpoint.' });
      return;
    }
    const action = req.body?.action === 'cancel' ? 'cancelled' : 'confirmed';
    const note = String(req.body?.note || '').trim();
    if (containsPlaintextSecret(note)) {
      res.status(400).json({ error: 'Bị chặn: Không nhập mã OTP, TOTP hoặc mật khẩu vào ghi chú checkpoint.' });
      return;
    }
    cp.status = action;
    cp.resolvedAt = new Date().toISOString();
    cp.resolvedBy = actor;
    if (note) cp.note = note;

    appendAudit(store, {
      actor,
      role,
      action: `checkpoint.${action}`,
      resourceType: 'security',
      resourceId: cp.id,
      resourceName: cp.title,
      detail:
        action === 'confirmed'
          ? 'Chủ sở hữu xác nhận đã hoàn tất xác thực trực tiếp trên trang chính thức (không lưu OTP/mật khẩu).'
          : 'Chủ sở hữu hủy tác vụ chờ xác thực.',
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(cp);
  });

  app.post('/api/checkpoints', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const body = req.body as Partial<HumanCheckpoint>;
    const url = String(body.officialProviderUrl || 'https://github.com').trim();
    if (!isSafeHttpsUrl(url)) {
      res.status(400).json({ error: 'Chỉ cho phép đường dẫn nhà cung cấp bắt đầu bằng https://' });
      return;
    }
    const cp: HumanCheckpoint = {
      id: makeId('chk-pt'),
      projectId: body.projectId || null,
      serviceId: String(body.serviceId || 'github'),
      title: String(body.title || 'Xác thực nhà cung cấp').trim(),
      reason: body.reason || 'login_required',
      status: body.reason === 'owner_approval' ? 'awaiting_approval' : 'awaiting_authentication',
      officialProviderUrl: url,
      requestedAt: new Date().toISOString(),
      resolvedAt: null,
      resolvedBy: null,
      note: 'Vui lòng xác thực trực tiếp trên trang chính thức. Tuyệt đối không gửi OTP hoặc TOTP cho AI.',
    };
    store.checkpoints.unshift(cp);
    appendAudit(store, {
      actor,
      role,
      action: 'checkpoint.created',
      resourceType: 'security',
      resourceId: cp.id,
      resourceName: cp.title,
      detail: `Tạo checkpoint (${cp.reason}) tạm dừng tự động hóa.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(cp);
  });

  // Safe Service Configuration Discovery (redacts any secret values!)
  app.post('/api/auto-config/discover', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const projectId = req.body?.projectId ? String(req.body.projectId) : null;
    const sourceLabel = String(req.body?.sourceLabel || 'Pasted config snippet').trim();
    const rawText = String(req.body?.rawText || '').slice(0, 30000);

    if (!rawText.trim()) {
      res.status(400).json({ error: 'Hãy dán nội dung package.json, .env.example hoặc tài liệu cấu hình.' });
      return;
    }

    const lower = rawText.toLowerCase();
    const serviceSignals: Array<[string, string[]]> = [
      ['supabase', ['supabase', '@supabase']],
      ['firebase', ['firebase', 'firestore']],
      ['vercel', ['vercel', '@vercel']],
      ['github', ['github', 'octokit']],
      ['payos', ['payos', 'vietqr']],
      ['cloudflare', ['cloudflare', 'wrangler']],
      ['resend', ['resend']],
      ['brevo', ['brevo', 'sendinblue']],
      ['cloudinary', ['cloudinary']],
      ['sentry', ['sentry', '@sentry']],
      ['upstash', ['upstash', 'redis']],
      ['gemini', ['gemini', '@google/genai']],
      ['n8n', ['n8n']],
      ['postiz', ['postiz']],
      ['base44', ['base44']],
    ];

    const detectedServices = serviceSignals
      .filter(([, keys]) => keys.some((k) => lower.includes(k)))
      .map(([id]) => id);

    // Extract ONLY env variable names, redact any non-empty values
    let secretsRedacted = 0;
    const envKeys = new Set<string>();
    for (const line of rawText.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z][A-Z0-9_]{2,})\s*=\s*(.*)$/);
      if (m) {
        envKeys.add(m[1]);
        const val = m[2].trim().replace(/^["']|["']$/g, '');
        if (val && !/^(YOUR_|MY_|EXAMPLE|REPLACE|TODO|CHANGEME|<)/i.test(val) && val.length >= 12) {
          secretsRedacted++;
        }
      }
    }

    const requiredEnvKeys = Array.from(envKeys);
    const callbackHints = requiredEnvKeys.some((k) => k.includes('AUTH') || k.includes('OAUTH') || k.includes('SUPABASE'))
      ? ['/api/auth/callback', '/auth/v1/callback']
      : [];
    const webhookHints = [
      ...(detectedServices.includes('payos') ? ['/api/webhooks/payos'] : []),
      ...(detectedServices.includes('github') ? ['/api/webhooks/github'] : []),
      ...(detectedServices.includes('resend') ? ['/api/webhooks/resend'] : []),
    ];

    const discovery: ServiceDiscoveryResult = {
      id: makeId('dsc'),
      projectId,
      sourceLabel,
      detectedServices,
      requiredEnvKeys,
      callbackHints,
      webhookHints,
      dbRequirements: detectedServices.includes('supabase')
        ? ['PostgreSQL + RLS policies + backup schedule']
        : detectedServices.includes('firebase')
        ? ['Firestore database + security rules']
        : [],
      authRequirements: detectedServices.some((s) => s === 'supabase' || s === 'firebase')
        ? ['OAuth / Email OTP + TOTP MFA cho tài khoản Owner']
        : ['Kiểm tra nhu cầu Auth trước khi mở public'],
      securityNotes: [
        'Không lưu giá trị secret thật từ bản dán cấu hình',
        ...(secretsRedacted > 0
          ? [`Đã tự động loại bỏ ${secretsRedacted} giá trị nghi là secret khỏi kết quả lưu trữ`]
          : []),
        'Mọi kết nối ngoài đều ở trạng thái chưa xác thực cho đến khi Owner cấp quyền',
      ],
      secretsRedacted,
      scannedAt: new Date().toISOString(),
    };

    store.discoveries.unshift(discovery);
    appendAudit(store, {
      actor,
      role,
      action: 'auto_config.discovered',
      resourceType: 'wizard',
      resourceId: discovery.id,
      resourceName: sourceLabel,
      detail: `Phát hiện ${detectedServices.length} dịch vụ, ${requiredEnvKeys.length} tên biến (đã ẩn ${secretsRedacted} giá trị nhạy cảm).`,
      severity: secretsRedacted > 0 ? 'warning' : 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(discovery);
  });

  // Cross-Service Sync (Dry-run & Owner-approved simulation)
  app.post('/api/sync-pipelines/:id/action', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const pipeline = store.syncPipelines.find((s) => s.id === req.params.id);
    if (!pipeline) {
      res.status(404).json({ error: 'Không tìm thấy pipeline đồng bộ.' });
      return;
    }
    const action = req.body?.action as 'dry_run' | 'approve_and_simulate' | 'reset';
    const now = new Date().toISOString();

    if (action === 'approve_and_simulate') {
      if (pipeline.requiresApproval && role !== 'owner') {
        res.status(403).json({ error: 'Pipeline này yêu cầu Chủ sở hữu (Owner) phê duyệt trước khi chạy mô phỏng đồng bộ.' });
        return;
      }
      pipeline.status = 'configured';
      pipeline.lastSyncedAt = now;
    } else if (action === 'dry_run') {
      pipeline.status = 'testing';
    } else {
      pipeline.status = 'awaiting_approval';
    }

    appendAudit(store, {
      actor,
      role,
      action: `sync_pipeline.${action}`,
      resourceType: 'wizard',
      resourceId: pipeline.id,
      resourceName: pipeline.name,
      detail: `Cập nhật đồng bộ ${pipeline.name} -> ${pipeline.status} (chỉ tham chiếu Secret Vault, chế độ mô phỏng).`,
      severity: 'info',
      simulated: true,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(pipeline);
  });

  // Batch Configuration Engine
  app.post('/api/batch-jobs', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'developer') {
      res.status(403).json({ error: 'Không có quyền lập kế hoạch cấu hình theo đợt.' });
      return;
    }
    const projectIds: string[] = Array.isArray(req.body?.projectIds) ? req.body.projectIds : [];
    const serviceIds: string[] = Array.isArray(req.body?.serviceIds) ? req.body.serviceIds : [];
    const title = String(req.body?.title || '').trim();
    const dryRunOnly = req.body?.dryRunOnly !== false;
    const uniqueSecretPerProject = req.body?.uniqueSecretPerProject !== false;

    if (!title || !projectIds.length || !serviceIds.length) {
      res.status(400).json({ error: 'Vui lòng nhập tiêu đề, chọn ít nhất 1 dự án và 1 dịch vụ.' });
      return;
    }

    const dependencyIssues: string[] = [];
    for (const pid of projectIds) {
      const p = store.projects.find((x) => x.id === pid);
      if (!p) continue;
      for (const depId of p.dependencies) {
        if (!projectIds.includes(depId)) {
          const dep = store.projects.find((x) => x.id === depId);
          dependencyIssues.push(`${p.name} phụ thuộc ${dep?.name || depId} (chưa nằm trong đợt này).`);
        }
      }
    }
    if (!uniqueSecretPerProject) {
      dependencyIssues.push('Cảnh báo bảo mật: Không nên dùng chung 1 secret cho nhiều dự án.');
    }

    const idempotencyKey = `idem-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const job: BatchConfigJob = {
      id: makeId('bat'),
      title,
      projectIds,
      serviceIds,
      idempotencyKey,
      status: dryRunOnly ? 'configured' : 'awaiting_approval',
      dryRunOnly,
      uniqueSecretPerProject,
      dependencyIssues,
      stepsCompleted: dryRunOnly ? projectIds.length * serviceIds.length : 0,
      stepsTotal: projectIds.length * serviceIds.length,
      retryCount: 0,
      createdAt: new Date().toISOString(),
      createdBy: actor,
      summary: dryRunOnly
        ? `Hoàn tất Dry-run cho ${projectIds.length} dự án × ${serviceIds.length} dịch vụ (mô phỏng, tách biệt secret theo dự án).`
        : `Đã đưa vào hàng đợi chờ Chủ sở hữu phê duyệt trước khi áp dụng.`,
      simulated: true,
    };
    store.batchJobs.unshift(job);
    appendAudit(store, {
      actor,
      role,
      action: 'batch_job.created',
      resourceType: 'wizard',
      resourceId: job.id,
      resourceName: job.title,
      detail: job.summary,
      severity: !uniqueSecretPerProject ? 'warning' : 'info',
      simulated: true,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(job);
  });

  app.post('/api/batch-jobs/:id/action', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const job = store.batchJobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy tác vụ batch.' });
      return;
    }
    const action = req.body?.action as 'retry' | 'rollback' | 'approve_verify';
    if (action === 'approve_verify') {
      if (role !== 'owner') {
        res.status(403).json({ error: 'Chỉ Chủ sở hữu (Owner) mới được duyệt và xác minh batch job.' });
        return;
      }
      job.status = 'verified';
      job.stepsCompleted = job.stepsTotal;
      job.summary = 'Đã xác minh kết quả mô phỏng thành công (không thay đổi dịch vụ ngoài chưa kết nối).';
    } else if (action === 'retry') {
      job.retryCount++;
      job.status = 'testing';
      job.summary = `Đang thử lại lần ${job.retryCount} với khóa idempotency ${job.idempotencyKey}.`;
    } else if (action === 'rollback') {
      job.status = 'not_connected';
      job.stepsCompleted = 0;
      job.summary = 'Đã hoàn tác kế hoạch cấu hình mô phỏng.';
    }
    appendAudit(store, {
      actor,
      role,
      action: `batch_job.${action}`,
      resourceType: 'wizard',
      resourceId: job.id,
      resourceName: job.title,
      detail: job.summary,
      severity: action === 'rollback' ? 'warning' : 'info',
      simulated: true,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(job);
  });

  // --- TH61-TH100: AI SOFTWARE FACTORY ---

  // --- V3.3.0 LIVE CONTEXT ENGINE & ONE COMMAND 2.0 ---

  app.get('/api/factory/context/:projectId', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const rawId = String(req.params.projectId || '').trim();
    const projectId = rawId === 'ecosystem' || rawId === 'all' ? null : rawId;
    if (projectId && !store.projects.some((p) => p.id === projectId && !p.isDeleted)) {
      res.status(404).json({ error: 'Không tìm thấy dự án trong danh mục.' });
      return;
    }
    const skipCache = req.query.refresh === '1' || req.query.refresh === 'true';
    const ctx = buildNormalizedProjectContext({
      store,
      storeVersion: getCurrentVersion(),
      projectId,
      runtime: buildRuntimeMetadata(storageAdapter),
      skipCache,
    });
    res.json({
      context: ctx,
      modes: Object.values(ONE_COMMAND_MODES),
      pipelineStages: FACTORY_PIPELINE_STAGES,
    });
  });

  app.get('/api/factory/one-command/runs', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      runs: (store.oneCommandRuns || []).slice(0, 30),
      modes: Object.values(ONE_COMMAND_MODES),
      pipelineStages: FACTORY_PIPELINE_STAGES,
    });
  });

  app.get('/api/factory/one-command/runs/:id', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = (store.oneCommandRuns || []).find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Không tìm thấy phiên One Command.' });
      return;
    }
    res.json({ run });
  });

  app.post('/api/factory/one-command/preview-intent', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const requestText = String(req.body?.requestText || '').trim();
    const explicitMode = typeof req.body?.mode === 'string' ? req.body.mode.trim() : null;
    const requestedProjectId = typeof req.body?.targetProjectId === 'string' && req.body.targetProjectId.trim()
      ? req.body.targetProjectId.trim()
      : null;

    const intent = classifyOneCommandIntent({
      requestText,
      explicitMode,
      targetProjectId: requestedProjectId,
      projects: store.projects,
    });
    const modeDef = ONE_COMMAND_MODES[intent.mode];
    const ctx = buildNormalizedProjectContext({
      store,
      storeVersion: getCurrentVersion(),
      projectId: intent.matchedProjectId,
      runtime: buildRuntimeMetadata(storageAdapter),
    });
    res.json({
      intent,
      modeDef,
      context: ctx,
    });
  });

  // Helper to commit short state updates without holding mutationMutex across AI calls.
  const commitStorePatch = async (patchFn: () => void): Promise<boolean> => {
    return mutationMutex.runExclusive(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        await ensureInitialized();
        if (attempt > 0 || storageAdapter.getRuntimeInfo().persistenceMode === 'supabase_postgres') {
          await reloadLatestStore();
        }
        const prev = structuredClone(store);
        try {
          patchFn();
          await storageAdapter.save(store, getCurrentVersion());
          return true;
        } catch (err) {
          store = prev;
          if (err instanceof OptimisticLockError && attempt === 0) continue;
          console.warn('[one-command] Commit patch failed:', redactErrorMessage(err));
          return false;
        }
      }
      return false;
    });
  };

  // TH61-66 / V3.8.0: One Command 2.0 — Separated Scope, Read-Only Audit without GATE_01, 6 Mode-Specific Output Schemas
  app.post('/api/factory/one-command', async (req: Request, res: Response) => {
    const startedAtMs = Date.now();
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canRunAiOps) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy One Command AI Factory.` });
      return;
    }

    const requestText = String(req.body?.requestText || '').trim();
    if (requestText.length < 10) {
      res.status(400).json({ error: 'Vui lòng mô tả ý tưởng hoặc yêu cầu dự án tối thiểu 10 ký tự.' });
      return;
    }
    const safeCheck = guardSafeInput(requestText);
    if (!safeCheck.ok) {
      res.status(400).json({ error: safeCheck.error });
      return;
    }

    const explicitMode = typeof req.body?.mode === 'string' && req.body.mode.trim() ? req.body.mode.trim() : null;
    const explicitScope = typeof req.body?.scope === 'string' && req.body.scope.trim() ? req.body.scope.trim() : null;
    const forceRefresh = Boolean(req.body?.forceRefresh);
    const includeNonSoftware = Boolean(req.body?.includeNonSoftware);
    const selectedProjectIds = Array.isArray(req.body?.selectedProjectIds)
      ? req.body.selectedProjectIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)
      : [];
    const requestedProjectId = typeof req.body?.targetProjectId === 'string' && req.body.targetProjectId.trim()
      ? req.body.targetProjectId.trim()
      : null;

    const geminiBudget = store.costBudgets.find((b) => b.scopeType === 'provider' && b.scopeLabel.toLowerCase().includes('gemini'));
    if (geminiBudget && geminiBudget.autoStopEnabled && geminiBudget.spentUsd >= geminiBudget.monthlyCapUsd) {
      res.status(429).json({ error: 'AI Cost Controller đã tự động dừng do chạm trần ngân sách Gemini tháng này.' });
      return;
    }

    // STEP 1: Separate intent (mode) from execution scope (SINGLE_PROJECT / SELECTED_PROJECTS / ALL_ACTIVE_PROJECTS / NEW_PROJECT)
    const step1Start = new Date().toISOString();
    const step1Ms = Date.now();
    const normalizedSelectedIds = Array.isArray(selectedProjectIds)
      ? [...new Set(selectedProjectIds.map((id: unknown) => String(id || '').trim()).filter(Boolean))]
      : [];
    const baseIntent = classifyOneCommandIntent({
      requestText,
      explicitMode,
      targetProjectId: requestedProjectId,
      projects: store.projects,
    });
    const resolvedScopeKind = normalizeOneCommandScope({
      explicitScope,
      mode: baseIntent.mode,
      targetProjectId: requestedProjectId || baseIntent.matchedProjectId,
      selectedProjectIds: normalizedSelectedIds,
      requestText,
    });
    // In Auto-detect mode with SELECTED_PROJECTS (or ALL_ACTIVE_PROJECTS), NEVER misclassify into new_project Blueprint!
    const effectiveMode =
      !explicitMode &&
      (resolvedScopeKind === 'SELECTED_PROJECTS' || resolvedScopeKind === 'ALL_ACTIVE_PROJECTS') &&
      baseIntent.mode === 'new_project'
        ? 'audit_project'
        : baseIntent.mode;
    const intent = { ...baseIntent, mode: effectiveMode };
    const modeDef = ONE_COMMAND_MODES[intent.mode];
    const scopeResult = resolveOneCommandScope({
      store,
      scope: resolvedScopeKind,
      targetProjectId: requestedProjectId || intent.matchedProjectId,
      selectedProjectIds: normalizedSelectedIds,
      includeNonSoftware,
    });

    const outputKind = MODE_TO_OUTPUT_KIND[intent.mode];
    const needsGate01 = requiresGate01ForMode(intent.mode);
    const targetProject = scopeResult.targetProjects[0] || null;

    // Only SINGLE_PROJECT non-new modes require an existing project ID; ALL_ACTIVE_PROJECTS / SELECTED_PROJECTS work without single targetProjectId!
    if (
      intent.mode !== 'new_project' &&
      scopeResult.scope === 'SINGLE_PROJECT' &&
      !targetProject
    ) {
      res.status(400).json({
        error: `Chế độ "${modeDef.labelVi}" phạm vi SINGLE_PROJECT yêu cầu chọn một dự án hiện hữu (hoặc đổi sang ALL_ACTIVE_PROJECTS / SELECTED_PROJECTS để rà soát toàn hệ sinh thái).`,
        code: 'EXISTING_PROJECT_REQUIRED',
        detectedMode: intent.mode,
        scope: scopeResult.scope,
      });
      return;
    }
    if (
      (scopeResult.scope === 'SELECTED_PROJECTS' || scopeResult.scope === 'ALL_ACTIVE_PROJECTS') &&
      scopeResult.targetProjects.length === 0
    ) {
      res.status(400).json({
        error: 'Không có dự án phù hợp trong phạm vi đã chọn (các hồ sơ phi phần mềm / đã lưu trữ / đã xóa được loại trừ mặc định).',
        code: 'EMPTY_EXECUTION_SCOPE',
        scope: scopeResult.scope,
      });
      return;
    }

    // Anti-duplicate run guard
    const idempotencyKey = parseIdempotencyKey(req) || computeOneCommandFingerprint({
      mode: intent.mode,
      targetProjectId: scopeResult.scope === 'SINGLE_PROJECT' ? (targetProject?.id || null) : scopeResult.scope,
      requestText,
    });
    const existingActiveRun = (store.oneCommandRuns || []).find(
      (r) =>
        r.idempotencyKey === idempotencyKey &&
        r.status === 'running' &&
        Date.now() - new Date(r.updatedAt).getTime() < 90_000
    );
    if (existingActiveRun) {
      res.status(409).json({
        error: 'Yêu cầu One Command tương tự đang được xử lý. Vui lòng theo dõi tiến độ thay vì gửi trùng.',
        code: 'DUPLICATE_RUN_IN_PROGRESS',
        run: existingActiveRun,
      });
      return;
    }

    // STEP 2: Live Context Engine with freshness, cache age & optional forceRefresh
    const step2Start = new Date().toISOString();
    const step2Ms = Date.now();
    const rtRaw = buildRuntimeMetadata(storageAdapter);
    const runtimeSnap = {
      appMode: rtRaw.appMode,
      persistenceMode: rtRaw.persistenceMode,
      dbReady: rtRaw.dbReady,
      dbHealthy: rtRaw.dbHealthy,
      supabaseProjectHost: rtRaw.supabaseProjectHost,
      geminiModelLabel: rtRaw.geminiModelLabel,
      geminiConfigured: rtRaw.geminiConfigured,
      githubTokenPresent: Boolean(process.env.GITHUB_TOKEN?.trim()),
      vercelTokenPresent: Boolean(process.env.VERCEL_TOKEN?.trim()),
    };
    const projectContext = buildNormalizedProjectContext({
      store,
      storeVersion: getCurrentVersion(),
      projectId: scopeResult.scope === 'SINGLE_PROJECT' ? (targetProject?.id || null) : null,
      runtime: runtimeSnap,
      skipCache: forceRefresh,
    });

    const nowIso = new Date().toISOString();
    const runId = makeId('ocr');

    // =========================================================================
    // BRANCH A: NON-BLUEPRINT MODES (Section L — dedicated output schemas!)
    // audit_project & operate_project NEVER create Blueprints or GATE_01.
    // =========================================================================
    if (intent.mode !== 'new_project') {
      const modeSchema = buildModeJsonSchema(intent.mode);
      let aiParsed: Record<string, unknown> | null = null;
      let modelUsed: string | null = null;
      let totalTokens = 0;
      let aiDurationMs = 0;
      let cacheHitDiscovery = false;
      const aiStartMs = Date.now();

      // Only enrich via Gemini when configured and scope is SINGLE_PROJECT (never cram 20 projects into one Gemini prompt!)
      if (runtimeSnap.geminiConfigured && scopeResult.scope === 'SINGLE_PROJECT' && targetProject) {
        try {
          const systemPrompt = [
            `Bạn là chuyên gia kỹ thuật TIM TECH HUB V${SCHEMA_VERSION}. Chế độ: ${modeDef.labelEn} (${outputKind}).`,
            'CHỈ trả về JSON đúng schema bằng tiếng Việt ngắn gọn.',
            'TUYỆT ĐỐI KHÔNG tự tạo dữ liệu thị trường/đối thủ/chi phí/doanh thu và KHÔNG tự gắn nhãn [VERIFIED]. Đánh dấu thiếu dữ liệu là UNKNOWN.',
          ].join(' ');
          const userPrompt = [
            `=== MACHINE CONTEXT (${projectContext.summaryLine}) ===`,
            projectContext.compactPromptText,
            `=== YÊU CẦU (${modeDef.labelEn} · ${targetProject.code}) ===`,
            requestText,
          ].join('\n');
          const result = await runGeminiGenerateContent({
            system: systemPrompt,
            prompt: userPrompt,
            responseJsonSchema: modeSchema,
            timeoutMs: 25_000,
            maxOutputTokens: 1024,
            temperature: 0.15,
            baseUrl: geminiBaseUrl,
            requireText: true,
          });
          aiDurationMs = Date.now() - aiStartMs;
          aiParsed = JSON.parse(result.text) as Record<string, unknown>;
          modelUsed = result.model;
          totalTokens = result.inputTokens + result.outputTokens;
          cacheHitDiscovery = result.cacheHitDiscovery;
        } catch (aiErr) {
          // Non-fatal for read-only machine-evidence modes! Always preserve machine findings honestly.
          console.warn(`[one-command/${intent.mode}] Optional AI enrichment skipped:`, redactErrorMessage(aiErr));
        }
      }

      const doneIso = new Date().toISOString();
      const totalElapsedMs = Date.now() - startedAtMs;

      // Multi-project ecosystem audit (SELECTED_PROJECTS / ALL_ACTIVE_PROJECTS)
      if (intent.mode === 'audit_project' && scopeResult.scope !== 'SINGLE_PROJECT') {
        const individualReports = scopeResult.targetProjects.map((proj) =>
          buildTechnicalAuditReport({
            store,
            project: proj,
            scope: scopeResult.scope,
            runtime: runtimeSnap,
            actor,
            aiAnalysis: null,
          })
        );
        const consolidated = buildConsolidatedPortfolioAuditReport({
          scope: scopeResult.scope === 'SELECTED_PROJECTS' ? 'SELECTED_PROJECTS' : 'ALL_ACTIVE_PROJECTS',
          reports: individualReports,
          excludedReasonsSummary: scopeResult.excludedReasonsSummary,
          excludedCount: scopeResult.excludedProjects.length,
          canonicalTotal: scopeResult.canonicalTotal,
          nonDeletedTotal: scopeResult.nonDeletedTotal,
          trashedCount: scopeResult.trashedCount,
        });

        const steps: OneCommandStep[] = [
          {
            id: 'intent_detection',
            label: 'Tách chế độ & phạm vi thực thi',
            status: 'completed',
            startedAt: step1Start,
            completedAt: nowIso,
            durationMs: Math.max(1, Date.now() - step1Ms),
            detail: `${modeDef.labelEn} · scope=${scopeResult.scope} (${individualReports.length} dự án, loại trừ ${scopeResult.excludedProjects.length})`,
          },
          {
            id: 'context_collection',
            label: 'Thu thập bằng chứng máy (Machine Evidence)',
            status: 'completed',
            startedAt: step2Start,
            completedAt: doneIso,
            durationMs: Math.max(1, Date.now() - step2Ms),
            detail: `${projectContext.summaryLine}${projectContext.cacheHit ? ' · cache' : ''}`,
          },
          {
            id: 'ai_analysis',
            label: 'Phân tích AI từng dự án (không nhồi 1 request)',
            status: 'skipped',
            detail: 'Chạy chế độ bằng chứng máy an toàn (bỏ qua gộp 20 dự án vào 1 prompt Gemini).',
          },
          {
            id: 'report_persist',
            label: 'Lưu báo cáo kiểm toán & lịch sử dự án (không tạo GATE_01)',
            status: 'completed',
            startedAt: doneIso,
            completedAt: doneIso,
            durationMs: 1,
            detail: `Đã lưu ${individualReports.length} báo cáo dự án + 1 báo cáo tổng hợp portfolio.`,
          },
        ];

        const completedRun: OneCommandRun = {
          id: runId,
          idempotencyKey,
          requestText: requestText.slice(0, 1200),
          mode: intent.mode,
          scope: scopeResult.scope,
          selectedProjectIds: scopeResult.targetProjects.map((p) => p.id),
          outputKind: 'TECHNICAL_AUDIT',
          requiresGate01: false,
          intentSource: intent.intentSource,
          targetProjectId: null,
          targetProjectCode: null,
          status: 'completed',
          steps,
          modelUsed: null,
          usageTokens: null,
          elapsedMs: totalElapsedMs,
          cacheHitContext: projectContext.cacheHit,
          blueprintId: null,
          gateId: null,
          contextCounts: projectContext.counts,
          errorCode: null,
          errorMessage: null,
          remediation: null,
          assignedAgents: modeDef.primaryAgents,
          modeOutput: individualReports[0] || null,
          consolidatedReport: consolidated,
          createdBy: actor,
          createdAt: nowIso,
          updatedAt: doneIso,
        };

        const persisted = await commitStorePatch(() => {
          const map = store.projectAuditReports ? { ...store.projectAuditReports } : {};
          for (const rep of individualReports) {
            if (!rep.projectId) continue;
            const prev = Array.isArray(map[rep.projectId]) ? map[rep.projectId] : [];
            map[rep.projectId] = [rep, ...prev].slice(0, 20);
          }
          store.projectAuditReports = map;
          store.modeReports = [...individualReports, ...(store.modeReports || [])].slice(0, 120);
          store.oneCommandRuns = [completedRun, ...(store.oneCommandRuns || [])].slice(0, 80);
          appendAudit(store, {
            actor,
            role,
            action: 'factory.ecosystem_audit_completed',
            resourceType: 'factory',
            resourceId: consolidated.id,
            resourceName: `Audit ${scopeResult.scope} (${individualReports.length} dự án)`,
            detail: `Kiểm toán chỉ đọc hoàn tất cho ${individualReports.length} dự án (loại trừ ${scopeResult.excludedProjects.length}). Không tạo Blueprint, không tạo GATE_01.`,
            severity: 'info',
          });
        });

        if (!persisted) {
          res.status(503).json({ error: 'Không thể lưu báo cáo kiểm toán vào database.', code: 'PERSISTENCE_UNAVAILABLE' });
          return;
        }
        res.status(200).json({
          run: completedRun,
          outputKind: 'TECHNICAL_AUDIT',
          requiresGate01: false,
          blueprint: null,
          gate: null,
          modeOutput: individualReports[0] || null,
          individualReports,
          consolidatedReport: consolidated,
          projectContext,
          mode: intent.mode,
          scope: scopeResult.scope,
          modelUsed: null,
          elapsedMs: totalElapsedMs,
        });
        return;
      }

      // Single-project mode-specific output
      const singleProject = targetProject!;
      const aiNoteStr = typeof aiParsed?.aiAnalysisNote === 'string' ? aiParsed.aiAnalysisNote : null;
      let modeOutput: ModeSpecificOutput;
      if (intent.mode === 'audit_project') {
        modeOutput = buildTechnicalAuditReport({
          store,
          project: singleProject,
          scope: scopeResult.scope,
          context: projectContext,
          runtime: runtimeSnap,
          actor,
          aiAnalysis: aiParsed
            ? {
                note: aiNoteStr,
                model: modelUsed,
                additionalRisks: Array.isArray(aiParsed.additionalRisks) ? aiParsed.additionalRisks.map(String) : undefined,
                prioritizedActions: Array.isArray(aiParsed.prioritizedActions) ? aiParsed.prioritizedActions.map(String) : undefined,
              }
            : null,
        });
      } else if (intent.mode === 'upgrade_project') {
        modeOutput = buildUpgradeGapReport({
          store,
          project: singleProject,
          scope: scopeResult.scope,
          requestText,
          aiAnalysis: aiParsed
            ? {
                note: aiNoteStr,
                model: modelUsed,
                upgradeSteps: Array.isArray(aiParsed.upgradeSteps) ? aiParsed.upgradeSteps.map(String) : undefined,
                regressionRisks: Array.isArray(aiParsed.regressionRisks) ? aiParsed.regressionRisks.map(String) : undefined,
              }
            : null,
        });
      } else if (intent.mode === 'fix_project') {
        modeOutput = buildFixPlanReport({
          store,
          project: singleProject,
          scope: scopeResult.scope,
          aiAnalysis: aiParsed
            ? {
                note: aiNoteStr,
                model: modelUsed,
                rootCauseHypotheses: Array.isArray(aiParsed.rootCauseHypotheses) ? aiParsed.rootCauseHypotheses.map(String) : undefined,
                isolatedRepairSteps: Array.isArray(aiParsed.isolatedRepairSteps) ? aiParsed.isolatedRepairSteps.map(String) : undefined,
                verificationChecklist: Array.isArray(aiParsed.verificationChecklist) ? aiParsed.verificationChecklist.map(String) : undefined,
              }
            : null,
        });
      } else if (intent.mode === 'golive_project') {
        modeOutput = buildGoLiveAssessmentReport({
          store,
          project: singleProject,
          scope: scopeResult.scope,
          runtime: runtimeSnap,
          aiAnalysis: aiParsed
            ? {
                note: aiNoteStr,
                model: modelUsed,
                preReleaseChecklist: Array.isArray(aiParsed.preReleaseChecklist) ? aiParsed.preReleaseChecklist.map(String) : undefined,
                ownerSignOffRequired: Array.isArray(aiParsed.ownerSignOffRequired) ? aiParsed.ownerSignOffRequired.map(String) : undefined,
              }
            : null,
        });
      } else {
        modeOutput = buildOperateMonitorReport({
          store,
          project: singleProject,
          scope: scopeResult.scope,
          aiAnalysis: aiParsed
            ? {
                note: aiNoteStr,
                model: modelUsed,
                optimizationActions: Array.isArray(aiParsed.optimizationActions) ? aiParsed.optimizationActions.map(String) : undefined,
              }
            : null,
        });
      }

      const steps: OneCommandStep[] = [
        {
          id: 'intent_detection',
          label: 'Nhận diện chế độ & phạm vi thực thi',
          status: 'completed',
          startedAt: step1Start,
          completedAt: nowIso,
          durationMs: Math.max(1, Date.now() - step1Ms),
          detail: `${modeDef.labelEn} → ${singleProject.code} (${outputKind})`,
        },
        {
          id: 'context_collection',
          label: 'Thu thập Live Context & bằng chứng máy',
          status: 'completed',
          startedAt: step2Start,
          completedAt: doneIso,
          durationMs: Math.max(1, Date.now() - step2Ms),
          detail: `${projectContext.summaryLine}${projectContext.cacheHit ? ' · cache' : ''}${forceRefresh ? ' · forced' : ''}`,
        },
        {
          id: 'ai_analysis',
          label: 'Phân tích bổ sung bằng AI (tùy chọn, không bịa VERIFIED)',
          status: modelUsed ? 'completed' : 'skipped',
          startedAt: nowIso,
          completedAt: doneIso,
          durationMs: modelUsed ? aiDurationMs : 0,
          detail: modelUsed ? `${modelUsed} · ${aiDurationMs}ms` : 'Báo cáo bằng chứng máy (không cần AI để chạy chỉ đọc).',
        },
        {
          id: 'report_persist',
          label: 'Lưu báo cáo chuyên biệt & audit history (không tạo GATE_01)',
          status: 'completed',
          startedAt: doneIso,
          completedAt: doneIso,
          durationMs: 1,
          detail: `Đã lưu ${outputKind} trực tiếp cho ${singleProject.code} — không tạo Blueprint trùng.`,
        },
      ];

      const completedRun: OneCommandRun = {
        id: runId,
        idempotencyKey,
        requestText: requestText.slice(0, 1200),
        mode: intent.mode,
        scope: scopeResult.scope,
        selectedProjectIds: [singleProject.id],
        outputKind,
        requiresGate01: false,
        intentSource: intent.intentSource,
        targetProjectId: singleProject.id,
        targetProjectCode: singleProject.code,
        status: 'completed',
        steps,
        modelUsed,
        usageTokens: totalTokens || null,
        elapsedMs: totalElapsedMs,
        cacheHitContext: projectContext.cacheHit,
        cacheHitModelDiscovery: cacheHitDiscovery,
        blueprintId: null,
        gateId: null,
        contextCounts: projectContext.counts,
        errorCode: null,
        errorMessage: null,
        remediation: null,
        assignedAgents: modeDef.primaryAgents,
        modeOutput,
        createdBy: actor,
        createdAt: nowIso,
        updatedAt: doneIso,
      };

      const persisted = await commitStorePatch(() => {
        if (modeOutput.outputKind === 'TECHNICAL_AUDIT') {
          const map = store.projectAuditReports ? { ...store.projectAuditReports } : {};
          const prev = Array.isArray(map[singleProject.id]) ? map[singleProject.id] : [];
          map[singleProject.id] = [modeOutput, ...prev].slice(0, 20);
          store.projectAuditReports = map;
        }
        store.modeReports = [modeOutput, ...(store.modeReports || [])].slice(0, 120);
        store.oneCommandRuns = [completedRun, ...(store.oneCommandRuns || [])].slice(0, 80);
        appendAudit(store, {
          actor,
          role,
          action: isReadOnlyOneCommandMode(intent.mode) ? 'factory.one_command_readonly_completed' : 'factory.one_command_plan_created',
          resourceType: 'project',
          resourceId: singleProject.id,
          resourceName: `${singleProject.code} — ${outputKind}`,
          detail: `[${modeDef.labelEn}] Lưu ${outputKind} (${modeOutput.id}) không tạo Blueprint/GATE_01. ${projectContext.summaryLine}`,
          severity: 'info',
        });
      });

      if (!persisted) {
        res.status(503).json({ error: 'Không thể lưu báo cáo vào database.', code: 'PERSISTENCE_UNAVAILABLE' });
        return;
      }

      if (forceRefresh) clearProjectContextCache();
      res.status(200).json({
        run: completedRun,
        outputKind,
        requiresGate01: false,
        blueprint: null,
        gate: null,
        modeOutput,
        projectContext,
        mode: intent.mode,
        scope: scopeResult.scope,
        modelUsed,
        usageTokens: totalTokens || null,
        elapsedMs: totalElapsedMs,
      });
      return;
    }

    // =========================================================================
    // BRANCH B: NEW_PROJECT (creates Business Blueprint + GATE_01 as before)
    // =========================================================================
    const steps: OneCommandStep[] = [
      {
        id: 'intent_detection',
        label: 'Nhận diện chế độ & phạm vi khởi tạo dự án mới',
        status: 'completed',
        startedAt: step1Start,
        completedAt: nowIso,
        durationMs: Math.max(1, Date.now() - step1Ms),
        detail: `${modeDef.labelEn} · scope=NEW_PROJECT (${intent.reasonVi})`,
      },
      {
        id: 'context_collection',
        label: 'Thu thập Live Context (GitHub / Vercel / Supabase / Gemini)',
        status: 'completed',
        startedAt: step2Start,
        completedAt: nowIso,
        durationMs: Math.max(1, Date.now() - step2Ms),
        detail: `${projectContext.summaryLine}${projectContext.cacheHit ? ' · cache' : ''}`,
      },
      {
        id: 'ai_analysis',
        label: 'Phân tích AI & sinh Business Blueprint',
        status: 'running',
        startedAt: nowIso,
        completedAt: null,
        durationMs: null,
        detail: `Đang gọi Gemini Flash (${getActiveGeminiModelLabel()})…`,
      },
      {
        id: 'blueprint_persist',
        label: 'Lưu Blueprint & kiểm tra chống trùng Project 360',
        status: 'pending',
      },
      {
        id: 'gate01_queue',
        label: 'Tạo cổng phê duyệt GATE 01 & đồng bộ KB',
        status: 'pending',
      },
    ];

    const runRecord: OneCommandRun = {
      id: runId,
      idempotencyKey,
      requestText: requestText.slice(0, 1200),
      mode: intent.mode,
      scope: 'NEW_PROJECT',
      outputKind: 'BUSINESS_BLUEPRINT',
      requiresGate01: needsGate01,
      intentSource: intent.intentSource,
      targetProjectId: null,
      targetProjectCode: null,
      status: 'running',
      steps,
      modelUsed: null,
      usageTokens: null,
      elapsedMs: null,
      cacheHitContext: projectContext.cacheHit,
      blueprintId: null,
      gateId: null,
      contextCounts: projectContext.counts,
      errorCode: null,
      errorMessage: null,
      remediation: null,
      assignedAgents: modeDef.primaryAgents,
      createdBy: actor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await commitStorePatch(() => {
      const list = Array.isArray(store.oneCommandRuns) ? store.oneCommandRuns : [];
      store.oneCommandRuns = [structuredClone(runRecord), ...list].slice(0, 80);
    });

    const schema = buildModeJsonSchema('new_project');
    const aiStartMs = Date.now();
    try {
      const systemPrompt = [
        `Bạn là AI Project Director của TIM TECH HUB V${SCHEMA_VERSION}. Chế độ hiện tại: ${modeDef.labelEn} (${modeDef.labelVi}).`,
        'Trả về JSON đúng schema bằng tiếng Việt ngắn gọn, súc tích (mỗi chuỗi 1–2 câu, mảng tối đa 5 mục để phản hồi nhanh).',
        'BẮT BUỘC phân biệt bằng nhãn [VERIFIED], [INFERRED] hoặc [UNKNOWN] theo Context thật được cung cấp; tuyệt đối không bịa kết nối hay URL/key giả.',
        'Không trùng lặp với 44 dự án hiện hữu nếu có thể.',
        'recommendedServices chỉ dùng ID: github, vercel, supabase, base44, firebase, payos, cloudflare, resend, brevo, gcp, gemini, cloudinary, sentry, upstash, n8n, postiz.',
      ].join(' ');

      const userPrompt = [
        `=== PROJECT CONTEXT (${projectContext.summaryLine}) ===`,
        projectContext.compactPromptText,
        '',
        `=== YÊU CẦU TỪ TIM (${modeDef.labelEn}) ===`,
        requestText,
      ].join('\n');

      const result = await runGeminiGenerateContent({
        system: systemPrompt,
        prompt: userPrompt,
        responseJsonSchema: schema,
        timeoutMs: 30_000,
        maxOutputTokens: 2048,
        temperature: 0.25,
        baseUrl: geminiBaseUrl,
        requireText: true,
      });

      const aiDurationMs = Date.now() - aiStartMs;
      const parsed = JSON.parse(result.text) as Partial<FactoryBlueprint>;
      const doneIso = new Date().toISOString();
      const totalTokens = result.inputTokens + result.outputTokens;
      const bpCode = String(parsed.code || 'TIM-AI').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'TIM-AI';
      const bpTitle = String(parsed.title || 'Dự án AI Factory mới').slice(0, 120);
      const potentialDup = findPotentialDuplicateProject(store.projects, bpTitle, bpCode);

      const validServices = new Set(store.services.map((s) => s.id));
      const blueprint: FactoryBlueprint = {
        id: makeId('bp'),
        requestText,
        title: bpTitle,
        code: bpCode,
        summary: String(parsed.summary || ''),
        market: String(parsed.market || ''),
        customers: String(parsed.customers || ''),
        competitors: String(parsed.competitors || ''),
        businessModel: String(parsed.businessModel || ''),
        positioning: String(parsed.positioning || ''),
        features: Array.isArray(parsed.features) ? parsed.features.map(String) : [],
        businessArch: String(parsed.businessArch || ''),
        techArch: String(parsed.techArch || ''),
        uiUxPlan: String(parsed.uiUxPlan || ''),
        roadmap: Array.isArray(parsed.roadmap) ? parsed.roadmap.map(String) : [],
        estimatedCostUsd: Number.isFinite(parsed.estimatedCostUsd) ? Math.max(0, Number(parsed.estimatedCostUsd)) : 0,
        risks: Array.isArray(parsed.risks) ? parsed.risks.map(String) : [],
        acceptanceCriteria: Array.isArray(parsed.acceptanceCriteria) ? parsed.acceptanceCriteria.map(String) : [],
        recommendedServices: Array.isArray(parsed.recommendedServices)
          ? parsed.recommendedServices.map(String).filter((id) => validServices.has(id))
          : ['github', 'vercel'],
        recommendedStack: Array.isArray(parsed.recommendedStack) ? parsed.recommendedStack.map(String) : ['TypeScript'],
        status: 'awaiting_gate01',
        linkedProjectId: null,
        modelUsed: result.model,
        createdBy: actor,
        createdAt: doneIso,
        mode: intent.mode,
        targetProjectId: null,
        intentSource: intent.intentSource,
        runId,
        usageTokens: totalTokens || null,
        elapsedMs: Date.now() - startedAtMs,
        contextSummary: projectContext.summaryLine,
        evidenceSummary: projectContext.counts,
        potentialDuplicateProjectId: potentialDup?.id || null,
      };

      const gate: ApprovalGateItem = {
        id: makeId('gate'),
        gateCode: 'GATE_01',
        projectId: null,
        blueprintId: blueprint.id,
        title: `Duyệt chiến lược & kiến trúc: ${blueprint.title}`,
        scopeSummary: blueprint.summary.slice(0, 220),
        ownerOnly: false,
        status: 'pending',
        checklist: [
          'Xác nhận thị trường, khách hàng & định vị',
          potentialDup ? `Kiểm tra trùng lặp với dự án ${potentialDup.code} (${potentialDup.name})` : 'Chốt phạm vi tính năng & kiến trúc',
          `Rà soát chi phí dự kiến ~$${blueprint.estimatedCostUsd}/tháng`,
        ],
        requestedBy: 'AI Project Director',
        requestedAt: doneIso,
      };

      const totalElapsedMs = Date.now() - startedAtMs;
      const finalSteps: OneCommandStep[] = [
        steps[0],
        steps[1],
        {
          ...steps[2],
          status: 'completed',
          completedAt: doneIso,
          durationMs: aiDurationMs,
          detail: `${result.model} · ${aiDurationMs}ms${result.cacheHitDiscovery ? ' · cached model list' : ''}${totalTokens ? ` · ${totalTokens} tokens` : ''}`,
        },
        {
          id: 'blueprint_persist',
          label: 'Lưu Blueprint & kiểm tra chống trùng Project 360',
          status: 'completed',
          startedAt: doneIso,
          completedAt: doneIso,
          durationMs: 1,
          detail: potentialDup ? `Cảnh báo khả năng trùng với ${potentialDup.code}` : `Blueprint ${blueprint.code} sẵn sàng`,
        },
        {
          id: 'gate01_queue',
          label: 'Tạo cổng phê duyệt GATE 01 & đồng bộ KB',
          status: 'completed',
          startedAt: doneIso,
          completedAt: doneIso,
          durationMs: 1,
          detail: `Đã đưa vào hàng chờ duyệt GATE 01 (${gate.id})`,
        },
      ];

      const completedRun: OneCommandRun = {
        ...runRecord,
        status: 'awaiting_approval',
        steps: finalSteps,
        modelUsed: result.model,
        usageTokens: totalTokens || null,
        elapsedMs: totalElapsedMs,
        cacheHitModelDiscovery: result.cacheHitDiscovery,
        blueprintId: blueprint.id,
        gateId: gate.id,
        modeOutput: {
          id: blueprint.id,
          outputKind: 'BUSINESS_BLUEPRINT',
          mode: 'new_project',
          scope: 'NEW_PROJECT',
          blueprintId: blueprint.id,
          gateId: gate.id,
          generatedAt: doneIso,
          summary: blueprint.summary,
        },
        updatedAt: doneIso,
      };

      const persisted = await commitStorePatch(() => {
        store.factoryBlueprints.unshift(blueprint);
        store.approvalGates.unshift(gate);
        store.knowledgeBase.unshift({
          id: makeId('kb'),
          projectId: null,
          kind: 'requirements',
          title: `One Command [${modeDef.labelEn}]: ${blueprint.title}`,
          content: `Yêu cầu gốc: ${requestText}\nContext: ${projectContext.summaryLine}\n\nTóm tắt: ${blueprint.summary}\nKiến trúc: ${blueprint.techArch}`,
          source: 'ai_generated',
          tags: ['OneCommand2', modeDef.labelEn, blueprint.code],
          createdBy: result.model,
          createdAt: doneIso,
        });
        const director = store.factoryAgents.find((a) => a.id === 'agt-director');
        if (director) {
          if (totalTokens > 0) director.tokenUsage += totalTokens;
          director.lastTask = `[${modeDef.labelEn}] ${blueprint.code}`;
          director.lastRunAt = doneIso;
        }
        if (geminiBudget && totalTokens > 0) {
          geminiBudget.tokenCount += totalTokens;
          geminiBudget.updatedAt = doneIso;
        }
        const runs = Array.isArray(store.oneCommandRuns) ? store.oneCommandRuns : [];
        const idx = runs.findIndex((r) => r.id === runId);
        if (idx >= 0) runs[idx] = completedRun;
        else runs.unshift(completedRun);
        store.oneCommandRuns = runs.slice(0, 80);

        appendAudit(store, {
          actor,
          role,
          action: 'factory.one_command_created',
          resourceType: 'factory',
          resourceId: blueprint.id,
          resourceName: blueprint.title,
          detail: `[${modeDef.labelEn}] Sinh blueprint ${blueprint.code} bằng ${result.model} (${totalElapsedMs}ms, ${projectContext.summaryLine}).`,
          severity: 'info',
        });
      });

      if (!persisted) {
        res.status(503).json({
          error: 'Blueprint đã được tạo nhưng không thể lưu vào cơ sở dữ liệu (fail-closed). Vui lòng thử lại.',
          code: 'PERSISTENCE_UNAVAILABLE',
        });
        return;
      }

      clearProjectContextCache();
      res.status(201).json({
        blueprint,
        gate,
        run: completedRun,
        outputKind: 'BUSINESS_BLUEPRINT',
        requiresGate01: true,
        projectContext,
        mode: intent.mode,
        scope: 'NEW_PROJECT',
        modelUsed: result.model,
        usageTokens: totalTokens || null,
        elapsedMs: totalElapsedMs,
      });
    } catch (err) {
      const gwErr = normalizeGatewayError(err, 'Gemini');
      const failIso = new Date().toISOString();
      const totalElapsedMs = Date.now() - startedAtMs;
      const failedRun: OneCommandRun = {
        ...runRecord,
        status: 'failed',
        elapsedMs: totalElapsedMs,
        errorCode: gwErr.code,
        errorMessage: gwErr.message,
        remediation: gwErr.remediation,
        updatedAt: failIso,
        steps: [
          steps[0],
          steps[1],
          {
            ...steps[2],
            status: 'failed',
            completedAt: failIso,
            durationMs: Date.now() - aiStartMs,
            detail: `[${gwErr.code}] ${gwErr.message}`,
          },
          { ...steps[3], status: 'skipped' },
          { ...steps[4], status: 'skipped' },
        ],
      };

      await commitStorePatch(() => {
        const runs = Array.isArray(store.oneCommandRuns) ? store.oneCommandRuns : [];
        const idx = runs.findIndex((r) => r.id === runId);
        if (idx >= 0) runs[idx] = failedRun;
        else runs.unshift(failedRun);
        store.oneCommandRuns = runs.slice(0, 80);
        appendAudit(store, {
          actor,
          role,
          action: 'factory.one_command_failed',
          resourceType: 'factory',
          resourceId: runId,
          resourceName: `One Command (${modeDef.labelEn})`,
          detail: `[${gwErr.code}] ${gwErr.message}`,
          severity: 'warning',
        });
      });

      const statusCode =
        gwErr.code === 'NOT_CONFIGURED' ? 503 :
        gwErr.code === 'QUOTA_429' ? 429 :
        gwErr.code === 'TIMEOUT' ? 504 :
        502;
      res.status(statusCode).json({
        error: gwErr.message,
        errorCode: gwErr.code,
        remediation: gwErr.remediation,
        httpStatus: gwErr.httpStatus,
        run: failedRun,
      });
    }
  });

  // Promote blueprint into a Project 360 (or safely attach to existing Project ID — NEVER duplicate!)
  app.post('/api/factory/blueprints/:id/promote', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo dự án từ blueprint.` });
      return;
    }
    const bp = store.factoryBlueprints.find((b) => b.id === req.params.id);
    if (!bp) {
      res.status(404).json({ error: 'Không tìm thấy blueprint.' });
      return;
    }
    if (bp.status === 'promoted' && bp.linkedProjectId && (!bp.mode || bp.mode === 'new_project')) {
      res.status(409).json({ error: 'Blueprint này đã được chuyển thành dự án Project 360.' });
      return;
    }

    const now = new Date().toISOString();
    const existingTargetId = bp.targetProjectId || bp.linkedProjectId;
    const existingTarget = existingTargetId ? store.projects.find((p) => p.id === existingTargetId && !p.isDeleted) : null;

    // Non-new modes MUST attach to the existing Project 360 without creating a duplicate or overwriting Owner fields.
    if (bp.mode && bp.mode !== 'new_project') {
      if (!existingTarget) {
        res.status(409).json({
          error: 'Blueprint nâng cấp/kiểm toán/sửa lỗi không tìm thấy dự án gốc để liên kết — đã chặn tạo trùng Project 360.',
          code: 'DUPLICATE_PREVENTED',
        });
        return;
      }
      bp.linkedProjectId = existingTarget.id;
      bp.status = 'promoted';
      const existingHistory = Array.isArray(existingTarget.lifecycleHistory) ? existingTarget.lifecycleHistory : [];
      existingHistory.push({
        from: existingTarget.status,
        to: existingTarget.status,
        at: now,
        by: actor,
        note: `[${ONE_COMMAND_MODES[bp.mode].labelEn}] Gắn Blueprint ${bp.code} vào Project 360 (không tạo trùng, chờ duyệt GATE 01).`,
      });
      existingTarget.lifecycleHistory = existingHistory;
      existingTarget.docsCount += 1;
      existingTarget.updatedAt = now;

      let linkedGate = store.approvalGates.find((g) => g.blueprintId === bp.id && g.gateCode === 'GATE_01');
      if (linkedGate) linkedGate.projectId = existingTarget.id;

      appendAudit(store, {
        actor,
        role,
        action: 'factory.blueprint_attached_existing',
        resourceType: 'project',
        resourceId: existingTarget.id,
        resourceName: `${existingTarget.code} ${existingTarget.name}`,
        detail: `Gắn blueprint ${bp.id} (${bp.mode}) vào dự án hiện hữu — không ghi đè trường Owner đã xác nhận.`,
        severity: 'info',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(200).json({ project: existingTarget, gate: linkedGate || null, attachedExisting: true });
      return;
    }

    // Duplicate protection for NEW PROJECT promote
    const allowDuplicate = Boolean(req.body?.allowDuplicate);
    const potentialDup = findPotentialDuplicateProject(store.projects, bp.title, bp.code);
    if (potentialDup && !allowDuplicate) {
      res.status(409).json({
        error: `Phát hiện dự án tương tự "${potentialDup.code} – ${potentialDup.name}". Hãy kiểm tra trước khi tạo Project 360 mới để tránh trùng lặp.`,
        code: 'POTENTIAL_DUPLICATE_PROJECT',
        duplicateProject: { id: potentialDup.id, code: potentialDup.code, name: potentialDup.name },
      });
      return;
    }

    const project: Project = {
      id: makeId('prj'),
      code: bp.code,
      name: bp.title,
      description: bp.summary,
      descriptionEn: bp.summary,
      category: 'AI Factory Project',
      industry: 'Technology',
      businessModel: bp.businessModel || 'SaaS',
      owner: actor,
      team: [actor],
      repository: '',
      domain: '',
      deploymentUrl: '',
      techStack: bp.recommendedStack.length ? bp.recommendedStack : ['TypeScript'],
      environments: ['development', 'experience'],
      services: bp.recommendedServices.length ? bp.recommendedServices : ['github', 'vercel'],
      dependencies: [],
      version: '0.1.0-alpha',
      status: 'PLANNING',
      priority: 'high',
      progress: 15,
      budgetUsd: Math.max(100, bp.estimatedCostUsd * 12),
      operatingCostUsd: 0,
      tags: ['OneCommand', 'AI-Factory'],
      favorite: true,
      templateId: 'tpl-custom',
      docsCount: 1,
      promptsCount: 1,
      customFields: [{ key: 'positioning', label: 'Định vị', value: bp.positioning.slice(0, 120) }],
      lifecycleHistory: [{ from: null, to: 'PLANNING', at: now, by: actor, note: `Khởi tạo từ One Command Blueprint ${bp.code}` }],
      readiness: buildDefaultReadiness('PLANNING'),
      isDeleted: false,
      deletedAt: null,
      approvalRequiredForProd: true,
      createdAt: now,
      updatedAt: now,
    };

    store.projects.unshift(project);
    bp.linkedProjectId = project.id;
    bp.status = 'promoted';

    // V3.0 P0 FIX: Promoting creates Project 360 + SMP01 + workflow starting at GATE 01 checkpoint.
    // NEVER auto-approve GATE_01 during promote! Human Owner must explicitly approve this exact revisionHash.
    const revisionHash = computeRevisionHash({
      id: bp.id,
      code: bp.code,
      title: bp.title,
      summary: bp.summary,
      features: bp.features,
      techArch: bp.techArch,
      acceptanceCriteria: bp.acceptanceCriteria,
    });
    const wfId = makeId('wf');

    let linkedGate = store.approvalGates.find((g) => g.blueprintId === bp.id && g.gateCode === 'GATE_01');
    if (linkedGate) {
      linkedGate.projectId = project.id;
      linkedGate.workflowId = wfId;
      linkedGate.revision = 1;
      linkedGate.revisionHash = revisionHash;
      // Preserve explicit pending/rejected state — never auto-approve on promote.
    } else {
      linkedGate = {
        id: makeId('gate'),
        gateCode: 'GATE_01',
        projectId: project.id,
        blueprintId: bp.id,
        workflowId: wfId,
        revision: 1,
        revisionHash,
        title: `GATE 01 – Phê duyệt phạm vi ${bp.code}`,
        scopeSummary: bp.summary,
        ownerOnly: true,
        status: 'pending',
        checklist: [
          'Xác nhận mục tiêu, thị trường & tiêu chí nghiệm thu',
          'Không trùng lặp repository/Drive folder hiện có',
          'Chấp thuận tạo SMP01 cho revision này',
        ],
        requestedBy: actor,
        requestedAt: now,
      };
      store.approvalGates.unshift(linkedGate);
    }

    // Seed SMP01 prompt version (draft — awaits GATE 01 approval before execution)
    const smp: GeneratedPromptVersion = {
      id: makeId('pv'),
      projectId: project.id,
      versionTag: 'SMP01',
      kind: 'super_mega_prompt',
      title: `${bp.title} – SMP01`,
      goal: bp.summary,
      scope: bp.features,
      technicalRequirements: [bp.techArch, ...bp.recommendedStack],
      acceptanceCriteria: bp.acceptanceCriteria,
      preservationConstraints: ['Không kích hoạt thanh toán thật trước GATE 04', 'Không lưu plaintext secret trong mã nguồn hoặc Knowledge Base'],
      content: `# ${bp.title} — SMP01\n\n## Revision Hash\n${revisionHash}\n\n## Mục tiêu\n${bp.summary}\n\n## Phạm vi tính năng\n${bp.features.map((f) => `- ${f}`).join('\n')}\n\n## Kiến trúc kỹ thuật\n${bp.techArch}\n\n## Tiêu chí nghiệm thu\n${bp.acceptanceCriteria.map((c) => `- ${c}`).join('\n')}`,
      approved: false,
      modelUsed: bp.modelUsed,
      createdBy: actor,
      createdAt: now,
    };
    store.promptVersions.unshift(smp);

    // Create durable workflow paused at GATE 01 (step 1) awaiting explicit Owner approval
    const wf: DurableWorkflow = {
      id: wfId,
      projectId: project.id,
      title: `One Command Pipeline: ${bp.title}`,
      pipeline: [
        'Requirements & Blueprint',
        'GATE 01 – Strategy Approval',
        'SMP01 Prompt Generation',
        'Dev Branch Coding Handoff',
        'Vercel Preview & QA',
        'GATE 02 – UX & Business',
        'GATE 03 – Services & Cost',
        'GATE 04 – Production Go Live',
      ],
      currentStep: 1,
      status: 'checkpoint',
      v3State: 'NEEDS_APPROVAL',
      revision: 1,
      revisionHash,
      worker: 'manual_handoff',
      inputHash: revisionHash,
      evidenceUrl: null,
      checkpointNote: `Đã tạo Project 360 & bản nháp SMP01. Dừng bắt buộc tại GATE 01 chờ Chủ sở hữu (Owner) duyệt revision ${revisionHash}.`,
      idempotencyKey: `wf-${bp.code.toLowerCase()}-r1-${revisionHash.slice(7, 13)}`,
      retryCount: 0,
      maxRetries: 3,
      timeoutSec: 300,
      logs: [
        { at: now, message: `Tạo dự án ${project.code} từ Blueprint ${bp.id} (rev 1 · ${revisionHash}).` },
        { at: now, message: 'KHÔNG tự duyệt GATE 01 khi promote — chờ Owner phê duyệt chính thức.' },
      ],
      simulated: false,
      createdBy: actor,
      updatedAt: now,
    };
    store.durableWorkflows.unshift(wf);

    appendAudit(store, {
      actor,
      role,
      action: 'factory.blueprint_promoted',
      resourceType: 'factory',
      resourceId: project.id,
      resourceName: project.name,
      detail: `Chuyển Blueprint ${bp.code} thành Project 360 (rev 1 · ${revisionHash}); GATE 01 giữ trạng thái "${linkedGate.status}" chờ Owner duyệt.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json({ project, prompt: smp, workflow: wf, gate: linkedGate });
  });

  // TH67-69: Multi-Agent Control Center
  app.put('/api/factory/agents/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền điều chỉnh agent.` });
      return;
    }
    const agent = store.factoryAgents.find((a) => a.id === req.params.id);
    if (!agent) {
      res.status(404).json({ error: 'Không tìm thấy agent.' });
      return;
    }
    if (typeof req.body?.enabled === 'boolean') {
      agent.enabled = req.body.enabled;
      agent.status = agent.enabled ? 'ready' : 'paused';
    }
    if (Number.isFinite(req.body?.budgetUsd)) {
      agent.budgetUsd = Math.max(0, Number(req.body.budgetUsd));
      if (agent.spentUsd >= agent.budgetUsd && agent.budgetUsd > 0) {
        agent.status = 'budget_stopped';
      }
    }
    appendAudit(store, {
      actor,
      role,
      action: 'factory.agent_updated',
      resourceType: 'factory',
      resourceId: agent.id,
      resourceName: agent.name,
      detail: `Cập nhật ${agent.name}: enabled=${agent.enabled}, budget=$${agent.budgetUsd}.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(agent);
  });

  // TH70-72: Per-Project AI Knowledge Base (secret-guarded)
  app.post('/api/factory/knowledge', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thêm vào Knowledge Base.` });
      return;
    }
    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    if (!title || !content) {
      res.status(400).json({ error: 'Tiêu đề và nội dung là bắt buộc.' });
      return;
    }
    if (containsPlaintextSecret(content) || containsPlaintextSecret(title)) {
      res.status(400).json({
        error: 'Bị chặn: Phát hiện chuỗi giống API key, token hoặc thông tin nhạy cảm. Không được lưu bí mật trong Knowledge Base.',
      });
      return;
    }
    const entry: KnowledgeEntry = {
      id: makeId('kb'),
      projectId: req.body?.projectId || null,
      kind: req.body?.kind || 'doc',
      title,
      content,
      source: req.body?.source || 'manual_import',
      tags: Array.isArray(req.body?.tags) ? req.body.tags.map(String) : [],
      createdBy: actor,
      createdAt: new Date().toISOString(),
    };
    store.knowledgeBase.unshift(entry);
    appendAudit(store, {
      actor,
      role,
      action: 'knowledge.created',
      resourceType: 'knowledge',
      resourceId: entry.id,
      resourceName: entry.title,
      detail: `Lưu mục "${entry.kind}" vào AI Knowledge Base (đã qua bộ lọc bí mật).`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(entry);
  });

  app.delete('/api/factory/knowledge/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xóa mục Knowledge Base.` });
      return;
    }
    const idx = store.knowledgeBase.findIndex((k) => k.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy mục kiến thức.' });
      return;
    }
    const [removed] = store.knowledgeBase.splice(idx, 1);
    appendAudit(store, {
      actor,
      role,
      action: 'knowledge.deleted',
      resourceType: 'knowledge',
      resourceId: removed.id,
      resourceName: removed.title,
      detail: 'Gỡ mục khỏi AI Knowledge Base.',
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ ok: true });
  });

  // TH73-74: AI Prompt Engine (versioned SMP01, SMP02, ... via REAL Gemini)
  app.post('/api/factory/prompts/generate', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canRunAiOps) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền sinh prompt bằng AI.` });
      return;
    }
    const projectId = req.body?.projectId || null;
    const goal = String(req.body?.goal || '').trim();
    const kind = (req.body?.kind || 'super_mega_prompt') as GeneratedPromptVersion['kind'];
    if (!goal) {
      res.status(400).json({ error: 'Mục tiêu prompt là bắt buộc.' });
      return;
    }
    if (containsPlaintextSecret(goal)) {
      res.status(400).json({ error: 'Bị chặn: Không đưa bí mật hoặc API key vào yêu cầu sinh prompt.' });
      return;
    }

    const project = projectId ? store.projects.find((p) => p.id === projectId) : null;
    const existingCount = store.promptVersions.filter((pv) => pv.projectId === projectId).length;
    const versionTag = `SMP${String(existingCount + 1).padStart(2, '0')}`;
    const kbContext = store.knowledgeBase
      .filter((k) => k.projectId === projectId || k.projectId === null)
      .slice(0, 4)
      .map((k) => `- [${k.kind}] ${k.title}: ${k.content.slice(0, 180)}`)
      .join('\n');

    try {
      const result = await runGeminiGenerateContent({
        system:
          'Bạn là Prompt Engineer của TIM TECH HUB V1.0. Hãy soạn một Super Mega Prompt hoàn chỉnh bằng tiếng Việt có cấu trúc rõ ràng gồm: Mục tiêu, Phạm vi tính năng, Yêu cầu kỹ thuật, Tiêu chí nghiệm thu, và Điều kiện bảo toàn tính năng hiện có. Không bịa URL/key thật.',
        prompt: [
          `Phiên bản: ${versionTag} (${kind})`,
          project ? `Dự án: ${project.name} (${project.code}) — Stack: ${project.techStack.join(', ')}` : 'Phạm vi: Hệ sinh thái TIM',
          `Mục tiêu mới:\n${goal}`,
          kbContext ? `Ngữ cảnh Knowledge Base:\n${kbContext}` : '',
        ].filter(Boolean).join('\n\n'),
        timeoutMs: 35_000,
        baseUrl: geminiBaseUrl,
        requireText: true,
      });

      const content = result.text;
      const now = new Date().toISOString();
      const pv: GeneratedPromptVersion = {
        id: makeId('pv'),
        projectId,
        versionTag,
        kind,
        title: `${project ? project.name : 'TIM Ecosystem'} – ${versionTag}`,
        goal,
        scope: [goal],
        technicalRequirements: project?.techStack || ['TypeScript'],
        acceptanceCriteria: ['Hoàn thành đúng mục tiêu đã duyệt', 'Không phát sinh lỗi TypeScript / build', 'Không lộ bí mật'],
        preservationConstraints: ['Bảo toàn toàn bộ tính năng đang hoạt động của phiên bản trước', 'Không tự động triển khai Production trước GATE 04'],
        content,
        approved: false,
        modelUsed: result.model,
        createdBy: actor,
        createdAt: now,
      };
      store.promptVersions.unshift(pv);
      appendAudit(store, {
        actor,
        role,
        action: 'factory.prompt_generated',
        resourceType: 'factory',
        resourceId: pv.id,
        resourceName: pv.title,
        detail: `Sinh ${versionTag} bằng ${result.model} từ Project 360 + Knowledge Base.`,
        severity: 'info',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(201).json(pv);
    } catch (err) {
      const gwErr = normalizeGatewayError(err, 'Gemini');
      const statusCode =
        gwErr.code === 'NOT_CONFIGURED' ? 503 :
        gwErr.code === 'QUOTA_429' ? 429 :
        gwErr.code === 'TIMEOUT' ? 504 :
        502;
      res.status(statusCode).json({
        error: gwErr.message,
        errorCode: gwErr.code,
        remediation: gwErr.remediation,
        httpStatus: gwErr.httpStatus,
      });
    }
  });

  // TH75-78: AI Dev Gateway honest status check
  app.post('/api/factory/dev-gateways/:id/test', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const gw = store.devGateways.find((g) => g.id === req.params.id);
    if (!gw) {
      res.status(404).json({ error: 'Không tìm thấy Dev Gateway.' });
      return;
    }
    const now = new Date().toISOString();
    gw.lastCheckedAt = now;
    if (gw.id === 'gw-gemini') {
      const ok = Boolean(process.env.GEMINI_API_KEY);
      gw.status = ok ? 'server_configured' : 'not_connected';
      gw.lastCheckMessage = ok
        ? 'Biến môi trường GEMINI_API_KEY phía máy chủ đang sẵn sàng.'
        : 'Chưa phát hiện GEMINI_API_KEY trên máy chủ.';
    } else if (gw.id === 'gw-openai') {
      const ok = Boolean(process.env.OPENAI_API_KEY);
      gw.status = ok ? 'server_configured' : 'not_connected';
      gw.lastCheckMessage = ok
        ? 'Phát hiện OPENAI_API_KEY phía máy chủ (adapter sẵn sàng tích hợp).'
        : 'Chưa cấu hình OPENAI_API_KEY trên máy chủ. Không giả lập kết nối thành công.';
    } else if (gw.id === 'gw-anthropic') {
      const ok = Boolean(process.env.ANTHROPIC_API_KEY);
      gw.status = ok ? 'server_configured' : 'not_connected';
      gw.lastCheckMessage = ok
        ? 'Phát hiện ANTHROPIC_API_KEY phía máy chủ (adapter sẵn sàng tích hợp).'
        : 'Chưa cấu hình ANTHROPIC_API_KEY trên máy chủ. Không giả lập kết nối thành công.';
    } else if (gw.id === 'gw-aistudio') {
      gw.status = 'manual_handoff';
      gw.lastCheckMessage = 'Chuyển giao thủ công: sao chép SMP prompt từ Prompt Engine để dán vào Google AI Studio.';
    } else {
      gw.status = 'not_connected';
      gw.lastCheckMessage = 'Chưa cấp quyền API/App. Không giả lập kết nối thành công.';
    }
    appendAudit(store, {
      actor,
      role,
      action: 'factory.gateway_tested',
      resourceType: 'factory',
      resourceId: gw.id,
      resourceName: gw.name,
      detail: gw.lastCheckMessage || '',
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(gw);
  });

  // TH81-83: Bounded AI Auto Iteration Engine (NEVER infinite!)
  app.post('/api/factory/iterations/:id/step', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy vòng lặp cải tiến.` });
      return;
    }
    const run = store.iterationRuns.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Không tìm thấy phiên Auto Iteration.' });
      return;
    }
    if (req.body?.action === 'pause') {
      run.status = 'paused';
      run.stopReason = 'Tạm dừng theo yêu cầu TIM.';
      run.updatedAt = new Date().toISOString();
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.json(run);
      return;
    }
    if (run.currentRound >= run.maxRounds) {
      run.status = 'stopped_max_rounds';
      run.stopReason = `Đã đạt giới hạn tối đa ${run.maxRounds} vòng lặp (chống lặp vô hạn).`;
      run.updatedAt = new Date().toISOString();
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(409).json({ error: run.stopReason, run });
      return;
    }
    // V3.0 P0 FIX: Never fabricate fixed cost ($2.40) or tokens (79200).
    // Only accept real telemetry when explicitly provided; otherwise record honest NOT_AVAILABLE.
    const actualCostRaw = req.body?.actualCostUsd;
    const actualTokensRaw = req.body?.actualTokens;
    const hasActualCost = typeof actualCostRaw === 'number' && Number.isFinite(actualCostRaw) && actualCostRaw >= 0;
    const hasActualTokens = typeof actualTokensRaw === 'number' && Number.isFinite(actualTokensRaw) && actualTokensRaw >= 0;

    if (hasActualCost && run.spentUsd + actualCostRaw > run.budgetCapUsd) {
      run.status = 'stopped_budget';
      run.stopReason = `Tự động dừng: chi phí thực ($${actualCostRaw}) vượt trần ngân sách $${run.budgetCapUsd}.`;
      run.updatedAt = new Date().toISOString();
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(429).json({ error: run.stopReason, run });
      return;
    }

    const nextRound = run.currentRound + 1;
    const now = new Date().toISOString();
    run.currentRound = nextRound;
    if (hasActualCost) {
      run.spentUsd = Number((run.spentUsd + actualCostRaw).toFixed(4));
    }
    run.rounds.push({
      round: nextRound,
      stageSummary: 'PROMPT → MANUAL/DEV HANDOFF → PREVIEW → REVIEW → TEST',
      requirementsDiff: nextRound >= run.maxRounds
        ? 'Đã chạm giới hạn vòng lặp — cần bằng chứng kiểm thử thật trước khi trình GATE 02.'
        : `Vòng ${nextRound}: tạo gói SMP tiếp theo; chưa có telemetry chi phí thực từ worker.`,
      missingFeatures: nextRound >= run.maxRounds ? [] : ['Xác minh tải đồng thời trên Staging thật'],
      errorsFound: nextRound >= run.maxRounds ? [] : ['Cần bằng chứng CI & Playwright E2E trên URL Preview thật'],
      securityNotes: ['Chưa phát hiện plaintext secret', 'Chặn push trực tiếp lên Production'],
      perfNotes: ['Chưa có đo lường performance thực (NOT_AVAILABLE)'],
      upgradePrompt: `SMP0${nextRound + 1}: Hoàn thiện tiêu chí vòng ${nextRound}, giữ nguyên tính năng đã nghiệm thu và đính kèm bằng chứng trước GATE 02.`,
      costUsd: hasActualCost ? actualCostRaw : null,
      tokens: hasActualTokens ? Math.round(actualTokensRaw) : null,
      costStatus: hasActualCost || hasActualTokens ? 'ACTUAL' : 'NOT_AVAILABLE',
      at: now,
    });
    run.status = nextRound >= run.maxRounds ? 'awaiting_approval' : 'ready';
    run.stopReason = nextRound >= run.maxRounds
      ? 'Đã chạm giới hạn vòng và chuyển sang chờ TIM phê duyệt GATE 02.'
      : '';
    run.updatedAt = now;

    appendAudit(store, {
      actor,
      role,
      action: 'factory.iteration_step',
      resourceType: 'factory',
      resourceId: run.id,
      resourceName: run.title,
      detail: `Chạy vòng ${nextRound}/${run.maxRounds} (costStatus: ${hasActualCost ? 'ACTUAL' : 'NOT_AVAILABLE'}).`,
      severity: 'info',
      simulated: false,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(run);
  });

  // TH84-87: V3.0 Durable Workflow Engine (revision/hash/workflow/human-bound immutable gates & evidence verification)
  const checkGateApproval = (
    wf: DurableWorkflow,
    stepName: string
  ): { ok: boolean; code?: string; reason?: string } => {
    const match = stepName.match(/GATE[\s_-]*(0[1-4])/i);
    if (!match) return { ok: true };
    const gateCode = `GATE_${match[1]}`;
    const candidates = store.approvalGates.filter((g) => g.gateCode === gateCode);
    const matchingProject = candidates.filter((g) =>
      wf.projectId ? g.projectId === wf.projectId : !g.projectId
    );
    if (matchingProject.length === 0) {
      return {
        ok: false,
        code: 'GATE_APPROVAL_REQUIRED',
        reason: `Chưa có bản ghi ${gateCode} gắn với dự án này.`,
      };
    }

    const approved = matchingProject.filter(
      (g) =>
        g.status === 'approved' &&
        Boolean(g.decidedBy) &&
        !String(g.decidedBy || '').startsWith('ai_agent') &&
        !String(g.decidedBy || '').startsWith('agt-')
    );
    if (approved.length === 0) {
      return {
        ok: false,
        code: 'GATE_APPROVAL_REQUIRED',
        reason: `Cổng ${gateCode} chưa được con người phê duyệt (approved).`,
      };
    }

    // Bind strictly to workflowId (when specified) and revision / revisionHash
    const exactMatch = approved.find((g) => {
      if (g.workflowId && g.workflowId !== wf.id) return false;
      if (wf.revision !== undefined && g.revision !== undefined && g.revision !== wf.revision) return false;
      if (wf.revisionHash && g.revisionHash && g.revisionHash !== wf.revisionHash) return false;
      return true;
    });
    if (!exactMatch) {
      return {
        ok: false,
        code: 'STALE_GATE_APPROVAL',
        reason: `Phê duyệt ${gateCode} cũ không khớp với workflow (${wf.id}) hoặc revision hiện tại (${wf.revisionHash || wf.revision}). Cần duyệt lại revision mới.`,
      };
    }
    return { ok: true };
  };

  app.post('/api/factory/workflows', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo quy trình.` });
      return;
    }
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Tên quy trình là bắt buộc.' });
      return;
    }
    const previousSnapshot = structuredClone(store);
    const now = new Date().toISOString();
    const revisionHash = computeRevisionHash({ title, projectId: req.body?.projectId || null, rev: 1 });
    const wf: DurableWorkflow = {
      id: makeId('wf'),
      projectId: req.body?.projectId || null,
      title,
      pipeline: ['Requirements', 'GATE 01', 'Prompt Engine', 'Dev Build', 'Preview Test', 'GATE 02', 'GATE 03', 'GATE 04'],
      currentStep: 0,
      status: 'queued',
      v3State: 'WAITING',
      revision: 1,
      revisionHash,
      worker: 'manual_handoff',
      inputHash: revisionHash,
      evidenceUrl: null,
      checkpointNote: `Khởi tạo rev 1 (${revisionHash}) — đang chờ bước kiểm tra đầu vào.`,
      idempotencyKey: `wf-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      retryCount: 0,
      maxRetries: 3,
      timeoutSec: 300,
      logs: [{ at: now, message: `Khởi tạo quy trình "${title}" (rev 1 · ${revisionHash}).` }],
      simulated: false,
      createdBy: actor,
      updatedAt: now,
    };
    store.durableWorkflows.unshift(wf);
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.status(201).json(wf);
  });

  app.post('/api/factory/workflows/:id/action', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const wf = store.durableWorkflows.find((w) => w.id === req.params.id);
    if (!wf) {
      res.status(404).json({ error: 'Không tìm thấy quy trình.' });
      return;
    }
    const action = req.body?.action as 'advance' | 'pause' | 'resume' | 'retry' | 'cancel' | 'recover' | 'verify';
    const currentStepName = wf.pipeline[wf.currentStep] || '';
    const now = new Date().toISOString();

    if ((action === 'advance' || action === 'resume' || action === 'verify') && currentStepName.includes('GATE')) {
      const check = checkGateApproval(wf, currentStepName);
      if (!check.ok) {
        res.status(409).json({
          error: check.reason || `Không thể vượt qua ${currentStepName} khi chưa có phê duyệt hợp lệ.`,
          code: check.code || 'GATE_APPROVAL_REQUIRED',
          gateStep: currentStepName,
        });
        return;
      }
    }

    if (action === 'retry' && wf.retryCount >= wf.maxRetries) {
      const previousSnapshot = structuredClone(store);
      wf.status = 'failed';
      wf.v3State = 'FAILED';
      wf.checkpointNote = `Đã chạm giới hạn thử lại (${wf.retryCount}/${wf.maxRetries}). Dừng an toàn.`;
      wf.logs.push({ at: now, message: wf.checkpointNote });
      wf.updatedAt = now;
      appendAudit(store, {
        actor,
        role,
        action: 'workflow.retry_limit_reached',
        resourceType: 'workflow',
        resourceId: wf.id,
        resourceName: wf.title,
        detail: wf.checkpointNote,
        severity: 'warning',
        simulated: false,
      });
      const persisted = await persistOrRespond(req, res, previousSnapshot);
      if (!persisted) return;
      res.status(409).json({
        error: wf.checkpointNote,
        code: 'RETRY_LIMIT_REACHED',
        workflow: wf,
      });
      return;
    }

    if (action === 'verify') {
      const evidenceUrl = String(req.body?.evidenceUrl || '').trim();
      if (!evidenceUrl || !isSafeHttpsUrl(evidenceUrl)) {
        res.status(400).json({
          error: 'Bắt buộc cung cấp đường dẫn bằng chứng HTTPS hợp lệ (CI run / PR / Preview URL) trước khi đánh dấu VERIFIED.',
          code: 'EVIDENCE_URL_REQUIRED',
        });
        return;
      }
      // All mandatory gates up to currentStep must have valid revision-bound approvals
      for (let i = 0; i <= wf.currentStep; i++) {
        const s = wf.pipeline[i] || '';
        if (s.includes('GATE')) {
          const gCheck = checkGateApproval(wf, s);
          if (!gCheck.ok) {
            res.status(409).json({
              error: gCheck.reason,
              code: gCheck.code,
              gateStep: s,
            });
            return;
          }
        }
      }
      const previousSnapshot = structuredClone(store);
      wf.evidenceUrl = evidenceUrl;
      wf.outputHash = computeRevisionHash({ wfId: wf.id, rev: wf.revision || 1, evidenceUrl, at: now });
      wf.status = wf.currentStep >= wf.pipeline.length - 1 ? 'completed' : 'verified';
      wf.v3State = wf.currentStep >= wf.pipeline.length - 1 ? 'COMPLETED' : 'VERIFIED';
      wf.checkpointNote = `Đã xác minh bằng chứng HTTPS (${evidenceUrl}) bởi ${actor}.`;
      wf.logs.push({ at: now, message: wf.checkpointNote });
      wf.updatedAt = now;
      appendAudit(store, {
        actor,
        role,
        action: 'workflow.verified',
        resourceType: 'workflow',
        resourceId: wf.id,
        resourceName: wf.title,
        detail: `${wf.checkpointNote} (outputHash: ${wf.outputHash})`,
        severity: 'info',
        simulated: false,
      });
      const persisted = await persistOrRespond(req, res, previousSnapshot);
      if (!persisted) return;
      res.json(wf);
      return;
    }

    const previousSnapshot = structuredClone(store);

    if (action === 'advance') {
      if (wf.currentStep < wf.pipeline.length - 1) {
        wf.currentStep++;
        const stepName = wf.pipeline[wf.currentStep];
        if (stepName.includes('GATE')) {
          wf.status = 'checkpoint';
          wf.v3State = 'NEEDS_APPROVAL';
          wf.checkpointNote = `Dừng bắt buộc tại ${stepName} chờ con người phê duyệt revision ${wf.revisionHash || wf.revision || 1}.`;
        } else if (stepName.toLowerCase().includes('handoff') || stepName.toLowerCase().includes('coding')) {
          wf.status = 'checkpoint';
          wf.v3State = 'MANUAL_HANDOFF';
          wf.checkpointNote = `Đang chờ bàn giao thủ công (MANUAL_HANDOFF) tại bước ${stepName}.`;
        } else {
          wf.status = 'running';
          wf.v3State = 'RUNNING';
          wf.checkpointNote = `Đang xử lý bước ${stepName} (cần bằng chứng kiểm chứng trước khi VERIFIED).`;
        }
        wf.logs.push({ at: now, message: `Chuyển tới bước ${wf.currentStep + 1}/${wf.pipeline.length}: ${stepName} (${wf.v3State}).` });
      } else {
        // V3.0 P0 FIX: Reaching the final step NEVER automatically sets status='completed'!
        wf.status = 'awaiting_verification';
        wf.v3State = 'WAITING';
        wf.checkpointNote = 'Đã tới bước cuối — CHƯA hoàn tất cho tới khi đính kèm bằng chứng HTTPS (CI/Preview URL) và xác minh.';
        wf.logs.push({ at: now, message: 'Đang chờ bằng chứng xác minh cuối cùng (awaiting_verification).' });
      }
    } else if (action === 'pause') {
      wf.status = 'paused';
      wf.v3State = 'PAUSED';
      wf.checkpointNote = 'Đã tạm dừng an toàn theo yêu cầu.';
      wf.logs.push({ at: now, message: `Tạm dừng bởi ${actor}.` });
    } else if (action === 'resume') {
      wf.status = 'running';
      wf.v3State = 'RUNNING';
      wf.checkpointNote = `Tiếp tục từ bước ${wf.currentStep + 1}: ${wf.pipeline[wf.currentStep]}.`;
      wf.logs.push({ at: now, message: `Tiếp tục chạy từ checkpoint bởi ${actor}.` });
    } else if (action === 'retry') {
      wf.retryCount = wf.retryCount + 1;
      wf.status = 'running';
      wf.v3State = 'RUNNING';
      wf.checkpointNote = `Thử lại lần ${wf.retryCount}/${wf.maxRetries} (idempotency: ${wf.idempotencyKey}).`;
      wf.logs.push({ at: now, message: wf.checkpointNote });
    } else if (action === 'cancel') {
      wf.status = 'cancelled';
      wf.v3State = 'CANCELLED';
      wf.checkpointNote = 'Đã hủy quy trình.';
      wf.logs.push({ at: now, message: `Hủy quy trình bởi ${actor}.` });
    } else if (action === 'recover') {
      wf.status = 'checkpoint';
      wf.v3State = 'WAITING';
      wf.checkpointNote = `Khôi phục trạng thái bền vững tại bước ${wf.currentStep + 1}.`;
      wf.logs.push({ at: now, message: 'Khôi phục checkpoint thành công sau gián đoạn.' });
    }
    wf.updatedAt = now;
    appendAudit(store, {
      actor,
      role,
      action: `workflow.${action}`,
      resourceType: 'workflow',
      resourceId: wf.id,
      resourceName: wf.title,
      detail: wf.checkpointNote,
      severity: action === 'cancel' ? 'warning' : 'info',
      simulated: false,
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.json(wf);
  });

  // TH88-91: 4-Gate Human Approval Gateway (async persisted, immutable approvals, zero AI self-approval)
  app.post('/api/factory/gates/:id/decide', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const gate = store.approvalGates.find((g) => g.id === req.params.id);
    if (!gate) {
      res.status(404).json({ error: 'Không tìm thấy cổng phê duyệt.' });
      return;
    }
    if (gate.status === 'approved' && gate.immutableApproved) {
      res.status(409).json({
        error: `Phê duyệt ${gate.gateCode} trên revision ${gate.revisionHash || gate.revision || 1} là bất biến (immutable). Hãy tạo revision mới nếu cần thay đổi.`,
        code: 'IMMUTABLE_APPROVAL',
      });
      return;
    }
    const decision = req.body?.decision as GateDecisionStatus;
    const note = String(req.body?.note || '').trim();
    const allowed: GateDecisionStatus[] = ['approved', 'rejected', 'changes_requested', 'paused', 'cancelled'];
    if (!allowed.includes(decision)) {
      res.status(400).json({ error: 'Quyết định không hợp lệ.' });
      return;
    }
    if (role === 'ai_agent') {
      res.status(403).json({
        error: 'AI Agent tuyệt đối không được tự phê duyệt cổng quản trị thay Chủ sở hữu (Owner).',
      });
      return;
    }
    if (
      (gate.ownerOnly || gate.gateCode === 'GATE_01' || gate.gateCode === 'GATE_03' || gate.gateCode === 'GATE_04') &&
      !canApproveOwnerGate(getVerifiedActor(req))
    ) {
      res.status(403).json({
        error: `Cổng ${gate.gateCode} yêu cầu quyền Chủ sở hữu (Owner) để phê duyệt hoặc từ chối.`,
      });
      return;
    }
    const previousSnapshot = structuredClone(store);
    gate.status = decision;
    gate.decidedBy = actor;
    gate.decidedAt = new Date().toISOString();
    gate.decisionNote = note;
    if (decision === 'approved') {
      gate.immutableApproved = true;
    }
    if (!Array.isArray(gate.decisionHistory)) {
      gate.decisionHistory = [];
    }
    gate.decisionHistory.unshift({
      decision,
      decidedBy: actor,
      role,
      decidedAt: gate.decidedAt,
      revisionHash: gate.revisionHash,
      note,
      evidenceUrl: typeof req.body?.evidenceUrl === 'string' && isSafeHttpsUrl(req.body.evidenceUrl)
        ? req.body.evidenceUrl.trim()
        : null,
    });

    // Sync linked release if GATE 04 approved
    if (gate.gateCode === 'GATE_04' && gate.projectId && decision === 'approved') {
      const rel = store.releases.find((r) => r.projectId === gate.projectId && r.status === 'awaiting_gate04');
      if (rel) {
        rel.status = 'approved_for_release';
        rel.updatedAt = gate.decidedAt;
      }
    }

    appendExecutionLog(store, {
      workflowId: gate.workflowId || null,
      projectId: gate.projectId || null,
      actor,
      role,
      worker: 'human_approval_gate',
      model: null,
      action: `gate.${gate.gateCode.toLowerCase()}.${decision}`,
      status: decision === 'approved' ? 'VERIFIED' : 'MANUAL_HANDOFF',
      detail: `${gate.gateCode} rev ${gate.revision || 1}: ${decision}${note ? ` — ${note}` : ''}`,
      evidenceUrl: gate.decisionHistory[0]?.evidenceUrl || null,
    });

    appendAudit(store, {
      actor,
      role,
      action: `gate.${gate.gateCode.toLowerCase()}_${decision}`,
      resourceType: 'approval',
      resourceId: gate.id,
      resourceName: gate.title,
      detail: `${gate.gateCode}: ${decision}${note ? ` — ${note}` : ''}`,
      severity: gate.gateCode === 'GATE_04' ? 'critical' : 'warning',
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.json(gate);
  });

  // TH92-94: AI Cost Controller
  app.put('/api/factory/costs/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu hoặc Quản trị viên mới được chỉnh trần ngân sách AI.' });
      return;
    }
    const rule = store.costBudgets.find((c) => c.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Không tìm thấy quy tắc ngân sách.' });
      return;
    }
    if (Number.isFinite(req.body?.monthlyCapUsd)) {
      rule.monthlyCapUsd = Math.max(0, Number(req.body.monthlyCapUsd));
    }
    if (typeof req.body?.autoStopEnabled === 'boolean') {
      rule.autoStopEnabled = req.body.autoStopEnabled;
    }
    rule.updatedAt = new Date().toISOString();
    appendAudit(store, {
      actor,
      role,
      action: 'factory.budget_updated',
      resourceType: 'factory',
      resourceId: rule.id,
      resourceName: rule.scopeLabel,
      detail: `Cập nhật trần ngân sách $${rule.monthlyCapUsd}/tháng (auto-stop: ${rule.autoStopEnabled}). Không tự nâng cấp gói trả phí.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(rule);
  });

  // TH95-99: Production Release Engine & Continuous Improvement
  app.post('/api/factory/releases/prepare', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo bản phát hành.` });
      return;
    }
    const projectId = String(req.body?.projectId || '');
    const project = store.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    const now = new Date().toISOString();
    const version = String(req.body?.version || '1.0.0-rc1').trim();
    const rel: ReleaseRecord = {
      id: makeId('relrec'),
      projectId,
      version,
      environment: req.body?.environment === 'production' ? 'production' : 'preview',
      branch: String(req.body?.branch || `release/${version}`).trim(),
      readinessScore: project.progress,
      rollbackPlan: String(req.body?.rollbackPlan || 'Khôi phục về bản deployment ổn định trước đó và kiểm tra DB snapshot.'),
      monitoringChecks: ['API health check', 'Secret exposure scan', 'GATE 04 sign-off'],
      status: req.body?.environment === 'production' ? 'awaiting_gate04' : 'preview_ready',
      simulated: true,
      createdAt: now,
      updatedAt: now,
    };
    store.releases.unshift(rel);
    appendAudit(store, {
      actor,
      role,
      action: 'release.prepared',
      resourceType: 'release',
      resourceId: rel.id,
      resourceName: `${project.name} ${rel.version}`,
      detail: `Chuẩn bị phát hành (${rel.environment}) — chưa tự triển khai Production khi thiếu GATE 04.`,
      severity: rel.environment === 'production' ? 'warning' : 'info',
      simulated: true,
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(rel);
  });

  app.post('/api/factory/improvements/:id/action', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const imp = store.improvements.find((i) => i.id === req.params.id);
    if (!imp) {
      res.status(404).json({ error: 'Không tìm thấy đề xuất cải tiến.' });
      return;
    }
    const action = req.body?.action as 'approve_dev' | 'dismiss';
    if (action === 'approve_dev' && imp.targetEnv === 'production') {
      res.status(403).json({
        error: 'Thay đổi Production rủi ro cao không được tự chạy — bắt buộc đi qua cổng GATE 04.',
      });
      return;
    }
    imp.status = action === 'approve_dev' ? 'approved_dev' : 'dismissed';
    appendAudit(store, {
      actor,
      role,
      action: `improvement.${action}`,
      resourceType: 'release',
      resourceId: imp.id,
      resourceName: imp.title,
      detail: action === 'approve_dev' ? 'Chấp thuận áp dụng an toàn trên nhánh development.' : 'Bỏ qua đề xuất cải tiến.',
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(imp);
  });

  // --- MASTER PROJECT PORTFOLIO (TIM001-TIM044 & AUTO DISCOVERY) ---

  // Helper: propose project-repository links based on ecosystem mapping rules
  function computeRepoMappings(targetStore: HubStore, actor: string): number {
    const now = new Date().toISOString();
    const existingPair = new Set(
      targetStore.projectRepositoryLinks.map((l) => `${l.projectId}:${l.repositoryId}`)
    );

    const findProjectByCode = (code: string) =>
      targetStore.projects.find((p) => p.code.toUpperCase() === code && !p.isDeleted);

    const rules: Array<{ code: string; test: (name: string, desc: string) => boolean; role: ProjectRepositoryLink['role']; confidence: number; reason: string }> = [
      { code: 'TIM009', test: (n) => /roar/i.test(n), role: 'version', confidence: 90, reason: 'Nhóm phiên bản ROAR Coffee vào hệ sinh thái ROAR Coffee (TIM009).' },
      { code: 'TIM005', test: (n) => /nexo[-_ ]?one|nexoone[-_ ]?asia/i.test(n), role: 'needs_verification', confidence: 88, reason: 'Ứng viên NEXO-One / NEXOONE-ASIA — chờ xác minh vai trò từng repo.' },
      { code: 'TIM024', test: (n) => /socialflow|socivi/i.test(n), role: 'version', confidence: 90, reason: 'Nhóm SocialFlow / SocialFlowV1 / SocialFlow-V1.1 và SOCIVI vào SOCIVI (TIM024).' },
      { code: 'TIM026', test: (n) => /kairo[-_ ]?v1|imix/i.test(n), role: 'needs_verification', confidence: 78, reason: 'Liên kết Kairo-V1 với iMix — cần xác minh trước khi chốt.' },
      { code: 'TIM004', test: (n) => /vinaoffice[-_ ]?suite|nexo[-_ ]?vinaoffice/i.test(n), role: 'primary', confidence: 92, reason: 'Khớp tên bộ NEXO VinaOffice Suite.' },
      { code: 'TIM002', test: (n) => /nexo[-_ ]?erp/i.test(n), role: 'primary', confidence: 92, reason: 'Khớp tên NEXO ERP.' },
      { code: 'TIM003', test: (n) => /vinaoffice/i.test(n) && !/suite|nexo/i.test(n), role: 'primary', confidence: 88, reason: 'Khớp tên VinaOffice.' },
      { code: 'TIM016', test: (n) => /nestra[-_ ]?pro/i.test(n), role: 'primary', confidence: 92, reason: 'Giữ tách biệt NESTRA Pro (TIM016) liên kết với NESTRA.' },
      { code: 'TIM015', test: (n) => /nestra/i.test(n) && !/pro/i.test(n), role: 'primary', confidence: 88, reason: 'Khớp tên NESTRA (TIM015).' },
      { code: 'TIM018', test: (n) => /ntrip[-_ ]?pro/i.test(n), role: 'primary', confidence: 92, reason: 'Giữ tách biệt NTRIP Pro (TIM018) liên kết với NTRIP.' },
      { code: 'TIM017', test: (n) => /ntrip/i.test(n) && !/pro/i.test(n), role: 'primary', confidence: 88, reason: 'Khớp tên NTRIP (TIM017).' },
    ];

    let created = 0;
    for (const repo of targetStore.repositories) {
      let matched = false;
      const rn = repo.name;
      const rd = `${repo.description} ${repo.readmeSnippet}`;

      for (const rule of rules) {
        if (rule.test(rn, rd)) {
          const prj = findProjectByCode(rule.code);
          if (prj && !existingPair.has(`${prj.id}:${repo.id}`)) {
            targetStore.projectRepositoryLinks.unshift({
              id: makeId('prl'),
              projectId: prj.id,
              repositoryId: repo.id,
              role: rule.role,
              confidence: rule.confidence,
              status: rule.role === 'needs_verification' ? 'suggested' : 'suggested',
              reason: rule.reason,
              updatedBy: actor,
              updatedAt: now,
            });
            existingPair.add(`${prj.id}:${repo.id}`);
            created++;
          }
          matched = true;
          break;
        }
      }

      if (!matched) {
        const normRepo = rn.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normRepo.length >= 3) {
          for (const prj of targetStore.projects) {
            if (prj.isDeleted) continue;
            const normPrj = prj.name.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (normPrj.length >= 3 && (normRepo.includes(normPrj) || normPrj.includes(normRepo))) {
              if (!existingPair.has(`${prj.id}:${repo.id}`)) {
                targetStore.projectRepositoryLinks.unshift({
                  id: makeId('prl'),
                  projectId: prj.id,
                  repositoryId: repo.id,
                  role: 'needs_verification',
                  confidence: 70,
                  status: 'suggested',
                  reason: `Đề xuất tự động do tương đồng tên "${repo.name}" ↔ "${prj.name}".`,
                  updatedBy: actor,
                  updatedAt: now,
                });
                existingPair.add(`${prj.id}:${repo.id}`);
                created++;
              }
              break;
            }
          }
        }
      }
    }
    return created;
  }

  // Idempotent Master 44 refresh (never overwrites user-edited projects)
  app.post('/api/portfolio/sync-master-44', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const before = store.projects.length;
    ensureMasterPortfolio(store, buildDefaultReadiness);
    const added = store.projects.length - before;
    appendAudit(store, {
      actor,
      role,
      action: 'portfolio.master_44_synced',
      resourceType: 'project',
      resourceId: 'master-44',
      resourceName: 'TIM001–TIM044',
      detail: `Đồng bộ idempotent danh mục chuẩn: thêm mới ${added} hồ sơ, giữ nguyên toàn bộ dữ liệu người dùng đã chỉnh sửa.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ added, total: store.projects.filter((p) => !p.isDeleted).length });
  });

  // Real paginated GitHub Auto Discovery (NO 84 cap; incremental sync)
  app.post('/api/portfolio/github/discover', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền đồng bộ GitHub.` });
      return;
    }

    const owner = String(req.body?.owner || store.discoverySync.github.owner || 'taminhnghia')
      .trim()
      .replace(/[^A-Za-z0-9\-_]/g, '') || 'taminhnghia';
    const token = process.env.GITHUB_TOKEN || '';
    const scope: 'authenticated' | 'public_only' = token ? 'authenticated' : 'public_only';

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'TIM-TECH-HUB-V1',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const fetched: Array<Record<string, unknown>> = [];
      let page = 1;
      const maxPages = 30; // safety guard (up to 3,000 repos — far above 84)
      while (page <= maxPages) {
        const endpoint = token
          ? `https://api.github.com/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`
          : `https://api.github.com/users/${encodeURIComponent(owner)}/repos?per_page=100&page=${page}&sort=updated`;
        const ghRes = await fetch(endpoint, { headers, signal: AbortSignal.timeout(10_000) });
        if (!ghRes.ok) {
          const text = await ghRes.text();
          throw new Error(`GitHub API HTTP ${ghRes.status}: ${text.slice(0, 180)}`);
        }
        const batch = (await ghRes.json()) as Array<Record<string, unknown>>;
        if (!Array.isArray(batch) || batch.length === 0) break;
        fetched.push(...batch);
        if (batch.length < 100) break;
        page++;
      }

      const now = new Date().toISOString();
      let added = 0;
      let updated = 0;
      let unchanged = 0;

      for (const r of fetched) {
        const ghId = Number(r.id || 0) || null;
        const fullName = String(r.full_name || `${owner}/${r.name}`);
        const pushedAt = r.pushed_at ? String(r.pushed_at) : null;
        const updatedAt = r.updated_at ? String(r.updated_at) : now;
        const existing = store.repositories.find(
          (x) => (ghId && x.githubRepoId === ghId) || x.fullName.toLowerCase() === fullName.toLowerCase()
        );

        const nextRecord: RepositoryRecord = {
          id: existing?.id || makeId('repo'),
          githubRepoId: ghId,
          owner: String((r.owner as { login?: string } | undefined)?.login || owner),
          name: String(r.name || ''),
          fullName,
          url: String(r.html_url || ''),
          defaultBranch: String(r.default_branch || 'main'),
          visibility: r.private ? 'private' : 'public',
          language: String(r.language || 'Unknown'),
          description: String(r.description || ''),
          latestCommitSha: existing?.latestCommitSha || '',
          pushedAt,
          updatedAt,
          readmeSnippet: existing?.readmeSnippet || String(r.description || ''),
          workflowsCount: existing?.workflowsCount || 0,
          buildStatus: existing?.buildStatus || 'unknown',
          source: 'github_api',
          syncedAt: now,
        };

        if (!existing) {
          store.repositories.unshift(nextRecord);
          added++;
        } else if (existing.updatedAt !== updatedAt || existing.pushedAt !== pushedAt || existing.description !== nextRecord.description) {
          Object.assign(existing, nextRecord);
          updated++;
        } else {
          existing.syncedAt = now;
          unchanged++;
        }
      }

      const mappedCount = computeRepoMappings(store, actor);

      store.discoverySync.github = {
        owner,
        lastSyncedAt: now,
        scope,
        repoCount: store.repositories.length,
        added,
        updated,
        unchanged,
        lastMessage:
          scope === 'authenticated'
            ? `Đồng bộ thành công ${fetched.length} repo (gồm private) qua phân trang. +${added} mới, ${updated} cập nhật, ${unchanged} giữ nguyên, đề xuất ${mappedCount} liên kết.`
            : `Đồng bộ ${fetched.length} public repo của ${owner} (chưa có GITHUB_TOKEN máy chủ cho private repo). +${added} mới, ${updated} cập nhật, ${unchanged} giữ nguyên, đề xuất ${mappedCount} liên kết.`,
      };

      appendAudit(store, {
        actor,
        role,
        action: 'portfolio.github_discovered',
        resourceType: 'service',
        resourceId: 'github',
        resourceName: `GitHub Discovery (${owner})`,
        detail: store.discoverySync.github.lastMessage,
        severity: 'info',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.json({ sync: store.discoverySync.github, mappedCount, totalRepos: store.repositories.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể truy cập GitHub API.';
      store.discoverySync.github.lastMessage = `Chưa đồng bộ được từ GitHub API: ${msg}`;
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(502).json({ error: store.discoverySync.github.lastMessage });
    }
  });

  // Manual trigger to re-run project-repository mapping suggestions
  app.post('/api/portfolio/auto-map', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const created = computeRepoMappings(store, actor);
    appendAudit(store, {
      actor,
      role,
      action: 'portfolio.auto_mapped',
      resourceType: 'project',
      resourceId: 'repo-mapping',
      resourceName: 'Project-Repository Mapping',
      detail: `Tạo ${created} đề xuất liên kết mới (không xóa/merge/archive repo bên ngoài).`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json({ created, totalLinks: store.projectRepositoryLinks.length });
  });

  // Verify or reject a repository link
  app.post('/api/portfolio/links/:id/decide', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xác minh liên kết repository.` });
      return;
    }
    const link = store.projectRepositoryLinks.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Không tìm thấy liên kết repository.' });
      return;
    }
    if (req.body?.status === 'verified' || req.body?.status === 'rejected' || req.body?.status === 'suggested') {
      link.status = req.body.status;
    }
    if (req.body?.role) {
      link.role = req.body.role;
    }
    link.updatedBy = actor;
    link.updatedAt = new Date().toISOString();
    appendAudit(store, {
      actor,
      role,
      action: `portfolio.link_${link.status}`,
      resourceType: 'project',
      resourceId: link.projectId,
      resourceName: link.id,
      detail: `Cập nhật trạng thái liên kết repo: ${link.status} (${link.role}).`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(link);
  });

  // Honest Vercel Auto Discovery (requires server-side VERCEL_TOKEN; reads env NAMES ONLY)
  app.post('/api/portfolio/vercel/discover', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền đồng bộ Vercel.` });
      return;
    }
    const token = process.env.VERCEL_TOKEN?.trim() || '';
    if (!token) {
      store.discoverySync.vercel = {
        lastSyncedAt: new Date().toISOString(),
        status: 'not_connected',
        projectCount: store.deployments.length,
        lastMessage: 'Chưa cấu hình VERCEL_TOKEN phía máy chủ. Hệ thống giữ trạng thái trung thực (không giả lập Vercel projects).',
      };
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(200).json({ connected: false, sync: store.discoverySync.vercel });
      return;
    }

    try {
      const collected = await fetchVercelTeamProjects(token.trim());

      const now = new Date().toISOString();
      for (const vp of collected) {
        const vId = String(vp.id || '');
        const vName = String(vp.name || '');
        const link = vp.link as { repo?: string; org?: string } | undefined;
        const repoFull = link?.org && link?.repo ? `${link.org}/${link.repo}` : String(link?.repo || '');
        const matchedRepo = store.repositories.find((r) => r.fullName.toLowerCase() === repoFull.toLowerCase());
        const matchedLink = matchedRepo ? store.projectRepositoryLinks.find((l) => l.repositoryId === matchedRepo.id && l.status !== 'rejected') : null;
        const envNames = Array.isArray(vp.env) ? vp.env.map((e: { key?: string }) => String(e.key || '')).filter(Boolean) : [];
        const latest = Array.isArray(vp.latestDeployments) ? (vp.latestDeployments[0] as { url?: string; readyState?: string; createdAt?: number } | undefined) : undefined;

        const existing = store.deployments.find((d) => d.vercelProjectId === vId);
        const rec: DeploymentRecord = {
          id: existing?.id || makeId('dep'),
          projectId: matchedLink?.projectId || null,
          vercelProjectId: vId,
          vercelProjectName: vName,
          repositoryFullName: repoFull,
          deploymentUrl: latest?.url ? `https://${latest.url}` : '',
          environment: 'preview',
          status: latest?.readyState === 'READY' ? 'ready' : latest?.readyState === 'ERROR' ? 'error' : 'building',
          envVarNames: envNames,
          deployedAt: latest?.createdAt ? new Date(latest.createdAt).toISOString() : null,
          source: 'vercel_api',
        };
        if (existing) Object.assign(existing, rec);
        else store.deployments.unshift(rec);

        if (Array.isArray(vp.alias)) {
          for (const alias of vp.alias) {
            const dName = String(alias);
            if (!store.domains.some((d) => d.domain === dName)) {
              const dom: DomainRecord = {
                id: makeId('dom'),
                projectId: rec.projectId,
                domain: dName,
                environment: 'preview',
                sslStatus: 'active',
                verified: true,
                provider: 'Vercel',
                updatedAt: now,
              };
              store.domains.push(dom);
            }
          }
        }
      }

      store.discoverySync.vercel = {
        lastSyncedAt: now,
        status: 'synced',
        projectCount: collected.length,
        lastMessage: `Đồng bộ thành công ${collected.length} Vercel project (chỉ đọc tên biến môi trường, không đọc secret values).`,
      };
      appendAudit(store, {
        actor,
        role,
        action: 'portfolio.vercel_discovered',
        resourceType: 'service',
        resourceId: 'vercel',
        resourceName: 'Vercel Auto Discovery',
        detail: store.discoverySync.vercel.lastMessage,
        severity: 'info',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.json({ connected: true, sync: store.discoverySync.vercel });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi gọi Vercel API.';
      store.discoverySync.vercel = {
        lastSyncedAt: new Date().toISOString(),
        status: 'error',
        projectCount: store.deployments.length,
        lastMessage: msg,
      };
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(502).json({ error: msg });
    }
  });

  // Update project classification & group
  app.put('/api/portfolio/projects/:id/classify', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền phân loại dự án.` });
      return;
    }
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án.' });
      return;
    }
    if (req.body?.classification) {
      project.classification = req.body.classification as ProjectClassification;
    }
    if (req.body?.groupId) {
      project.groupId = String(req.body.groupId);
    }
    if (req.body?.status) {
      project.status = req.body.status as LifecycleStatus;
    }
    project.updatedAt = new Date().toISOString();
    appendAudit(store, {
      actor,
      role,
      action: 'portfolio.classified',
      resourceType: 'project',
      resourceId: project.id,
      resourceName: `${project.code} ${project.name}`,
      detail: `Phân loại: ${project.classification} · nhóm: ${project.groupId || 'N/A'} · vòng đời: ${project.status}.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(project);
  });

  // Create project group
  app.post('/api/portfolio/groups', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo nhóm dự án.` });
      return;
    }
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Tên nhóm dự án là bắt buộc.' });
      return;
    }
    const grp: ProjectGroup = {
      id: makeId('grp'),
      code: name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'GROUP',
      name,
      nameEn: String(req.body?.nameEn || name),
      description: String(req.body?.description || ''),
      createdAt: new Date().toISOString(),
    };
    store.projectGroups.push(grp);
    appendAudit(store, {
      actor,
      role,
      action: 'portfolio.group_created',
      resourceType: 'project',
      resourceId: grp.id,
      resourceName: grp.name,
      detail: `Tạo nhóm dự án mới ${grp.code}.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(grp);
  });

  // Evidence-based AI Portfolio Audit (REAL Gemini; NO fake progress percentages!)
  app.post('/api/portfolio/audit', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    const roleDef = store.roles.find((r) => r.id === role);
    if (!roleDef?.canRunAiOps) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy AI Portfolio Audit.` });
      return;
    }
    const projectId = String(req.body?.projectId || '');
    const project = store.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: 'Không tìm thấy dự án để audit.' });
      return;
    }

    const linkedRepos = store.projectRepositoryLinks
      .filter((l) => l.projectId === project.id && l.status !== 'rejected')
      .map((l) => {
        const r = store.repositories.find((x) => x.id === l.repositoryId);
        return r ? `${r.fullName} (${r.language}, ${r.visibility}, status=${l.status})` : l.repositoryId;
      });
    const deps = store.deployments.filter((d) => d.projectId === project.id).map((d) => `${d.vercelProjectName} (${d.status}, envKeys=${d.envVarNames.join(',')})`);
    const doms = store.domains.filter((d) => d.projectId === project.id).map((d) => d.domain);
    const envs = store.envVars.filter((e) => e.projectId === project.id).map((e) => `${e.key}:${e.status}`);
    const kb = store.knowledgeBase.filter((k) => k.projectId === project.id).map((k) => `[${k.kind}] ${k.title}: ${k.content.slice(0, 120)}`);
    const tests = store.testRuns.filter((t) => t.projectId === project.id).map((t) => `${t.category}:${t.status}(simulated=${t.simulated})`);

    const schema = {
      type: 'object',
      properties: {
        evidenceSummary: { type: 'string' },
        currentVersion: { type: 'string' },
        implementedFeatures: { type: 'string' },
        missingFeatures: { type: 'string' },
        technicalIssues: { type: 'string' },
        uiUxStatus: { type: 'string' },
        databaseStatus: { type: 'string' },
        authStatus: { type: 'string' },
        paymentStatus: { type: 'string' },
        emailStatus: { type: 'string' },
        domainStatus: { type: 'string' },
        securityStatus: { type: 'string' },
        performanceStatus: { type: 'string' },
        productionReadiness: { type: 'string' },
      },
      required: [
        'evidenceSummary', 'currentVersion', 'implementedFeatures', 'missingFeatures',
        'technicalIssues', 'uiUxStatus', 'databaseStatus', 'authStatus',
        'paymentStatus', 'emailStatus', 'domainStatus', 'securityStatus',
        'performanceStatus', 'productionReadiness',
      ],
    };

    try {
      const evidenceBlock = [
        `Project: ${project.code} – ${project.name}`,
        `Classification: ${project.classification || 'needs_review'} | Lifecycle: ${project.status} | Version: ${project.version}`,
        `Description: ${project.description}`,
        `Linked Repositories: ${linkedRepos.join('; ') || 'NONE (Chưa có repo liên kết)'}`,
        `Deployments: ${deps.join('; ') || 'NONE (Chưa đồng bộ Vercel)'}`,
        `Domains: ${doms.join(', ') || 'NONE'}`,
        `Services: ${project.services.join(', ') || 'NONE'}`,
        `Env metadata (names/statuses only): ${envs.join(', ') || 'NONE'}`,
        `Knowledge Base entries: ${kb.join(' | ') || 'NONE'}`,
        `Test runs: ${tests.join(', ') || 'NONE'}`,
      ].join('\n');

      const result = await runGeminiGenerateContent({
        system:
          'Bạn là chuyên gia kiểm toán kỹ thuật (Portfolio Auditor) của TIM TECH HUB. QUY TẮC BẮT BUỘC: Chỉ đánh giá dựa trên BẰNG CHỨNG được cung cấp. Tuyệt đối KHÔNG bịa phần trăm tiến độ giả, KHÔNG giả định dịch vụ chưa kết nối là đang hoạt động. Hạng mục nào thiếu bằng chứng phải ghi rõ "Chưa đủ bằng chứng". Trả về JSON đúng schema bằng tiếng Việt ngắn gọn.',
        prompt: evidenceBlock,
        responseJsonSchema: schema,
        timeoutMs: 35_000,
        baseUrl: geminiBaseUrl,
        requireText: true,
      });

      const parsed = JSON.parse(result.text) as Partial<PortfolioAuditReport>;
      const report: PortfolioAuditReport = {
        id: makeId('audp'),
        projectId: project.id,
        auditedAt: new Date().toISOString(),
        auditedBy: actor,
        modelUsed: result.model,
        evidenceSummary: String(parsed.evidenceSummary || 'Chưa đủ bằng chứng.'),
        currentVersion: String(parsed.currentVersion || project.version),
        implementedFeatures: String(parsed.implementedFeatures || 'Chưa đủ bằng chứng.'),
        missingFeatures: String(parsed.missingFeatures || 'Chưa đủ bằng chứng.'),
        technicalIssues: String(parsed.technicalIssues || 'Chưa đủ bằng chứng.'),
        uiUxStatus: String(parsed.uiUxStatus || 'Chưa đủ bằng chứng.'),
        databaseStatus: String(parsed.databaseStatus || 'Chưa đủ bằng chứng.'),
        authStatus: String(parsed.authStatus || 'Chưa đủ bằng chứng.'),
        paymentStatus: String(parsed.paymentStatus || 'Chưa đủ bằng chứng.'),
        emailStatus: String(parsed.emailStatus || 'Chưa đủ bằng chứng.'),
        domainStatus: String(parsed.domainStatus || 'Chưa đủ bằng chứng.'),
        securityStatus: String(parsed.securityStatus || 'Chưa đủ bằng chứng.'),
        performanceStatus: String(parsed.performanceStatus || 'Chưa đủ bằng chứng.'),
        productionReadiness: String(parsed.productionReadiness || 'Chưa đủ bằng chứng.'),
        rawNotes: evidenceBlock,
      };
      store.portfolioAudits.unshift(report);
      appendAudit(store, {
        actor,
        role,
        action: 'portfolio.ai_audited',
        resourceType: 'ai_task',
        resourceId: project.id,
        resourceName: `${project.code} ${project.name}`,
        detail: `Hoàn tất AI Portfolio Audit (${result.model}) dựa trên bằng chứng thực có (không tạo phần trăm giả).`,
        severity: 'info',
      });
      if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
      res.status(201).json(report);
    } catch (err) {
      const gwErr = normalizeGatewayError(err, 'Gemini');
      const statusCode =
        gwErr.code === 'NOT_CONFIGURED' ? 503 :
        gwErr.code === 'QUOTA_429' ? 429 :
        gwErr.code === 'TIMEOUT' ? 504 :
        502;
      res.status(statusCode).json({
        error: gwErr.message,
        errorCode: gwErr.code,
        remediation: gwErr.remediation,
        httpStatus: gwErr.httpStatus,
      });
    }
  });

  // Batch Project Development Planner (1, many, or all 44 — gated by approval & concurrency limit)
  app.post('/api/portfolio/batch-plan', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền lập kế hoạch phát triển hàng loạt.` });
      return;
    }
    const projectIds = Array.isArray(req.body?.projectIds) ? req.body.projectIds.map(String) : [];
    const title = String(req.body?.title || `Batch Plan (${projectIds.length} dự án)`).trim();
    const maxConcurrency = Math.max(1, Math.min(5, Number(req.body?.maxConcurrency || 2)));
    const budgetPerProject = Math.max(0, Number(req.body?.budgetPerProjectUsd || 20));
    if (!projectIds.length) {
      res.status(400).json({ error: 'Vui lòng chọn ít nhất một dự án.' });
      return;
    }
    const selected = store.projects.filter((p) => projectIds.includes(p.id) && !p.isDeleted);
    const plan: BatchDevelopmentPlan = {
      id: makeId('bplan'),
      title,
      projectIds: selected.map((p) => p.id),
      maxConcurrency,
      budgetCapUsd: selected.length * budgetPerProject,
      status: 'awaiting_approval',
      items: selected.map((p) => ({
        projectId: p.id,
        projectCode: p.code,
        projectName: p.name,
        status: 'pending_approval',
        budgetUsd: budgetPerProject,
        note: 'Chờ phê duyệt trước khi tạo workflow / triển khai preview.',
      })),
      createdBy: actor,
      createdAt: new Date().toISOString(),
    };
    store.batchPlans.unshift(plan);
    appendAudit(store, {
      actor,
      role,
      action: 'portfolio.batch_plan_created',
      resourceType: 'workflow',
      resourceId: plan.id,
      resourceName: plan.title,
      detail: `Lập kế hoạch cho ${selected.length} dự án (giới hạn song song=${maxConcurrency}, trần=$${plan.budgetCapUsd}). Không tự triển khai khi chưa duyệt.`,
      severity: 'info',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.status(201).json(plan);
  });

  app.post('/api/portfolio/batch-plan/:id/decide', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role !== 'owner') {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu (Owner) mới được phê duyệt chạy kế hoạch hàng loạt.' });
      return;
    }
    const plan = store.batchPlans.find((b) => b.id === req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Không tìm thấy kế hoạch.' });
      return;
    }
    const decision = req.body?.decision as 'approved_queued' | 'paused' | 'cancelled';
    plan.status = decision;
    for (const item of plan.items) {
      item.status = decision === 'approved_queued' ? 'queued' : 'paused';
    }
    appendAudit(store, {
      actor,
      role,
      action: `portfolio.batch_plan_${decision}`,
      resourceType: 'approval',
      resourceId: plan.id,
      resourceName: plan.title,
      detail: `Quyết định kế hoạch hàng loạt: ${decision}.`,
      severity: 'warning',
    });
    if (!(await persistOrRespond(req, res, res.locals.__previousSnapshot || structuredClone(store)))) return;
    res.json(plan);
  });

  // Master Production Setup aggregation (shared vs dedicated services across entire portfolio)
  app.get('/api/portfolio/master-setup', (_req: Request, res: Response) => {
    const active = store.projects.filter((p) => !p.isDeleted);
    const serviceMap = new Map<string, { serviceId: string; name: string; status: string; isolation: 'shared' | 'dedicated'; projectCodes: string[]; missingEnvCount: number }>();
    const dedicatedSet = new Set(['payos', 'firebase', 'base44', 'resend', 'brevo', 'cloudinary', 'postiz']);

    for (const p of active) {
      for (const svcId of p.services) {
        const svc = store.services.find((s) => s.id === svcId);
        if (!serviceMap.has(svcId)) {
          serviceMap.set(svcId, {
            serviceId: svcId,
            name: svc?.name || svcId,
            status: svc?.status || 'not_connected',
            isolation: dedicatedSet.has(svcId) ? 'dedicated' : 'shared',
            projectCodes: [],
            missingEnvCount: 0,
          });
        }
        const entry = serviceMap.get(svcId)!;
        if (!entry.projectCodes.includes(p.code)) entry.projectCodes.push(p.code);
      }
    }

    for (const e of store.envVars) {
      if (e.status === 'missing') {
        const k = e.key.toLowerCase();
        for (const entry of serviceMap.values()) {
          if (k.includes(entry.serviceId) || (entry.serviceId === 'supabase' && k.includes('database'))) {
            entry.missingEnvCount++;
          }
        }
      }
    }

    const aggregated = Array.from(serviceMap.values()).sort((a, b) => b.projectCodes.length - a.projectCodes.length);
    res.json({
      totalProjects: active.length,
      needsReviewCount: active.filter((p) => p.status === 'NEEDS_REVIEW' || p.classification === 'needs_review').length,
      sharedServices: aggregated.filter((s) => s.isolation === 'shared'),
      dedicatedServices: aggregated.filter((s) => s.isolation === 'dedicated'),
    });
  });

  // Reset isolated demo environment (STRICTLY BLOCKED in Production)
  app.post('/api/reset-demo', async (req: Request, res: Response) => {
    if (getAppMode() === 'production') {
      res.status(403).json({
        error: 'Không được phép đặt lại dữ liệu demo trong môi trường Production.',
        code: 'DEMO_RESET_FORBIDDEN_IN_PROD',
      });
      return;
    }
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator') {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu hoặc Quản trị viên mới được đặt lại dữ liệu demo.' });
      return;
    }
    const previousSnapshot = structuredClone(store);
    store = createSeedStore();
    appendAudit(store, {
      actor,
      role,
      action: 'system.demo_reset',
      resourceType: 'system',
      resourceId: 'tim-tech-hub',
      resourceName: 'TIM TECH HUB',
      detail: 'Đặt lại dữ liệu demo cô lập về trạng thái ban đầu (44 hồ sơ TIM001–TIM044, 17 dịch vụ, 100+ phân hệ V2.2.0).',
      severity: 'warning',
      simulated: true,
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.json(sanitizeStoreForClient(store, storageAdapter));
  });

  // ==================== V3.0 / SMP05 PERSISTENT CUSTOMER ZERO & FACTORY APIS ====================
  // Stored persistently inside HubStore (JSON atomic + optimistic lock / Supabase PostgreSQL)

  app.get('/api/v3/customer-zero/summary', (_req: Request, res: Response) => {
    const workflows = store.durableWorkflows;
    const activeProjects = store.projects.filter((p) => !p.isDeleted);
    const pendingGates = store.approvalGates.filter((g) => g.status === 'pending');
    const storageInfo = storageAdapter.getRuntimeInfo();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      mode: getAppMode(),
      persistenceMode: storageInfo.persistenceMode,
      isEphemeral: storageInfo.isEphemeral,
      buckets: {
        running: workflows.filter((w) => w.status === 'running' || w.status === 'queued').length,
        needsApproval: pendingGates.length + workflows.filter((w) => w.v3State === 'NEEDS_APPROVAL' || w.status === 'checkpoint').length,
        failedOrBlocked: workflows.filter((w) => w.status === 'failed' || w.v3State === 'FAILED' || w.v3State === 'BLOCKED').length,
        manualHandoff: workflows.filter((w) => w.v3State === 'MANUAL_HANDOFF' || w.worker === 'manual_handoff').length,
        verifiedOrCompleted: workflows.filter((w) => w.status === 'verified' || w.status === 'completed').length,
      },
      counts: {
        activeProjects: activeProjects.length,
        driveMappings: store.driveRegistry.length,
        sociviPackages: store.sociviPackages.length,
        sociviHold: store.sociviPackages.filter((p) => p.status === 'HOLD').length,
        sociviDryRunReady: store.sociviPackages.filter((p) => p.status === 'DRY_RUN_READY' || p.status === 'EXPORTED').length,
        fixRuns: store.automatedFixRuns.length,
        executionLogs: store.factoryExecutionLogs.length,
      },
      // Honest metrics: never fabricate lead time, cost savings, or QC ratios
      metrics: {
        intakeToPreviewLeadTimeMin: null,
        qcPassRatePct: null,
        actualCostUsd: null,
        savedHours: null,
        status: 'NOT_AVAILABLE',
        note: 'Chỉ ghi nhận số liệu thực khi CI/Vercel Preview & worker telemetry được kết nối.',
      },
    });
  });

  app.get('/api/v3/drive-registry', (_req: Request, res: Response) => {
    const storageInfo = storageAdapter.getRuntimeInfo();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      persistenceMode: storageInfo.persistenceMode,
      storeVersion: storageInfo.currentVersion,
      logicalFolders: V3_LOGICAL_DRIVE_FOLDERS,
      entries: store.driveRegistry,
      oauthConnected: false,
      note: 'Đã lưu bền vững trong store (không dùng biến RAM). Chưa kết nối Google Drive OAuth — chỉ quản lý ánh xạ ID thật và mở link ngoài, không tự tạo/xóa/di chuyển file gốc.',
    });
  });

  app.post('/api/v3/drive-registry/map', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền ánh xạ kho Drive.` });
      return;
    }
    const name = String(req.body?.name || '').trim();
    const externalId = String(req.body?.externalId || '').trim();
    const url = String(req.body?.url || '').trim();
    const sourceKind = (req.body?.sourceKind || 'drive') as DriveRegistryEntry['sourceKind'];
    const urlCheck = validatePublicHttpsTarget(url);
    if (!name || !externalId || !urlCheck.ok) {
      res.status(400).json({ error: urlCheck.ok ? 'Cần tên kho và externalId.' : urlCheck.reason });
      return;
    }
    // Duplicate ID detection BEFORE mapping (no duplicate Drive folder creation)
    if (store.driveRegistry.some((d) => d.externalId.toLowerCase() === externalId.toLowerCase())) {
      res.status(409).json({
        error: `External ID "${externalId}" đã được ánh xạ trước đó. Không tạo trùng thư mục.`,
        code: 'DUPLICATE_DRIVE_MAPPING',
      });
      return;
    }
    const previousSnapshot = structuredClone(store);
    const now = new Date().toISOString();
    const entry: DriveRegistryEntry = {
      id: makeId('drv'),
      code: String(req.body?.code || `DRV-${Date.now().toString(36).toUpperCase()}`).trim().toUpperCase(),
      name,
      projectId: req.body?.projectId || null,
      sourceKind,
      externalId,
      url: urlCheck.url.toString(),
      logicalFolders: Array.isArray(req.body?.logicalFolders) && req.body.logicalFolders.length
        ? req.body.logicalFolders.map(String)
        : [...V3_LOGICAL_DRIVE_FOLDERS],
      syncState: 'mapped_manual',
      checksum: req.body?.checksum ? String(req.body.checksum).trim() : null,
      lastSyncedAt: null,
      notes: String(req.body?.notes || 'Ánh xạ thủ công — chờ OAuth Drive read-only.'),
      createdBy: actor,
      updatedAt: now,
    };
    store.driveRegistry.unshift(entry);
    appendAudit(store, {
      actor,
      role,
      action: 'v3.drive_mapped',
      resourceType: 'service',
      resourceId: entry.id,
      resourceName: entry.name,
      detail: `Ánh xạ bền vững ${entry.sourceKind} ID ${entry.externalId} (không tạo/xóa file gốc).`,
      severity: 'info',
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.status(201).json(entry);
  });

  app.patch('/api/v3/drive-registry/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền cập nhật ánh xạ Drive.` });
      return;
    }
    const entry = store.driveRegistry.find((d) => d.id === req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'Không tìm thấy bản ghi Drive Registry.' });
      return;
    }
    const previousSnapshot = structuredClone(store);
    const now = new Date().toISOString();
    if (typeof req.body?.checksum === 'string') {
      entry.checksum = req.body.checksum.trim() || null;
    } else {
      entry.checksum = computeRevisionHash({ id: entry.externalId, url: entry.url, at: now });
    }
    if (typeof req.body?.notes === 'string' && req.body.notes.trim()) {
      entry.notes = req.body.notes.trim();
    }
    entry.lastSyncedAt = now;
    entry.updatedAt = now;
    // Never mark 'verified' without live Drive OAuth readback
    entry.syncState = 'configuration_required';
    appendAudit(store, {
      actor,
      role,
      action: 'smp05.drive_metadata_synced',
      resourceType: 'service',
      resourceId: entry.id,
      resourceName: entry.name,
      detail: `Cập nhật metadata/checksum cục bộ ${entry.checksum} (chưa kết nối Google Drive OAuth).`,
      severity: 'info',
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.json(entry);
  });

  app.get('/api/v3/socivi', (_req: Request, res: Response) => {
    const storageInfo = storageAdapter.getRuntimeInfo();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      persistenceMode: storageInfo.persistenceMode,
      storeVersion: storageInfo.currentVersion,
      orchestratorOnly: true,
      sociviConnected: false,
      quotaPolicy: V3_SOCIVI_QUOTA_POLICY,
      packages: store.sociviPackages,
      note: 'Đã lưu bền vững trong store. TIM TECH HUB chỉ đóng vai trò Orchestrator — SOCIVI xử lý lịch/publish thật. Chưa kết nối API SOCIVI nên giữ chế độ Export/Dry-run (MANUAL_HANDOFF).',
    });
  });

  app.post('/api/v3/socivi/packages', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo gói SOCIVI.` });
      return;
    }
    const projectCode = String(req.body?.projectCode || 'ROAR').trim().toUpperCase();
    const contentCode = String(req.body?.contentCode || '').trim().toUpperCase();
    const revision = Math.max(1, Number(req.body?.revision || 1));
    const platform = (req.body?.platform || 'facebook') as SociviPackage['platform'];
    const captionVi = String(req.body?.captionVi || '').trim();
    if (!contentCode || !captionVi) {
      res.status(400).json({ error: 'Mã nội dung (contentCode) và caption tiếng Việt là bắt buộc.' });
      return;
    }
    if (containsPlaintextSecret(captionVi)) {
      res.status(400).json({ error: 'Bị chặn: không đưa token/mật khẩu vào gói nội dung SOCIVI.' });
      return;
    }
    // Block duplicate contentCode + revision on same channel/platform
    if (
      store.sociviPackages.some(
        (p) =>
          p.projectCode === projectCode &&
          p.platform === platform &&
          p.contentCode === contentCode &&
          p.revision === revision
      )
    ) {
      res.status(409).json({
        error: `Đã tồn tại ${projectCode}/${contentCode} rev ${revision} trên ${platform}. Không tạo/đăng trùng revision.`,
        code: 'DUPLICATE_CONTENT_REVISION',
      });
      return;
    }
    const previousSnapshot = structuredClone(store);
    const pkg: SociviPackage = {
      id: makeId('soc'),
      projectCode,
      channelId: String(req.body?.channelId || `${platform}-${projectCode.toLowerCase()}`),
      platform,
      contentCode,
      revision,
      captionVi,
      captionEn: req.body?.captionEn ? String(req.body.captionEn).trim() : undefined,
      approvalStatus: 'hold',
      qcPassed: Boolean(req.body?.qcPassed),
      cipCompliant: Boolean(req.body?.cipCompliant),
      media: Array.isArray(req.body?.media) ? req.body.media : [],
      plannedSlotIct: String(req.body?.plannedSlotIct || 'Chờ xác minh lịch (2–5 slot/ngày ICT)'),
      status: 'HOLD',
      idempotencyKey: `socivi-${projectCode}-${contentCode}-r${revision}`,
      postId: null,
      permalink: null,
      sourceNote: String(req.body?.sourceNote || 'Tạo gói dry-run mới (mặc định HOLD an toàn).'),
      createdBy: actor,
      updatedAt: new Date().toISOString(),
    };
    store.sociviPackages.unshift(pkg);
    appendAudit(store, {
      actor,
      role,
      action: 'smp05.socivi_package_created',
      resourceType: 'service',
      resourceId: pkg.id,
      resourceName: `${pkg.projectCode}/${pkg.contentCode} rev ${pkg.revision}`,
      detail: `Tạo gói SOCIVI bền vững (mặc định HOLD an toàn) trên ${pkg.platform}.`,
      severity: 'info',
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.status(201).json(pkg);
  });

  app.patch('/api/v3/socivi/packages/:id', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền cập nhật gói SOCIVI.` });
      return;
    }
    const pkg = store.sociviPackages.find((p) => p.id === req.params.id);
    if (!pkg) {
      res.status(404).json({ error: 'Không tìm thấy gói SOCIVI.' });
      return;
    }
    if (role === 'ai_agent') {
      res.status(403).json({ error: 'AI Agent không được tự gỡ HOLD hoặc đánh dấu PUBLISHED gói SOCIVI.' });
      return;
    }
    const previousSnapshot = structuredClone(store);
    const action = String(req.body?.action || '').trim();
    if (action === 'hold') {
      pkg.approvalStatus = 'hold';
      pkg.status = 'HOLD';
      pkg.sourceNote = String(req.body?.note || 'Chuyển về trạng thái HOLD chờ kiểm duyệt.');
    } else if (action === 'approve_dry_run') {
      if (role !== 'owner' && role !== 'administrator') {
        res.status(403).json({ error: 'Chỉ Owner/Administrator mới được duyệt gỡ HOLD.' });
        return;
      }
      pkg.approvalStatus = 'approved';
      pkg.qcPassed = true;
      pkg.cipCompliant = true;
      pkg.status = 'DRY_RUN_READY';
      pkg.sourceNote = String(req.body?.note || 'Đã duyệt thủ công — sẵn sàng xuất gói Dry-Run (MANUAL_HANDOFF).');
    } else if (action === 'record_published') {
      const postId = String(req.body?.postId || '').trim();
      const permalink = String(req.body?.permalink || '').trim();
      const check = validatePublicHttpsTarget(permalink);
      if (!postId || !check.ok) {
        res.status(400).json({
          error: 'Để đánh dấu PUBLISHED_VERIFIED bắt buộc phải cung cấp postId thật và permalink HTTPS công khai.',
          code: 'PUBLISH_EVIDENCE_REQUIRED',
        });
        return;
      }
      pkg.postId = postId;
      pkg.permalink = check.url.toString();
      pkg.status = 'PUBLISHED_VERIFIED';
      pkg.sourceNote = String(req.body?.note || `Đã ghi nhận bằng chứng đăng thật (Post ID: ${postId}).`);
    } else {
      res.status(400).json({ error: 'Hành động không hợp lệ (hold | approve_dry_run | record_published).' });
      return;
    }
    pkg.updatedAt = new Date().toISOString();
    appendAudit(store, {
      actor,
      role,
      action: `smp05.socivi_${action}`,
      resourceType: 'service',
      resourceId: pkg.id,
      resourceName: `${pkg.projectCode}/${pkg.contentCode} rev ${pkg.revision}`,
      detail: pkg.sourceNote,
      severity: action === 'record_published' ? 'warning' : 'info',
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.json(pkg);
  });

  app.post('/api/v3/socivi/packages/:id/dry-run', (req: Request, res: Response) => {
    const pkg = store.sociviPackages.find((p) => p.id === req.params.id);
    if (!pkg) {
      res.status(404).json({ error: 'Không tìm thấy gói SOCIVI.' });
      return;
    }
    if (pkg.approvalStatus === 'hold' || pkg.status === 'HOLD') {
      res.status(409).json({
        error: `Gói ${pkg.contentCode} rev ${pkg.revision} đang ở trạng thái HOLD — bị chặn xuất bản/xếp lịch tự động.`,
        code: 'PACKAGE_ON_HOLD',
      });
      return;
    }
    if (!pkg.qcPassed || !pkg.cipCompliant || pkg.media.length === 0) {
      res.status(409).json({
        error: `Gói ${pkg.contentCode} chưa đủ điều kiện QC/CIP hoặc thiếu media có thứ tự.`,
        code: 'QC_OR_MEDIA_MISSING',
      });
      return;
    }
    res.json({
      dryRun: true,
      published: false,
      handoffMode: 'MANUAL_HANDOFF',
      note: 'Chỉ xuất gói hợp đồng JSON cho SOCIVI — KHÔNG đánh dấu PUBLISHED khi chưa có Post ID, permalink và readback thật.',
      contract: {
        idempotencyKey: pkg.idempotencyKey,
        project: pkg.projectCode,
        channel: pkg.channelId,
        platform: pkg.platform,
        contentCode: pkg.contentCode,
        revision: pkg.revision,
        approvalStatus: pkg.approvalStatus,
        orderedMedia: pkg.media.map((m) => ({ order: m.order, assetId: m.assetId, role: m.role, checksum: m.checksum })),
        plannedSlotIct: pkg.plannedSlotIct,
      },
    });
  });

  // ==================== SMP05 AUTONOMOUS FACTORY APIS ====================

  app.get('/api/factory/fix-runs', (_req: Request, res: Response) => {
    res.json({
      schemaVersion: SCHEMA_VERSION,
      runs: store.automatedFixRuns,
    });
  });

  app.post('/api/factory/fix-runs', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Automated Fix Engine.` });
      return;
    }
    const rawLog = String(req.body?.logText || '').trim();
    if (rawLog.length < 5) {
      res.status(400).json({ error: 'Vui lòng dán nội dung build/CI log tối thiểu 5 ký tự.' });
      return;
    }
    if (containsPlaintextSecret(rawLog)) {
      res.status(400).json({ error: 'Bị chặn: Phát hiện chuỗi giống API key/token bí mật trong log. Hãy lọc bỏ secret trước khi lưu.' });
      return;
    }
    const projectId = req.body?.projectId ? String(req.body.projectId) : null;
    const branch = String(req.body?.branch || 'smp05/auto-fix').trim().slice(0, 80);
    const sourceLabel = String(req.body?.sourceLabel || 'manual-ci-log').trim().slice(0, 80);
    const evidenceRaw = typeof req.body?.evidenceUrl === 'string' ? req.body.evidenceUrl.trim() : '';
    let evidenceUrl: string | null = null;
    if (evidenceRaw) {
      const check = validatePublicHttpsTarget(evidenceRaw);
      if (!check.ok) {
        res.status(400).json({ error: `evidenceUrl không hợp lệ: ${check.reason}` });
        return;
      }
      evidenceUrl = check.url.toString();
    }

    const analysis = classifyBuildLog(rawLog);
    const previousSnapshot = res.locals.__previousSnapshot || structuredClone(store);
    const commitRef = typeof req.body?.commitRef === 'string' && req.body.commitRef.trim()
      ? req.body.commitRef.trim().slice(0, 64)
      : null;
    const run: AutomatedFixRun = {
      id: makeId('fix'),
      projectId,
      branch,
      commitRef,
      sourceLabel,
      logExcerpt: redactSecrets(rawLog.slice(0, 2000)),
      rootCause: analysis.rootCause,
      category: analysis.category,
      severity: analysis.severity,
      resolutionMode: 'manual_handoff',
      matchedSignals: analysis.matchedSignals,
      remediationPlan: analysis.remediationPlan,
      suggestedCommand: analysis.suggestedCommand,
      status: 'MANUAL_HANDOFF' as HonestExecutionStatus,
      evidenceUrl,
      costUsd: null,
      tokens: null,
      costStatus: 'NOT_AVAILABLE',
      createdBy: actor,
      createdAt: new Date().toISOString(),
    };
    store.automatedFixRuns.unshift(run);
    appendExecutionLog(store, {
      workflowId: null,
      projectId,
      actor,
      role,
      worker: 'automated_fix_classifier',
      model: 'deterministic-rules-v1',
      action: 'fix.log_analyzed',
      status: 'MANUAL_HANDOFF',
      detail: `Phân loại lỗi ${run.category} (${run.severity}) trên branch ${run.branch} — chờ lập trình viên/CI áp dụng bản vá.`,
      evidenceUrl,
    });
    appendAudit(store, {
      actor,
      role,
      action: 'smp05.fix_run_created',
      resourceType: 'factory',
      resourceId: run.id,
      resourceName: `${run.category} · ${run.branch}`,
      detail: `Phân tích log lỗi (${run.matchedSignals.join(', ')}) — KHÔNG tự ghi đè code.`,
      severity: run.severity === 'critical' ? 'critical' : 'info',
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.status(201).json(run);
  });

  app.get('/api/factory/execution-logs', (_req: Request, res: Response) => {
    res.json({
      schemaVersion: SCHEMA_VERSION,
      logs: store.factoryExecutionLogs,
    });
  });

  app.post('/api/factory/prompts/:id/approve', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (role === 'ai_agent') {
      res.status(403).json({ error: 'AI Agent tuyệt đối không được tự phê duyệt phiên bản prompt.' });
      return;
    }
    if (!canApproveOwnerGate(getVerifiedActor(req))) {
      res.status(403).json({ error: 'Chỉ Chủ sở hữu (Owner) mới được phê duyệt chính thức phiên bản prompt.' });
      return;
    }
    const pv = store.promptVersions.find((p) => p.id === req.params.id);
    if (!pv) {
      res.status(404).json({ error: 'Không tìm thấy phiên bản prompt.' });
      return;
    }
    const previousSnapshot = structuredClone(store);
    const now = new Date().toISOString();
    pv.approved = true;
    pv.approvedBy = actor;
    pv.approvedAt = now;
    appendExecutionLog(store, {
      workflowId: null,
      projectId: pv.projectId,
      actor,
      role,
      worker: 'human_prompt_review',
      model: pv.modelUsed,
      action: 'prompt.approved',
      status: 'VERIFIED',
      detail: `Owner phê duyệt phiên bản ${pv.versionTag}: ${pv.title}`,
      evidenceUrl: null,
    });
    appendAudit(store, {
      actor,
      role,
      action: 'smp05.prompt_approved',
      resourceType: 'factory',
      resourceId: pv.id,
      resourceName: `${pv.versionTag} · ${pv.title}`,
      detail: 'Phê duyệt prompt bởi Owner (không phải AI tự duyệt).',
      severity: 'info',
    });
    const persisted = await persistOrRespond(req, res, previousSnapshot);
    if (!persisted) return;
    res.json(pv);
  });

  app.post('/api/smp05/deployments/probe', async (req: Request, res: Response) => {
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thực hiện kiểm tra URL.` });
      return;
    }
    const rawUrl = String(req.body?.url || '').trim();
    const check = await validatePublicHttpsTargetWithDns(rawUrl);
    if (!check.ok) {
      res.status(400).json({ error: check.reason, code: 'SSRF_BLOCKED' });
      return;
    }
    const start = Date.now();
    try {
      const { response, finalUrl, redirectsFollowed } = await safePublicHttpsFetch(check.url.toString(), {
        timeoutMs: 6000,
        userAgent: 'TIM-TECH-HUB-Probe/3.2',
        maxRedirects: 3,
      });
      const latencyMs = Date.now() - start;
      const status = response.status >= 200 && response.status < 400 ? 'VERIFIED' : 'FAILED';
      res.json({
        url: check.url.toString(),
        finalUrl,
        redirectsFollowed,
        reachable: response.status >= 200 && response.status < 400,
        httpStatus: response.status,
        latencyMs,
        sslHttps: true,
        serverHeader: response.headers.get('server') || null,
        contentType: response.headers.get('content-type') || null,
        status,
        checkedAt: new Date().toISOString(),
        checkedBy: actor,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      if (msg.startsWith('SSRF_BLOCKED:')) {
        res.status(400).json({ error: msg.replace(/^SSRF_BLOCKED:\s*/, ''), code: 'SSRF_BLOCKED' });
        return;
      }
      res.json({
        url: check.url.toString(),
        reachable: false,
        httpStatus: null,
        latencyMs: Date.now() - start,
        sslHttps: true,
        status: 'FAILED',
        error: redactSecrets(msg),
        checkedAt: new Date().toISOString(),
        checkedBy: actor,
      });
    }
  });

  // Live probe endpoint for all 15 Service Connection Center adapters (DB-persisted)
  app.post('/api/adapters/:id/probe', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const adapterId = String(req.params.id || '').trim().toLowerCase();
    const adapter = listAllAdapterStatuses(store.adapterVerifications).find((a) => a.id === adapterId);
    if (!adapter) {
      res.status(404).json({ error: `Không tìm thấy dịch vụ "${adapterId}".` });
      return;
    }
    if (adapter.state === 'MANUAL_HANDOFF') {
      res.json({
        id: adapter.id,
        name: adapter.name,
        state: 'MANUAL_HANDOFF',
        probed: false,
        persisted: false,
        message: adapter.note,
      });
      return;
    }
    if (!adapter.keyPresent) {
      res.json({
        id: adapter.id,
        name: adapter.name,
        state: 'NOT_CONFIGURED',
        probed: false,
        persisted: false,
        errorCode: 'NOT_CONFIGURED',
        remediation: adapter.setupInstructions,
        message: `Chưa cấu hình biến môi trường: ${adapter.envKeys.join(', ') || 'N/A'}.`,
      });
      return;
    }

    const start = Date.now();
    try {
      if (adapterId === 'github') {
        const ghRes = await fetch('https://api.github.com/user', {
          headers: {
            Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'TIM-TECH-HUB/4.0.0',
          },
          redirect: 'error',
          signal: AbortSignal.timeout(8_000),
        });
        if (!ghRes.ok) {
          const errBody = await ghRes.text().catch(() => '');
          throw classifyHttpProviderError({
            provider: 'GitHub',
            httpStatus: ghRes.status,
            bodyText: errBody,
            secret: process.env.GITHUB_TOKEN,
          });
        }
        const latencyMs = Date.now() - start;
        const rec = recordAdapterProbeResult('github', true, undefined, 'CONNECTED', { latencyMs, source: 'live_probe' });
        const p = await persistAdapterVerification(req, rec, `Probe GitHub thành công (${latencyMs}ms).`);
        res.json({ id: 'github', name: adapter.name, state: 'CONNECTED', probed: true, persisted: p.persisted, persistenceWarning: p.persisted ? undefined : p.error, latencyMs, lastVerifiedAt: rec.lastVerifiedAt, message: 'Đã xác minh truy cập GitHub API thành công.' });
        return;
      }
      if (adapterId === 'vercel') {
        const vcRes = await fetch(buildVercelScopedUrl('/v9/projects/tth-v1'), {
          headers: { Authorization: `Bearer ${process.env.VERCEL_TOKEN}` },
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        });
        if (!vcRes.ok) {
          const errBody = await vcRes.text().catch(() => '');
          throw classifyHttpProviderError({
            provider: 'Vercel',
            httpStatus: vcRes.status,
            bodyText: errBody,
            secret: process.env.VERCEL_TOKEN,
          });
        }
        const latencyMs = Date.now() - start;
        const rec = recordAdapterProbeResult('vercel', true, undefined, 'CONNECTED', { latencyMs, source: 'live_probe' });
        const p = await persistAdapterVerification(req, rec, `Probe Vercel team/project thành công (${latencyMs}ms).`);
        res.json({ id: 'vercel', name: adapter.name, state: 'CONNECTED', probed: true, persisted: p.persisted, persistenceWarning: p.persisted ? undefined : p.error, latencyMs, lastVerifiedAt: rec.lastVerifiedAt, message: 'Đã xác minh quyền đọc project TTH-V1 trong team Vercel đã cấu hình.' });
        return;
      }
      if (adapterId === 'supabase') {
        const probe = await storageAdapter.probeHealth(true);
        if (!probe.healthy) throw new Error(probe.error || 'Supabase unreachable');
        const latencyMs = Date.now() - start;
        const rec = recordAdapterProbeResult('supabase', true, undefined, 'CONNECTED', { latencyMs, source: 'live_probe' });
        const p = await persistAdapterVerification(req, rec, `Probe Supabase thành công (${latencyMs}ms).`);
        res.json({ id: 'supabase', name: adapter.name, state: 'CONNECTED', probed: true, persisted: p.persisted, persistenceWarning: p.persisted ? undefined : p.error, latencyMs, lastVerifiedAt: probe.checkedAt, message: 'Đã xác minh kết nối Supabase PostgreSQL thành công.' });
        return;
      }
      if (adapterId === 'neon') {
        const { actor, role } = getActor(req);
        const snap = await verifyNeonFull(neonAdapterOptions, store.neonState?.lastSnapshot || null, true);
        const isConnected = snap.apiStatus === 'VERIFIED' || snap.sqlStatus === 'VERIFIED';
        const adapterState = snap.overallStatus === 'NOT_CONFIGURED'
          ? 'NOT_CONFIGURED'
          : isConnected
          ? 'CONNECTED'
          : 'ERROR';
        const latencyMs = snap.sqlLatencyMs ?? snap.apiLatencyMs ?? Math.max(0, Date.now() - start);
        const rec = recordAdapterProbeResult(
          'neon',
          isConnected,
          isConnected ? undefined : (snap.lastError || `Neon API=${snap.apiStatus}, SQL=${snap.sqlStatus}`),
          isConnected ? 'CONNECTED' : 'ERROR',
          { latencyMs, httpStatus: snap.httpStatus ?? undefined, source: 'live_probe' }
        );
        const logEntry = createNeonLogEntry({ action: 'probe', actor, role, snapshot: snap });
        const p = await persistAdapterVerification(req, rec, logEntry.summary);
        await commitStorePatch(() => {
          store.neonState = {
            lastSnapshot: snap,
            logs: [logEntry, ...(store.neonState?.logs || [])].slice(0, 60),
          };
        });
        res.json({
          id: 'neon',
          name: adapter.name,
          state: adapterState,
          probed: true,
          persisted: p.persisted,
          persistenceWarning: p.persisted ? undefined : p.error,
          latencyMs,
          httpStatus: snap.httpStatus,
          errorCode: snap.apiStatus === 'PERMISSION_REQUIRED' ? 'PERMISSION_REQUIRED' : snap.apiStatus === 'RATE_LIMITED' ? 'RATE_LIMITED' : null,
          lastVerifiedAt: snap.lastVerifiedAt,
          apiStatus: snap.apiStatus,
          sqlStatus: snap.sqlStatus,
          message: `Neon API=${snap.apiStatus}, SQL=${snap.sqlStatus}${snap.lastError ? ` · ${redactNeonSecretText(snap.lastError)}` : ''}`,
        });
        return;
      }
      if (adapterId === 'gemini') {
        const probeResult = await probeGeminiLive({
          timeoutMs: GEMINI_PROBE_TIMEOUT_MS,
          baseUrl: geminiBaseUrl,
        });
        const rec = recordAdapterProbeResult('gemini', true, undefined, 'CONNECTED', {
          latencyMs: probeResult.latencyMs,
          model: probeResult.model,
          availableFlashModels: probeResult.availableFlashModels,
          source: 'live_probe',
        });
        const p = await persistAdapterVerification(
          req,
          rec,
          `Probe Gemini thành công (model: ${probeResult.model}, ${probeResult.latencyMs}ms).`,
        );
        res.json({
          id: 'gemini',
          name: adapter.name,
          state: 'CONNECTED',
          probed: true,
          persisted: p.persisted,
          persistenceWarning: p.persisted ? undefined : p.error,
          latencyMs: probeResult.latencyMs,
          model: probeResult.model,
          availableFlashModels: probeResult.availableFlashModels,
          errorCode: null,
          httpStatus: 200,
          remediation: null,
          lastVerifiedAt: rec.lastVerifiedAt,
          message: `Đã xác minh Gemini (${probeResult.model}, ${probeResult.latencyMs}ms).`,
        });
        return;
      }
      if (adapterId === 'openai' || adapterId === 'anthropic') {
        const result = await runAiCompletion({
          provider: adapterId as AiProviderId,
          prompt: 'Reply strictly with OK',
          timeoutMs: GEMINI_PROBE_TIMEOUT_MS,
          maxRetries: 0,
        });
        const rec = recordAdapterProbeResult(adapterId, true, undefined, 'CONNECTED', {
          latencyMs: result.latencyMs,
          model: result.model,
          source: 'live_probe',
        });
        const p = await persistAdapterVerification(req, rec, `Probe ${adapter.name} thành công (${result.model}, ${result.latencyMs}ms).`);
        res.json({
          id: adapterId,
          name: adapter.name,
          state: 'CONNECTED',
          probed: true,
          persisted: p.persisted,
          persistenceWarning: p.persisted ? undefined : p.error,
          latencyMs: result.latencyMs,
          model: result.model,
          lastVerifiedAt: rec.lastVerifiedAt,
          message: `Đã xác minh ${adapter.name} (${result.model}).`,
        });
        return;
      }
      if (adapterId === 'n8n' || adapterId === 'postiz' || adapterId === 'socivi') {
        const target =
          adapterId === 'n8n'
            ? process.env.N8N_WEBHOOK_BASE_URL || ''
            : adapterId === 'postiz'
            ? process.env.POSTIZ_API_URL || ''
            : process.env.SOCIVI_API_BASE_URL || '';
        const { response } = await safePublicHttpsFetch(target, { timeoutMs: 5000, maxRedirects: 1 });
        if (response.status >= 500) {
          throw classifyHttpProviderError({
            provider: adapter.name,
            httpStatus: response.status,
            bodyText: '',
          });
        }
        const latencyMs = Date.now() - start;
        const rec = recordAdapterProbeResult(adapterId, true, undefined, 'CONNECTED', { latencyMs, source: 'live_probe' });
        const p = await persistAdapterVerification(req, rec, `Probe ${adapter.name} HTTP ${response.status} (${latencyMs}ms).`);
        res.json({ id: adapterId, name: adapter.name, state: 'CONNECTED', probed: true, persisted: p.persisted, persistenceWarning: p.persisted ? undefined : p.error, latencyMs, lastVerifiedAt: rec.lastVerifiedAt, message: `Đã xác minh endpoint HTTPS (${response.status}).` });
        return;
      }
      res.json({
        id: adapter.id,
        name: adapter.name,
        state: 'CONFIGURED',
        probed: false,
        persisted: false,
        message: 'Đã phát hiện biến môi trường — dịch vụ này chưa hỗ trợ live probe tự động.',
      });
    } catch (err) {
      const secret =
        adapterId === 'gemini'
          ? process.env.GEMINI_API_KEY
          : adapterId === 'github'
          ? process.env.GITHUB_TOKEN
          : adapterId === 'vercel'
          ? process.env.VERCEL_TOKEN
          : undefined;
      const gwErr = normalizeGatewayError(err, adapter.name, secret);
      const latencyMs = Date.now() - start;
      const rec = recordAdapterProbeResult(adapterId, false, gwErr.message, 'ERROR', {
        latencyMs,
        errorCode: gwErr.code,
        httpStatus: gwErr.httpStatus,
        remediation: gwErr.remediation,
        availableFlashModels: gwErr.availableFlashModels,
        source: 'live_probe',
      });
      const p = await persistAdapterVerification(
        req,
        rec,
        `Probe ${adapter.name} thất bại [${gwErr.code}]: ${gwErr.message}`,
      );
      res.status(200).json({
        id: adapter.id,
        name: adapter.name,
        state: 'ERROR',
        probed: true,
        persisted: p.persisted,
        persistenceWarning: p.persisted ? undefined : p.error,
        latencyMs,
        errorCode: gwErr.code,
        httpStatus: gwErr.httpStatus,
        remediation: gwErr.remediation,
        availableFlashModels: gwErr.availableFlashModels,
        lastVerifiedAt: rec.lastVerifiedAt,
        message: gwErr.message,
      });
    }
  });

  // Names-only environment variable checklist — NEVER exposes secret values!
  app.get('/api/smp05/env-checklist', (_req: Request, res: Response) => {
    const definitions: Array<{ key: string; service: string; requiredIn: Array<'development' | 'preview' | 'production'>; note: string }> = [
      { key: 'GEMINI_API_KEY', service: 'gemini', requiredIn: ['development', 'preview', 'production'], note: 'Máy chủ AI Factory & One Command' },
      { key: 'GEMINI_MODEL', service: 'gemini', requiredIn: [], note: 'Tùy chọn: để trống để tự chọn model Flash miễn phí khả dụng qua API chính thức' },
      { key: 'OPENAI_API_KEY', service: 'openai', requiredIn: ['preview', 'production'], note: 'Tùy chọn adapter OpenAI' },
      { key: 'ANTHROPIC_API_KEY', service: 'anthropic', requiredIn: ['preview', 'production'], note: 'Tùy chọn adapter Anthropic' },
      { key: 'SUPABASE_URL', service: 'supabase', requiredIn: ['preview', 'production'], note: 'PostgreSQL + RLS + JWT' },
      { key: 'SUPABASE_ANON_KEY', service: 'supabase', requiredIn: ['preview', 'production'], note: 'Client public auth key' },
      { key: 'SUPABASE_SERVICE_ROLE_KEY', service: 'supabase', requiredIn: ['preview', 'production'], note: 'Chỉ dùng server-side (KHÔNG expose client)' },
      { key: 'GITHUB_TOKEN', service: 'github', requiredIn: ['preview', 'production'], note: 'GitHub Discovery & PR inspection' },
      { key: 'VERCEL_TOKEN', service: 'vercel', requiredIn: ['preview', 'production'], note: 'Vercel Discovery & Preview inspection' },
      { key: 'VERCEL_TEAM_ID', service: 'vercel', requiredIn: [], note: 'Tùy chọn: team ID chỉ định phạm vi đọc; mặc định dùng slug Tim’s projects.' },
      { key: 'VERCEL_TEAM_SLUG', service: 'vercel', requiredIn: [], note: 'Tùy chọn: slug team nếu không đặt VERCEL_TEAM_ID.' },
      { key: 'RESEND_API_KEY', service: 'resend', requiredIn: ['production'], note: 'Email transactional' },
      { key: 'PAYOS_CLIENT_ID', service: 'payos', requiredIn: ['production'], note: 'Chỉ bật sau GATE 04' },
      { key: 'GOOGLE_DRIVE_OAUTH_CLIENT_ID', service: 'drive', requiredIn: ['preview', 'production'], note: 'Read-only Google Drive Registry' },
      { key: 'SOCIVI_API_BASE_URL', service: 'socivi', requiredIn: ['preview', 'production'], note: 'Tùy chọn khi SOCIVI mở API' },
    ];
    const items = definitions.map((def) => ({
      key: def.key,
      service: def.service,
      requiredIn: def.requiredIn,
      note: def.note,
      presentInServerEnv: Boolean(process.env[def.key] && String(process.env[def.key]).trim().length > 0),
    }));
    const projectEnvNamesOnly = store.envVars.map((e) => ({
      id: e.id,
      projectId: e.projectId,
      environment: e.environment,
      key: e.key,
      isSecret: e.scope === 'secret_ref' || e.scope === 'server',
      configured: e.status === 'configured' || e.status === 'vault_referenced',
      status: e.status,
      scope: e.scope,
    }));
    res.json({
      schemaVersion: SCHEMA_VERSION,
      securityNote: 'CHỈ TRẢ VỀ TÊN BIẾN (KEY NAMES) VÀ CỜ TRẠNG THÁI — TUYỆT ĐỐI KHÔNG TRẢ GIÁ TRỊ SECRET.',
      serverKeys: items,
      projectKeys: projectEnvNamesOnly,
      missingServerKeysCount: items.filter((i) => !i.presentInServerEnv).length,
      generatedAt: new Date().toISOString(),
    });
  });

  // =========================================================================
  // V3.8.0 — Connection Center, One-Time Setup Engine, Owner Checkpoints,
  //          Safe Env Import Preview, Batch Audit Queue, Mode Reports
  // =========================================================================
  const buildV38RuntimeSnap = () => {
    const rtRaw = buildRuntimeMetadata(storageAdapter);
    return {
      appMode: rtRaw.appMode,
      persistenceMode: rtRaw.persistenceMode,
      dbReady: rtRaw.dbReady,
      dbHealthy: rtRaw.dbHealthy,
      supabaseProjectHost: rtRaw.supabaseProjectHost,
      geminiModelLabel: rtRaw.geminiModelLabel,
      geminiConfigured: rtRaw.geminiConfigured,
      githubTokenPresent: Boolean(process.env.GITHUB_TOKEN?.trim()),
      vercelTokenPresent: Boolean(process.env.VERCEL_TOKEN?.trim()),
    };
  };

  app.get('/api/v38/connection-center', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const report = buildConnectionCenterReport({
      store,
      runtime: buildV38RuntimeSnap(),
      schemaVersion: SCHEMA_VERSION,
    });
    res.json(report);
  });

  // Dry-run safe .env import preview — returns key names ONLY, NEVER secret values, NEVER overwrites existing keys.
  app.post('/api/v38/env-import/preview', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền xem trước nhập biến môi trường.` });
      return;
    }
    const rawEnvText = String(req.body?.rawEnvText || '');
    if (rawEnvText.length > 50_000) {
      res.status(400).json({ error: 'Nội dung .env vượt giới hạn 50KB.' });
      return;
    }
    const existingKeys = new Set<string>(
      Object.keys(process.env).filter((k) => Boolean(process.env[k] && String(process.env[k]).trim().length > 0))
    );
    const preview = planSafeEnvImport({ rawEnvText, existingKeys, actor });
    await commitStorePatch(() => {
      store.envImportHistory = [preview, ...(store.envImportHistory || [])].slice(0, 30);
    });
    res.json({
      ...preview,
      securityNote: 'CHỈ TRẢ VỀ TÊN BIẾN (KEY NAMES) — KHÔNG LƯU VÀ KHÔNG HIỂN THỊ GIÁ TRỊ SECRET. KHÔNG GHI ĐÈ BIẾN ĐÃ TỒN TẠI.',
    });
  });

  app.get('/api/v38/setup-engine/:projectId', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const key = String(req.params.projectId || '').trim();
    const project = store.projects.find(
      (p) => !p.isDeleted && (p.id === key || p.code.toLowerCase() === key.toLowerCase())
    );
    if (!project) {
      res.status(404).json({ error: `Không tìm thấy dự án "${key}".` });
      return;
    }
    const plan = buildProjectSetupPlan12({
      store,
      project,
      runtime: buildV38RuntimeSnap(),
    });
    res.json(plan);
  });

  app.post('/api/v38/setup-engine/plan-all', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền lập kế hoạch setup toàn hệ sinh thái.` });
      return;
    }
    const scopeRes = resolveOneCommandScope({
      store,
      scope: 'ALL_ACTIVE_PROJECTS',
      includeNonSoftware: false,
    });
    const rt = buildV38RuntimeSnap();
    const plans = scopeRes.targetProjects.map((p) =>
      buildProjectSetupPlan12({ store, project: p, runtime: rt })
    );
    await commitStorePatch(() => {
      store.setupEnginePlans = plans;
      appendAudit(store, {
        actor,
        role,
        action: 'v38.setup_engine_planned',
        resourceType: 'system',
        resourceId: `setup-${plans.length}`,
        resourceName: `One-Time Setup Plan (${plans.length} dự án Active)`,
        detail: `Lập kế hoạch 12 bước / 9 tích hợp cho ${plans.length} dự án Active (dry-run mặc định, không tạo tài nguyên trùng).`,
        severity: 'info',
      });
    });
    res.json({
      schemaVersion: V38_VERSION,
      plansCount: plans.length,
      excludedCount: scopeRes.excludedProjects.length,
      dryRunDefault: true,
      plans,
    });
  });

  app.get('/api/v38/owner-checkpoints', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const report = buildOwnerCheckpointCenterReport({
      store,
      runtime: buildV38RuntimeSnap(),
    });
    res.json(report);
  });

  app.get('/api/v38/mode-reports', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const modeFilter = typeof req.query.mode === 'string' ? req.query.mode.trim() : '';
    const projectFilter = typeof req.query.projectId === 'string' ? req.query.projectId.trim().toLowerCase() : '';
    const reports = (store.modeReports || []).filter((r) => {
      if (modeFilter && r.mode !== modeFilter) return false;
      if (projectFilter) {
        const pid = 'projectId' in r ? String(r.projectId || '').toLowerCase() : '';
        const pcode = 'projectCode' in r ? String(r.projectCode || '').toLowerCase() : '';
        if (pid !== projectFilter && pcode !== projectFilter) return false;
      }
      return true;
    });
    res.json({ total: reports.length, reports: reports.slice(0, 50) });
  });

  app.get('/api/v38/batch-audits', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({ jobs: store.v38BatchJobs || [] });
  });

  app.post('/api/v38/batch-audits', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Batch Audit.` });
      return;
    }
    const rawScope = String(req.body?.scope || 'ALL_ACTIVE_PROJECTS').toUpperCase();
    const scope = rawScope === 'SELECTED_PROJECTS' ? 'SELECTED_PROJECTS' : 'ALL_ACTIVE_PROJECTS';
    const selectedProjectIds = Array.isArray(req.body?.selectedProjectIds)
      ? req.body.selectedProjectIds.map((v: unknown) => String(v || '').trim()).filter(Boolean)
      : [];
    const scopeRes = resolveOneCommandScope({
      store,
      scope,
      selectedProjectIds,
      includeNonSoftware: false,
    });
    const concurrency = Math.min(5, Math.max(1, Number(req.body?.concurrency || 3)));
    const job = createBatchAuditJob({
      scope,
      mode: 'audit_project',
      targetProjects: scopeRes.targetProjects,
      concurrency,
      actor,
    });
    const rt = buildV38RuntimeSnap();
    const generatedReports: TechnicalAuditReport[] = [];
    job.status = 'running';
    for (const item of job.items) {
      if (job.cancelRequested) {
        item.status = 'cancelled';
        job.skippedCount += 1;
        continue;
      }
      const proj = scopeRes.targetProjects.find((p) => p.id === item.projectId);
      if (!proj) {
        item.status = 'skipped';
        job.skippedCount += 1;
        continue;
      }
      try {
        item.attempts += 1;
        item.status = 'running';
        const rep = buildTechnicalAuditReport({
          store,
          project: proj,
          scope,
          runtime: rt,
          actor,
          aiAnalysis: null,
        });
        generatedReports.push(rep);
        item.reportId = rep.id;
        item.operationalReadiness = rep.operationalReadiness;
        item.status = 'completed';
        item.updatedAt = new Date().toISOString();
        job.completedCount += 1;
      } catch (err) {
        item.status = 'failed';
        item.error = redactErrorMessage(err);
        item.updatedAt = new Date().toISOString();
        job.failedCount += 1;
      }
    }
    const consolidated = buildConsolidatedPortfolioAuditReport({
      scope,
      reports: generatedReports,
      excludedReasonsSummary: scopeRes.excludedReasonsSummary,
      excludedCount: scopeRes.excludedProjects.length,
      canonicalTotal: scopeRes.canonicalTotal,
      nonDeletedTotal: scopeRes.nonDeletedTotal,
      trashedCount: scopeRes.trashedCount,
    });
    const doneIso = new Date().toISOString();
    job.consolidatedReportId = consolidated.id;
    job.status = job.cancelRequested ? 'cancelled' : job.failedCount > 0 ? 'partial_failed' : 'completed';
    job.updatedAt = doneIso;
    job.completedAt = doneIso;

    await commitStorePatch(() => {
      const map = store.projectAuditReports ? { ...store.projectAuditReports } : {};
      for (const rep of generatedReports) {
        if (!rep.projectId) continue;
        map[rep.projectId] = [rep, ...(map[rep.projectId] || [])].slice(0, 20);
      }
      store.projectAuditReports = map;
      store.modeReports = [...generatedReports, ...(store.modeReports || [])].slice(0, 120);
      store.v38BatchJobs = [job, ...(store.v38BatchJobs || [])].slice(0, 30);
      appendAudit(store, {
        actor,
        role,
        action: 'v38.batch_audit_completed',
        resourceType: 'system',
        resourceId: job.id,
        resourceName: `Batch Audit (${job.completedCount}/${job.totalCount})`,
        detail: `Hoàn tất kiểm toán hàng loạt ${job.completedCount}/${job.totalCount} dự án Active (loại trừ ${scopeRes.excludedProjects.length}, lỗi ${job.failedCount}).`,
        severity: job.failedCount > 0 ? 'warning' : 'info',
      });
    });

    res.status(201).json({ job, consolidatedReport: consolidated });
  });

  app.post('/api/v38/batch-audits/:id/cancel', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền hủy Batch Audit.` });
      return;
    }
    const job = (store.v38BatchJobs || []).find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy batch job.' });
      return;
    }
    const nowIso = new Date().toISOString();
    await commitStorePatch(() => {
      job.cancelRequested = true;
      job.status = 'cancelled';
      job.updatedAt = nowIso;
      for (const item of job.items) {
        if (item.status === 'queued' || item.status === 'running') {
          item.status = 'cancelled';
          item.updatedAt = nowIso;
        }
      }
      appendAudit(store, {
        actor,
        role,
        action: 'v38.batch_audit_cancelled',
        resourceType: 'system',
        resourceId: job.id,
        resourceName: `Cancel Batch Audit ${job.id}`,
        detail: 'Đã đánh dấu hủy job an toàn.',
        severity: 'warning',
      });
    });
    res.json({ job });
  });

  app.post('/api/v38/batch-audits/:id/resume', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tiếp tục Batch Audit.` });
      return;
    }
    const job = (store.v38BatchJobs || []).find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Không tìm thấy batch job.' });
      return;
    }
    const rt = buildV38RuntimeSnap();
    const resumedReports: TechnicalAuditReport[] = [];
    await commitStorePatch(() => {
      job.cancelRequested = false;
      job.status = 'running';
      for (const item of job.items) {
        if (item.status === 'completed') continue;
        const proj = store.projects.find((p) => p.id === item.projectId && !p.isDeleted);
        if (!proj) {
          item.status = 'skipped';
          continue;
        }
        item.attempts += 1;
        const rep = buildTechnicalAuditReport({
          store,
          project: proj,
          scope: job.scope,
          runtime: rt,
          actor,
          aiAnalysis: null,
        });
        resumedReports.push(rep);
        item.reportId = rep.id;
        item.operationalReadiness = rep.operationalReadiness;
        item.status = 'completed';
        item.error = null;
        item.updatedAt = new Date().toISOString();
      }
      job.completedCount = job.items.filter((i) => i.status === 'completed').length;
      job.failedCount = job.items.filter((i) => i.status === 'failed').length;
      job.skippedCount = job.items.filter((i) => i.status === 'skipped').length;
      job.status = job.failedCount > 0 ? 'partial_failed' : 'completed';
      job.updatedAt = new Date().toISOString();
      job.completedAt = job.updatedAt;
      if (resumedReports.length > 0) {
        store.modeReports = [...resumedReports, ...(store.modeReports || [])].slice(0, 120);
      }
    });
    res.json({ job, resumedCount: resumedReports.length });
  });

  // --- V3.8.1: Neon PostgreSQL Read-Only Integration & Multi-Provider Foundation ---
  const getNeonEnv = () => neonAdapterOptions.env || process.env;

  app.get('/api/v38/neon/status', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const snapshot = buildInitialNeonStatusSnapshot(getNeonEnv(), store.neonState?.lastSnapshot || null);
    res.json({
      schemaVersion: SCHEMA_VERSION,
      snapshot,
      logsCount: (store.neonState?.logs || []).length,
    });
  });

  app.post('/api/v38/neon/verify', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy kiểm tra kết nối Neon.` });
      return;
    }
    const snapshot = await verifyNeonFull(neonAdapterOptions, store.neonState?.lastSnapshot || null, true);
    const logEntry = createNeonLogEntry({ action: 'verify', actor, role, snapshot });
    const adapterState = snapshot.overallStatus === 'NOT_CONFIGURED'
      ? 'NOT_CONFIGURED'
      : (snapshot.apiStatus === 'VERIFIED' || snapshot.sqlStatus === 'VERIFIED')
      ? 'CONNECTED'
      : 'ERROR';
    const adapterRec = snapshot.overallStatus === 'NOT_CONFIGURED'
      ? null
      : recordAdapterProbeResult(
          'neon',
          adapterState === 'CONNECTED',
          adapterState === 'CONNECTED' ? undefined : (snapshot.lastError || `API=${snapshot.apiStatus}, SQL=${snapshot.sqlStatus}`),
          adapterState === 'CONNECTED' ? 'CONNECTED' : 'ERROR',
          {
            latencyMs: snapshot.sqlLatencyMs ?? snapshot.apiLatencyMs ?? undefined,
            httpStatus: snapshot.httpStatus ?? undefined,
            source: 'live_probe',
          }
        );
    await commitStorePatch(() => {
      store.neonState = {
        lastSnapshot: snapshot,
        logs: [logEntry, ...(store.neonState?.logs || [])].slice(0, 60),
      };
      if (adapterRec) {
        store.adapterVerifications = {
          ...(store.adapterVerifications || {}),
          neon: adapterRec,
        };
      }
      appendAudit(store, {
        actor,
        role,
        action: 'neon.verify',
        resourceType: 'system',
        resourceId: snapshot.projectId || 'neon',
        resourceName: snapshot.projectName || 'Neon PostgreSQL (LAB)',
        detail: logEntry.summary,
        severity: snapshot.overallStatus === 'ERROR' ? 'warning' : 'info',
      });
    });
    res.json({ schemaVersion: SCHEMA_VERSION, snapshot, log: logEntry });
  });

  app.post('/api/v38/neon/refresh', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (!canMutate(store, role)) {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền làm mới metadata Neon.` });
      return;
    }
    const snapshot = await verifyNeonFull(neonAdapterOptions, store.neonState?.lastSnapshot || null, false);
    const logEntry = createNeonLogEntry({ action: 'refresh', actor, role, snapshot });
    await commitStorePatch(() => {
      store.neonState = {
        lastSnapshot: snapshot,
        logs: [logEntry, ...(store.neonState?.logs || [])].slice(0, 60),
      };
      appendAudit(store, {
        actor,
        role,
        action: 'neon.refresh',
        resourceType: 'system',
        resourceId: snapshot.projectId || 'neon',
        resourceName: snapshot.projectName || 'Neon PostgreSQL (LAB)',
        detail: logEntry.summary,
        severity: snapshot.apiStatus === 'ERROR' ? 'warning' : 'info',
      });
    });
    res.json({ schemaVersion: SCHEMA_VERSION, snapshot, log: logEntry });
  });

  app.get('/api/v38/neon/resources', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const snapshot = buildInitialNeonStatusSnapshot(getNeonEnv(), store.neonState?.lastSnapshot || null);
    res.json({
      schemaVersion: SCHEMA_VERSION,
      provider: 'neon_postgres',
      authorizedScope: snapshot.authorizedScope,
      projectId: snapshot.projectId,
      projectName: snapshot.projectName,
      regionId: snapshot.regionId,
      apiStatus: snapshot.apiStatus,
      branches: snapshot.branches,
      databases: snapshot.databases,
      endpoints: snapshot.endpoints,
      note: snapshot.apiStatus === 'VERIFIED'
        ? `Hiển thị tài nguyên trong phạm vi project ${snapshot.projectId || 'unknown'} (chỉ đọc).`
        : snapshot.apiStatus === 'PERMISSION_REQUIRED'
        ? 'PERMISSION_REQUIRED: API key không có quyền đọc tài nguyên project.'
        : 'UNKNOWN: Nhấn "Kiểm tra kết nối" hoặc "Làm mới thông tin" để truy vấn tài nguyên thật.',
    });
  });

  app.get('/api/v38/neon/quota', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const snapshot = buildInitialNeonStatusSnapshot(getNeonEnv(), store.neonState?.lastSnapshot || null);
    res.json({
      schemaVersion: SCHEMA_VERSION,
      provider: 'neon_postgres',
      projectId: snapshot.projectId,
      plan: snapshot.plan,
      apiStatus: snapshot.apiStatus,
      usageQuota: snapshot.usageQuota,
    });
  });

  app.get('/api/v38/neon/logs', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      logs: store.neonState?.logs || [],
    });
  });

  app.get('/api/v38/database-providers', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const nonDeleted = store.projects.filter((p) => !p.isDeleted);
    const counts = {
      supabase_postgres: nonDeleted.filter((p) => p.resources?.database?.provider === 'supabase_postgres').length,
      neon_postgres: nonDeleted.filter((p) => p.resources?.database?.provider === 'neon_postgres').length,
      firebase_firestore: nonDeleted.filter((p) => p.resources?.database?.provider === 'firebase_firestore' || p.resources?.database?.provider === 'firebase_rtdb').length,
      postgres: nonDeleted.filter((p) => p.resources?.database?.provider === 'postgres').length,
      otherOrUnknown: nonDeleted.filter((p) => !p.resources?.database?.provider || !['supabase_postgres', 'neon_postgres', 'firebase_firestore', 'firebase_rtdb', 'postgres'].includes(p.resources.database.provider)).length,
    };
    const neonSnap = buildInitialNeonStatusSnapshot(getNeonEnv(), store.neonState?.lastSnapshot || null);
    res.json({
      schemaVersion: SCHEMA_VERSION,
      primaryHubProvider: 'supabase_postgres',
      secondaryLabProvider: 'neon_postgres',
      autoSwitchAllowed: false,
      providers: [
        { id: 'supabase_postgres', label: 'Supabase PostgreSQL', role: 'primary', projectCount: counts.supabase_postgres },
        { id: 'neon_postgres', label: 'Neon PostgreSQL (LAB)', role: 'secondary_lab', projectCount: counts.neon_postgres, status: neonSnap.overallStatus },
        { id: 'firebase_firestore', label: 'Firebase Firestore / RTDB', role: 'project_specific', projectCount: counts.firebase_firestore },
        { id: 'postgres', label: 'Standard PostgreSQL', role: 'project_specific', projectCount: counts.postgres },
      ],
      recommendationSampleForNewPostgresApp: recommendDatabaseProvider({
        isNewProject: true,
        needsRelationalPostgres: true,
      }),
      otherOrUnknownCount: counts.otherOrUnknown,
    });
  });

  // --- V3.8.2: Resource Cleanup Center & Cost Control (Dry-Run Default, Owner-Only Execution, Zero DB Deletion) ---
  app.get('/api/v38/cleanup/status', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      cleanupState: store.cleanupState || { lastScan: null, proposals: [], logs: [] },
      databaseDeletionBlocked: true,
      dryRunDefault: true,
    });
  });

  app.get('/api/v38/cleanup/logs', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      logs: store.cleanupState?.logs || [],
    });
  });

  app.post('/api/v38/cleanup/scan', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền quét dọn dẹp tài nguyên.` });
      return;
    }
    const report = await runResourceCleanupScan(store, cleanupEngineOptions);
    const logEntry = createCleanupLogEntry({
      actor,
      role,
      action: 'scan',
      dryRun: true,
      targetIds: [],
      resultSummary: `Quét chỉ đọc ${report.totalResources} tài nguyên (GH: ${report.paginationSummary.githubCount}, VC: ${report.paginationSummary.vercelCount}, nguồn: ${report.source}).`,
      warnings: report.paginationSummary.warnings,
    });
    await commitStorePatch(() => {
      store.cleanupState = {
        lastScan: report,
        proposals: store.cleanupState?.proposals || [],
        logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
        deepScanQueue: store.cleanupState?.deepScanQueue || null,
      };
      appendAudit(store, {
        actor,
        role,
        action: 'cleanup.scan',
        resourceType: 'system',
        resourceId: report.scanId,
        resourceName: `Resource Cleanup Scan (${report.totalResources} tài nguyên)`,
        detail: logEntry.resultSummary,
        severity: 'info',
      });
    });
    res.json({ schemaVersion: SCHEMA_VERSION, report, log: logEntry });
  });

  // --- V3.9.0 Final Resource Hardening: Reconciliation & Batched Rate-Limited Deep Scan Queue ---
  app.get('/api/v38/cleanup/reconciliation', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const summary = buildInventoryReconciliation(store, store.cleanupState?.lastScan || null, {
      now: cleanupEngineOptions.now ? cleanupEngineOptions.now() : undefined,
    });
    res.json({ schemaVersion: SCHEMA_VERSION, reconciliation: summary });
  });

  app.get('/api/v38/cleanup/deep-scan/queue', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      queue: store.cleanupState?.deepScanQueue || null,
    });
  });

  app.post('/api/v38/cleanup/deep-scan/queue', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền khởi tạo hàng đợi Deep Scan.` });
      return;
    }
    const lastScan = store.cleanupState?.lastScan;
    if (!lastScan) {
      res.status(400).json({ error: 'Chưa có báo cáo quét tài nguyên. Vui lòng chạy "Quét toàn bộ" trước.' });
      return;
    }
    const queue = createDeepScanQueue({
      scan: lastScan,
      resourceIds: Array.isArray(req.body?.resourceIds) ? req.body.resourceIds : undefined,
      batchSize: Number(req.body?.batchSize) || 10,
      rateLimitDelayMs: Number.isFinite(Number(req.body?.rateLimitDelayMs)) ? Number(req.body.rateLimitDelayMs) : 300,
      maxRequestsPerMinute: Number(req.body?.maxRequestsPerMinute) || 30,
      actor,
      now: cleanupEngineOptions.now ? cleanupEngineOptions.now() : undefined,
    });
    await commitStorePatch(() => {
      store.cleanupState = {
        lastScan,
        proposals: store.cleanupState?.proposals || [],
        logs: store.cleanupState?.logs || [],
        deepScanQueue: queue,
      };
    });
    res.status(201).json({ schemaVersion: SCHEMA_VERSION, queue });
  });

  app.post('/api/v38/cleanup/deep-scan/queue/step', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy batch Deep Scan.` });
      return;
    }
    const lastScan = store.cleanupState?.lastScan;
    const currentQueue = store.cleanupState?.deepScanQueue;
    if (!lastScan || !currentQueue) {
      res.status(400).json({ error: 'Chưa có hàng đợi Deep Scan. Vui lòng khởi tạo hàng đợi trước.' });
      return;
    }
    const stepped = processNextDeepScanBatch({
      queue: currentQueue,
      scan: lastScan,
      now: cleanupEngineOptions.now ? cleanupEngineOptions.now() : undefined,
    });
    await commitStorePatch(() => {
      store.cleanupState = {
        lastScan,
        proposals: store.cleanupState?.proposals || [],
        logs: store.cleanupState?.logs || [],
        deepScanQueue: stepped.queue,
      };
    });
    res.json({
      schemaVersion: SCHEMA_VERSION,
      queue: stepped.queue,
      processedBatch: stepped.processedBatch,
      batchItemsCount: stepped.batchItems.length,
    });
  });

  app.post('/api/v38/cleanup/deep-scan/queue/control', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền điều khiển hàng đợi Deep Scan.` });
      return;
    }
    const currentQueue = store.cleanupState?.deepScanQueue;
    if (!currentQueue) {
      res.status(404).json({ error: 'Chưa có hàng đợi Deep Scan.' });
      return;
    }
    const action = req.body?.action;
    if (action !== 'pause' && action !== 'resume' && action !== 'reset') {
      res.status(400).json({ error: 'Action phải là pause, resume hoặc reset.' });
      return;
    }
    const updated = controlDeepScanQueue({
      queue: currentQueue,
      action,
      now: cleanupEngineOptions.now ? cleanupEngineOptions.now() : undefined,
    });
    await commitStorePatch(() => {
      store.cleanupState = {
        lastScan: store.cleanupState?.lastScan || null,
        proposals: store.cleanupState?.proposals || [],
        logs: store.cleanupState?.logs || [],
        deepScanQueue: updated,
      };
    });
    res.json({ schemaVersion: SCHEMA_VERSION, queue: updated });
  });

  // --- V3.9.0 Premium Product DNA & Autonomous Factory Foundation ---
  app.get('/api/v38/product-dna', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    res.json({
      schemaVersion: SCHEMA_VERSION,
      vision: PRODUCT_DNA_VISION,
      targetScore: PRODUCT_DNA_TARGET_SCORE,
      coreEngines: PRODUCT_DNA_CORE_ENGINES,
      rubric: PRODUCT_DNA_RUBRIC_100,
      defaultEvaluation: evaluateProductDna({}),
    });
  });

  app.post('/api/v38/product-dna/evaluate', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const evaluation = evaluateProductDna({
      scores: req.body?.scores && typeof req.body.scores === 'object' ? req.body.scores : {},
      criticalSecurityPassed: req.body?.criticalSecurityPassed,
      coreFunctionalityPassed: req.body?.coreFunctionalityPassed,
    });
    res.json({ schemaVersion: SCHEMA_VERSION, evaluation });
  });

  app.get('/api/v38/factory/capabilities', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const rolesSource = OPS_AGENT_ROLES_18.length === 18 ? OPS_AGENT_ROLES_18 : store.factoryAgents;
    const inventory = buildAgentCapabilityInventory(
      rolesSource.map((r: { id?: string; code?: string; name?: string; nameVi?: string; role?: string }) => r)
    );
    res.json({
      schemaVersion: SCHEMA_VERSION,
      capabilityLabels: EXECUTION_CAPABILITY_LABELS,
      inventory,
    });
  });

  // --- V3.8.2.1 Deep Evidence Scan (read-only; supports protected & unknown resources too) ---
  app.post('/api/v38/cleanup/deep-scan', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Deep Evidence Scan.` });
      return;
    }
    const lastScan = store.cleanupState?.lastScan;
    if (!lastScan) {
      res.status(400).json({ error: 'Chưa có báo cáo quét tài nguyên. Vui lòng chạy "Quét toàn bộ" trước.' });
      return;
    }
    const resourceIds = Array.isArray(req.body?.resourceIds) ? req.body.resourceIds.map(String) : [];
    const result = runDeepEvidenceScan({ scan: lastScan, resourceIds });
    const logEntry = createCleanupLogEntry({
      actor,
      role,
      action: 'deep_scan',
      dryRun: true,
      targetIds: result.items.map((i) => i.resourceId),
      resultSummary: `Deep Evidence Scan (chỉ đọc) cho ${result.items.length} tài nguyên: VERIFIED=${result.summary.verifiedCount}, UNKNOWN=${result.summary.unknownCount}, STALE=${result.summary.staleCount}.`,
    });
    await commitStorePatch(() => {
      store.cleanupState = {
        lastScan,
        proposals: store.cleanupState?.proposals || [],
        logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
      };
    });
    res.json({ schemaVersion: SCHEMA_VERSION, result, log: logEntry });
  });

  // --- V3.8.2.1 Dry-Run Preview Engine (read-only, default ON) ---
  app.post('/api/v38/cleanup/dry-run', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Dry-run preview.` });
      return;
    }
    const lastScan = store.cleanupState?.lastScan;
    if (!lastScan) {
      res.status(400).json({ error: 'Chưa có báo cáo quét tài nguyên. Vui lòng chạy "Quét toàn bộ" trước.' });
      return;
    }
    const resourceIds = Array.isArray(req.body?.resourceIds) ? req.body.resourceIds.map(String) : [];
    const actionOverrides = req.body?.actionOverrides && typeof req.body.actionOverrides === 'object'
      ? req.body.actionOverrides
      : undefined;
    const preview = buildDryRunPreview({ scan: lastScan, resourceIds, actionOverrides });
    const logEntry = createCleanupLogEntry({
      actor,
      role,
      action: 'dry_run',
      dryRun: true,
      targetIds: preview.items.map((i) => i.resourceId),
      resultSummary: `Dry-Run preview cho ${preview.items.length} tài nguyên (${preview.blockedIds.length} bị chặn, không thay đổi thật).`,
    });
    await commitStorePatch(() => {
      store.cleanupState = {
        lastScan,
        proposals: store.cleanupState?.proposals || [],
        logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
      };
    });
    res.json({ schemaVersion: SCHEMA_VERSION, preview, log: logEntry });
  });

  app.post('/api/v38/cleanup/proposals', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role === 'ai_agent') {
      res.status(403).json({ error: 'AI Agent không được tự tạo đề xuất tác động tài nguyên.', code: 'AI_EXECUTION_FORBIDDEN' });
      return;
    }
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền đề xuất dọn dẹp tài nguyên.` });
      return;
    }
    const lastScan = store.cleanupState?.lastScan;
    if (!lastScan) {
      res.status(400).json({ error: 'Chưa có báo cáo quét tài nguyên. Vui lòng chạy "Quét toàn bộ" trước.' });
      return;
    }
    const resourceIds = Array.isArray(req.body?.resourceIds) ? req.body.resourceIds.map(String) : [];
    const actionOverrides = req.body?.actionOverrides && typeof req.body.actionOverrides === 'object'
      ? req.body.actionOverrides
      : undefined;
    const reasonVi = String(req.body?.reasonVi || '');

    const result = createCleanupProposal({
      scan: lastScan,
      resourceIds,
      actionOverrides,
      reasonVi,
      actor,
      role,
      now: cleanupEngineOptions.now ? cleanupEngineOptions.now() : undefined,
    });
    if (!result.ok) {
      const blockedLog = createCleanupLogEntry({
        actor,
        role,
        action: 'blocked',
        dryRun: true,
        targetIds: result.blockedIds || resourceIds,
        resultSummary: result.error,
      });
      await commitStorePatch(() => {
        store.cleanupState = {
          lastScan,
          proposals: store.cleanupState?.proposals || [],
          logs: [blockedLog, ...(store.cleanupState?.logs || [])].slice(0, 120),
        };
      });
      res.status(400).json({ error: result.error, code: result.code || 'PROPOSAL_BLOCKED', blockedIds: result.blockedIds || [] });
      return;
    }

    const logEntry = createCleanupLogEntry({
      actor,
      role,
      action: 'propose',
      dryRun: true,
      targetIds: result.proposal.resourceIds,
      resultSummary: `Tạo đề xuất ${result.proposal.id} cho ${result.proposal.resourceIds.length} tài nguyên (chờ Owner phê duyệt, hạn 24h).`,
    });
    await commitStorePatch(() => {
      store.cleanupState = {
        lastScan,
        proposals: [result.proposal, ...(store.cleanupState?.proposals || [])].slice(0, 50),
        logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
      };
      appendAudit(store, {
        actor,
        role,
        action: 'cleanup.propose',
        resourceType: 'system',
        resourceId: result.proposal.id,
        resourceName: `Đề xuất dọn dẹp (${result.proposal.resourceIds.length} mục)`,
        detail: logEntry.resultSummary,
        severity: 'warning',
      });
    });
    res.status(201).json({ schemaVersion: SCHEMA_VERSION, proposal: result.proposal, log: logEntry });
  });

  app.post('/api/v38/cleanup/proposals/:id/approve', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner') {
      res.status(403).json({ error: 'CHỈ Owner mới có quyền phê duyệt danh sách dọn dẹp tài nguyên.' });
      return;
    }
    const proposal = (store.cleanupState?.proposals || []).find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Không tìm thấy đề xuất dọn dẹp.' });
      return;
    }
    const nowMs = cleanupEngineOptions.now ? cleanupEngineOptions.now().getTime() : Date.now();
    if (proposal.expiresAt && new Date(proposal.expiresAt).getTime() <= nowMs) {
      await commitStorePatch(() => {
        proposal.status = 'expired';
      });
      res.status(409).json({
        error: 'Đề xuất đã hết hạn phê duyệt (TTL 24 giờ). Vui lòng tạo đề xuất mới.',
        code: 'APPROVAL_EXPIRED',
      });
      return;
    }
    if (proposal.status !== 'pending_owner_approval') {
      res.status(409).json({ error: `Đề xuất đang ở trạng thái "${proposal.status}", không thể phê duyệt lại.` });
      return;
    }
    const approvedAt = new Date(nowMs);
    const expiresAt = new Date(approvedAt.getTime() + 24 * 60 * 60 * 1000);
    const logEntry = createCleanupLogEntry({
      actor,
      role,
      action: 'approve',
      dryRun: true,
      targetIds: proposal.resourceIds,
      resultSummary: `Owner phê duyệt đề xuất ${proposal.id} (${proposal.resourceIds.length} ID chính xác, hiệu lực đến ${expiresAt.toISOString()}).`,
    });
    await commitStorePatch(() => {
      proposal.status = 'approved';
      proposal.ownerApprovedBy = actor;
      proposal.ownerApprovedAt = approvedAt.toISOString();
      proposal.expiresAt = expiresAt.toISOString();
      proposal.approvalTtlHours = 24;
      store.cleanupState = {
        lastScan: store.cleanupState?.lastScan || null,
        proposals: store.cleanupState?.proposals || [],
        logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
      };
      appendAudit(store, {
        actor,
        role,
        action: 'cleanup.approve',
        resourceType: 'system',
        resourceId: proposal.id,
        resourceName: `Phê duyệt dọn dẹp (${proposal.resourceIds.length} mục)`,
        detail: logEntry.resultSummary,
        severity: 'warning',
      });
    });
    res.json({ schemaVersion: SCHEMA_VERSION, proposal, log: logEntry });
  });

  app.post('/api/v38/cleanup/proposals/:id/reject', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner') {
      res.status(403).json({ error: 'CHỈ Owner mới có quyền từ chối đề xuất dọn dẹp.' });
      return;
    }
    const proposal = (store.cleanupState?.proposals || []).find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Không tìm thấy đề xuất dọn dẹp.' });
      return;
    }
    const reason = String(req.body?.reason || 'Owner từ chối xử lý.').slice(0, 300);
    const logEntry = createCleanupLogEntry({
      actor,
      role,
      action: 'reject',
      dryRun: true,
      targetIds: proposal.resourceIds,
      resultSummary: `Owner từ chối đề xuất ${proposal.id}: ${reason}`,
    });
    await commitStorePatch(() => {
      proposal.status = 'rejected';
      proposal.rejectedReason = reason;
      store.cleanupState = {
        lastScan: store.cleanupState?.lastScan || null,
        proposals: store.cleanupState?.proposals || [],
        logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
      };
    });
    res.json({ schemaVersion: SCHEMA_VERSION, proposal, log: logEntry });
  });

  app.post('/api/v38/cleanup/proposals/:id/execute', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role === 'ai_agent') {
      res.status(403).json({
        error: 'Bị chặn: AI Agent / Gemini tuyệt đối không được trực tiếp thực thi lệnh dọn dẹp/xóa tài nguyên.',
        code: 'AI_EXECUTION_FORBIDDEN',
      });
      return;
    }
    if (role !== 'owner') {
      res.status(403).json({ error: 'CHỈ Owner mới có quyền thực thi đề xuất dọn dẹp.' });
      return;
    }
    const proposal = (store.cleanupState?.proposals || []).find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Không tìm thấy đề xuất dọn dẹp.' });
      return;
    }
    if (proposal.status === 'executed') {
      res.status(409).json({
        error: 'Đề xuất này đã được thực thi trước đó (chống thực thi trùng).',
        code: 'DUPLICATE_EXECUTION_BLOCKED',
      });
      return;
    }

    // Dry-run is ALWAYS ON by default!
    const dryRun = req.body?.dryRun !== false;
    if (dryRun) {
      const logEntry = createCleanupLogEntry({
        actor,
        role,
        action: 'execute_dry_run',
        dryRun: true,
        targetIds: proposal.resourceIds,
        resultSummary: `[DRY-RUN] Mô phỏng an toàn ${proposal.resourceIds.length} tài nguyên (${proposal.resourceIds.map((id) => `${id}:${proposal.actionByResourceId[id]}`).join(', ')}). KHÔNG có thay đổi thực tế nào được thực hiện.`,
        postCheckStatus: 'skipped',
      });
      await commitStorePatch(() => {
        store.cleanupState = {
          lastScan: store.cleanupState?.lastScan || null,
          proposals: store.cleanupState?.proposals || [],
          logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
        };
      });
      res.json({
        schemaVersion: SCHEMA_VERSION,
        dryRun: true,
        executed: false,
        proposal,
        simulatedActions: proposal.resourceIds.map((id) => ({
          id,
          action: proposal.actionByResourceId[id],
          fingerprint: proposal.fingerprintByResourceId[id],
        })),
        log: logEntry,
      });
      return;
    }

    // Reject expired approvals strictly
    const execNowMs = cleanupEngineOptions.now ? cleanupEngineOptions.now().getTime() : Date.now();
    if (proposal.expiresAt && new Date(proposal.expiresAt).getTime() <= execNowMs) {
      await commitStorePatch(() => {
        proposal.status = 'expired';
      });
      res.status(409).json({
        error: 'Phê duyệt đã hết hạn (TTL 24 giờ). Vui lòng tạo đề xuất mới và phê duyệt lại.',
        code: 'APPROVAL_EXPIRED',
      });
      return;
    }

    // Live execution requires explicit approval
    if (proposal.status !== 'approved') {
      res.status(403).json({
        error: 'Đề xuất chưa được Owner phê duyệt (chỉ cho phép Dry-Run).',
        code: 'OWNER_APPROVAL_REQUIRED',
      });
      return;
    }

    // V3.8.2.1 strictly disables DELETE actions
    const hasDeleteAction = proposal.resourceIds.some((id) => {
      const a = proposal.actionByResourceId[id];
      return a === 'delete_repo' || a === 'delete_vercel';
    });
    if (hasDeleteAction) {
      res.status(400).json({
        error: 'Chức năng Delete GitHub/Vercel bị vô hiệu hóa hoàn toàn trong V3.8.2.1.',
        code: 'DELETE_DISABLED_IN_V3821',
      });
      return;
    }

    const confirmExactIds = Array.isArray(req.body?.confirmExactIds)
      ? [...new Set(req.body.confirmExactIds.map((x: unknown) => String(x || '').trim()))].sort()
      : [];
    const expectedIds = [...proposal.resourceIds].sort();
    if (
      confirmExactIds.length !== expectedIds.length ||
      confirmExactIds.some((id, idx) => id !== expectedIds[idx])
    ) {
      res.status(400).json({
        error: 'confirmExactIds phải khớp chính xác toàn bộ danh sách ID trong đề xuất đã phê duyệt.',
        code: 'EXACT_ID_CONFIRMATION_MISMATCH',
      });
      return;
    }

    // Re-check latest dependency evidence immediately before executing!
    const freshScan = await runResourceCleanupScan(store, cleanupEngineOptions);
    const freshById = new Map(freshScan.items.map((item) => [item.id, item]));
    const staleReasons: string[] = [];
    for (const id of proposal.resourceIds) {
      const freshItem = freshById.get(id);
      const act = proposal.actionByResourceId[id];
      const isUnarchive = act === 'unarchive_repo';
      if (!freshItem) {
        staleReasons.push(`${id}: không còn tồn tại trong lần quét lại.`);
      } else if (
        freshItem.classification === 'ACTIVE_PROTECTED' ||
        freshItem.classification === 'SHARED_PROTECTED' ||
        freshItem.classification === 'PRO_PROTECTED'
      ) {
        staleReasons.push(`${id}: hiện bị bảo vệ (${freshItem.classification}).`);
      } else if (!isUnarchive && !freshItem.canDelete) {
        staleReasons.push(`${id}: hiện bị chặn hoặc thiếu bằng chứng (${freshItem.classification}).`);
      } else if (freshItem.evidenceFingerprint !== proposal.fingerprintByResourceId[id]) {
        staleReasons.push(`${id}: bằng chứng phụ thuộc đã thay đổi sau thời điểm phê duyệt.`);
      }
    }
    if (staleReasons.length > 0) {
      const blockedLog = createCleanupLogEntry({
        actor,
        role,
        action: 'blocked',
        dryRun: false,
        targetIds: proposal.resourceIds,
        resultSummary: `Bị chặn do bằng chứng thay đổi sau phê duyệt: ${staleReasons.join(' | ')}`,
      });
      await commitStorePatch(() => {
        proposal.status = 'invalidated_changed';
        store.cleanupState = {
          lastScan: freshScan,
          proposals: store.cleanupState?.proposals || [],
          logs: [blockedLog, ...(store.cleanupState?.logs || [])].slice(0, 120),
        };
      });
      res.status(409).json({
        error: 'Bằng chứng phụ thuộc đã thay đổi sau phê duyệt — đã hủy thực thi để bảo vệ an toàn.',
        code: 'STALE_APPROVAL_EVIDENCE',
        reasons: staleReasons,
      });
      return;
    }

    // Perform safe live actions: GitHub archive/unarchive, honest Vercel pause/resume capability check
    const warnings: string[] = [];
    const results: Array<{ id: string; action: string; ok: boolean; detail: string; manualStepsVi?: string }> = [];
    const ghToken = (cleanupEngineOptions.githubToken ?? process.env.GITHUB_TOKEN ?? '').trim();
    const vcToken = (cleanupEngineOptions.vercelToken ?? process.env.VERCEL_TOKEN ?? '').trim();
    const fetcher = cleanupEngineOptions.fetcher || fetch;

    for (const id of proposal.resourceIds) {
      const freshItem = freshById.get(id)!;
      const action = proposal.actionByResourceId[id];
      if (freshItem.kind === 'github_repo') {
        if (!ghToken) {
          results.push({ id, action, ok: false, detail: 'Thiếu GITHUB_TOKEN — chưa thể thực thi Archive/Unarchive.' });
          warnings.push(`${id}: thiếu GITHUB_TOKEN.`);
          continue;
        }
        const ghBase = (cleanupEngineOptions.githubApiBaseUrl || 'https://api.github.com').replace(/\/+$/, '');
        if (action === 'archive_repo' || action === 'unarchive_repo') {
          const targetArchived = action === 'archive_repo';
          const r = await fetcher(`${ghBase}/repos/${freshItem.name}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${ghToken}`,
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
              'User-Agent': `TIM-TECH-HUB/${V382_VERSION}`,
            },
            body: JSON.stringify({ archived: targetArchived }),
            signal: AbortSignal.timeout(8_000),
          }).catch(() => null);
          const ok = Boolean(r?.ok);
          let postVerified = false;
          if (ok) {
            const verifyRes = await fetcher(`${ghBase}/repos/${freshItem.name}`, {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${ghToken}`,
                Accept: 'application/vnd.github+json',
                'User-Agent': `TIM-TECH-HUB/${V382_VERSION}`,
              },
              signal: AbortSignal.timeout(8_000),
            }).catch(() => null);
            if (verifyRes?.ok) {
              const meta = (await verifyRes.json().catch(() => ({}))) as { archived?: boolean };
              postVerified = meta.archived === targetArchived;
            }
          }
          results.push({
            id,
            action,
            ok: ok && postVerified,
            detail: !r
              ? 'Lỗi mạng GitHub'
              : `GitHub ${targetArchived ? 'Archive' : 'Unarchive'} HTTP ${r.status}${ok ? (postVerified ? ' (đã xác minh trạng thái)' : ' (chưa xác minh lại trạng thái)') : ''}`,
          });
        } else {
          results.push({ id, action, ok: false, detail: 'DELETE_DISABLED_IN_V3821: Chức năng xóa bị tắt hoàn toàn.' });
        }
      } else {
        if (!vcToken) {
          results.push({
            id,
            action,
            ok: false,
            detail: 'Thiếu VERCEL_TOKEN — chưa thể gọi API Pause/Resume Vercel.',
            manualStepsVi: 'Mở Vercel Dashboard → Chọn Project → Settings → General → Pause Project (hoặc Resume).',
          });
          warnings.push(`${id}: thiếu VERCEL_TOKEN.`);
          continue;
        }
        const vcBase = (cleanupEngineOptions.vercelApiBaseUrl || 'https://api.vercel.com').replace(/\/+$/, '');
        if (action === 'pause_vercel' || action === 'resume_vercel') {
          const ep = action === 'pause_vercel' ? 'pause' : 'unpause';
          const r = await fetcher(`${vcBase}/v1/projects/${encodeURIComponent(freshItem.exactId)}/${ep}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${vcToken}`, 'User-Agent': `TIM-TECH-HUB/${V382_VERSION}` },
            signal: AbortSignal.timeout(8_000),
          }).catch(() => null);
          if (!r || !r.ok) {
            const status = r ? r.status : 0;
            const manualStepsVi =
              `API Vercel ${ep} trả HTTP ${status || 'NETWORK_ERROR'} (không hỗ trợ trên gói/quyền hiện tại). ` +
              `KHÔNG tự thay bằng Delete. Thao tác thủ công: Vercel Dashboard → Project "${freshItem.name}" (${freshItem.exactId}) → Settings → General → ${action === 'pause_vercel' ? 'Pause Project' : 'Resume Project'}.`;
            results.push({
              id,
              action,
              ok: false,
              detail: `Vercel ${ep} không thành công (HTTP ${status || 'ERR'}) — trả hướng dẫn thủ công, không giả lập thành công.`,
              manualStepsVi,
            });
            warnings.push(`${id}: ${manualStepsVi}`);
          } else {
            results.push({ id, action, ok: true, detail: `Vercel ${ep} HTTP ${r.status}` });
          }
        } else {
          results.push({ id, action, ok: false, detail: 'DELETE_DISABLED_IN_V3821: Chức năng xóa Vercel bị tắt hoàn toàn.' });
        }
      }
    }

    const postCheckStatus = cleanupEngineOptions.mainSiteUrl
      ? await checkMainWebsiteHealth(cleanupEngineOptions.mainSiteUrl, fetcher)
      : 'skipped';
    const okCount = results.filter((x) => x.ok).length;
    const summary = `Thực thi đề xuất ${proposal.id}: ${okCount}/${results.length} hành động thành công. Post-check site chính: ${postCheckStatus}.`;
    const logEntry = createCleanupLogEntry({
      actor,
      role,
      action: 'execute_live',
      dryRun: false,
      targetIds: proposal.resourceIds,
      resultSummary: summary,
      postCheckStatus,
      warnings,
    });

    await commitStorePatch(() => {
      proposal.status = 'executed';
      proposal.executedAt = new Date().toISOString();
      proposal.executionSummary = summary;
      proposal.postCheckStatus = postCheckStatus;
      store.cleanupState = {
        lastScan: freshScan,
        proposals: store.cleanupState?.proposals || [],
        logs: [logEntry, ...(store.cleanupState?.logs || [])].slice(0, 120),
      };
      appendAudit(store, {
        actor,
        role,
        action: 'cleanup.execute_live',
        resourceType: 'system',
        resourceId: proposal.id,
        resourceName: `Thực thi dọn dẹp (${proposal.resourceIds.length} mục)`,
        detail: summary,
        severity: 'warning',
      });
    });

    res.json({ schemaVersion: SCHEMA_VERSION, dryRun: false, executed: true, proposal, results, postCheckStatus, log: logEntry });
  });

  const handleCleanupExport = async (req: Request, res: Response, isPost: boolean) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    const report = store.cleanupState?.lastScan;
    if (!report) {
      res.status(404).json({ error: 'Chưa có báo cáo quét để xuất.' });
      return;
    }
    const rawFormat = String((isPost ? req.body?.format : req.query.format) || 'json').toLowerCase();
    const format: 'json' | 'csv' = rawFormat === 'csv' ? 'csv' : 'json';
    const rawScope = String((isPost ? req.body?.scope : req.query.scope) || 'all').toLowerCase();
    const validScopes = new Set(['all', 'filtered', 'selected', 'dry_run', 'unknown_evidence', 'logs']);
    const scope = (validScopes.has(rawScope) ? rawScope : 'all') as
      | 'all'
      | 'filtered'
      | 'selected'
      | 'dry_run'
      | 'unknown_evidence'
      | 'logs';

    const filteredIds = isPost && Array.isArray(req.body?.filteredIds) ? req.body.filteredIds.map(String) : undefined;
    const selectedIds = isPost && Array.isArray(req.body?.selectedIds) ? req.body.selectedIds.map(String) : undefined;
    const dryRunPreview = isPost && req.body?.dryRunPreview ? req.body.dryRunPreview : null;

    const payload = formatCleanupExportPayload({
      scope,
      format,
      report,
      filteredIds,
      selectedIds,
      dryRunPreview,
      proposals: store.cleanupState?.proposals || [],
      logs: store.cleanupState?.logs || [],
    });

    // Backward-compatible legacy CSV option kept harmless
    void formatCleanupReportCsv;

    await commitStorePatch(() => {
      const exportLog = createCleanupLogEntry({
        actor,
        role,
        action: 'export',
        dryRun: true,
        targetIds: selectedIds || [],
        resultSummary: `Xuất báo cáo Cleanup (${scope.toUpperCase()} / ${format.toUpperCase()}).`,
      });
      store.cleanupState = {
        lastScan: report,
        proposals: store.cleanupState?.proposals || [],
        logs: [exportLog, ...(store.cleanupState?.logs || [])].slice(0, 120),
      };
    });

    res.setHeader('Content-Type', payload.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${payload.filename}"`);
    res.setHeader('X-Export-Filename', payload.filename);
    res.send(payload.body);
  };

  app.get('/api/v38/cleanup/export', async (req: Request, res: Response) => {
    await handleCleanupExport(req, res, false);
  });
  app.post('/api/v38/cleanup/export', async (req: Request, res: Response) => {
    await handleCleanupExport(req, res, true);
  });

  // --- V3.8.2 One Command 2.0 Hotfix: Read-only Live Evidence Re-Verify & JSON/CSV Export ---
  app.post('/api/v38/one-command/reverify', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role === 'viewer') {
      res.status(403).json({ error: 'Vai trò Viewer không có quyền chạy kiểm tra lại bằng chứng.' });
      return;
    }
    const rawScope = String(req.body?.scope || 'SINGLE_PROJECT').toUpperCase();
    const requestedIds = Array.isArray(req.body?.selectedProjectIds)
      ? req.body.selectedProjectIds.map((x: unknown) => String(x || '').trim()).filter(Boolean)
      : [];
    const targetProjectId = req.body?.projectId ? String(req.body.projectId).trim() : null;
    const scopeKind =
      rawScope === 'ALL_ACTIVE_PROJECTS'
        ? 'ALL_ACTIVE_PROJECTS'
        : requestedIds.length > 0 || rawScope === 'SELECTED_PROJECTS'
          ? 'SELECTED_PROJECTS'
          : 'SINGLE_PROJECT';

    const scopeRes = resolveOneCommandScope({
      store,
      scope: scopeKind,
      targetProjectId,
      selectedProjectIds: requestedIds,
    });
    if (scopeRes.targetProjects.length === 0) {
      res.status(400).json({ error: 'Không tìm thấy dự án hợp lệ để kiểm tra lại bằng chứng.', code: 'EMPTY_EXECUTION_SCOPE' });
      return;
    }
    const rtRaw = buildRuntimeMetadata(storageAdapter);
    const runtimeSnap = {
      appMode: rtRaw.appMode,
      persistenceMode: rtRaw.persistenceMode,
      dbReady: rtRaw.dbReady,
      dbHealthy: rtRaw.dbHealthy,
      supabaseProjectHost: rtRaw.supabaseProjectHost,
      geminiModelLabel: rtRaw.geminiModelLabel,
      geminiConfigured: rtRaw.geminiConfigured,
      githubTokenPresent: Boolean(process.env.GITHUB_TOKEN?.trim()),
      vercelTokenPresent: Boolean(process.env.VERCEL_TOKEN?.trim()),
    };
    const reports = scopeRes.targetProjects.map((proj) =>
      buildTechnicalAuditReport({
        store,
        project: proj,
        scope: scopeKind,
        runtime: runtimeSnap,
        actor,
        aiAnalysis: null,
      })
    );
    const consolidated = buildConsolidatedPortfolioAuditReport({
      scope: scopeKind === 'SELECTED_PROJECTS' ? 'SELECTED_PROJECTS' : 'ALL_ACTIVE_PROJECTS',
      reports,
      excludedReasonsSummary: scopeRes.excludedReasonsSummary,
      excludedCount: scopeRes.excludedProjects.length,
      canonicalTotal: scopeRes.canonicalTotal,
      nonDeletedTotal: scopeRes.nonDeletedTotal,
      trashedCount: scopeRes.trashedCount,
    });
    res.json({
      ok: true,
      readOnly: true,
      requiresGate01: false,
      schemaVersion: SCHEMA_VERSION,
      reports,
      consolidatedReport: consolidated,
    });
  });

  app.get('/api/v38/one-command/runs/:id/export', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = (store.oneCommandRuns || []).find((r) => r.id === req.params.id);
    if (!run || !run.consolidatedReport) {
      res.status(404).json({ error: 'Không tìm thấy báo cáo kiểm toán tổng hợp cho phiên chạy này.' });
      return;
    }
    const format = String(req.query.format || 'json').toLowerCase();
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="tth-audit-${run.consolidatedReport.id}.csv"`);
      res.send(formatConsolidatedAuditCsv(run.consolidatedReport));
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tth-audit-${run.consolidatedReport.id}.json"`);
    res.send(JSON.stringify(run.consolidatedReport, null, 2));
  });

  // =========================================================================
  // V3.9.0 — Autonomous AI Orchestrator, Real Execution Engine & SSE Stream
  // =========================================================================
  const orchestratorSseClients = new Set<Response>();
  let orchestratorEventSeq = 0;

  const broadcastOrchestratorEvent = (event: string, data: Record<string, unknown>) => {
    orchestratorEventSeq += 1;
    const payload = `id: ${orchestratorEventSeq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of orchestratorSseClients) {
      try {
        client.write(payload);
      } catch {
        orchestratorSseClients.delete(client);
      }
    }
  };

  const ensureOrchestratorState = () => {
    if (!store.orchestratorState) {
      store.orchestratorState = createDefaultOrchestratorState();
    }
    return store.orchestratorState;
  };

  // Real server-push SSE stream (no fake setInterval polling)
  app.get('/api/v39/orchestrator/stream', async (req: Request, res: Response) => {
    await syncStoreForRead();
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    orchestratorSseClients.add(res);
    const summary = buildOrchestratorPortfolioSummary(store);
    res.write(`event: init\ndata: ${JSON.stringify({ schemaVersion: V39_VERSION, summary, at: new Date().toISOString() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        orchestratorSseClients.delete(res);
      }
    }, 20_000);
    if (typeof keepAlive.unref === 'function') keepAlive.unref();

    req.on('close', () => {
      clearInterval(keepAlive);
      orchestratorSseClients.delete(res);
    });
  });

  app.get('/api/v39/orchestrator/overview', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const state = ensureOrchestratorState();
    const adapters = state.lastAdapterProbe.length > 0
      ? state.lastAdapterProbe
      : await inspectExecutionAdapters();
    const serverless = isVercelRuntime();
    res.json({
      schemaVersion: V39_VERSION,
      summary: buildOrchestratorPortfolioSummary(store),
      adapters,
      agents: buildAgentContractsV39(),
      runs: state.runs,
      backgroundExecution: {
        persistentAfterBrowserClose: false,
        runtimeMode: serverless ? 'vercel_serverless' : 'node_express_single_process',
        singleRequestPipelineCompletesOnNode: !serverless,
        externalWorkerConfigured: false,
        reasonVi: serverless
          ? 'Trên Vercel Serverless, chưa có external durable worker nên tác vụ nhiều bước xếp hàng KHÔNG tự chạy tiếp sau khi đóng trình duyệt. Có thể tiếp tục lại từ checkpoint khi mở lại.'
          : 'Môi trường hiện tại chạy Node Express đơn lẻ chưa gắn cron/queue ngoài: một lệnh chạy đồng bộ (Customer Zero/Sandbox App) hoàn tất trong request, còn các bước xếp hàng tiếp theo sẽ KHÔNG tự chạy nền sau khi đóng trình duyệt.',
        recommendedFreePathVi: 'Triển khai external worker/cron miễn phí (VD: GitHub Actions workflow dispatch hoặc Supabase pg_cron + worker riêng) nếu cần chạy nền 24/7.',
      },
      costControl: {
        totalTokensUsed: state.totalTokensUsed,
        globalTokenBudget: state.globalTokenBudget,
        globalApiCallsUsed: state.globalApiCallsUsed,
        globalApiCallsLimit: state.globalApiCallsLimit,
        autoUpgradeAllowed: false,
        freeTierPriority: true,
      },
    });
  });

  app.get('/api/v39/orchestrator/adapters', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const adapters = await inspectExecutionAdapters();
    await commitStorePatch(() => {
      const state = ensureOrchestratorState();
      state.lastAdapterProbe = adapters;
      state.lastAdapterProbeAt = new Date().toISOString();
    });
    res.json({ schemaVersion: V39_VERSION, adapters, probedAt: new Date().toISOString() });
  });

  app.get('/api/v39/orchestrator/agents', async (_req: Request, res: Response) => {
    res.json({ schemaVersion: V39_VERSION, total: 18, agents: buildAgentContractsV39() });
  });

  app.get('/api/v39/orchestrator/runs', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const state = ensureOrchestratorState();
    res.json({
      schemaVersion: V39_VERSION,
      summary: buildOrchestratorPortfolioSummary(store),
      runs: state.runs,
    });
  });

  app.get('/api/v39/orchestrator/runs/:id', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const state = ensureOrchestratorState();
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Không tìm thấy Orchestrator Run.' });
      return;
    }
    res.json({ schemaVersion: V39_VERSION, run });
  });

  app.get('/api/v39/orchestrator/runs/:id/preview', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const state = ensureOrchestratorState();
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run || !run.previewArtifact) {
      res.status(404).json({ error: 'Chưa có preview sandbox cho run này.' });
      return;
    }
    res.json({ schemaVersion: V39_VERSION, preview: run.previewArtifact });
  });

  app.get('/api/v39/orchestrator/cost-control', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const state = ensureOrchestratorState();
    res.json({
      schemaVersion: V39_VERSION,
      totalTokensUsed: state.totalTokensUsed,
      globalTokenBudget: state.globalTokenBudget,
      globalApiCallsUsed: state.globalApiCallsUsed,
      globalApiCallsLimit: state.globalApiCallsLimit,
      autoUpgradeAllowed: false,
      freeTierPriority: true,
      runs: state.runs.map((r) => ({ id: r.id, projectId: r.projectId, status: r.status, cost: r.cost })),
    });
  });

  app.post('/api/v39/orchestrator/runs', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền khởi tạo Orchestrator Run.` });
      return;
    }
    const idea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
    if (!idea) {
      res.status(400).json({ error: 'Vui lòng nhập ý tưởng hoặc yêu cầu kỹ thuật.' });
      return;
    }
    const mode = req.body?.mode === 'dry_run_plan' || req.body?.mode === 'customer_zero' || req.body?.mode === 'sandbox_app'
      ? req.body.mode
      : 'autonomous_safe';
    const projectId = typeof req.body?.projectId === 'string' && req.body.projectId.trim()
      ? req.body.projectId.trim()
      : mode === 'customer_zero'
        ? 'TIM001'
        : 'SANDBOX-APP';
    const providedIdemKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : undefined;
    const forceNew = req.body?.forceNew === true;
    const dedupKey = providedIdemKey || computeIdeaIdempotencyKey(projectId, mode, idea);

    const state = ensureOrchestratorState();
    if (!forceNew) {
      const existing = state.runs.find((r) => r.idempotencyKey === dedupKey && r.status !== 'cancelled');
      if (existing) {
        res.status(200).json({ schemaVersion: V39_VERSION, run: existing, deduplicated: true });
        return;
      }
    }

    const run = createOrchestratorRunFromIdea({
      idea,
      projectId,
      mode,
      createdBy: actor,
      idempotencyKey: providedIdemKey,
      concurrencyLimit: Number(req.body?.concurrencyLimit) || 2,
      tokenBudget: Number.isFinite(Number(req.body?.tokenBudget)) ? Number(req.body.tokenBudget) : undefined,
    });

    await commitStorePatch(() => {
      const st = ensureOrchestratorState();
      st.runs = [run, ...st.runs].slice(0, 40);
      appendAudit(store, {
        actor,
        role,
        action: 'orchestrator.create_run',
        resourceType: 'project',
        resourceId: run.id,
        resourceName: `${run.projectId} · ${run.blueprint.productName}`,
        detail: `mode=${run.mode}, tasks=${run.tasks.length}, riskFlags=${run.blueprint.riskFlags.join(',') || 'none'}`,
        severity: run.blueprint.riskFlags.length > 0 ? 'warning' : 'info',
      });
    });

    broadcastOrchestratorEvent('run:created', {
      runId: run.id,
      projectId: run.projectId,
      status: run.status,
      progressPct: run.progressPct,
      summary: buildOrchestratorPortfolioSummary(store),
    });

    res.status(201).json({ schemaVersion: V39_VERSION, run });
  });

  app.post('/api/v39/orchestrator/runs/:id/step', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền thực thi tác vụ Orchestrator.` });
      return;
    }
    const state = ensureOrchestratorState();
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Không tìm thấy Orchestrator Run.' });
      return;
    }
    const beforeTokens = run.cost.tokensUsed;
    const beforeCalls = run.cost.apiCallsUsed;
    const step = await executeNextOrchestratorStep({
      run,
      workerId: typeof req.body?.workerId === 'string' && req.body.workerId.trim() ? req.body.workerId.trim() : 'tth-local-worker-1',
      globalQuota: {
        totalTokensUsed: state.totalTokensUsed,
        globalTokenBudget: state.globalTokenBudget,
        globalApiCallsUsed: state.globalApiCallsUsed,
        globalApiCallsLimit: state.globalApiCallsLimit,
      },
    });

    await commitStorePatch(() => {
      const st = ensureOrchestratorState();
      st.totalTokensUsed += Math.max(0, run.cost.tokensUsed - beforeTokens);
      st.globalApiCallsUsed += Math.max(0, run.cost.apiCallsUsed - beforeCalls);
    });

    broadcastOrchestratorEvent('run:updated', {
      runId: run.id,
      status: run.status,
      progressPct: run.progressPct,
      latestTaskId: step.task?.id || null,
      latestLog: run.logs[0] || null,
      summary: buildOrchestratorPortfolioSummary(store),
    });

    res.json({ schemaVersion: V39_VERSION, run, step });
  });

  app.post('/api/v39/orchestrator/runs/:id/control', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền điều khiển Orchestrator Run.` });
      return;
    }
    const action = req.body?.action;
    if (!['pause', 'resume', 'cancel', 'recover', 'rollback', 'simulate_quota_pause', 'restore_quota'].includes(action)) {
      res.status(400).json({ error: 'Action phải là pause, resume, cancel, recover, rollback, simulate_quota_pause hoặc restore_quota.' });
      return;
    }
    const state = ensureOrchestratorState();
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Không tìm thấy Orchestrator Run.' });
      return;
    }
    const checkpointId = typeof req.body?.checkpointId === 'string' ? req.body.checkpointId.trim() : undefined;
    try {
      controlOrchestratorRun({ run, action, actor, checkpointId });
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Không thể thực hiện thao tác.' });
      return;
    }
    await commitStorePatch(() => {
      appendAudit(store, {
        actor,
        role,
        action: `orchestrator.${action}`,
        resourceType: 'project',
        resourceId: run.id,
        resourceName: run.projectId,
        detail: `status=${run.status}, progress=${run.progressPct}%`,
        severity: action === 'cancel' ? 'warning' : 'info',
      });
    });

    broadcastOrchestratorEvent('run:updated', {
      runId: run.id,
      status: run.status,
      progressPct: run.progressPct,
      latestLog: run.logs[0] || null,
      summary: buildOrchestratorPortfolioSummary(store),
    });

    res.json({ schemaVersion: V39_VERSION, run });
  });

  app.post('/api/v39/orchestrator/runs/:id/approve', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    const state = ensureOrchestratorState();
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Không tìm thấy Orchestrator Run.' });
      return;
    }
    try {
      approveOrchestratorCheckpoint({
        run,
        taskId: typeof req.body?.taskId === 'string' ? req.body.taskId : undefined,
        actor,
        role,
      });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode || 400;
      res.status(statusCode).json({ error: err instanceof Error ? err.message : 'Phê duyệt thất bại.' });
      return;
    }
    await commitStorePatch(() => {
      appendAudit(store, {
        actor,
        role,
        action: 'orchestrator.owner_approve',
        resourceType: 'project',
        resourceId: run.id,
        resourceName: run.projectId,
        detail: `Owner approved checkpoint. status=${run.status}`,
        severity: 'info',
      });
    });

    broadcastOrchestratorEvent('run:updated', {
      runId: run.id,
      status: run.status,
      progressPct: run.progressPct,
      latestLog: run.logs[0] || null,
      summary: buildOrchestratorPortfolioSummary(store),
    });

    res.json({ schemaVersion: V39_VERSION, run });
  });

  // Real isolated Customer Zero (TIM001) end-to-end execution + node --test verification
  app.post('/api/v39/orchestrator/customer-zero', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy kiểm chứng Customer Zero.` });
      return;
    }
    const idea =
      typeof req.body?.idea === 'string' && req.body.idea.trim()
        ? req.body.idea.trim()
        : 'Kiểm chứng TIM001: đọc metadata mã nguồn, đối chiếu target Product DNA 95/100, sinh gói review cô lập và chạy node --test thật.';

    const preState = ensureOrchestratorState();
    const run = createOrchestratorRunFromIdea({
      idea,
      projectId: 'TIM001',
      mode: 'customer_zero',
      createdBy: actor,
    });
    await runFullOrchestratorPipeline({
      run,
      maxSteps: 10,
      globalQuota: {
        totalTokensUsed: preState.totalTokensUsed,
        globalTokenBudget: preState.globalTokenBudget,
        globalApiCallsUsed: preState.globalApiCallsUsed,
        globalApiCallsLimit: preState.globalApiCallsLimit,
      },
    });

    await commitStorePatch(() => {
      const st = ensureOrchestratorState();
      st.runs = [run, ...st.runs].slice(0, 40);
      st.totalTokensUsed += run.cost.tokensUsed;
      st.globalApiCallsUsed += run.cost.apiCallsUsed;
      appendAudit(store, {
        actor,
        role,
        action: 'orchestrator.customer_zero',
        resourceType: 'project',
        resourceId: run.id,
        resourceName: 'TIM001 Customer Zero Verification',
        detail: `status=${run.status}, progress=${run.progressPct}%, testPassed=${Boolean(run.previewArtifact?.testPassed)}`,
        severity: 'info',
      });
    });

    broadcastOrchestratorEvent('run:updated', {
      runId: run.id,
      status: run.status,
      progressPct: run.progressPct,
      latestLog: run.logs[0] || null,
      summary: buildOrchestratorPortfolioSummary(store),
    });

    res.status(201).json({ schemaVersion: V39_VERSION, run });
  });

  // Real isolated Sample App generation from ONE idea + real node --test execution
  app.post('/api/v39/orchestrator/sandbox-app', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo ứng dụng mẫu sandbox.` });
      return;
    }
    const idea =
      typeof req.body?.idea === 'string' && req.body.idea.trim()
        ? req.body.idea.trim()
        : 'Ứng dụng theo dõi đơn hàng & khách hàng thân thiết quán cà phê Việt Nam';

    const preState = ensureOrchestratorState();
    const run = createOrchestratorRunFromIdea({
      idea,
      projectId: 'SANDBOX-APP',
      mode: 'sandbox_app',
      createdBy: actor,
    });
    await runFullOrchestratorPipeline({
      run,
      maxSteps: 10,
      globalQuota: {
        totalTokensUsed: preState.totalTokensUsed,
        globalTokenBudget: preState.globalTokenBudget,
        globalApiCallsUsed: preState.globalApiCallsUsed,
        globalApiCallsLimit: preState.globalApiCallsLimit,
      },
    });

    await commitStorePatch(() => {
      const st = ensureOrchestratorState();
      st.runs = [run, ...st.runs].slice(0, 40);
      st.totalTokensUsed += run.cost.tokensUsed;
      st.globalApiCallsUsed += run.cost.apiCallsUsed;
      appendAudit(store, {
        actor,
        role,
        action: 'orchestrator.sandbox_app',
        resourceType: 'project',
        resourceId: run.id,
        resourceName: run.blueprint.productName,
        detail: `status=${run.status}, progress=${run.progressPct}%, testPassed=${Boolean(run.previewArtifact?.testPassed)}`,
        severity: 'info',
      });
    });

    broadcastOrchestratorEvent('run:updated', {
      runId: run.id,
      status: run.status,
      progressPct: run.progressPct,
      latestLog: run.logs[0] || null,
      summary: buildOrchestratorPortfolioSummary(store),
    });

    res.status(201).json({ schemaVersion: V39_VERSION, run });
  });

  // ============================================================================
  // V3.9.1 — Signature Premium Design Engine
  // ============================================================================

  const ensureDesignStudioState = () => {
    if (!store.designStudioState) {
      store.designStudioState = createDefaultDesignStudioState();
    }
    return store.designStudioState;
  };

  app.get('/api/v391/design/overview', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const state = ensureDesignStudioState();
    const latestKit = state.brandKits[0] || null;
    const latestDs = latestKit ? state.designSystems.find((d) => d.brandKitId === latestKit.id) || null : null;
    const latestPreviewHtml = latestKit && latestDs ? renderDesignSystemPreviewHtml(latestKit, latestDs) : null;
    const imageCap = Boolean((process.env.GEMINI_API_KEY || '').trim())
      ? 'CONFIGURED_NOT_LIVE_VERIFIED'
      : 'MANUAL_REQUIRED';
    res.json({
      schemaVersion: DESIGN_ENGINE_VERSION,
      targetScore: SIGNATURE_TARGET_SCORE,
      industries: INDUSTRY_DESIGN_RULES_12,
      reviewAgents: DESIGN_REVIEW_AGENT_ROLES_8,
      rubric: SIGNATURE_QUALITY_RUBRIC_V391,
      imageGenerationCapability: imageCap,
      state,
      latestPreviewHtml,
    });
  });

  app.get('/api/v391/design/industries', (_req: Request, res: Response) => {
    res.json({
      schemaVersion: DESIGN_ENGINE_VERSION,
      count: INDUSTRY_DESIGN_RULES_12.length,
      industries: INDUSTRY_DESIGN_RULES_12,
    });
  });

  app.get('/api/v391/design/preview/:kitId', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const state = ensureDesignStudioState();
    const kit = state.brandKits.find((k) => k.id === req.params.kitId);
    if (!kit) {
      res.status(404).json({ error: 'Không tìm thấy Brand Kit.' });
      return;
    }
    const ds = state.designSystems.find((d) => d.brandKitId === kit.id) || generateDesignSystem(kit);
    const html = renderDesignSystemPreviewHtml(kit, ds);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline';");
    res.send(html);
  });

  app.post('/api/v391/design/generate', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền tạo Brand Kit / Design System.` });
      return;
    }
    const idea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
    if (idea.length < 4) {
      res.status(400).json({ error: 'Vui lòng mô tả ý tưởng hoặc yêu cầu sản phẩm tối thiểu 4 ký tự.' });
      return;
    }

    const rawProjectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
    const linkedProject = rawProjectId
      ? store.projects.find((p) => !p.isDeleted && (p.id === rawProjectId || p.code === rawProjectId)) || null
      : null;
    const rawIndustryId = typeof req.body?.industryId === 'string' && req.body.industryId.trim()
      ? (req.body.industryId.trim() as import('./src/types.ts').DesignIndustryId)
      : null;
    const existingLogoUrl =
      typeof req.body?.existingLogoUrl === 'string' && req.body.existingLogoUrl.trim()
        ? req.body.existingLogoUrl.trim()
        : null;
    const existingAccentHex =
      typeof req.body?.existingAccentHex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(req.body.existingAccentHex.trim())
        ? req.body.existingAccentHex.trim()
        : null;
    const preserveExistingCip = Boolean(req.body?.preserveExistingCip || existingLogoUrl);

    const brandKit = generateBrandIdentity({
      idea,
      projectCode: linkedProject?.code || (typeof req.body?.projectCode === 'string' ? req.body.projectCode.trim() : null),
      projectName: linkedProject?.name || (typeof req.body?.projectName === 'string' ? req.body.projectName.trim() : null),
      industryId: rawIndustryId,
      preserveExistingCip,
      existingLogoUrl,
      existingAccentHex,
    });
    const designSystem = generateDesignSystem(brandKit);
    const uxReport = analyzeUxIntelligence(brandKit);
    const assetPlan = buildVisualAssetPlan(brandKit, process.env);
    const previewHtml = renderDesignSystemPreviewHtml(brandKit, designSystem);

    await commitStorePatch(() => {
      const st = ensureDesignStudioState();
      st.schemaVersion = DESIGN_ENGINE_VERSION;
      st.brandKits = [brandKit, ...st.brandKits].slice(0, 30);
      st.designSystems = [designSystem, ...st.designSystems].slice(0, 30);
      st.uxReports = [uxReport, ...st.uxReports].slice(0, 30);
      st.assetPlans = [assetPlan, ...st.assetPlans].slice(0, 30);
      appendAudit(store, {
        actor,
        role,
        action: 'design.generate_kit',
        resourceType: 'project',
        resourceId: brandKit.id,
        resourceName: brandKit.productName,
        detail: `industry=${brandKit.industryId}, cipLocked=${brandKit.logoLocked}, project=${brandKit.projectCode || 'NEW'}`,
        severity: 'info',
      });
    });

    res.status(201).json({
      schemaVersion: DESIGN_ENGINE_VERSION,
      brandKit,
      designSystem,
      uxReport,
      assetPlan,
      previewHtml,
    });
  });

  app.post('/api/v391/design/audit', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Signature Quality Gate.` });
      return;
    }

    const evaluation = evaluateSignatureQualityGate({
      scores: req.body?.scores && typeof req.body.scores === 'object' ? req.body.scores : undefined,
      criticalSecurityIssue: Boolean(req.body?.criticalSecurityIssue),
      criticalFunctionalIssue: Boolean(req.body?.criticalFunctionalIssue),
      dataLossRisk: Boolean(req.body?.dataLossRisk),
    });

    await commitStorePatch(() => {
      const st = ensureDesignStudioState();
      st.schemaVersion = DESIGN_ENGINE_VERSION;
      st.qualityReports = [evaluation, ...st.qualityReports].slice(0, 30);
      appendAudit(store, {
        actor,
        role,
        action: 'design.quality_audit',
        resourceType: 'project',
        resourceId: evaluation.id,
        resourceName: 'Signature Quality Gate',
        detail: `status=${evaluation.status}, score=${evaluation.verifiedScore ?? 'N/A'}/${evaluation.totalMaxPoints}, disqualified=${evaluation.disqualified}`,
        severity: evaluation.disqualified ? 'warning' : 'info',
      });
    });

    res.json({ schemaVersion: DESIGN_ENGINE_VERSION, evaluation });
  });

  app.post('/api/v391/design/improve', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy vòng lặp cải tiến thiết kế.` });
      return;
    }

    const state = ensureDesignStudioState();
    const kitId = typeof req.body?.brandKitId === 'string' ? req.body.brandKitId.trim() : '';
    const brandKit = state.brandKits.find((k) => k.id === kitId) || state.brandKits[0] || null;
    if (!brandKit) {
      res.status(400).json({ error: 'Chưa có Brand Kit nào. Hãy tạo Brand Kit trước khi chạy vòng lặp cải tiến.' });
      return;
    }

    const maxIterations = typeof req.body?.maxIterations === 'number' ? req.body.maxIterations : 3;
    const tokenBudget = typeof req.body?.tokenBudget === 'number' ? req.body.tokenBudget : 12000;
    const run = runDesignImprovementLoop({
      brandKit,
      maxIterations,
      tokenBudget,
      evidenceScores: req.body?.evidenceScores && typeof req.body.evidenceScores === 'object'
        ? req.body.evidenceScores
        : undefined,
    });

    await commitStorePatch(() => {
      const st = ensureDesignStudioState();
      st.schemaVersion = DESIGN_ENGINE_VERSION;
      st.improvementRuns = [run, ...st.improvementRuns].slice(0, 30);
      appendAudit(store, {
        actor,
        role,
        action: 'design.improvement_loop',
        resourceType: 'project',
        resourceId: run.id,
        resourceName: brandKit.productName,
        detail: `iterations=${run.iterationsCompleted}/${run.maxIterations}, stopReason=${run.stopReason}, tokens=${run.tokensUsed}/${run.tokenBudget}`,
        severity: 'info',
      });
    });

    res.status(201).json({ schemaVersion: DESIGN_ENGINE_VERSION, run });
  });

  // ===========================================================================
  // V3.9.2: Autonomous Software Factory — End-to-End 16-Stage Execution + SSE
  // ===========================================================================
  const ensureFactoryV392State = () => {
    if (!store.factoryV392State) {
      store.factoryV392State = createDefaultFactoryV392State();
    }
    return store.factoryV392State;
  };

  const factorySseClients = new Set<Response>();
  const broadcastFactoryEvent = (event: string, data: Record<string, unknown>) => {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of factorySseClients) {
      try {
        client.write(payload);
      } catch {
        factorySseClients.delete(client);
      }
    }
  };

  app.get('/api/v392/factory/stream', async (req: Request, res: Response) => {
    await syncStoreForRead();
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    const st = ensureFactoryV392State();
    res.write(`event: init\ndata: ${JSON.stringify({
      schemaVersion: FACTORY_V392_VERSION,
      summary: buildFactoryV392Summary(st),
      latestRunId: st.runs[0]?.id || null,
      at: new Date().toISOString(),
    })}\n\n`);
    factorySseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(`event: heartbeat\ndata: ${JSON.stringify({ at: new Date().toISOString() })}\n\n`);
      } catch {
        clearInterval(heartbeat);
        factorySseClients.delete(res);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      factorySseClients.delete(res);
    });
  });

  app.get('/api/v392/factory/overview', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const st = ensureFactoryV392State();
    res.json({
      schemaVersion: FACTORY_V392_VERSION,
      stagesBlueprint: FACTORY_16_STAGES,
      canonicalAgents: OPS_AGENT_ROLES_18.map((a) => ({ id: a.id, code: a.code, nameVi: a.nameVi, nameEn: a.nameEn })),
      capabilityMatrix: buildFactoryCapabilityMatrix(process.env),
      summary: buildFactoryV392Summary(st),
      state: st,
    });
  });

  const handleLaunchFactoryRun = async (req: Request, res: Response, forceCustomerZero: boolean) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền khởi chạy Nhà máy 16 bước.` });
      return;
    }

    const rawIdea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
    const isCustomerZero = forceCustomerZero || Boolean(req.body?.isCustomerZero);
    if (!isCustomerZero && rawIdea.length < 6) {
      res.status(400).json({ error: 'Vui lòng nhập ý tưởng sản phẩm tối thiểu 6 ký tự.' });
      return;
    }

    const projectCode = typeof req.body?.projectCode === 'string' && req.body.projectCode.trim() ? req.body.projectCode.trim() : null;
    const industryId = typeof req.body?.industryId === 'string' && req.body.industryId.trim()
      ? (req.body.industryId.trim() as import('./src/types.ts').DesignIndustryId)
      : null;
    const forceNew = Boolean(req.body?.forceNew);

    const st = ensureFactoryV392State();
    const idemKey = buildFactoryIdempotencyKey(
      isCustomerZero ? 'Tạo web app quản lý thị trường bất động sản Việt Nam, giao diện Premium, hỗ trợ quản lý dự án, căn hộ, khách hàng, giao dịch, biểu đồ thị trường và báo cáo quản trị.' : rawIdea,
      projectCode,
      isCustomerZero
    );
    if (!forceNew) {
      const existing = st.runs.find((r) => r.idempotencyKey === idemKey && r.status !== 'cancelled' && r.status !== 'failed');
      if (existing) {
        res.status(200).json({ schemaVersion: FACTORY_V392_VERSION, idempotent: true, run: existing });
        return;
      }
    }

    const run = createFactoryPipelineRun({
      idea: rawIdea,
      projectCode,
      industryId,
      isCustomerZero,
      createdBy: actor,
      tokenBudget: typeof req.body?.tokenBudget === 'number' ? req.body.tokenBudget : undefined,
    });

    broadcastFactoryEvent('run:created', { runId: run.id, productName: run.productName, status: run.status });

    await executeFactoryPipeline({
      run,
      repoRoot: process.cwd(),
      env: process.env,
      onStageEvent: (r, stageNumber) => {
        broadcastFactoryEvent('stage:updated', {
          runId: r.id,
          stageNumber,
          progressPct: r.progressPct,
          status: r.stages[stageNumber - 1]?.status || r.status,
          runStatus: r.status,
        });
      },
    });

    await commitStorePatch(() => {
      const targetState = ensureFactoryV392State();
      targetState.schemaVersion = FACTORY_V392_VERSION;
      targetState.runs = [run, ...targetState.runs.filter((x) => x.id !== run.id)].slice(0, 20);
      targetState.totalTokensUsed = (targetState.totalTokensUsed || 0) + run.tokensUsed;
      appendAudit(store, {
        actor,
        role,
        action: isCustomerZero ? 'factory_v392.customer_zero' : 'factory_v392.run_pipeline',
        resourceType: 'project',
        resourceId: run.id,
        resourceName: run.productName,
        detail: `status=${run.status}, files=${run.files.length}, syntax=${run.syntaxChecksPassed}, tests=${run.testsPassed}, security=${run.securityScan?.passed}`,
        severity: 'info',
      });
    });

    broadcastFactoryEvent('run:updated', { runId: run.id, status: run.status, progressPct: run.progressPct });
    res.status(201).json({ schemaVersion: FACTORY_V392_VERSION, idempotent: false, run });
  };

  app.post('/api/v392/factory/runs', async (req: Request, res: Response) => {
    await handleLaunchFactoryRun(req, res, false);
  });

  app.post('/api/v392/factory/customer-zero', async (req: Request, res: Response) => {
    await handleLaunchFactoryRun(req, res, true);
  });

  app.get('/api/v392/factory/runs/:id/artifact', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const runId = String(req.params.id || '');
    const fileParam = String(req.query.file || 'README.md');
    const st = ensureFactoryV392State();
    const run = st.runs.find((r) => r.id === runId);
    if (!run) {
      res.status(404).json({ error: 'Không tìm thấy phiên chạy Nhà máy V3.9.2.' });
      return;
    }
    try {
      const artifact = readSandboxArtifactContent(run.id, fileParam);
      res.json({ schemaVersion: FACTORY_V392_VERSION, runId: run.id, relativePath: fileParam, ...artifact });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ERROR';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'Không tìm thấy tệp trong sandbox.' });
        return;
      }
      res.status(400).json({ error: msg });
    }
  });

  // Safe isolated preview endpoints serving the generated sandbox app inside the Command Center iframe
  interface PreviewDemoState {
    isDemo: boolean;
    projects: Array<{ id: string; name: string; city: string; segment: string; totalUnits: number; soldUnits: number; avgPriceMilPerSqm: number; status: string }>;
    units: Array<{ id: string; projectId: string; code: string; bedrooms: number; areaSqm: number; priceBillion: number; status: string }>;
    customers: Array<{ id: string; name: string; phone: string; city: string; tier: string; budgetBillion: number }>;
    transactions: Array<{ id: string; projectId: string; unitCode: string; customerName: string; amountBillion: number; stage: string; month: string }>;
    monthlyTrend: Array<{ month: string; volumeBillion: number; absorptionPct: number }>;
  }
  const previewDemoStates = new Map<string, PreviewDemoState>();
  const getPreviewDemoState = (run: import('./src/types.ts').FactoryPipelineRun): PreviewDemoState => {
    const existing = previewDemoStates.get(run.id);
    if (existing) return existing;
    const base = JSON.parse(buildInMemoryPreviewDataJson(run)) as Partial<PreviewDemoState>;
    const created: PreviewDemoState = {
      isDemo: true,
      projects: base.projects || [],
      units: base.units || [],
      customers: base.customers || [],
      transactions: (base.transactions || []).map((t) => ({
        id: t.id,
        projectId: t.projectId,
        unitCode: t.unitCode,
        customerName: t.customerName,
        amountBillion: t.amountBillion,
        stage: (t as { stage?: string }).stage || 'completed',
        month: (t as { month?: string }).month || '2026-12',
      })),
      monthlyTrend: [
        { month: 'T07', volumeBillion: 142, absorptionPct: 58 },
        { month: 'T08', volumeBillion: 168, absorptionPct: 62 },
        { month: 'T09', volumeBillion: 159, absorptionPct: 60 },
        { month: 'T10', volumeBillion: 194, absorptionPct: 67 },
        { month: 'T11', volumeBillion: 221, absorptionPct: 72 },
        { month: 'T12', volumeBillion: 248, absorptionPct: 75 },
      ],
    };
    previewDemoStates.set(run.id, created);
    return created;
  };

  app.get('/api/v392/factory/runs/:id/preview-app/api/state', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json(getPreviewDemoState(run));
  });

  app.get('/api/v392/factory/runs/:id/preview-app/api/summary', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const s = getPreviewDemoState(run);
    const totalUnits = s.projects.reduce((acc, p) => acc + p.totalUnits, 0);
    const soldUnits = s.projects.reduce((acc, p) => acc + p.soldUnits, 0);
    const totalRevenueBillion = Number(s.transactions.reduce((acc, t) => acc + t.amountBillion, 0).toFixed(2));
    const avgPriceMilPerSqm = s.projects.length
      ? Math.round(s.projects.reduce((acc, p) => acc + p.avgPriceMilPerSqm, 0) / s.projects.length)
      : 0;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json({
      isDemo: true,
      summary: {
        isDemo: true,
        projectCount: s.projects.length,
        totalUnits,
        soldUnits,
        absorptionRatePct: totalUnits > 0 ? Math.round((soldUnits / totalUnits) * 100) : 0,
        availableUnitCount: s.units.filter((u) => u.status === 'available').length,
        customerCount: s.customers.length,
        transactionCount: s.transactions.length,
        totalRevenueBillion,
        avgPriceMilPerSqm,
      },
      monthlyTrend: s.monthlyTrend,
    });
  });

  app.get('/api/v392/factory/runs/:id/preview-app/api/projects', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json({ isDemo: true, projects: getPreviewDemoState(run).projects });
  });

  app.post('/api/v392/factory/runs/:id/preview-app/api/projects', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const s = getPreviewDemoState(run);
    const name = String(req.body?.name || '').trim();
    const city = String(req.body?.city || 'TP.HCM').trim();
    const totalUnits = Math.max(1, Number(req.body?.totalUnits) || 100);
    const avgPriceMilPerSqm = Math.max(1, Number(req.body?.avgPriceMilPerSqm) || 55);
    if (name.length < 2) { res.status(400).json({ error: 'PROJECT_NAME_REQUIRED' }); return; }
    const record = {
      id: `PRJ-${String(s.projects.length + 1).padStart(2, '0')}`,
      name: name.includes('(Demo)') ? name : `${name} (Demo)`,
      city,
      segment: String(req.body?.segment || 'Trung cấp'),
      totalUnits,
      soldUnits: 0,
      avgPriceMilPerSqm,
      status: 'Đang mở bán',
    };
    s.projects = [record, ...s.projects];
    res.status(201).json({ isDemo: true, item: record });
  });

  app.get('/api/v392/factory/runs/:id/preview-app/api/units', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json({ isDemo: true, units: getPreviewDemoState(run).units });
  });

  app.patch('/api/v392/factory/runs/:id/preview-app/api/units/:unitId', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const unit = getPreviewDemoState(run).units.find((u) => u.id === String(req.params.unitId || ''));
    if (!unit) { res.status(404).json({ error: 'UNIT_NOT_FOUND' }); return; }
    const nextStatus = String(req.body?.status || '');
    if (!['available', 'reserved', 'sold'].includes(nextStatus)) { res.status(400).json({ error: 'INVALID_UNIT_STATUS' }); return; }
    unit.status = nextStatus;
    res.json({ isDemo: true, item: unit });
  });

  app.get('/api/v392/factory/runs/:id/preview-app/api/customers', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json({ isDemo: true, customers: getPreviewDemoState(run).customers });
  });

  app.get('/api/v392/factory/runs/:id/preview-app/api/transactions', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json({ isDemo: true, transactions: getPreviewDemoState(run).transactions });
  });

  app.get('/api/v392/factory/runs/:id/preview-app/api/reports/export.csv', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV392State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).send('Run not found'); return; }
    const safeCell = (v: unknown) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const header = 'id,projectId,unitCode,customerName,amountBillion,stage,month';
    const rows = getPreviewDemoState(run).transactions.map((t) =>
      [t.id, t.projectId, t.unitCode, t.customerName, t.amountBillion, t.stage, t.month].map(safeCell).join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send([header, ...rows].join('\n'));
  });

  app.get('/api/v392/factory/runs/:id/preview-app', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const st = ensureFactoryV392State();
    const run = st.runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) {
      res.status(404).send('Run not found');
      return;
    }
    try {
      const htmlArt = readSandboxArtifactContent(run.id, 'public/index.html');
      const baseHref = `/api/v392/factory/runs/${encodeURIComponent(run.id)}/preview-app/`;
      const html = htmlArt.content
        .replace('<head>', `<head><base href="${baseHref}">`)
        .replaceAll("fetch('/api/state')", `fetch('${baseHref}api/state')`);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(html);
    } catch {
      res.status(404).send('Sandbox preview not available. Re-run the pipeline to regenerate sandbox files.');
    }
  });

  app.get('/api/v392/factory/runs/:id/preview-app/:asset', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const asset = String(req.params.asset || '');
    if (!/^[a-zA-Z0-9._-]+\.(css|js|html|svg)$/.test(asset)) {
      res.status(400).send('Invalid preview asset');
      return;
    }
    const st = ensureFactoryV392State();
    const run = st.runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) {
      res.status(404).send('Run not found');
      return;
    }
    try {
      const file = readSandboxArtifactContent(run.id, `public/${asset}`);
      const content = asset === 'app.js'
        ? file.content.replaceAll("fetch('/api/", `fetch('/api/v392/factory/runs/${encodeURIComponent(run.id)}/preview-app/api/`)
        : file.content;
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(content);
    } catch {
      res.status(404).send('Asset not found');
    }
  });

  app.post('/api/v392/factory/runs/:id/control', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền điều khiển phiên chạy.` });
      return;
    }
    const action = String(req.body?.action || '') as 'pause' | 'resume' | 'cancel' | 'retry';
    if (!['pause', 'resume', 'cancel', 'retry'].includes(action)) {
      res.status(400).json({ error: 'Hành động không hợp lệ (pause | resume | cancel | retry).' });
      return;
    }
    const st = ensureFactoryV392State();
    const target = st.runs.find((r) => r.id === String(req.params.id || ''));
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy phiên chạy.' });
      return;
    }
    await commitStorePatch(() => {
      const live = ensureFactoryV392State().runs.find((r) => r.id === target.id);
      if (live) {
        controlFactoryRun({ run: live, action, actor });
        appendAudit(store, {
          actor,
          role,
          action: `factory_v392.control.${action}`,
          resourceType: 'project',
          resourceId: live.id,
          resourceName: live.productName,
          detail: `status=${live.status}`,
          severity: 'info',
        });
      }
    });
    const updated = ensureFactoryV392State().runs.find((r) => r.id === target.id)!;
    broadcastFactoryEvent('run:updated', { runId: updated.id, status: updated.status, progressPct: updated.progressPct });
    res.json({ schemaVersion: FACTORY_V392_VERSION, run: updated });
  });

  app.post('/api/v392/factory/runs/:id/approve', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner') {
      res.status(403).json({ error: 'Chỉ Owner (TIM) mới được phê duyệt cổng bàn giao V3.9.2.' });
      return;
    }
    const st = ensureFactoryV392State();
    const target = st.runs.find((r) => r.id === String(req.params.id || ''));
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy phiên chạy.' });
      return;
    }
    await commitStorePatch(() => {
      const live = ensureFactoryV392State().runs.find((r) => r.id === target.id);
      if (live) {
        approveFactoryOwnerGate({ run: live, actor, role });
        appendAudit(store, {
          actor,
          role,
          action: 'factory_v392.owner_approve',
          resourceType: 'project',
          resourceId: live.id,
          resourceName: live.productName,
          detail: `approvedBy=${actor}, status=${live.status}`,
          severity: 'info',
        });
      }
    });
    const updated = ensureFactoryV392State().runs.find((r) => r.id === target.id)!;
    broadcastFactoryEvent('run:updated', { runId: updated.id, status: updated.status, progressPct: updated.progressPct });
    res.json({ schemaVersion: FACTORY_V392_VERSION, run: updated });
  });

  // =========================================================================
  // V4.0: REAL AUTONOMOUS SOFTWARE FACTORY — IDEA TO PRODUCTION + SSE
  // =========================================================================
  const ensureFactoryV400State = () => {
    if (!store.factoryV400State) {
      store.factoryV400State = createDefaultFactoryV400State();
    }
    return store.factoryV400State;
  };

  const v400SseClients = new Set<Response>();
  const broadcastV400Event = (event: string, data: unknown) => {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of v400SseClients) {
      try {
        client.write(payload);
      } catch {
        v400SseClients.delete(client);
      }
    }
  };

  const safeCsvCellV400 = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };

  // Isolated in-memory preview states for all 3 Customer Zero apps + generic apps
  const v400PreviewStates = new Map<string, Record<string, unknown>>();
  const getV400PreviewState = (run: import('./src/types.ts').V400RunRecord): Record<string, unknown> => {
    const cached = v400PreviewStates.get(run.id);
    if (cached) return cached;
    const seeded = buildPreviewSeedForSpec(run.spec);
    v400PreviewStates.set(run.id, seeded);
    return seeded;
  };

  app.get('/api/v400/stream', async (req: Request, res: Response) => {
    await syncStoreForRead();
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    const st = ensureFactoryV400State();
    res.write(`event: init\ndata: ${JSON.stringify({
      schemaVersion: V400_VERSION,
      runsCount: st.runs.length,
      durableRegistryCount: st.durableRegistryCount,
      latestRunId: st.runs[0]?.id || null,
      at: new Date().toISOString(),
    })}\n\n`);
    v400SseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(`event: heartbeat\ndata: ${JSON.stringify({ at: new Date().toISOString() })}\n\n`);
      } catch {
        clearInterval(heartbeat);
        v400SseClients.delete(res);
      }
    }, 25_000);
    req.on('close', () => {
      clearInterval(heartbeat);
      v400SseClients.delete(res);
    });
  });

  app.get('/api/v400/overview', async (_req: Request, res: Response) => {
    await syncStoreForRead();
    const st = ensureFactoryV400State();
    ensureV410WorkerQueue(st);
    const serviceReadiness = buildV400ServiceReadiness(process.env);
    const reportSlotsVn = buildV400PortfolioReportSlots(store);
    const dagBlueprint = buildV400DagNodes();
    res.json({
      schemaVersion: V400_VERSION,
      engineVersion: V410_ENGINE_VERSION,
      industries: V400_INDUSTRY_PROFILES_20.map((p) => ({
        id: p.id,
        nameVi: p.nameVi,
        nameEn: p.nameEn,
        layoutArchetype: p.layoutArchetype,
        defaultProductName: p.defaultProductName,
        accentLight: p.brand.lightAccent,
        accentDark: p.brand.darkAccent,
        displayFont: p.brand.displayFont,
      })),
      customerZeroPresets: Object.entries(V400_CUSTOMER_ZERO_IDEAS).map(([slot, v]) => ({
        ...v,
        slot,
      })),
      canonicalAgents: OPS_AGENT_ROLES_18.map((a) => ({ id: a.id, code: a.code, nameVi: a.nameVi, nameEn: a.nameEn })),
      dagBlueprint,
      serviceReadiness,
      reportSlotsVn,
      summary: {
        totalRuns: st.runs.length,
        completedSandboxCount: st.runs.filter((r) => r.status === 'completed_sandbox' || r.status === 'completed_with_blockers').length,
        customerZeroCount: new Set(st.runs.map((r) => r.customerZeroSlot).filter(Boolean)).size,
        durableArtifactsCount: st.runs.reduce((acc, r) => acc + (r.artifacts?.length || 0), 0),
        openImprovementsCount: st.improvements.filter((i) => i.status === 'proposed').length,
        industriesCount: V400_INDUSTRY_PROFILES_20.length,
        canonicalAgentsCount: OPS_AGENT_ROLES_18.length,
        autoUpgradeAllowed: false,
      },
      state: { ...st, reportSlotsVn },
    });
  });

  app.post('/api/v400/analyze-idea', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const idea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
    if (idea.length < 4) {
      res.status(400).json({ error: 'Vui lòng nhập ý tưởng tối thiểu 4 ký tự.' });
      return;
    }
    const explicitIndustryId = typeof req.body?.industryId === 'string' && req.body.industryId.trim()
      ? (req.body.industryId.trim() as import('./src/types.ts').V400IndustryId)
      : null;
    const productNameOverride = typeof req.body?.productName === 'string' && req.body.productName.trim()
      ? req.body.productName.trim()
      : null;
    let spec = analyzeIdeaToSpec({ idea, explicitIndustryId, productNameOverride });
    const useAi = Boolean(req.body?.useAi) === true;
    const confirmFallback = Boolean(req.body?.confirmFallback) === true;
    if (useAi) {
      spec = await enrichSpecWithGemini(spec, process.env, { confirmFallback });
      if (!confirmFallback && spec.aiExecution?.status === 'fallback_blocked') {
        res.status(422).json({
          schemaVersion: V400_VERSION,
          engineVersion: V401_ENGINE_VERSION,
          error: 'AI_FALLBACK_CONFIRMATION_REQUIRED',
          aiExecution: spec.aiExecution,
          spec,
        });
        return;
      }
    }
    res.json({ schemaVersion: V400_VERSION, engineVersion: V401_ENGINE_VERSION, spec });
  });

  const executeAndPersistV400Run = async (params: {
    idea?: string;
    customerZeroSlot?: import('./src/types.ts').V400RunRecord['customerZeroSlot'];
    explicitIndustryId?: import('./src/types.ts').V400IndustryId | null;
    productNameOverride?: string | null;
    forceNew?: boolean;
    useAi?: boolean;
    confirmFallback?: boolean;
    actor: string;
    role: string;
  }) => {
    const st = ensureFactoryV400State();
    if (!params.forceNew && params.customerZeroSlot) {
      const existing = st.runs.find((r) => r.customerZeroSlot === params.customerZeroSlot && r.status !== 'failed' && r.status !== 'cancelled');
      if (existing) return { idempotent: true, run: existing };
    }
    const run = await executeV400DagRun({
      idea: params.idea,
      customerZeroSlot: params.customerZeroSlot || null,
      explicitIndustryId: params.explicitIndustryId || null,
      productNameOverride: params.productNameOverride || null,
      useAi: params.useAi === true,
      confirmFallback: params.confirmFallback === true,
      actor: params.actor,
      env: process.env,
      onNodeEvent: (r, node) => {
        broadcastV400Event('node:updated', {
          runId: r.id,
          nodeId: node.id,
          agentCode: node.agentCode,
          wave: node.wave,
          status: node.status,
          progressPct: r.progressPct,
        });
      },
    });
    const newProposals = createV400ImprovementProposals(run);
    await commitStorePatch(() => {
      const target = ensureFactoryV400State();
      target.schemaVersion = V400_VERSION;
      target.runs = [run, ...target.runs.filter((x) => x.id !== run.id)].slice(0, 24);
      target.totalRunsCompleted = target.runs.filter((r) => r.status === 'completed_sandbox' || r.status === 'completed_with_blockers').length;
      target.durableRegistryCount = target.runs.reduce((acc, r) => acc + (r.artifacts?.length || 0), 0);
      target.improvements = [...newProposals, ...target.improvements.filter((i) => i.runId !== run.id)].slice(0, 60);
      appendAudit(store, {
        actor: params.actor,
        role: params.role as import('./src/types.ts').RoleId,
        action: params.customerZeroSlot ? `factory_v400.customer_zero.${params.customerZeroSlot}` : 'factory_v400.run_dag',
        resourceType: 'project',
        resourceId: run.id,
        resourceName: run.spec.productName,
        detail: `industry=${run.spec.industryId}, mode=${run.generationMode}, fidelity=${run.ideaFidelityGate?.status || 'n/a'}, status=${run.status}, artifacts=${run.artifacts.length}`,
        severity: 'info',
      });
    });
    broadcastV400Event('run:updated', { runId: run.id, status: run.status, progressPct: run.progressPct, productName: run.spec.productName });
    return { idempotent: false, run };
  };

  app.post('/api/v400/runs', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền khởi chạy Nhà máy V4.0.` });
      return;
    }
    const idea = typeof req.body?.idea === 'string' ? req.body.idea.trim() : '';
    if (idea.length < 6) {
      res.status(400).json({ error: 'Vui lòng nhập ý tưởng sản phẩm tối thiểu 6 ký tự.' });
      return;
    }
    try {
      const result = await executeAndPersistV400Run({
        idea,
        explicitIndustryId: typeof req.body?.industryId === 'string' ? (req.body.industryId as import('./src/types.ts').V400IndustryId) : null,
        productNameOverride: typeof req.body?.productName === 'string' ? req.body.productName : null,
        forceNew: Boolean(req.body?.forceNew),
        useAi: Boolean(req.body?.useAi),
        confirmFallback: Boolean(req.body?.confirmFallback),
        actor,
        role,
      });
      res.status(result.idempotent ? 200 : 201).json({ schemaVersion: V400_VERSION, engineVersion: V401_ENGINE_VERSION, ...result });
    } catch (err: unknown) {
      const e = err as Error & { code?: string; aiExecution?: unknown; spec?: unknown };
      if (e.code === 'AI_FALLBACK_CONFIRMATION_REQUIRED' || e.message === 'AI_FALLBACK_CONFIRMATION_REQUIRED') {
        res.status(422).json({
          schemaVersion: V400_VERSION,
          engineVersion: V401_ENGINE_VERSION,
          error: 'AI_FALLBACK_CONFIRMATION_REQUIRED',
          aiExecution: e.aiExecution || null,
          specPreview: e.spec || null,
        });
        return;
      }
      const msg = e instanceof Error ? e.message : 'ERROR';
      res.status(msg === 'RUN_ALREADY_IN_PROGRESS' ? 409 : 500).json({ error: msg });
    }
  });

  app.post('/api/v400/customer-zero/:slot', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền chạy Customer Zero V4.0.` });
      return;
    }
    const slotParam = String(req.params.slot || '').toUpperCase();
    const forceNew = Boolean(req.body?.forceNew);
    const validSlots = ['A_REAL_ESTATE', 'B_COFFEE_ECOMMERCE', 'C_EDUCATION', 'D_RETAIL_CHAIN'] as const;
    if (slotParam === 'ALL') {
      const results = [];
      for (const s of validSlots) {
        results.push(await executeAndPersistV400Run({ customerZeroSlot: s, forceNew, actor, role }));
      }
      res.status(201).json({ schemaVersion: V400_VERSION, engineVersion: V401_ENGINE_VERSION, runs: results.map((r) => r.run) });
      return;
    }
    if (!validSlots.includes(slotParam as typeof validSlots[number])) {
      res.status(400).json({ error: 'Slot Customer Zero không hợp lệ (A_REAL_ESTATE | B_COFFEE_ECOMMERCE | C_EDUCATION | D_RETAIL_CHAIN | ALL).' });
      return;
    }
    const result = await executeAndPersistV400Run({
      customerZeroSlot: slotParam as typeof validSlots[number],
      forceNew,
      actor,
      role,
    });
    res.status(result.idempotent ? 200 : 201).json({ schemaVersion: V400_VERSION, engineVersion: V401_ENGINE_VERSION, ...result });
  });

  app.get('/api/v400/runs/:id/artifact', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Không tìm thấy phiên chạy V4.0.' }); return; }
    const fileParam = String(req.query.file || 'db/schema.sql');
    try {
      const art = await readV400Artifact(run, fileParam);
      res.json({ schemaVersion: V400_VERSION, runId: run.id, relativePath: fileParam, ...art });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ERROR';
      res.status(msg === 'NOT_FOUND' ? 404 : 400).json({ error: msg });
    }
  });

  app.get('/api/v400/runs/:id/handoff-doc', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Không tìm thấy phiên chạy V4.0.' }); return; }
    const slug = (run.spec.productName || run.id).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || run.id;
    const md = buildV400HandoffMarkdown(run);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="handoff-${slug}.md"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(md);
  });

  app.post('/api/v400/runs/:id/qa-evidence', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền ghi nhận bằng chứng QA V4.0.` });
      return;
    }
    const target = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!target) { res.status(404).json({ error: 'Không tìm thấy phiên chạy V4.0.' }); return; }
    if (typeof req.body?.desktopOverflowX !== 'boolean' || typeof req.body?.mobileOverflowX !== 'boolean') {
      res.status(400).json({ error: 'Thiếu cờ boolean desktopOverflowX / mobileOverflowX thực tế.' });
      return;
    }
    const consoleErrors = Math.max(0, Math.floor(Number(req.body?.consoleErrors ?? 0)));
    if (!Number.isFinite(consoleErrors)) {
      res.status(400).json({ error: 'consoleErrors không hợp lệ.' });
      return;
    }
    const screenshots = Array.isArray(req.body?.screenshots)
      ? req.body.screenshots.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 12)
      : [];

    await commitStorePatch(() => {
      const live = ensureFactoryV400State().runs.find((r) => r.id === target.id);
      if (!live) return;
      live.qa.playwrightVerified = true;
      live.qa.desktopOverflowX = req.body.desktopOverflowX;
      live.qa.mobileOverflowX = req.body.mobileOverflowX;
      live.qa.consoleErrors = consoleErrors;
      live.qa.screenshots = screenshots;
      const files = buildUniversalAppFiles(live.spec);
      live.signatureGate = evaluateV400SignatureGate95({
        spec: live.spec,
        files,
        qa: live.qa,
        evaluatedAt: new Date().toISOString(),
      });
      live.ideaFidelityGate = evaluateV400IdeaFidelityGate({
        spec: live.spec,
        files,
        qa: live.qa,
        customerZeroSlot: live.customerZeroSlot,
        evaluatedAt: new Date().toISOString(),
      });
      live.readinessFlags = computeV400ReadinessFlags({
        dagNodes: live.dagNodes,
        ideaFidelityGate: live.ideaFidelityGate,
        qa: live.qa,
        signatureGate: live.signatureGate,
      });
      live.artifactBundleDigest = live.artifactBundleDigest || computeV410BundleDigest(live.artifacts);
      live.qualityGateFlags = computeV410QualityGateFlags({
        artifactsCount: live.artifacts.length,
        ideaFidelityGate: live.ideaFidelityGate,
        qa: live.qa,
        signatureGate: live.signatureGate,
        blockersCount: live.blockersVi.length,
        productionVerified: false,
      });
      live.updatedAt = new Date().toISOString();
      live.logs.push({
        id: `log_${Date.now().toString(36)}`,
        at: live.updatedAt,
        level: consoleErrors === 0 && !live.qa.desktopOverflowX && !live.qa.mobileOverflowX ? 'success' : 'warn',
        agentCode: 'QA',
        messageVi: `Ghi nhận bằng chứng Playwright bởi ${actor}: desktopOverflowX=${live.qa.desktopOverflowX}, mobileOverflowX=${live.qa.mobileOverflowX}, consoleErrors=${consoleErrors}, Gate=${live.signatureGate.verifiedScore ?? 0}/${live.signatureGate.evaluatedWeightPct}.`,
      });
      appendAudit(store, {
        actor,
        role: role as import('./src/types.ts').RoleId,
        action: 'factory_v400.record_qa_evidence',
        resourceType: 'project',
        resourceId: live.id,
        resourceName: live.spec.productName,
        detail: `score=${live.signatureGate.verifiedScore ?? 0}/${live.signatureGate.evaluatedWeightPct}, status=${live.signatureGate.status}, desktopOverflowX=${live.qa.desktopOverflowX}, mobileOverflowX=${live.qa.mobileOverflowX}, consoleErrors=${consoleErrors}`,
        severity: 'info',
      });
    });
    const updated = ensureFactoryV400State().runs.find((r) => r.id === target.id)!;
    broadcastV400Event('run:updated', { runId: updated.id, status: updated.status, progressPct: updated.progressPct });
    res.json({ schemaVersion: V400_VERSION, run: updated });
  });

  // Preview API Proxy — Real Estate (Customer Zero A)
  app.get('/api/v400/runs/:id/preview-app/api/summary', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const s = getV400PreviewState(run) as {
      projects?: Array<{ totalUnits: number; soldUnits: number; avgPriceMilPerSqm: number }>;
      units?: Array<{ status: string }>;
      customers?: unknown[];
      transactions?: Array<{ amountBillion: number }>;
      monthlyTrend?: unknown[];
    };
    const projects = s.projects || [];
    const totalUnits = projects.reduce((a, p) => a + p.totalUnits, 0);
    const soldUnits = projects.reduce((a, p) => a + p.soldUnits, 0);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json({
      isDemo: true,
      summary: {
        isDemo: true,
        projectCount: projects.length,
        totalUnits,
        soldUnits,
        absorptionRatePct: totalUnits ? Math.round((soldUnits / totalUnits) * 100) : 0,
        availableUnitCount: (s.units || []).filter((u) => u.status === 'available').length,
        customerCount: (s.customers || []).length,
        transactionCount: (s.transactions || []).length,
        totalRevenueBillion: Number((s.transactions || []).reduce((a, t) => a + t.amountBillion, 0).toFixed(2)),
        avgPriceMilPerSqm: projects.length ? Math.round(projects.reduce((a, p) => a + p.avgPriceMilPerSqm, 0) / projects.length) : 0,
      },
      monthlyTrend: s.monthlyTrend || [],
    });
  });

  app.get('/api/v400/runs/:id/preview-app/api/projects', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json({ isDemo: true, projects: (getV400PreviewState(run).projects as unknown[]) || [] });
  });

  app.post('/api/v400/runs/:id/preview-app/api/projects', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const s = getV400PreviewState(run) as { projects: Array<Record<string, unknown>> };
    const name = String(req.body?.name || '').trim();
    if (name.length < 2) { res.status(400).json({ error: 'PROJECT_NAME_REQUIRED' }); return; }
    const record = {
      id: `PRJ-${String(s.projects.length + 1).padStart(2, '0')}`,
      name: name.includes('(Demo)') ? name : `${name} (Demo)`,
      city: String(req.body?.city || 'TP.HCM'),
      segment: String(req.body?.segment || 'Trung cấp'),
      totalUnits: Math.max(1, Number(req.body?.totalUnits) || 100),
      soldUnits: 0,
      avgPriceMilPerSqm: Math.max(1, Number(req.body?.avgPriceMilPerSqm) || 55),
      status: 'Đang mở bán',
    };
    s.projects = [record, ...s.projects];
    res.status(201).json({ isDemo: true, item: record });
  });

  app.get('/api/v400/runs/:id/preview-app/api/units', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json({ isDemo: true, units: (getV400PreviewState(run).units as unknown[]) || [] });
  });

  app.patch('/api/v400/runs/:id/preview-app/api/units/:unitId', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const units = (getV400PreviewState(run).units as Array<{ id: string; status: string }>) || [];
    const u = units.find((x) => x.id === String(req.params.unitId || ''));
    if (!u) { res.status(404).json({ error: 'UNIT_NOT_FOUND' }); return; }
    const next = String(req.body?.status || '');
    if (!['available', 'reserved', 'sold'].includes(next)) { res.status(400).json({ error: 'INVALID_STATUS' }); return; }
    u.status = next;
    res.json({ isDemo: true, item: u });
  });

  app.get('/api/v400/runs/:id/preview-app/api/customers', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json({ isDemo: true, customers: (getV400PreviewState(run).customers as unknown[]) || [] });
  });

  app.get('/api/v400/runs/:id/preview-app/api/transactions', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json({ isDemo: true, transactions: (getV400PreviewState(run).transactions as unknown[]) || [] });
  });

  app.get('/api/v400/runs/:id/preview-app/api/reports/export.csv', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).send('Run not found'); return; }
    const st = getV400PreviewState(run) as {
      transactions?: Array<Record<string, unknown>>;
      collections?: Record<string, Array<Record<string, unknown>>>;
      records?: Array<Record<string, unknown>>;
    };
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="export.csv"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (Array.isArray(st.transactions)) {
      const lines = ['id,projectId,unitCode,customerName,amountBillion,stage,month', ...st.transactions.map((t) =>
        [t.id, t.projectId, t.unitCode, t.customerName, t.amountBillion, t.stage, t.month].map(safeCsvCellV400).join(',')
      )];
      res.send(lines.join('\n'));
      return;
    }
    const rows: unknown[][] = [['entity', 'id', 'title', 'owner', 'amount', 'status', 'updatedAt']];
    if (st.collections) {
      for (const [tbl, items] of Object.entries(st.collections)) {
        for (const r of items) rows.push([tbl, r.id, r.title, r.owner, r.amount, r.status, r.updatedAt]);
      }
    } else if (Array.isArray(st.records)) {
      for (const r of st.records) rows.push(['records', r.id, r.title, r.owner, r.amount, r.status, r.updatedAt || '']);
    }
    res.send(rows.map((row) => row.map(safeCsvCellV400).join(',')).join('\n'));
  });

  // Preview API Proxy — Coffee & Food E-Commerce (Customer Zero B)
  app.get('/api/v400/runs/:id/preview-app/api/store', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json(getV400PreviewState(run));
  });

  app.post('/api/v400/runs/:id/preview-app/api/orders', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      products: Array<{ id: string; price: number; stock: number }>;
      promotions: Array<{ code: string; discountPct: number; active: boolean }>;
      orders: Array<Record<string, unknown>>;
    };
    const customer = String(req.body?.customer || '').trim();
    const items = Array.isArray(req.body?.items) ? req.body.items as Array<{ productId: string; qty: number }> : [];
    const promoCode = String(req.body?.promoCode || '').trim().toUpperCase();
    if (customer.length < 2 || items.length === 0) {
      res.status(400).json({ error: 'ORDER_INVALID' });
      return;
    }
    let subtotal = 0;
    let itemCount = 0;
    for (const it of items) {
      const p = st.products.find((x) => x.id === it.productId);
      const q = Math.max(1, Number(it.qty) || 1);
      if (!p) continue;
      subtotal += p.price * q;
      itemCount += q;
      p.stock = Math.max(0, p.stock - q);
    }
    const promo = st.promotions.find((p) => p.active && p.code === promoCode);
    const discount = promo ? Math.round((subtotal * promo.discountPct) / 100) : 0;
    const total = Math.max(0, subtotal - discount);
    const todayStr = new Date().toISOString().slice(0, 10);
    const order = {
      id: `DH-${100 + st.orders.length + 1}`,
      customer: customer.includes('(Demo)') ? customer : `${customer} (Demo)`,
      items: itemCount,
      itemsCount: itemCount,
      total,
      promo: promo ? promo.code : '',
      status: 'confirmed',
      date: todayStr,
      createdAt: todayStr,
    };
    st.orders.unshift(order);
    res.status(201).json({ isDemo: true, order });
  });

  app.get('/api/v400/runs/:id/preview-app/api/reports/orders.csv', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).send('Run not found'); return; }
    const orders = (getV400PreviewState(run).orders as Array<Record<string, unknown>>) || [];
    const lines = ['id,customer,items,total,promo,status,date', ...orders.map((o) =>
      [o.id, o.customer, o.items, o.total, o.promo, o.status, o.date].map(safeCsvCellV400).join(',')
    )];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(lines.join('\n'));
  });

  // Preview API Proxy — Education & Training Hub (Customer Zero C)
  app.get('/api/v400/runs/:id/preview-app/api/academy', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json(getV400PreviewState(run));
  });

  app.post('/api/v400/runs/:id/preview-app/api/enroll', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      courses: Array<{ id: string; title: string; tuition: number; seatsLeft: number }>;
      students: Array<Record<string, unknown>>;
      enrollments: Array<Record<string, unknown>>;
    };
    const studentName = String(req.body?.studentName || '').trim();
    const courseId = String(req.body?.courseId || '').trim();
    const email = String(req.body?.email || 'demo@example.vn').trim();
    const course = st.courses.find((c) => c.id === courseId);
    if (studentName.length < 2 || !course || course.seatsLeft <= 0) {
      res.status(400).json({ error: 'ENROLLMENT_INVALID' });
      return;
    }
    course.seatsLeft -= 1;
    const displayName = studentName.includes('(Demo)') ? studentName : `${studentName} (Demo)`;
    const enrollment = {
      id: `EN-${200 + st.enrollments.length + 1}`,
      student: displayName,
      courseId: course.id,
      courseTitle: course.title,
      tuition: course.tuition,
      status: 'confirmed',
      date: new Date().toISOString().slice(0, 10),
    };
    st.enrollments.unshift(enrollment);
    st.students.unshift({ id: `HV-${st.students.length + 1}`, name: displayName, email, track: course.title, progress: 0 });
    res.status(201).json({ isDemo: true, enrollment });
  });

  app.get('/api/v400/runs/:id/preview-app/api/reports/enrollments.csv', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).send('Run not found'); return; }
    const rows = (getV400PreviewState(run).enrollments as Array<Record<string, unknown>>) || [];
    const lines = ['id,student,courseId,courseTitle,tuition,status,date', ...rows.map((r) =>
      [r.id, r.student, r.courseId, r.courseTitle, r.tuition, r.status, r.date].map(safeCsvCellV400).join(',')
    )];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(lines.join('\n'));
  });

  // Preview API Proxy — Retail Chain & FMCG Distribution (Customer Zero D: NOVA Retail 360)
  app.get('/api/v400/runs/:id/preview-app/api/retail', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json(getV400PreviewState(run));
  });

  app.post('/api/v400/runs/:id/preview-app/api/retail/branches', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      branches: Array<Record<string, unknown>>;
      products: Array<{ id: string }>;
      inventory: Array<{ branchId: string; productId: string; qty: number }>;
    };
    const name = String(req.body?.name || '').trim();
    const city = String(req.body?.city || 'TP.HCM').trim();
    if (name.length < 2) { res.status(400).json({ error: 'BRANCH_NAME_REQUIRED' }); return; }
    const id = `CN-${city.slice(0, 2).toUpperCase().replace(/[^A-Z]/g, 'X')}${String(st.branches.length + 1).padStart(2, '0')}`;
    const branch = { id, name: name.includes('(Demo)') ? name : `${name} (Demo)`, city, manager: String(req.body?.manager || 'Quản lý mới'), revenue: 0, ordersCount: 0, status: 'active' };
    st.branches.push(branch);
    for (const p of st.products) st.inventory.push({ branchId: id, productId: p.id, qty: 0 });
    res.status(201).json({ isDemo: true, item: branch });
  });

  app.post('/api/v400/runs/:id/preview-app/api/retail/movements', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      products: Array<{ id: string }>;
      inventory: Array<{ branchId: string; productId: string; qty: number }>;
      movements: Array<Record<string, unknown>>;
    };
    const getQty = (bId: string, pId: string) => st.inventory.find((i) => i.branchId === bId && i.productId === pId)?.qty ?? 0;
    const setQty = (bId: string, pId: string, q: number) => {
      const row = st.inventory.find((i) => i.branchId === bId && i.productId === pId);
      if (row) row.qty = q;
      else st.inventory.push({ branchId: bId, productId: pId, qty: q });
    };
    const type = String(req.body?.type || 'transfer');
    const productId = String(req.body?.productId || '');
    const qty = Math.floor(Number(req.body?.qty || 0));
    const fromBranchId = req.body?.fromBranchId ? String(req.body.fromBranchId) : null;
    const toBranchId = req.body?.toBranchId ? String(req.body.toBranchId) : null;
    if (!['import', 'export', 'transfer'].includes(type)) { res.status(400).json({ error: 'INVALID_MOVEMENT_TYPE' }); return; }
    if (qty <= 0) { res.status(400).json({ error: 'QTY_MUST_BE_POSITIVE' }); return; }
    if (!st.products.some((p) => p.id === productId)) { res.status(400).json({ error: 'PRODUCT_NOT_FOUND' }); return; }
    if (type === 'import') {
      if (!toBranchId) { res.status(400).json({ error: 'TO_BRANCH_REQUIRED' }); return; }
      setQty(toBranchId, productId, getQty(toBranchId, productId) + qty);
    } else if (type === 'export') {
      if (!fromBranchId) { res.status(400).json({ error: 'FROM_BRANCH_REQUIRED' }); return; }
      const cur = getQty(fromBranchId, productId);
      if (cur < qty) { res.status(400).json({ error: 'INSUFFICIENT_STOCK' }); return; }
      setQty(fromBranchId, productId, cur - qty);
    } else {
      if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) { res.status(400).json({ error: 'INVALID_TRANSFER_BRANCHES' }); return; }
      const cur = getQty(fromBranchId, productId);
      if (cur < qty) { res.status(400).json({ error: 'INSUFFICIENT_STOCK' }); return; }
      setQty(fromBranchId, productId, cur - qty);
      setQty(toBranchId, productId, getQty(toBranchId, productId) + qty);
    }
    const mv = {
      id: `PXN-${100 + st.movements.length + 1}`,
      type,
      fromBranchId,
      toBranchId,
      productId,
      qty,
      note: String(req.body?.note || (type === 'transfer' ? 'Điều chuyển nội bộ' : type === 'import' ? 'Nhập hàng' : 'Xuất kho')),
      date: new Date().toISOString().slice(0, 10),
      actor: String(req.body?.actor || 'Nhân viên kho'),
    };
    st.movements.unshift(mv);
    res.status(201).json({ isDemo: true, item: mv });
  });

  app.post('/api/v400/runs/:id/preview-app/api/retail/orders', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      branches: Array<{ id: string; revenue: number; ordersCount: number }>;
      products: Array<{ id: string; salePrice: number }>;
      inventory: Array<{ branchId: string; productId: string; qty: number }>;
      orders: Array<Record<string, unknown>>;
      debts: Array<Record<string, unknown>>;
    };
    const branchId = String(req.body?.branchId || '');
    const productId = String(req.body?.productId || '');
    const customerName = String(req.body?.customerName || '').trim();
    const paymentMode = req.body?.paymentMode === 'debt' ? 'debt' : 'paid';
    const qty = Math.floor(Number(req.body?.qty || 0));
    const branch = st.branches.find((b) => b.id === branchId);
    const product = st.products.find((p) => p.id === productId);
    if (customerName.length < 2 || !branch || !product || qty <= 0) { res.status(400).json({ error: 'ORDER_INVALID' }); return; }
    const invRow = st.inventory.find((i) => i.branchId === branchId && i.productId === productId);
    const cur = invRow?.qty ?? 0;
    if (cur < qty) { res.status(400).json({ error: 'INSUFFICIENT_STOCK' }); return; }
    if (invRow) invRow.qty = cur - qty;
    const total = product.salePrice * qty;
    branch.revenue += total;
    branch.ordersCount += 1;
    const ord = {
      id: `ORD-${500 + st.orders.length + 1}`,
      branchId,
      customerName: customerName.includes('(Demo)') ? customerName : `${customerName} (Demo)`,
      productId,
      qty,
      total,
      paymentMode,
      status: 'completed',
      date: new Date().toISOString().slice(0, 10),
    };
    st.orders.unshift(ord);
    if (paymentMode === 'debt') {
      st.debts.unshift({
        id: `CN-${String(st.debts.length + 1).padStart(3, '0')}`,
        kind: 'receivable',
        party: ord.customerName,
        branchId,
        originalAmount: total,
        remainingAmount: total,
        dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        status: 'open',
      });
    }
    res.status(201).json({ isDemo: true, item: ord });
  });

  app.post('/api/v400/runs/:id/preview-app/api/retail/debts/:debtId/pay', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      debts: Array<{ id: string; remainingAmount: number; status: string }>;
    };
    const debt = st.debts.find((d) => d.id === String(req.params.debtId || ''));
    if (!debt) { res.status(404).json({ error: 'DEBT_NOT_FOUND' }); return; }
    const amount = Math.floor(Number(req.body?.amount || 0));
    if (amount <= 0) { res.status(400).json({ error: 'AMOUNT_MUST_BE_POSITIVE' }); return; }
    debt.remainingAmount = Math.max(0, debt.remainingAmount - amount);
    debt.status = debt.remainingAmount === 0 ? 'paid' : 'partial';
    res.json({ isDemo: true, item: debt });
  });

  app.get('/api/v400/runs/:id/preview-app/api/reports/retail.csv', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).send('Run not found'); return; }
    const branches = (getV400PreviewState(run).branches as Array<Record<string, unknown>>) || [];
    const lines = ['id,name,city,manager,ordersCount,revenue,status', ...branches.map((b) =>
      [b.id, b.name, b.city, b.manager, b.ordersCount, b.revenue, b.status].map(safeCsvCellV400).join(',')
    )];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(lines.join('\n'));
  });

  // Preview API Proxy — V4.1 Universal Custom & 17+ Other Industries
  app.get('/api/v400/runs/:id/preview-app/api/records', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.json(getV400PreviewState(run));
  });

  app.post('/api/v400/runs/:id/preview-app/api/records', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      entities?: Array<{ tableName: string }>;
      collections?: Record<string, Array<Record<string, unknown>>>;
      records?: Array<Record<string, unknown>>;
    };
    const title = String(req.body?.title || '').trim();
    if (title.length < 2) { res.status(400).json({ error: 'TITLE_REQUIRED' }); return; }
    const tableName = String(req.body?.tableName || st.entities?.[0]?.tableName || 'records');
    const owner = String(req.body?.owner || 'Nhóm Vận Hành').trim().slice(0, 60);
    const amount = Math.max(0, Number(req.body?.amount) || 0);
    const list = st.collections?.[tableName] || st.records;
    if (!Array.isArray(list)) { res.status(400).json({ error: 'UNKNOWN_ENTITY' }); return; }
    const rec = {
      id: `${tableName.slice(0, 3).toUpperCase()}-${list.length + 101}`,
      title: `${title.slice(0, 120)} (Demo)`,
      owner,
      amount,
      status: 'active',
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    list.unshift(rec);
    res.status(201).json({ item: rec, state: st });
  });

  app.post('/api/v400/runs/:id/preview-app/api/records/advance', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    const st = getV400PreviewState(run) as {
      entities?: Array<{ tableName: string }>;
      collections?: Record<string, Array<Record<string, unknown>>>;
      records?: Array<Record<string, unknown>>;
    };
    const tableName = String(req.body?.tableName || st.entities?.[0]?.tableName || 'records');
    const recId = String(req.body?.id || '');
    const list = st.collections?.[tableName] || st.records;
    const item = Array.isArray(list) ? list.find((r) => String(r.id) === recId) : undefined;
    if (!item) { res.status(404).json({ error: 'RECORD_NOT_FOUND' }); return; }
    const nextMap: Record<string, string> = { pending: 'active', active: 'completed', completed: 'active' };
    item.status = nextMap[String(item.status)] || 'active';
    item.updatedAt = new Date().toISOString().slice(0, 10);
    res.json({ item, state: st });
  });

  // Single unified zero-secret .env.example per generated project
  app.get('/api/v400/runs/:id/env-bundle', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).json({ error: 'Run not found' }); return; }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=".env.example"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buildV410UnifiedEnvBundle(run.spec));
  });

  // Serve Preview HTML directly on single route (NO trailing-slash redirect!)
  app.get('/api/v400/runs/:id/preview-app', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).send('Run not found'); return; }
    try {
      const art = await readV400Artifact(run, 'public/index.html');
      const baseHref = `/api/v400/runs/${encodeURIComponent(run.id)}/preview-app/`;
      const html = art.content.replace('<head>', `<head><base href="${baseHref}">`);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(html);
    } catch {
      res.status(404).send('Preview not available');
    }
  });

  app.get('/api/v400/runs/:id/preview-app/:asset', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const asset = String(req.params.asset || '');
    if (!/^[a-zA-Z0-9._-]+\.(css|js|html|svg|webmanifest|json)$/.test(asset)) {
      res.status(400).send('Invalid preview asset');
      return;
    }
    const run = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!run) { res.status(404).send('Run not found'); return; }
    try {
      const art = await readV400Artifact(run, `public/${asset}`);
      const apiPrefix = `/api/v400/runs/${encodeURIComponent(run.id)}/preview-app/api/`;
      const content = asset === 'app.js'
        ? art.content
            .replaceAll("fetch('/api/", `fetch('${apiPrefix}`)
            .replaceAll("href = '/api/", `href = '${apiPrefix}`)
        : art.content;
      res.setHeader('Content-Type', art.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(content);
    } catch {
      res.status(404).send('Asset not found');
    }
  });

  app.post('/api/v400/runs/:id/control', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: `Vai trò "${role}" không có quyền điều khiển phiên chạy V4.0.` });
      return;
    }
    const action = String(req.body?.action || '') as 'pause' | 'resume' | 'cancel';
    if (!['pause', 'resume', 'cancel'].includes(action)) {
      res.status(400).json({ error: 'Hành động không hợp lệ (pause | resume | cancel).' });
      return;
    }
    const target = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!target) { res.status(404).json({ error: 'Không tìm thấy phiên chạy V4.0.' }); return; }
    await commitStorePatch(() => {
      const live = ensureFactoryV400State().runs.find((r) => r.id === target.id);
      if (live) controlV400Run(live, action, actor);
    });
    const updated = ensureFactoryV400State().runs.find((r) => r.id === target.id)!;
    broadcastV400Event('run:updated', { runId: updated.id, status: updated.status, progressPct: updated.progressPct });
    res.json({ schemaVersion: V400_VERSION, run: updated });
  });

  app.post('/api/v400/runs/:id/approve', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { actor, role } = getActor(req);
    if (role !== 'owner') {
      res.status(403).json({ error: 'Chỉ Owner (TIM) mới được phê duyệt cổng bàn giao V4.0.' });
      return;
    }
    const target = ensureFactoryV400State().runs.find((r) => r.id === String(req.params.id || ''));
    if (!target) { res.status(404).json({ error: 'Không tìm thấy phiên chạy V4.0.' }); return; }
    if (target.ideaFidelityGate && target.ideaFidelityGate.status !== 'IDEA_MATCHED') {
      res.status(422).json({
        error: `Không thể phê duyệt khi Idea Fidelity Gate chưa đạt IDEA_MATCHED (hiện tại: ${target.ideaFidelityGate.status}).`,
        ideaFidelityGate: target.ideaFidelityGate,
      });
      return;
    }
    await commitStorePatch(() => {
      const live = ensureFactoryV400State().runs.find((r) => r.id === target.id);
      if (live) {
        approveV400OwnerGate(live, actor);
        appendAudit(store, {
          actor,
          role,
          action: 'factory_v400.owner_approve',
          resourceType: 'project',
          resourceId: live.id,
          resourceName: live.spec.productName,
          detail: `status=${live.status}, fidelity=${live.ideaFidelityGate?.status || 'n/a'}`,
          severity: 'info',
        });
      }
    });
    const updated = ensureFactoryV400State().runs.find((r) => r.id === target.id)!;
    broadcastV400Event('run:updated', { runId: updated.id, status: updated.status, progressPct: updated.progressPct });
    res.json({ schemaVersion: V400_VERSION, engineVersion: V401_ENGINE_VERSION, run: updated });
  });

  // V4.0.1 Durable External Worker API (GitHub Actions / external free worker)
  const authorizeV400Worker = (req: Request): { ok: boolean; actor: string } => {
    const workerToken = process.env.TTH_WORKER_TOKEN?.trim();
    const authHeader = String(req.headers.authorization || '');
    if (workerToken && authHeader.startsWith('Bearer ')) {
      const provided = authHeader.slice(7).trim();
      const a = Buffer.from(provided);
      const b = Buffer.from(workerToken);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return { ok: true, actor: 'external-worker-token' };
      }
    }
    const { actor, role } = getActor(req);
    if (role === 'owner' || role === 'administrator' || role === 'operator') {
      return { ok: true, actor };
    }
    return { ok: false, actor: 'unauthorized' };
  };

  app.post('/api/v400/worker/claim', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const workerId = String(req.body?.workerId || 'gha-worker').slice(0, 80);
    const leaseMs = Math.min(300_000, Math.max(15_000, Number(req.body?.leaseMs) || 120_000));
    const nowMs = Date.now();
    let claimed: import('./src/types.ts').V400RunRecord | null = null;
    await commitStorePatch(() => {
      const st = ensureFactoryV400State();
      if (st.totalTokensUsed >= st.globalTokenBudget) return;
      const candidate = st.runs.find((r) => {
        if (r.status === 'cancelled') return false;
        if (r.status === 'queued') return true;
        if (r.status === 'running' && r.workerLease && Date.parse(r.workerLease.leaseExpiresAt) <= nowMs) return true;
        return false;
      });
      if (!candidate) return;
      candidate.status = 'running';
      candidate.workerLease = {
        workerId,
        heartbeatAt: new Date(nowMs).toISOString(),
        leaseExpiresAt: new Date(nowMs + leaseMs).toISOString(),
        attempt: (candidate.workerLease?.attempt || 0) + 1,
        maxAttempts: candidate.workerLease?.maxAttempts || 3,
        lastCheckpointId: candidate.checkpoints[candidate.checkpoints.length - 1]?.id || null,
      };
      candidate.updatedAt = new Date(nowMs).toISOString();
      claimed = candidate;
    });
    res.json({ schemaVersion: V400_VERSION, engineVersion: V401_ENGINE_VERSION, job: claimed });
  });

  app.post('/api/v400/worker/heartbeat', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const runId = String(req.body?.runId || '');
    const workerId = String(req.body?.workerId || '');
    let found = false;
    let cancelled = false;
    await commitStorePatch(() => {
      const run = ensureFactoryV400State().runs.find((r) => r.id === runId);
      if (!run) return;
      found = true;
      if (run.status === 'cancelled') { cancelled = true; return; }
      const nowIso = new Date().toISOString();
      run.workerLease = {
        workerId: workerId || run.workerLease?.workerId || 'gha-worker',
        heartbeatAt: nowIso,
        leaseExpiresAt: new Date(Date.now() + 120_000).toISOString(),
        attempt: run.workerLease?.attempt || 1,
        maxAttempts: run.workerLease?.maxAttempts || 3,
        lastCheckpointId: run.workerLease?.lastCheckpointId || null,
      };
      run.updatedAt = nowIso;
    });
    if (!found) { res.status(404).json({ error: 'RUN_NOT_FOUND' }); return; }
    res.json({ ok: true, cancelled });
  });

  app.post('/api/v400/worker/complete', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const runId = String(req.body?.runId || '');
    const outcome = String(req.body?.status || 'completed');
    const artifactDigest = req.body?.artifactDigest;
    // PR #7 / V4.1 safeguard: refuse completion claims carrying synthetic or missing SHA-256 digest
    if (outcome !== 'failed' && !isValidRealDigest(artifactDigest)) {
      res.status(422).json({ error: 'INVALID_OR_SYNTHETIC_ARTIFACT_DIGEST' });
      return;
    }
    let updated: import('./src/types.ts').V400RunRecord | null = null;
    await commitStorePatch(() => {
      const run = ensureFactoryV400State().runs.find((r) => r.id === runId);
      if (!run || run.status === 'cancelled') return;
      const nowIso = new Date().toISOString();
      run.workerLease = null;
      run.artifactBundleDigest = outcome === 'failed' ? run.artifactBundleDigest : String(artifactDigest).toLowerCase();
      run.status = outcome === 'failed' ? 'failed' : (run.blockersVi.length > 0 ? 'completed_with_blockers' : 'waiting_owner_approval');
      run.updatedAt = nowIso;
      run.checkpoints.push({ id: `cp-worker-${Date.now().toString(36)}`, at: nowIso, completedNodes: run.dagNodes.length, reason: `Worker hoàn tất (${outcome})` });
      updated = run;
    });
    if (!updated) { res.status(404).json({ error: 'RUN_NOT_FOUND_OR_CANCELLED' }); return; }
    res.json({ ok: true, run: updated });
  });

  // =========================================================================
  // V4.1.0: PERSISTENT AUTONOMOUS WORKER QUEUE & REAL EXECUTION CONTRACT
  // =========================================================================
  app.get('/api/v410/worker/status', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const st = ensureFactoryV400State();
    const queue = ensureV410WorkerQueue(st);
    res.json({
      schemaVersion: V400_VERSION,
      engineVersion: V410_ENGINE_VERSION,
      globalTokenBudget: st.globalTokenBudget,
      totalTokensUsed: st.totalTokensUsed,
      queue,
    });
  });

  app.post('/api/v410/worker/enqueue', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const slot = req.body?.customerZeroSlot ? String(req.body.customerZeroSlot) as import('./src/types.ts').V400CustomerZeroSlot : null;
    const presetIdea = slot && slot in V400_CUSTOMER_ZERO_IDEAS ? V400_CUSTOMER_ZERO_IDEAS[slot].idea : '';
    const idea = String(req.body?.idea || presetIdea || '').trim();
    if (idea.length < 4) { res.status(400).json({ error: 'IDEA_TOO_SHORT' }); return; }
    let result: ReturnType<typeof enqueueV410Job> | null = null;
    await commitStorePatch(() => {
      result = enqueueV410Job(ensureFactoryV400State(), {
        idea,
        productNameOverride: req.body?.productNameOverride || null,
        industryId: req.body?.industryId || null,
        customerZeroSlot: slot,
        useAi: req.body?.useAi === true,
        confirmFallback: req.body?.confirmFallback === true,
        maxAttempts: req.body?.maxAttempts,
        maxTokenBudget: req.body?.maxTokenBudget,
        maxCostUsd: req.body?.maxCostUsd,
        forceNew: req.body?.forceNew === true,
        createdBy: auth.actor,
      });
    });
    res.status(result!.deduplicated ? 200 : 201).json({ engineVersion: V410_ENGINE_VERSION, ...result! });
  });

  app.post('/api/v410/worker/claim', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const workerId = String(req.body?.workerId || 'v410-worker').slice(0, 80);
    const leaseMs = Number(req.body?.leaseMs) || 120_000;
    let claimed: ReturnType<typeof claimV410Job> | null = null;
    await commitStorePatch(() => {
      claimed = claimV410Job(ensureFactoryV400State(), { workerId, leaseMs });
    });
    res.json({ engineVersion: V410_ENGINE_VERSION, ...claimed! });
  });

  app.post('/api/v410/worker/heartbeat', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    let hb: ReturnType<typeof heartbeatV410Job> | null = null;
    await commitStorePatch(() => {
      hb = heartbeatV410Job(ensureFactoryV400State(), {
        jobId: String(req.body?.jobId || ''),
        workerId: String(req.body?.workerId || ''),
        leaseMs: Number(req.body?.leaseMs) || 120_000,
        checkpointId: req.body?.checkpointId || null,
        tokensUsedDelta: Number(req.body?.tokensUsedDelta) || 0,
      });
    });
    if (!hb!.ok) { res.status(hb!.error === 'JOB_NOT_FOUND' ? 404 : 409).json(hb!); return; }
    res.json(hb!);
  });

  app.post('/api/v410/worker/complete', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    let done: ReturnType<typeof completeV410Job> | null = null;
    await commitStorePatch(() => {
      done = completeV410Job(ensureFactoryV400State(), {
        jobId: String(req.body?.jobId || ''),
        workerId: String(req.body?.workerId || ''),
        runId: req.body?.runId || null,
        artifactDigest: String(req.body?.artifactDigest || ''),
        evidence: req.body?.evidence,
      });
    });
    if (!done!.ok) {
      const code = done!.error === 'JOB_NOT_FOUND' ? 404 : 422;
      res.status(code).json(done!);
      return;
    }
    res.json(done!);
  });

  app.post('/api/v410/worker/fail', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    let failed: ReturnType<typeof failV410Job> | null = null;
    await commitStorePatch(() => {
      failed = failV410Job(ensureFactoryV400State(), {
        jobId: String(req.body?.jobId || ''),
        workerId: String(req.body?.workerId || ''),
        error: String(req.body?.error || 'WORKER_ERROR'),
        retryable: req.body?.retryable !== false,
      });
    });
    if (!failed!.ok) { res.status(404).json(failed!); return; }
    res.json(failed!);
  });

  app.post('/api/v410/worker/recover', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    let rec: ReturnType<typeof reclaimExpiredV410Leases> | null = null;
    await commitStorePatch(() => {
      rec = reclaimExpiredV410Leases(ensureFactoryV400State());
    });
    res.json({ ok: true, ...rec! });
  });

  app.post('/api/v410/worker/control', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const action = String(req.body?.action || '') as 'pause' | 'resume' | 'cancel';
    if (!['pause', 'resume', 'cancel'].includes(action)) { res.status(400).json({ error: 'INVALID_ACTION' }); return; }
    let ctrl: ReturnType<typeof controlV410Job> | null = null;
    await commitStorePatch(() => {
      ctrl = controlV410Job(ensureFactoryV400State(), String(req.body?.jobId || ''), action);
    });
    if (!ctrl!.ok) { res.status(409).json(ctrl!); return; }
    res.json(ctrl!);
  });

  // Real trusted worker execution endpoint: claims next queued job, runs real
  // 18-agent DAG + node --check + node --test + security scan + SHA-256 digest!
  app.post('/api/v410/worker/execute-next', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const auth = authorizeV400Worker(req);
    if (!auth.ok) { res.status(401).json({ error: 'WORKER_UNAUTHORIZED' }); return; }
    const workerId = String(req.body?.workerId || 'tth-v410-real-executor').slice(0, 80);
    let claimed: ReturnType<typeof claimV410Job> | null = null;
    await commitStorePatch(() => {
      claimed = claimV410Job(ensureFactoryV400State(), { workerId, leaseMs: 180_000 });
    });
    if (!claimed!.job) {
      res.json({ executed: false, budgetBlocked: claimed!.budgetBlocked, recoveredIds: claimed!.recoveredIds, job: null, run: null });
      return;
    }
    const job = claimed!.job;
    try {
      const run = await executeV400DagRun({
        idea: job.idea,
        customerZeroSlot: job.customerZeroSlot,
        explicitIndustryId: job.industryId,
        productNameOverride: job.productNameOverride,
        useAi: job.useAi,
        confirmFallback: job.confirmFallback,
        actor: workerId,
        env: process.env,
      });
      const { digest, evidence } = buildEvidenceFromRun(run, workerId);
      let completed: ReturnType<typeof completeV410Job> | null = null;
      await commitStorePatch(() => {
        const st = ensureFactoryV400State();
        st.runs.unshift(run);
        if (st.runs.length > 40) st.runs = st.runs.slice(0, 40);
        st.totalRunsCompleted += 1;
        st.durableRegistryCount = st.runs.reduce((acc, r) => acc + r.artifacts.length, 0);
        st.improvements.unshift(...createV400ImprovementProposals(run));
        if (st.improvements.length > 100) st.improvements = st.improvements.slice(0, 100);
        completed = completeV410Job(st, {
          jobId: job.id,
          workerId,
          runId: run.id,
          artifactDigest: digest,
          evidence,
        });
      });
      if (!completed!.ok) {
        await commitStorePatch(() => {
          failV410Job(ensureFactoryV400State(), { jobId: job.id, workerId, error: completed!.error || 'EVIDENCE_REJECTED', retryable: false });
        });
        res.status(422).json({ executed: true, ok: false, error: completed!.error, run });
        return;
      }
      broadcastV400Event('run:updated', { runId: run.id, status: run.status, progressPct: run.progressPct });
      res.json({ executed: true, ok: true, job: completed!.job, run, artifactDigest: digest });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'EXECUTION_FAILED';
      await commitStorePatch(() => {
        failV410Job(ensureFactoryV400State(), { jobId: job.id, workerId, error: msg, retryable: msg !== 'AI_FALLBACK_CONFIRMATION_REQUIRED' });
      });
      res.status(msg === 'AI_FALLBACK_CONFIRMATION_REQUIRED' ? 422 : 500).json({ executed: true, ok: false, error: msg });
    }
  });

  app.post('/api/v400/setup/check-env', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: 'Không có quyền kiểm tra biến môi trường.' });
      return;
    }
    const names = Array.isArray(req.body?.names) ? req.body.names : undefined;
    res.json({ schemaVersion: V400_VERSION, ...validateV400EnvNamesOnly(process.env, names) });
  });

  app.post('/api/v400/portfolio/prepare-report', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: 'Không có quyền tạo bản chụp báo cáo danh mục.' });
      return;
    }
    const slot = String(req.body?.slotTimeVn || '08:30') as '08:30' | '13:30' | '21:00';
    if (!['08:30', '13:30', '21:00'].includes(slot)) {
      res.status(400).json({ error: 'Khung giờ không hợp lệ (08:30 | 13:30 | 21:00).' });
      return;
    }
    let prepared: import('./src/types.ts').V400PortfolioReportSlot | null = null;
    await commitStorePatch(() => {
      prepared = prepareV400PortfolioReportSlot(ensureFactoryV400State(), store, slot);
    });
    res.json({ schemaVersion: V400_VERSION, slot: prepared, reportSlotsVn: ensureFactoryV400State().reportSlotsVn });
  });

  app.post('/api/v400/improvements/:id/status', async (req: Request, res: Response) => {
    await syncStoreForRead();
    const { role } = getActor(req);
    if (role !== 'owner' && role !== 'administrator' && role !== 'operator') {
      res.status(403).json({ error: 'Không có quyền cập nhật đề xuất cải tiến.' });
      return;
    }
    const nextStatus = String(req.body?.status || '') as 'approved' | 'applied_sandbox' | 'dismissed';
    if (!['approved', 'applied_sandbox', 'dismissed'].includes(nextStatus)) {
      res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
      return;
    }
    const imp = ensureFactoryV400State().improvements.find((i) => i.id === String(req.params.id || ''));
    if (!imp) { res.status(404).json({ error: 'Không tìm thấy đề xuất cải tiến.' }); return; }
    await commitStorePatch(() => {
      const live = ensureFactoryV400State().improvements.find((i) => i.id === imp.id);
      if (live) live.status = nextStatus;
    });
    res.json({ schemaVersion: V400_VERSION, improvement: ensureFactoryV400State().improvements.find((i) => i.id === imp.id) });
  });

  // Unknown /api/* routes ALWAYS return JSON 404 (never index.html)
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      error: 'API endpoint not found',
      path: req.originalUrl,
      method: req.method,
    });
  });

  // Safe JSON error handler (never leaks stack traces in responses)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error(`[api-error] ${req.method} ${req.originalUrl}:`, err instanceof Error ? err.message : err);
    if (res.headersSent) return;
    res.status(500).json({
      error: 'Lỗi máy chủ nội bộ. Vui lòng thử lại sau.',
      path: req.originalUrl,
    });
  });

  return app;
}

const app = createApp();
export default app;

async function startLocalServer() {
  if (isVercelRuntime()) {
    return;
  }

  // Mount Vite dev middleware in local development or serve dist/ in standalone Node prod.
  if (process.env.NODE_ENV !== 'production') {
    const viteReady = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      })
    );
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      viteReady
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
    // Ensure startup failure is surfaced instead of an unhandled rejection
    viteReady.catch((err) => {
      console.error('Fatal Vite middleware startup error:', err);
      process.exit(1);
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const info = defaultStorageAdapter.getRuntimeInfo();
    console.log(`TIM TECH HUB V${SCHEMA_VERSION} running at http://localhost:${PORT} [${info.persistenceMode}]`);
  });
}

const isDirectRun =
  !isVercelRuntime() &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  startLocalServer().catch((err) => {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  });
}
