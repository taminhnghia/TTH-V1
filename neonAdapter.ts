/**
 * TIM TECH HUB V3.8.1 — Neon PostgreSQL Live Read-Only Adapter
 *
 * Strictly enforces:
 * - Project-scoped Neon Console API v2 allowlist (NEVER calls /organizations or /projects list).
 * - Read-only PostgreSQL connectivity probe (`SELECT 1 AS ok`) via official `pg` driver.
 * - Separate verification states for Management API and SQL connectivity.
 * - Environment variable presence alone NEVER reports VERIFIED.
 * - Zero credential/connection-string exposure in return payloads or error messages.
 * - Zero writes, DDL, schema changes, project creation/deletion, or billing upgrades.
 */

import crypto from 'node:crypto';
import pg from 'pg';
import type {
  DatabaseProviderKind,
  DatabaseProviderRecommendation,
  NeonApiVerificationStatus,
  NeonBranchInfo,
  NeonDatabaseInfo,
  NeonEndpointInfo,
  NeonLogEntry,
  NeonOverallStatus,
  NeonSqlVerificationStatus,
  NeonStatusSnapshot,
  NeonUsageQuota,
  RoleId,
} from './src/types.ts';
import { redactErrorMessage } from './storage.ts';

export const NEON_API_BASE_URL = 'https://console.neon.tech/api/v2';
export const NEON_ADAPTER_VERSION = '3.8.2.1';
export const NEON_REQUEST_TIMEOUT_MS = 8_000;
export const NEON_SQL_TIMEOUT_MS = 6_000;

export interface NeonConfig {
  apiKey: string;
  databaseUrl: string;
  orgId: string;
  projectId: string;
}

export interface NeonSqlClientLike {
  connect(): Promise<unknown>;
  query(text: string): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<void>;
}

export interface NeonAdapterOptions {
  apiBaseUrl?: string;
  fetcher?: typeof fetch;
  sqlClientFactory?: (connectionString: string) => NeonSqlClientLike;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  sqlTimeoutMs?: number;
  now?: () => Date;
}

function makeNeonLogId(): string {
  return `neonlog-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function readNeonConfig(env: NodeJS.ProcessEnv = process.env): NeonConfig {
  return {
    apiKey: String(env.NEON_API_KEY || '').trim(),
    databaseUrl: String(env.NEON_DATABASE_URL || '').trim(),
    orgId: String(env.NEON_ORG_ID || '').trim(),
    projectId: String(env.NEON_PROJECT_ID || '').trim(),
  };
}

export function getNeonMissingEnvKeys(cfg: NeonConfig): string[] {
  const missing: string[] = [];
  if (!cfg.apiKey) missing.push('NEON_API_KEY');
  if (!cfg.databaseUrl) missing.push('NEON_DATABASE_URL');
  if (!cfg.orgId) missing.push('NEON_ORG_ID');
  if (!cfg.projectId) missing.push('NEON_PROJECT_ID');
  return missing;
}

/**
 * Redacts Neon API keys, bearer tokens, and postgres connection strings from any error string.
 */
export function redactNeonSecretText(raw: unknown, cfg?: Partial<NeonConfig>): string {
  let text = redactErrorMessage(raw);
  if (cfg?.apiKey && cfg.apiKey.length >= 6) {
    text = text.split(cfg.apiKey).join('[REDACTED_NEON_KEY]');
  }
  if (cfg?.databaseUrl && cfg.databaseUrl.length >= 10) {
    text = text.split(cfg.databaseUrl).join('[REDACTED_NEON_URL]');
  }
  text = text
    .replace(/napi_[A-Za-z0-9_\-]{12,}/g, '[REDACTED_NEON_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._\-+/=]{12,}/gi, 'Bearer [REDACTED]')
    .replace(/postgres(ql)?:\/\/[^\s"'`]+/gi, 'postgresql://[REDACTED]');
  return text.slice(0, 400);
}

