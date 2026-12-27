import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { HubStore } from './src/types.ts';

export type PersistenceMode =
  | 'local_json'
  | 'experience_ephemeral'
  | 'supabase_postgres'
  | 'production_unconfigured';

export interface StorageRuntimeInfo {
  persistenceMode: PersistenceMode;
  isEphemeral: boolean;
  isVercel: boolean;
  supabaseConfigured: boolean;
  dbReady: boolean;
  dbHealthy: boolean;
  dbInitialized: boolean;
  currentVersion: number;
  lastHealthCheckAt: string | null;
  lastError: string | null;
  label: string;
}

export class OptimisticLockError extends Error {
  readonly expectedVersion: number;
  readonly actualVersion: number;

  constructor(expected: number, actual: number) {
    super(`Xung đột phiên bản dữ liệu (expected v${expected}, actual v${actual}). Vui lòng tải lại.`);
    this.name = 'OptimisticLockError';
    this.expectedVersion = expected;
    this.actualVersion = actual;
  }
}

export class DatabaseUnavailableError extends Error {
  readonly statusCode: number;

  constructor(message = 'Cơ sở dữ liệu Production không khả dụng (fail-closed).', statusCode = 503) {
    super(message);
    this.name = 'DatabaseUnavailableError';
    this.statusCode = statusCode;
  }
}

export interface StorageInitResult {
  store: HubStore | null;
  version: number;
  ready: boolean;
  error?: string;
}

export interface StorageLoadResult {
  store: HubStore | null;
  version: number;
}

export interface StorageSaveResult {
  version: number;
}

export interface StorageAdapter {
  readonly mode: PersistenceMode;
  readonly isEphemeral: boolean;
  init(): Promise<StorageInitResult>;
  load(): Promise<StorageLoadResult>;
  save(store: HubStore, expectedVersion?: number): Promise<StorageSaveResult>;
  probeHealth(force?: boolean): Promise<{ healthy: boolean; error: string | null; checkedAt: string; version: number }>;
  getRuntimeInfo(): StorageRuntimeInfo;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'tim-tech-hub.json');

export function isProductionMode(): boolean {
  return process.env.APP_MODE === 'production';
}

export function isVercelRuntime(): boolean {
  return Boolean(process.env.VERCEL === '1' || process.env.VERCEL === 'true' || process.env.VERCEL_ENV);
}

export function isSupabaseDbConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

/**
 * Determines persistence mode strictly:
 * - In Production (`APP_MODE=production`), Supabase MUST be configured.
 *   Never silently fall back to local JSON or ephemeral memory.
 * - Outside Production, use Supabase when configured, ephemeral memory on Vercel, or local JSON in dev.
 */
export function detectPersistenceMode(): PersistenceMode {
  if (isSupabaseDbConfigured()) return 'supabase_postgres';
  if (isProductionMode()) return 'production_unconfigured';
  if (isVercelRuntime()) return 'experience_ephemeral';
  return 'local_json';
}

function formatStorageLabel(mode: PersistenceMode, dbHealthy: boolean, dbInitialized: boolean): string {
  if (mode === 'production_unconfigured') {
    return 'Production Misconfigured (missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — fail-closed)';
  }
  if (mode === 'supabase_postgres') {
    if (!dbInitialized) return 'Supabase PostgreSQL (initializing — fail-closed until ready)';
    return dbHealthy
      ? 'Supabase PostgreSQL (async + optimistic lock + auto-recovery)'
      : 'Supabase PostgreSQL (unreachable — fail-closed, auto-recovering)';
  }
  if (mode === 'experience_ephemeral') {
    return 'Experience Mode (ephemeral serverless memory — resets on cold start)';
  }
  return dbHealthy
    ? 'Local Dev JSON (atomic tmp+rename + optimistic lock)'
    : 'Local Dev JSON (write error — fail-closed)';
}

