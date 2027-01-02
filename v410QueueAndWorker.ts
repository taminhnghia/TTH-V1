/**
 * TIM TECH HUB V4.1.0 — PERSISTENT QUEUE, REAL WORKER CONTRACT & UNIFIED ENV BUNDLE
 *
 * Replaces heartbeat-only / synthetic-digest placeholders with a strict,
 * evidence-verified execution queue:
 * - Atomic claim with expiring lease & stale-lease crash recovery
 * - Idempotency key deduplication & global token/cost budgets
 * - Strict verification gate: completion REQUIRES a real 64-hex SHA-256
 *   artifact bundle digest computed over real generated files + passing
 *   syntax/unit/security/RLS checks. Synthetic/empty digests are REJECTED.
 * - Pause, Resume, Cancel respected immediately at claim and heartbeat.
 * - Unified zero-secret .env.example generator for every project.
 */

import crypto from 'node:crypto';
import type {
  FactoryV400State,
  V400CustomerZeroSlot,
  V400IndustryId,
  V400ProductSpecification,
  V400RunRecord,
  V410WorkerExecutionEvidence,
  V410WorkerQueueJob,
  V410WorkerQueueState,
} from './src/types.ts';
import { buildV400IdempotencyKey } from './v400DurableFactory.ts';

export const V410_ENGINE_VERSION = '4.1.0';
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const KNOWN_SYNTHETIC_DIGESTS = new Set([
  '0'.repeat(64),
  'a'.repeat(64),
  'f'.repeat(64),
  crypto.createHash('sha256').update('').digest('hex'),
  crypto.createHash('sha256').update('placeholder').digest('hex'),
  crypto.createHash('sha256').update('mock').digest('hex'),
]);

export function createDefaultV410WorkerQueueState(): V410WorkerQueueState {
  return {
    engineVersion: V410_ENGINE_VERSION,
    jobs: [],
    deadLetters: [],
    lastRecoveredAt: null,
    totalClaims: 0,
    totalCompletedVerified: 0,
    totalRejectedSynthetic: 0,
  };
}

export function ensureV410WorkerQueue(state: FactoryV400State): V410WorkerQueueState {
  if (!state.workerQueue) {
    state.workerQueue = createDefaultV410WorkerQueueState();
  }
  return state.workerQueue;
}

/** Deterministic SHA-256 digest computed across sorted relative paths + contents. */
export function computeRealBundleDigest(
  artifacts: Array<{ relativePath: string; sha256: string }>
): string {
  if (!Array.isArray(artifacts) || artifacts.length === 0) {
    return '';
  }
  const canonical = [...artifacts]
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath))
    .map((a) => `${a.relativePath}:${a.sha256}`)
    .join('\n');
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function isValidRealDigest(digest: unknown): digest is string {
  if (typeof digest !== 'string') return false;
  const clean = digest.trim().toLowerCase();
  if (!SHA256_HEX_RE.test(clean)) return false;
  if (/^([0-9a-f])\1{63}$/.test(clean)) return false;
  if (KNOWN_SYNTHETIC_DIGESTS.has(clean)) return false;
  return true;
}

