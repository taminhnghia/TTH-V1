import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { DurableIdempotencyRecord, HubStore } from './src/types.ts';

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
  snapshotLoaded: boolean;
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
  recoveredFromTimeoutCommit?: boolean;
}

export interface HealthProbeResult {
  healthy: boolean;
  error: string | null;
  checkedAt: string;
  version: number;
  recovered?: boolean;
  needsReload?: boolean;
}

export interface StorageAdapter {
  readonly mode: PersistenceMode;
  readonly isEphemeral: boolean;
  init(): Promise<StorageInitResult>;
  load(): Promise<StorageLoadResult>;
  save(store: HubStore, expectedVersion?: number): Promise<StorageSaveResult>;
  probeHealth(force?: boolean): Promise<HealthProbeResult>;
  getRuntimeInfo(): StorageRuntimeInfo;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'tim-tech-hub.json');

export function isValidHubStoreSnapshot(candidate: unknown): candidate is HubStore {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
  const obj = candidate as Record<string, unknown>;
  return (
    Array.isArray(obj.projects) &&
    Array.isArray(obj.services) &&
    Array.isArray(obj.factoryAgents) &&
    Boolean(obj.meta && typeof obj.meta === 'object' && !Array.isArray(obj.meta))
  );
}

export function isProductionMode(): boolean {
  return process.env.APP_MODE === 'production';
}

export function isVercelRuntime(): boolean {
  return Boolean(process.env.VERCEL === '1' || process.env.VERCEL === 'true' || process.env.VERCEL_ENV);
}

export function isSupabaseDbConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function detectPersistenceMode(): PersistenceMode {
  if (isSupabaseDbConfigured()) return 'supabase_postgres';
  if (isProductionMode()) return 'production_unconfigured';
  if (isVercelRuntime()) return 'experience_ephemeral';
  return 'local_json';
}

function formatStorageLabel(
  mode: PersistenceMode,
  dbHealthy: boolean,
  dbInitialized: boolean,
  snapshotLoaded: boolean
): string {
  if (mode === 'production_unconfigured') {
    return 'Production Misconfigured (missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — fail-closed)';
  }
  if (mode === 'supabase_postgres') {
    if (!dbInitialized || !snapshotLoaded) {
      return 'Supabase PostgreSQL (awaiting valid committed snapshot — fail-closed)';
    }
    return dbHealthy
      ? 'Supabase PostgreSQL (async + optimistic lock + timeout-commit recovery)'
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
  snapshotLoaded: boolean;
  lastHealthCheckAt: string | null;
  lastError: string | null;
}): StorageRuntimeInfo {
  const isVercel = isVercelRuntime();
  const supabaseConfigured = isSupabaseDbConfigured();
  const dbReady =
    params.mode === 'production_unconfigured'
      ? false
      : params.dbInitialized && params.dbHealthy && params.snapshotLoaded;

  return {
    persistenceMode: params.mode,
    isEphemeral: params.mode === 'experience_ephemeral',
    isVercel,
    supabaseConfigured,
    dbReady,
    dbHealthy: params.dbHealthy,
    dbInitialized: params.dbInitialized,
    snapshotLoaded: params.snapshotLoaded,
    currentVersion: params.version,
    lastHealthCheckAt: params.lastHealthCheckAt,
    lastError: params.lastError,
    label: formatStorageLabel(params.mode, params.dbHealthy, params.dbInitialized, params.snapshotLoaded),
  };
}

export function redactErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown storage error');
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/apikey[=:]\s*[^\s&]+/gi, 'apikey=[REDACTED]')
    .replace(/postgres(ql)?:\/\/[^/\s]+:[^@\s]+@/gi, 'postgresql://[REDACTED]@')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
    .replace(/\b(gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{16,}|vcp_[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,})\b/g, '[REDACTED_TOKEN]')
    .slice(0, 260);
}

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
 * Full-lifecycle async mutex.
 * Supports both runExclusive(fn) and acquire() -> release() so HTTP mutation
 * middleware can serialize the entire read -> modify -> commit lifecycle.
 */
export class AsyncMutationMutex {
  private tail: Promise<void> = Promise.resolve();