export function buildStorageRuntimeInfo(params: {
  mode: PersistenceMode;
  version: number;
  dbInitialized: boolean;
  dbHealthy: boolean;
  lastHealthCheckAt: string | null;
  lastError: string | null;
}): StorageRuntimeInfo {
  const isVercel = isVercelRuntime();
  const supabaseConfigured = isSupabaseDbConfigured();
  const dbReady = params.mode === 'production_unconfigured'
    ? false
    : params.dbInitialized && params.dbHealthy;

  return {
    persistenceMode: params.mode,
    isEphemeral: params.mode === 'experience_ephemeral',
    isVercel,
    supabaseConfigured,
    dbReady,
    dbHealthy: params.dbHealthy,
    dbInitialized: params.dbInitialized,
    currentVersion: params.version,
    lastHealthCheckAt: params.lastHealthCheckAt,
    lastError: params.lastError,
    label: formatStorageLabel(params.mode, params.dbHealthy, params.dbInitialized),
  };
}

export function redactErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown storage error');
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/apikey[=:]\s*[^\s&]+/gi, 'apikey=[REDACTED]')
    .replace(/postgres(ql)?:\/\/[^/\s]+:[^@\s]+@/gi, 'postgresql://[REDACTED]@')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
    .slice(0, 260);
}

/**
 * Bounded retry helper for transient network/5xx/429 failures.
 * Never retries optimistic lock errors or 4xx client errors.
 */
async function withBoundedRetry<T>(
  operation: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number; shouldRetry?: (err: unknown) => boolean } = {}
): Promise<T> {
  const maxRetries = Math.min(3, Math.max(0, options.maxRetries ?? 2));
  const baseDelayMs = options.baseDelayMs ?? 120;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const retryable = options.shouldRetry ? options.shouldRetry(err) : false;
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 60);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * Math.pow(2, attempt) + jitter));
    }
  }
  throw lastError;
}

/**
 * Serializes mutations inside a single Node.js process so concurrent requests
 * execute atomically with deterministic optimistic-version checks.
 */
export class AsyncMutationMutex {
  private tail: Promise<void> = Promise.resolve();

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.tail;
    this.tail = prev.then(() => gate);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

interface CachedIdempotencyResult {
  status: number;
  body: unknown;
  version: number | null;
  expiresAt: number;
}

/**
 * Bounded in-memory idempotency store (TTL-scoped) preventing duplicate mutation
 * execution on client retries. Production distributed dedupe is backed by Supabase
 * unique constraints / workflow idempotency keys.
 */
export class IdempotencyCache {
  private readonly entries = new Map<string, CachedIdempotencyResult>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 500, ttlMs = 5 * 60_000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string): CachedIdempotencyResult | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry;
  }

  set(key: string, value: Omit<CachedIdempotencyResult, 'expiresAt'>): void {
    const now = Date.now();
    if (this.entries.size >= this.maxEntries) {
      for (const [k, v] of this.entries.entries()) {
        if (v.expiresAt <= now) this.entries.delete(k);
      }
      if (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next().value;
        if (oldest) this.entries.delete(oldest);
      }
    }
    this.entries.set(key, { ...value, expiresAt: now + this.ttlMs });
  }

  clear(): void {
    this.entries.clear();
  }
}

/**
 * Fail-closed adapter used when APP_MODE=production without Supabase credentials.
 * Never falls back to JSON or ephemeral memory.
 */
class ProductionUnconfiguredAdapter implements StorageAdapter {
  readonly mode: PersistenceMode = 'production_unconfigured';
  readonly isEphemeral = false;
  private lastHealthCheckAt: string | null = null;
  private readonly errorMsg =
    'Chế độ Production bắt buộc cấu hình SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY (fail-closed, không tự fallback sang JSON/demo).';

  async init(): Promise<StorageInitResult> {
    this.lastHealthCheckAt = new Date().toISOString();
    return { store: null, version: 0, ready: false, error: this.errorMsg };
  }

  async load(): Promise<StorageLoadResult> {
    throw new DatabaseUnavailableError(this.errorMsg);
  }

  async save(): Promise<StorageSaveResult> {
    throw new DatabaseUnavailableError(this.errorMsg);
  }

  async probeHealth(): Promise<{ healthy: boolean; error: string | null; checkedAt: string; version: number }> {
    this.lastHealthCheckAt = new Date().toISOString();
    return { healthy: false, error: this.errorMsg, checkedAt: this.lastHealthCheckAt, version: 0 };
  }