function makeJobId(): string {
  return `job-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function enqueueV410Job(
  state: FactoryV400State,
  input: {
    idea: string;
    productNameOverride?: string | null;
    industryId?: V400IndustryId | null;
    customerZeroSlot?: V400CustomerZeroSlot | null;
    useAi?: boolean;
    confirmFallback?: boolean;
    maxAttempts?: number;
    maxRuntimeMs?: number;
    maxTokenBudget?: number;
    maxCostUsd?: number;
    forceNew?: boolean;
    createdBy: string;
    now?: string;
  }
): { job: V410WorkerQueueJob; deduplicated: boolean } {
  const queue = ensureV410WorkerQueue(state);
  const now = input.now || new Date().toISOString();
  const idempotencyKey = buildV400IdempotencyKey(
    input.idea,
    input.customerZeroSlot || null,
    input.industryId || null
  );

  if (!input.forceNew) {
    const existing = queue.jobs.find(
      (j) =>
        j.idempotencyKey === idempotencyKey &&
        j.status !== 'cancelled' &&
        j.status !== 'failed' &&
        j.status !== 'dead_letter'
    );
    if (existing) {
      return { job: existing, deduplicated: true };
    }
  }

  const job: V410WorkerQueueJob = {
    id: makeJobId(),
    runId: null,
    idempotencyKey,
    idea: input.idea.trim(),
    productNameOverride: input.productNameOverride?.trim() || null,
    industryId: input.industryId || null,
    customerZeroSlot: input.customerZeroSlot || null,
    useAi: input.useAi === true,
    confirmFallback: input.confirmFallback === true,
    status: 'queued',
    attempts: 0,
    maxAttempts: Math.min(5, Math.max(1, Number(input.maxAttempts) || 3)),
    maxRuntimeMs: Math.min(600_000, Math.max(30_000, Number(input.maxRuntimeMs) || 300_000)),
    maxTokenBudget: Math.min(500_000, Math.max(10_000, Number(input.maxTokenBudget) || 150_000)),
    maxCostUsd: Math.max(0, Number(input.maxCostUsd) || 0),
    tokensUsed: 0,
    workerId: null,
    leaseExpiresAt: null,
    heartbeatAt: null,
    lastCheckpointId: null,
    artifactDigest: null,
    executionEvidence: null,
    lastError: null,
    createdBy: input.createdBy,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };

  queue.jobs.unshift(job);
  if (queue.jobs.length > 200) {
    queue.jobs = queue.jobs.slice(0, 200);
  }
  return { job, deduplicated: false };
}

/** Reclaims expired leases back to `queued` (or `dead_letter` if maxAttempts exhausted). */
export function reclaimExpiredV410Leases(
  state: FactoryV400State,
  nowMs = Date.now()
): { requeued: string[]; deadLettered: string[] } {
  const queue = ensureV410WorkerQueue(state);
  const nowIso = new Date(nowMs).toISOString();
  const requeued: string[] = [];
  const deadLettered: string[] = [];

  for (const job of queue.jobs) {
    if (job.status !== 'claimed' && job.status !== 'running') continue;
    if (!job.leaseExpiresAt) continue;
    if (Date.parse(job.leaseExpiresAt) > nowMs) continue;

    if (job.attempts >= job.maxAttempts) {
      job.status = 'dead_letter';
      job.workerId = null;
      job.leaseExpiresAt = null;
      job.lastError = job.lastError || 'LEASE_EXPIRED_MAX_ATTEMPTS';
      job.updatedAt = nowIso;
      queue.deadLetters.unshift({
        id: `dl-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        jobId: job.id,
        runId: job.runId,
        attempts: job.attempts,
        lastError: job.lastError,
        remediationVi: 'Kiểm tra log worker, tăng maxAttempts hoặc kích hoạt lại thủ công sau khi khắc phục nguyên nhân.',
        movedAt: nowIso,
      });
      deadLettered.push(job.id);
    } else {
      job.status = 'queued';
      job.workerId = null;
      job.leaseExpiresAt = null;
      job.lastError = 'LEASE_EXPIRED_RECOVERED';
      job.updatedAt = nowIso;
      requeued.push(job.id);
    }
  }

  if (requeued.length > 0 || deadLettered.length > 0) {
    queue.lastRecoveredAt = nowIso;
  }
  return { requeued, deadLettered };
}

