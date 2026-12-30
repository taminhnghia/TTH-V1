import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { redactSecrets } from './security.ts';
import type {
  AutomationJob,
  AutomationJobServiceStep,
  ConnectClientScope,
  GoLiveReadinessReport,
  GoLiveReadinessState,
  HubStore,
  AutomationCheckpoint,
  Project,
  ProjectConfigDiffReport,
  ProviderAccountConnection,
  ServiceAdapterContract,
  SmartMapping6Class,
  VerificationEvidenceRecord,
  VerificationLadderLevel,
} from './src/types.ts';

export const V340_SCHEMA_VERSION = '3.8.2.1';

export const ONE_CLICK_PIPELINE_STAGES = [
  'DISCOVER',
  'MATCH',
  'VALIDATE',
  'PLAN',
  'AUTHORIZE',
  'CONNECT',
  'CONFIGURE',
  'VERIFY',
  'SYNC',
  'REPORT',
] as const;

export type OneClickStage = (typeof ONE_CLICK_PIPELINE_STAGES)[number];

// --- TH68: Evidence-based workspace package & stack reader (zero guessing!) ---

export interface WorkspaceSourceEvidence {
  sourceVersion: string | null;
  detectedStack: string[];
  evidenceSource: string;
  readAt: string;
  confidence: 'VERIFIED' | 'UNKNOWN';
  unknownReason?: string;
}

