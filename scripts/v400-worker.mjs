#!/usr/bin/env node
/**
 * TIM TECH HUB V4.1.0 — REAL DURABLE AUTONOMOUS WORKER
 *
 * Preserves PR #7 fail-closed safety invariants:
 * - Default mode (`TTH_WORKER_DRY_RUN !== 'false'`): read-only status inspection;
 *   never mutates Production or marks placeholder jobs complete.
 * - Local placeholder mode (no API base URL / no token, `DRY_RUN=false`):
 *   refuses to execute synthetic placeholder queues (exits code 2).
 * - Trusted Remote Execution mode (`TTH_API_BASE_URL` + `TTH_WORKER_TOKEN` + `TTH_WORKER_DRY_RUN=false`):
 *   calls `POST /api/v410/worker/execute-next` to atomically claim queued jobs,
 *   execute the real 18-agent DAG + build + `node --check` + `node --test` +
 *   static security scan + RLS check, compute a real SHA-256 bundle digest, and
 *   persist verified artifacts on the server.
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const WORKER_ID = process.env.TTH_WORKER_ID || `v410-worker-${os.hostname()}-${process.pid}`;
const DRY_RUN = process.env.TTH_WORKER_DRY_RUN !== 'false';
const MAX_JOBS = Math.min(10, Math.max(1, Number(process.env.TTH_WORKER_MAX_JOBS) || 3));
const QUEUE_FILE = path.resolve(process.env.TTH_QUEUE_FILE || path.join(os.tmpdir(), 'tth-v410-worker-queue.json'));
const API_BASE = (process.env.TTH_API_BASE_URL || '').trim().replace(/\/+$/, '');
const WORKER_TOKEN = (process.env.TTH_WORKER_TOKEN || '').trim();
const SHA256_RE = /^[0-9a-f]{64}$/;

function log(level, msg, meta = {}) {
  console.log(JSON.stringify({ at: new Date().toISOString(), workerId: WORKER_ID, engineVersion: '4.1.0', level, msg, ...meta }));
}

async function readLocalQueue() {
  try {
    const raw = await fs.readFile(QUEUE_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { schemaVersion: '4.1.0', totalTokensUsed: 0, jobs: [] };
  }
}

async function apiJson(endpoint, method = 'GET', body = null) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${WORKER_TOKEN}`,
    },
    ...(body !== null ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  return { status: res.status, ok: res.ok, data };
}

async function runRemoteCycle() {
  let executedCount = 0;
  let rejectedCount = 0;
  const results = [];

  for (let i = 0; i < MAX_JOBS; i++) {
    const res = await apiJson('/api/v410/worker/execute-next', 'POST', { workerId: WORKER_ID });
    if (!res.ok) {
      log('error', 'REMOTE_EXECUTION_FAILED', { status: res.status, error: res.data?.error || 'HTTP_ERROR' });
      process.exitCode = 1;
      break;
    }
    if (!res.data?.executed) {
      log('info', 'QUEUE_EMPTY_OR_BUDGET_BLOCKED', {
        budgetBlocked: Boolean(res.data?.budgetBlocked),
        recoveredIds: res.data?.recoveredIds || [],
      });
      break;
    }
    const digest = String(res.data?.artifactDigest || '').toLowerCase();
    if (!SHA256_RE.test(digest)) {
      rejectedCount += 1;
      log('error', 'INVALID_DIGEST_RECEIVED', { jobId: res.data?.job?.id || null });
      process.exitCode = 1;
      break;
    }
    executedCount += 1;
    results.push({
      jobId: res.data?.job?.id || null,
      runId: res.data?.run?.id || null,
      productName: res.data?.run?.spec?.productName || null,
      artifactDigest: digest,
      fileCount: res.data?.job?.executionEvidence?.fileCount || 0,
      ideaFidelity: res.data?.run?.ideaFidelityGate?.status || null,
    });
    log('info', 'REAL_JOB_COMPLETED_VERIFIED', results[results.length - 1]);
  }

  log('info', 'REMOTE_WORKER_CYCLE_SUMMARY', { executedCount, rejectedCount, results });
}

async function main() {
  const remoteConfigured = Boolean(API_BASE && WORKER_TOKEN);
  log('info', 'Starting TTH V4.1.0 durable autonomous worker', {
    dryRun: DRY_RUN,
    remoteConfigured,
    maxJobs: MAX_JOBS,
  });

  if (DRY_RUN) {
    if (remoteConfigured) {
      const st = await apiJson('/api/v410/worker/status', 'GET');
      log('info', 'DRY_RUN_REMOTE_STATUS_ONLY', {
        httpStatus: st.status,
        ok: st.ok,
        queued: Array.isArray(st.data?.queue?.jobs)
          ? st.data.queue.jobs.filter((j) => j.status === 'queued').length
          : 0,
        mutationPerformed: false,
      });
      return;
    }
    const queue = await readLocalQueue();
    const jobs = Array.isArray(queue.jobs) ? queue.jobs : [];
    log('info', 'DRY_RUN_VALIDATION_ONLY', {
      totalJobs: jobs.length,
      pendingJobs: jobs.filter((job) => !['cancelled', 'completed'].includes(job.status)).length,
      mutationPerformed: false,
      completionClaimed: false,
    });
    return;
  }

  // PR #7 fail-closed safeguard: refuse synthetic placeholder local queues
  if (!remoteConfigured) {
    log('error', 'LOCAL_PLACEHOLDER_EXECUTOR_BLOCKED', {
      action: 'No local placeholder queue item was claimed or marked complete.',
      reason: 'Set TTH_API_BASE_URL and TTH_WORKER_TOKEN to run the verified remote DAG executor.',
    });
    process.exitCode = 2;
    return;
  }

  await runRemoteCycle();
}

main().catch((err) => {
  log('error', 'Worker fatal error', { error: String(err?.message || err).slice(0, 200) });
  process.exit(1);
});