export function claimV410Job(
  state: FactoryV400State,
  input: { workerId: string; leaseMs?: number; nowMs?: number }
): { job: V410WorkerQueueJob | null; budgetBlocked: boolean; recoveredIds: string[] } {
  const queue = ensureV410WorkerQueue(state);
  const nowMs = input.nowMs ?? Date.now();
  const leaseMs = Math.min(300_000, Math.max(15_000, Number(input.leaseMs) || 120_000));

  // Auto-recover crashed workers whose lease expired
  const recovery = reclaimExpiredV410Leases(state, nowMs);

  if (state.totalTokensUsed >= state.globalTokenBudget) {
    return { job: null, budgetBlocked: true, recoveredIds: recovery.requeued };
  }

  const candidate = queue.jobs.find(
    (j) => j.status === 'queued' && j.attempts < j.maxAttempts
  );
  if (!candidate) {
    return { job: null, budgetBlocked: false, recoveredIds: recovery.requeued };
  }

  const nowIso = new Date(nowMs).toISOString();
  candidate.status = 'claimed';
  candidate.workerId = String(input.workerId || 'v410-worker').slice(0, 80);
  candidate.attempts += 1;
  candidate.heartbeatAt = nowIso;
  candidate.leaseExpiresAt = new Date(nowMs + leaseMs).toISOString();
  candidate.updatedAt = nowIso;
  queue.totalClaims += 1;

  return { job: candidate, budgetBlocked: false, recoveredIds: recovery.requeued };
}

export function heartbeatV410Job(
  state: FactoryV400State,
  input: {
    jobId: string;
    workerId: string;
    leaseMs?: number;
    checkpointId?: string | null;
    tokensUsedDelta?: number;
    nowMs?: number;
  }
): { ok: boolean; status: string; cancelled: boolean; paused: boolean; error?: string } {
  const queue = ensureV410WorkerQueue(state);
  const job = queue.jobs.find((j) => j.id === input.jobId);
  if (!job) return { ok: false, status: 'not_found', cancelled: false, paused: false, error: 'JOB_NOT_FOUND' };
  if (job.status === 'cancelled') return { ok: true, status: 'cancelled', cancelled: true, paused: false };
  if (job.status === 'paused') return { ok: true, status: 'paused', cancelled: false, paused: true };
  if (job.workerId && input.workerId && job.workerId !== input.workerId) {
    return { ok: false, status: job.status, cancelled: false, paused: false, error: 'LEASE_OWNED_BY_OTHER_WORKER' };
  }

  const nowMs = input.nowMs ?? Date.now();
  const leaseMs = Math.min(300_000, Math.max(15_000, Number(input.leaseMs) || 120_000));
  const delta = Math.max(0, Math.floor(Number(input.tokensUsedDelta) || 0));
  job.tokensUsed += delta;
  state.totalTokensUsed += delta;
  if (job.status === 'claimed') job.status = 'running';
  job.heartbeatAt = new Date(nowMs).toISOString();
  job.leaseExpiresAt = new Date(nowMs + leaseMs).toISOString();
  if (input.checkpointId) job.lastCheckpointId = String(input.checkpointId).slice(0, 80);
  job.updatedAt = job.heartbeatAt;
  return { ok: true, status: job.status, cancelled: false, paused: false };
}

/**
 * Strict evidence-verified completion gate.
 * Rejects completion without a real 64-hex SHA-256 artifact digest + passing QA proof!
 */