  async acquire(): Promise<() => void> {
    let releaseFn!: () => void;
    let released = false;
    const gate = new Promise<void>((resolve) => {
      releaseFn = () => {
        if (released) return;
        released = true;
        resolve();
      };
    });
    const prev = this.tail;
    this.tail = prev.then(() => gate);
    await prev;
    return releaseFn;
  }

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = canonicalizeValue((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function computeIdempotencyFingerprint(method: string, routePath: string, body: unknown): string {
  const canonical = JSON.stringify({
    m: method.toUpperCase(),
    p: routePath,
    b: canonicalizeValue(body ?? null),
  });
  return `sha256:${crypto.createHash('sha256').update(canonical).digest('hex')}`;
}

export interface IdempotencyLookupResult {
  hit: boolean;
  mismatch: boolean;
  status?: number;
  body?: unknown;
  version?: number;
}

export class IdempotencyCache {
  private readonly entries = new Map<string, {
    fingerprint: string;
    status: number;
    body: unknown;
    version: number;
    expiresAt: number;
  }>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries = 500, ttlMs = 24 * 60 * 60_000) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  lookup(
    scopedKey: string,
    fingerprint: string,
    durableMap?: Record<string, DurableIdempotencyRecord>
  ): IdempotencyLookupResult {
    const now = Date.now();
    const mem = this.entries.get(scopedKey);
    if (mem) {
      if (mem.expiresAt <= now) {
        this.entries.delete(scopedKey);
      } else if (mem.fingerprint !== fingerprint) {
        return { hit: true, mismatch: true };
      } else {
        return { hit: true, mismatch: false, status: mem.status, body: mem.body, version: mem.version };
      }
    }

    const durable = durableMap?.[scopedKey];
    if (durable) {
      const exp = Date.parse(durable.expiresAt);
      if (Number.isFinite(exp) && exp > now) {
        if (durable.fingerprint !== fingerprint) {
          return { hit: true, mismatch: true };
        }
        this.entries.set(scopedKey, {
          fingerprint: durable.fingerprint,
          status: durable.status,
          body: durable.body,
          version: durable.version,
          expiresAt: exp,
        });
        return { hit: true, mismatch: false, status: durable.status, body: durable.body, version: durable.version };
      }
    }

    return { hit: false, mismatch: false };
  }

  record(
    scopedKey: string,
    value: { fingerprint: string; status: number; body: unknown; version: number }
  ): DurableIdempotencyRecord {
    const now = Date.now();
    const expiresAtMs = now + this.ttlMs;
    if (this.entries.size >= this.maxEntries) {
      for (const [k, v] of this.entries.entries()) {
        if (v.expiresAt <= now) this.entries.delete(k);
      }
      if (this.entries.size >= this.maxEntries) {
        const oldest = this.entries.keys().next().value;
        if (oldest) this.entries.delete(oldest);
      }
    }
    this.entries.set(scopedKey, { ...value, expiresAt: expiresAtMs });
    return {
      fingerprint: value.fingerprint,
      status: value.status,
      body: structuredClone(value.body),
      version: value.version,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
    };
  }

  // Convenience getter for compatibility
  get(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry;
  }

  pruneDurableMap(durableMap: Record<string, DurableIdempotencyRecord>, maxDurable = 200): void {
    const now = Date.now();
    const validEntries = Object.entries(durableMap).filter(([, rec]) => {
      const exp = Date.parse(rec.expiresAt);
      return Number.isFinite(exp) && exp > now;
    });
    if (validEntries.length > maxDurable) {
      validEntries.sort((a, b) => Date.parse(b[1].createdAt) - Date.parse(a[1].createdAt));
      validEntries.length = maxDurable;
    }
    for (const k of Object.keys(durableMap)) {
      delete durableMap[k];
    }
    for (const [k, v] of validEntries) {
      durableMap[k] = v;
    }
  }

  clear(): void {
    this.entries.clear();
  }
}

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

  async probeHealth(): Promise<HealthProbeResult> {
    this.lastHealthCheckAt = new Date().toISOString();
    return { healthy: false, error: this.errorMsg, checkedAt: this.lastHealthCheckAt, version: 0 };
  }

  getRuntimeInfo(): StorageRuntimeInfo {
    return buildStorageRuntimeInfo({
      mode: this.mode,
      version: 0,
      dbInitialized: false,
      dbHealthy: false,
      snapshotLoaded: false,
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
  private snapshotLoaded = false;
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
      this.snapshotLoaded = Boolean(result.store);
      this.lastError = null;
      this.lastHealthCheckAt = new Date().toISOString();
      return { ...result, ready: true };
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.healthy = false;
      this.snapshotLoaded = false;
      this.lastError = msg;
      this.lastHealthCheckAt = new Date().toISOString();
      return { store: null, version: this.version, ready: false, error: msg };
    }
  }

  async load(): Promise<StorageLoadResult> {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = await fs.promises.readFile(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as unknown;
        if (!isValidHubStoreSnapshot(parsed)) {
          throw new Error('Dữ liệu JSON cục bộ bị sai cấu trúc snapshot (malformed).');
        }
        const metaVer = (parsed.meta as { storeVersion?: number }).storeVersion;
        this.version = typeof metaVer === 'number' && metaVer >= 1 ? metaVer : 1;
        this.snapshotLoaded = true;
        this.healthy = true;
        this.lastError = null;
        return { store: parsed, version: this.version };
      }
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.healthy = false;
      this.snapshotLoaded = false;
      this.lastError = msg;
      console.error('[storage:local_json] Failed to read data file:', msg);
      throw new DatabaseUnavailableError(`Không thể đọc dữ liệu cục bộ: ${msg}`);
    }
    this.version = 0;
    this.snapshotLoaded = false;
    return { store: null, version: 0 };
  }

  async save(store: HubStore, expectedVersion?: number): Promise<StorageSaveResult> {
    if (expectedVersion !== undefined && expectedVersion !== this.version) {
      throw new OptimisticLockError(expectedVersion, this.version);
    }
    const nextVersion = Math.max(1, (expectedVersion ?? this.version) + 1);
    const snapshot = structuredClone(store);
    snapshot.meta = { ...snapshot.meta, storeVersion: nextVersion };

    try {
      await fs.promises.mkdir(this.dataDir, { recursive: true });
      const nonce = crypto.randomBytes(6).toString('hex');
      const tmpFile = path.join(this.dataDir, `.${path.basename(this.filePath)}.${process.pid}.${nonce}.tmp`);
      await fs.promises.writeFile(tmpFile, JSON.stringify(snapshot, null, 2), 'utf-8');
      await fs.promises.rename(tmpFile, this.filePath);
      this.version = nextVersion;
      this.initialized = true;
      this.healthy = true;
      this.snapshotLoaded = true;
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

  async probeHealth(): Promise<HealthProbeResult> {
    const checkedAt = new Date().toISOString();
    const wasUnhealthy = !this.healthy;
    this.lastHealthCheckAt = checkedAt;
    try {
      await fs.promises.mkdir(this.dataDir, { recursive: true });
      await fs.promises.access(this.dataDir, fs.constants.R_OK | fs.constants.W_OK);
      this.healthy = true;
      this.lastError = null;
      return {
        healthy: true,
        error: null,
        checkedAt,
        version: this.version,
        recovered: wasUnhealthy,
        needsReload: wasUnhealthy,
      };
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
      snapshotLoaded: this.snapshotLoaded,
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
  private snapshotLoaded = false;
  private lastHealthCheckAt: string | null = null;

  async init(): Promise<StorageInitResult> {
    this.initialized = true;
    this.snapshotLoaded = Boolean(ephemeralSnapshot);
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
    this.snapshotLoaded = true;
    this.lastHealthCheckAt = new Date().toISOString();
    return { version: ephemeralVersion };
  }

  async probeHealth(): Promise<HealthProbeResult> {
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
      snapshotLoaded: this.snapshotLoaded,
      lastHealthCheckAt: this.lastHealthCheckAt,
      lastError: null,
    });
  }
}

/**
 * Async Supabase PostgreSQL adapter (V3.2.1):
 * - Validates snapshot integrity strictly (never treats malformed data as empty!).
 * - Never reports dbReady=true before a valid committed snapshot is loaded or saved.
 * - Handles cold-start race on initial seed (409 -> caller reloads committed snapshot).
 * - Handles timeout-after-commit on PATCH by verifying remote version before retrying.
 * - Active probeHealth() detects DB recovery and signals `needsReload` when remote version drifted.
 */
class SupabasePostgresStorageAdapter implements StorageAdapter {
  readonly mode: PersistenceMode = 'supabase_postgres';
  readonly isEphemeral = false;
  private version = 0;
  private initialized = false;
  private healthy = false;
  private snapshotLoaded = false;
  private lastHealthCheckAt: string | null = null;
  private lastProbeEpochMs = 0;
  private lastError: string | null = null;
  private memoryCache: HubStore | null = null;
  private readonly requestTimeoutMs: number;
  private readonly probeCooldownMs: number;

  constructor(options?: { requestTimeoutMs?: number; probeCooldownMs?: number }) {
    this.requestTimeoutMs = options?.requestTimeoutMs ?? 6000;
    this.probeCooldownMs = options?.probeCooldownMs ?? 5000;
  }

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
        baseDelayMs: 120,
        shouldRetry: (err) => {
          // Never retry malformed snapshot errors
          if (err instanceof DatabaseUnavailableError && /malformed|sai cấu trúc/i.test(err.message)) {
            return false;
          }
          return this.isTransientError(err);
        },
      });
      this.initialized = true;
      this.healthy = true;
      this.snapshotLoaded = Boolean(result.store);
      this.lastError = null;
      this.lastHealthCheckAt = new Date().toISOString();
      this.lastProbeEpochMs = Date.now();
      return { ...result, ready: true };
    } catch (err) {
      const msg = redactErrorMessage(err);
      this.initialized = false;
      this.healthy = false;
      this.snapshotLoaded = false;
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
      signal: AbortSignal.timeout(this.requestTimeoutMs),
    });
    if (!res.ok) {
      this.healthy = false;
      this.snapshotLoaded = false;
      this.lastError = `Supabase load HTTP ${res.status}. Kiểm tra migration 0001_tim_tech_hub_schema.sql.`;
      this.lastHealthCheckAt = new Date().toISOString();
      throw new DatabaseUnavailableError(this.lastError, res.status >= 500 || res.status === 429 ? res.status : 503);
    }

    let rows: unknown;
    try {
      rows = await res.json();
    } catch {
      this.healthy = false;
      this.snapshotLoaded = false;
      this.lastError = 'Supabase snapshot response malformed JSON — refuse to overwrite.';
      throw new DatabaseUnavailableError(this.lastError, 503);
    }

    if (!Array.isArray(rows)) {
      this.healthy = false;
      this.snapshotLoaded = false;
      this.lastError = 'Supabase snapshot response malformed (expected array) — refuse to overwrite.';
      throw new DatabaseUnavailableError(this.lastError, 503);
    }

    this.lastHealthCheckAt = new Date().toISOString();
    this.lastProbeEpochMs = Date.now();

    if (rows.length === 0) {
      // Genuinely empty table (verified HTTP 200 []). NOT ready until valid seed is saved!
      this.version = 0;
      this.healthy = true;
      this.snapshotLoaded = false;
      this.lastError = null;
      return { store: null, version: 0 };
    }

    const row = rows[0] as { payload?: unknown; version?: unknown };
    if (!isValidHubStoreSnapshot(row?.payload) || typeof row?.version !== 'number' || !Number.isInteger(row.version) || row.version < 1) {
      this.healthy = false;
      this.snapshotLoaded = false;
      this.lastError = 'Malformed production snapshot detected in tim_hub_snapshots — fail-closed, never overwrite!';
      throw new DatabaseUnavailableError(this.lastError, 503);
    }

    this.memoryCache = structuredClone(row.payload);
    this.version = row.version;
    this.initialized = true;
    this.healthy = true;
    this.snapshotLoaded = true;
    this.lastError = null;
    return { store: structuredClone(this.memoryCache), version: this.version };
  }

  async save(store: HubStore, expectedVersion?: number): Promise<StorageSaveResult> {
    const { baseUrl, serviceKey } = this.getCredentials();
    const targetExpected = expectedVersion !== undefined ? expectedVersion : this.version;
    const payloadToPersist = structuredClone(store);

    // First-time insert only when remote row was confirmed empty (version === 0)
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
            signal: AbortSignal.timeout(this.requestTimeoutMs),
          });
          if (r.status === 409) {
            throw new OptimisticLockError(0, Math.max(1, this.version));
          }
          if (!r.ok) {
            throw new DatabaseUnavailableError(`Supabase seed insert HTTP ${r.status}.`, r.status >= 500 || r.status === 429 ? r.status : 503);
          }
          return r;
        },
        { maxRetries: 1, shouldRetry: (err) => this.isTransientError(err) }
      ).catch(async (err) => {
        if (err instanceof OptimisticLockError) throw err;
        // Timeout-after-commit check on initial insert
        try {
          const check = await this.load();
          if (check.version >= 1) {
            throw new OptimisticLockError(0, check.version);
          }
        } catch (checkErr) {
          if (checkErr instanceof OptimisticLockError) throw checkErr;
        }
        this.healthy = false;
        this.lastError = redactErrorMessage(err);
        this.lastHealthCheckAt = new Date().toISOString();
        throw err;
      });
      await insertRes.text().catch(() => '');
      this.memoryCache = payloadToPersist;
      this.version = 1;
      this.initialized = true;
      this.healthy = true;
      this.snapshotLoaded = true;
      this.lastError = null;
      this.lastHealthCheckAt = new Date().toISOString();
      return { version: this.version };
    }

    // Optimistic locking PATCH matching expected version with timeout-after-commit reconciliation
    const nextVersion = targetExpected + 1;
    payloadToPersist.meta = { ...payloadToPersist.meta, storeVersion: nextVersion };

    const maxAttempts = 2;
    let lastErr: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const patchRes = await fetch(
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
            signal: AbortSignal.timeout(this.requestTimeoutMs),
          }
        );
        if (!patchRes.ok) {
          throw new DatabaseUnavailableError(
            `Supabase persist HTTP ${patchRes.status}.`,
            patchRes.status >= 500 || patchRes.status === 429 ? patchRes.status : 503
          );
        }
        const updated = (await patchRes.json()) as Array<{ version?: number }>;
        if (!Array.isArray(updated) || updated.length === 0) {
          throw new OptimisticLockError(targetExpected, this.version);
        }
        const confirmedVersion = typeof updated[0]?.version === 'number' ? updated[0].version : nextVersion;
        this.memoryCache = payloadToPersist;
        this.version = confirmedVersion;
        this.initialized = true;
        this.healthy = true;
        this.snapshotLoaded = true;
        this.lastError = null;
        this.lastHealthCheckAt = new Date().toISOString();
        return { version: this.version };
      } catch (err) {
        lastErr = err;
        if (err instanceof OptimisticLockError) throw err;

        // Reconcile timeout-after-commit BEFORE retrying or failing!
        if (this.isTransientError(err)) {
          try {
            const remote = await this.load();
            if (remote.version === nextVersion) {
              // The timed-out PATCH actually committed durably on PostgreSQL!
              this.healthy = true;
              this.snapshotLoaded = true;
              this.lastError = null;
              return { version: nextVersion, recoveredFromTimeoutCommit: true };
            }
            if (remote.version > targetExpected) {
              throw new OptimisticLockError(targetExpected, remote.version);
            }
            // Remote is still at targetExpected — safe to retry once.
            if (attempt + 1 < maxAttempts) {
              await new Promise((r) => setTimeout(r, 120));
              continue;
            }
          } catch (reconcileErr) {
            if (reconcileErr instanceof OptimisticLockError) throw reconcileErr;
          }
        }
        break;
      }
    }

    this.healthy = false;
    this.lastError = redactErrorMessage(lastErr);
    this.lastHealthCheckAt = new Date().toISOString();
    throw lastErr instanceof Error ? lastErr : new DatabaseUnavailableError(this.lastError);
  }

  async probeHealth(force = false): Promise<HealthProbeResult> {
    const nowMs = Date.now();
    if (!force && this.lastHealthCheckAt && nowMs - this.lastProbeEpochMs < this.probeCooldownMs) {
      return {
        healthy: this.healthy,
        error: this.lastError,
        checkedAt: this.lastHealthCheckAt,
        version: this.version,
      };
    }
    const wasUnhealthy = !this.healthy;
    const prevVersion = this.version;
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
        signal: AbortSignal.timeout(Math.min(this.requestTimeoutMs, 4500)),
      });
      if (!res.ok) {
        this.healthy = false;
        this.lastError = `Supabase health probe HTTP ${res.status}.`;
        return { healthy: false, error: this.lastError, checkedAt, version: this.version };
      }
      const rows = (await res.json()) as Array<{ version?: number }>;
      if (!Array.isArray(rows)) {
        this.healthy = false;
        this.snapshotLoaded = false;
        this.lastError = 'Malformed Supabase health response.';
        return { healthy: false, error: this.lastError, checkedAt, version: this.version };
      }
      if (rows.length > 0 && typeof rows[0]?.version === 'number') {
        const remoteVer = rows[0].version;
        const versionDrifted = remoteVer !== prevVersion;
        this.version = remoteVer;
        this.healthy = true;
        this.lastError = null;
        return {
          healthy: true,
          error: null,
          checkedAt,
          version: remoteVer,
          recovered: wasUnhealthy,
          needsReload: wasUnhealthy || versionDrifted || !this.snapshotLoaded,
        };
      }
      // Empty table: connected, but snapshot is NOT loaded yet -> dbReady remains false!
      this.healthy = true;
      this.snapshotLoaded = false;
      this.lastError = null;
      return {
        healthy: true,
        error: null,
        checkedAt,
        version: 0,
        recovered: wasUnhealthy,
        needsReload: true,
      };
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
      snapshotLoaded: this.snapshotLoaded,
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