/**
 * Strict allowlist guard: ONLY project-scoped read-only GET paths under `/projects/{projectId}`.
 * Blocks org-wide discovery (`/organizations`, `/projects` root list) and any mutation path.
 */
export function isAllowedNeonApiPath(apiPath: string, expectedProjectId: string): boolean {
  const projectId = String(expectedProjectId || '').trim();
  if (!projectId || !/^[a-z0-9\-]+$/i.test(projectId)) return false;
  const escaped = projectId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const allowlist: RegExp[] = [
    new RegExp(`^/projects/${escaped}$`),
    new RegExp(`^/projects/${escaped}/branches$`),
    new RegExp(`^/projects/${escaped}/endpoints$`),
    new RegExp(`^/projects/${escaped}/branches/[a-z0-9\\-]+/databases$`, 'i'),
  ];
  return allowlist.some((re) => re.test(apiPath));
}

export function buildNeonOverallStatus(
  apiStatus: NeonApiVerificationStatus,
  sqlStatus: NeonSqlVerificationStatus
): NeonOverallStatus {
  if (apiStatus === 'VERIFIED' && sqlStatus === 'VERIFIED') return 'VERIFIED';
  if (apiStatus === 'VERIFIED' || sqlStatus === 'VERIFIED') return 'PARTIAL';
  if (apiStatus === 'NOT_CONFIGURED' && sqlStatus === 'NOT_CONFIGURED') return 'NOT_CONFIGURED';
  if (apiStatus === 'RATE_LIMITED') return 'RATE_LIMITED';
  if (apiStatus === 'PERMISSION_REQUIRED' && sqlStatus !== 'ERROR') return 'PERMISSION_REQUIRED';
  if (apiStatus === 'ERROR' || sqlStatus === 'ERROR') return 'ERROR';
  if (apiStatus === 'CONFIGURED' || sqlStatus === 'CONFIGURED') return 'CONFIGURED';
  return 'UNKNOWN';
}

export function buildInitialNeonStatusSnapshot(
  env: NodeJS.ProcessEnv = process.env,
  previous?: NeonStatusSnapshot | null
): NeonStatusSnapshot {
  const cfg = readNeonConfig(env);
  const missingEnvKeys = getNeonMissingEnvKeys(cfg);
  const hasApi = Boolean(cfg.apiKey && cfg.projectId);
  const hasSql = Boolean(cfg.databaseUrl);

  const apiStatus: NeonApiVerificationStatus = previous?.apiStatus && previous.apiStatus !== 'NOT_CONFIGURED' && hasApi
    ? previous.apiStatus
    : hasApi
      ? 'CONFIGURED'
      : 'NOT_CONFIGURED';
  const sqlStatus: NeonSqlVerificationStatus = previous?.sqlStatus && previous.sqlStatus !== 'NOT_CONFIGURED' && hasSql
    ? previous.sqlStatus
    : hasSql
      ? 'CONFIGURED'
      : 'NOT_CONFIGURED';

  return {
    provider: 'neon_postgres',
    providerLabel: 'Neon PostgreSQL',
    databaseRole: 'secondary_lab',
    primaryDatabaseNote: 'Supabase vẫn là database chính của TIM TECH HUB; Neon LAB được tách biệt hoàn toàn làm database phụ trợ/sandbox.',
    authorizedScope: 'project_scoped',
    readOnlyOnly: true,
    configPresent: {
      apiKey: Boolean(cfg.apiKey),
      databaseUrl: Boolean(cfg.databaseUrl),
      orgId: Boolean(cfg.orgId),
      projectId: Boolean(cfg.projectId),
    },
    missingEnvKeys,
    projectId: cfg.projectId || previous?.projectId || null,
    projectName: previous?.projectName || null,
    orgId: cfg.orgId || previous?.orgId || null,
    regionId: previous?.regionId || null,
    plan: previous?.plan || null,
    defaultBranchName: previous?.defaultBranchName || null,
    defaultDatabaseName: previous?.defaultDatabaseName || null,
    apiStatus,
    sqlStatus,
    overallStatus: buildNeonOverallStatus(apiStatus, sqlStatus),
    apiLatencyMs: previous?.apiLatencyMs ?? null,
    sqlLatencyMs: previous?.sqlLatencyMs ?? null,
    lastVerifiedAt: previous?.lastVerifiedAt ?? null,
    lastApiVerifiedAt: previous?.lastApiVerifiedAt ?? null,
    lastSqlVerifiedAt: previous?.lastSqlVerifiedAt ?? null,
    lastError: previous?.lastError ?? null,
    apiError: previous?.apiError ?? null,
    sqlError: previous?.sqlError ?? null,
    httpStatus: previous?.httpStatus ?? null,
    branches: previous?.branches ?? [],
    databases: previous?.databases ?? [],
    endpoints: previous?.endpoints ?? [],
    usageQuota: previous?.usageQuota ?? {
      status: hasApi ? 'UNKNOWN' : 'NOT_CONFIGURED',
      plan: previous?.plan ?? null,
      computeTimeSeconds: null,
      activeTimeSeconds: null,
      writtenDataBytes: null,
      dataTransferBytes: null,
      syntheticStorageSizeBytes: null,
      periodStart: null,
      periodEnd: null,
      note: hasApi
        ? 'Chưa truy vấn số liệu usage/quota từ Neon API (chỉ hiển thị khi API trả về dữ liệu thực).'
        : 'Chưa cấu hình NEON_API_KEY / NEON_PROJECT_ID.',
    },
    identityVerified: previous?.identityVerified ?? {
      projectIdMatch: null,
      orgIdMatch: null,
      regionReported: null,
    },
  };
}