  getRuntimeInfo(): StorageRuntimeInfo {
    return buildStorageRuntimeInfo({
      mode: this.mode,
      version: 0,
      dbInitialized: false,
      dbHealthy: false,
      lastHealthCheckAt: this.lastHealthCheckAt,
      lastError: this.errorMsg,
    });
  }
}

class LocalJsonStorageAdapter implements StorageAdapter {
  readonly mode: PersistenceMode = 'local_json';
  readonly isEphemeral = false;
  private version = 0;
  private initialized = false;
  private healthy = true;
  private lastHealthCheckAt: string | null = null;
  private lastError: string | null = null;
  private readonly filePath: string;
  private readonly dataDir: string;

  constructor(customFilePath?: string) {
    this.filePath = customFilePath ? path.resolve(customFilePath) : DATA_FILE;
    this.dataDir = path.dirname(this.filePath);
  }

  async init(): Promise<StorageInitResult> {
    try {
      const result = await this.load();
      this.initialized = true;
      this.healthy = true;
      this.lastError = null;
      this.lastHealthCheckAt = new Date().toISOString();
      return { ...result, ready: true };
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.healthy = false;
      this.lastError = msg;
      this.lastHealthCheckAt = new Date().toISOString();
      return { store: null, version: this.version, ready: false, error: msg };
    }
  }

  async load(): Promise<StorageLoadResult> {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = await fs.promises.readFile(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as HubStore & { meta?: { storeVersion?: number } };
        this.version = typeof parsed?.meta?.storeVersion === 'number' && parsed.meta.storeVersion >= 1
          ? parsed.meta.storeVersion
          : 1;
        this.healthy = true;
        this.lastError = null;
        return { store: parsed, version: this.version };
      }
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.healthy = false;
      this.lastError = msg;
      console.error('[storage:local_json] Failed to read data file:', msg);
      throw new DatabaseUnavailableError(`Không thể đọc dữ liệu cục bộ: ${msg}`);
    }
    this.version = 0;
    return { store: null, version: 0 };
  }

  async save(store: HubStore, expectedVersion?: number): Promise<StorageSaveResult> {
    if (expectedVersion !== undefined && expectedVersion !== this.version) {
      throw new OptimisticLockError(expectedVersion, this.version);
    }
    const nextVersion = Math.max(1, (expectedVersion ?? this.version) + 1);
    const snapshot = structuredClone(store);
    snapshot.meta = {
      ...snapshot.meta,
      storeVersion: nextVersion,
    };

    try {
      await fs.promises.mkdir(this.dataDir, { recursive: true });
      const nonce = crypto.randomBytes(6).toString('hex');
      const tmpFile = path.join(this.dataDir, `.${path.basename(this.filePath)}.${process.pid}.${nonce}.tmp`);
      await fs.promises.writeFile(tmpFile, JSON.stringify(snapshot, null, 2), 'utf-8');
      await fs.promises.rename(tmpFile, this.filePath);
      this.version = nextVersion;
      this.initialized = true;
      this.healthy = true;
      this.lastError = null;
      this.lastHealthCheckAt = new Date().toISOString();
      return { version: this.version };
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.healthy = false;
      this.lastError = msg;
      this.lastHealthCheckAt = new Date().toISOString();
      throw new DatabaseUnavailableError(`Ghi file JSON cục bộ thất bại: ${msg}`);
    }
  }

  async probeHealth(): Promise<{ healthy: boolean; error: string | null; checkedAt: string; version: number }> {
    const checkedAt = new Date().toISOString();
    this.lastHealthCheckAt = checkedAt;
    try {
      await fs.promises.mkdir(this.dataDir, { recursive: true });
      await fs.promises.access(this.dataDir, fs.constants.R_OK | fs.constants.W_OK);
      this.healthy = true;
      this.lastError = null;
      return { healthy: true, error: null, checkedAt, version: this.version };
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.healthy = false;
      this.lastError = msg;
      return { healthy: false, error: msg, checkedAt, version: this.version };
    }
  }

  getRuntimeInfo(): StorageRuntimeInfo {
    return buildStorageRuntimeInfo({
      mode: this.mode,
      version: this.version,
      dbInitialized: this.initialized,
      dbHealthy: this.healthy,
      lastHealthCheckAt: this.lastHealthCheckAt,
      lastError: this.lastError,
    });
  }
}