export function readWorkspacePackageEvidence(
  workspaceRoot = process.cwd()
): WorkspaceSourceEvidence {
  const pkgPath = path.join(workspaceRoot, 'package.json');
  const readAt = new Date().toISOString();
  try {
    if (!fs.existsSync(pkgPath)) {
      return {
        sourceVersion: null,
        detectedStack: [],
        evidenceSource: 'package.json (missing)',
        readAt,
        confidence: 'UNKNOWN',
        unknownReason: 'Không tìm thấy package.json trong workspace hiện tại.',
      };
    }
    const raw = fs.readFileSync(pkgPath, 'utf8');
    const pkg = JSON.parse(raw) as {
      version?: string;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = new Set([
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
    ]);
    const stack: string[] = [];
    if (deps.has('react')) stack.push('React');
    if (deps.has('vite')) stack.push('Vite');
    if (deps.has('next')) stack.push('Next.js');
    if (deps.has('express')) stack.push('Express');
    if (deps.has('typescript')) stack.push('TypeScript');
    if (deps.has('tailwindcss') || deps.has('@tailwindcss/vite')) stack.push('Tailwind CSS');
    if (deps.has('@google/genai')) stack.push('Gemini SDK');
    if (deps.has('recharts')) stack.push('Recharts');
    if (deps.has('@playwright/test')) stack.push('Playwright');
    if (deps.has('@supabase/supabase-js')) stack.push('Supabase JS');
    return {
      sourceVersion: typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : null,
      detectedStack: stack,
      evidenceSource: 'package.json (local verified)',
      readAt,
      confidence: stack.length > 0 || Boolean(pkg.version) ? 'VERIFIED' : 'UNKNOWN',
    };
  } catch (err) {
    return {
      sourceVersion: null,
      detectedStack: [],
      evidenceSource: 'package.json (unreadable)',
      readAt,
      confidence: 'UNKNOWN',
      unknownReason: err instanceof Error ? err.message : 'Không đọc được package.json.',
    };
  }
}

export function detectStackFromDependencies(
  depsInput: Record<string, unknown> | string[] | null | undefined
): { stack: string[]; confidence: 'VERIFIED' | 'UNKNOWN'; note: string } {
  const keys = Array.isArray(depsInput)
    ? depsInput.map((k) => String(k).toLowerCase())
    : depsInput && typeof depsInput === 'object'
    ? Object.keys(depsInput).map((k) => k.toLowerCase())
    : [];
  if (keys.length === 0) {
    return {
      stack: [],
      confidence: 'UNKNOWN',
      note: 'Chưa có bằng chứng package.json hoặc file cấu hình để xác minh stack.',
    };
  }
  const has = (name: string) => keys.includes(name);
  const stack: string[] = [];
  if (has('react')) stack.push('React');
  if (has('vite')) stack.push('Vite');
  if (has('next')) stack.push('Next.js');
  if (has('express')) stack.push('Express');
  if (has('typescript')) stack.push('TypeScript');
  if (has('tailwindcss') || has('@tailwindcss/vite')) stack.push('Tailwind CSS');
  if (has('@supabase/supabase-js')) stack.push('Supabase JS');
  if (has('@google/genai')) stack.push('Gemini SDK');
  if (has('vue')) stack.push('Vue');
  if (has('svelte')) stack.push('Svelte');
  if (has('prisma') || has('@prisma/client')) stack.push('Prisma');
  if (has('drizzle-orm')) stack.push('Drizzle');
  if (stack.length === 0) {
    return {
      stack: [],
      confidence: 'UNKNOWN',
      note: 'Đã đọc danh sách dependencies nhưng chưa nhận diện được framework chính.',
    };
  }
  return {
    stack,
    confidence: 'VERIFIED',
    note: `Đã xác minh từ package.json (${stack.length} thành phần).`,
  };
}

// --- TH63: Universal Service Hub standardized adapter catalog ---

export function getUniversalServiceAdapters(): ServiceAdapterContract[] {
  return [
    {
      id: 'github',
      name: 'GitHub',
      category: 'source_control',
      integrationMode: 'api_live',
      capabilities: ['discovery', 'repo_metadata', 'branch_check', 'commit_sha', 'ci_status', 'package_json_read'],
      authMethod: 'personal_access_token_or_app',
      requiredScopes: ['repo:read', 'metadata:read', 'actions:read'],
      readOps: ['listRepos', 'getRepo', 'getBranch', 'getPackageJson', 'getWorkflowRuns'],
      writeOps: ['createPullRequest_requires_approval'],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'live_api_probe',
      rateLimitPolicy: '5000 req/hr (respect x-ratelimit-remaining & backoff)',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['oauth_consent', 'new_scope', 'delete_repo'],
      manualNote: null,
    },
    {
      id: 'firebase',
      name: 'Firebase',
      category: 'multi_cloud_platform',
      integrationMode: 'contract_ready',
      capabilities: ['source_detection', 'project_metadata', 'hosting_config_read'],
      authMethod: 'workload_identity_oidc_or_oauth',
      requiredScopes: ['firebase.projects.get'],
      readOps: ['detectFromRepo', 'getProjectMetadata'],
      writeOps: [],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'config_and_metadata',
      rateLimitPolicy: 'Google Cloud project quota',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['oauth_consent', 'new_scope', 'production_risk'],
      manualNote: 'Không tự tạo Firebase Project. Không lưu service account private key.',
    },
    {
      id: 'firestore',
      name: 'Cloud Firestore',
      category: 'database',
      integrationMode: 'contract_ready',
      capabilities: ['source_detection', 'database_id_metadata'],
      authMethod: 'workload_identity_oidc_or_admin_sdk',
      requiredScopes: ['datastore.databases.get'],
      readOps: ['detectFromRepo', 'getDatabaseMetadata'],
      writeOps: [],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'metadata_only',
      rateLimitPolicy: 'Spark free tier / Blaze requires approval',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['cost_approval', 'production_risk', 'delete_resource'],
      manualNote: 'Không tự sửa Firestore Rules hoặc dữ liệu Production.',
    },
    {
      id: 'firebase_auth',
      name: 'Firebase Authentication',
      category: 'auth',
      integrationMode: 'contract_ready',
      capabilities: ['source_detection', 'client_admin_separation'],
      authMethod: 'firebase_client_or_admin',
      requiredScopes: ['firebaseauth.configs.get'],
      readOps: ['detectFromRepo'],
      writeOps: [],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'config_only',
      rateLimitPolicy: 'Free tier default',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['new_scope', 'production_risk'],
      manualNote: 'Tách biệt cấu hình Firebase Client và Admin SDK.',
    },
    {
      id: 'firebase_storage',
      name: 'Firebase Storage',
      category: 'storage',
      integrationMode: 'contract_ready',
      capabilities: ['source_detection', 'bucket_metadata'],
      authMethod: 'workload_identity_oidc',
      requiredScopes: ['storage.buckets.get'],
      readOps: ['detectFromRepo'],
      writeOps: [],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'metadata_only',
      rateLimitPolicy: 'Free tier default',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['cost_approval', 'delete_resource'],
      manualNote: 'Không tự thay đổi bucket policy.',
    },
    {
      id: 'google_cloud',
      name: 'Google Cloud Project / IAM / WIF',
      category: 'cloud_infrastructure',
      integrationMode: 'contract_ready',
      capabilities: ['project_id_detection', 'iam_read_contract', 'wif_oidc_reference'],
      authMethod: 'workload_identity_federation_oidc',
      requiredScopes: ['cloudresourcemanager.projects.get'],
      readOps: ['detectProjectIdFromFirebaserc'],
      writeOps: [],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'metadata_only',
      rateLimitPolicy: 'GCP default quota',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['new_scope', 'production_risk', 'cost_approval'],
      manualNote: 'Ưu tiên Workload Identity Federation/OIDC, không lưu private key JSON.',
    },
    {
      id: 'vercel',
      name: 'Vercel',
      category: 'deployment',
      integrationMode: 'api_live',
      capabilities: ['team_discovery', 'project_lookup', 'deployment_status', 'domain_sync', 'env_names_only'],
      authMethod: 'bearer_token_team_scoped',
      requiredScopes: ['team:read', 'project:read', 'deployment:read'],
      readOps: ['listTeamProjects', 'getProjectByName', 'listDeployments', 'listEnvNames'],
      writeOps: ['setEnvVar_requires_approval', 'triggerDeploy_requires_approval'],
      supportsDiscovery: true,
      supportsConfig: true,
      healthCheckMode: 'live_api_probe',
      rateLimitPolicy: 'team-scoped pagination (limit=20, max 10 pages, retry 429)',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['production_deploy', 'billing_upgrade', 'delete_project'],
      manualNote: null,
    },
    {
      id: 'supabase',
      name: 'Supabase',
      category: 'database_auth',
      integrationMode: 'api_live',
      capabilities: ['db_health', 'snapshot_persistence', 'auth_capabilities', 'storage_capabilities', 'migration_status'],
      authMethod: 'service_role_and_anon_server_env',
      requiredScopes: ['db:read_write', 'auth:verify', 'rls:enforced'],
      readOps: ['checkHealth', 'readSnapshot', 'checkAuthConfig', 'checkMigrationStatus'],
      writeOps: ['writeSnapshot', 'applyMigration_requires_approval'],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'live_db_probe',
      rateLimitPolicy: 'fail-closed atomic optimistic lock',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['schema_migration', 'destructive_data', 'billing_upgrade'],
      manualNote: null,
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      category: 'ai_gateway',
      integrationMode: 'api_live',
      capabilities: ['model_discovery', 'generate_content', 'structured_json', 'token_tracking'],
      authMethod: 'server_api_key_header',
      requiredScopes: ['generativelanguage:models_read', 'generateContent'],
      readOps: ['discoverModels', 'liveProbe'],
      writeOps: ['generateBlueprint', 'runAudit', 'runAiTask'],
      supportsDiscovery: true,
      supportsConfig: false,
      healthCheckMode: 'live_api_probe',
      rateLimitPolicy: '12s probe timeout, 0 retry on probe, 5-min model cache, free-tier Flash priority',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['billing_upgrade', 'paid_model_enable'],
      manualNote: null,
    },
    {
      id: 'google_ai_studio',
      name: 'Google AI Studio',
      category: 'ai_factory',
      integrationMode: 'manual_handoff',
      capabilities: ['prompt_pack_export', 'manual_handoff'],
      authMethod: 'manual_owner_session',
      requiredScopes: [],
      readOps: [],
      writeOps: ['exportSuperMegaPrompt'],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'manual_handoff',
      rateLimitPolicy: 'n/a',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['manual_execution'],
      manualNote: 'Sử dụng Super Mega Prompt Handoff — chưa có API tự động hóa workspace AI Studio.',
    },
    {
      id: 'openai',
      name: 'OpenAI',
      category: 'ai_gateway',
      integrationMode: 'manual_handoff',
      capabilities: ['chat_completions_optional'],
      authMethod: 'server_api_key',
      requiredScopes: ['models:read'],
      readOps: ['checkConfigured'],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'env_presence_check',
      rateLimitPolicy: 'disabled_unless_owner_configured',
      costPolicy: 'requires_approval',
      humanCheckpoints: ['billing_upgrade', 'api_key_setup'],
      manualNote: 'Chỉ kích hoạt khi Owner cấu hình OPENAI_API_KEY và phê duyệt ngân sách.',
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude',
      category: 'ai_gateway',
      integrationMode: 'manual_handoff',
      capabilities: ['messages_optional'],
      authMethod: 'server_api_key',
      requiredScopes: ['messages'],
      readOps: ['checkConfigured'],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'env_presence_check',
      rateLimitPolicy: 'disabled_unless_owner_configured',
      costPolicy: 'requires_approval',
      humanCheckpoints: ['billing_upgrade', 'api_key_setup'],
      manualNote: 'Chỉ kích hoạt khi Owner cấu hình ANTHROPIC_API_KEY và phê duyệt ngân sách.',
    },
    {
      id: 'google_drive',
      name: 'Google Drive',
      category: 'storage_docs',
      integrationMode: 'manual_handoff',
      capabilities: ['drive_registry_metadata'],
      authMethod: 'oauth_client_pending',
      requiredScopes: ['drive.readonly'],
      readOps: [],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'manual_handoff',
      rateLimitPolicy: 'n/a',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['oauth_consent', 'new_scope'],
      manualNote: 'Giữ chế độ HOLD/MANUAL_HANDOFF cho đến khi Owner cấp OAuth Drive.',
    },
    {
      id: 'google_sheets',
      name: 'Google Sheets',
      category: 'storage_docs',
      integrationMode: 'manual_handoff',
      capabilities: ['sheet_export_contract'],
      authMethod: 'oauth_client_pending',
      requiredScopes: ['spreadsheets.readonly'],
      readOps: [],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'manual_handoff',
      rateLimitPolicy: 'n/a',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['oauth_consent', 'new_scope'],
      manualNote: 'Chờ cấu hình OAuth hoặc đồng bộ qua VinaSheet API Contract.',
    },
    {
      id: 'vinaoffice',
      name: 'VinaOffice',
      category: 'tim_ecosystem',
      integrationMode: 'contract_ready',
      capabilities: ['doc_search', 'doc_upsert', 'project_doc_link', 'version_history'],
      authMethod: 'scoped_service_token_hmac',
      requiredScopes: ['connect:docs.read', 'connect:docs.write'],
      readOps: ['searchDocuments', 'getDocumentVersions'],
      writeOps: ['createOrUpdateDocument', 'linkDocumentToProject'],
      supportsDiscovery: false,
      supportsConfig: true,
      healthCheckMode: 'contract_ready',
      rateLimitPolicy: '60 req/min per tenant',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['permission_change', 'endpoint_activation'],
      manualNote: 'Đã sẵn sàng API Contract TH72; chờ VinaOffice bật endpoint tương thích.',
    },
    {
      id: 'vinasheet',
      name: 'VinaSheet',
      category: 'tim_ecosystem',
      integrationMode: 'contract_ready',
      capabilities: ['sheet_read', 'sheet_write_scoped', 'master_data_sync', 'report_sync'],
      authMethod: 'scoped_service_token_hmac',
      requiredScopes: ['connect:sheets.read', 'connect:sheets.write'],
      readOps: ['readSheetRange', 'pullMasterData'],
      writeOps: ['writeSheetRows', 'syncReport'],
      supportsDiscovery: false,
      supportsConfig: true,
      healthCheckMode: 'contract_ready',
      rateLimitPolicy: '60 req/min per tenant',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['permission_change', 'endpoint_activation'],
      manualNote: 'Đã sẵn sàng API Contract TH72; có thể dùng làm nguồn Master Data khi kích hoạt.',
    },
    {
      id: 'socivi',
      name: 'SOCIVI',
      category: 'tim_ecosystem',
      integrationMode: 'contract_ready',
      capabilities: ['media_plan_handoff', 'content_draft', 'asset_handoff', 'schedule', 'publish_evidence_sync'],
      authMethod: 'scoped_service_token_hmac',
      requiredScopes: ['connect:socivi.draft', 'connect:socivi.report'],
      readOps: ['getPostStatus', 'getPublishReport', 'getPermalink'],
      writeOps: ['sendMediaPlan', 'createDraft', 'attachMediaAssets'],
      supportsDiscovery: false,
      supportsConfig: true,
      healthCheckMode: 'contract_ready',
      rateLimitPolicy: '30 req/min per tenant',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['public_publish', 'endpoint_activation'],
      manualNote: 'Đã sẵn sàng API Contract TH73; không tự đăng công khai khi chưa có bằng chứng.',
    },
    {
      id: 'n8n',
      name: 'n8n',
      category: 'automation',
      integrationMode: 'manual_handoff',
      capabilities: ['webhook_handoff'],
      authMethod: 'signed_webhook',
      requiredScopes: ['webhook:trigger'],
      readOps: [],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: true,
      healthCheckMode: 'manual_handoff',
      rateLimitPolicy: 'n/a',
      costPolicy: 'zero_cost_default',
      humanCheckpoints: ['webhook_secret_setup'],
      manualNote: 'Cấu hình URL webhook qua secret môi trường phía máy chủ.',
    },
    {
      id: 'postiz',
      name: 'Postiz (External Adapter)',
      category: 'external_social',
      integrationMode: 'manual_handoff',
      capabilities: ['external_social_scheduler'],
      authMethod: 'external_api_key',
      requiredScopes: ['posts:schedule'],
      readOps: [],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'manual_handoff',
      rateLimitPolicy: 'external provider limits',
      costPolicy: 'unknown',
      humanCheckpoints: ['public_publish', 'cost_approval'],
      manualNote: 'Postiz là adapter bên ngoài (không phải ứng dụng nội bộ TIM).',
    },
    {
      id: 'payos',
      name: 'PayOS',
      category: 'payments',
      integrationMode: 'manual_handoff',
      capabilities: ['sandbox_payment_preview'],
      authMethod: 'server_api_key_checksum',
      requiredScopes: ['payments:sandbox'],
      readOps: [],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'manual_handoff',
      rateLimitPolicy: 'sandbox only',
      costPolicy: 'requires_approval',
      humanCheckpoints: ['payment_activation', 'real_billing'],
      manualNote: 'Khóa chế độ sandbox; tuyệt đối không thực hiện giao dịch thật khi chưa có Owner duyệt.',
    },
    {
      id: 'base44',
      name: 'Base44',
      category: 'external_platform',
      integrationMode: 'not_supported',
      capabilities: [],
      authMethod: 'none',
      requiredScopes: [],
      readOps: [],
      writeOps: [],
      supportsDiscovery: false,
      supportsConfig: false,
      healthCheckMode: 'not_supported',
      rateLimitPolicy: 'n/a',
      costPolicy: 'unknown',
      humanCheckpoints: ['manual_execution'],
      manualNote: 'Chưa có API chính thức phù hợp để đồng bộ tự động.',
    },
  ];
}

// --- TH61: Hydrate reusable One-Time Setup accounts from server env / store (NO secrets!) ---

export function ensureEcosystemAccounts(store: HubStore): ProviderAccountConnection[] {
  if (!Array.isArray(store.providerAccounts)) store.providerAccounts = [];
  const now = new Date().toISOString();
  const upsert = (acc: Omit<ProviderAccountConnection, 'createdAt' | 'updatedAt' | 'history'> & { note?: string }) => {
    const existing = store.providerAccounts!.find((x) => x.id === acc.id);
    if (existing) {
      // Preserve Owner-managed allowlist and history; refresh honest auth status from runtime
      existing.workspace = acc.workspace || existing.workspace;
      existing.team = acc.team || existing.team;
      existing.authStatus = acc.authStatus;
      existing.secretRef = acc.secretRef;
      existing.updatedAt = now;
      return;
    }
    store.providerAccounts!.push({
      ...acc,
      history: [{ at: now, event: 'initialized', note: acc.note || 'Khởi tạo hồ sơ tài khoản hệ thống (không chứa secret).' }],
      createdAt: now,
      updatedAt: now,
    });
  };

  const ghConfigured = Boolean((process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim());
  const ghVerified = store.adapterVerifications?.github?.state === 'CONNECTED';
  upsert({
    id: 'acct-github-tim',
    provider: 'github',
    displayName: 'GitHub — taminhnghia',
    workspace: process.env.GITHUB_OWNER?.trim() || 'taminhnghia',
    team: null,
    scopes: ['repo:read', 'metadata:read', 'actions:read'],
    secretRef: 'env://GITHUB_TOKEN',
    authStatus: ghVerified ? 'verified' : ghConfigured ? 'configured' : 'not_configured',
    expiresAt: null,
    allowedProjectIds: ['*'],
    reusable: true,
    note: ghConfigured ? 'Phát hiện token phía máy chủ (chỉ lưu tham chiếu env).' : 'Chưa cấu hình GITHUB_TOKEN.',
  });

  const vcConfigured = Boolean((process.env.VERCEL_TOKEN || '').trim());
  const vcVerified = store.adapterVerifications?.vercel?.state === 'CONNECTED';
  upsert({
    id: 'acct-vercel-tim',
    provider: 'vercel',
    displayName: 'Vercel — TIM Team',
    workspace: process.env.VERCEL_TEAM_SLUG?.trim() || 'tims-projects-e911dbce',
    team: process.env.VERCEL_TEAM_ID?.trim() || 'team_Skt6pTIWrN1ZEXc7ebtyx3vE',
    scopes: ['team:read', 'project:read', 'deployment:read'],
    secretRef: 'env://VERCEL_TOKEN',
    authStatus: vcVerified ? 'verified' : vcConfigured ? 'configured' : 'not_configured',
    expiresAt: null,
    allowedProjectIds: ['*'],
    reusable: true,
    note: vcConfigured ? 'Tái sử dụng token & team scope hiện hữu.' : 'Chưa cấu hình VERCEL_TOKEN.',
  });

  const sbConfigured = Boolean((process.env.SUPABASE_URL || '').trim() && (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
  const sbVerified = store.adapterVerifications?.supabase?.state === 'CONNECTED';
  upsert({
    id: 'acct-supabase-tim',
    provider: 'supabase',
    displayName: 'Supabase — wgtlknioxjpnbbtehaoq',
    workspace: 'wgtlknioxjpnbbtehaoq',
    team: null,
    scopes: ['db:read_write', 'auth:verify', 'rls:enforced'],
    secretRef: 'env://SUPABASE_SERVICE_ROLE_KEY',
    authStatus: sbVerified ? 'verified' : sbConfigured ? 'configured' : 'not_configured',
    expiresAt: null,
    allowedProjectIds: ['*'],
    reusable: true,
    note: sbConfigured ? 'Sẵn sàng dùng chung Supabase hiện hữu (không tạo DB mới).' : 'Chưa cấu hình biến môi trường Supabase.',
  });

  const gmConfigured = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const gmVerified = store.adapterVerifications?.gemini?.state === 'CONNECTED';
  upsert({
    id: 'acct-gemini-tim',
    provider: 'gemini',
    displayName: 'Google Gemini Gateway',
    workspace: 'free_tier_flash',
    team: null,
    scopes: ['models:read', 'generateContent'],
    secretRef: 'env://GEMINI_API_KEY',
    authStatus: gmVerified ? 'verified' : gmConfigured ? 'configured' : 'not_configured',
    expiresAt: null,
    allowedProjectIds: ['*'],
    reusable: true,
    note: gmConfigured ? 'Sẵn sàng xác minh model Flash tương thích ở runtime.' : 'Chưa cấu hình GEMINI_API_KEY.',
  });

  return store.providerAccounts;
}

// --- TH65: 6-Class Smart Auto Mapping classifier ---

export function classifySmartMapping6(params: {
  currentStatus: string;
  optionCount: number;
  topConfidence: number;
  hasConflict?: boolean;
}): SmartMapping6Class {
  if (params.hasConflict) return 'CONFLICT';
  if (params.currentStatus === 'verified') return 'VERIFIED';
  if (params.optionCount > 1) return 'AMBIGUOUS';
  if (params.optionCount === 1 && params.topConfidence >= 95) return 'EXACT_MATCH';
  if (params.optionCount === 1 && params.topConfidence >= 70) return 'HIGH_CONFIDENCE';
  return 'NO_MATCH';
}

// --- TH66: Auto Configuration diff & secret-free .env.example ---

export function buildProjectConfigDiff(store: HubStore, project: Project): ProjectConfigDiffReport {
  const envs = store.envVars.filter((e) => e.projectId === project.id);
  const res = project.resources;
  const requiredKeys: Array<{ key: string; scope: 'production' | 'preview' | 'both'; service: string; present: boolean; secretRef: string }> = [];

  if (project.services.includes('github') || res?.github.repoFullName) {
    requiredKeys.push({
      key: 'GITHUB_TOKEN',
      scope: 'both',
      service: 'github',
      present: Boolean((process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim()),
      secretRef: 'env://GITHUB_TOKEN',
    });
  }
  if (project.services.includes('vercel') || res?.vercel.projectName) {
    requiredKeys.push(
      {
        key: 'VERCEL_TOKEN',
        scope: 'both',
        service: 'vercel',
        present: Boolean((process.env.VERCEL_TOKEN || '').trim()),
        secretRef: 'env://VERCEL_TOKEN',
      },
      {
        key: 'VERCEL_TEAM_ID',
        scope: 'both',
        service: 'vercel',
        present: Boolean((process.env.VERCEL_TEAM_ID || '').trim()),
        secretRef: 'env://VERCEL_TEAM_ID',
      }
    );
  }
  const dbProvider = res?.database?.provider || (res?.supabase.projectRef ? 'supabase_postgres' : 'unknown');
  if (dbProvider === 'supabase_postgres' || res?.supabase.projectRef) {
    requiredKeys.push(
      {
        key: 'SUPABASE_URL',
        scope: 'production',
        service: 'supabase',
        present: Boolean((process.env.SUPABASE_URL || '').trim()),
        secretRef: 'env://SUPABASE_URL',
      },
      {
        key: 'SUPABASE_ANON_KEY',
        scope: 'production',
        service: 'supabase',
        present: Boolean((process.env.SUPABASE_ANON_KEY || '').trim()),
        secretRef: 'env://SUPABASE_ANON_KEY',
      },
      {
        key: 'SUPABASE_SERVICE_ROLE_KEY',
        scope: 'production',
        service: 'supabase',
        present: Boolean((process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()),
        secretRef: 'env://SUPABASE_SERVICE_ROLE_KEY',
      }
    );
  } else if (dbProvider === 'firebase_firestore' || dbProvider === 'firebase_rtdb') {
    requiredKeys.push({
      key: 'GOOGLE_CLOUD_PROJECT_ID',
      scope: 'both',
      service: 'firebase',
      present: Boolean(res?.database?.gcpProjectId || (process.env.GOOGLE_CLOUD_PROJECT_ID || '').trim()),
      secretRef: 'env://GOOGLE_CLOUD_PROJECT_ID (no private key)',
    });
  }
  const projectNeedsGemini =
    res?.gemini.provider === 'gemini' &&
    res?.aiMode !== 'not_required' &&
    res?.gemini.status !== 'unlinked';
  if (projectNeedsGemini) {
    requiredKeys.push({
      key: 'GEMINI_API_KEY',
      scope: 'both',
      service: 'gemini',
      present: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      secretRef: 'env://GEMINI_API_KEY',
    });
  }

  for (const e of envs) {
    if (!requiredKeys.some((k) => k.key === e.key)) {
      requiredKeys.push({
        key: e.key,
        scope: e.environment === 'production' ? 'production' : e.environment === 'staging' ? 'preview' : 'both',
        service: e.vaultProvider || 'custom',
        present: e.status === 'configured',
        secretRef: e.secretRef || `env://${e.key}`,
      });
    }
  }

  const missingKeys = requiredKeys.filter((k) => !k.present).map((k) => k.key);
  const envExampleLines = [
    `# Auto-generated secret-free .env.example for ${project.code} (${project.name})`,
    '# NEVER commit real credentials into source control.',
    ...requiredKeys.map((k) => `${k.key}= # [${k.scope}] ${k.service} (${k.secretRef})`),
  ];

  const prodBase = res?.vercel.productionUrl ? res.vercel.productionUrl.replace(/\/+$/, '') : '';
  return {
    projectId: project.id,
    projectCode: project.code,
    generatedAt: new Date().toISOString(),
    requiredKeys,
    missingKeys,
    callbackUrls: prodBase ? [`${prodBase}/api/auth/callback`] : [],
    webhookUrls: prodBase ? [`${prodBase}/api/connect/v1/events`] : [],
    envExample: envExampleLines.join('\n'),
    rollbackPlan: 'Giữ nguyên toàn bộ biến môi trường đang hoạt động; không ghi đè giá trị Production; nếu sai chỉ cần hoàn tác liên kết trong Project 360.',
  };
}

// --- TH67: Build 7-level Verification Ladder record ---

export function buildVerificationEvidence(params: {
  projectId: string;
  provider: string;
  resourceId: string;
  operation: string;
  ok: boolean;
  level: VerificationLadderLevel;
  evidence: string;
  latencyMs: number | null;
  errorCategory?: string | null;
  scope: string;
}): VerificationEvidenceRecord {
  return {
    id: `ve-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    projectId: params.projectId,
    provider: params.provider,
    resourceId: params.resourceId,
    operation: params.operation,
    ok: params.ok,
    level: params.level,
    evidence: redactSecrets(params.evidence).slice(0, 400),
    timestamp: new Date().toISOString(),
    latencyMs: params.latencyMs,
    errorCategory: params.errorCategory || null,
    scope: params.scope,
  };
}

// --- TH69: Single Source of Truth sync between project.resources and projectServices ---

export function syncProjectServicesFromResources(store: HubStore, project: Project, now = new Date().toISOString()): void {
  const res = project.resources;
  if (!res) return;
  const statusMap: Record<string, 'verified' | 'unconfigured' | 'awaiting_auth'> = {
    github: res.github.status === 'verified' ? 'verified' : res.github.status === 'error' ? 'awaiting_auth' : 'unconfigured',
    vercel: res.vercel.status === 'verified' ? 'verified' : res.vercel.status === 'error' ? 'awaiting_auth' : 'unconfigured',
    supabase: res.supabase.status === 'verified' ? 'verified' : res.supabase.status === 'error' ? 'awaiting_auth' : 'unconfigured',
    gemini: res.gemini.status === 'verified' ? 'verified' : res.gemini.status === 'error' ? 'awaiting_auth' : 'unconfigured',
  };
  for (const [sid, mappedStatus] of Object.entries(statusMap)) {
    const linked =
      (sid === 'github' && Boolean(res.github.repoFullName)) ||
      (sid === 'vercel' && Boolean(res.vercel.projectName || res.vercel.productionUrl)) ||
      (sid === 'supabase' && Boolean(res.supabase.projectRef)) ||
      (sid === 'gemini' && res.gemini.status !== 'unlinked');
    if (linked && !project.services.includes(sid)) {
      project.services.push(sid);
    }
    const existing = store.projectServices.find((ps) => ps.projectId === project.id && ps.serviceId === sid);
    if (existing) {
      if (existing.status !== mappedStatus && (mappedStatus === 'verified' || mappedStatus === 'awaiting_auth' || existing.status === 'unconfigured')) {
        existing.status = mappedStatus;
        existing.updatedAt = now;
      }
    } else if (linked) {
      store.projectServices.push({
        id: `ps-${project.id}-${sid}`,
        projectId: project.id,
        serviceId: sid,
        isolation: 'shared',
        status: mappedStatus,
        envKeysRequired: store.envVars.filter((e) => e.projectId === project.id).map((e) => e.key),
        updatedAt: now,
      });
    }
  }
  const db = res.database;
  if (db && (db.provider === 'firebase_firestore' || db.provider === 'firebase_rtdb')) {
    const existingFb = store.projectServices.find((ps) => ps.projectId === project.id && ps.serviceId === 'firebase');
    const fbStatus: 'verified' | 'unconfigured' | 'awaiting_auth' =
      db.status === 'VERIFIED' || db.status === 'RUNTIME_VERIFIED'
        ? 'verified'
        : db.status === 'NEEDS_AUTHORIZATION'
        ? 'awaiting_auth'
        : 'unconfigured';
    if (existingFb) {
      if (existingFb.status !== fbStatus) {
        existingFb.status = fbStatus;
        existingFb.updatedAt = now;
      }
    } else {
      store.projectServices.push({
        id: `ps-${project.id}-firebase`,
        projectId: project.id,
        serviceId: 'firebase',
        isolation: 'dedicated',
        status: fbStatus,
        envKeysRequired: ['GOOGLE_CLOUD_PROJECT_ID'],
        updatedAt: now,
      });
    }
  }
}

// --- TH70–TH73: TIM Ecosystem Apps & Contracts ---

export const TIM_ECOSYSTEM_APPS = [
  { id: 'vinaoffice', name: 'VinaOffice', status: 'CONTRACT_READY', category: 'productivity', ownsDatabase: true, contractId: 'tim-contract-vina-v1' },
  { id: 'vinasheet', name: 'VinaSheet', status: 'CONTRACT_READY', category: 'master_data', ownsDatabase: true, contractId: 'tim-contract-vina-v1' },
  { id: 'socivi', name: 'SOCIVI', status: 'CONTRACT_READY', category: 'media_content', ownsDatabase: true, contractId: 'tim-contract-socivi-v1' },
  { id: 'nexo_erp', name: 'NEXO ERP / NEXO VinaOffice Suite', status: 'CONTRACT_READY', category: 'erp', ownsDatabase: true, contractId: 'tim-contract-nexo-suite-v1' },
  { id: 'nexo_one', name: 'NEXO ONE', status: 'CONTRACT_READY', category: 'operations', ownsDatabase: true, contractId: 'tim-contract-nexo-one-v1' },
  { id: 'bizbox', name: 'BIZBOX', status: 'PLANNED', category: 'commerce', ownsDatabase: true, contractId: null },
  { id: 'roar_coffee', name: 'ROAR Coffee', status: 'CONTRACT_READY', category: 'fnb', ownsDatabase: true, contractId: 'tim-contract-roar-v1' },
  { id: 'nestra', name: 'NESTRA', status: 'PLANNED', category: 'hospitality', ownsDatabase: true, contractId: null },
  { id: 'ntrip', name: 'NTrip', status: 'PLANNED', category: 'travel', ownsDatabase: true, contractId: null },
  { id: 'bakera', name: 'BAKERA', status: 'PLANNED', category: 'fnb', ownsDatabase: true, contractId: null },
  { id: 'vivora', name: 'VIVORA', status: 'PLANNED', category: 'lifestyle', ownsDatabase: true, contractId: null },
  { id: 'denhub', name: 'DENHUB', status: 'PLANNED', category: 'platform', ownsDatabase: true, contractId: null },
] as const;

export const VINAOFFICE_VINASHEET_CONTRACT = {
  id: 'tim-contract-vina-v1',
  version: '1.0.0',
  status: 'CONTRACT_READY' as const,
  apps: ['vinaoffice', 'vinasheet'],
  authMode: 'scoped_service_token_hmac',
  scopes: ['connect:docs.read', 'connect:docs.write', 'connect:sheets.read', 'connect:sheets.write'],
  capabilities: [
    'Tìm kiếm tài liệu nội bộ',
    'Tạo và cập nhật tài liệu',
    'Đọc bảng tính và Master Data nghiệp vụ',
    'Ghi dữ liệu theo phân quyền',
    'Đồng bộ báo cáo về Project 360',
    'Theo dõi phiên bản và lịch sử sửa đổi',
  ],
  endpoints: [
    { method: 'POST', path: '/api/connect/v1/events', eventType: 'vinaoffice.document.linked' },
    { method: 'POST', path: '/api/connect/v1/events', eventType: 'vinasheet.master_data.updated' },
    { method: 'GET', path: '/api/connect/v1/resources', note: 'Liệt kê dự án được phép truy cập theo tenant' },
  ],
  handoffNote: 'Không tự chỉnh sửa repository VinaOffice/VinaSheet từ TTH-V1. Giữ CONTRACT_READY cho đến khi phía ứng dụng triển khai endpoint tương thích.',
};

export const SOCIVI_CONTRACT = {
  id: 'tim-contract-socivi-v1',
  version: '1.0.0',
  status: 'CONTRACT_READY' as const,
  externalAdapterDistinction: 'Postiz là adapter xuất bản bên ngoài, KHÔNG phải ứng dụng nội bộ TIM.',
  lifecycleStates: ['DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED'] as const,
  authMode: 'scoped_service_token_hmac',
  scopes: ['connect:socivi.draft', 'connect:socivi.report'],
  rules: [
    'Không coi bài viết là PUBLISHED nếu thiếu postId và permalink thực tế.',
    'Không tự động đăng nội dung công khai trong quá trình kiểm thử.',
    'Luôn tách biệt kế hoạch truyền thông, bản nháp, lịch đăng và bằng chứng xuất bản.',
  ],
  endpoints: [
    { method: 'POST', path: '/api/connect/v1/events', eventType: 'socivi.content.draft_created' },
    { method: 'POST', path: '/api/connect/v1/events', eventType: 'socivi.content.published_evidence' },
  ],
  handoffNote: 'Giữ CONTRACT_READY/MANUAL_HANDOFF cho đến khi SOCIVI triển khai API tương thích ở bản nâng cấp riêng.',
};

export const NEXO_SUITE_CONTRACT = {
  id: 'tim-contract-nexo-suite-v1',
  version: '1.0.0',
  status: 'CONTRACT_READY' as const,
  apps: ['nexo_erp', 'nexo_vinaoffice_suite'],
  authMode: 'scoped_service_token_hmac',
  scopes: ['connect:nexo.health', 'connect:nexo.status.read'],
  healthEndpoint: '/api/health/live',
  readinessEndpoint: '/api/health/ready',
  capabilities: ['Định danh nền tảng dùng chung (TIM002 ↔ TIM004)', 'Báo cáo health/readiness', 'Đăng ký dịch vụ'],
  handoffNote: 'Không tự cấp quyền truy cập dữ liệu nghiệp vụ ERP và không tự chỉnh sửa repository NEXO-VinaOffice-Suite.',
};

export const NEXO_ONE_CONTRACT = {
  id: 'tim-contract-nexo-one-v1',
  version: '1.0.0',
  status: 'CONTRACT_READY' as const,
  apps: ['nexo_one'],
  authMode: 'scoped_service_token_hmac',
  scopes: ['connect:nexoone.health', 'connect:nexoone.status.read'],
  healthEndpoint: '/api/health/live',
  readinessEndpoint: '/api/health/ready',
  capabilities: ['Định danh dự án NEXOONE-ASIA', 'Báo cáo health/readiness', 'Bảo toàn database riêng'],
  handoffNote: 'Không ép chuyển Firebase/Firestore sang Supabase và không tự sửa repository NEXOONE-ASIA.',
};

export const ROAR_COFFEE_CONTRACT = {
  id: 'tim-contract-roar-v1',
  version: '1.0.0',
  status: 'CONTRACT_READY' as const,
  apps: ['roar_coffee'],
  authMode: 'scoped_service_token_hmac',
  scopes: ['connect:roar.health', 'connect:roar.status.read'],
  healthEndpoint: '/api/health/live',
  readinessEndpoint: '/api/health/ready',
  capabilities: ['Định danh ROAR-Coffee-V3', 'Báo cáo health/readiness', 'Tách biệt thanh toán thật'],
  handoffNote: 'Không kích hoạt thanh toán thật và không tự sửa repository ROAR-Coffee-V3.',
};

export const ECOSYSTEM_PRIORITY_CONTRACTS = {
  vinaoffice: VINAOFFICE_VINASHEET_CONTRACT,
  socivi: SOCIVI_CONTRACT,
  nexo_suite: NEXO_SUITE_CONTRACT,
  nexo_one: NEXO_ONE_CONTRACT,
  roar_coffee: ROAR_COFFEE_CONTRACT,
} as const;

export function validateEcosystemContractPayload(payload: unknown): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Payload hợp đồng phải là JSON object hợp lệ.'] };
  }
  const obj = payload as Record<string, unknown>;
  if (typeof obj.projectCode !== 'string' || !/^TIM\d{3}$/i.test(obj.projectCode.trim())) {
    errors.push('Thiếu hoặc sai định dạng projectCode (TIMxxx).');
  }
  if (typeof obj.eventType !== 'string' || !obj.eventType.trim()) {
    errors.push('Thiếu eventType.');
  }
  if (typeof obj.contractVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(obj.contractVersion.trim())) {
    errors.push('Thiếu hoặc sai định dạng contractVersion (semver x.y.z).');
  }
  return { ok: errors.length === 0, errors };
}

export function generateConnectOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'TIM TECH HUB — Connect API v1',
      version: '1.0.0',
      description: 'Versioned internal API gateway for TIM Ecosystem Connect (TH71). Requires per-app scoped tokens and HMAC-SHA256 webhook signatures with replay protection.',
    },
    paths: {
      '/api/connect/v1/health': { get: { summary: 'Gateway health probe', responses: { '200': { description: 'OK' } } } },
      '/api/connect/v1/capabilities': { get: { summary: 'Supported service capabilities & contracts', responses: { '200': { description: 'Capabilities list' } } } },
      '/api/connect/v1/services': { get: { summary: 'Universal Service Hub registry', responses: { '200': { description: 'Adapter contracts' } } } },
      '/api/connect/v1/resources': { get: { summary: 'Tenant-scoped project resources', responses: { '200': { description: 'Authorized resources' }, '401': { description: 'Missing/invalid scoped token' } } } },
      '/api/connect/v1/events': { post: { summary: 'Receive signed ecosystem event/webhook', responses: { '202': { description: 'Accepted' }, '401': { description: 'Invalid signature or expired timestamp' }, '409': { description: 'Replay detected' } } } },
      '/api/connect/v1/jobs': { get: { summary: 'List automation jobs', responses: { '200': { description: 'Job list' } } } },
      '/api/connect/v1/jobs/{id}': { get: { summary: 'Get automation job status & steps', responses: { '200': { description: 'Job detail' }, '404': { description: 'Not found' } } } },
    },
    securitySchemes: {
      scopedBearer: { type: 'http', scheme: 'bearer', description: 'Per-application scoped token (never a master key).' },
      hmacSignature: { type: 'apiKey', in: 'header', name: 'x-tim-signature', description: 'HMAC-SHA256 of `${timestamp}.${rawBody}` with 5-minute replay window.' },
    },
  };
}

// --- TH71: HMAC Webhook Signing & Constant-Time Verification + Replay Guard ---

const WEBHOOK_REPLAY_WINDOW_MS = 5 * 60 * 1000;

export function signConnectWebhookPayload(secret: string, timestampSec: string, rawBody: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestampSec}.${rawBody}`).digest('hex');
}

export function verifyConnectWebhookSignature(params: {
  secret: string;
  timestampHeader: string;
  signatureHeader: string;
  rawBody: string;
  nowMs?: number;
}): { ok: boolean; error?: string } {
  const { secret, timestampHeader, signatureHeader, rawBody } = params;
  if (!secret || !timestampHeader || !signatureHeader) {
    return { ok: false, error: 'Thiếu header xác thực chữ ký webhook (x-tim-timestamp / x-tim-signature).' };
  }
  const tsNum = Number(timestampHeader);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { ok: false, error: 'Header x-tim-timestamp không hợp lệ.' };
  }
  const nowMs = params.nowMs ?? Date.now();
  if (Math.abs(nowMs - tsNum * 1000) > WEBHOOK_REPLAY_WINDOW_MS) {
    return { ok: false, error: 'Webhook timestamp quá hạn cửa sổ 5 phút (chống replay).' };
  }
  const expected = signConnectWebhookPayload(secret, timestampHeader, rawBody);
  const actual = signatureHeader.replace(/^sha256=/i, '').trim();
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { ok: false, error: 'Chữ ký HMAC webhook không hợp lệ.' };
  }
  return { ok: true };
}

export function parseConfiguredConnectClients(): ConnectClientScope[] {
  const raw = (process.env.TIM_CONNECT_CLIENTS_JSON || '').trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is ConnectClientScope =>
        Boolean(c) &&
        typeof c === 'object' &&
        typeof (c as ConnectClientScope).clientId === 'string' &&
        typeof (c as ConnectClientScope).tenantId === 'string' &&
        Array.isArray((c as ConnectClientScope).scopes)
    );
  } catch {
    return [];
  }
}

export function createAutomationJob(params: {
  id: string;
  type: AutomationJob['type'];
  projectId: string | null;
  projectCode: string | null;
  services: string[];
  actor: string;
  idempotencyKey?: string | null;
  dryRun?: boolean;
}): AutomationJob {
  const now = new Date().toISOString();
  const steps: AutomationJobServiceStep[] = params.services.map((service) => ({
    service,
    stage: 'DISCOVER',
    status: 'pending',
    message: 'Đang chờ thực thi...',
    checkpointId: null,
    retries: 0,
    startedAt: null,
    finishedAt: null,
    latencyMs: null,
  }));
  return {
    id: params.id,
    type: params.type,
    projectId: params.projectId,
    projectCode: params.projectCode,
    status: 'queued',
    stage: 'DISCOVER',
    progressPct: 0,
    dryRun: Boolean(params.dryRun),
    idempotencyKey: params.idempotencyKey || null,
    steps,
    summary: '',
    error: null,
    createdBy: params.actor,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

export function createHumanCheckpoint(params: {
  jobId: string | null;
  projectId: string;
  provider: string;
  reason: AutomationCheckpoint['reason'];
  title: string;
  instructions: string;
  actionUrl?: string | null;
  costEstimateUsd?: number | null;
}): AutomationCheckpoint {
  const now = new Date().toISOString();
  return {
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    jobId: params.jobId,
    projectId: params.projectId,
    provider: params.provider,
    reason: params.reason,
    title: params.title,
    instructions: params.instructions,
    actionUrl: params.actionUrl || null,
    costEstimateUsd: params.costEstimateUsd ?? null,
    status: 'waiting_owner',
    resolvedBy: null,
    resolvedAt: null,
    resolutionNote: null,
    createdAt: now,
  };
}

// --- TH75: Evidence-based GoLive Readiness & Zero Cost Control ---

export function evaluateProjectGoLiveReadiness(params: {
  store: HubStore;
  project: Project;
  runtime: {
    persistenceMode: string;
    dbReady: boolean;
    dbHealthy: boolean;
    appMode: string;
  };
}): GoLiveReadinessReport {
  const { store, project, runtime } = params;
  const res = project.resources;
  const configDiff = buildProjectConfigDiff(store, project);
  const dbProvider = res?.database?.provider || (res?.supabase.projectRef ? 'supabase_postgres' : 'unknown');
  const dbIsNotRequired = dbProvider === 'none' || dbProvider === 'local_persistence';
  const dbVerified =
    dbProvider === 'supabase_postgres'
      ? res?.supabase.status === 'verified' ||
        res?.database?.status === 'RUNTIME_VERIFIED' ||
        res?.database?.status === 'VERIFIED' ||
        (project.code.toUpperCase() === 'TIM001' && runtime.dbReady && runtime.dbHealthy && runtime.persistenceMode === 'supabase_postgres')
      : res?.database?.status === 'VERIFIED' || res?.database?.status === 'RUNTIME_VERIFIED';
  const aiNotRequired = !res || res.aiMode === 'not_required' || res.gemini.provider === 'none';

  const checks: GoLiveReadinessReport['checks'] = [
    {
      id: 'source_code',
      label: 'Mã nguồn & Repository',
      status: res?.github.status === 'verified' ? 'pass' : res?.github.repoFullName ? 'warn' : 'unknown',
      evidence: res?.github.repoFullName ? `${res.github.repoFullName}@${res.github.branch} (${res.github.status})` : 'Chưa gắn repository',
    },
    {
      id: 'build_version',
      label: 'Phiên bản mã nguồn (Source Version)',
      status: res?.github.sourceVersion ? 'pass' : 'unknown',
      evidence: res?.github.sourceVersion ? `source v${res.github.sourceVersion} · hồ sơ v${project.version}` : `Chỉ có phiên bản hồ sơ v${project.version}`,
    },
    {
      id: 'ci',
      label: 'CI / Kiểm tra tự động',
      status: res?.github.ciStatus === 'success' ? 'pass' : res?.github.ciStatus === 'failure' ? 'fail' : 'unknown',
      evidence: `CI: ${res?.github.ciStatus || 'unknown'} (cần bằng chứng CI_PASS thực tế)`,
    },
    {
      id: 'deployment',
      label: 'Triển khai Vercel',
      status: res?.vercel.status === 'verified' ? 'pass' : res?.vercel.projectName ? 'warn' : 'unknown',
      evidence: res?.vercel.projectName
        ? `${res.vercel.projectName}${res.vercel.commitSha ? ` @${res.vercel.commitSha.slice(0, 7)}` : ''} (${res.vercel.status})`
        : 'Chưa gắn Vercel project',
    },
    {
      id: 'database',
      label: `Cơ sở dữ liệu (${dbProvider})`,
      status: dbIsNotRequired
        ? 'not_required'
        : dbVerified
        ? 'pass'
        : res?.database?.status === 'DETECTED' ||
          res?.database?.status === 'DETECTED_IN_SOURCE' ||
          res?.database?.status === 'LINKED' ||
          res?.database?.status === 'CONFIGURED'
        ? 'warn'
        : 'unknown',
      evidence: dbIsNotRequired
        ? 'Dự án không yêu cầu cơ sở dữ liệu Production.'
        : dbProvider === 'firebase_firestore' || dbProvider === 'firebase_rtdb'
        ? `Firebase/Firestore (${res?.database?.status || 'DETECTED'}) — không yêu cầu Supabase.`
        : `Provider: ${dbProvider} · Status: ${res?.database?.status || res?.supabase.status || 'UNKNOWN'}`,
    },
    {
      id: 'auth_rbac_rls',
      label: 'Auth, RBAC & Bằng chứng RLS',
      status: runtime.appMode === 'production' && runtime.persistenceMode === 'supabase_postgres' && dbProvider === 'supabase_postgres' ? 'warn' : 'unknown',
      evidence: 'RBAC bật trên API KHÔNG đồng nghĩa RLS đã được kiểm thử đầy đủ — cần kiểm chứng đọc/ghi thực tế trên DB.',
    },
    {
      id: 'env_config',
      label: 'Biến môi trường bắt buộc',
      status: configDiff.missingKeys.length === 0 ? 'pass' : 'warn',
      evidence: configDiff.missingKeys.length === 0 ? 'Đủ các khóa metadata bắt buộc (chưa kiểm tra giá trị Production).' : `Thiếu ${configDiff.missingKeys.length} biến: ${configDiff.missingKeys.join(', ')}`,
    },
    {
      id: 'ai_gateway',
      label: 'AI Provider cấp dự án',
      status: aiNotRequired ? 'not_required' : res?.gemini.runtimeVerified ? 'pass' : res?.gemini.detectedInSource ? 'warn' : 'unknown',
      evidence: aiNotRequired
        ? 'Không yêu cầu AI cho dự án này (không tự gắn Gemini hệ thống).'
        : `PRJ:${res?.gemini.status || 'unlinked'} · mode:${res?.aiMode || 'unknown'} · runtime:${res?.gemini.runtimeVerified ? 'VERIFIED' : 'UNVERIFIED'}`,
    },
    {
      id: 'security_zero_cost',
      label: 'Chính sách chi phí $0 (chưa phải hóa đơn)',
      status: project.budgetUsd > 0 ? 'warn' : 'pass',
      evidence: project.budgetUsd > 0
        ? `Ngân sách dự kiến $${project.budgetUsd} — cần Owner duyệt trước thao tác phát sinh phí.`
        : 'Chính sách mặc định $0 (chưa phải hóa đơn cloud đã xác minh).',
    },
  ];

  const hasFail = checks.some((c) => c.status === 'fail');
  const sourcePass = checks.find((c) => c.id === 'source_code')?.status === 'pass';
  const deployPass = checks.find((c) => c.id === 'deployment')?.status === 'pass';
  const ciPass = checks.find((c) => c.id === 'ci')?.status === 'pass';
  const dbPass = ['pass', 'not_required'].includes(checks.find((c) => c.id === 'database')?.status || '');
  const rlsVerified = checks.find((c) => c.id === 'auth_rbac_rls')?.status === 'pass';
  const envPass = checks.find((c) => c.id === 'env_config')?.status === 'pass';

  let state: GoLiveReadinessState = 'NOT_READY';
  if (hasFail) state = 'DEGRADED';
  else if (sourcePass && deployPass && dbPass && ciPass && rlsVerified && envPass && runtime.appMode === 'production') {
    state = 'LIVE_VERIFIED';
  } else if (sourcePass && deployPass && dbPass && ciPass) {
    state = 'PRODUCTION_READY';
  } else if (sourcePass && deployPass && dbPass) {
    state = 'CONNECTIVITY_VERIFIED';
  } else if (deployPass) {
    state = 'DEPLOYED';
  } else if (ciPass) {
    state = 'CI_PASS';
  } else if (sourcePass) {
    state = 'CODE_READY';
  } else if (checks.some((c) => c.status === 'pass')) {
    state = 'READY_FOR_TESTING';
  }

  const zeroCostStatus: GoLiveReadinessReport['zeroCostStatus'] =
    project.budgetUsd === 0 ? 'ZERO_COST_SAFE' : 'APPROVAL_REQUIRED';

  return {
    projectId: project.id,
    projectCode: project.code,
    state,
    highestEvidenceTier: state,
    zeroCostStatus,
    costNote: 'Chính sách mặc định $0 — không phải hóa đơn cloud đã xác minh.',
    estimatedMonthlyCostUsd: project.budgetUsd ?? 0,
    passCount: checks.filter((c) => c.status === 'pass').length,
    totalCount: checks.length,
    checks,
    evaluatedAt: new Date().toISOString(),
  };
}