function defaultSqlClientFactory(connectionString: string, sqlTimeoutMs: number): NeonSqlClientLike {
  // Never pass unsafe plaintext credentials in logs; enforce TLS on remote Neon hosts.
  const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
  return new pg.Client({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: sqlTimeoutMs,
    statement_timeout: sqlTimeoutMs,
    query_timeout: sqlTimeoutMs,
    application_name: `tim-tech-hub-${NEON_ADAPTER_VERSION}-readonly`,
  });
}

async function neonGetJson(params: {
  baseUrl: string;
  apiPath: string;
  cfg: NeonConfig;
  fetcher: typeof fetch;
  timeoutMs: number;
}): Promise<{ ok: boolean; status: number; data?: Record<string, unknown>; error?: string }> {
  const { baseUrl, apiPath, cfg, fetcher, timeoutMs } = params;
  if (!isAllowedNeonApiPath(apiPath, cfg.projectId)) {
    return {
      ok: false,
      status: 403,
      error: `Blocked by project-scoped allowlist: ${apiPath}`,
    };
  }
  const url = `${baseUrl.replace(/\/+$/, '')}${apiPath}`;
  const res = await fetcher(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      Accept: 'application/json',
      'User-Agent': `TIM-TECH-HUB/${NEON_ADAPTER_VERSION}`,
    },
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const rawBody = await res.text().catch(() => '');
    return {
      ok: false,
      status: res.status,
      error: redactNeonSecretText(rawBody || `HTTP ${res.status}`, cfg),
    };
  }
  const json = (await res.json()) as Record<string, unknown>;
  return { ok: true, status: res.status, data: json };
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function extractUsageQuota(projectData: Record<string, unknown> | undefined): NeonUsageQuota {
  if (!projectData) {
    return {
      status: 'UNKNOWN',
      plan: null,
      computeTimeSeconds: null,
      activeTimeSeconds: null,
      writtenDataBytes: null,
      dataTransferBytes: null,
      syntheticStorageSizeBytes: null,
      periodStart: null,
      periodEnd: null,
      note: 'Neon API không trả về metadata project để trích xuất usage/quota.',
    };
  }
  const computeTimeSeconds = asNullableNumber(projectData.compute_time_seconds);
  const activeTimeSeconds = asNullableNumber(projectData.active_time_seconds);
  const writtenDataBytes = asNullableNumber(projectData.written_data_bytes);
  const dataTransferBytes = asNullableNumber(projectData.data_transfer_bytes);
  const syntheticStorageSizeBytes = asNullableNumber(projectData.synthetic_storage_size);
  const periodStart = typeof projectData.consumption_period_start === 'string' ? projectData.consumption_period_start : null;
  const periodEnd = typeof projectData.consumption_period_end === 'string' ? projectData.consumption_period_end : null;
  const plan = typeof projectData.plan === 'string'
    ? projectData.plan
    : typeof (projectData.owner as Record<string, unknown> | undefined)?.plan === 'string'
      ? String((projectData.owner as Record<string, unknown>).plan)
      : null;

  const hasAnyUsage =
    computeTimeSeconds !== null ||
    activeTimeSeconds !== null ||
    writtenDataBytes !== null ||
    dataTransferBytes !== null ||
    syntheticStorageSizeBytes !== null;

  if (!hasAnyUsage) {
    return {
      status: 'UNKNOWN',
      plan,
      computeTimeSeconds: null,
      activeTimeSeconds: null,
      writtenDataBytes: null,
      dataTransferBytes: null,
      syntheticStorageSizeBytes: null,
      periodStart,
      periodEnd,
      note: 'Project-scoped API key hiện không trả về số liệu consumption/quota (không tự suy đoán chi phí hay hạn mức).',
    };
  }

  return {
    status: 'AVAILABLE',
    plan,
    computeTimeSeconds,
    activeTimeSeconds,
    writtenDataBytes,
    dataTransferBytes,
    syntheticStorageSizeBytes,
    periodStart,
    periodEnd,
    note: 'Số liệu trực tiếp từ Neon project metadata API (không suy đoán chi phí).',
  };
}

