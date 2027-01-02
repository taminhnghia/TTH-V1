export type Lang = 'vi' | 'en';

export type ThemeMode = 'light' | 'dark';

export type RoleId = 'owner' | 'administrator' | 'developer' | 'operator' | 'viewer' | 'ai_agent';

export type LifecycleStatus =
  | 'IDEA'
  | 'PLANNING'
  | 'DEVELOPMENT'
  | 'EXPERIENCE'
  | 'INTEGRATION'
  | 'TESTING'
  | 'PRODUCTION'
  | 'GROWTH'
  | 'MAINTENANCE'
  | 'PAUSED'
  | 'ARCHIVED'
  | 'NEEDS_REVIEW';

export type ReadinessStage =
  | 'unconfigured'
  | 'configured'
  | 'connected'
  | 'tested'
  | 'accepted';

export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export type ServiceConnectionStatus =
  | 'not_connected'
  | 'manual_only'
  | 'configured'
  | 'connected'
  | 'error';

export type EnvironmentTier = 'development' | 'experience' | 'staging' | 'production';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'rolled_back';

export type RelationshipType =
  | 'parent_child'
  | 'shared_service'
  | 'dependency'
  | 'integration';

export interface LifecycleHistoryEntry {
  from: LifecycleStatus | null;
  to: LifecycleStatus;
  at: string;
  by: string;
  note: string;
}

export interface CustomField {
  key: string;
  label: string;
  value: string;
}

export interface ReadinessItem {
  id: string;
  category:
    | 'source_code'
    | 'build'
    | 'database'
    | 'auth'
    | 'payment'
    | 'email'
    | 'domain'
    | 'security'
    | 'backup'
    | 'monitoring'
    | 'business';
  label: string;
  labelEn: string;
  stage: ReadinessStage;
  note: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string;
  descriptionEn: string;
  category: string;
  industry: string;
  businessModel: string;
  owner: string;
  team: string[];
  repository: string; // empty if not connected
  domain: string; // empty if not linked
  deploymentUrl: string; // empty if not deployed
  techStack: string[];
  environments: EnvironmentTier[];
  services: string[]; // service IDs
  dependencies: string[]; // project IDs
  version: string;
  status: LifecycleStatus;
  previousStatus?: LifecycleStatus;
  priority: PriorityLevel;
  progress: number; // 0-100
  budgetUsd: number;
  operatingCostUsd: number;
  tags: string[];
  favorite: boolean;
  templateId: string;
  docsCount: number;
  promptsCount: number;
  customFields: CustomField[];
  lifecycleHistory: LifecycleHistoryEntry[];
  readiness: ReadinessItem[];
  isDeleted: boolean;
  deletedAt: string | null;
  approvalRequiredForProd: boolean;
  classification?: ProjectClassification;
  groupId?: string;
  resources?: ProjectResourceConfig;
  createdAt: string;
  updatedAt: string;
}

export type ProjectResourceLinkState =
  | 'unlinked'
  | 'linked_unverified'
  | 'verified'
  | 'error'
  | 'ambiguous';

export interface ProjectGithubResource {
  repoFullName: string;
  branch: string;
  defaultBranch?: string | null;
  repositoryId?: string | null;
  githubRepoId?: number | null;
  status: ProjectResourceLinkState;
  verifiedAt: string | null;
  latestCommitSha?: string | null;
  ciStatus?: 'success' | 'failure' | 'pending' | 'unknown' | null;
  sourceVersion?: string | null;
  verifiedStack?: string[];
  lastSyncedAt?: string | null;
  lastError?: string | null;
  source: 'manual' | 'github_api' | 'owner_confirmed' | 'vercel_reverse_lookup';
}

export interface ProjectVercelResource {
  projectName: string;
  vercelProjectId?: string | null;
  teamId?: string | null;
  teamSlug?: string | null;
  productionUrl: string;
  domain: string;
  status: ProjectResourceLinkState;
  verifiedAt: string | null;
  deploymentVersion?: string | null;
  commitSha?: string | null;
  lastDeploymentStatus?: 'ready' | 'building' | 'error' | 'unknown' | null;
  lastSyncedAt?: string | null;
  lastError?: string | null;
  diagnosis?: 'ok' | 'not_found_across_accessible_teams' | 'scope_restricted' | 'invalid_token' | 'team_mismatch' | 'unknown' | null;
  source: 'manual' | 'vercel_api' | 'owner_confirmed';
}

export interface ProjectSupabaseResource {
  projectRef: string;
  url?: string | null;
  status: ProjectResourceLinkState;
  verifiedAt: string | null;
  lastError?: string | null;
  source: 'manual' | 'supabase_api' | 'owner_confirmed';
}

export type ProjectAiMode =
  | 'not_required'
  | 'project_own'
  | 'shared_tim_gateway'
  | 'detected_in_source'
  | 'runtime_verified';

export interface ProjectGeminiResource {
  provider: 'gemini' | 'openai' | 'anthropic' | 'none' | 'unknown';
  mode?: ProjectAiMode;
  model: string;
  status: ProjectResourceLinkState;
  verifiedAt: string | null;
  latencyMs?: number | null;
  detectedInSource?: boolean;
  runtimeVerified?: boolean;
  sharedPolicyApproved?: boolean;
  lastError?: string | null;
  source: 'server_env' | 'manual' | 'owner_confirmed' | 'repo_detected';
}

export type DatabaseProviderKind =
  | 'supabase_postgres'
  | 'neon_postgres'
  | 'firebase_firestore'
  | 'firebase_rtdb'
  | 'postgres'
  | 'mysql'
  | 'sqlite'
  | 'mongodb'
  | 'redis'
  | 'external'
  | 'other'
  | 'local_persistence'
  | 'none'
  | 'unknown';

export type DatabaseResourceStatus =
  | 'DETECTED'
  | 'DETECTED_IN_SOURCE'
  | 'CONFIGURED'
  | 'LINKED'
  | 'ACCESSIBLE'
  | 'VERIFIED'
  | 'RUNTIME_VERIFIED'
  | 'NOT_REQUIRED'
  | 'UNKNOWN'
  | 'NEEDS_AUTHORIZATION';

export interface ProjectDatabaseResource {
  provider: DatabaseProviderKind;
  status: DatabaseResourceStatus;
  gcpProjectId?: string | null;
  firebaseAppId?: string | null;
  firestoreDatabaseId?: string | null;
  supabaseProjectRef?: string | null;
  neonProjectId?: string | null;
  neonBranchName?: string | null;
  neonDatabaseName?: string | null;
  neonRegion?: string | null;
  role?: 'primary' | 'secondary' | 'lab' | 'unknown';
  authMode?: 'client_sdk' | 'admin_sdk' | 'workload_identity_oidc' | 'server_env' | 'none' | 'unknown';
  detectedFrom?: string[];
  note?: string | null;
  verifiedAt?: string | null;
  lastError?: string | null;
}

export interface ProjectVersionStatus {
  profileVersion: string;
  sourceVersion: string | null;
  deploymentVersion: string | null;
  mismatch: boolean;
  note: string | null;
  syncedAt?: string | null;
}

export interface ProjectRuntimeHealth {
  status: 'healthy' | 'degraded' | 'unreachable' | 'unknown';
  httpStatus?: number | null;
  latencyMs?: number | null;
  url?: string | null;
  checkedAt?: string | null;
  note?: string | null;
}

export type ProjectRegistryClass =
  | 'active'
  | 'consolidated'
  | 'historical'
  | 'no_source'
  | 'non_software';

export type PlatformPreference = 'unified' | 'pro_preserved' | 'standard';

export interface CanonicalProjectEntry {
  code: string;
  name: string;
  registryClass: ProjectRegistryClass;
  platformPreference: PlatformPreference;
  preservedVerified: boolean;
  candidateRepo: string | null;
  domainHint?: string | null;
  consolidatedInto?: string | null;
  sharedPlatformWith?: string | null;
  note: string;
}

export type VerificationDimensionStatus =
  | 'VERIFIED'
  | 'PARTIAL'
  | 'DETECTED'
  | 'CONFIGURED'
  | 'PENDING'
  | 'FAILED'
  | 'NOT_REQUIRED'
  | 'NOT_APPLICABLE'
  | 'UNKNOWN';

export interface VerificationDimensionDetail {
  status: VerificationDimensionStatus;
  note: string;
  verifiedAt?: string | null;
  // V3.5.3 structured evidence metadata
  evidence?: string | null;
  checkedAt?: string | null;
  source?: string | null;
  latencyMs?: number | null;
  unverifiedReason?: string | null;
  nextAction?: string | null;
}

export interface ProjectVerificationMatrix {
  repository: VerificationDimensionDetail;
  deployment: VerificationDimensionDetail;
  runtime: VerificationDimensionDetail;
  database: VerificationDimensionDetail;
  authentication: VerificationDimensionDetail;
  ci: VerificationDimensionDetail;
  commercialReadiness: VerificationDimensionDetail;
  overallHonestSummary: string;
  verifiedDimensionCount: number;
  totalDimensions: 7;
  evaluatedAt: string;
  inheritedFrom?: string | null;
  inheritedFromRepo?: string | null;
}

export interface PaymentProviderDetection {
  provider: 'payos' | 'none' | 'unknown';
  status: 'DETECTED_IN_SOURCE' | 'CONFIGURED' | 'NOT_REQUIRED' | 'UNKNOWN';
  detectedFrom: string[];
  envKeysFound: string[];
  livePaymentsEnabled: false;
  note: string;
}

export interface MappingResourceSnapshot {
  repository: string;
  branch: string;
  vercelProjectName: string;
  vercelProjectId: string | null;
  vercelTeamId: string | null;
  productionUrl: string;
  domain: string;
  githubStatus: ProjectResourceLinkState;
  vercelStatus: ProjectResourceLinkState;
}

export interface MappingChangeLogEntry {
  id: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  action:
    | 'batch_apply'
    | 'discover_apply'
    | 'manual_link'
    | 'bulk_confirm_candidate'
    | 'vercel_reverse_lookup'
    | 'vercel_project_confirm'
    | 'shared_platform_confirm'
    | 'owner_decision_confirm'
    | 'owner_decision_defer'
    | 'owner_decision_no_source'
    | 'owner_decision_reopen'
    | 'rollback';
  actor: string;
  reason: string;
  before: MappingResourceSnapshot;
  after: MappingResourceSnapshot;
  at: string;
  rolledBackAt?: string | null;
  rolledBackBy?: string | null;
  rollbackOfId?: string | null;
}

export type OwnerDecisionKind =
  | 'pending'
  | 'confirmed'
  | 'deferred'
  | 'no_source'
  | 'shared_platform';

export interface DiscoveredRepoCandidate {
  repoFullName: string;
  githubRepoId: number | null;
  defaultBranch?: string | null;
  url?: string | null;
  visibility?: 'public' | 'private' | 'unknown';
  vercelProjectId: string | null;
  vercelProjectName: string | null;
  teamId?: string | null;
  teamSlug?: string | null;
  productionUrl?: string | null;
  source: 'vercel_git_link' | 'prod_deploy_source' | 'github_id_lookup' | 'github_inventory' | 'owner_confirmed';
  accessStatus: 'accessible' | 'cached' | 'not_found' | 'forbidden' | 'token_missing' | 'unverified';
  evidence: string;
  discoveredAt: string;
}

export interface ProjectResourceConfig {
  github: ProjectGithubResource;
  vercel: ProjectVercelResource;
  supabase: ProjectSupabaseResource;
  gemini: ProjectGeminiResource;
  database?: ProjectDatabaseResource;
  payments?: PaymentProviderDetection;
  aiMode?: ProjectAiMode;
  versionStatus?: ProjectVersionStatus;
  runtimeHealth?: ProjectRuntimeHealth;
  verificationMatrix?: ProjectVerificationMatrix;
  registryClass?: ProjectRegistryClass;
  platformPreference?: PlatformPreference;
  sharedPlatformWith?: string | null;
  sharedPlatformConfirmed?: boolean;
  ownerDecision?: OwnerDecisionKind;
  ownerDecisionNote?: string | null;
  ownerDecisionAt?: string | null;
  ownerDecisionBy?: string | null;
  discoveredCandidate?: DiscoveredRepoCandidate | null;
  suggestedLifecycle?: LifecycleStatus | null;
  updatedAt: string;
  updatedBy: string;
}

export type SmartMappingBucket = 'verified' | 'suggested' | 'ambiguous' | 'unknown';

export interface SmartMappingOption {
  repositoryId: string;
  fullName: string;
  defaultBranch: string;
  confidence: number;
  reason: string;
}

export interface SmartMappingCandidate {
  projectId: string;
  projectCode: string;
  projectName: string;
  bucket: SmartMappingBucket;
  currentRepo: string;
  currentStatus: ProjectResourceLinkState;
  options: SmartMappingOption[];
  note: string;
}

export type ProjectClassification =
  | 'active_software'
  | 'business_project'
  | 'brand'
  | 'knowledge_system'
  | 'client_project'
  | 'research_project'
  | 'legacy_project'
  | 'archived_project'
  | 'repository_version'
  | 'shared_component'
  | 'needs_review';

export interface ProjectGroup {
  id: string;
  code: string;
  name: string;
  nameEn: string;
  description: string;
  createdAt: string;
}

export interface RepositoryRecord {
  id: string;
  githubRepoId: number | null;
  owner: string;
  name: string;
  fullName: string;
  url: string;
  defaultBranch: string;
  visibility: 'public' | 'private' | 'unknown';
  language: string;
  description: string;
  latestCommitSha: string;
  pushedAt: string | null;
  updatedAt: string;
  readmeSnippet: string;
  workflowsCount: number;
  buildStatus: 'success' | 'failure' | 'pending' | 'unknown';
  source: 'github_api' | 'manual_inventory';
  syncedAt: string;
}

export interface ProjectRepositoryLink {
  id: string;
  projectId: string;
  repositoryId: string;
  role: 'primary' | 'version' | 'companion' | 'shared_component' | 'needs_verification';
  confidence: number; // 0-100
  status: 'suggested' | 'verified' | 'rejected';
  reason: string;
  updatedBy: string;
  updatedAt: string;
}

export interface DeploymentRecord {
  id: string;
  projectId: string | null;
  vercelProjectId: string;
  vercelProjectName: string;
  repositoryFullName: string;
  deploymentUrl: string;
  environment: 'preview' | 'staging' | 'production';
  status: 'ready' | 'building' | 'error' | 'not_connected';
  envVarNames: string[]; // NAMES ONLY — never values
  deployedAt: string | null;
  source: 'vercel_api' | 'manual';
}

export interface DomainRecord {
  id: string;
  projectId: string | null;
  domain: string;
  environment: 'preview' | 'staging' | 'production';
  sslStatus: 'active' | 'pending' | 'unverified';
  verified: boolean;
  provider: string;
  updatedAt: string;
}

export interface ProjectServiceLink {
  id: string;
  projectId: string;
  serviceId: string;
  isolation: 'shared' | 'dedicated';
  status: 'unconfigured' | 'awaiting_auth' | 'awaiting_approval' | 'configured' | 'verified';
  envKeysRequired: string[];
  updatedAt: string;
}

export interface PortfolioAuditReport {
  id: string;
  projectId: string;
  auditedAt: string;
  auditedBy: string;
  modelUsed: string;
  evidenceSummary: string;
  currentVersion: string;
  implementedFeatures: string;
  missingFeatures: string;
  technicalIssues: string;
  uiUxStatus: string;
  databaseStatus: string;
  authStatus: string;
  paymentStatus: string;
  emailStatus: string;
  domainStatus: string;
  securityStatus: string;
  performanceStatus: string;
  productionReadiness: string;
  rawNotes: string;
}

export interface BatchDevelopmentPlan {
  id: string;
  title: string;
  projectIds: string[];
  maxConcurrency: number;
  budgetCapUsd: number;
  status: 'awaiting_approval' | 'approved_queued' | 'paused' | 'cancelled';
  items: Array<{
    projectId: string;
    projectCode: string;
    projectName: string;
    status: 'pending_approval' | 'queued' | 'paused';
    budgetUsd: number;
    note: string;
  }>;
  createdBy: string;
  createdAt: string;
}

export interface DiscoverySyncSummary {
  github: {
    owner: string;
    lastSyncedAt: string | null;
    scope: 'not_synced' | 'public_only' | 'authenticated';
    repoCount: number;
    added: number;
    updated: number;
    unchanged: number;
    lastMessage: string;
  };
  vercel: {
    lastSyncedAt: string | null;
    status: 'not_connected' | 'synced' | 'error';
    projectCount: number;
    lastMessage: string;
  };
}

export interface ProjectRelationship {
  id: string;
  sourceId: string;
  targetId: string;
  type: RelationshipType;
  label: string;
  sharedServiceId?: string;
  createdAt: string;
}