export function completeV410Job(
  state: FactoryV400State,
  input: {
    jobId: string;
    workerId: string;
    runId?: string | null;
    artifactDigest: string;
    evidence: V410WorkerExecutionEvidence;
    now?: string;
  }
): { ok: boolean; error?: string; job?: V410WorkerQueueJob } {
  const queue = ensureV410WorkerQueue(state);
  const job = queue.jobs.find((j) => j.id === input.jobId);
  if (!job) return { ok: false, error: 'JOB_NOT_FOUND' };
  if (job.status === 'cancelled') return { ok: false, error: 'JOB_CANCELLED' };
  if (job.workerId && input.workerId && job.workerId !== input.workerId) {
    return { ok: false, error: 'LEASE_OWNED_BY_OTHER_WORKER' };
  }

  // Reject missing or synthetic digests (closes PR #7 loophole!)
  if (!isValidRealDigest(input.artifactDigest)) {
    queue.totalRejectedSynthetic += 1;
    return { ok: false, error: 'INVALID_OR_SYNTHETIC_ARTIFACT_DIGEST' };
  }
  const ev = input.evidence;
  if (
    !ev ||
    !isValidRealDigest(ev.bundleSha256) ||
    ev.bundleSha256.toLowerCase() !== input.artifactDigest.trim().toLowerCase()
  ) {
    queue.totalRejectedSynthetic += 1;
    return { ok: false, error: 'EVIDENCE_DIGEST_MISMATCH' };
  }
  if (!Number.isFinite(ev.fileCount) || ev.fileCount < 3 || !Number.isFinite(ev.totalBytes) || ev.totalBytes < 200) {
    queue.totalRejectedSynthetic += 1;
    return { ok: false, error: 'INSUFFICIENT_ARTIFACT_EVIDENCE' };
  }
  if (!ev.syntaxChecksPassed || !ev.unitTestsPassed || !ev.securityScanPassed || !ev.rlsPolicyCheckPassed) {
    return { ok: false, error: 'VERIFICATION_CHECKS_NOT_PASSED' };
  }
  if (ev.ideaFidelityStatus === 'MISMATCH_BLOCKED') {
    return { ok: false, error: 'IDEA_FIDELITY_MISMATCH_BLOCKED' };
  }

  const nowIso = input.now || new Date().toISOString();
  job.status = 'completed';
  job.runId = input.runId || job.runId;
  job.workerId = null;
  job.leaseExpiresAt = null;
  job.artifactDigest = input.artifactDigest.trim().toLowerCase();
  job.executionEvidence = {
    ...ev,
    bundleSha256: job.artifactDigest,
    verifiedAt: nowIso,
  };
  job.lastError = null;
  job.updatedAt = nowIso;
  job.completedAt = nowIso;
  queue.totalCompletedVerified += 1;

  return { ok: true, job };
}