/**
 * Verifies Neon project-scoped Management API (GET project + branches + endpoints + databases).
 * Strictly read-only and never queries org-wide endpoints.
 */
export async function verifyNeonManagementApi(
  options: NeonAdapterOptions = {}
): Promise<{
  apiStatus: NeonApiVerificationStatus;
  apiLatencyMs: number | null;
  httpStatus: number | null;
  error: string | null;
  projectName: string | null;
  orgId: string | null;
  regionId: string | null;
  plan: string | null;
  defaultBranchName: string | null;
  defaultDatabaseName: string | null;
  branches: NeonBranchInfo[];
  databases: NeonDatabaseInfo[];
  endpoints: NeonEndpointInfo[];
  usageQuota: NeonUsageQuota;
  identityVerified: {
    projectIdMatch: boolean | null;
    orgIdMatch: boolean | null;
    regionReported: string | null;
  };
}> {
  const cfg = readNeonConfig(options.env);
  if (!cfg.apiKey || !cfg.projectId) {
    return {
      apiStatus: 'NOT_CONFIGURED',
      apiLatencyMs: null,
      httpStatus: null,
      error: 'Thiếu NEON_API_KEY hoặc NEON_PROJECT_ID phía server.',
      projectName: null,
      orgId: cfg.orgId || null,
      regionId: null,
      plan: null,
      defaultBranchName: null,
      defaultDatabaseName: null,
      branches: [],
      databases: [],
      endpoints: [],
      usageQuota: {
        status: 'NOT_CONFIGURED',
        plan: null,
        computeTimeSeconds: null,
        activeTimeSeconds: null,
        writtenDataBytes: null,
        dataTransferBytes: null,
        syntheticStorageSizeBytes: null,
        periodStart: null,
        periodEnd: null,
        note: 'Chưa cấu hình NEON_API_KEY / NEON_PROJECT_ID.',
      },
      identityVerified: { projectIdMatch: null, orgIdMatch: null, regionReported: null },
    };
  }

  const baseUrl = options.apiBaseUrl || NEON_API_BASE_URL;
  const fetcher = options.fetcher || fetch;
  const timeoutMs = options.timeoutMs ?? NEON_REQUEST_TIMEOUT_MS;
  const startedAt = Date.now();

  try {
    const projectRes = await neonGetJson({
      baseUrl,
      apiPath: `/projects/${encodeURIComponent(cfg.projectId)}`,
      cfg,
      fetcher,
      timeoutMs,
    });
    const apiLatencyMs = Math.max(0, Date.now() - startedAt);

    if (!projectRes.ok) {
      let apiStatus: NeonApiVerificationStatus = 'ERROR';
      if (projectRes.status === 401 || projectRes.status === 403) apiStatus = 'PERMISSION_REQUIRED';
      else if (projectRes.status === 429) apiStatus = 'RATE_LIMITED';
      return {
        apiStatus,
        apiLatencyMs,
        httpStatus: projectRes.status,
        error: redactNeonSecretText(
          apiStatus === 'PERMISSION_REQUIRED'
            ? `Thiếu quyền truy cập project Neon (HTTP ${projectRes.status}).`
            : apiStatus === 'RATE_LIMITED'
              ? `Neon API giới hạn tần suất (HTTP 429). Vui lòng thử lại sau.`
              : projectRes.error || `Neon API lỗi HTTP ${projectRes.status}.`,
          cfg
        ),
        projectName: null,
        orgId: cfg.orgId || null,
        regionId: null,
        plan: null,
        defaultBranchName: null,
        defaultDatabaseName: null,
        branches: [],
        databases: [],
        endpoints: [],
        usageQuota: {
          status: apiStatus === 'PERMISSION_REQUIRED' ? 'PERMISSION_REQUIRED' : 'UNKNOWN',
          plan: null,
          computeTimeSeconds: null,
          activeTimeSeconds: null,
          writtenDataBytes: null,
          dataTransferBytes: null,
          syntheticStorageSizeBytes: null,
          periodStart: null,
          periodEnd: null,
          note: apiStatus === 'PERMISSION_REQUIRED'
            ? 'API key không đủ quyền đọc metadata/quota.'
            : 'Chưa lấy được số liệu usage/quota do lỗi API.',
        },
        identityVerified: { projectIdMatch: false, orgIdMatch: null, regionReported: null },
      };
    }

    const project = (projectRes.data?.project || projectRes.data) as Record<string, unknown> | undefined;
    const reportedProjectId = typeof project?.id === 'string' ? project.id : null;
    const reportedOrgId = typeof project?.org_id === 'string' ? project.org_id : null;
    const regionId = typeof project?.region_id === 'string' ? project.region_id : null;
    const projectName = typeof project?.name === 'string' ? project.name : null;
    const usageQuota = extractUsageQuota(project);

    // Fetch branches (read-only, best effort within project scope)
    let branches: NeonBranchInfo[] = [];
    const branchesRes = await neonGetJson({
      baseUrl,
      apiPath: `/projects/${encodeURIComponent(cfg.projectId)}/branches`,
      cfg,
      fetcher,
      timeoutMs,
    }).catch(() => ({ ok: false, status: 0, data: undefined }));
    if (branchesRes.ok && Array.isArray(branchesRes.data?.branches)) {
      branches = (branchesRes.data.branches as Array<Record<string, unknown>>).map((b) => ({
        id: String(b.id || ''),
        name: String(b.name || ''),
        primary: Boolean(b.primary),
        default: typeof b.default === 'boolean' ? b.default : undefined,
        currentState: typeof b.current_state === 'string' ? b.current_state : null,
        createdAt: typeof b.created_at === 'string' ? b.created_at : null,
      })).filter((b) => Boolean(b.id));
    }

    // Fetch compute endpoints (read-only, best effort)
    let endpoints: NeonEndpointInfo[] = [];
    const endpointsRes = await neonGetJson({
      baseUrl,
      apiPath: `/projects/${encodeURIComponent(cfg.projectId)}/endpoints`,
      cfg,
      fetcher,
      timeoutMs,
    }).catch(() => ({ ok: false, status: 0, data: undefined }));
    if (endpointsRes.ok && Array.isArray(endpointsRes.data?.endpoints)) {
      endpoints = (endpointsRes.data.endpoints as Array<Record<string, unknown>>).map((e) => ({
        id: String(e.id || ''),
        branchId: String(e.branch_id || ''),
        type: String(e.type || 'read_write'),
        currentState: typeof e.current_state === 'string' ? e.current_state : null,
        regionId: typeof e.region_id === 'string' ? e.region_id : null,
        minCu: asNullableNumber(e.autoscaling_limit_min_cu),
        maxCu: asNullableNumber(e.autoscaling_limit_max_cu),
      })).filter((e) => Boolean(e.id));
    }

    // Fetch databases for primary/default branch (bounded to 1 branch call to respect rate limits)
    let databases: NeonDatabaseInfo[] = [];
    const targetBranch = branches.find((b) => b.primary || b.default || b.name === 'production') || branches[0];
    if (targetBranch?.id && /^[a-z0-9\-]+$/i.test(targetBranch.id)) {
      const dbRes = await neonGetJson({
        baseUrl,
        apiPath: `/projects/${encodeURIComponent(cfg.projectId)}/branches/${encodeURIComponent(targetBranch.id)}/databases`,
        cfg,
        fetcher,
        timeoutMs,
      }).catch(() => ({ ok: false, status: 0, data: undefined }));
      if (dbRes.ok && Array.isArray(dbRes.data?.databases)) {
        databases = (dbRes.data.databases as Array<Record<string, unknown>>).map((d) => ({
          id: typeof d.id === 'number' || typeof d.id === 'string' ? d.id : String(d.name || ''),
          name: String(d.name || ''),
          branchId: String(d.branch_id || targetBranch.id),
          ownerName: typeof d.owner_name === 'string' ? d.owner_name : null,
        })).filter((d) => Boolean(d.name));
      }
    }

    const projectIdMatch = reportedProjectId ? reportedProjectId === cfg.projectId : null;
    const orgIdMatch = cfg.orgId && reportedOrgId ? reportedOrgId === cfg.orgId : null;

    return {
      apiStatus: projectIdMatch === false ? 'ERROR' : 'VERIFIED',
      apiLatencyMs,
      httpStatus: projectRes.status,
      error: projectIdMatch === false
        ? 'Project ID trả về từ Neon API không khớp NEON_PROJECT_ID đã cấu hình.'
        : null,
      projectName,
      orgId: reportedOrgId || cfg.orgId || null,
      regionId,
      plan: usageQuota.plan,
      defaultBranchName: targetBranch?.name || null,
      defaultDatabaseName: databases[0]?.name || null,
      branches,
      databases,
      endpoints,
      usageQuota,
      identityVerified: {
        projectIdMatch,
        orgIdMatch,
        regionReported: regionId,
      },
    };
  } catch (err) {
    return {
      apiStatus: 'ERROR',
      apiLatencyMs: Math.max(0, Date.now() - startedAt),
      httpStatus: null,
      error: redactNeonSecretText(err, cfg),
      projectName: null,
      orgId: cfg.orgId || null,
      regionId: null,
      plan: null,
      defaultBranchName: null,
      defaultDatabaseName: null,
      branches: [],
      databases: [],
      endpoints: [],
      usageQuota: {
        status: 'UNKNOWN',
        plan: null,
        computeTimeSeconds: null,
        activeTimeSeconds: null,
        writtenDataBytes: null,
        dataTransferBytes: null,
        syntheticStorageSizeBytes: null,
        periodStart: null,
        periodEnd: null,
        note: 'Không thể kết nối Neon Management API để đọc usage/quota.',
      },
      identityVerified: { projectIdMatch: null, orgIdMatch: null, regionReported: null },
    };
  }
}