export type AdapterMethod = 'OAuth' | 'API' | 'MCP' | 'CLI' | 'Webhook';

export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  description: string;
  descriptionEn: string;
  connectionMethods: AdapterMethod[];
  status: ServiceConnectionStatus;
  pricingTier: 'free' | 'paid' | 'hybrid';
  monthlyLimitLabel: string;
  currentUsageLabel: string;
  usagePercent: number;
  monthlyCostUsd: number;
  docsUrl: string;
  manualGuide: string;
  manualGuideEn: string;
  apiCapable: boolean;
  lastTestedAt: string | null;
  lastTestResult: string | null;
  adapterCapabilities: string[];
}

export interface ProjectTemplate {
  id: string;
  name: string;
  nameEn: string;
  category: string;
  description: string;
  descriptionEn: string;
  recommendedServices: string[];
  recommendedStack: string[];
  envVariables: string[];
  checklist: string[];
  deploymentFlow: string;
}

export interface EnvVarEntry {
  id: string;
  projectId: string;
  key: string;
  environment: EnvironmentTier;
  scope: 'public' | 'server' | 'secret_ref';
  status: 'configured' | 'missing' | 'pending_rotation' | 'vault_referenced';
  vaultProvider: string;
  secretRef: string; // NEVER plaintext secret
  updatedAt: string;
  updatedBy: string;
}

export interface ApprovalRequest {
  id: string;
  title: string;
  projectId: string;
  serviceId?: string;
  actionType:
    | 'cost_change'
    | 'production_deploy'
    | 'destructive_data'
    | 'access_change'
    | 'payment_activation'
    | 'schema_migration';
  riskLevel: RiskLevel;
  status: ApprovalStatus;
  requestedBy: string;
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  changePlan: string[];
  rollbackPlan: string;
  simulated: boolean;
}

export interface AiTask {
  id: string;
  projectId: string | null;
  type:
    | 'repository_audit'
    | 'code_analysis'
    | 'prompt_generation'
    | 'configuration_planning'
    | 'testing_plan'
    | 'security_review'
    | 'deployment_verification'
    | 'production_readiness';
  title: string;
  prompt: string;
  tools: string[];
  permissionScope: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  result?: string;
  modelUsed?: string;
  createdBy: string;
  createdAt: string;
  completedAt?: string;
}

export type TestCategory =
  | 'api_health'
  | 'authentication'
  | 'database_connection'
  | 'storage'
  | 'payment_sandbox'
  | 'webhook'
  | 'email'
  | 'domain'
  | 'ssl'
  | 'frontend_routes'
  | 'security'
  | 'performance'
  | 'business_e2e';

export interface TestRun {
  id: string;
  projectId: string;
  category: TestCategory;
  name: string;
  status: 'passed' | 'warning' | 'failed' | 'not_run';
  durationMs: number;
  executedAt: string;
  simulated: boolean;
  summary: string;
  errorDetail?: string;
}