export function failV410Job(
  state: FactoryV400State,
  input: { jobId: string; workerId: string; error: string; retryable?: boolean; now?: string }
): { ok: boolean; status?: string; error?: string; job?: V410WorkerQueueJob } {
  const queue = ensureV410WorkerQueue(state);
  const job = queue.jobs.find((j) => j.id === input.jobId);
  if (!job) return { ok: false, error: 'JOB_NOT_FOUND' };
  if (job.status === 'cancelled') return { ok: false, error: 'JOB_CANCELLED' };

  const nowIso = input.now || new Date().toISOString();
  const cleanErr = String(input.error || 'UNKNOWN_WORKER_ERROR').slice(0, 300);
  job.lastError = cleanErr;
  job.workerId = null;
  job.leaseExpiresAt = null;
  job.updatedAt = nowIso;

  const canRetry = input.retryable !== false && job.attempts < job.maxAttempts;
  if (canRetry) {
    job.status = 'queued';
  } else {
    job.status = 'dead_letter';
    queue.deadLetters.unshift({
      id: `dl-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      jobId: job.id,
      runId: job.runId,
      attempts: job.attempts,
      lastError: cleanErr,
      remediationVi: 'Kiểm tra log thực thi và bằng chứng kiểm thử trước khi xếp hàng lại.',
      movedAt: nowIso,
    });
  }
  return { ok: true, status: job.status, job };
}

export function controlV410Job(
  state: FactoryV400State,
  jobId: string,
  action: 'pause' | 'resume' | 'cancel'
): { ok: boolean; error?: string; job?: V410WorkerQueueJob } {
  const queue = ensureV410WorkerQueue(state);
  const job = queue.jobs.find((j) => j.id === jobId);
  if (!job) return { ok: false, error: 'JOB_NOT_FOUND' };
  const nowIso = new Date().toISOString();
  if (action === 'pause') {
    if (job.status === 'completed' || job.status === 'cancelled') {
      return { ok: false, error: 'JOB_TERMINAL' };
    }
    job.status = 'paused';
    job.leaseExpiresAt = null;
    job.workerId = null;
  } else if (action === 'resume') {
    if (job.status !== 'paused' && job.status !== 'dead_letter' && job.status !== 'failed') {
      return { ok: false, error: 'JOB_NOT_RESUMABLE' };
    }
    job.status = 'queued';
    job.attempts = Math.min(job.attempts, Math.max(0, job.maxAttempts - 1));
    job.lastError = null;
  } else if (action === 'cancel') {
    job.status = 'cancelled';
    job.leaseExpiresAt = null;
    job.workerId = null;
  }
  job.updatedAt = nowIso;
  return { ok: true, job };
}

/** Builds a real verification evidence payload from a completed `V400RunRecord`. */
export function buildEvidenceFromRun(
  run: V400RunRecord,
  executedBy: string
): { digest: string; evidence: V410WorkerExecutionEvidence } {
  const digest = computeRealBundleDigest(run.artifacts);
  const totalBytes = run.artifacts.reduce((sum, a) => sum + a.bytes, 0);
  const criticalFindings = run.qa.securityFindings.filter((f) => f.severity === 'critical').length;
  return {
    digest,
    evidence: {
      bundleSha256: digest,
      fileCount: run.artifacts.length,
      totalBytes,
      syntaxChecksPassed: run.qa.syntaxChecksPassed,
      unitTestsPassed: run.qa.unitTestsPassed,
      unitTestExitCode: run.qa.unitTestExitCode,
      securityScanPassed: run.qa.securityScanPassed,
      criticalFindings,
      rlsPolicyCheckPassed: run.qa.rlsPolicyCheckPassed,
      ideaFidelityStatus: run.ideaFidelityGate?.status || 'PARTIAL_MATCH',
      executedBy,
      verifiedAt: new Date().toISOString(),
    },
  };
}

/**
 * Generates ONE unified, zero-secret `.env.example` bundle per generated project
 * so Owner never gets duplicate scattered env templates.
 */
export function buildV410UnifiedEnvBundle(spec: V400ProductSpecification): string {
  const slug = spec.productName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'tth-app';
  const lines = [
    `# =====================================================================`,
    `# UNIFIED .env.example — ${spec.productName} (${spec.industryNameVi})`,
    `# Generated by TIM TECH HUB V${V410_ENGINE_VERSION}`,
    `# SECURITY: Keys only — NEVER commit real secrets to GitHub.`,
    `# Copy to .env locally or configure in Vercel / Supabase Secrets.`,
    `# =====================================================================`,
    ``,
    `# --- 1. Application Runtime ---`,
    `APP_NAME=${slug}`,
    `APP_MODE=experience`,
    `APP_URL=http://localhost:3000`,
    `PORT=3000`,
    `DEFAULT_LOCALE=vi`,
    ``,
    `# --- 2. Primary Database & Auth (Supabase Free Tier) ---`,
    `SUPABASE_URL=`,
    `SUPABASE_ANON_KEY=`,
    `SUPABASE_SERVICE_ROLE_KEY=`,
    `DATABASE_URL=`,
    ``,
    `# --- 3. Isolated LAB Database (Optional — Neon Free Tier) ---`,
    `NEON_DATABASE_URL=`,
    ``,
    `# --- 4. AI Intelligence (Optional — Gemini Flash via aiGateway.ts) ---`,
    `GEMINI_API_KEY=`,
    `GEMINI_MODEL=`,
    ``,
    `# --- 5. Durable Worker & CI/CD (GitHub Actions / Vercel Free Tier) ---`,
    `TTH_API_BASE_URL=`,
    `TTH_WORKER_TOKEN=`,
    `GITHUB_TOKEN=`,
    `VERCEL_TOKEN=`,
    ``,
    `# --- 6. Security & Session ---`,
    `SESSION_SECRET=`,
    `ADMIN_PASSCODE=`,
    ``,
  ];
  return lines.join('\n');
}