/**
 * Tests Neon PostgreSQL connectivity strictly using read-only `SELECT 1 AS ok`.
 * Never writes data or modifies schema; always closes the client connection.
 */
export async function verifyNeonSqlConnectivity(
  options: NeonAdapterOptions = {}
): Promise<{
  sqlStatus: NeonSqlVerificationStatus;
  sqlLatencyMs: number | null;
  error: string | null;
}> {
  const cfg = readNeonConfig(options.env);
  if (!cfg.databaseUrl) {
    return {
      sqlStatus: 'NOT_CONFIGURED',
      sqlLatencyMs: null,
      error: 'Thiếu NEON_DATABASE_URL phía server.',
    };
  }

  const sqlTimeoutMs = options.sqlTimeoutMs ?? NEON_SQL_TIMEOUT_MS;
  const factory = options.sqlClientFactory || ((url: string) => defaultSqlClientFactory(url, sqlTimeoutMs));
  const startedAt = Date.now();
  let client: NeonSqlClientLike | null = null;

  try {
    client = factory(cfg.databaseUrl);
    await client.connect();
    const res = await client.query('SELECT 1 AS ok');
    const sqlLatencyMs = Math.max(0, Date.now() - startedAt);
    const val = res.rows?.[0]?.ok;
    if (val === 1 || val === '1') {
      return { sqlStatus: 'VERIFIED', sqlLatencyMs, error: null };
    }
    return {
      sqlStatus: 'ERROR',
      sqlLatencyMs,
      error: 'Kết quả kiểm tra SELECT 1 không hợp lệ.',
    };
  } catch (err) {
    return {
      sqlStatus: 'ERROR',
      sqlLatencyMs: Math.max(0, Date.now() - startedAt),
      error: redactNeonSecretText(err, cfg),
    };
  } finally {
    if (client) {
      await client.end().catch(() => {});
    }
  }
}