export interface PromptDoc {
  id: string;
  projectId: string | null;
  kind: 'super_mega_prompt' | 'ultra_prompt' | 'tech_doc' | 'setup_guide' | 'changelog';
  title: string;
  version: string;
  tags: string[];
  content: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SetupAcceptanceReport {
  id: string;
  projectId: string;
  serviceIds: string[];
  simulated: boolean;
  mode?: 'live_verified' | 'partial_verified' | 'simulated';
  checklistCompleted: number;
  checklistTotal: number;
  missingEnvCount: number;
  evidenceSummary?: string;
  summary: string;
  createdAt: string;
  createdBy: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: RoleId;
  action: string;
  resourceType: AuditResourceType;
  resourceId: string;
  resourceName: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  simulated?: boolean;
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  permissions: string[];
  canApproveProd: boolean;
  canDeletePermanently: boolean;
  canManageSecretsMeta: boolean;
  canRunAiOps: boolean;
  canMutateProjects: boolean;
}

export type AutomationLifecycleState =
  | 'not_connected'
  | 'awaiting_authentication'
  | 'awaiting_approval'
  | 'configuring'
  | 'configured'
  | 'testing'
  | 'verified'
  | 'failed'
  | 'manual_action_required';

export interface OwnerIdentityState {
  initialized: boolean;
  ownerName: string;
  adminEmail: string;
  roleTitle: 'Super Administrator';
  passcodeHash: string | null; // scrypt hash only — never plaintext
  passcodeSalt: string | null;
  emailVerified: boolean;
  smsOtpStatus: 'not_configured' | 'provider_required' | 'enabled';
  totpMfaStatus: 'not_enrolled' | 'awaiting_enrollment' | 'enabled';
  googleOAuthLinked: boolean;
  recoveryReady: boolean;
  initializedAt: string | null;
  lastEmailChangedAt: string | null;
}

export interface ServiceAccountProfile {
  id: string;
  serviceId: string;
  accountLabel: string;
  organization: string;
  accountEmail: string;
  environmentScope: EnvironmentTier;
  authMethod: AdapterMethod;
  status: AutomationLifecycleState;
  tokenExpiresAt: string | null;
  lastRotatedAt: string | null;
  lastCheckedAt: string | null;
  projectIds: string[];
  secretVaultRef: string;
  notes: string;
}

export interface AuthSessionEntry {
  id: string;
  deviceLabel: string;
  browser: string;
  locationApprox: string;
  ipMasked: string;
  startedAt: string;
  lastActiveAt: string;
  current: boolean;
  trusted: boolean;
  revoked: boolean;
}

export interface LoginHistoryEntry {
  id: string;
  at: string;
  email: string;
  method: 'owner_claim' | 'passcode' | 'google_oauth' | 'email_otp' | 'totp_mfa';
  deviceLabel: string;
  status: 'success' | 'blocked' | 'checkpoint_required';
  note: string;
}

export interface SecurityAlertEntry {
  id: string;
  at: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  acknowledged: boolean;
}

export interface HumanCheckpoint {
  id: string;
  projectId: string | null;
  serviceId: string;
  title: string;
  reason: 'login_required' | 'otp_phone' | 'google_authenticator' | 'owner_approval' | 'captcha_manual';
  status: 'awaiting_authentication' | 'awaiting_approval' | 'confirmed' | 'cancelled';
  officialProviderUrl: string;
  requestedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  note: string;
}

export interface CrossServiceSyncPipeline {
  id: string;
  name: string;
  sourceServiceId: string;
  targetServiceId: string;
  projectId: string;
  envKeysToSync: string[]; // names only — zero values
  currentConfigSummary: string;
  proposedConfigSummary: string;
  status: AutomationLifecycleState;
  lastSyncedAt: string | null;
  requiresApproval: boolean;
  simulated: boolean;
}

export interface BatchConfigJob {
  id: string;
  title: string;
  projectIds: string[];
  serviceIds: string[];
  idempotencyKey: string;
  status: AutomationLifecycleState;
  dryRunOnly: boolean;
  uniqueSecretPerProject: boolean;
  dependencyIssues: string[];
  stepsCompleted: number;
  stepsTotal: number;
  retryCount: number;
  createdAt: string;
  createdBy: string;
  summary: string;
  simulated: boolean;
}

export interface ServiceDiscoveryResult {
  id: string;
  projectId: string | null;
  sourceLabel: string;
  detectedServices: string[];
  requiredEnvKeys: string[];
  callbackHints: string[];
  webhookHints: string[];
  dbRequirements: string[];
  authRequirements: string[];
  securityNotes: string[];
  secretsRedacted: number;
  scannedAt: string;
}

export type AuditResourceType =
  | 'project'
  | 'service'
  | 'approval'
  | 'env_var'
  | 'ai_task'
  | 'test'
  | 'prompt'
  | 'wizard'
  | 'security'
  | 'system'
  | 'factory'
  | 'knowledge'
  | 'workflow'
  | 'release';

export interface FactoryBlueprint {
  id: string;
  requestText: string;
  title: string;
  code: string;
  summary: string;
  market: string;
  customers: string;
  competitors: string;
  businessModel: string;
  positioning: string;
  features: string[];
  businessArch: string;
  techArch: string;
  uiUxPlan: string;
  roadmap: string[];
  estimatedCostUsd: number;
  risks: string[];
  acceptanceCriteria: string[];
  recommendedServices: string[];
  recommendedStack: string[];
  status: 'draft' | 'awaiting_gate01' | 'approved' | 'promoted' | 'rejected';
  linkedProjectId: string | null;
  modelUsed: string;
  createdBy: string;
  createdAt: string;
  // SMP05 14-point dossier extensions
  modulesCatalog?: string[];
  masterDataSpec?: string[];
  databaseSchemaPlan?: string[];
  securityAnalysis?: string[];
  simulationFlag?: boolean;
  // V3.3.0 One Command 2.0 extensions
  mode?: OneCommandMode;
  targetProjectId?: string | null;
  intentSource?: 'explicit' | 'auto_detected';
  runId?: string | null;
  usageTokens?: number | null;
  elapsedMs?: number | null;
  contextSummary?: string;
  evidenceSummary?: { verified: number; inferred: number; unknown: number };
  potentialDuplicateProjectId?: string | null;
}

export type OneCommandMode =
  | 'new_project'
  | 'upgrade_project'
  | 'audit_project'
  | 'fix_project'
  | 'golive_project'
  | 'operate_project';

export type EvidenceConfidence = 'VERIFIED' | 'INFERRED' | 'UNKNOWN' | 'STALE';

export type OneCommandScope =
  | 'SINGLE_PROJECT'
  | 'SELECTED_PROJECTS'
  | 'ALL_ACTIVE_PROJECTS'
  | 'NEW_PROJECT';

export interface ContextFact {
  source: 'github' | 'vercel' | 'supabase' | 'gemini' | 'project360';
  label: string;
  value: string;
  confidence: EvidenceConfidence;
  checkedAt?: string | null;
  cacheAgeMs?: number | null;
  sourceRef?: string | null;
}

export interface NormalizedProjectContext {
  generatedAt: string;
  scope: 'project' | 'ecosystem';
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  cacheHit: boolean;
  cacheAgeMs?: number;
  forceRefreshed?: boolean;
  evidenceFreshness?: 'FRESH' | 'STALE' | 'UNKNOWN';
  branchHeadSha?: string | null;
  ciCommitSha?: string | null;
  vercelCommitSha?: string | null;
  shaAligned?: boolean | null;
  summaryLine: string;
  counts: { verified: number; inferred: number; unknown: number; stale?: number };
  facts: ContextFact[];
  compactPromptText: string;
}

export interface OneCommandStep {
  id: 'intent_detection' | 'context_collection' | 'ai_analysis' | 'blueprint_persist' | 'gate01_queue' | 'report_persist';
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  startedAt?: string | null;
  completedAt?: string | null;
  durationMs?: number | null;
  detail?: string;
}

export interface OneCommandRun {
  id: string;
  idempotencyKey: string | null;
  requestText: string;
  mode: OneCommandMode;
  scope?: OneCommandScope;
  selectedProjectIds?: string[];
  outputKind?: ModeOutputKind;
  requiresGate01?: boolean;
  intentSource: 'explicit' | 'auto_detected';
  targetProjectId: string | null;
  targetProjectCode: string | null;
  status: 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'duplicate_blocked';
  steps: OneCommandStep[];
  modelUsed: string | null;
  usageTokens: number | null;
  elapsedMs: number | null;
  cacheHitContext: boolean;
  cacheHitModelDiscovery?: boolean;
  blueprintId: string | null;
  gateId: string | null;
  contextCounts: { verified: number; inferred: number; unknown: number; stale?: number };
  errorCode: string | null;
  errorMessage: string | null;
  remediation: string | null;
  assignedAgents: string[];
  modeOutput?: ModeSpecificOutput | null;
  consolidatedReport?: ConsolidatedPortfolioAuditReport | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FactoryAgent {
  id: string;
  name: string;
  nameEn: string;
  specialty:
    | 'director'
    | 'research'
    | 'business'
    | 'architecture'
    | 'ui_ux'
    | 'prompt'
    | 'coding'
    | 'code_review'
    | 'testing'
    | 'security'
    | 'devops'
    | 'database'
    | 'service_config'
    | 'cost_control'
    | 'monitoring'
    | 'documentation'
    | 'release'
    | 'compliance';
  mission: string;
  permissionScope: string;
  inputs: string;
  outputs: string;
  status: 'idle' | 'ready' | 'running' | 'paused' | 'budget_stopped';
  enabled: boolean;
  budgetUsd: number;
  spentUsd: number;
  tokenUsage: number;
  lastTask: string;
  lastRunAt: string | null;
}

export type KnowledgeEntryKind =
  | 'requirements'
  | 'decision'
  | 'doc'
  | 'architecture'
  | 'prompt'
  | 'commit'
  | 'test_result'
  | 'error'
  | 'config'
  | 'acceptance';

export interface KnowledgeEntry {
  id: string;
  projectId: string | null;
  kind: KnowledgeEntryKind;
  title: string;
  content: string;
  source: 'manual_import' | 'system_record' | 'ai_generated';
  tags: string[];
  createdBy: string;
  createdAt: string;
}

export interface GeneratedPromptVersion {
  id: string;
  projectId: string | null;
  versionTag: string; // SMP01, SMP02, ...
  kind: 'super_mega_prompt' | 'ultra_prompt' | 'iteration_upgrade';
  title: string;
  goal: string;
  scope: string[];
  technicalRequirements: string[];
  acceptanceCriteria: string[];
  preservationConstraints: string[];
  content: string;
  approved: boolean;
  approvedBy?: string;
  approvedAt?: string;
  modelUsed: string;
  createdBy: string;
  createdAt: string;
}

export interface DevGatewayProvider {
  id: string;
  name: string;
  kind: 'llm_api' | 'studio_workspace' | 'coding_agent';
  status: 'server_configured' | 'not_connected' | 'manual_handoff';
  apiCapable: boolean;
  endpointNote: string;
  handoffGuide: string;
  lastCheckedAt: string | null;
  lastCheckMessage: string | null;
}

export type CostTelemetryStatus = 'NOT_AVAILABLE' | 'ESTIMATED' | 'ACTUAL';

export interface IterationRound {
  round: number;
  stageSummary: string;
  requirementsDiff: string;
  missingFeatures: string[];
  errorsFound: string[];
  securityNotes: string[];
  perfNotes: string[];
  upgradePrompt: string;
  costUsd: number | null;
  tokens: number | null;
  costStatus?: CostTelemetryStatus;
  at: string;
}

export interface IterationRun {
  id: string;
  projectId: string;
  title: string;
  status: 'ready' | 'running' | 'paused' | 'stopped_budget' | 'stopped_max_rounds' | 'stopped_acceptance' | 'awaiting_approval';
  currentRound: number;
  maxRounds: number;
  budgetCapUsd: number;
  spentUsd: number;
  stopReason: string;
  rounds: IterationRound[];
  simulated: boolean;
  updatedAt: string;
}

export type DurableWorkflowStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'checkpoint'
  | 'awaiting_verification'
  | 'verified'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type V3JobState =
  | 'WAITING'
  | 'RUNNING'
  | 'NEEDS_APPROVAL'
  | 'MANUAL_HANDOFF'
  | 'BLOCKED'
  | 'FAILED'
  | 'VERIFIED'
  | 'COMPLETED'
  | 'PAUSED'
  | 'CANCELLED';

export interface DurableWorkflow {
  id: string;
  projectId: string | null;
  title: string;
  pipeline: string[];
  currentStep: number;
  status: DurableWorkflowStatus;
  v3State?: V3JobState;
  revision?: number;
  revisionHash?: string;
  worker?: string;
  inputHash?: string;
  outputHash?: string;
  evidenceUrl?: string | null;
  checkpointNote: string;
  idempotencyKey: string;
  retryCount: number;
  maxRetries: number;
  timeoutSec: number;
  logs: Array<{ at: string; message: string }>;
  simulated: boolean;
  createdBy: string;
  updatedAt: string;
}

export type GateCode = 'GATE_01' | 'GATE_02' | 'GATE_03' | 'GATE_04';

export type GateDecisionStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'paused'
  | 'cancelled';

export interface ApprovalGateItem {
  id: string;
  gateCode: GateCode;
  projectId: string | null;
  blueprintId?: string | null;
  workflowId?: string | null;
  revision?: number;
  revisionHash?: string;
  immutableApproved?: boolean;
  title: string;
  scopeSummary: string;
  ownerOnly: boolean;
  status: GateDecisionStatus;
  checklist: string[];
  requestedBy: string;
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  decisionHistory?: ApprovalGateDecisionRecord[];
}

export interface ApprovalGateDecisionRecord {
  decision: GateDecisionStatus;
  decidedBy: string;
  role: RoleId;
  decidedAt: string;
  revisionHash?: string;
  note: string;
  evidenceUrl?: string | null;
}

export type DriveSourceKind = 'drive' | 'sheets' | 'onedrive' | 'local' | 'library';

export interface DriveRegistryEntry {
  id: string;
  code: string;
  name: string;
  projectId: string | null;
  sourceKind: DriveSourceKind;
  externalId: string;
  url: string;
  logicalFolders: string[];
  syncState: 'mapped_manual' | 'configuration_required' | 'verified';
  checksum?: string | null;
  lastSyncedAt?: string | null;
  notes: string;
  createdBy: string;
  updatedAt: string;
}

export type SociviPlatform = 'facebook' | 'youtube' | 'tiktok' | 'instagram';
export type SociviPackageStatus = 'HOLD' | 'DRY_RUN_READY' | 'EXPORTED' | 'PUBLISHED_VERIFIED';

export interface SociviMediaAsset {
  order: number;
  assetId: string;
  role: 'hero_1080x1350' | 'square_1080x1080' | 'video_mp4' | 'thumbnail';
  checksum: string;
  rightsNote: string;
}

export interface SociviPackage {
  id: string;
  projectCode: string;
  channelId: string;
  platform: SociviPlatform;
  contentCode: string;
  revision: number;
  captionVi: string;
  captionEn?: string;
  approvalStatus: 'pending' | 'approved' | 'hold';
  qcPassed: boolean;
  cipCompliant: boolean;
  media: SociviMediaAsset[];
  plannedSlotIct: string;
  status: SociviPackageStatus;
  idempotencyKey: string;
  postId: string | null;
  permalink: string | null;
  sourceNote: string;
  createdBy: string;
  updatedAt: string;
}

export interface CostBudgetRule {
  id: string;
  scopeType: 'project' | 'agent' | 'model' | 'workflow' | 'provider';
  scopeLabel: string;
  monthlyCapUsd: number;
  spentUsd: number;
  tokenCount: number;
  workerMinutes: number;
  autoStopEnabled: boolean;
  updatedAt: string;
}

export interface ReleaseRecord {
  id: string;
  projectId: string;
  version: string;
  environment: 'preview' | 'staging' | 'production';
  branch: string;
  readinessScore: number;
  rollbackPlan: string;
  monitoringChecks: string[];
  status: 'draft' | 'preview_ready' | 'awaiting_gate04' | 'approved_for_release' | 'rolled_back';
  simulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ImprovementProposal {
  id: string;
  projectId: string;
  title: string;
  category: 'bugfix' | 'security' | 'performance' | 'ux' | 'feature';
  riskLevel: RiskLevel;
  targetEnv: 'development' | 'production';
  summary: string;
  status: 'proposed' | 'approved_dev' | 'awaiting_prod_gate' | 'dismissed';
  createdAt: string;
}

export interface HubStore {
  projects: Project[];
  relationships: ProjectRelationship[];
  services: ServiceItem[];
  templates: ProjectTemplate[];
  envVars: EnvVarEntry[];
  approvals: ApprovalRequest[];
  aiTasks: AiTask[];
  testRuns: TestRun[];
  prompts: PromptDoc[];
  acceptanceReports: SetupAcceptanceReport[];
  auditLogs: AuditLogEntry[];
  roles: RoleDefinition[];
  ownerIdentity: OwnerIdentityState;
  serviceAccounts: ServiceAccountProfile[];
  sessions: AuthSessionEntry[];
  loginHistory: LoginHistoryEntry[];
  securityAlerts: SecurityAlertEntry[];
  checkpoints: HumanCheckpoint[];
  syncPipelines: CrossServiceSyncPipeline[];
  batchJobs: BatchConfigJob[];
  discoveries: ServiceDiscoveryResult[];
  // TH61-TH100 AI Software Factory collections
  factoryBlueprints: FactoryBlueprint[];
  factoryAgents: FactoryAgent[];
  knowledgeBase: KnowledgeEntry[];
  promptVersions: GeneratedPromptVersion[];
  devGateways: DevGatewayProvider[];
  iterationRuns: IterationRun[];
  durableWorkflows: DurableWorkflow[];
  approvalGates: ApprovalGateItem[];
  costBudgets: CostBudgetRule[];
  releases: ReleaseRecord[];
  improvements: ImprovementProposal[];
  // Master Project Portfolio (TIM001-TIM044 & Discovery)
  projectGroups: ProjectGroup[];
  repositories: RepositoryRecord[];
  projectRepositoryLinks: ProjectRepositoryLink[];
  deployments: DeploymentRecord[];
  domains: DomainRecord[];
  projectServices: ProjectServiceLink[];
  portfolioAudits: PortfolioAuditReport[];
  batchPlans: BatchDevelopmentPlan[];
  discoverySync: DiscoverySyncSummary;
  // SMP05 Persistent Operations (no longer in-memory only)
  driveRegistry: DriveRegistryEntry[];
  sociviPackages: SociviPackage[];
  automatedFixRuns: AutomatedFixRun[];
  factoryExecutionLogs: FactoryExecutionLog[];
  meta: {
    initializedAt: string;
    mode: 'experience_demo' | 'production';
    schemaVersion: string;
    storeVersion?: number;
    fixture?: boolean;
  };
  idempotencyRecords?: Record<string, DurableIdempotencyRecord>;
  adapterVerifications?: Record<string, PersistedAdapterVerification>;
  oneCommandRuns?: OneCommandRun[];
  // V3.4.0 TH61–TH75 optional backwards-compatible collections
  providerAccounts?: ProviderAccountConnection[];
  automationJobs?: AutomationJob[];
  automationCheckpoints?: AutomationCheckpoint[];
  verificationEvidence?: VerificationEvidenceRecord[];
  connectEvents?: ConnectEventRecord[];
  // V3.5.1 Mapping Change Log & Undo/Rollback
  mappingChangeLog?: MappingChangeLogEntry[];
  // V3.6.0 Autonomous Project Operations optional collections
  healthMonitorConfig?: HealthMonitorConfig;
  opsIncidents?: OpsIncident[];
  agentTaskLogs?: AgentRoleTaskEntry[];
  // V3.7.0 Autonomous Operations & AI Auto Repair
  repairIncidents?: RepairIncident[];
  repairJobs?: RepairJob[];
  agentCollabTasks?: AgentCollaborationTask[];
  automationSchedules?: AutomationScheduleConfig[];
  oneCommandHistory?: OneCommandRecord[];
  opsEventLogs?: OpsEventLogEntry[];
  // V3.8.0 One-Time Setup Engine & Mode-Specific Output Engine
  modeReports?: ModeSpecificOutput[];
  projectAuditReports?: Record<string, TechnicalAuditReport[]>;
  setupEnginePlans?: SetupEngineProjectPlan[];
  v38BatchJobs?: V38BatchAuditJob[];
  envImportHistory?: EnvImportAuditEntry[];
  // V3.8.1 Neon Live Integration (isolated secondary DB metadata & logs; zero secrets stored)
  neonState?: {
    lastSnapshot: NeonStatusSnapshot | null;
    logs: NeonLogEntry[];
  };
  // V3.8.2 / V3.8.3 Resource Cleanup & Cost Control (dry-run default, owner-approved, zero DB deletion)
  cleanupState?: {
    lastScan: CleanupScanReport | null;
    proposals: CleanupApprovalProposal[];
    logs: CleanupAuditLogEntry[];
    deepScanQueue?: DeepScanQueueState | null;
  };
  // V3.9.0 Autonomous AI Orchestrator, Real Execution Engine & Durable Job Queue
  orchestratorState?: OrchestratorState;
  // V3.9.1 Signature Premium Design Engine
  designStudioState?: DesignStudioState;
  // V3.9.2 Autonomous Software Factory — End-to-End 16-Stage Execution
  factoryV392State?: FactoryV392State;
  // V4.0 Real Autonomous Software Factory — Idea to Production
  factoryV400State?: FactoryV400State;
}

export interface PersistedAdapterVerification {
  id: string;
  state: 'CONNECTED' | 'ERROR' | 'DISCONNECTED';
  lastVerifiedAt: string;
  latencyMs?: number | null;
  model?: string | null;
  availableFlashModels?: string[];
  errorCode?: string | null;
  httpStatus?: number | null;
  lastError?: string | null;
  remediation?: string | null;
  source?: 'live_probe' | 'runtime_call';
}

export interface DurableIdempotencyRecord {
  fingerprint: string;
  status: number;
  body: unknown;
  version: number;
  createdAt: string;
  expiresAt: string;
}

export type FixErrorCategory =
  | 'TS_ERROR'
  | 'BUILD_FAILURE'
  | 'MISSING_DEPENDENCY'
  | 'PEER_DEP_CONFLICT'
  | 'ESLINT_ERROR'
  | 'API_ERROR'
  | 'DATABASE_ERROR'
  | 'AUTH_ERROR'
  | 'ENV_MISSING'
  | 'DEPLOY_FAILURE'
  | 'UI_DEFECT'
  | 'BUILD_TIMEOUT'
  | 'SECURITY_ALERT'
  | 'PERFORMANCE_DEGRADATION'
  | 'UNKNOWN';

export type HonestExecutionStatus =
  | 'SIMULATED'
  | 'CONFIGURED'
  | 'CONNECTED'
  | 'EXECUTED'
  | 'VERIFIED'
  | 'FAILED'
  | 'MANUAL_HANDOFF';

export interface AutomatedFixRun {
  id: string;
  projectId: string | null;
  branch: string;
  commitRef?: string | null;
  sourceLabel: string;
  logExcerpt: string;
  rootCause?: string | null;
  category: FixErrorCategory;
  severity: RiskLevel;
  resolutionMode?: 'automated_fix' | 'proposed_fix' | 'manual_handoff';
  matchedSignals: string[];
  remediationPlan: string[];
  suggestedCommand: string | null;
  status: HonestExecutionStatus;
  evidenceUrl: string | null;
  costUsd: number | null;
  tokens: number | null;
  costStatus: CostTelemetryStatus;
  createdBy: string;
  createdAt: string;
}

export interface FactoryExecutionLog {
  id: string;
  workflowId: string | null;
  projectId: string | null;
  actor: string;
  role: string;
  worker: string;
  model: string | null;
  action: string;
  status: HonestExecutionStatus;
  detail: string;
  evidenceUrl: string | null;
  at: string;
}

export type ModuleId =
  | 'overview'
  | 'portfolio'
  | 'drive_registry'
  | 'factory'
  | 'knowledge_base'
  | 'workflows'
  | 'release_center'
  | 'projects'
  | 'templates'
  | 'services'
  | 'wizard'
  | 'github'
  | 'vercel'
  | 'database'
  | 'payments'
  | 'env_vars'
  | 'ai_ops'
  | 'approvals'
  | 'costs'
  | 'ops_center'
  | 'socivi'
  | 'testing'
  | 'readiness'
  | 'docs'
  | 'security'
  | 'audit'
  | 'identity'
  | 'service_accounts'
  | 'auto_config'
  | 'modules_catalog';

export type ProjectViewMode = 'grid' | 'list' | 'kanban' | 'timeline' | 'ecosystem' | 'recycle';

// --- V3.4.0 TH61–TH75 Types ---

export type SmartMapping6Class =
  | 'EXACT_MATCH'
  | 'HIGH_CONFIDENCE'
  | 'AMBIGUOUS'
  | 'NO_MATCH'
  | 'VERIFIED'
  | 'CONFLICT';

export type VerificationLadderLevel =
  | 'credential_configured'
  | 'auth_verified'
  | 'resource_accessible'
  | 'project_linked'
  | 'config_verified'
  | 'operation_verified'
  | 'production_ready';

export interface ProviderAccountConnection {
  id: string;
  provider: string;
  displayName: string;
  workspace: string;
  team: string | null;
  scopes: string[];
  secretRef: string;
  authStatus: 'verified' | 'configured' | 'not_configured' | 'expired' | 'error';
  expiresAt: string | null;
  allowedProjectIds: string[];
  reusable: boolean;
  history: Array<{ at: string; event: string; note: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceAdapterContract {
  id: string;
  name: string;
  category: string;
  integrationMode: 'api_live' | 'contract_ready' | 'manual_handoff' | 'not_supported';
  capabilities: string[];
  authMethod: string;
  requiredScopes: string[];
  readOps: string[];
  writeOps: string[];
  supportsDiscovery: boolean;
  supportsConfig: boolean;
  healthCheckMode: string;
  rateLimitPolicy: string;
  costPolicy: 'zero_cost_default' | 'requires_approval' | 'unknown';
  humanCheckpoints: string[];
  manualNote: string | null;
}

export interface ProjectConfigDiffReport {
  projectId: string;
  projectCode: string;
  generatedAt: string;
  requiredKeys: Array<{
    key: string;
    scope: 'production' | 'preview' | 'both';
    service: string;
    present: boolean;
    secretRef: string;
  }>;
  missingKeys: string[];
  callbackUrls: string[];
  webhookUrls: string[];
  envExample: string;
  rollbackPlan: string;
}

export interface VerificationEvidenceRecord {
  id: string;
  projectId: string;
  provider: string;
  resourceId: string;
  operation: string;
  ok: boolean;
  level: VerificationLadderLevel;
  evidence: string;
  timestamp: string;
  latencyMs: number | null;
  errorCategory: string | null;
  scope: string;
}

export interface ConnectClientScope {
  clientId: string;
  tenantId: string;
  tokenHash?: string;
  tokenPlainForDev?: string;
  hmacSecret?: string;
  scopes: string[];
  allowedProjectIds?: string[];
}

export interface AutomationJobServiceStep {
  service: string;
  stage: string;
  status: 'pending' | 'running' | 'completed' | 'checkpoint' | 'failed' | 'skipped';
  message: string;
  checkpointId: string | null;
  retries: number;
  startedAt: string | null;
  finishedAt: string | null;
  latencyMs: number | null;
}

export type BatchStageId = 'DISCOVER' | 'MATCH' | 'LINK' | 'VERIFY' | 'SYNC' | 'REPORT';

export interface BatchStageResult {
  stage: BatchStageId;
  status: 'completed' | 'partial' | 'skipped' | 'waiting_owner' | 'failed';
  durationMs: number;
  source: string | null;
  evidence: string;
  error?: string | null;
}

export interface BatchExecutionMetrics {
  totalCount: number;
  processedCount: number;
  processingProgressPct: number; // Strictly processed / total (44/44 = 100%)
  eligibleCount: number;
  verificationRatePct: number; // Strictly verified / eligible
  verifiedCount: number;
  unverifiedLinkedCount: number;
  readyCount: number;
  notRequiredCount: number;
  checkpointCount: number;
  failedCount: number;
  elapsedMs: number;
  currentProjectCode?: string | null;
  currentService?: string | null;
}

export interface AutomationJob {
  id: string;
  type: 'one_click_setup' | 'batch_setup' | 'metadata_sync';
  projectId: string | null;
  projectCode: string | null;
  status: 'queued' | 'running' | 'completed' | 'partial_success' | 'waiting_checkpoint' | 'failed' | 'cancelled';
  stage: string;
  progressPct: number;
  dryRun: boolean;
  idempotencyKey: string | null;
  steps: AutomationJobServiceStep[];
  summary: string;
  error: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  processedCount?: number;
  verifiedCount?: number;
  readyCount?: number;
  checkpointCount?: number;
  failedCount?: number;
  // V3.5.3 separated metrics, chunked cursor, retry-failed & lock heartbeat
  executionMetrics?: BatchExecutionMetrics;
  stageResults?: BatchStageResult[];
  failedProjectIds?: string[];
  cancelledBy?: string | null;
  resumedCount?: number;
  lastHeartbeatAt?: string | null;
  checkpointData?: {
    remainingProjectIds?: string[];
    completedProjectIds?: string[];
    failedProjectIds?: string[];
    repoOverrides?: Record<string, string>;
    services?: string[];
    mode?: 'apply_safe' | 'verify_sync' | 'link_safe' | 'verify_and_sync' | 'auto_complete';
    lastBatchCursor?: number;
    totalTargetCount?: number;
  };
}

export interface AutomationCheckpoint {
  id: string;
  jobId: string | null;
  projectId: string;
  provider: string;
  reason: 'otp' | '2fa' | 'oauth_consent' | 'new_scope' | 'cost_approval' | 'payment' | 'delete_resource' | 'production_risk' | 'golive_approval';
  title: string;
  instructions: string;
  actionUrl: string | null;
  costEstimateUsd: number | null;
  status: 'waiting_owner' | 'approved' | 'rejected';
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

export interface ConnectEventRecord {
  id: string;
  eventType: string;
  sourceApp: string;
  tenantId: string;
  correlationId: string | null;
  idempotencyKey: string | null;
  payload: Record<string, unknown>;
  receivedAt: string;
}

export type GoLiveReadinessState =
  | 'NOT_READY'
  | 'READY_FOR_TESTING'
  | 'READY_FOR_APPROVAL'
  | 'APPROVED'
  | 'LIVE_VERIFIED'
  | 'DEGRADED'
  | 'UI_CHECK_PASSED'
  | 'CODE_READY'
  | 'CI_PASS'
  | 'DEPLOYED'
  | 'CONNECTIVITY_VERIFIED'
  | 'DATA_PERSISTENCE_VERIFIED'
  | 'PRODUCTION_READY';

export interface GoLiveReadinessReport {
  projectId: string;
  projectCode: string;
  state: GoLiveReadinessState;
  highestEvidenceTier?: GoLiveReadinessState;
  zeroCostStatus: 'ZERO_COST_SAFE' | 'APPROVAL_REQUIRED';
  costNote?: string;
  estimatedMonthlyCostUsd: number;
  passCount: number;
  totalCount: number;
  checks: Array<{
    id: string;
    label: string;
    status: 'pass' | 'warn' | 'fail' | 'unknown' | 'not_required';
    evidence: string;
  }>;
  evaluatedAt: string;
}

// --- V3.4.1 TH76–TH87 Types ---

export interface UniversalVercelTeam {
  id: string | null; // null = personal scope
  slug: string | null;
  name: string;
  scopeType: 'personal' | 'team';
  accessible: boolean;
  projectCount: number;
  error?: string | null;
}

export type VercelMatchRule =
  | 'owner_confirmed'
  | 'github_repo_id'
  | 'vercel_git_link'
  | 'prod_deploy_source'
  | 'commit_sha_branch'
  | 'domain_metadata'
  | 'name_hint'
  | 'none';

export interface UniversalVercelProjectEntry {
  id: string;
  name: string;
  teamId: string | null;
  teamSlug: string | null;
  scopeType: 'personal' | 'team';
  repoFullName: string | null;
  githubRepoId?: number | null;
  sourceRepoFullName?: string | null;
  productionBranch: string | null;
  productionUrl: string | null;
  domains: string[];
  latestDeploymentId: string | null;
  latestCommitSha: string | null;
  readyState: string | null;
}

export interface UniversalVercelDiscoveryReport {
  ok: boolean;
  tokenConfigured: boolean;
  tokenValid: boolean | null;
  userIdentity: string | null;
  configuredScope?: { teamId: string | null; teamSlug: string | null };
  teamsApiError?: string | null;
  teamsChecked: UniversalVercelTeam[];
  projects: UniversalVercelProjectEntry[];
  diagnosis: string;
  diagnosisCode: 'OK' | 'TOKEN_MISSING' | 'TOKEN_INVALID' | 'PARTIAL_ACCESS' | 'UNKNOWN';
  checkpointNeeded: boolean;
  checkpointReason: string | null;
  discoveredAt: string;
}

export interface RepositoryDiscoveryReport {
  projectId: string;
  projectCode: string;
  repoFullName: string;
  branch: string;
  defaultBranch?: string | null;
  githubRepoId?: number | null;
  sourceVersion: string | null;
  profileVersion: string;
  deploymentVersion: string | null;
  versionMismatch?: boolean;
  versionMismatchNote?: string | null;
  latestCommitSha: string | null;
  ciStatus?: 'success' | 'failure' | 'pending' | 'unknown';
  detectedStack: string[];
  databaseProviders: Array<{
    provider: DatabaseProviderKind;
    status: DatabaseResourceStatus;
    evidence: string;
    gcpProjectId?: string | null;
    firestoreDatabaseId?: string | null;
    firebaseAppId?: string | null;
    authMode?: ProjectDatabaseResource['authMode'];
  }>;
  aiProviders: Array<{
    provider: 'gemini' | 'openai' | 'anthropic' | 'openai_compatible' | 'none' | 'unknown';
    mode: ProjectAiMode;
    evidence: string;
  }>;
  paymentProviders?: PaymentProviderDetection[];
  envKeyNames: string[];
  configFilesDetected: string[];
  vercelMatch: {
    status: 'matched' | 'ambiguous' | 'not_found' | 'access_denied' | 'unknown';
    project: UniversalVercelProjectEntry | null;
    candidates: UniversalVercelProjectEntry[];
    reason: string;
    matchRule?: VercelMatchRule;
    confidence?: number;
    autoLinkSafe?: boolean;
  };
  proposedServices: string[];
  evidenceLevel: 'live_api' | 'local_workspace' | 'snapshot_only' | 'unknown';
  discoveredAt: string;
}

export type BatchResolutionStatus =
  | 'VERIFIED'
  | 'READY_FOR_ONE_CLICK'
  | 'NEEDS_OWNER_RESOLUTION'
  | 'NEEDS_AUTHORIZATION'
  | 'UNKNOWN'
  | 'NOT_REQUIRED'
  | 'BLOCKED'
  | 'FAILED'
  | 'PARTIAL_SUCCESS';

export interface BatchResolutionItem {
  projectId: string;
  projectCode: string;
  projectName: string;
  status: BatchResolutionStatus;
  confidence: number;
  currentRepo: string;
  candidateRepos: SmartMappingOption[];
  candidateVercel: Array<{
    id: string;
    name: string;
    teamId: string | null;
    teamSlug?: string | null;
    productionUrl: string | null;
    domains?: string[];
    latestDeploymentId?: string | null;
    latestCommitSha?: string | null;
    readyState?: string | null;
    githubRepoId?: number | null;
    repoFullName?: string | null;
  }>;
  vercelProjectName?: string | null;
  vercelMatchStatus?: string | null;
  vercelMatchRule?: VercelMatchRule | null;
  vercelAmbiguousReason?: string | null;
  databaseProvider: DatabaseProviderKind;
  databaseStatus: DatabaseResourceStatus;
  aiMode: ProjectAiMode;
  aiProvider?: string | null;
  sourceVersion?: string | null;
  profileVersion?: string;
  deploymentVersion?: string | null;
  versionMismatch?: boolean;
  ciStatus?: string | null;
  runtimeHealth?: string | null;
  lastVerifiedAt?: string | null;
  ownerCheckpointId?: string | null;
  executionStatus?: 'planned' | 'linked' | 'verified' | 'checkpoint' | 'failed' | 'skipped' | 'unchanged';
  domain: string;
  accessError: string | null;
  evidenceNote: string;
  missingRequired: string[];
  proposedChanges: string[];
  // V3.5.1 Canonical Registry & 7-Dimension Verification
  registryClass?: ProjectRegistryClass;
  platformPreference?: PlatformPreference;
  preservedVerified?: boolean;
  candidateRepo?: string | null;
  candidateNote?: string | null;
  paymentProvider?: PaymentProviderDetection['provider'];
  paymentStatus?: PaymentProviderDetection['status'];
  verificationMatrix?: ProjectVerificationMatrix;
  incompleteReason?: string | null;
  // V3.5.2 Active Projects First & One-Click Setup Final
  sharedPlatformWith?: string | null;
  sharedPlatformConfirmed?: boolean;
  vercelReverseLookupHint?: string | null;
  independentGithubAllowed?: boolean;
  forceFreshCiSupported?: boolean;
  // V3.5.3 6-Stage Execution Breakdown
  stageResults?: BatchStageResult[];
  activeService?: string | null;
  unverifiedLinked?: boolean;
  // V3.5.4 Smart Resolution & Owner Checkpoint Final
  ownerDecision?: OwnerDecisionKind;
  ownerDecisionNote?: string | null;
  ownerDecisionAt?: string | null;
  discoveredCandidate?: DiscoveredRepoCandidate | null;
  proposedAction?: string | null;
  blockerReason?: string | null;
  // V3.5.4 Final Resolution Hotfix
  inheritedFrom?: string | null;
  inheritedRepo?: string | null;
  inheritedVercelProject?: string | null;
  linkVerified?: boolean;
  fullOperationalVerified?: boolean;
}

export interface OwnerResolutionQueueItem {
  projectId: string;
  projectCode: string;
  projectName: string;
  registryClass: ProjectRegistryClass;
  platformPreference: PlatformPreference;
  status: BatchResolutionStatus;
  ownerDecision: OwnerDecisionKind;
  ownerDecisionNote: string | null;
  ownerDecisionAt: string | null;
  blockerReason: string;
  evidence: string;
  proposedAction: string;
  currentRepo: string;
  vercelProjectName: string | null;
  vercelMatchStatus?: string | null;
  vercelAmbiguousReason?: string | null;
  vercelReverseLookupHint: string | null;
  candidateVercel?: BatchResolutionItem['candidateVercel'];
  sharedPlatformWith: string | null;
  sharedPlatformConfirmed: boolean;
  inheritedFrom?: string | null;
  inheritedRepo?: string | null;
  discoveredCandidate: DiscoveredRepoCandidate | null;
  candidateRepo: string | null;
  candidateRepos: SmartMappingOption[];
  verificationMatrix?: ProjectVerificationMatrix;
  checkpointId: string | null;
  allowedActions: Array<'confirm_discovered' | 'confirm_shared_platform' | 'confirm_vercel_project' | 'assign_repo' | 'defer' | 'mark_no_source' | 'reopen'>;
}

export interface ServiceAccessCheckItem {
  serviceId: string;
  name: string;
  category: string;
  tier: 'system_account' | 'project_resource' | 'live_operation';
  state: 'VERIFIED' | 'CONFIGURED' | 'DETECTED' | 'NEEDS_AUTHORIZATION' | 'NOT_CONFIGURED' | 'MANUAL_HANDOFF' | 'ERROR';
  scopeChecked: string;
  identity: string | null;
  accessibleCount: number | null;
  minimalPermissionNeeded: string | null;
  note: string;
}

export interface GlobalInventoryReport {
  generatedAt: string;
  summary: {
    totalResources: number;
    linked: number;
    unlinked: number;
    ambiguous: number;
    duplicate: number;
    accessDenied: number;
  };
  categories: {
    github: Array<{ id: string; name: string; state: 'linked' | 'unlinked' | 'duplicate' | 'ambiguous'; projectCodes: string[]; role?: string }>;
    vercel: Array<{ id: string; name: string; teamId: string | null; repoFullName: string | null; domain: string | null; state: 'linked' | 'unlinked' | 'access_denied'; projectCodes: string[] }>;
    supabase: Array<{ id: string; name: string; state: 'linked' | 'unlinked'; projectCodes: string[] }>;
    firebase: Array<{ id: string; name: string; state: 'detected' | 'linked' | 'needs_authorization'; projectCodes: string[] }>;
    gcp: Array<{ id: string; name: string; state: 'detected' | 'needs_authorization'; projectCodes: string[] }>;
    domains: Array<{ id: string; name: string; state: 'linked' | 'unlinked'; projectCodes: string[] }>;
    aiProviders: Array<{ id: string; name: string; scope: 'system_hub' | 'project_own' | 'shared_tim_gateway'; state: string; projectCodes: string[] }>;
    internalApps: Array<{ id: string; name: string; state: string; category: string }>;
    externalServices: Array<{ id: string; name: string; state: string; category: string }>;
  };
}

// --- V3.6.0 Autonomous Project Operations Types ---

export type EvidenceFreshness = 'fresh' | 'aging' | 'stale' | 'missing';

export type OpsIncidentWorkflowStage =
  | 'DETECT'
  | 'DIAGNOSE'
  | 'PROPOSE'
  | 'REVIEW'
  | 'EXECUTE'
  | 'VERIFY'
  | 'REPORT';

export type OpsIncidentSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface OpsIncident {
  id: string;
  fingerprint: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  dimension: 'repository' | 'deployment' | 'runtime' | 'database' | 'authentication' | 'ci' | 'commercialReadiness' | 'sync';
  severity: OpsIncidentSeverity;
  stage: OpsIncidentWorkflowStage;
  status: 'open' | 'paused' | 'resolved' | 'dismissed';
  title: string;
  evidence: string;
  diagnosis: string;
  repairProposal: string;
  aisPrompt: string;
  ownerApproved: boolean;
  ownerApprovedBy: string | null;
  ownerApprovedAt: string | null;
  draftPrCapable: boolean;
  executionHonestyNote: string;
  occurrences: number;
  firstDetectedAt: string;
  lastDetectedAt: string;
  resolvedAt: string | null;
}

export interface HealthMonitorConfig {
  enabled: boolean;
  paused: boolean;
  pollingIntervalMinutes: number;
  triggerMode: 'manual_or_external_cron';
  serverlessNote: string;
  lastRunAt: string | null;
  lastRunStatus: 'ok' | 'partial' | 'failed' | 'never';
  lastRunDurationMs: number | null;
  lastRunCheckedCount: number;
  consecutiveFailures: number;
  updatedAt: string;
  updatedBy: string;
}

export interface OpsAgentRoleDef {
  id: string;
  index: number;
  code: string;
  nameVi: string;
  nameEn: string;
  executionMode: 'logical_role' | 'gemini_assisted';
  executionStatusNote: string;
  permissionScope: string;
  allowedActions: string[];
  approvalRequiredFor: string[];
  descriptionVi: string;
  evidenceOutputs: string[];
  primaryDimensions: string[];
}

export interface AgentRoleTaskEntry {
  id: string;
  agentId: string;
  agentCode: string;
  agentNameVi: string;
  projectId: string | null;
  projectCode: string | null;
  taskTitle: string;
  executionMode: 'logical_role' | 'gemini_assisted';
  status: 'completed_proposal' | 'queued' | 'blocked_policy' | 'failed';
  summary: string;
  evidenceUsed: string[];
  createdBy: string;
  createdAt: string;
}

export type OwnerFinalizationAction =
  | 'independent_preservation'
  | 'deferred'
  | 'no_source'
  | 'pending'
  | 'keep_current';

export interface OwnerFinalizationRecord {
  projectId: string;
  projectCode: string;
  projectName: string;
  registryClass: ProjectRegistryClass;
  platformPreference: PlatformPreference;
  group: 'pro_preservation' | 'deferred_candidate';
  recommendedAction: OwnerFinalizationAction;
  recommendedLabelVi: string;
  rationaleVi: string;
  currentDecision: OwnerDecisionKind;
  currentDecisionNote: string | null;
  currentDecisionAt: string | null;
  currentRepo: string;
  vercelProjectName: string | null;
  databaseProvider: string;
  neverAutoMergeWith: string | null;
  preservedIdentities: string[];
  blocksActiveProjects: boolean;
  requiresExplicitNoSourceConfirm: boolean;
}

export interface ProjectSetupChecklistItem {
  provider: 'github' | 'vercel' | 'supabase' | 'firebase' | 'gemini' | 'payos';
  label: string;
  required: boolean;
  status: 'verified' | 'configured' | 'detected' | 'missing' | 'not_required' | 'approval_required';
  envKeysPresent: string[];
  envKeysMissing: string[];
  note: string;
  ownerAction: string;
}

export interface ProjectSetupChecklist {
  projectId: string;
  projectCode: string;
  projectName: string;
  principle: 'CODE_FIRST_SERVICES_LAST_ONE_TIME_SETUP_GO_LIVE';
  preferredDatabase: string;
  neverForceDbMigration: boolean;
  items: ProjectSetupChecklistItem[];
  envTemplateSnippet: string;
  generatedAt: string;
}

export interface OpsProjectSnapshot {
  projectId: string;
  projectCode: string;
  projectName: string;
  registryClass: ProjectRegistryClass;
  platformPreference: PlatformPreference;
  ownerDecision: OwnerDecisionKind;
  sharedPlatformWith: string | null;
  sharedPlatformConfirmed: boolean;
  inheritedFrom: string | null;
  repoFullName: string;
  branch: string;
  latestCommitSha: string | null;
  ciStatus: string;
  vercelProjectName: string | null;
  productionUrl: string | null;
  domain: string | null;
  vercelDeploymentSha: string | null;
  shaMismatch: boolean;
  runtimeStatus: string;
  databaseProvider: string;
  databaseStatus: string;
  authStatus: string;
  commercialStatus: string;
  linkVerified: boolean;
  fullOperationalVerified: boolean;
  applicableDimensions: number;
  verifiedApplicableDimensions: number;
  applicableReadinessPct: number;
  matrix: ProjectVerificationMatrix;
  evidenceFreshness: EvidenceFreshness;
  lastVerifiedAt: string | null;
  openIncidentsCount: number;
  blockers: string[];
  nextActions: string[];
}

export interface ApprovalPolicyRule {
  id: string;
  action: string;
  labelVi: string;
  riskLevel: 'low' | 'high' | 'critical';
  mode: 'auto_permitted' | 'owner_approval_required';
  noteVi: string;
}

export interface SyncGovernanceStatus {
  canonicalSource: string;
  canonicalBranch: string;
  productionUrl: string;
  hubVersion: string;
  githubTokenConfigured: boolean;
  vercelTokenConfigured: boolean;
  latestKnownMainSha: string | null;
  productionDeploymentSha: string | null;
  shaReconciled: boolean | null;
  openPrCheckStatus: 'live_checked' | 'requires_token';
  rollbackReference: string;
  syncStepsVi: string[];
  checkedAt: string;
}

export interface Tim001PilotReport {
  projectCode: string;
  version: string;
  verifiedDimensions: number;
  totalDimensions: number;
  applicableDimensions: number;
  matrix: ProjectVerificationMatrix;
  priorities: Array<{
    id: string;
    labelVi: string;
    status: 'VERIFIED' | 'PARTIAL' | 'PENDING' | 'CONFIGURED' | 'UNKNOWN';
    evidence: string;
    nextAction: string;
  }>;
  commercialEnabled: boolean;
  nexoOne404Summary: {
    projectCode: string;
    vercelProjectName: string;
    verifiedMappingPreserved: boolean;
    causeCode: string;
    diagnosis: string;
    remediation: string;
  };
  generatedAt: string;
}

export interface OpsDashboardResponse {
  schemaVersion: string;
  generatedAt: string;
  portfolioSummary: {
    totalProjects: number;
    activeProjects: number;
    consolidatedPro: number;
    historical: number;
    noSource: number;
    nonSoftware: number;
    verifiedLinks: number;
    eligibleLinks: number;
    notRequiredLinks: number;
    ownerCheckpointsPending: number;
    deferredProjects: number;
    fullOperational7of7: number;
    openIncidents: number;
    auditEntriesPreserved: number;
  };
  healthMonitor: HealthMonitorConfig;
  syncGovernance: SyncGovernanceStatus;
  approvalPolicies: ApprovalPolicyRule[];
  agentRoles: OpsAgentRoleDef[];
  recentAgentTasks: AgentRoleTaskEntry[];
  projects: OpsProjectSnapshot[];
  incidents: OpsIncident[];
  tim001Pilot: Tim001PilotReport;
}

// --- V3.7.0 Autonomous Operations & AI Auto Repair Types ---

export type RepairIncidentCategory =
  | 'github_actions_failure'
  | 'typescript_build_error'
  | 'vercel_deploy_failure'
  | 'http_error_404_500_503'
  | 'runtime_health_failure'
  | 'github_ais_sync_conflict'
  | 'missing_env_config'
  | 'database_connectivity_failure'
  | 'auth_authorization_failure'
  | 'security_secret_hygiene'
  | 'dependency_vulnerability'
  | 'deployment_version_mismatch';

export type RepairPipelineStage =
  | 'DETECT'
  | 'ANALYZE'
  | 'PLAN'
  | 'GENERATE_PATCH'
  | 'REVIEW'
  | 'TEST'
  | 'APPROVAL'
  | 'DEPLOY'
  | 'VERIFY'
  | 'CLOSE';

export type AutonomyLevel = 1 | 2 | 3 | 4 | 5;

export interface AutonomyPolicyLevelDef {
  level: AutonomyLevel;
  code: 'OBSERVE' | 'ANALYZE' | 'PREPARE' | 'EXECUTE' | 'PRODUCTION';
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  autoPermitted: boolean;
  requiresApproval: boolean;
  examplesVi: string[];
}

export type RepairVerificationStatus = 'VERIFIED' | 'FAILED' | 'UNKNOWN' | 'NOT_CONFIGURED' | 'PENDING';

export interface RepairIncident {
  id: string;
  fingerprint: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  category: RepairIncidentCategory;
  severity: OpsIncidentSeverity;
  source: string;
  detectedAt: string;
  lastSeenAt: string;
  occurrences: number;
  evidence: string;
  suspectedCause: string;
  recommendedRepair: string;
  responsibleAgentId: string;
  responsibleAgentCode: string;
  responsibleAgentNameVi: string;
  verificationStatus: RepairVerificationStatus;
  verificationEvidence: string | null;
  pipelineStage: RepairPipelineStage;
  status: 'open' | 'awaiting_approval' | 'verifying' | 'closed' | 'dismissed';
  autonomyLevel: AutonomyLevel;
  ownerApproved: boolean;
  ownerApprovedBy: string | null;
  ownerApprovedAt: string | null;
  aisPrompt: string;
  branchPrep: {
    suggestedBranch: string;
    canCreateRemote: boolean;
    status: 'planned' | 'prepared' | 'requires_token';
    note: string;
  };
  prPrep: {
    title: string;
    canCreateRemote: boolean;
    status: 'planned' | 'draft_ready' | 'requires_token';
    url: string | null;
    note: string;
  };
  rollbackRef: string;
  retryCount: number;
  maxRetries: number;
  backoffMs: number;
  stageHistory: Array<{
    stage: RepairPipelineStage;
    actor: string;
    at: string;
    note: string;
  }>;
  closedAt: string | null;
}

export interface RepairJob {
  id: string;
  idempotencyKey: string;
  incidentId: string | null;
  projectId: string | null;
  projectCode: string | null;
  jobKind: 'detect_scan' | 'repair_pipeline' | 'schedule_run' | 'one_command';
  status: 'queued' | 'running' | 'paused_interrupted' | 'awaiting_approval' | 'completed' | 'failed';
  currentStage: RepairPipelineStage | null;
  attempt: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  lastError: string | null;
  dryRun: boolean;
  resumable: boolean;
  resultSummary: string | null;
  verificationEvidence: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export type AgentCapabilityKey =
  | 'project_coordination'
  | 'code_review'
  | 'architecture'
  | 'frontend'
  | 'backend'
  | 'database'
  | 'security'
  | 'qa'
  | 'deployment'
  | 'incident_response'
  | 'performance'
  | 'documentation';

export interface AgentHandoverMessage {
  id: string;
  fromAgentCode: string;
  toAgentCode: string;
  message: string;
  evidenceRef: string | null;
  at: string;
  actor: string;
}

export interface AgentCollaborationTask {
  id: string;
  projectId: string | null;
  projectCode: string | null;
  incidentId: string | null;
  title: string;
  capability: AgentCapabilityKey;
  assignedAgentId: string;
  assignedAgentCode: string;
  assignedAgentNameVi: string;
  dependsOnTaskIds: string[];
  executionState: 'queued' | 'in_review' | 'awaiting_owner' | 'blocked_integration' | 'proposal_ready' | 'verified';
  executionMode: 'logical_role' | 'gemini_assisted';
  integrationLimitation: string | null;
  handoverMessages: AgentHandoverMessage[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface OneCommandPlan {
  command: string;
  language: 'vi' | 'en';
  intent:
    | 'check_active_projects'
    | 'analyze_project_errors'
    | 'check_go_live'
    | 'security_audit'
    | 'check_github_vercel'
    | 'generate_ais_prompt'
    | 'daily_ops_summary'
    | 'unknown';
  resolvedProjectId: string | null;
  resolvedProjectCode: string | null;
  resolvedProjectName: string | null;
  autonomyLevel: AutonomyLevel;
  requiresApproval: boolean;
  dryRunDefault: boolean;
  requiredPermissions: string[];
  expectedChanges: string[];
  executionSteps: string[];
  resultSummary: string;
  aisPrompt: string | null;
  evidenceSnapshot: Record<string, string | number | boolean | null>;
}

export interface OneCommandRecord {
  id: string;
  command: string;
  intent: OneCommandPlan['intent'];
  projectCode: string | null;
  autonomyLevel: AutonomyLevel;
  dryRun: boolean;
  executedBy: string;
  executedAt: string;
  summary: string;
}

export interface AutomationScheduleConfig {
  id: string;
  kind: 'health_check_periodic' | 'ci_deploy_monitor' | 'daily_incident_summary' | 'weekly_readiness_report';
  labelVi: string;
  labelEn: string;
  enabled: boolean;
  intervalMinutes: number;
  cronHint: string;
  schedulerRuntime: 'manual_or_external_cron';
  lastRunAt: string | null;
  lastRunStatus: 'never' | 'ok' | 'partial' | 'failed';
  lastRunSummary: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface OpsEventLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  category: 'repair' | 'approval' | 'orchestration' | 'one_command' | 'scheduler' | 'security' | 'go_live';
  projectCode: string | null;
  actor: string;
  role: RoleId;
  summary: string;
  detail: string;
  timestamp: string;
}

export interface GoLiveReadinessRow {
  projectId: string;
  projectCode: string;
  projectName: string;
  registryClass: ProjectRegistryClass;
  resourceLinkage: 'VERIFIED' | 'PARTIAL' | 'PENDING' | 'NOT_APPLICABLE' | 'UNKNOWN';
  ciStatus: 'VERIFIED' | 'FAILED' | 'PENDING' | 'UNKNOWN' | 'NOT_CONFIGURED' | 'NOT_APPLICABLE';
  deploymentHealth: 'VERIFIED' | 'FAILED' | 'PARTIAL' | 'PENDING' | 'UNKNOWN' | 'NOT_APPLICABLE';
  runtimeReadiness: 'VERIFIED' | 'PARTIAL' | 'FAILED' | 'PENDING' | 'UNKNOWN' | 'NOT_APPLICABLE';
  databaseReadiness: 'VERIFIED' | 'CONFIGURED' | 'DETECTED' | 'PENDING' | 'UNKNOWN' | 'NOT_APPLICABLE';
  authReadiness: 'VERIFIED' | 'CONFIGURED' | 'DETECTED' | 'PENDING' | 'UNKNOWN' | 'NOT_APPLICABLE';
  commercialReadiness: 'VERIFIED' | 'PENDING' | 'NOT_APPLICABLE' | 'UNKNOWN';
  productionReady: boolean;
  blockers: string[];
}

export interface GoLiveReport {
  schemaVersion: string;
  generatedAt: string;
  honestyBannerVi: string;
  metrics: {
    activeTotal: number;
    resourceLinkageVerified: number;
    ciVerified: number;
    deploymentHealthy: number;
    runtimeVerified: number;
    databaseVerified: number;
    authVerified: number;
    commercialVerified: number;
    productionReadyCount: number;
  };
  rows: GoLiveReadinessRow[];
}

export interface V37OpsOverviewResponse {
  schemaVersion: string;
  generatedAt: string;
  integrationCapabilities: {
    githubLive: boolean;
    vercelLive: boolean;
    supabaseConfigured: boolean;
    geminiConfigured: boolean;
    durableScheduler: false;
    schedulerLimitationNote: string;
    aiExecutionNote: string;
  };
  autonomyLevels: AutonomyPolicyLevelDef[];
  pipelineStages: RepairPipelineStage[];
  incidentCategories: RepairIncidentCategory[];
  goLiveReport: GoLiveReport;
  repairIncidents: RepairIncident[];
  repairJobs: RepairJob[];
  agentRoles: Array<OpsAgentRoleDef & { capabilities: AgentCapabilityKey[] }>;
  agentCollabTasks: AgentCollaborationTask[];
  automationSchedules: AutomationScheduleConfig[];
  oneCommandHistory: OneCommandRecord[];
  opsEventLogs: OpsEventLogEntry[];
  baselineCounts: {
    totalRecords: number;
    activeProjects: number;
    consolidatedPro: number;
    agentsCount: number;
    auditLogsCount: number;
    tim002SharedWith: string | null;
  };
}

// ============================================================
// V3.8.0 — Mode-Specific Output, One-Time Setup & Batch Engine
// ============================================================

export type ModeOutputKind =
  | 'BUSINESS_BLUEPRINT'
  | 'UPGRADE_GAP_PLAN'
  | 'TECHNICAL_AUDIT'
  | 'INCIDENT_FIX_PLAN'
  | 'GOLIVE_ASSESSMENT'
  | 'OPERATIONAL_REPORT';

export type AuditFindingStatus =
  | 'PASS'
  | 'FAIL'
  | 'WARNING'
  | 'UNKNOWN'
  | 'NOT_APPLICABLE';

export interface TechnicalAuditFinding {
  id: string;
  section: string;
  status: AuditFindingStatus;
  evidenceClass: EvidenceConfidence;
  title: string;
  detail: string;
  source: string;
  checkedAt: string | null;
  cacheAgeMs: number | null;
  nextAction: string;
  responsibleAgent: string;
  ownerActionRequired: boolean;
}

export interface TechnicalAuditReport {
  id: string;
  outputKind: 'TECHNICAL_AUDIT';
  mode: 'audit_project';
  scope: OneCommandScope;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  lifecycleStatus: string;
  operationalReadiness: 'READY' | 'PARTIAL' | 'NOT_READY' | 'UNKNOWN';
  registryClass: ProjectRegistryClass | 'ECOSYSTEM';
  generatedAt: string;
  checkedAt: string;
  evidenceFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
  machineEvidenceSummary: {
    pass: number;
    fail: number;
    warning: number;
    unknown: number;
    notApplicable: number;
    verified: number;
    inferred: number;
    stale: number;
  };
  sections: {
    auditScopeAndTarget: string;
    currentLifecycleAndVersion: string;
    githubRepositoryAndCommit: string;
    ciActionsStatus: string;
    vercelDeploymentAndDomain: string;
    databaseAndMigrations: string;
    authAndAccessControl: string;
    environmentAndSecrets: string;
    securityAndDataProtection: string;
    codeQualityAndTesting: string;
    uxAndResponsive: string;
    dependenciesAndIntegrations: string;
    risksAndBlockers: string[];
    actionableRemediationPlan: string[];
    ownerActionsAndAgents: string[];
  };
  findings: TechnicalAuditFinding[];
  aiAnalysisNote: string | null;
  aiAnalysisModel: string | null;
  evidenceProvenance: 'machine_only' | 'machine_plus_ai_analysis';
  requiresGate01: false;
  createdBy: string;
}

export interface UpgradeGapReport {
  id: string;
  outputKind: 'UPGRADE_GAP_PLAN';
  mode: 'upgrade_project';
  scope: OneCommandScope;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  generatedAt: string;
  currentStateSummary: string;
  targetObjective: string;
  gaps: Array<{ area: string; current: string; target: string; severity: RiskLevel; evidenceClass: EvidenceConfidence }>;
  upgradeSteps: string[];
  regressionRisks: string[];
  recommendedAgents: string[];
  requiresApprovalForApply: boolean;
  aiAnalysisNote: string | null;
  aiAnalysisModel: string | null;
  evidenceProvenance: 'machine_only' | 'machine_plus_ai_analysis';
}

export interface FixPlanReport {
  id: string;
  outputKind: 'INCIDENT_FIX_PLAN';
  mode: 'fix_project';
  scope: OneCommandScope;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  generatedAt: string;
  detectedIncidents: Array<{ id: string; category: string; severity: RiskLevel; title: string; status: string }>;
  rootCauseHypotheses: string[];
  isolatedRepairSteps: string[];
  rollbackPlan: string;
  verificationChecklist: string[];
  recommendedAgents: string[];
  dryRunDefault: true;
  requiresApprovalForProd: true;
  aiAnalysisNote: string | null;
  aiAnalysisModel: string | null;
  evidenceProvenance: 'machine_only' | 'machine_plus_ai_analysis';
}

export interface GoLiveAssessmentReport {
  id: string;
  outputKind: 'GOLIVE_ASSESSMENT';
  mode: 'golive_project';
  scope: OneCommandScope;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  generatedAt: string;
  productionReady: boolean;
  dimensions: Array<{
    key: 'linkage' | 'ci' | 'deployment' | 'runtime' | 'database' | 'auth' | 'commercial';
    labelVi: string;
    status: string;
    evidenceClass: EvidenceConfidence;
    detail: string;
  }>;
  blockers: string[];
  preReleaseChecklist: string[];
  rollbackReadiness: string;
  ownerSignOffRequired: string[];
  aiAnalysisNote: string | null;
  aiAnalysisModel: string | null;
  evidenceProvenance: 'machine_only' | 'machine_plus_ai_analysis';
}

export interface OperateMonitorReport {
  id: string;
  outputKind: 'OPERATIONAL_REPORT';
  mode: 'operate_project';
  scope: OneCommandScope;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  generatedAt: string;
  healthStatus: 'HEALTHY' | 'DEGRADED' | 'UNKNOWN' | 'NOT_APPLICABLE';
  activeIncidentsCount: number;
  schedulesConfigured: number;
  costTelemetry: {
    status: 'MEASURED' | 'UNKNOWN';
    note: string;
  };
  monitoringObservations: string[];
  optimizationActions: string[];
  aiAnalysisNote: string | null;
  aiAnalysisModel: string | null;
  evidenceProvenance: 'machine_only' | 'machine_plus_ai_analysis';
}

export interface BlueprintOutputWrapper {
  id: string;
  outputKind: 'BUSINESS_BLUEPRINT';
  mode: 'new_project';
  scope: 'NEW_PROJECT';
  blueprintId: string;
  gateId: string | null;
  generatedAt: string;
  summary: string;
}

export type ModeSpecificOutput =
  | BlueprintOutputWrapper
  | UpgradeGapReport
  | TechnicalAuditReport
  | FixPlanReport
  | GoLiveAssessmentReport
  | OperateMonitorReport;

export interface ConsolidatedPortfolioAuditReport {
  id: string;
  scope: 'SELECTED_PROJECTS' | 'ALL_ACTIVE_PROJECTS';
  generatedAt: string;
  totalProjectsAudited: number;
  excludedCount: number;
  excludedReasonsSummary: Record<string, number>;
  totals: {
    pass: number;
    fail: number;
    warning: number;
    unknown: number;
    notApplicable: number;
    operationalReadyCount: number;
    operationalPartialCount: number;
    operationalNotReadyCount: number;
    operationalUnknownCount: number;
  };
  topBlockers: Array<{ projectCode: string; title: string; severity: 'FAIL' | 'WARNING' | 'UNKNOWN'; nextAction: string }>;
  projectSummaries: Array<{
    projectId: string;
    projectCode: string;
    projectName: string;
    lifecycleStatus: string;
    operationalReadiness: 'READY' | 'PARTIAL' | 'NOT_READY' | 'UNKNOWN';
    pass: number;
    fail: number;
    warning: number;
    unknown: number;
    evidenceFreshness: 'FRESH' | 'STALE' | 'UNKNOWN';
    reportId: string;
  }>;
  aiAnalysisNote: string | null;
  honestyBannerVi: string;
  // V3.8.2 One Command 2.0 Hotfix: explicit reconciliation & clickable detail drilldown
  canonicalTotal?: number;
  nonDeletedTotal?: number;
  trashedCount?: number;
  reconciliationNoteVi?: string;
  detailedReports?: TechnicalAuditReport[];
}

export type SetupEngineIntegrationId =
  | 'github'
  | 'vercel'
  | 'supabase'
  | 'firebase'
  | 'gemini'
  | 'google_drive'
  | 'payos'
  | 'n8n'
  | 'postiz';

export type SetupStep12State =
  | 'VERIFIED'
  | 'READY'
  | 'NEEDS_OWNER'
  | 'MISSING_CREDENTIAL'
  | 'NOT_REQUIRED'
  | 'UNKNOWN';

export interface SetupEngineStep {
  order: number;
  code: string;
  labelVi: string;
  state: SetupStep12State;
  detail: string;
  reusedResource: string | null;
  missingItems: string[];
  ownerAction: string | null;
}

export interface SetupEngineIntegrationRow {
  integrationId: SetupEngineIntegrationId;
  label: string;
  requiredForProject: boolean;
  systemConfigured: boolean;
  projectMapped: boolean;
  reusedResourceId: string | null;
  missingEnvNames: string[];
  state: SetupStep12State;
  notes: string;
}

export interface SetupEngineProjectPlan {
  id: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  registryClass: ProjectRegistryClass;
  generatedAt: string;
  integrations: SetupEngineIntegrationRow[];
  steps: SetupEngineStep[];
  completedStepsCount: number;
  totalStepsCount: 12;
  neverDuplicateGuard: true;
  dryRunDefault: true;
}

export interface ConnectionCenterLayerMetric {
  id: 'system' | 'mapping' | 'credentials' | 'permissions' | 'runtime';
  labelVi: string;
  connectedOrReady: number;
  total: number;
  unknownOrUnverified: number;
  detailVi: string;
}

export interface ConnectionCenterReport {
  schemaVersion: string;
  generatedAt: string;
  layers: ConnectionCenterLayerMetric[];
  integrations: Array<{
    id: SetupEngineIntegrationId;
    label: string;
    systemState: 'CONNECTED' | 'CONFIGURED' | 'NOT_CONFIGURED' | 'ERROR';
    credentialPresent: boolean;
    permissionVerified: 'VERIFIED' | 'UNVERIFIED' | 'NOT_CONFIGURED';
    runtimeConnectivity: 'ONLINE' | 'NOT_PROBED' | 'OFFLINE' | 'UNKNOWN';
    projectMappingsCount: number;
    missingEnvNames: string[];
    lastCheckedAt: string | null;
    note: string;
  }>;
  metricsComparison: {
    legacyAll44ReadinessPct: number;
    activeOnlyOperationalReadinessPct: number;
    activeProjectsCount: number;
    totalRecordsCount: number;
    nonSoftwareOrExcludedCount: number;
    systemAdaptersConnected: number;
    systemAdaptersTotal: number;
    explanationVi: string;
  };
  lifecycleBreakdown: {
    active: number;
    consolidated_pro: number;
    historical: number;
    no_source: number;
    non_software: number;
  };
}

export type OwnerCheckpointCategory =
  | 'missing_permission'
  | 'missing_credentials'
  | 'ambiguous_resource_mapping'
  | 'otp_account_verification'
  | 'paid_service_approval'
  | 'production_change_approval';

export interface OwnerCheckpointClassifiedItem {
  id: string;
  category: OwnerCheckpointCategory;
  categoryLabelVi: string;
  priority: 'P0' | 'P1' | 'P2';
  projectId: string | null;
  projectCode: string | null;
  title: string;
  reasonVi: string;
  instructionVi: string;
  sourceType: 'gate' | 'resource' | 'service' | 'setup' | 'repair';
  sourceId: string;
  createdAt: string;
}

export interface OwnerCheckpointCenterReport {
  generatedAt: string;
  totalItems: number;
  byCategory: Record<OwnerCheckpointCategory, number>;
  items: OwnerCheckpointClassifiedItem[];
  preservedCompletedNoteVi: string;
}

export interface V38BatchAuditItem {
  projectId: string;
  projectCode: string;
  projectName: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'skipped' | 'cancelled';
  attempts: number;
  reportId: string | null;
  operationalReadiness: 'READY' | 'PARTIAL' | 'NOT_READY' | 'UNKNOWN' | null;
  error: string | null;
  updatedAt: string;
}

export interface V38BatchAuditJob {
  id: string;
  scope: 'SELECTED_PROJECTS' | 'ALL_ACTIVE_PROJECTS';
  mode: OneCommandMode;
  status: 'queued' | 'running' | 'paused' | 'cancelled' | 'completed' | 'partial_failed';
  concurrency: number;
  totalCount: number;
  completedCount: number;
  failedCount: number;
  skippedCount: number;
  deduplicatedIncidentsCount: number;
  cancelRequested: boolean;
  items: V38BatchAuditItem[];
  consolidatedReportId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface EnvImportAuditEntry {
  id: string;
  keysToAdd: string[];
  skippedExisting: string[];
  invalidLinesCount: number;
  dryRun: true;
  importedBy: string;
  at: string;
}

// ============================================================
// V3.8.1 — Neon PostgreSQL Live Integration (Read-Only Secondary DB)
// ============================================================

export type NeonApiVerificationStatus =
  | 'VERIFIED'
  | 'CONFIGURED'
  | 'PERMISSION_REQUIRED'
  | 'RATE_LIMITED'
  | 'ERROR'
  | 'NOT_CONFIGURED'
  | 'UNKNOWN';

export type NeonSqlVerificationStatus =
  | 'VERIFIED'
  | 'CONFIGURED'
  | 'ERROR'
  | 'NOT_CONFIGURED'
  | 'UNKNOWN';

export type NeonOverallStatus =
  | 'VERIFIED'
  | 'PARTIAL'
  | 'CONFIGURED'
  | 'PERMISSION_REQUIRED'
  | 'RATE_LIMITED'
  | 'ERROR'
  | 'NOT_CONFIGURED'
  | 'UNKNOWN';

export interface NeonBranchInfo {
  id: string;
  name: string;
  primary: boolean;
  default?: boolean;
  currentState: string | null;
  createdAt: string | null;
}

export interface NeonDatabaseInfo {
  id: number | string;
  name: string;
  branchId: string;
  ownerName: string | null;
}

export interface NeonEndpointInfo {
  id: string;
  branchId: string;
  type: string;
  currentState: string | null;
  regionId: string | null;
  minCu: number | null;
  maxCu: number | null;
}

export interface NeonUsageQuota {
  status: 'AVAILABLE' | 'PERMISSION_REQUIRED' | 'UNKNOWN' | 'NOT_CONFIGURED';
  plan: string | null;
  computeTimeSeconds: number | null;
  activeTimeSeconds: number | null;
  writtenDataBytes: number | null;
  dataTransferBytes: number | null;
  syntheticStorageSizeBytes: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  note: string;
}

export interface NeonLogEntry {
  id: string;
  action: 'verify' | 'refresh' | 'probe' | 'resources' | 'quota';
  actor: string;
  role: RoleId;
  apiStatus: NeonApiVerificationStatus;
  sqlStatus: NeonSqlVerificationStatus;
  latencyMs: number | null;
  summary: string;
  at: string;
}

export interface NeonStatusSnapshot {
  provider: 'neon_postgres';
  providerLabel: 'Neon PostgreSQL';
  databaseRole: 'secondary_lab';
  primaryDatabaseNote: string;
  authorizedScope: 'project_scoped';
  readOnlyOnly: true;
  configPresent: {
    apiKey: boolean;
    databaseUrl: boolean;
    orgId: boolean;
    projectId: boolean;
  };
  missingEnvKeys: string[];
  projectId: string | null;
  projectName: string | null;
  orgId: string | null;
  regionId: string | null;
  plan: string | null;
  defaultBranchName: string | null;
  defaultDatabaseName: string | null;
  apiStatus: NeonApiVerificationStatus;
  sqlStatus: NeonSqlVerificationStatus;
  overallStatus: NeonOverallStatus;
  apiLatencyMs: number | null;
  sqlLatencyMs: number | null;
  lastVerifiedAt: string | null;
  lastApiVerifiedAt: string | null;
  lastSqlVerifiedAt: string | null;
  lastError: string | null;
  apiError: string | null;
  sqlError: string | null;
  httpStatus: number | null;
  branches: NeonBranchInfo[];
  databases: NeonDatabaseInfo[];
  endpoints: NeonEndpointInfo[];
  usageQuota: NeonUsageQuota;
  identityVerified: {
    projectIdMatch: boolean | null;
    orgIdMatch: boolean | null;
    regionReported: string | null;
  };
}

export interface DatabaseProviderRecommendation {
  recommendedProvider: 'supabase_postgres' | 'neon_postgres' | 'firebase_firestore' | 'postgres';
  reasonVi: string;
  autoSwitchAllowed: false;
  primaryHubProvider: 'supabase_postgres';
}

// ============================================================
// V3.8.2.1 — Resource Cleanup Center & Cost Control (Unified)
// ============================================================

export type CleanupResourceKind = 'github_repo' | 'vercel_project';

export type CleanupClassification =
  | 'ACTIVE_PROTECTED'
  | 'SHARED_PROTECTED'
  | 'PRO_PROTECTED'
  | 'HISTORICAL_ARCHIVE'
  | 'DUPLICATE_CANDIDATE'
  | 'TEST_CANDIDATE'
  | 'ORPHAN_CANDIDATE'
  | 'UNKNOWN_BLOCKED';

export type CleanupActionType =
  | 'none_protected'
  | 'archive_repo'
  | 'unarchive_repo'
  | 'pause_vercel'
  | 'resume_vercel'
  | 'delete_repo'
  | 'delete_vercel'
  | 'review_manual';

export type CleanupRiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

export type CleanupEvidenceState =
  | 'VERIFIED'
  | 'INFERRED'
  | 'UNKNOWN'
  | 'STALE'
  | 'NOT_APPLICABLE';

export interface CleanupDeepScanDimension {
  key: string;
  labelVi: string;
  state: CleanupEvidenceState;
  value: string;
  detailVi: string;
}

export interface CleanupDeepScanItem {
  resourceId: string;
  exactId: string;
  name: string;
  kind: CleanupResourceKind;
  classification: CleanupClassification;
  checkedAt: string;
  dimensions: CleanupDeepScanDimension[];
  canProceedSafeAction: boolean;
  blockingReasonsVi: string[];
  evidenceFingerprint: string;
}

export interface CleanupDeepScanResult {
  scanId: string;
  schemaVersion: string;
  deepScannedAt: string;
  readOnly: true;
  requestedIds: string[];
  items: CleanupDeepScanItem[];
  summary: {
    verifiedCount: number;
    inferredCount: number;
    unknownCount: number;
    staleCount: number;
    notApplicableCount: number;
  };
}

export interface CleanupDryRunPreviewItem {
  resourceId: string;
  exactId: string;
  name: string;
  kind: CleanupResourceKind;
  classification: CleanupClassification;
  plannedAction: CleanupActionType;
  riskLevel: CleanupRiskLevel;
  dependencies: {
    matchedProjectCodes: string[];
    domains: string[];
    aliases: string[];
    webhooksCount: number | null;
    workflowsCount: number | null;
    cronJobsCount: number | null;
    hasDatabaseDependency: boolean | 'unknown';
  };
  evidenceSummary: string;
  expectedImpactVi: string;
  backupPlanVi: string;
  rollbackPlanVi: string;
  missingConditionsVi: string[];
  actualMonthlyCostUsd: number | null;
  eligibleForApproval: boolean;
  evidenceFingerprint: string;
}

export interface CleanupDryRunPreview {
  previewId: string;
  schemaVersion: string;
  generatedAt: string;
  dryRun: true;
  sourceScanId: string;
  items: CleanupDryRunPreviewItem[];
  blockedIds: string[];
  deleteDisabledNoteVi: string;
  costNoteVi: string;
}

export type CleanupExportScope =
  | 'all'
  | 'filtered'
  | 'selected'
  | 'dry_run'
  | 'unknown_evidence'
  | 'logs';

export interface CleanupDependencyEvidence {
  exactId: string;
  ownerOrTeam: string | null;
  linkedRepoId: number | string | null;
  linkedRepoFullName: string | null;
  latestCommitSha: string | null;
  latestCommitAt: string | null;
  deploymentUrl: string | null;
  deploymentState: string | null;
  domains: string[];
  aliases: string[];
  webhooksCount: number | null;
  workflowsCount: number | null;
  cronJobsCount: number | null;
  hasApiIntegration: boolean | 'unknown';
  hasDatabaseDependency: boolean | 'unknown';
  sharedProjectCodes: string[];
  proPreservedFlag: boolean;
  isArchived: boolean;
  evidenceComplete: boolean;
  missingEvidenceReasons: string[];
}

export interface CleanupResourceItem {
  id: string;
  kind: CleanupResourceKind;
  exactId: string;
  name: string;
  ownerOrTeam: string | null;
  url: string | null;
  classification: CleanupClassification;
  recommendedAction: CleanupActionType;
  riskLevel: CleanupRiskLevel;
  reasonVi: string;
  backupPlanVi: string;
  canDelete: boolean;
  blockedReasonVi: string | null;
  matchedProjectCodes: string[];
  dependencyEvidence: CleanupDependencyEvidence;
  evidenceFingerprint: string;
  lastCheckedAt: string;
}

export interface CleanupCostControlSummary {
  actualMonthlyCostUsd: number | null;
  estimatedMonthlyCostUsd: number | null;
  actualSavingsUsd: number | null;
  estimatedSavingsUsd: number | null;
  savingsNoteVi: string;
  autoUpgradeAllowed: false;
  providerUsage: Array<{
    provider: 'github' | 'vercel' | 'supabase' | 'neon' | 'firebase';
    status: 'AVAILABLE' | 'PARTIAL' | 'UNKNOWN' | 'NOT_CONFIGURED';
    summaryVi: string;
  }>;
}

export interface CleanupScanReport {
  scanId: string;
  schemaVersion: string;
  scannedAt: string;
  source: 'live_api' | 'cached_inventory' | 'mixed';
  readOnly: true;
  paginationSummary: {
    githubPages: number;
    githubCount: number;
    vercelPages: number;
    vercelCount: number;
    warnings: string[];
  };
  countsByClass: Record<CleanupClassification, number>;
  totalResources: number;
  items: CleanupResourceItem[];
  costControl: CleanupCostControlSummary;
  databaseDeletionBlockedNoteVi: string;
}

export interface CleanupApprovalProposal {
  id: string;
  scanId: string;
  createdAt: string;
  createdBy: string;
  createdRole: RoleId;
  status: 'pending_owner_approval' | 'approved' | 'executed' | 'rejected' | 'invalidated_changed' | 'expired';
  dryRunDefault: true;
  resourceIds: string[];
  actionByResourceId: Record<string, CleanupActionType>;
  fingerprintByResourceId: Record<string, string>;
  reasonVi: string;
  ownerApprovedBy: string | null;
  ownerApprovedAt: string | null;
  expiresAt: string | null;
  approvalTtlHours?: number;
  rejectedReason: string | null;
  executedAt: string | null;
  executionSummary: string | null;
  postCheckStatus: 'healthy' | 'warning' | 'skipped' | null;
}

export interface CleanupAuditLogEntry {
  id: string;
  at: string;
  actor: string;
  role: RoleId;
  action:
    | 'scan'
    | 'deep_scan'
    | 'dry_run'
    | 'export'
    | 'propose'
    | 'approve'
    | 'reject'
    | 'execute_dry_run'
    | 'execute_live'
    | 'unarchive'
    | 'resume'
    | 'blocked';
  dryRun: boolean;
  targetIds: string[];
  resultSummary: string;
  postCheckStatus: 'healthy' | 'warning' | 'skipped' | null;
  warnings: string[];
}

// --- V3.8.3: Final Resource Hardening, Premium Product DNA & Autonomous Factory Foundation ---

export interface DeepScanQueueBatch {
  batchIndex: number;
  resourceIds: string[];
  status: 'pending' | 'completed' | 'failed';
  processedAt: string | null;
  error: string | null;
}

export interface DeepScanQueueState {
  queueId: string;
  schemaVersion: string;
  sourceScanId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  status: 'idle' | 'running' | 'paused' | 'completed' | 'failed';
  batchSize: number;
  rateLimitDelayMs: number;
  maxRequestsPerMinute: number;
  totalResources: number;
  processedCount: number;
  progressPct: number;
  currentBatchIndex: number;
  batches: DeepScanQueueBatch[];
  results: CleanupDeepScanItem[];
  lastError: string | null;
}

export interface InventoryReconciliationItem {
  code: string;
  name: string;
  status: string;
  registryClass: string;
  linkedGithub: string | null;
  linkedGithubId: string | null;
  linkedVercel: string | null;
  linkedVercelId: string | null;
  protectionStatus: 'PRO_PROTECTED_EXACT' | 'ACTIVE_PROTECTED' | 'NEEDS_VERIFICATION' | 'REVIEW_REQUIRED';
  noteVi: string;
}

export interface InventoryReconciliationSummary {
  schemaVersion: string;
  generatedAt: string;
  canonicalProjectCount: number;
  activeProjectCount: number;
  servicesInventoryCount: number;
  referenceReportedInventoryCount: number;
  liveScanCount: number | null;
  liveGithubCount: number | null;
  liveVercelCount: number | null;
  deltaInventoryVsLive: number | null;
  explanationVi: string;
  unknownEvidenceCount: number;
  proProtectedExactIds: string[];
  keyAudits: InventoryReconciliationItem[];
}

export type AgentExecutionCapabilityKey =
  | 'prompt_generation'
  | 'code_generation'
  | 'code_execution'
  | 'real_testing'
  | 'github_commit'
  | 'vercel_deploy'
  | 'browser_qa';

export type AgentCapabilityStatus = 'ACTIVE' | 'PARTIAL' | 'MANUAL_HANDOFF' | 'NOT_AVAILABLE';

export interface ProductDnaCriterion {
  id: string;
  labelVi: string;
  labelEn: string;
  maxPoints: number;
  descriptionVi: string;
  evidenceRequiredVi: string;
}

export interface ProductDnaEvaluationItem {
  criterionId: string;
  score: number | null;
  maxPoints: number;
  status: 'VERIFIED' | 'NOT_EVALUATED' | 'FAILED';
  evidenceRef: string | null;
  noteVi: string;
}

export interface ProductDnaEvaluation {
  schemaVersion: string;
  evaluatedAt: string;
  vision: string;
  targetScore: number;
  totalMaxPoints: number;
  verifiedScore: number | null;
  evaluatedWeightPct: number;
  meetsSignatureTarget: boolean;
  criticalSecurityPassed: boolean | 'UNKNOWN';
  coreFunctionalityPassed: boolean | 'UNKNOWN';
  deliveryBlocked: boolean;
  blockingReasonsVi: string[];
  items: ProductDnaEvaluationItem[];
}

// --- V3.9.0: Autonomous AI Orchestrator & Real Execution Engine ---

export type AdapterExecutionTier =
  | 'AVAILABLE'
  | 'CONFIGURED'
  | 'VERIFIED'
  | 'EXECUTABLE'
  | 'BLOCKED'
  | 'MANUAL_REQUIRED';

export type ExecutionAdapterId =
  | 'gemini_ai'
  | 'github'
  | 'vercel'
  | 'database'
  | 'code_workspace'
  | 'test_runner'
  | 'browser_testing'
  | 'documentation_generator';

export interface ExecutionAdapterSpec {
  id: ExecutionAdapterId;
  nameVi: string;
  nameEn: string;
  tier: AdapterExecutionTier;
  executableVerified: boolean;
  freeTierSupported: boolean;
  lastCheckedAt: string;
  verificationMethodVi: string;
  evidenceSummaryVi: string;
  blockerVi: string | null;
  recommendedFreePathVi: string;
}

export type OrchestratorForbiddenAction =
  | 'auto_merge'
  | 'production_deploy'
  | 'delete_resource'
  | 'production_migration'
  | 'dns_change'
  | 'rotate_secret'
  | 'live_payment'
  | 'upgrade_paid_plan';

export interface AgentContractV39 {
  agentId: string;
  index: number;
  code: string;
  nameVi: string;
  nameEn: string;
  responsibilityVi: string;
  inputSchema: Record<string, string>;
  outputSchema: Record<string, string>;
  toolPermissions: string[];
  forbiddenActions: OrchestratorForbiddenAction[];
  executionPolicy: {
    mode: 'structured_orchestrated' | 'read_only_audit' | 'approval_gated';
    maxRetries: number;
    timeoutMs: number;
    requiresOwnerGateOnRisk: boolean;
  };
  qualityCriteriaVi: string[];
  tokenBudgetPerTask: number;
  evidenceRequirementsVi: string[];
  canExpandOwnPermissions: false;
}

export type OrchestratorTaskStatus =
  | 'queued'
  | 'claimed'
  | 'running'
  | 'completed'
  | 'retrying'
  | 'waiting_owner_approval'
  | 'paused'
  | 'cancelled'
  | 'dead_letter';

export type OrchestratorRunStatus =
  | 'queued'
  | 'running'
  | 'waiting_owner_approval'
  | 'paused'
  | 'paused_quota'
  | 'completed'
  | 'cancelled'
  | 'failed';

export type OrchestratorExecutionMode = 'autonomous_safe' | 'dry_run_plan' | 'customer_zero' | 'sandbox_app';

export interface OrchestratorEvidenceItem {
  id: string;
  kind: 'file_read' | 'file_write_sandbox' | 'test_output' | 'hash_digest' | 'blueprint' | 'review_diff' | 'adapter_probe';
  labelVi: string;
  value: string;
  verifiedAt: string;
  sha256?: string;
}

export interface OrchestratorTask {
  id: string;
  projectId: string;
  agentId: string;
  agentCode: string;
  titleVi: string;
  phase: 'research' | 'blueprint' | 'build' | 'test' | 'review' | 'docs' | 'owner_gate';
  executionKind: 'parallel' | 'sequential';
  dependencies: string[];
  input: Record<string, unknown>;
  output: Record<string, unknown> | null;
  status: OrchestratorTaskStatus;
  attempts: number;
  maxAttempts: number;
  timeoutMs: number;
  backoffMs: number;
  nextEligibleAt: string | null;
  workerId: string | null;
  leaseExpiresAt: string | null;
  heartbeatAt: string | null;
  idempotencyKey: string;
  error: string | null;
  remediationProposalVi: string | null;
  requiresOwnerApproval: boolean;
  ownerApprovalReasonVi: string | null;
  ownerApprovedBy: string | null;
  ownerApprovedAt: string | null;
  toolUsed: string | null;
  tokensUsed: number;
  evidence: OrchestratorEvidenceItem[];
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface OrchestratorBlueprint {
  id: string;
  idea: string;
  summaryVi: string;
  productName: string;
  targetProjectId: string;
  deliverablesVi: string[];
  riskFlags: string[];
  signatureTargetScore: number;
  designEngineNextVersion: '3.9.1';
  createdAt: string;
}

export interface OrchestratorCheckpoint {
  id: string;
  at: string;
  reason: 'created' | 'task_completed' | 'owner_gate' | 'paused' | 'quota_exhausted' | 'recovered' | 'rolled_back' | 'cancelled' | 'dead_letter' | 'completed';
  completedTaskIds: string[];
  activeTaskId: string | null;
  noteVi: string;
}

export interface OrchestratorDeadLetterEntry {
  id: string;
  taskId: string;
  runId: string;
  projectId: string;
  attempts: number;
  lastError: string;
  remediationProposalVi: string;
  movedAt: string;
}

export interface OrchestratorLogEntry {
  id: string;
  runId: string;
  taskId: string | null;
  at: string;
  level: 'info' | 'warn' | 'error' | 'success';
  source: string;
  messageVi: string;
}

export interface OrchestratorCostSnapshot {
  tokensUsed: number;
  tokenBudget: number;
  apiCallsUsed: number;
  apiCallsLimit: number;
  estimatedCostUsd: number;
  quotaExhausted: boolean;
  quotaReasonVi: string | null;
  autoUpgradeAllowed: false;
  freeTierPriority: true;
  updatedAt: string;
}

export interface SandboxArtifactPreview {
  artifactId: string;
  titleVi: string;
  sandboxDirName: string;
  files: Array<{ relativePath: string; bytes: number; sha256: string }>;
  previewHtml: string | null;
  diffSummary: string | null;
  testCommand: string;
  testPassed: boolean;
  testExitCode: number | null;
  testOutputSnippet: string;
  generatedAt: string;
}

export interface OrchestratorRun {
  id: string;
  schemaVersion: string;
  projectId: string;
  idea: string;
  mode: OrchestratorExecutionMode;
  status: OrchestratorRunStatus;
  idempotencyKey: string;
  concurrencyLimit: number;
  progressPct: number;
  blueprint: OrchestratorBlueprint;
  tasks: OrchestratorTask[];
  checkpoints: OrchestratorCheckpoint[];
  deadLetters: OrchestratorDeadLetterEntry[];
  logs: OrchestratorLogEntry[];
  cost: OrchestratorCostSnapshot;
  blockersVi: string[];
  previewArtifact: SandboxArtifactPreview | null;
  dnaScoreStatus: 'NOT_EVALUATED_NO_EVIDENCE' | 'PARTIAL_EVIDENCE';
  dnaNoteVi: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface OrchestratorState {
  schemaVersion: string;
  runs: OrchestratorRun[];
  lastAdapterProbe: ExecutionAdapterSpec[];
  lastAdapterProbeAt: string | null;
  totalTokensUsed: number;
  globalTokenBudget: number;
  globalApiCallsUsed: number;
  globalApiCallsLimit: number;
}

// --- V3.9.1: Signature Premium Design Engine ---

export type DesignIndustryId =
  | 'ecommerce'
  | 'erp'
  | 'realestate'
  | 'travel'
  | 'education'
  | 'recruitment'
  | 'finance'
  | 'news'
  | 'fnb'
  | 'saas'
  | 'logistics'
  | 'healthcare';

export interface DesignColorPalette {
  canvas: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
}

export interface DesignIndustryProfile {
  id: DesignIndustryId;
  nameVi: string;
  nameEn: string;
  keywords: string[];
  positioningArchetypeVi: string;
  personalityVi: string[];
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  lightPalette: DesignColorPalette;
  darkPalette: DesignColorPalette;
  layoutPatternVi: string;
  primaryFlowsVi: string[];
  keyMetricsVi: string[];
  photoDirectionVi: string;
}

export interface DesignBrandKit {
  id: string;
  projectCode: string | null;
  productName: string;
  industryId: DesignIndustryId;
  industryNameVi: string;
  preserveExistingCip: boolean;
  logoLocked: boolean;
  existingLogoUrl: string | null;
  positioningVi: string;
  targetAudienceVi: string;
  personalityVi: string[];
  visualLanguageVi: string;
  logoConceptVi: string;
  typography: {
    displayFont: string;
    bodyFont: string;
    monoFont: string;
    ruleVi: string;
  };
  lightPalette: DesignColorPalette;
  darkPalette: DesignColorPalette;
  iconographyVi: string;
  photographyDirectionVi: string;
  guidelinesVi: string[];
  createdAt: string;
}

export interface DesignSystemSpec {
  id: string;
  brandKitId: string;
  industryId: DesignIndustryId;
  supportsLightDark: true;
  spacingScalePx: number[];
  radiusMath: {
    outerPx: number;
    innerPx: number;
    containerPaddingPx: number;
  };
  breakpointsPx: {
    mobile: number;
    tablet: number;
    laptop: number;
    desktop: number;
    wide: number;
  };
  componentsVi: string[];
  interactionStatesVi: string[];
  oneScreenPatternVi: string;
  cssVariables: string;
  generatedAt: string;
}

export interface UxIntelligenceSpec {
  industryId: DesignIndustryId;
  personasVi: string[];
  journeyStagesVi: string[];
  informationArchitectureVi: string[];
  userFlowsVi: string[];
  frictionPointsVi: string[];
  accessibilityChecksVi: string[];
  conversionOpportunitiesVi: string[];
  oneScreenRulesVi: string[];
}

export interface VisualAssetSlot {
  id: string;
  labelVi: string;
  strategy: 'PRESERVE_OFFICIAL' | 'VECTOR_SVG' | 'EXISTING_OR_MANUAL' | 'CSS_SVG_COMPOSED';
  format: string;
  loading: 'eager' | 'lazy';
  status: 'AVAILABLE' | 'NEEDS_ASSET' | 'MANUAL_REQUIRED';
}

export interface VisualAssetPlan {
  brandKitId: string;
  imageGenerationCapability: 'CONFIGURED_NOT_LIVE_VERIFIED' | 'MANUAL_REQUIRED';
  honestNoteVi: string;
  slots: VisualAssetSlot[];
  optimizationPoliciesVi: string[];
}

export interface DesignReviewAgentMapping {
  roleKey: string;
  titleVi: string;
  mappedAgentId: string;
  mappedAgentCode: string;
  focusVi: string;
  outputSchemaVi: string;
  evidenceRequiredVi: string;
}

export interface SignatureQualityCriterion {
  id: string;
  labelVi: string;
  labelEn: string;
  maxPoints: number;
  evidenceRequiredVi: string;
}

export interface SignatureQualityEvaluationItem {
  criterionId: string;
  labelVi: string;
  score: number | null;
  maxPoints: number;
  status: 'VERIFIED' | 'NOT_EVALUATED';
  evidenceRef: string | null;
  noteVi: string;
}

export interface SignatureQualityEvaluation {
  id: string;
  schemaVersion: string;
  evaluatedAt: string;
  targetScore: number;
  totalMaxPoints: number;
  verifiedScore: number | null;
  evaluatedWeightPct: number;
  status: 'PASSED_SIGNATURE' | 'PARTIAL_EVIDENCE' | 'BELOW_TARGET' | 'NOT_EVALUATED' | 'DISQUALIFIED';
  disqualified: boolean;
  disqualifiersVi: string[];
  meetsSignatureTarget: boolean;
  items: SignatureQualityEvaluationItem[];
}

export interface DesignImprovementIteration {
  iteration: number;
  phasesCompleted: string[];
  tokensUsed: number;
  checkpointId: string;
  scoreSnapshot: number | null;
  status: 'passed' | 'checkpoint_saved';
  noteVi: string;
  at: string;
}

export interface DesignImprovementRun {
  id: string;
  brandKitId: string;
  projectCode: string | null;
  maxIterations: number;
  iterationsCompleted: number;
  tokenBudget: number;
  tokensUsed: number;
  autoUpgradeAllowed: false;
  stopReason: 'target_reached' | 'max_iterations_reached' | 'token_budget_exhausted';
  finalStatus: SignatureQualityEvaluation['status'];
  finalScore: number | null;
  iterations: DesignImprovementIteration[];
  startedAt: string;
  completedAt: string;
}

export interface DesignStudioState {
  schemaVersion: string;
  brandKits: DesignBrandKit[];
  designSystems: DesignSystemSpec[];
  uxReports: UxIntelligenceSpec[];
  assetPlans: VisualAssetPlan[];
  qualityReports: SignatureQualityEvaluation[];
  improvementRuns: DesignImprovementRun[];
}

// --- V3.9.2: Autonomous Software Factory — End-to-End 16-Stage Execution ---

export type FactoryStageStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'waiting_owner_approval'
  | 'blocked'
  | 'failed'
  | 'repaired';

export type FactoryRunStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'paused_quota'
  | 'waiting_owner_approval'
  | 'completed_sandbox'
  | 'completed_with_blockers'
  | 'failed'
  | 'cancelled';

export interface FactoryStageEvidence {
  kind: 'file_read' | 'file_write_sandbox' | 'syntax_check' | 'test_output' | 'security_scan' | 'browser_qa' | 'hash_digest' | 'design_token' | 'blocker';
  labelVi: string;
  value: string;
  sha256?: string;
  verifiedAt: string;
}

export interface FactoryStageRecord {
  stageNumber: number; // 1..16
  code: string;
  titleVi: string;
  titleEn: string;
  agentIds: string[];
  agentCodes: string[];
  status: FactoryStageStatus;
  acceptanceCriteriaVi: string;
  outputSummaryVi: string;
  artifacts: string[];
  evidence: FactoryStageEvidence[];
  blockerVi: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  attempts: number;
}

export interface FactoryArtifactFile {
  relativePath: string;
  category: 'frontend' | 'backend' | 'database' | 'test' | 'docs' | 'diff' | 'config';
  bytes: number;
  sha256: string;
}

export interface FactoryRepairAttempt {
  attempt: number;
  detectedError: string;
  fixAppliedVi: string;
  retestPassed: boolean;
  at: string;
}

export interface FactorySecurityScanResult {
  passed: boolean;
  findings: Array<{ file: string; rule: string; severity: 'critical' | 'high' | 'medium'; message: string }>;
  checkedFiles: number;
  checkedAt: string;
}

export interface FactoryBrowserQaResult {
  executed: boolean;
  engine: string;
  desktopOverflowX: boolean | null;
  mobileOverflowX: boolean | null;
  consoleErrors: number | null;
  pageErrors: number | null;
  interactiveChecksPassed: boolean | null;
  screenshotPaths: string[];
  noteVi: string;
  checkedAt: string;
}

export interface FactoryLogEntry {
  id: string;
  at: string;
  level: 'info' | 'warn' | 'error' | 'success';
  stageNumber: number | null;
  agentCode: string;
  messageVi: string;
}

export interface FactoryCheckpoint {
  id: string;
  at: string;
  completedStageNumber: number;
  reason: 'created' | 'stage_completed' | 'paused' | 'owner_gate' | 'quota_exhausted' | 'repaired' | 'completed' | 'cancelled';
  noteVi: string;
}

export interface FactoryPipelineRun {
  id: string;
  schemaVersion: string;
  idea: string;
  productName: string;
  projectCode: string | null;
  isCustomerZero: boolean;
  industryId: DesignIndustryId;
  industryNameVi: string;
  sandboxDirName: string;
  idempotencyKey: string;
  status: FactoryRunStatus;
  currentStageNumber: number;
  progressPct: number;
  demoDataLabeled: boolean;
  productionMutated: false;
  existingProjectsTouched: false;
  stages: FactoryStageRecord[];
  files: FactoryArtifactFile[];
  unifiedDiff: string;
  prPackageMarkdown: string;
  setupChecklistMarkdown: string;
  syntaxChecksPassed: boolean;
  testsPassed: boolean;
  testCommand: string;
  testExitCode: number | null;
  testOutputSnippet: string;
  securityScan: FactorySecurityScanResult | null;
  browserQa: FactoryBrowserQaResult | null;
  repairHistory: FactoryRepairAttempt[];
  designTokensCss: string;
  brandKit: DesignBrandKit | null;
  signatureEvaluation: SignatureQualityEvaluation | null;
  ownerApprovalRequired: boolean;
  ownerApprovedBy: string | null;
  ownerApprovedAt: string | null;
  blockersVi: string[];
  freeTierRecommendationsVi: string[];
  tokensUsed: number;
  tokenBudget: number;
  autoUpgradeAllowed: false;
  checkpoints: FactoryCheckpoint[];
  logs: FactoryLogEntry[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface FactoryCapabilityMatrixItem {
  capabilityId: string;
  labelVi: string;
  status: 'REAL_EXECUTABLE' | 'CONFIGURED_NOT_LIVE_VERIFIED' | 'BLOCKED_MISSING_ENV' | 'MANUAL_OWNER_GATE';
  evidenceVi: string;
  freeTierPathVi: string;
}

export interface FactoryV392State {
  schemaVersion: string;
  runs: FactoryPipelineRun[];
  totalTokensUsed: number;
  globalTokenBudget: number;
  autoUpgradeAllowed: false;
}

// ===========================================================================
// V4.0: REAL AUTONOMOUS SOFTWARE FACTORY — IDEA TO PRODUCTION
// ===========================================================================

export type V400IndustryId =
  | 'ecommerce'
  | 'realestate'
  | 'travel'
  | 'fnb'
  | 'education'
  | 'recruitment'
  | 'logistics'
  | 'manufacturing'
  | 'enterprise_admin'
  | 'crm'
  | 'erp'
  | 'marketplace'
  | 'affiliate'
  | 'professional_services'
  | 'media'
  | 'finance'
  | 'project_management'
  | 'saas'
  | 'retail_chain'
  | 'custom';

export type V400LayoutArchetype =
  | 'editorial_storefront'
  | 'architectural_studio'
  | 'edtech_discovery'
  | 'operations_command'
  | 'kanban_workspace'
  | 'personal_portfolio'
  | 'food_discovery';

export interface V400EntityField {
  name: string;
  type: 'text' | 'number' | 'currency' | 'date' | 'status' | 'boolean' | 'email';
  labelVi: string;
  labelEn: string;
}

export interface V400EntitySpec {
  id: string;
  tableName: string;
  labelVi: string;
  labelEn: string;
  fields: V400EntityField[];
}

export type V400CustomerZeroSlot =
  | 'A_REAL_ESTATE'
  | 'B_COFFEE_ECOMMERCE'
  | 'C_EDUCATION'
  | 'D_RETAIL_CHAIN';

export interface V400AiExecutionMeta {
  requested: boolean;
  status: 'not_requested' | 'success' | 'failed' | 'fallback_confirmed' | 'fallback_blocked';
  model: string | null;
  selectionSource: 'env_override' | 'auto_discovery' | 'explicit' | null;
  latencyMs: number | null;
  errorCode: string | null;
  fallbackReasonVi: string | null;
  remediationVi: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  executedAt: string | null;
}

export interface V400RequirementTraceItem {
  id: string;
  capabilityKey: string;
  requirementVi: string;
  source: 'original_idea' | 'ai_extracted' | 'industry_baseline';
  screenVi: string;
  uiComponent: string;
  entityTable: string;
  apiEndpoint: string;
  businessRuleVi: string;
  roleAccess: string;
  testCoverageRef: string;
  status: 'implemented' | 'partial' | 'missing';
}

export interface V400IdeaFidelityCriterion {
  id: 'brand_name' | 'industry' | 'target_audience' | 'features' | 'data_model' | 'workflows' | 'ui_archetype' | 'language' | 'deploy_constraints';
  labelVi: string;
  status: 'PASS' | 'FAIL' | 'PARTIAL';
  expectedVi: string;
  actualVi: string;
  evidenceVi: string;
}

export interface V400IdeaFidelityGate {
  engineVersion: string;
  status: 'IDEA_MATCHED' | 'PARTIAL_MATCH' | 'MISMATCH_BLOCKED';
  matchedCount: number;
  totalCount: number;
  requirementCoveragePct: number;
  mismatchReasonsVi: string[];
  repairActionsVi: string[];
  criteria: V400IdeaFidelityCriterion[];
  evaluatedAt: string;
}

export interface V400ReadinessFlags {
  dagCompleted: boolean;
  ideaMatched: boolean;
  qaPassed: boolean;
  releaseReady: boolean;
}

/** V4.1.0: 8 strictly separated evidence-based Quality Gate flags. */
export interface V410QualityGateFlags {
  ideaMatched: boolean;
  codeGenerated: boolean;
  buildPassed: boolean;
  functionalQaPassed: boolean;
  securityPassed: boolean;
  premiumUxVerified: boolean;
  deploymentReady: boolean;
  productionVerified: boolean;
}

export type V410QueueJobStatus =
  | 'queued'
  | 'claimed'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'dead_letter'
  | 'cancelled';

export interface V410WorkerExecutionEvidence {
  bundleSha256: string;
  fileCount: number;
  totalBytes: number;
  syntaxChecksPassed: boolean;
  unitTestsPassed: boolean;
  unitTestExitCode: number | null;
  securityScanPassed: boolean;
  criticalFindings: number;
  rlsPolicyCheckPassed: boolean;
  ideaFidelityStatus: V400IdeaFidelityGate['status'];
  executedBy: string;
  verifiedAt: string;
}

export interface V410WorkerQueueJob {
  id: string;
  runId: string | null;
  idempotencyKey: string;
  idea: string;
  productNameOverride: string | null;
  industryId: V400IndustryId | null;
  customerZeroSlot: V400CustomerZeroSlot | null;
  useAi: boolean;
  confirmFallback: boolean;
  status: V410QueueJobStatus;
  attempts: number;
  maxAttempts: number;
  maxRuntimeMs: number;
  maxTokenBudget: number;
  maxCostUsd: number;
  tokensUsed: number;
  workerId: string | null;
  leaseExpiresAt: string | null;
  heartbeatAt: string | null;
  lastCheckpointId: string | null;
  artifactDigest: string | null;
  executionEvidence: V410WorkerExecutionEvidence | null;
  lastError: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface V410DeadLetterEntry {
  id: string;
  jobId: string;
  runId: string | null;
  attempts: number;
  lastError: string;
  remediationVi: string;
  movedAt: string;
}

export interface V410WorkerQueueState {
  engineVersion: string;
  jobs: V410WorkerQueueJob[];
  deadLetters: V410DeadLetterEntry[];
  lastRecoveredAt: string | null;
  totalClaims: number;
  totalCompletedVerified: number;
  totalRejectedSynthetic: number;
}

export interface V400ProductSpecification {
  id: string;
  idea: string;
  productName: string;
  brandSource?: 'user_explicit' | 'customer_zero_preset' | 'industry_generic' | 'custom_extracted';
  industryId: V400IndustryId;
  industryNameVi: string;
  industryNameEn: string;
  industryConfidence?: number;
  industryCandidates?: Array<{ id: V400IndustryId; score: number; matchedKeywords: string[] }>;
  requiredCapabilities?: string[];
  traceabilityMatrix?: V400RequirementTraceItem[];
  aiExecution?: V400AiExecutionMeta;
  layoutArchetype: V400LayoutArchetype;
  marketVi: string;
  targetAudienceVi: string;
  userNeedsVi: string[];
  userBehaviorsVi: string[];
  businessModelVi: string;
  competitorNoteVi: string;
  marketResearchMode: 'heuristic_local' | 'ai_enriched';
  workflowsVi: string[];
  entities: V400EntitySpec[];
  roles: Array<{ roleKey: string; labelVi: string; permissionsVi: string[] }>;
  featuresVi: string[];
  integrationsRecommended: string[];
  estimatedMonthlyCostUsd: number;
  costPlanVi: string;
  acceptanceCriteriaVi: string[];
  clarifyingQuestionsVi: string[];
  brand: {
    displayFont: string;
    bodyFont: string;
    monoFont: string;
    lightCanvas: string;
    lightSurface: string;
    lightBorder: string;
    lightText: string;
    lightMuted: string;
    lightAccent: string;
    lightAccentText: string;
    darkCanvas: string;
    darkSurface: string;
    darkBorder: string;
    darkText: string;
    darkMuted: string;
    darkAccent: string;
    darkAccentText: string;
    taglineVi: string;
    taglineEn: string;
    radiusPx: number;
  };
  generationMode: 'ai_provider' | 'template_fallback';
  createdAt: string;
}

export type V400DagNodeStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'repaired'
  | 'blocked'
  | 'failed'
  | 'cancelled';

export interface V400DagNode {
  id: string;
  wave: number;
  agentId: string;
  agentCode: string;
  agentNameVi: string;
  taskTitleVi: string;
  dependsOn: string[];
  inputSummaryVi: string;
  outputSummaryVi: string;
  completionConditionVi: string;
  status: V400DagNodeStatus;
  attempts: number;
  maxAttempts: number;
  timeoutMs: number;
  durationMs: number | null;
  evidenceVi: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface V400DurableArtifact {
  id: string;
  runId: string;
  relativePath: string;
  category: 'frontend' | 'backend' | 'database' | 'test' | 'docs' | 'config' | 'workflow';
  bytes: number;
  sha256: string;
  persistedInRegistry: boolean;
  contentPreview: string;
  createdAt: string;
}

export interface V400SignatureCriterion {
  id: 'brand_ui' | 'ux' | 'business_logic' | 'performance' | 'security' | 'responsive_a11y' | 'docs_handoff';
  labelVi: string;
  maxPoints: number;
  score: number | null;
  status: 'VERIFIED' | 'NOT_EVALUATED';
  evidenceRef: string | null;
  rubricVi: string;
}

export interface V400SignatureGate95 {
  schemaVersion: string;
  targetScore: 95;
  totalMaxPoints: 100;
  verifiedScore: number | null;
  evaluatedWeightPct: number;
  status: 'PASSED_SIGNATURE' | 'PARTIAL_EVIDENCE' | 'BELOW_TARGET' | 'DISQUALIFIED' | 'NOT_EVALUATED';
  disqualified: boolean;
  disqualifiersVi: string[];
  criteria: V400SignatureCriterion[];
  evaluatedAt: string;
}

export interface V400QaSummary {
  syntaxChecksPassed: boolean;
  unitTestsPassed: boolean;
  unitTestExitCode: number | null;
  unitTestOutputSnippet: string;
  apiTestsPassed: boolean;
  securityScanPassed: boolean;
  securityFindings: Array<{ file: string; rule: string; severity: 'critical' | 'high' | 'medium'; message: string }>;
  rlsPolicyCheckPassed: boolean;
  tenantIsolationNoteVi: string;
  localizationCheckPassed: boolean;
  selfRepairAttempts: Array<{ attempt: number; error: string; fixVi: string; retestPassed: boolean; at: string }>;
  playwrightVerified: boolean;
  desktopOverflowX: boolean | null;
  mobileOverflowX: boolean | null;
  consoleErrors: number | null;
  screenshots: string[];
}

export interface V400ImprovementProposal {
  id: string;
  runId: string | null;
  projectCode: string | null;
  category: 'ux' | 'performance' | 'security' | 'feature' | 'localization';
  severity: 'low' | 'medium' | 'high';
  titleVi: string;
  rationaleVi: string;
  suggestedActionVi: string;
  status: 'proposed' | 'approved' | 'applied_sandbox' | 'dismissed';
  createdAt: string;
}

export interface V400WorkerLease {
  workerId: string;
  leaseExpiresAt: string;
  heartbeatAt: string;
  attempt: number;
  maxAttempts: number;
  lastCheckpointId: string | null;
}

export interface V400RunRecord {
  id: string;
  schemaVersion: string;
  engineVersion?: string;
  idempotencyKey: string;
  customerZeroSlot: V400CustomerZeroSlot | null;
  spec: V400ProductSpecification;
  status: 'queued' | 'running' | 'paused' | 'waiting_owner_approval' | 'completed_sandbox' | 'completed_with_blockers' | 'failed' | 'cancelled';
  progressPct: number;
  generationMode: 'ai_provider' | 'template_fallback';
  aiExecution?: V400AiExecutionMeta;
  ideaFidelityGate?: V400IdeaFidelityGate;
  readinessFlags?: V400ReadinessFlags;
  qualityGateFlags?: V410QualityGateFlags;
  artifactBundleDigest?: string | null;
  workerLease?: V400WorkerLease | null;
  demoDataLabeled: true;
  existingProjectsTouched: false;
  productionMutated: false;
  autoUpgradeAllowed: false;
  dagNodes: V400DagNode[];
  artifacts: V400DurableArtifact[];
  qa: V400QaSummary;
  signatureGate: V400SignatureGate95;
  blockersVi: string[];
  setupChecklistVi: string[];
  workerWorkflowYamlPath: string;
  ownerApprovedBy: string | null;
  ownerApprovedAt: string | null;
  checkpoints: Array<{ id: string; at: string; completedNodes: number; reason: string }>;
  logs: Array<{ id: string; at: string; level: 'info' | 'warn' | 'error' | 'success'; agentCode: string; messageVi: string }>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface V400ServiceReadinessItem {
  id: 'github' | 'vercel' | 'supabase' | 'neon' | 'gemini';
  name: string;
  roleVi: string;
  liveStatus: 'LIVE' | 'STALE' | 'OFFLINE' | 'BLOCKED' | 'UNKNOWN';
  envPresent: boolean;
  requiredEnvNames: string[];
  freeTierPlanVi: string;
  noteVi: string;
}

export interface V400PortfolioReportSlot {
  slotTimeVn: '08:30' | '13:30' | '21:00';
  labelVi: string;
  mode: 'read_only_snapshot';
  lastPreparedAt: string | null;
  summaryVi: string;
}

export interface FactoryV400State {
  schemaVersion: string;
  runs: V400RunRecord[];
  improvements: V400ImprovementProposal[];
  totalRunsCompleted: number;
  durableRegistryCount: number;
  globalTokenBudget: number;
  totalTokensUsed: number;
  autoUpgradeAllowed: false;
  reportSlotsVn: V400PortfolioReportSlot[];
  workerQueue?: V410WorkerQueueState;
}