let ephemeralSnapshot: HubStore | null = null;
let ephemeralVersion = 0;

export function resetEphemeralStorageForTests(): void {
  ephemeralSnapshot = null;
  ephemeralVersion = 0;
}

class EphemeralMemoryStorageAdapter implements StorageAdapter {
  readonly mode: PersistenceMode = 'experience_ephemeral';
  readonly isEphemeral = true;
  private initialized = false;
  private lastHealthCheckAt: string | null = null;

  async init(): Promise<StorageInitResult> {
    this.initialized = true;
    this.lastHealthCheckAt = new Date().toISOString();
    return {
      store: ephemeralSnapshot ? structuredClone(ephemeralSnapshot) : null,
      version: ephemeralVersion,
      ready: true,
    };
  }

  async load(): Promise<StorageLoadResult> {
    return {
      store: ephemeralSnapshot ? structuredClone(ephemeralSnapshot) : null,
      version: ephemeralVersion,
    };
  }

  async save(store: HubStore, expectedVersion?: number): Promise<StorageSaveResult> {
    if (expectedVersion !== undefined && expectedVersion !== ephemeralVersion) {
      throw new OptimisticLockError(expectedVersion, ephemeralVersion);
    }
    ephemeralVersion += 1;
    const cloned = structuredClone(store);
    cloned.meta = { ...cloned.meta, storeVersion: ephemeralVersion };
    ephemeralSnapshot = cloned;
    this.initialized = true;
    this.lastHealthCheckAt = new Date().toISOString();
    return { version: ephemeralVersion };
  }

  async probeHealth(): Promise<{ healthy: boolean; error: string | null; checkedAt: string; version: number }> {
    const checkedAt = new Date().toISOString();
    this.lastHealthCheckAt = checkedAt;
    return { healthy: true, error: null, checkedAt, version: ephemeralVersion };
  }

  getRuntimeInfo(): StorageRuntimeInfo {
    return buildStorageRuntimeInfo({
      mode: this.mode,
      version: ephemeralVersion,
      dbInitialized: this.initialized,
      dbHealthy: true,
      lastHealthCheckAt: this.lastHealthCheckAt,
      lastError: null,
    });
  }
}

/**
 * Async Supabase PostgreSQL adapter (V3.2.0):
 * - Singleflight cold-start initialization.
 * - Checks remote state BEFORE any seed write (never clobbers existing DB data).
 * - Bounded retry on transient 5xx / 429 / network errors.
 * - Optimistic locking via `version` column (409 on conflict, never overwrites).
 * - Active probeHealth() with cooldown so runtime recovers automatically after DB outages.
 */
class SupabasePostgresStorageAdapter implements StorageAdapter {
  readonly mode: PersistenceMode = 'supabase_postgres';
  readonly isEphemeral = false;
  private version = 0;
  private initialized = false;
  private healthy = false;
  private lastHealthCheckAt: string | null = null;
  private lastProbeEpochMs = 0;
  private lastError: string | null = null;
  private memoryCache: HubStore | null = null;