/**
 * Runs complete read-only Neon verification (Management API + PostgreSQL SELECT 1 separately).
 */
export async function verifyNeonFull(
  options: NeonAdapterOptions = {},
  previous?: NeonStatusSnapshot | null,
  includeSql = true
): Promise<NeonStatusSnapshot> {
  const cfg = readNeonConfig(options.env);
  const nowIso = (options.now ? options.now() : new Date()).toISOString();
  const base = buildInitialNeonStatusSnapshot(options.env, previous);

  const apiRes = await verifyNeonManagementApi(options);
  const sqlRes = includeSql
    ? await verifyNeonSqlConnectivity(options)
    : {
        sqlStatus: base.sqlStatus,
        sqlLatencyMs: base.sqlLatencyMs,
        error: base.sqlError,
      };

  const overallStatus = buildNeonOverallStatus(apiRes.apiStatus, sqlRes.sqlStatus);
  const combinedError = [apiRes.error, includeSql ? sqlRes.error : null].filter(Boolean).join(' | ') || null;

  return {
    ...base,
    configPresent: {
      apiKey: Boolean(cfg.apiKey),
      databaseUrl: Boolean(cfg.databaseUrl),
      orgId: Boolean(cfg.orgId),
      projectId: Boolean(cfg.projectId),
    },
    missingEnvKeys: getNeonMissingEnvKeys(cfg),
    projectId: cfg.projectId || base.projectId,
    projectName: apiRes.projectName ?? base.projectName,
    orgId: apiRes.orgId ?? base.orgId,
    regionId: apiRes.regionId ?? base.regionId,
    plan: apiRes.plan ?? base.plan,
    defaultBranchName: apiRes.defaultBranchName ?? base.defaultBranchName,
    defaultDatabaseName: apiRes.defaultDatabaseName ?? base.defaultDatabaseName,
    apiStatus: apiRes.apiStatus,
    sqlStatus: sqlRes.sqlStatus,
    overallStatus,
    apiLatencyMs: apiRes.apiLatencyMs,
    sqlLatencyMs: sqlRes.sqlLatencyMs,
    lastVerifiedAt: nowIso,
    lastApiVerifiedAt: apiRes.apiStatus === 'VERIFIED' ? nowIso : base.lastApiVerifiedAt,
    lastSqlVerifiedAt: includeSql && sqlRes.sqlStatus === 'VERIFIED' ? nowIso : base.lastSqlVerifiedAt,
    lastError: combinedError,
    apiError: apiRes.error,
    sqlError: includeSql ? sqlRes.error : base.sqlError,
    httpStatus: apiRes.httpStatus,
    branches: apiRes.apiStatus === 'VERIFIED' ? apiRes.branches : base.branches,
    databases: apiRes.apiStatus === 'VERIFIED' ? apiRes.databases : base.databases,
    endpoints: apiRes.apiStatus === 'VERIFIED' ? apiRes.endpoints : base.endpoints,
    usageQuota: apiRes.usageQuota,
    identityVerified: apiRes.identityVerified,
  };
}

