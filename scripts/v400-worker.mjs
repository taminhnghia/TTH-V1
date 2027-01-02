#!/usr/bin/env node
/**
 * TIM TECH HUB V4.0.1 — DURABLE WORKER SAFETY GATE
 *
 * IMPORTANT:
 * The current API exposes lease/heartbeat/complete endpoints but does not yet
 * expose a trusted remote DAG executor. The previous worker could mark a job
 * complete after heartbeat-only activity and could mark a local placeholder
 * job complete using a synthetic digest. Both behaviors were misleading.
 *
 * Until the real executor is implemented and integration-tested, this worker
 * is deliberately fail-closed:
 * - scheduled/manual dry-runs inspect the local queue without mutating it;
 * - live remote execution refuses to claim jobs;
 * - non-dry-run local execution also refuses to mutate placeholder jobs.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const WORKER_ID = process.env.TTH_WORKER_ID || `worker-${os.hostname()}-${process.pid}`;
const DRY_RUN = process.env.TTH_WORKER_DRY_RUN !== 'false';
const QUEUE_FILE = path.resolve(process.env.TTH_QUEUE_FILE || path.join(os.tmpdir(), 'tth-v401-worker-queue.json'));
const API_BASE = (process.env.TTH_API_BASE_URL || '').trim().replace(/\\/+$/, '');
const WORKER_TOKEN = (process.env.TTH_WORKER_TOKEN || '').trim();

function log(level, msg, meta = {}) {
  console.log(JSON.stringify({ at: new Date().toISOString(), workerId: WORKER_ID, level, msg, ...meta }));
}

async function readQueueFile() {
  try {
    const raw = await fs.readFile(QUEUE_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { schemaVersion: '4.0.1', totalTokensUsed: 0, jobs: [] };
  }
}

async function main() {
  log('info', 'Starting TTH V4.0.1 worker safety gate', {
    dryRun: DRY_RUN,
    remoteConfigured: Boolean(API_BASE && WORKER_TOKEN),
    queueFile: QUEUE_FILE,
  });

  if (API_BASE && WORKER_TOKEN && !DRY_RUN) {
    log('error', 'REMOTE_EXECUTOR_NOT_IMPLEMENTED', {
      action: 'No remote job was claimed and no production state was changed.',
      reason: 'The server has lease/heartbeat/complete endpoints but no verified DAG execution contract.',
    });
    process.exitCode = 2;
    return;
  }

  if (!DRY_RUN) {
    log('error', 'LOCAL_EXECUTOR_NOT_IMPLEMENTED', {
      action: 'No local queue item was claimed or marked complete.',
      reason: 'A placeholder queue and synthetic digest are not proof of application execution.',
    });
    process.exitCode = 2;
    return;
  }

  const queue = await readQueueFile();
  const jobs = Array.isArray(queue.jobs) ? queue.jobs : [];
  const pending = jobs.filter((job) => !['cancelled', 'completed'].includes(job.status)).length;
  log('info', 'DRY_RUN_VALIDATION_ONLY', {
    totalJobs: jobs.length,
    pendingJobs: pending,
    totalTokensUsed: Number(queue.totalTokensUsed || 0),
    mutationPerformed: false,
    completionClaimed: false,
  });
}

main().catch((err) => {
  log('error', 'Worker safety gate failed', { error: String(err?.message || err).slice(0, 200) });
  process.exit(1);
});