  private getCredentials(): { baseUrl: string; serviceKey: string } {
    const baseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!baseUrl || !serviceKey) {
      throw new DatabaseUnavailableError('Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.');
    }
    return { baseUrl, serviceKey };
  }

  private isTransientError(err: unknown): boolean {
    if (err instanceof OptimisticLockError) return false;
    if (err instanceof DatabaseUnavailableError) {
      return err.statusCode >= 500 || err.statusCode === 429 || err.statusCode === 503;
    }
    const msg = err instanceof Error ? err.message : '';
    return /timeout|abort|fetch failed|ECONNRESET|ENOTFOUND|ETIMEDOUT|network/i.test(msg);
  }

  async init(): Promise<StorageInitResult> {
    try {
      const result = await withBoundedRetry(() => this.load(), {
        maxRetries: 2,
        baseDelayMs: 150,
        shouldRetry: (err) => this.isTransientError(err),
      });
      this.initialized = true;
      this.healthy = true;
      this.lastError = null;
      this.lastHealthCheckAt = new Date().toISOString();
      this.lastProbeEpochMs = Date.now();
      return { ...result, ready: true };
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.initialized = false;
      this.healthy = false;
      this.lastError = msg;
      this.lastHealthCheckAt = new Date().toISOString();
      this.lastProbeEpochMs = Date.now();
      console.error('[storage:supabase] Init failed (fail-closed):', msg);
      return { store: null, version: this.version, ready: false, error: msg };
    }
  }

  async load(): Promise<StorageLoadResult> {
    const { baseUrl, serviceKey } = this.getCredentials();
    const url = `${baseUrl}/rest/v1/tim_hub_snapshots?id=eq.primary&select=payload,version`;
    const res = await fetch(url, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      const code = res.status >= 500 || res.status === 429 ? 503 : 503;
      this.healthy = false;
      this.lastError = `Supabase load HTTP ${res.status}. Kiểm tra migration 0001_tim_tech_hub_schema.sql.`;
      this.lastHealthCheckAt = new Date().toISOString();
      throw new DatabaseUnavailableError(this.lastError, code);
    }
    const rows = (await res.json()) as Array<{ payload?: HubStore; version?: number }>;
    this.healthy = true;
    this.lastError = null;
    this.lastHealthCheckAt = new Date().toISOString();
    this.lastProbeEpochMs = Date.now();
    if (Array.isArray(rows) && rows[0]?.payload && Array.isArray(rows[0].payload.projects)) {
      this.memoryCache = structuredClone(rows[0].payload);
      this.version = typeof rows[0].version === 'number' ? rows[0].version : 1;
      this.initialized = true;
      return { store: structuredClone(this.memoryCache), version: this.version };
    }
    this.version = 0;
    return { store: null, version: 0 };
  }

  async save(store: HubStore, expectedVersion?: number): Promise<StorageSaveResult> {
    const { baseUrl, serviceKey } = this.getCredentials();
    const targetExpected = expectedVersion !== undefined ? expectedVersion : this.version;
    const payloadToPersist = structuredClone(store);

    // First-time insert only when remote row does not yet exist (version === 0)
    if (targetExpected === 0) {
      payloadToPersist.meta = { ...payloadToPersist.meta, storeVersion: 1 };
      const insertRes = await withBoundedRetry(
        async () => {
          const r = await fetch(`${baseUrl}/rest/v1/tim_hub_snapshots`, {
            method: 'POST',
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              'Content-Type': 'application/json',
              Prefer: 'return=representation',
            },
            redirect: 'error',
            body: JSON.stringify({
              id: 'primary',
              schema_version: payloadToPersist.meta.schemaVersion,
              payload: payloadToPersist,
              version: 1,
              updated_at: new Date().toISOString(),
            }),
            signal: AbortSignal.timeout(6000),
          });
          if (r.status === 409) {
            throw new OptimisticLockError(0, Math.max(1, this.version));
          }
          if (!r.ok) {
            throw new DatabaseUnavailableError(`Supabase seed insert HTTP ${r.status}.`, r.status >= 500 || r.status === 429 ? r.status : 503);
          }
          return r;
        },
        { maxRetries: 2, shouldRetry: (err) => this.isTransientError(err) }
      ).catch((err) => {
        if (!(err instanceof OptimisticLockError)) {
          this.healthy = false;
          this.lastError = redactErrorMessage(err);
          this.lastHealthCheckAt = new Date().toISOString();
        }
        throw err;
      });
      await insertRes.text().catch(() => '');
      this.memoryCache = payloadToPersist;
      this.version = 1;
      this.initialized = true;
      this.healthy = true;
      this.lastError = null;
      this.lastHealthCheckAt = new Date().toISOString();
      return { version: this.version };
    }

    // Optimistic locking PATCH matching expected version
    const nextVersion = targetExpected + 1;
    payloadToPersist.meta = { ...payloadToPersist.meta, storeVersion: nextVersion };

    const patchRes = await withBoundedRetry(
      async () => {
        const r = await fetch(
          `${baseUrl}/rest/v1/tim_hub_snapshots?id=eq.primary&version=eq.${targetExpected}`,
          {
            method: 'PATCH',
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              'Content-Type': 'application/json',
              Prefer: 'return=representation',
            },
            redirect: 'error',
            body: JSON.stringify({
              schema_version: payloadToPersist.meta.schemaVersion,
              payload: payloadToPersist,
              version: nextVersion,
              updated_at: new Date().toISOString(),
            }),
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!r.ok) {
          throw new DatabaseUnavailableError(`Supabase persist HTTP ${r.status}.`, r.status >= 500 || r.status === 429 ? r.status : 503);
        }
        return r;
      },
      { maxRetries: 2, shouldRetry: (err) => this.isTransientError(err) }
    ).catch((err) => {
      this.healthy = false;
      this.lastError = redactErrorMessage(err);
      this.lastHealthCheckAt = new Date().toISOString();
      throw err;
    });

    const updated = (await patchRes.json()) as Array<{ version?: number }>;
    if (!Array.isArray(updated) || updated.length === 0) {
      throw new OptimisticLockError(targetExpected, this.version);
    }
    const confirmedVersion = typeof updated[0]?.version === 'number' ? updated[0].version : nextVersion;
    this.memoryCache = payloadToPersist;
    this.version = confirmedVersion;
    this.initialized = true;
    this.healthy = true;
    this.lastError = null;
    this.lastHealthCheckAt = new Date().toISOString();
    return { version: this.version };
  }

  async probeHealth(force = false): Promise<{ healthy: boolean; error: string | null; checkedAt: string; version: number }> {
    const nowMs = Date.now();
    // Avoid hammering Supabase on rapid health checks while still recovering quickly (5s cooldown)
    if (!force && this.lastHealthCheckAt && nowMs - this.lastProbeEpochMs < 5000) {
      return {
        healthy: this.healthy,
        error: this.lastError,
        checkedAt: this.lastHealthCheckAt,
        version: this.version,
      };
    }
    this.lastProbeEpochMs = nowMs;
    const checkedAt = new Date().toISOString();
    this.lastHealthCheckAt = checkedAt;

    try {
      const { baseUrl, serviceKey } = this.getCredentials();
      const res = await fetch(`${baseUrl}/rest/v1/tim_hub_snapshots?id=eq.primary&select=version`, {
        method: 'GET',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Accept: 'application/json',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) {
        this.healthy = false;
        this.lastError = `Supabase health probe HTTP ${res.status}.`;
        return { healthy: false, error: this.lastError, checkedAt, version: this.version };
      }
      const rows = (await res.json()) as Array<{ version?: number }>;
      if (Array.isArray(rows) && typeof rows[0]?.version === 'number') {
        this.version = rows[0].version;
      }
      this.healthy = true;
      this.lastError = null;
      return { healthy: true, error: null, checkedAt, version: this.version };
    } catch (err) {
      this.healthy = false;
      this.lastError = redactErrorMessage(err);
      return { healthy: false, error: this.lastError, checkedAt, version: this.version };
    }
  }

  getRuntimeInfo(): StorageRuntimeInfo {
    return buildStorageRuntimeInfo({
      mode: this.mode,
      version: this.version,
      dbInitialized: this.initialized,
      dbHealthy: this.healthy,
      lastHealthCheckAt: this.lastHealthCheckAt,
      lastError: this.lastError,
    });
  }
}

export function createStorageAdapter(options?: { localFilePath?: string }): StorageAdapter {
  const mode = detectPersistenceMode();
  if (mode === 'supabase_postgres') {
    return new SupabasePostgresStorageAdapter();
  }
  if (mode === 'production_unconfigured') {
    return new ProductionUnconfiguredAdapter();
  }
  if (mode === 'experience_ephemeral') {
    return new EphemeralMemoryStorageAdapter();
  }
  return new LocalJsonStorageAdapter(options?.localFilePath);
}

export {
  LocalJsonStorageAdapter,
  EphemeralMemoryStorageAdapter,
  SupabasePostgresStorageAdapter,
  ProductionUnconfiguredAdapter,
};