export function createNeonLogEntry(params: {
  action: NeonLogEntry['action'];
  actor: string;
  role: RoleId;
  snapshot: NeonStatusSnapshot;
  summary?: string;
}): NeonLogEntry {
  const { action, actor, role, snapshot } = params;
  const latencyMs = snapshot.sqlLatencyMs ?? snapshot.apiLatencyMs ?? null;
  const defaultSummary = `Neon ${action}: API=${snapshot.apiStatus}, SQL=${snapshot.sqlStatus}${
    typeof latencyMs === 'number' ? ` (${latencyMs}ms)` : ''
  }${snapshot.lastError ? ` · ${snapshot.lastError}` : ''}`;
  return {
    id: makeNeonLogId(),
    action,
    actor,
    role,
    apiStatus: snapshot.apiStatus,
    sqlStatus: snapshot.sqlStatus,
    latencyMs,
    summary: redactNeonSecretText(params.summary || defaultSummary),
    at: snapshot.lastVerifiedAt || new Date().toISOString(),
  };
}

/**
 * Multi-provider recommendation foundation (Section 5):
 * Recommends Neon for suitable new serverless PostgreSQL projects WITHOUT auto-switching existing mappings.
 */
export function recommendDatabaseProvider(params: {
  existingProvider?: DatabaseProviderKind | null;
  isNewProject?: boolean;
  needsRelationalPostgres?: boolean;
  needsAuthAndStorageBundle?: boolean;
  isHubCore?: boolean;
}): DatabaseProviderRecommendation {
  if (params.isHubCore) {
    return {
      recommendedProvider: 'supabase_postgres',
      reasonVi: 'Supabase vẫn là database chính của TIM TECH HUB (không tự động chuyển đổi).',
      autoSwitchAllowed: false,
      primaryHubProvider: 'supabase_postgres',
    };
  }
  if (params.existingProvider && params.existingProvider !== 'unknown' && params.existingProvider !== 'none') {
    const kept =
      params.existingProvider === 'neon_postgres' ||
      params.existingProvider === 'firebase_firestore' ||
      params.existingProvider === 'postgres'
        ? params.existingProvider
        : 'supabase_postgres';
    return {
      recommendedProvider: kept,
      reasonVi: `Giữ nguyên provider hiện hữu (${params.existingProvider}) — hệ thống không tự động đổi nhà cung cấp.`,
      autoSwitchAllowed: false,
      primaryHubProvider: 'supabase_postgres',
    };
  }
  if (params.needsAuthAndStorageBundle) {
    return {
      recommendedProvider: 'supabase_postgres',
      reasonVi: 'Dự án cần Auth + Storage + Postgres tích hợp sẵn nên phù hợp Supabase Free tier.',
      autoSwitchAllowed: false,
      primaryHubProvider: 'supabase_postgres',
    };
  }
  if (params.isNewProject && params.needsRelationalPostgres) {
    return {
      recommendedProvider: 'neon_postgres',
      reasonVi: 'Dự án PostgreSQL serverless mới phù hợp Neon (branching + Free tier AWS Singapore, cách ly khỏi Supabase chính).',
      autoSwitchAllowed: false,
      primaryHubProvider: 'supabase_postgres',
    };
  }
  return {
    recommendedProvider: 'supabase_postgres',
    reasonVi: 'Mặc định giữ Supabase làm chuẩn chính cho hệ sinh thái khi chưa có yêu cầu Postgres tách biệt.',
    autoSwitchAllowed: false,
    primaryHubProvider: 'supabase_postgres',
  };
}
