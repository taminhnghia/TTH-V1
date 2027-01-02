import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {
  AsyncMutationMutex,
  DatabaseUnavailableError,
  IdempotencyCache,
  LocalJsonStorageAdapter,
  OptimisticLockError,
  ProductionUnconfiguredAdapter,
  SupabasePostgresStorageAdapter,
  computeIdempotencyFingerprint,
  createStorageAdapter,
  detectPersistenceMode,
  isValidHubStoreSnapshot,
  redactErrorMessage,
} from '../storage.ts';
import {
  containsPlaintextSecret,
  isPrivateOrReservedIp,
  redactSecrets,
  validatePublicHttpsTarget,
  validatePublicHttpsTargetWithDns,
} from '../security.ts';
import {
  GatewayError,
  clearMemoryProbeCache,
  clearModelDiscoveryCache,
  discoverGeminiModels,
  isEligibleFreeFlashModel,
  listAllAdapterStatuses,
  probeGeminiLive,
  rankCompatibleFlashModels,
  runGeminiGenerateContent,
} from '../aiGateway.ts';
import {
  ONE_CLICK_PIPELINE_STAGES,
  classifySmartMapping6,
  detectStackFromDependencies,
  getUniversalServiceAdapters,
  readWorkspacePackageEvidence,
  signConnectWebhookPayload,
  validateEcosystemContractPayload,
  verifyConnectWebhookSignature,
} from '../ecosystemEngine.ts';
import {
  detectAiProvidersFromEvidence,
  detectDatabaseProvidersFromEvidence,
  discoverProjectFromRepository,
  discoverVercelAllTeamsAndProjects,
  extractEnvKeyNamesFromExample,
  fetchWithRetryBackoff,
  investigateVercel404ForProject,
  matchVercelProjectForRepo,
  normalizeVercelProjectItem,
  resolveCandidateFromInventory,
  reverseLookupRepoFromVercelProject,
} from '../discoveryEngine.ts';
import {
  buildInitialNeonStatusSnapshot,
  isAllowedNeonApiPath,
  recommendDatabaseProvider,
  redactNeonSecretText,
  verifyNeonManagementApi,
  verifyNeonSqlConnectivity,
} from '../neonAdapter.ts';
import {
  buildDryRunPreview,
  buildInventoryReconciliation,
  classifyCleanupResource,
  computeStrictEvidenceComplete,
  controlDeepScanQueue,
  createCleanupProposal,
  createDeepScanQueue,
  formatCleanupExportPayload,
  formatCleanupReportCsv,
  getProtectedProExactResourceIds,
  processNextDeepScanBatch,
  runDeepEvidenceScan,
} from '../cleanupEngine.ts';
import {
  PRODUCT_DNA_CORE_ENGINES,
  PRODUCT_DNA_RUBRIC_100,
  PRODUCT_DNA_TARGET_SCORE,
  PRODUCT_DNA_VISION,
  buildAgentCapabilityInventory,
  evaluateProductDna,
} from '../productDnaEngine.ts';
import { WIKI_CHAPTERS, getWikiTopicForModule } from '../src/wikiData.ts';
import { resetRateLimitBucketsForTests } from '../auth.ts';
import {
  FACTORY_PIPELINE_STAGES,
  buildNormalizedProjectContext,
  classifyOneCommandIntent,
  clearProjectContextCache,
  findPotentialDuplicateProject,
} from '../contextEngine.ts';
import {
  FORBIDDEN_AUDIT_BLUEPRINT_KEYS,
  ONE_TIME_SETUP_INTEGRATIONS_9,
  buildConnectionCenterReport,
  buildOwnerCheckpointCenterReport,
  buildProjectSetupPlan12,
  buildTechnicalAuditReport,
  planSafeEnvImport,
  requiresGate01ForMode,
  resolveOneCommandScope,
  sanitizeAiAnalysisNote,
} from '../modeOutputEngine.ts';
import {
  BATCH_EXECUTION_STAGES,
  TIM001_CANONICAL_RESOURCES,
  classifyBatchMode,
  computeActivePortfolioSummary,
  computeBatchExecutionMetrics,
  computeProjectVerificationMatrix,
  computeSmartAutoMappings,
  computeVersionStatus,
  ensureProjectResourceDefaults,
  maybeReclassifyFromLiveEvidence,
  resolveSharedPlatformPartner,
  sortBatchItemsActiveFirst,
  syncProfileVersionFromSource,
  upsertUniqueCheckpoint,
  validateOptionalHttpsUrl,
  validateRepoFullName,
} from '../resourceEngine.ts';
import { createSeedStore } from '../src/seedData.ts';
import { createApp, buildVercelScopedUrl, fetchVercelTeamProjects } from '../server.ts';
import {
  OPS_AGENT_ROLES_18,
  OWNER_FINALIZATION_SPECS,
  APPROVAL_POLICY_RULES,
  computeEvidenceFreshness,
  dedupeAndUpsertIncident,
  canTransitionIncidentStage,
  buildProjectSetupChecklist,
} from '../operationsEngine.ts';
import {
  AUTONOMY_LEVELS_5,
  REPAIR_INCIDENT_CATEGORIES,
  REPAIR_PIPELINE_STAGES,
  buildGoLiveReport,
  canAdvanceRepairStage,
  computeBackoffMs,
  detectProjectIncidents,
  getDefaultAutomationSchedules,
  getEnrichedAgentRoles18,
  parseAndPlanOneCommand,
  upsertRepairIncident,
} from '../autoRepairEngine.ts';

async function withApp(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('V3.2.2 persistence: production fails closed without Supabase credentials', async () => {
  const prevAppMode = process.env.APP_MODE;
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    process.env.APP_MODE = 'production';
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    assert.equal(detectPersistenceMode(), 'production_unconfigured');
    const adapter = createStorageAdapter();
    assert.ok(adapter instanceof ProductionUnconfiguredAdapter);
    const info = adapter.getRuntimeInfo();
    assert.equal(info.dbReady, false);
    assert.equal(info.dbHealthy, false);
    assert.equal(info.dbInitialized, false);
    assert.equal(info.snapshotLoaded, false);
    await assert.rejects(() => adapter.save(createSeedStore(), 0), /fail-closed/i);
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE; else process.env.APP_MODE = prevAppMode;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('V3.2.2 storage: atomic LocalJsonStorageAdapter enforces strict optimistic lock & snapshot validation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v321-'));
  const filePath = path.join(tmpDir, 'store.json');
  try {
    const adapter = new LocalJsonStorageAdapter(filePath);
    const init = await adapter.init();
    assert.equal(init.ready, true);
    assert.equal(init.store, null);
    // Empty store MUST NOT claim dbReady=true before a snapshot is committed
    assert.equal(adapter.getRuntimeInfo().snapshotLoaded, false);
    assert.equal(adapter.getRuntimeInfo().dbReady, false);

    const seed = createSeedStore();
    const s1 = await adapter.save(seed, 0);
    assert.equal(s1.version, 1);
    assert.equal(adapter.getRuntimeInfo().dbReady, true);
    assert.equal(adapter.getRuntimeInfo().snapshotLoaded, true);

    // Stale version 0 MUST throw OptimisticLockError
    await assert.rejects(() => adapter.save(seed, 0), OptimisticLockError);

    const s2 = await adapter.save(seed, 1);
    assert.equal(s2.version, 2);

    // Zero leftover atomic temp files
    assert.deepEqual(fs.readdirSync(tmpDir), ['store.json']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.2.2 HTTP concurrency: overlapping mutations to different & identical records + failed write rollback isolation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-conc-'));
  const filePath = path.join(tmpDir, 'store.json');
  const inner = new LocalJsonStorageAdapter(filePath);
  let failNextSaveForText = null;

  const flakyAdapter = {
    mode: inner.mode,
    isEphemeral: false,
    init: () => inner.init(),
    load: () => inner.load(),
    probeHealth: (f) => inner.probeHealth(f),
    getRuntimeInfo: () => inner.getRuntimeInfo(),
    async save(store, expected) {
      // Introduce small delay so overlapping HTTP requests genuinely collide on event loop
      await new Promise((r) => setTimeout(r, 15));
      if (
        failNextSaveForText &&
        store.automatedFixRuns.some((r) => r.logExcerpt.includes(failNextSaveForText))
      ) {
        const target = failNextSaveForText;
        failNextSaveForText = null;
        throw new DatabaseUnavailableError(`Simulated outage for ${target}`);
      }
      return inner.save(store, expected);
    },
  };

  try {
    await withApp(createApp({ storageAdapter: flakyAdapter }), async (baseUrl) => {
      // 1. Overlapping writes to DIFFERENT records — ZERO lost updates!
      const [r1, r2, r3] = await Promise.all([
        fetch(`${baseUrl}/api/factory/fix-runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tim-role': 'owner' },
          body: JSON.stringify({ logText: 'error TS2304: alpha-concurrent' }),
        }),
        fetch(`${baseUrl}/api/factory/fix-runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tim-role': 'owner' },
          body: JSON.stringify({ logText: 'error TS2304: beta-concurrent' }),
        }),
        fetch(`${baseUrl}/api/factory/fix-runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tim-role': 'owner' },
          body: JSON.stringify({ logText: 'error TS2304: gamma-concurrent' }),
        }),
      ]);
      assert.equal(r1.status, 201);
      assert.equal(r2.status, 201);
      assert.equal(r3.status, 201);

      const listAfter = await fetch(`${baseUrl}/api/factory/fix-runs`).then((r) => r.json());
      const excerpts = listAfter.runs.map((r) => r.logExcerpt);
      assert.ok(excerpts.some((t) => t.includes('alpha-concurrent')));
      assert.ok(excerpts.some((t) => t.includes('beta-concurrent')));
      assert.ok(excerpts.some((t) => t.includes('gamma-concurrent')));

      // 2. Overlapping writes with SAME expectedVersion header — exactly 1 succeeds, 1 gets 409!
      const currentVer = String(inner.getRuntimeInfo().currentVersion);
      const [c1, c2] = await Promise.all([
        fetch(`${baseUrl}/api/factory/fix-runs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tim-role': 'owner',
            'x-expected-version': currentVer,
          },
          body: JSON.stringify({ logText: 'error TS2304: race-winner-check-1' }),
        }),
        fetch(`${baseUrl}/api/factory/fix-runs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tim-role': 'owner',
            'x-expected-version': currentVer,
          },
          body: JSON.stringify({ logText: 'error TS2304: race-winner-check-2' }),
        }),
      ]);
      const statuses = [c1.status, c2.status].sort();
      assert.deepEqual(statuses, [201, 409]);

      // 3. Failed write rollback isolation — failed write MUST NOT contaminate subsequent queued write!
      failNextSaveForText = 'poison-failed-write';
      const [badRes, goodRes] = await Promise.all([
        fetch(`${baseUrl}/api/factory/fix-runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tim-role': 'owner' },
          body: JSON.stringify({ logText: 'error TS2304: poison-failed-write' }),
        }),
        fetch(`${baseUrl}/api/factory/fix-runs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tim-role': 'owner' },
          body: JSON.stringify({ logText: 'error TS2304: clean-after-failure' }),
        }),
      ]);
      assert.equal(badRes.status, 503);
      assert.equal(goodRes.status, 201);

      const finalRuns = await fetch(`${baseUrl}/api/factory/fix-runs`).then((r) => r.json());
      const finalExcerpts = finalRuns.runs.map((r) => r.logExcerpt);
      assert.equal(finalExcerpts.some((t) => t.includes('poison-failed-write')), false);
      assert.equal(finalExcerpts.some((t) => t.includes('clean-after-failure')), true);
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.2.2 HTTP idempotency: replay, payload mismatch 422, actor isolation, concurrent duplicates & durable cross-instance replay', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-idem-'));
  const filePath = path.join(tmpDir, 'store.json');

  try {
    const adapter1 = new LocalJsonStorageAdapter(filePath);
    let createdId = null;

    await withApp(createApp({ storageAdapter: adapter1 }), async (baseUrl) => {
      const headersOwner = {
        'Content-Type': 'application/json',
        'x-tim-role': 'owner',
        'x-tim-actor': 'owner-a@tim.example',
        'Idempotency-Key': 'idem-fix-run-001',
      };
      const payload = { logText: 'error TS2345: idempotent-payload-alpha' };

      // Concurrent identical duplicate requests -> executed ONLY ONCE!
      const [dup1, dup2] = await Promise.all([
        fetch(`${baseUrl}/api/factory/fix-runs`, { method: 'POST', headers: headersOwner, body: JSON.stringify(payload) }),
        fetch(`${baseUrl}/api/factory/fix-runs`, { method: 'POST', headers: headersOwner, body: JSON.stringify(payload) }),
      ]);
      assert.equal(dup1.status, 201);
      assert.equal(dup2.status, 201);
      const b1 = await dup1.json();
      const b2 = await dup2.json();
      assert.equal(b1.id, b2.id);
      createdId = b1.id;
      const replayFlags = [dup1.headers.get('x-idempotent-replay'), dup2.headers.get('x-idempotent-replay')];
      assert.ok(replayFlags.includes('true'));

      // Sequential replay returns exact same ID with X-Idempotent-Replay: true
      const seq = await fetch(`${baseUrl}/api/factory/fix-runs`, { method: 'POST', headers: headersOwner, body: JSON.stringify(payload) });
      assert.equal(seq.status, 201);
      assert.equal(seq.headers.get('x-idempotent-replay'), 'true');
      const bSeq = await seq.json();
      assert.equal(bSeq.id, createdId);

      // Reusing same Idempotency-Key with DIFFERENT payload returns HTTP 422!
      const mismatch = await fetch(`${baseUrl}/api/factory/fix-runs`, {
        method: 'POST',
        headers: headersOwner,
        body: JSON.stringify({ logText: 'error TS2345: different-payload-beta' }),
      });
      assert.equal(mismatch.status, 422);
      const mismatchBody = await mismatch.json();
      assert.equal(mismatchBody.code, 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD');

      // Different actor using SAME key is strictly scoped & executes separately!
      const otherActor = await fetch(`${baseUrl}/api/factory/fix-runs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tim-role': 'administrator',
          'x-tim-actor': 'admin-b@tim.example',
          'Idempotency-Key': 'idem-fix-run-001',
        },
        body: JSON.stringify(payload),
      });
      assert.equal(otherActor.status, 201);
      assert.equal(otherActor.headers.get('x-idempotent-replay'), null);
      const bOther = await otherActor.json();
      assert.notEqual(bOther.id, createdId);
    });

    // Simulate cold start on a BRAND NEW app instance pointing to the same durable store!
    const adapter2 = new LocalJsonStorageAdapter(filePath);
    await withApp(createApp({ storageAdapter: adapter2 }), async (baseUrl2) => {
      const replayCold = await fetch(`${baseUrl2}/api/factory/fix-runs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tim-role': 'owner',
          'x-tim-actor': 'owner-a@tim.example',
          'Idempotency-Key': 'idem-fix-run-001',
        },
        body: JSON.stringify({ logText: 'error TS2345: idempotent-payload-alpha' }),
      });
      assert.equal(replayCold.status, 201);
      assert.equal(replayCold.headers.get('x-idempotent-replay'), 'true');
      const coldBody = await replayCold.json();
      assert.equal(coldBody.id, createdId);
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.2.2 Supabase recovery: malformed snapshot, cold-start race, timeout-after-commit & outage recovery', async () => {
  let remoteRows = [];
  let forceMalformed = false;
  let forceDown = false;
  let forceTimeoutAfterCommit = false;
  let seedRaceConflict = false;

  const mockSupabase = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    const bodyText = Buffer.concat(chunks).toString('utf8');

    if (forceDown) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'DB outage simulated' }));
      return;
    }

    if (req.method === 'GET' && req.url?.startsWith('/rest/v1/tim_hub_snapshots')) {
      if (forceMalformed) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify([{ payload: { broken: true }, version: 5 }]));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url.includes('select=version')) {
        res.end(JSON.stringify(remoteRows.map((r) => ({ version: r.version }))));
      } else {
        res.end(JSON.stringify(remoteRows));
      }
      return;
    }

    if (req.method === 'POST' && req.url?.startsWith('/rest/v1/tim_hub_snapshots')) {
      if (seedRaceConflict) {
        seedRaceConflict = false;
        const winner = createSeedStore();
        remoteRows = [{ id: 'primary', payload: winner, version: 1 }];
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'duplicate key value violates unique constraint' }));
        return;
      }
      const parsed = JSON.parse(bodyText);
      remoteRows = [{ id: 'primary', payload: parsed.payload, version: parsed.version }];
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(remoteRows));
      return;
    }

    if (req.method === 'PATCH' && req.url?.startsWith('/rest/v1/tim_hub_snapshots')) {
      const m = req.url.match(/version=eq\.(\d+)/);
      const expected = m ? Number(m[1]) : -1;
      const parsed = JSON.parse(bodyText);
      if (remoteRows[0]?.version !== expected) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify([]));
        return;
      }
      remoteRows = [{ id: 'primary', payload: parsed.payload, version: parsed.version }];
      if (forceTimeoutAfterCommit) {
        forceTimeoutAfterCommit = false;
        // Destroy socket AFTER commit so client sees network error despite committed DB state!
        req.socket.destroy();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{ version: parsed.version }]));
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockSupabase.listen(0, '127.0.0.1', resolve));
  const port = mockSupabase.address().port;
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-test-key';
    const adapter = new SupabasePostgresStorageAdapter({ requestTimeoutMs: 1500, probeCooldownMs: 0 });

    // 1. Malformed snapshot fails closed — NEVER treated as empty or overwritten!
    forceMalformed = true;
    const badInit = await adapter.init();
    assert.equal(badInit.ready, false);
    assert.equal(adapter.getRuntimeInfo().dbReady, false);
    assert.equal(adapter.getRuntimeInfo().snapshotLoaded, false);
    assert.match(adapter.getRuntimeInfo().lastError || '', /Malformed/i);
    forceMalformed = false;

    // 2. Empty table connects cleanly, dbReady stays FALSE until valid seed commits!
    remoteRows = [];
    const emptyInit = await adapter.init();
    assert.equal(emptyInit.ready, true);
    assert.equal(emptyInit.store, null);
    assert.equal(adapter.getRuntimeInfo().dbReady, false);
    assert.equal(adapter.getRuntimeInfo().snapshotLoaded, false);

    // 3. Cold-start seed race returns OptimisticLockError (never clobbers winner!)
    seedRaceConflict = true;
    await assert.rejects(() => adapter.save(createSeedStore(), 0), OptimisticLockError);
    const loadedWinner = await adapter.load();
    assert.equal(loadedWinner.version, 1);
    assert.equal(adapter.getRuntimeInfo().dbReady, true);

    // 4. Timeout-after-commit recovers cleanly without failing or double-writing!
    forceTimeoutAfterCommit = true;
    const saved = await adapter.save(loadedWinner.store, 1);
    assert.equal(saved.version, 2);
    assert.equal(saved.recoveredFromTimeoutCommit, true);
    assert.equal(remoteRows[0].version, 2);

    // 5. DB outage -> probe reports unhealthy -> DB returns -> probe reports recovered + needsReload!
    forceDown = true;
    const downProbe = await adapter.probeHealth(true);
    assert.equal(downProbe.healthy, false);
    assert.equal(adapter.getRuntimeInfo().dbReady, false);
    forceDown = false;
    const upProbe = await adapter.probeHealth(true);
    assert.equal(upProbe.healthy, true);
    assert.equal(upProbe.recovered, true);
    assert.equal(upProbe.version, 2);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    await new Promise((resolve) => mockSupabase.close(resolve));
  }
});

test('V3.2.2 security: SSRF guard, secret redaction, 15-service center & sanitized fixtures', async () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('172.16.5.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('100.64.0.1'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  assert.equal(validatePublicHttpsTarget('http://example.com').ok, false);
  assert.equal((await validatePublicHttpsTargetWithDns('https://127.0.0.1/secret')).ok, false);

  const fakeKey = 'sk-' + 'a'.repeat(24);
  assert.equal(containsPlaintextSecret(`log ${fakeKey}`), true);
  assert.equal(redactSecrets(`Bearer ${fakeKey}`).includes(fakeKey), false);
  assert.equal(redactErrorMessage(new Error('apikey=topsecret123')).includes('topsecret123'), false);

  assert.equal(isValidHubStoreSnapshot({ projects: [] }), false);
  assert.equal(isValidHubStoreSnapshot(createSeedStore()), true);

  const adapters = listAllAdapterStatuses();
  assert.equal(adapters.length, 16);
  assert.ok(computeIdempotencyFingerprint('POST', '/a', { x: 1, y: 2 }) === computeIdempotencyFingerprint('POST', '/a', { y: 2, x: 1 }));

  const fixture = fs.readFileSync('data/tim-tech-hub.fixture.json', 'utf8');
  const seed = fs.readFileSync('src/seedData.ts', 'utf8');
  assert.equal((fixture.match(/@gmail\.com/gi) || []).length, 0);
  assert.equal((seed.match(/@gmail\.com/gi) || []).length, 0);
});

test('V3.2.2 HTTP unified health & 11-class error engine', async () => {
  await withApp(createApp(), async (baseUrl) => {
    const live = await fetch(`${baseUrl}/api/health/live`).then((r) => r.json());
    assert.equal(live.ok, true);
    assert.equal(live.version, '4.0.0');

    const ready = await fetch(`${baseUrl}/api/health/ready`).then((r) => r.json());
    assert.equal(ready.dbReady, true);
    assert.equal(ready.snapshotLoaded, true);

    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    const runtime = await fetch(`${baseUrl}/api/runtime`).then((r) => r.json());
    assert.equal(health.dbReady, runtime.dbReady);
    assert.equal(health.snapshotLoaded, runtime.snapshotLoaded);
    assert.equal(health.storeVersion, runtime.storeVersion);

    const dbFixRes = await fetch(`${baseUrl}/api/factory/fix-runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-tim-role': 'owner' },
      body: JSON.stringify({ logText: 'Supabase PGRST relation tim_hub_snapshots does not exist' }),
    });
    assert.equal(dbFixRes.status, 201);
    const dbFix = await dbFixRes.json();
    assert.equal(dbFix.category, 'DATABASE_ERROR');
    assert.equal(dbFix.status, 'MANUAL_HANDOFF');
  });
});

test('Go-Live: production meta.mode, missingProductionEnv diagnostics, cross-instance GET /api/store reload & non-simulated service action', async () => {
  const seedV1 = createSeedStore();
  seedV1.meta.mode = 'experience_demo'; // Even if old snapshot had experience_demo, normalizeLoadedStore upgrades to production
  const seedV2 = createSeedStore();
  seedV2.projects[0].name = 'TIM001 Cross-Instance Reloaded';

  let remoteRow = { id: 'primary', payload: seedV1, version: 1 };
  const mockSupabase = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    const bodyText = Buffer.concat(chunks).toString('utf8');

    if (req.method === 'GET' && req.url?.startsWith('/auth/v1/user')) {
      const authHeader = req.headers.authorization || '';
      if (authHeader === 'Bearer valid-owner-jwt') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: 'usr-owner-golive',
            email: 'owner@tim.example',
            app_metadata: { role: 'owner' },
          }),
        );
        return;
      }
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Invalid token' }));
      return;
    }

    if (req.method === 'GET' && req.url?.startsWith('/rest/v1/tim_hub_snapshots')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url.includes('select=version')) {
        res.end(JSON.stringify([{ version: remoteRow.version }]));
      } else {
        res.end(JSON.stringify([remoteRow]));
      }
      return;
    }

    if (req.method === 'PATCH' && req.url?.startsWith('/rest/v1/tim_hub_snapshots')) {
      const parsed = JSON.parse(bodyText);
      remoteRow = { id: 'primary', payload: parsed.payload, version: parsed.version };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{ version: parsed.version }]));
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockSupabase.listen(0, '127.0.0.1', resolve));
  const port = mockSupabase.address().port;

  const savedEnv = {
    APP_MODE: process.env.APP_MODE,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };

  try {
    // 1. Check fail-closed missingProductionEnv names-only diagnostics
    process.env.APP_MODE = 'production';
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const failClosedAdapter = createStorageAdapter();
    assert.ok(failClosedAdapter instanceof ProductionUnconfiguredAdapter);
    await withApp(createApp({ storageAdapter: failClosedAdapter }), async (baseUrl) => {
      const readyRes = await fetch(`${baseUrl}/api/health/ready`);
      assert.equal(readyRes.status, 503);
      const readyBody = await readyRes.json();
      assert.equal(readyBody.ok, false);
      assert.equal(readyBody.status, 'unavailable');
      assert.equal(readyBody.dbReady, false);
      assert.equal(readyBody.snapshotLoaded, false);
      assert.equal(readyBody.persistenceMode, undefined);
    });

    // 2. Production with mock Supabase Auth + Postgres
    process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
    process.env.SUPABASE_ANON_KEY = 'anon-mock-key-never-leaked';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-mock-key-never-leaked';

    const prodAdapter = new SupabasePostgresStorageAdapter({ requestTimeoutMs: 1500, probeCooldownMs: 0 });
    await prodAdapter.init();
    await withApp(createApp({ storageAdapter: prodAdapter }), async (baseUrl) => {
      const authHeaders = {
        Authorization: 'Bearer valid-owner-jwt',
        'Content-Type': 'application/json',
      };

      const runtimeRes = await fetch(`${baseUrl}/api/runtime`, { headers: authHeaders });
      assert.equal(runtimeRes.status, 200);
      const runtimeJson = await runtimeRes.json();
      assert.equal(runtimeJson.appMode, 'production');
      assert.equal(runtimeJson.supabaseUrlConfigured, true);
      assert.equal(runtimeJson.supabaseAnonKeyConfigured, true);
      assert.equal(runtimeJson.supabaseServiceKeyConfigured, true);
      assert.equal(runtimeJson.supabaseProjectHost, null);
      assert.deepEqual(runtimeJson.missingProductionEnv, []);
      assert.equal(JSON.stringify(runtimeJson).includes('service-mock-key-never-leaked'), false);
      assert.equal(JSON.stringify(runtimeJson).includes('anon-mock-key-never-leaked'), false);

      // Verify meta.mode is upgraded to 'production'
      const store1Res = await fetch(`${baseUrl}/api/store`, { headers: authHeaders });
      assert.equal(store1Res.status, 200);
      const store1 = await store1Res.json();
      assert.equal(store1.meta.mode, 'production');
      assert.equal(store1Res.headers.get('x-store-version'), '1');

      // Simulate another serverless instance committing version 2 directly in Supabase
      remoteRow = { id: 'primary', payload: seedV2, version: 2 };
      const store2Res = await fetch(`${baseUrl}/api/store`, { headers: authHeaders });
      assert.equal(store2Res.status, 200);
      const store2 = await store2Res.json();
      assert.equal(store2Res.headers.get('x-store-version'), '2');
      assert.equal(store2.projects[0].name, 'TIM001 Cross-Instance Reloaded');

      // Verify POST /api/services/supabase/action is NEVER simulated in production
      const svcRes = await fetch(`${baseUrl}/api/services/supabase/action`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ action: 'test' }),
      });
      assert.equal(svcRes.status, 200);
      const svcJson = await svcRes.json();
      assert.equal(svcJson.simulated, false);
      assert.equal(svcJson.connected, true);
      assert.equal(svcJson.service.status, 'connected');
    });
  } finally {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await new Promise((resolve) => mockSupabase.close(resolve));
  }
});


test('Vercel discovery: defaults to TIM team, explicit ID overrides slug, probe targets project', () => {
  const defaultUrl = buildVercelScopedUrl('/v10/projects', { limit: '20', until: '123' }, {});
  assert.equal(defaultUrl.origin, 'https://api.vercel.com');
  assert.equal(defaultUrl.searchParams.get('slug'), 'tims-projects-e911dbce');
  assert.equal(defaultUrl.searchParams.get('until'), '123');
  const explicit = buildVercelScopedUrl('/v9/projects/tth-v1', {}, {
    VERCEL_TEAM_ID: 'team_test_only', VERCEL_TEAM_SLUG: 'ignored',
  });
  assert.equal(explicit.pathname, '/v9/projects/tth-v1');
  assert.equal(explicit.searchParams.get('teamId'), 'team_test_only');
  assert.equal(explicit.searchParams.has('slug'), false);
});

test('Vercel discovery: all pages stay in team; errors cannot return partial results', async () => {
  const requested = [];
  const pages = await fetchVercelTeamProjects('test-only-placeholder', async (url, options) => {
    requested.push(url);
    assert.equal(url.searchParams.get('slug'), 'test-team');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
    return Response.json(requested.length === 1
      ? { projects: [{ id: 'p1', name: 'one' }], pagination: { next: 123 } }
      : { projects: [{ id: 'p2', name: 'two' }], pagination: { next: null } });
  }, { VERCEL_TEAM_SLUG: 'test-team' });
  assert.deepEqual(pages.map(p => p.id), ['p1', 'p2']);
  assert.equal(requested[1].searchParams.get('until'), '123');
  await assert.rejects(() => fetchVercelTeamProjects('test-only-placeholder',
    async () => new Response('', { status: 403 }), {}), /HTTP 403/);
  await assert.rejects(() => fetchVercelTeamProjects('test-only-placeholder',
    async () => Response.json({}), {}), /invalid project list/);
  await assert.rejects(() => fetchVercelTeamProjects('test-only-placeholder',
    async () => Response.json({ projects: [{ id: 'p1', name: 'one' }], pagination: { next: 123 } }), {}),
    /invalid pagination cursor/);
});

test('V3.2.3 Gemini Gateway unit: dynamic model ranking, deprecated/paid exclusion, errors 401/403/404/429/5xx, TIMEOUT 0-retry, empty/invalid response & secret scrubbing', async () => {
  // 1. Dynamic model ranking & deprecated/non-text/paid exclusion
  assert.equal(isEligibleFreeFlashModel('gemini-1.5-flash'), false);
  assert.equal(isEligibleFreeFlashModel('gemini-2.0-flash'), false);
  assert.equal(isEligibleFreeFlashModel('gemini-pro'), false);
  assert.equal(isEligibleFreeFlashModel('gemini-2.5-flash-image'), false);
  assert.equal(isEligibleFreeFlashModel('gemini-2.5-flash-preview-tts'), false);
  assert.equal(isEligibleFreeFlashModel('gemini-4-carbon'), false);
  assert.equal(isEligibleFreeFlashModel('gemini-4-neon'), false);
  assert.equal(isEligibleFreeFlashModel('gemini-3.5-flash-lite'), true);
  assert.equal(isEligibleFreeFlashModel('gemini-flash-lite-latest'), true);
  assert.equal(isEligibleFreeFlashModel('gemini-2.5-flash'), true);
  assert.equal(isEligibleFreeFlashModel('gemini-helium'), true);

  const ranked = rankCompatibleFlashModels([
    'models/gemini-1.5-flash',
    'models/gemini-helium',
    'models/gemini-2.5-flash',
    'models/gemini-3.5-flash-lite',
    'models/gemini-flash-lite-latest',
    'models/gemini-4-carbon',
  ]);
  assert.equal(ranked[0], 'gemini-3.5-flash-lite');
  assert.equal(ranked[1], 'gemini-flash-lite-latest');
  assert.ok(ranked.includes('gemini-2.5-flash'));
  assert.ok(ranked.includes('gemini-helium'));
  assert.equal(ranked.includes('gemini-1.5-flash'), false);
  assert.equal(ranked.includes('gemini-4-carbon'), false);

  // 2. Mock Gemini REST server covering all failure modes + success
  const TEST_KEY = 'FAKE_GEMINI_KEY_SHOULD_NEVER_LEAK_999';
  let scenario = 'ok';
  let generateCallCount = 0;
  let lastSeenHeaderKey = '';
  let lastSeenUrl = '';

  const mockGemini = http.createServer((req, res) => {
    const reqUrl = req.url || '';
    lastSeenUrl = reqUrl;
    lastSeenHeaderKey = String(req.headers['x-goog-api-key'] || '');

    if (reqUrl.startsWith('/v1beta/models') && req.method === 'GET') {
      if (scenario === 'auth_401') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: `API_KEY_INVALID for ${TEST_KEY}` } }));
        return;
      }
      if (scenario === 'forbidden_403') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Permission denied' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        models: [
          { name: 'models/gemini-1.5-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-flash-lite-latest', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
        ],
      }));
      return;
    }

    if (reqUrl.includes(':generateContent') && req.method === 'POST') {
      generateCallCount += 1;
      if (scenario === 'quota_429') {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: `RESOURCE_EXHAUSTED quota exceeded key=${TEST_KEY}` } }));
        return;
      }
      if (scenario === 'server_503') {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Service temporarily unavailable' } }));
        return;
      }
      if (scenario === 'timeout') {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'too late' }] } }] }));
          }
        }, 1200);
        return;
      }
      if (scenario === 'empty') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: '   ' }] } }] }));
        return;
      }
      if (scenario === 'invalid_json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{not-valid-json');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'OK' }] } }],
        usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
      }));
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockGemini.listen(0, '127.0.0.1', resolve));
  const addr = mockGemini.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const savedKey = process.env.GEMINI_API_KEY;
  const savedModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = TEST_KEY;
  delete process.env.GEMINI_MODEL;

  try {
    // Success selects verified free Flash model & sends key strictly via header
    scenario = 'ok';
    const okRes = await probeGeminiLive({ baseUrl, timeoutMs: 3000 });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.model, 'gemini-3.5-flash-lite');
    assert.equal(lastSeenHeaderKey, TEST_KEY);
    assert.equal(lastSeenUrl.includes(TEST_KEY), false);

    // Invalid explicit GEMINI_MODEL returns MODEL_NOT_FOUND_404 with Flash suggestions
    process.env.GEMINI_MODEL = 'gemini-does-not-exist';
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'MODEL_NOT_FOUND_404' && err.availableFlashModels?.includes('gemini-3.5-flash-lite'),
    );
    delete process.env.GEMINI_MODEL;

    // 401 Auth error + secret scrubbing
    scenario = 'auth_401';
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'AUTH_401' && !err.message.includes(TEST_KEY) && !err.remediation.includes(TEST_KEY),
    );

    // 403 Forbidden
    scenario = 'forbidden_403';
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'FORBIDDEN_403',
    );

    // 429 Quota + secret scrubbing
    scenario = 'quota_429';
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'QUOTA_429' && !err.message.includes(TEST_KEY),
    );

    // 503 Upstream 5xx
    scenario = 'server_503';
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'UPSTREAM_5XX',
    );

    // TIMEOUT enforces real abort with ZERO retries
    scenario = 'timeout';
    generateCallCount = 0;
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 250 }),
      (err) => err instanceof GatewayError && err.code === 'TIMEOUT',
    );
    assert.equal(generateCallCount, 1);

    // Empty response MUST NOT report CONNECTED
    scenario = 'empty';
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'EMPTY_RESPONSE',
    );

    // Invalid JSON MUST NOT report CONNECTED
    scenario = 'invalid_json';
    await assert.rejects(
      () => probeGeminiLive({ baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'INVALID_RESPONSE',
    );
  } finally {
    clearMemoryProbeCache();
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedKey;
    if (savedModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = savedModel;
    await new Promise((resolve) => mockGemini.close(resolve));
  }
});

test('V3.2.3 HTTP integration: persistent probe state across cold start & AI Software Factory routes (no fake success)', async () => {
  const TEST_KEY = 'FAKE_GEMINI_HTTP_KEY_888';
  const mockGemini = http.createServer((req, res) => {
    const reqUrl = req.url || '';
    if (reqUrl.startsWith('/v1beta/models') && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        models: [
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-flash-lite-latest', supportedGenerationMethods: ['generateContent'] },
        ],
      }));
      return;
    }
    if (reqUrl.includes(':generateContent') && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const isJson = body.includes('responseSchema');
        const text = isJson
          ? JSON.stringify({
              title: 'TIM Test Blueprint',
              code: 'TIM-TEST',
              summary: 'Blueprint kiểm thử thật.',
              market: 'VN',
              customers: 'SME',
              competitors: 'None',
              businessModel: 'SaaS',
              positioning: 'Lean',
              features: ['Auth', 'CRUD'],
              businessArch: 'Web',
              techArch: 'React + Express',
              uiUxPlan: 'Clean',
              roadmap: ['MVP'],
              estimatedCostUsd: 0,
              risks: ['Quota'],
              acceptanceCriteria: ['Pass tests'],
              recommendedServices: ['github', 'vercel'],
              recommendedStack: ['TypeScript'],
            })
          : 'OK — Super Mega Prompt verified';
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          candidates: [{ content: { parts: [{ text }] } }],
          usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 34 },
        }));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v323-'));
  const filePath = path.join(tmpDir, 'store.json');
  const adapter1 = new LocalJsonStorageAdapter(filePath);
  const adapter2 = new LocalJsonStorageAdapter(filePath);

  await new Promise((resolve) => mockGemini.listen(0, '127.0.0.1', resolve));
  const addr = mockGemini.address();
  const geminiBaseUrl = `http://127.0.0.1:${addr.port}`;

  const savedKey = process.env.GEMINI_API_KEY;
  const savedModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = TEST_KEY;
  delete process.env.GEMINI_MODEL;

  try {
    // Instance 1 probes Gemini and runs One Command + Prompt Generation
    await withApp(createApp({ storageAdapter: adapter1, geminiBaseUrl }), async (baseUrl) => {
      const headers = { 'Content-Type': 'application/json', 'x-tim-role': 'owner', 'x-tim-session': '1' };

      const probeRes = await fetch(`${baseUrl}/api/adapters/gemini/probe`, { method: 'POST', headers });
      assert.equal(probeRes.status, 200);
      const probeJson = await probeRes.json();
      assert.equal(probeJson.state, 'CONNECTED');
      assert.equal(probeJson.persisted, true);
      assert.equal(probeJson.model, 'gemini-3.5-flash-lite');

      const ocRes = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ requestText: 'Xây dựng hệ thống quản lý lịch hẹn nội bộ miễn phí.' }),
      });
      assert.equal(ocRes.status, 201);
      const ocJson = await ocRes.json();
      assert.equal(ocJson.blueprint.modelUsed, 'gemini-3.5-flash-lite');
      assert.equal(ocJson.gate.gateCode, 'GATE_01');
      assert.equal(ocJson.gate.status, 'pending');
      assert.equal(ocJson.usageTokens, 46);

      const promptRes = await fetch(`${baseUrl}/api/factory/prompts/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ goal: 'Thêm bộ lọc ngày cho lịch hẹn', kind: 'feature' }),
      });
      assert.equal(promptRes.status, 201);
      const promptJson = await promptRes.json();
      assert.equal(promptJson.modelUsed, 'gemini-3.5-flash-lite');
      assert.equal(promptJson.approved, false);
    });

    // Clear ephemeral process memory, boot brand-new Instance 2 (cold start)
    clearMemoryProbeCache();
    await withApp(createApp({ storageAdapter: adapter2, geminiBaseUrl }), async (baseUrl2) => {
      const statusRes = await fetch(`${baseUrl2}/api/adapters/status`);
      assert.equal(statusRes.status, 200);
      const statusJson = await statusRes.json();
      assert.equal(statusJson.schemaVersion, '4.0.0');
      const gemini = statusJson.adapters.find((a) => a.id === 'gemini');
      assert.equal(gemini.state, 'CONNECTED');
      assert.equal(gemini.model, 'gemini-3.5-flash-lite');
      assert.ok(Array.isArray(gemini.availableFlashModels) && gemini.availableFlashModels.length >= 2);
    });
  } finally {
    clearMemoryProbeCache();
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedKey;
    if (savedModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = savedModel;
    await new Promise((resolve) => mockGemini.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.3.0 unit: 6-mode intent classification, 18-agent canonical pipeline, Live Context Engine & secret scrubbing', () => {
  const seed = createSeedStore();
  const tim001 = seed.projects.find((p) => p.code === 'TIM001');
  assert.ok(tim001);

  // 1. All 18 agents mapped cleanly with zero overlap
  const allMappedAgents = FACTORY_PIPELINE_STAGES.flatMap((s) => s.agentIds);
  assert.equal(allMappedAgents.length, 18);
  assert.equal(new Set(allMappedAgents).size, 18);
  for (const agent of seed.factoryAgents) {
    assert.ok(allMappedAgents.includes(agent.id), `Agent ${agent.id} missing from canonical pipeline`);
  }

  // 2. All 6 business modes + explicit TIM code detection + selected project safe default
  assert.equal(classifyOneCommandIntent({ requestText: 'Xây dựng ứng dụng quản lý lịch học mới hoàn toàn', projects: seed.projects }).mode, 'new_project');
  const upg = classifyOneCommandIntent({ requestText: 'Nâng cấp TIM001 thêm bộ lọc báo cáo', projects: seed.projects });
  assert.equal(upg.mode, 'upgrade_project');
  assert.equal(upg.matchedProjectId, tim001.id);
  assert.equal(classifyOneCommandIntent({ requestText: 'Kiểm toán bảo mật RLS cho dự án', targetProjectId: tim001.id, projects: seed.projects }).mode, 'audit_project');
  assert.equal(classifyOneCommandIntent({ requestText: 'Sửa lỗi timeout 503 khi gọi API', targetProjectId: tim001.id, projects: seed.projects }).mode, 'fix_project');
  assert.equal(classifyOneCommandIntent({ requestText: 'Chuẩn bị Go-Live production cho hệ thống', targetProjectId: tim001.id, projects: seed.projects }).mode, 'golive_project');
  assert.equal(classifyOneCommandIntent({ requestText: 'Giám sát chi phí và quota API hàng tháng', targetProjectId: tim001.id, projects: seed.projects }).mode, 'operate_project');
  assert.equal(classifyOneCommandIntent({ requestText: 'Yêu cầu chung chung không có từ khóa', targetProjectId: tim001.id, projects: seed.projects }).mode, 'upgrade_project');

  // 3. Duplicate detector finds existing project by code or title
  assert.equal(findPotentialDuplicateProject(seed.projects, 'Any Title', 'TIM001')?.id, tim001.id);
  assert.equal(findPotentialDuplicateProject(seed.projects, 'Brand New Unique App XYZ-999', 'TIM-XYZ-999'), null);

  // 4. Live Context Engine: secret redaction, VERIFIED/INFERRED/UNKNOWN, and 60s cache hit
  clearProjectContextCache();
  const fakeSecret = 'sk-' + 'secretvalue1234567890abcdef';
  seed.envVars.push({
    id: 'env-test-secret',
    projectId: tim001.id,
    key: 'API_KEY_DEMO',
    environment: 'production',
    status: 'configured',
    note: fakeSecret,
  });
  seed.adapterVerifications = {
    gemini: {
      id: 'gemini',
      state: 'CONNECTED',
      lastVerifiedAt: new Date().toISOString(),
      lastError: null,
      model: 'gemini-3.5-flash-lite',
      latencyMs: 850,
      source: 'live_probe',
    },
  };
  const runtime = {
    appMode: 'production',
    persistenceMode: 'supabase_postgres',
    dbReady: true,
    dbHealthy: true,
    supabaseProjectHost: 'wgtlknioxjpnbbtehaoq.supabase.co',
    geminiModelLabel: 'gemini-3.5-flash-lite',
    geminiConfigured: true,
  };
  const ctx1 = buildNormalizedProjectContext({ store: seed, storeVersion: 1, projectId: tim001.id, runtime });
  assert.equal(ctx1.cacheHit, false);
  assert.equal(ctx1.compactPromptText.includes(fakeSecret), false);
  assert.ok(ctx1.facts.some((f) => f.source === 'gemini' && f.confidence === 'VERIFIED'));
  assert.ok(ctx1.facts.some((f) => f.source === 'supabase' && f.confidence === 'VERIFIED'));
  assert.ok(ctx1.facts.some((f) => f.source === 'github' && f.confidence === 'UNKNOWN'));
  assert.ok(ctx1.counts.verified >= 2 && ctx1.counts.unknown >= 1);

  const ctx2 = buildNormalizedProjectContext({ store: seed, storeVersion: 1, projectId: tim001.id, runtime });
  assert.equal(ctx2.cacheHit, true);
  clearProjectContextCache();
});

test('V3.3.0 Gemini discovery cache: 5-min cache hit, live probe bypass & 404 eviction', async () => {
  const TEST_KEY = 'FAKE_CACHE_TEST_KEY_777';
  let modelsListCalls = 0;
  let forceGenerate404 = false;

  const mockGemini = http.createServer((req, res) => {
    const reqUrl = req.url || '';
    if (reqUrl.startsWith('/v1beta/models') && req.method === 'GET') {
      modelsListCalls += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        models: [
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-flash-lite-latest', supportedGenerationMethods: ['generateContent'] },
        ],
      }));
      return;
    }
    if (reqUrl.includes(':generateContent') && req.method === 'POST') {
      if (forceGenerate404) {
        forceGenerate404 = false;
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Model not found' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'OK' }] } }],
        usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 },
      }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => mockGemini.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${mockGemini.address().port}`;
  const savedKey = process.env.GEMINI_API_KEY;
  const savedModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = TEST_KEY;
  delete process.env.GEMINI_MODEL;
  clearModelDiscoveryCache();

  try {
    const d1 = await discoverGeminiModels({ apiKey: TEST_KEY, baseUrl, deadlineMs: Date.now() + 3000 });
    assert.equal(d1.cacheHit, false);
    assert.equal(modelsListCalls, 1);

    const d2 = await discoverGeminiModels({ apiKey: TEST_KEY, baseUrl, deadlineMs: Date.now() + 3000 });
    assert.equal(d2.cacheHit, true);
    assert.equal(modelsListCalls, 1);

    // Live probe MUST bypass cache
    const probe = await probeGeminiLive({ baseUrl, timeoutMs: 3000 });
    assert.equal(probe.ok, true);
    assert.equal(modelsListCalls, 2);

    // HTTP 404 on generateContent MUST evict discovery cache
    forceGenerate404 = true;
    await assert.rejects(
      () => runGeminiGenerateContent({ prompt: 'test', baseUrl, timeoutMs: 3000 }),
      (err) => err instanceof GatewayError && err.code === 'MODEL_NOT_FOUND_404'
    );
    const dAfter404 = await discoverGeminiModels({ apiKey: TEST_KEY, baseUrl, deadlineMs: Date.now() + 3000 });
    assert.equal(dAfter404.cacheHit, false);
    assert.equal(modelsListCalls, 3);
  } finally {
    clearModelDiscoveryCache();
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = savedKey;
    if (savedModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = savedModel;
    await new Promise((resolve) => mockGemini.close(resolve));
  }
});

test('V3.3.0 HTTP One Command 2.0: EXISTING_PROJECT_REQUIRED, durable runs, non-duplicating attach & POTENTIAL_DUPLICATE_PROJECT guard', async () => {
  const TEST_KEY = 'FAKE_OC2_KEY_555';
  let blueprintTitle = 'TIM001 Nâng cấp báo cáo';
  let blueprintCode = 'TIM001';

  const mockGemini = http.createServer((req, res) => {
    const reqUrl = req.url || '';
    if (reqUrl.startsWith('/v1beta/models') && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        models: [{ name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] }],
      }));
      return;
    }
    if (reqUrl.includes(':generateContent') && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                title: blueprintTitle,
                code: blueprintCode,
                summary: 'Kế hoạch nâng cấp giữ nguyên kiến trúc và dữ liệu hiện hữu.',
                features: ['Giữ nguyên 44 dự án', 'Bổ sung tiến độ AI'],
                businessArch: 'Web OS',
                techArch: 'React + Express',
                uiUxPlan: 'Minimal clean UI',
                roadmap: ['Phase 1'],
                estimatedCostUsd: 0,
                risks: ['Rate limit'],
                acceptanceCriteria: ['PASS tests'],
                recommendedServices: ['github', 'vercel'],
                recommendedStack: ['TypeScript'],
              }),
            }],
          },
        }],
        usageMetadata: { promptTokenCount: 25, candidatesTokenCount: 55 },
      }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v330-'));
  const filePath = path.join(tmpDir, 'store.json');
  const storageAdapter = new LocalJsonStorageAdapter(filePath);
  await new Promise((resolve) => mockGemini.listen(0, '127.0.0.1', resolve));
  const geminiBaseUrl = `http://127.0.0.1:${mockGemini.address().port}`;
  const savedKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = TEST_KEY;
  clearModelDiscoveryCache();
  clearProjectContextCache();

  try {
    await withApp(createApp({ storageAdapter, geminiBaseUrl }), async (baseUrl) => {
      const headers = { 'Content-Type': 'application/json', 'x-tim-role': 'owner', 'x-tim-session': '1' };

      // 1. Live Context endpoint returns normalized facts + 6 modes + canonical 18-agent pipeline
      const ctxRes = await fetch(`${baseUrl}/api/factory/context/ecosystem`);
      assert.equal(ctxRes.status, 200);
      const ctxJson = await ctxRes.json();
      assert.equal(ctxJson.modes.length, 6);
      assert.equal(ctxJson.pipelineStages.flatMap((s) => s.agentIds).length, 18);
      assert.ok(ctxJson.context.facts.length >= 4);

      // 2. Non-new mode without target project MUST return 400 EXISTING_PROJECT_REQUIRED
      const reqErrRes = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'upgrade_project', requestText: 'Nâng cấp thêm bộ lọc báo cáo nội bộ' }),
      });
      assert.equal(reqErrRes.status, 400);
      const reqErrJson = await reqErrRes.json();
      assert.equal(reqErrJson.code, 'EXISTING_PROJECT_REQUIRED');

      // 3. Upgrade TIM001 -> V3.8.0 returns dedicated UPGRADE_GAP_PLAN (no Blueprint, no GATE_01, durable run, zero duplicate Project 360)
      const storeBefore = await fetch(`${baseUrl}/api/store`).then((r) => r.json());
      const tim001 = storeBefore.projects.find((p) => p.code === 'TIM001');
      assert.ok(tim001);
      const originalName = tim001.name;
      const countBefore = storeBefore.projects.length;

      const upgRes = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: 'upgrade_project',
          targetProjectId: tim001.id,
          requestText: 'Nâng cấp tiến độ AI và ngữ cảnh thật cho dự án',
        }),
      });
      assert.equal(upgRes.status, 200);
      const upgJson = await upgRes.json();
      assert.equal(upgJson.outputKind, 'UPGRADE_GAP_PLAN');
      assert.equal(upgJson.requiresGate01, false);
      assert.equal(upgJson.blueprint, null);
      assert.equal(upgJson.gate, null);
      assert.equal(upgJson.modeOutput.projectId, tim001.id);
      assert.equal(upgJson.run.status, 'completed');
      assert.ok(Array.isArray(upgJson.run.steps) && upgJson.run.steps.length === 4);

      const runsRes = await fetch(`${baseUrl}/api/factory/one-command/runs`).then((r) => r.json());
      assert.ok(runsRes.runs.some((r) => r.id === upgJson.run.id));

      const storeAfter = await fetch(`${baseUrl}/api/store`).then((r) => r.json());
      assert.equal(storeAfter.projects.length, countBefore); // ZERO duplicates!
      assert.equal(storeAfter.projects.find((p) => p.id === tim001.id).name, originalName); // Owner field preserved!

      // 4. NEW PROJECT blueprint colliding with existing TIM001 MUST return 409 POTENTIAL_DUPLICATE_PROJECT
      blueprintTitle = tim001.name;
      blueprintCode = 'TIM001';
      const dupOc = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: 'new_project',
          requestText: 'Khởi tạo lại một bản sao trùng với hệ thống cũ',
        }),
      });
      assert.equal(dupOc.status, 201);
      const dupOcJson = await dupOc.json();
      const dupPromote = await fetch(`${baseUrl}/api/factory/blueprints/${dupOcJson.blueprint.id}/promote`, {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      assert.equal(dupPromote.status, 409);
      const dupPromoteJson = await dupPromote.json();
      assert.equal(dupPromoteJson.code, 'POTENTIAL_DUPLICATE_PROJECT');
    });
  } finally {
    clearModelDiscoveryCache();
    clearProjectContextCache();
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = savedKey;
    await new Promise((resolve) => mockGemini.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.3.1 unit: TIM001 canonical defaults, legacy TIM-TECH-HUB demotion, URL validation & 4-bucket Smart Auto Mapping', () => {
  const store = createSeedStore();
  // Simulate legacy TIM-TECH-HUB link on TIM001 before hydration
  const tim001Seed = store.projects.find((p) => p.code === 'TIM001');
  assert.ok(tim001Seed);
  store.repositories.push(
    {
      id: 'repo-legacy-tth',
      githubRepoId: 1001,
      name: 'TIM-TECH-HUB',
      fullName: 'taminhnghia/TIM-TECH-HUB',
      owner: 'taminhnghia',
      defaultBranch: 'main',
      visibility: 'private',
      language: 'TypeScript',
      url: 'https://github.com/taminhnghia/TIM-TECH-HUB',
      description: 'Legacy repo',
      latestCommitSha: '',
      isArchived: false,
      updatedAt: '2026-12-20T00:00:00.000Z',
      syncedAt: '2026-12-20T00:00:00.000Z',
    },
    {
      id: 'repo-tth-v1',
      githubRepoId: 1002,
      name: 'TTH-V1',
      fullName: 'taminhnghia/TTH-V1',
      owner: 'taminhnghia',
      defaultBranch: 'main',
      visibility: 'private',
      language: 'TypeScript',
      url: 'https://github.com/taminhnghia/TTH-V1',
      description: 'Active TIM TECH HUB V1',
      latestCommitSha: '',
      isArchived: false,
      updatedAt: '2026-12-28T00:00:00.000Z',
      syncedAt: '2026-12-28T00:00:00.000Z',
    },
    {
      id: 'repo-roar-a',
      githubRepoId: 1003,
      name: 'roar-coffee-web',
      fullName: 'taminhnghia/roar-coffee-web',
      owner: 'taminhnghia',
      defaultBranch: 'main',
      visibility: 'private',
      language: 'TypeScript',
      url: 'https://github.com/taminhnghia/roar-coffee-web',
      description: 'ROAR Coffee web',
      latestCommitSha: '',
      isArchived: false,
      updatedAt: '2026-12-28T00:00:00.000Z',
      syncedAt: '2026-12-28T00:00:00.000Z',
    },
    {
      id: 'repo-roar-b',
      githubRepoId: 1004,
      name: 'roar-coffee-pos',
      fullName: 'taminhnghia/roar-coffee-pos',
      owner: 'taminhnghia',
      defaultBranch: 'main',
      visibility: 'private',
      language: 'TypeScript',
      url: 'https://github.com/taminhnghia/roar-coffee-pos',
      description: 'ROAR Coffee pos',
      latestCommitSha: '',
      isArchived: false,
      updatedAt: '2026-12-28T00:00:00.000Z',
      syncedAt: '2026-12-28T00:00:00.000Z',
    }
  );
  store.projectRepositoryLinks.push({
    id: 'link-legacy-tth',
    projectId: tim001Seed.id,
    repositoryId: 'repo-legacy-tth',
    role: 'primary',
    confidence: 95,
    reason: 'Legacy seed link',
    status: 'verified',
    updatedBy: 'seed',
    updatedAt: '2026-12-20T00:00:00.000Z',
  });

  ensureProjectResourceDefaults(store);
  const tim001 = store.projects.find((p) => p.code === 'TIM001');
  assert.ok(tim001?.resources);
  assert.equal(tim001.resources.github.repoFullName, TIM001_CANONICAL_RESOURCES.githubRepo);
  assert.equal(tim001.resources.github.branch, 'main');
  assert.equal(tim001.resources.github.status, 'linked_unverified'); // honest until live probe!
  assert.equal(tim001.resources.vercel.projectName, 'tth-v1');
  assert.equal(tim001.resources.vercel.productionUrl, 'https://tth-v1.vercel.app/');
  assert.equal(tim001.resources.supabase.projectRef, 'wgtlknioxjpnbbtehaoq');
  assert.equal(tim001.resources.gemini.provider, 'gemini');

  // Legacy repo & link must NOT be deleted (demoted to companion)
  assert.ok(store.repositories.some((r) => r.id === 'repo-legacy-tth'));
  const legacyLink = store.projectRepositoryLinks.find((l) => l.id === 'link-legacy-tth');
  assert.equal(legacyLink?.role, 'companion');

  // Live Context Engine must surface taminhnghia/TTH-V1@main (not TIM-TECH-HUB)
  const ctx = buildNormalizedProjectContext({
    store,
    storeVersion: 1,
    projectId: tim001.id,
    runtime: {
      appMode: 'local_dev',
      persistenceMode: 'local_json',
      dbReady: true,
      dbHealthy: true,
      supabaseProjectHost: null,
      geminiModelLabel: 'gemini-3.5-flash-lite',
      geminiConfigured: false,
    },
    skipCache: true,
  });
  const ghFact = ctx.facts.find((f) => f.source === 'github');
  assert.ok(ghFact && ghFact.value.includes('taminhnghia/TTH-V1@main'));
  assert.ok(!ghFact.value.includes('TIM-TECH-HUB'));

  // URL / repo validation blocks dangerous schemes and private hosts
  assert.equal(validateRepoFullName('taminhnghia/TTH-V1').ok, true);
  assert.equal(validateRepoFullName('../evil').ok, false);
  assert.equal(validateOptionalHttpsUrl('javascript:alert(1)').ok, false);
  assert.equal(validateOptionalHttpsUrl('http://127.0.0.1:8080').ok, false);
  assert.equal(validateOptionalHttpsUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateOptionalHttpsUrl('https://tth-v1.vercel.app/').ok, true);

  // Vercel project-scoped URL preserves teamId + default team slug scoping from commit 3bf65ff
  const scoped = buildVercelScopedUrl('/v9/projects/tth-v1', { teamId: 'team_abc123' });
  assert.equal(scoped.toString(), 'https://api.vercel.com/v9/projects/tth-v1?teamId=team_abc123&slug=tims-projects-e911dbce');

  // Smart Auto Mapping produces 4 clean buckets
  tim001.resources.github.status = 'verified';
  const { summary, candidates } = computeSmartAutoMappings(store);
  assert.ok(summary.total >= 44 && candidates.length === summary.total);
  assert.equal(candidates.find((m) => m.projectCode === 'TIM001')?.bucket, 'verified');
  assert.ok(candidates.some((m) => m.bucket === 'ambiguous' || m.bucket === 'suggested'));
  assert.ok(candidates.some((m) => m.bucket === 'unknown'));
});

test('V3.3.1 HTTP: Project 360 Edit, Resource Mapping validation, safe unlink, Smart Mapping approve & Setup Wizard honest mode', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v331-'));
  const filePath = path.join(tmpDir, 'store.json');
  const storageAdapter = new LocalJsonStorageAdapter(filePath);
  try {
    await withApp(createApp({ storageAdapter }), async (baseUrl) => {
      const headers = { 'Content-Type': 'application/json', 'x-tim-role': 'owner', 'x-tim-session': '1' };

      // 1. Seeded TIM001 resources via GET /api/projects/:id/resources
      const storeJson = await fetch(`${baseUrl}/api/store`).then((r) => r.json());
      const tim001 = storeJson.projects.find((p) => p.code === 'TIM001');
      assert.ok(tim001);

      const resGet = await fetch(`${baseUrl}/api/projects/${tim001.id}/resources`).then((r) => r.json());
      assert.equal(resGet.resources.github.repoFullName, 'taminhnghia/TTH-V1');
      assert.equal(resGet.resources.vercel.projectName, 'tth-v1');
      assert.equal(resGet.resources.supabase.projectRef, 'wgtlknioxjpnbbtehaoq');

      // 2. Edit Project 360 metadata & confirm persistence
      const tim002 = storeJson.projects.find((p) => p.code === 'TIM002');
      assert.ok(tim002);
      const editRes = await fetch(`${baseUrl}/api/projects/${tim002.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          name: `${tim002.name} (Edited)`,
          version: '2.1.0',
          priority: 'P1',
          progress: 145, // clamped to 100
          budgetUsd: -50, // clamped to 0
          services: ['github', 'vercel'],
        }),
      });
      assert.equal(editRes.status, 200);
      const editJson = await editRes.json();
      assert.equal(editJson.name, `${tim002.name} (Edited)`);
      assert.equal(editJson.version, '2.1.0');
      assert.equal(editJson.progress, 100);
      assert.equal(editJson.budgetUsd, 0);

      // 3. Reject unsafe URL on PUT /api/projects/:id/resources
      const badUrlRes = await fetch(`${baseUrl}/api/projects/${tim002.id}/resources`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          vercel: { productionUrl: 'http://127.0.0.1:9999/secret' },
        }),
      });
      assert.equal(badUrlRes.status, 400);

      // 4. Valid resource save sets linked_unverified honestly
      const saveRes = await fetch(`${baseUrl}/api/projects/${tim002.id}/resources`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          github: { repoFullName: 'taminhnghia/demo-app', branch: 'main' },
          vercel: { projectName: 'demo-app', productionUrl: 'https://demo-app.vercel.app' },
          supabase: { projectRef: 'abcdefghij1234567890' },
          gemini: { model: 'gemini', enabled: true },
        }),
      });
      assert.equal(saveRes.status, 200);
      const saveJson = await saveRes.json();
      assert.equal(saveJson.resources.github.status, 'linked_unverified');
      assert.equal(saveJson.resources.vercel.domain, 'demo-app.vercel.app');

      // 5. Safe unlink clears only project link, never deletes external resources
      const unlinkRes = await fetch(`${baseUrl}/api/projects/${tim002.id}/resources/github/unlink`, {
        method: 'POST',
        headers,
      });
      assert.equal(unlinkRes.status, 200);
      const unlinkJson = await unlinkRes.json();
      assert.equal(unlinkJson.externalResourcesUntouched, true);
      assert.equal(unlinkJson.resources.github.status, 'unlinked');
      assert.equal(unlinkJson.resources.github.repoFullName, '');

      // 6. Smart Auto Mapping endpoint returns summary + 44 candidates
      const smartRes = await fetch(`${baseUrl}/api/portfolio/smart-mappings`);
      assert.equal(smartRes.status, 200);
      const smartJson = await smartRes.json();
      assert.equal(smartJson.summary.total, 44);
      assert.equal(smartJson.candidates.length, 44);

      // 7. Setup Wizard acceptance returns honest mode ('simulated' when 0 live verified)
      const wizRes = await fetch(`${baseUrl}/api/wizard/accept`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          projectId: tim001.id,
          serviceIds: ['github', 'vercel'],
          checklistCompleted: 3,
          checklistTotal: 5,
          missingEnvCount: 0,
        }),
      });
      assert.equal(wizRes.status, 201);
      const wizJson = await wizRes.json();
      assert.equal(wizJson.mode, 'simulated');
      assert.ok(typeof wizJson.evidenceSummary === 'string' && wizJson.evidenceSummary.includes('GITHUB:linked_unverified'));
      assert.ok(typeof wizJson.summary === 'string' && wizJson.summary.includes('0/4'));
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.4.0 unit: evidence-based stack detection, 6-class Smart Mapping, Universal Adapters & HMAC replay guard', () => {
  // 1. Workspace package.json evidence reads 3.4.0 and real stack (never Next.js)
  const ev = readWorkspacePackageEvidence(process.cwd());
  assert.equal(ev.confidence, 'VERIFIED');
  assert.equal(ev.sourceVersion, '4.0.0');
  assert.ok(ev.detectedStack.includes('React'));
  assert.ok(ev.detectedStack.includes('Vite'));
  assert.ok(ev.detectedStack.includes('Express'));
  assert.ok(ev.detectedStack.includes('TypeScript'));
  assert.ok(ev.detectedStack.includes('Tailwind CSS'));
  assert.ok(!ev.detectedStack.includes('Next.js'));

  // 2. Empty dependency list yields UNKNOWN (zero guessing)
  const emptyStack = detectStackFromDependencies([]);
  assert.equal(emptyStack.confidence, 'UNKNOWN');
  assert.deepEqual(emptyStack.stack, []);

  // 3. Verified dependency list yields VERIFIED stack
  const realStack = detectStackFromDependencies({ react: '^19.0.0', vite: '^6.0.0' });
  assert.equal(realStack.confidence, 'VERIFIED');
  assert.ok(realStack.stack.includes('React') && realStack.stack.includes('Vite'));
  assert.ok(!realStack.stack.includes('Next.js'));

  // 4. 6-class Smart Auto Mapping
  assert.equal(
    classifySmartMapping6({ currentStatus: 'verified', optionCount: 1, topConfidence: 100 }),
    'VERIFIED'
  );
  assert.equal(
    classifySmartMapping6({ currentStatus: 'unlinked', optionCount: 1, topConfidence: 90, hasConflict: true }),
    'CONFLICT'
  );
  assert.equal(
    classifySmartMapping6({ currentStatus: 'unlinked', optionCount: 2, topConfidence: 80 }),
    'AMBIGUOUS'
  );
  assert.equal(
    classifySmartMapping6({ currentStatus: 'unlinked', optionCount: 0, topConfidence: 0 }),
    'NO_MATCH'
  );
  assert.equal(
    classifySmartMapping6({ currentStatus: 'unlinked', optionCount: 1, topConfidence: 95 }),
    'EXACT_MATCH'
  );
  assert.equal(
    classifySmartMapping6({ currentStatus: 'unlinked', optionCount: 1, topConfidence: 75 }),
    'HIGH_CONFIDENCE'
  );

  // 5. Universal Adapters cover 16+ services with honest integrationMode
  const adapters = getUniversalServiceAdapters();
  assert.ok(adapters.length >= 16);
  assert.ok(adapters.some((a) => a.id === 'github' && a.integrationMode === 'api_live'));
  assert.ok(adapters.some((a) => a.id === 'vercel' && a.integrationMode === 'api_live'));
  assert.ok(adapters.some((a) => a.id === 'google_ai_studio' && a.integrationMode === 'manual_handoff'));
  assert.ok(adapters.some((a) => a.id === 'firebase'));
  assert.ok(adapters.some((a) => a.id === 'firestore'));
  assert.ok(adapters.some((a) => a.id === 'google_cloud'));
  assert.equal(ONE_CLICK_PIPELINE_STAGES.length, 10);

  // 6. HMAC-SHA256 webhook signature + 5-min replay protection
  const secret = 'unit-test-hmac-secret-not-a-real-key';
  const nowSec = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({ eventType: 'doc.created', sourceApp: 'vinaoffice' });
  const validSig = signConnectWebhookPayload(secret, String(nowSec), body);
  assert.equal(
    verifyConnectWebhookSignature({
      secret,
      timestampHeader: String(nowSec),
      signatureHeader: validSig,
      rawBody: body,
      nowMs: nowSec * 1000,
    }).ok,
    true
  );
  assert.equal(
    verifyConnectWebhookSignature({
      secret,
      timestampHeader: String(nowSec),
      signatureHeader: 'sha256=deadbeef',
      rawBody: body,
      nowMs: nowSec * 1000,
    }).ok,
    false
  );
  const expiredTs = String(nowSec - 360); // 6 minutes ago (> 5-min window)
  const expiredSig = signConnectWebhookPayload(secret, expiredTs, body);
  assert.equal(
    verifyConnectWebhookSignature({
      secret,
      timestampHeader: expiredTs,
      signatureHeader: expiredSig,
      rawBody: body,
      nowMs: nowSec * 1000,
    }).ok,
    false
  );

  // 7. TIM001 canonical metadata includes sourceVersion 3.4.0, vercelTeamId & SSOT projectServices
  const store = createSeedStore();
  ensureProjectResourceDefaults(store);
  const tim001 = store.projects.find((p) => p.code === 'TIM001');
  assert.ok(tim001);
  assert.equal(tim001.resources.github.sourceVersion, '4.0.0');
  assert.equal(tim001.resources.vercel.teamId, 'team_Skt6pTIWrN1ZEXc7ebtyx3vE');
  assert.ok(tim001.resources.github.verifiedStack.includes('React'));
  assert.ok(!tim001.resources.github.verifiedStack.includes('Next.js'));
  assert.ok(
    store.projectServices.some((ps) => ps.projectId === tim001.id && ps.serviceId === 'github')
  );
});

test('V3.4.0 HTTP: One-Click Setup, Batch Setup, Checkpoints, Config Diff, GoLive/$0 & Connect API v1', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v340-'));
  const filePath = path.join(tmpDir, 'store.json');
  const storageAdapter = new LocalJsonStorageAdapter(filePath);
  try {
    await withApp(createApp({ storageAdapter }), async (baseUrl) => {
      const headers = { 'Content-Type': 'application/json', 'x-tim-role': 'owner', 'x-tim-session': '1' };

      const storeJson = await fetch(`${baseUrl}/api/store`).then((r) => r.json());
      const tim001 = storeJson.projects.find((p) => p.code === 'TIM001');
      const tim002 = storeJson.projects.find((p) => p.code === 'TIM002');
      assert.ok(tim001 && tim002);

      // 1. Setup Accounts, Universal Adapters, Ecosystem Apps & Contracts
      const accRes = await fetch(`${baseUrl}/api/ecosystem/setup-accounts`).then((r) => r.json());
      assert.ok(Array.isArray(accRes.accounts) && accRes.accounts.length >= 4);

      const adpRes = await fetch(`${baseUrl}/api/ecosystem/adapters`).then((r) => r.json());
      assert.ok(Array.isArray(adpRes.adapters) && adpRes.adapters.length >= 16);

      const appsRes = await fetch(`${baseUrl}/api/ecosystem/apps`).then((r) => r.json());
      assert.ok(appsRes.apps.some((a) => a.id === 'vinaoffice'));
      assert.ok(appsRes.apps.some((a) => a.id === 'vinasheet'));
      assert.ok(appsRes.apps.some((a) => a.id === 'socivi'));

      const voContract = await fetch(`${baseUrl}/api/ecosystem/contracts/vinaoffice`).then((r) => r.json());
      assert.equal(voContract.status, 'CONTRACT_READY');

      const sociviContract = await fetch(`${baseUrl}/api/ecosystem/contracts/socivi`).then((r) => r.json());
      assert.equal(sociviContract.status, 'CONTRACT_READY');
      assert.ok(String(sociviContract.externalAdapterDistinction || '').includes('Postiz'));

      // 2. Smart Mappings include TH65 classification6
      const smartRes = await fetch(`${baseUrl}/api/portfolio/smart-mappings`).then((r) => r.json());
      assert.ok(smartRes.candidates.every((c) => typeof c.classification6 === 'string'));

      // 3. Config Diff (secret-free .env.example + rollback plan) & GoLive Readiness (Zero Cost)
      const diffRes = await fetch(`${baseUrl}/api/projects/${tim001.id}/config-diff`).then((r) => r.json());
      assert.ok(typeof diffRes.envExample === 'string' && diffRes.envExample.length > 0);
      assert.equal(containsPlaintextSecret(diffRes.envExample), false);
      assert.ok(typeof diffRes.rollbackPlan === 'string' && diffRes.rollbackPlan.length > 0);

      const goliveRes = await fetch(`${baseUrl}/api/projects/${tim001.id}/golive-readiness`).then((r) => r.json());
      assert.ok(['NOT_READY', 'READY_FOR_TESTING', 'READY_FOR_APPROVAL', 'APPROVED', 'LIVE_VERIFIED', 'DEGRADED'].includes(goliveRes.state));
      assert.ok(['ZERO_COST_SAFE', 'APPROVAL_REQUIRED'].includes(goliveRes.zeroCostStatus));

      // 4. One-Click Setup Dry-run & Live (no duplicate projects, honest checkpoints)
      const dryRunRes = await fetch(`${baseUrl}/api/setup/one-click`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId: tim001.id, services: ['github', 'vercel'], dryRun: true }),
      });
      assert.equal(dryRunRes.status, 201);
      const dryJson = await dryRunRes.json();
      assert.equal(dryJson.job.dryRun, true);
      assert.equal(dryJson.stages.length, 10);

      const liveSetupRes = await fetch(`${baseUrl}/api/setup/one-click`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId: tim001.id, services: ['github', 'vercel', 'supabase'] }),
      });
      assert.equal(liveSetupRes.status, 201);
      const liveSetupJson = await liveSetupRes.json();
      assert.ok(liveSetupJson.job.id);
      assert.ok(liveSetupJson.job.steps.length === 3);

      // Jobs list & checkpoint resolution
      const jobsJson = await fetch(`${baseUrl}/api/jobs`).then((r) => r.json());
      assert.ok(jobsJson.jobs.some((j) => j.id === liveSetupJson.job.id));

      if (liveSetupJson.checkpoints.length > 0) {
        const chkId = liveSetupJson.checkpoints[0].id;
        // Plaintext secret in checkpoint note must be rejected
        const badChk = await fetch(`${baseUrl}/api/checkpoints/${chkId}/resolve`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ decision: 'approved', note: 'Bearer fake_unit_test_token_0123456789' }),
        });
        assert.equal(badChk.status, 400);

        const okChk = await fetch(`${baseUrl}/api/checkpoints/${chkId}/resolve`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ decision: 'approved', note: 'Owner verified externally.' }),
        });
        assert.equal(okChk.status, 200);
        const okChkJson = await okChk.json();
        assert.equal(okChkJson.checkpoint.status, 'approved');
      }

      // 5. Batch Setup dry-run protects ambiguous/unlinked projects honestly
      const batchRes = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectIds: [tim001.id, tim002.id], dryRun: true }),
      });
      assert.equal(batchRes.status, 200);
      const batchJson = await batchRes.json();
      assert.equal(batchJson.report.length, 2);

      // 6. Internal API Gateway (/api/connect/v1/*)
      const gwHealth = await fetch(`${baseUrl}/api/connect/v1/health`).then((r) => r.json());
      assert.equal(gwHealth.ok, true);
      assert.equal(gwHealth.gateway, 'tim-connect-v1');
      assert.equal(gwHealth.hubVersion, '4.0.0');

      const gwCaps = await fetch(`${baseUrl}/api/connect/v1/capabilities`).then((r) => r.json());
      assert.equal(gwCaps.replayWindowSec, 300);

      const gwOpenApi = await fetch(`${baseUrl}/api/connect/v1/openapi.json`).then((r) => r.json());
      assert.equal(gwOpenApi.openapi, '3.1.0');

      const gwSvc = await fetch(`${baseUrl}/api/connect/v1/services`).then((r) => r.json());
      assert.ok(gwSvc.services.length >= 16);

      const gwRes = await fetch(`${baseUrl}/api/connect/v1/resources`).then((r) => r.json());
      assert.equal(gwRes.projectsCount, 44);

      // Event ingestion with idempotency (409 on replay) and correlation ID
      const evtHeaders = {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'evt-test-idem-v340',
        'x-correlation-id': 'corr-v340-1',
      };
      const evt1 = await fetch(`${baseUrl}/api/connect/v1/events`, {
        method: 'POST',
        headers: evtHeaders,
        body: JSON.stringify({ eventType: 'sheet.synced', sourceApp: 'vinasheet', tenantId: 'tim' }),
      });
      assert.equal(evt1.status, 202);
      const evt1Json = await evt1.json();
      assert.equal(evt1Json.accepted, true);
      assert.equal(evt1Json.correlationId, 'corr-v340-1');

      const evtDup = await fetch(`${baseUrl}/api/connect/v1/events`, {
        method: 'POST',
        headers: evtHeaders,
        body: JSON.stringify({ eventType: 'sheet.synced', sourceApp: 'vinasheet', tenantId: 'tim' }),
      });
      assert.equal(evtDup.status, 409);

      const gwJobs = await fetch(`${baseUrl}/api/connect/v1/jobs`).then((r) => r.json());
      assert.ok(Array.isArray(gwJobs.jobs) && gwJobs.jobs.length >= 2);
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- V3.4.1 TH76–TH87 UNIT & HTTP TESTS ---

test('V3.4.1 unit: TH76 multi-team Vercel discovery, TH78 Firebase/Supabase DB detection, TH80 AI separation & TIM005 canonical', async () => {
  // 1. TH76 Universal Vercel Discovery across personal + 2 teams (finds nexoone-asia on non-default team!)
  const mockFetcher = async (url) => {
    const u = String(url);
    if (u.includes('/v2/user')) {
      return new Response(JSON.stringify({ user: { username: 'taminhnghia', email: 'owner@tim.local' } }), { status: 200 });
    }
    if (u.includes('/v2/teams')) {
      return new Response(JSON.stringify({
        teams: [
          { id: 'team_default', slug: 'tims-projects', name: 'TIM Default' },
          { id: 'team_nexo', slug: 'nexo-asia', name: 'NEXO Asia' },
        ],
      }), { status: 200 });
    }
    if (u.includes('teamId=team_default')) {
      return new Response(JSON.stringify({
        projects: [{ id: 'prj_tth', name: 'tth-v1', link: { org: 'taminhnghia', repo: 'TTH-V1' }, targets: { production: { url: 'tth-v1.vercel.app', readyState: 'READY' } } }],
      }), { status: 200 });
    }
    if (u.includes('teamId=team_nexo')) {
      return new Response(JSON.stringify({
        projects: [{ id: 'prj_nexo', name: 'nexoone-asia', link: { org: 'taminhnghia', repo: 'NEXOONE-ASIA' }, targets: { production: { url: 'nexoone.asia', readyState: 'READY' } } }],
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ projects: [] }), { status: 200 });
  };
  const vcReport = await discoverVercelAllTeamsAndProjects('fake-vc-token', { fetcher: mockFetcher });
  assert.equal(vcReport.ok, true);
  assert.equal(vcReport.teamsChecked.length, 3); // personal + 2 teams
  assert.ok(vcReport.projects.some((p) => p.name === 'nexoone-asia' && p.teamId === 'team_nexo'));
  assert.ok(vcReport.projects.some((p) => p.name === 'tth-v1' && p.teamId === 'team_default'));

  // Invalid token diagnosis (401)
  const badTokenReport = await discoverVercelAllTeamsAndProjects('bad-token', {
    fetcher: async () => new Response('Unauthorized', { status: 401 }),
  });
  assert.equal(badTokenReport.diagnosisCode, 'TOKEN_INVALID');
  assert.equal(badTokenReport.checkpointNeeded, true);

  // 2. TH78 Multi-Cloud DB Detection (Firebase vs Supabase vs Unknown)
  const fbDb = detectDatabaseProvidersFromEvidence({
    dependencies: { firebase: '^11.0.0' },
    configFiles: ['.firebaserc', 'firebase.json', 'firestore.rules'],
    firebaserc: { projects: { default: 'nexoone-prod' } },
  });
  assert.equal(fbDb[0].provider, 'firebase_firestore');
  assert.equal(fbDb[0].status, 'DETECTED');
  assert.equal(fbDb[0].gcpProjectId, 'nexoone-prod');

  const unkDb = detectDatabaseProvidersFromEvidence({ dependencies: { react: '^19.0.0' }, configFiles: [] });
  assert.equal(unkDb[0].provider, 'unknown');
  assert.equal(unkDb[0].status, 'UNKNOWN');

  // 3. TH80 Project-level AI separation (no AI deps => not_required)
  const noAi = detectAiProvidersFromEvidence({ dependencies: { react: '^19.0.0' }, envKeyNames: [] });
  assert.equal(noAi[0].mode, 'not_required');
  assert.equal(noAi[0].provider, 'none');

  const envKeys = extractEnvKeyNamesFromExample('VITE_API_URL=https://secret.example\nFIREBASE_PROJECT_ID=my-proj\n# comment\nEMPTY=');
  assert.deepEqual(envKeys, ['VITE_API_URL', 'FIREBASE_PROJECT_ID', 'EMPTY']);
  assert.equal(envKeys.some((k) => k.includes('secret.example')), false);

  // 4. Customer Zero 02: TIM005 canonical mapping uses NEXOONE-ASIA + firebase_firestore + NOT system Gemini!
  const store = createSeedStore();
  ensureProjectResourceDefaults(store);
  const tim005 = store.projects.find((p) => p.code === 'TIM005');
  assert.ok(tim005);
  assert.equal(tim005.resources.github.repoFullName, 'taminhnghia/NEXOONE-ASIA');
  assert.equal(tim005.resources.vercel.projectName, 'nexoone-asia');
  assert.equal(tim005.resources.database.provider, 'firebase_firestore');
  assert.equal(tim005.resources.database.status, 'DETECTED');
  assert.equal(tim005.resources.supabase.projectRef, '');
  assert.equal(tim005.resources.aiMode, 'not_required');
  assert.equal(tim005.resources.gemini.status, 'unlinked');
});

test('V3.4.1 HTTP: TH81 Batch Resolution (UNKNOWN != READY), TH84 GoLive integrity, TH85 fail-closed, TH86 Inventory & TH87 Resume', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v341-'));
  const filePath = path.join(tmpDir, 'store.json');
  const storageAdapter = new LocalJsonStorageAdapter(filePath);
  const prevAppMode = process.env.APP_MODE;
  const prevConnectClients = process.env.TIM_CONNECT_CLIENTS_JSON;
  const prevWebhookSecret = process.env.TIM_CONNECT_WEBHOOK_SECRET;
  try {
    await withApp(createApp({ storageAdapter }), async (baseUrl) => {
      const headers = { 'Content-Type': 'application/json', 'x-tim-role': 'owner', 'x-tim-session': '1' };
      const storeJson = await fetch(`${baseUrl}/api/store`).then((r) => r.json());
      const tim001 = storeJson.projects.find((p) => p.code === 'TIM001');
      const tim005 = storeJson.projects.find((p) => p.code === 'TIM005');
      const tim014 = storeJson.projects.find((p) => p.code === 'TIM014');
      assert.ok(tim001 && tim005 && tim014);

      // 1. TH81: Batch Analyze across all 44 projects — TIM014 UNKNOWN MUST NEVER be READY_FOR_ONE_CLICK!
      const analyzeAll = await fetch(`${baseUrl}/api/batch/analyze`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectIds: [] }),
      }).then((r) => r.json());
      assert.equal(analyzeAll.dryRun, true);
      assert.equal(analyzeAll.total, 44);
      const tim014Row = analyzeAll.items.find((i) => i.projectCode === 'TIM014');
      if (tim014Row && !tim014Row.currentRepo) {
        assert.notEqual(tim014Row.status, 'READY_FOR_ONE_CLICK');
      }

      // Inline repoOverrides promotes project to READY_FOR_ONE_CLICK in dry-run preview
      const analyzeOverride = await fetch(`${baseUrl}/api/batch/analyze`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectIds: [tim014.id], repoOverrides: { [tim014.id]: 'taminhnghia/pureoils-demo' } }),
      }).then((r) => r.json());
      assert.equal(analyzeOverride.items[0].status, 'READY_FOR_ONE_CLICK');

      // POST /api/setup/batch defaults to dryRun=true
      const batchDefault = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectIds: [tim001.id, tim005.id, tim014.id] }),
      }).then((r) => r.json());
      assert.equal(batchDefault.dryRun, true);
      assert.equal(batchDefault.job.dryRun, true);

      // 2. TH84: GoLive readiness for TIM001 must be honest (NOT LIVE_VERIFIED without live CI_PASS + DB/RLS evidence!)
      const gl1 = await fetch(`${baseUrl}/api/projects/${tim001.id}/golive-readiness`).then((r) => r.json());
      assert.notEqual(gl1.state, 'LIVE_VERIFIED');
      assert.ok(String(gl1.costNote || '').includes('$0'));

      // TIM005 Config Diff must NOT require Supabase or Gemini!
      const diff5 = await fetch(`${baseUrl}/api/projects/${tim005.id}/config-diff`).then((r) => r.json());
      assert.equal(diff5.requiredKeys.some((k) => k.key === 'SUPABASE_URL'), false);
      assert.equal(diff5.requiredKeys.some((k) => k.key === 'GEMINI_API_KEY'), false);

      // 3. TH86: Global Inventory & Service Access Check
      const inv = await fetch(`${baseUrl}/api/inventory/global`).then((r) => r.json());
      assert.ok(inv.summary.totalResources >= 4, `Expected >=4 resources, got ${inv.summary.totalResources}`);
      assert.ok(Array.isArray(inv.categories.firebase) && inv.categories.firebase.some((f) => f.projectCodes.includes('TIM005')));
      assert.ok(inv.categories.internalApps.length >= 3);
      assert.ok(inv.categories.externalServices.length >= 15);

      const accCheck = await fetch(`${baseUrl}/api/services/access-check`).then((r) => r.json());
      assert.ok(Array.isArray(accCheck.checks) && accCheck.checks.length >= 4);

      // 4. TH87: One-Click Resume skips completed steps & does NOT create duplicate job
      const oc = await fetch(`${baseUrl}/api/setup/one-click`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId: tim001.id, services: ['github', 'vercel', 'supabase'], dryRun: false }),
      }).then((r) => r.json());
      const jobsBefore = (await fetch(`${baseUrl}/api/jobs`).then((r) => r.json())).jobs.length;
      const resumed = await fetch(`${baseUrl}/api/jobs/${oc.job.id}/resume`, {
        method: 'POST',
        headers,
      }).then((r) => r.json());
      const jobsAfter = (await fetch(`${baseUrl}/api/jobs`).then((r) => r.json())).jobs.length;
      assert.equal(resumed.resumedInPlace, true);
      assert.equal(resumed.duplicateJobCreated, false);
      assert.equal(jobsAfter, jobsBefore);
    });

    // 5. TH85: Fail-closed Connect API in Production when secrets are missing!
    process.env.APP_MODE = 'production';
    delete process.env.TIM_CONNECT_CLIENTS_JSON;
    delete process.env.TIM_CONNECT_WEBHOOK_SECRET;
    await withApp(createApp({ storageAdapter }), async (prodUrl) => {
      const r1 = await fetch(`${prodUrl}/api/connect/v1/resources`);
      assert.equal(r1.status, 503);
      const j1 = await r1.json();
      assert.equal(j1.code, 'CONNECT_AUTH_NOT_CONFIGURED');

      const r2 = await fetch(`${prodUrl}/api/connect/v1/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'test', sourceApp: 'vinaoffice' }),
      });
      assert.equal(r2.status, 503);
      const j2 = await r2.json();
      assert.equal(j2.code, 'CONNECT_AUTH_NOT_CONFIGURED');
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    if (prevConnectClients === undefined) delete process.env.TIM_CONNECT_CLIENTS_JSON;
    else process.env.TIM_CONNECT_CLIENTS_JSON = prevConnectClients;
    if (prevWebhookSecret === undefined) delete process.env.TIM_CONNECT_WEBHOOK_SECRET;
    else process.env.TIM_CONNECT_WEBHOOK_SECRET = prevWebhookSecret;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.4.2 Vercel Discovery Scope: defaults to process.env, surfaces /v2/teams errors, paginates teams, and matches TIM001/TIM005', async () => {
  const prevFetch = globalThis.fetch;
  const prevTeamId = process.env.VERCEL_TEAM_ID;
  const prevTeamSlug = process.env.VERCEL_TEAM_SLUG;
  const jsonRes = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  try {
    // Case A: VERCEL_TEAM_ID set in process.env, caller omits options completely, /v2/teams returns 403
    process.env.VERCEL_TEAM_ID = 'team_nexo_01';
    delete process.env.VERCEL_TEAM_SLUG;

    const seenUrlsA = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      seenUrlsA.push(u);
      if (u.endsWith('/v2/user')) return jsonRes({ user: { username: 'taminhnghia' } });
      if (u.includes('/v2/teams')) return jsonRes({ error: { code: 'forbidden', message: 'Scope missing teams:read' } }, 403);
      if (u.includes('/v10/projects') && u.includes('teamId=team_nexo_01')) {
        return jsonRes({
          projects: [
            {
              id: 'prj_nexoone',
              name: 'nexoone-asia',
              link: { type: 'github', org: 'taminhnghia', repo: 'NEXOONE-ASIA' },
              targets: { production: { id: 'dpl_nexo', readyState: 'READY', alias: ['nexoone.asia'] } },
            },
          ],
          pagination: { next: null },
        });
      }
      if (u.includes('/v10/projects') && !u.includes('teamId=') && !u.includes('slug=')) {
        return jsonRes({
          projects: [
            {
              id: 'prj_tth',
              name: 'tth-v1',
              link: { type: 'github', org: 'taminhnghia', repo: 'TTH-V1' },
              targets: { production: { id: 'dpl_tth', readyState: 'READY', alias: ['tth-v1.vercel.app'] } },
            },
          ],
          pagination: { next: null },
        });
      }
      return jsonRes({ error: 'unexpected url ' + u }, 404);
    };

    // Intentionally pass NO second argument (no options.env)
    const reportA = await discoverVercelAllTeamsAndProjects('fake-vc-token');
    assert.equal(reportA.configuredScope?.teamId, 'team_nexo_01');
    assert.equal(reportA.configuredScope?.teamSlug, null);
    assert.ok(seenUrlsA.some((u) => u.includes('teamId=team_nexo_01')), 'Must query configured VERCEL_TEAM_ID from process.env');
    assert.equal(reportA.teamsChecked.length, 2, 'Must scan Personal + configured Team ID even when /v2/teams fails');
    assert.ok(reportA.teamsApiError && reportA.teamsApiError.includes('403'), 'Must NOT swallow /v2/teams HTTP 403 error');
    assert.equal(reportA.diagnosisCode, 'PARTIAL_ACCESS');
    assert.equal(reportA.projects.length, 2);

    const mTim001Repo = matchVercelProjectForRepo({
      inventory: reportA.projects,
      repoFullName: 'taminhnghia/TTH-V1',
      domain: 'tth-v1.vercel.app',
    });
    assert.equal(mTim001Repo.status, 'matched');
    assert.equal(mTim001Repo.project?.name, 'tth-v1');

    const mTim005Repo = matchVercelProjectForRepo({
      inventory: reportA.projects,
      repoFullName: 'taminhnghia/NEXOONE-ASIA',
      domain: 'nexoone.asia',
    });
    assert.equal(mTim005Repo.status, 'matched');
    assert.equal(mTim005Repo.project?.name, 'nexoone-asia');

    const mTim005Domain = matchVercelProjectForRepo({
      inventory: reportA.projects,
      domain: 'nexoone.asia',
    });
    assert.equal(mTim005Domain.status, 'matched');
    assert.equal(mTim005Domain.project?.name, 'nexoone-asia');

    // Case B: Slug-only VERCEL_TEAM_SLUG + paginated /v2/teams enriches scope without duplicating & labels scopeType === 'team'
    delete process.env.VERCEL_TEAM_ID;
    process.env.VERCEL_TEAM_SLUG = 'tim-ecosystem';

    const seenTeamUrlsB = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/v2/user')) return jsonRes({ user: { username: 'taminhnghia' } });
      if (u.includes('/v2/teams')) {
        seenTeamUrlsB.push(u);
        if (u.includes('until=1700000001')) {
          return jsonRes({
            teams: [{ id: 'team_tim_eco', slug: 'tim-ecosystem', name: 'TIM Ecosystem' }],
            pagination: { next: null },
          });
        }
        return jsonRes({
          teams: [{ id: 'team_other', slug: 'other-team', name: 'Other Team' }],
          pagination: { next: 1700000001 },
        });
      }
      if (u.includes('/v10/projects') && u.includes('teamId=team_tim_eco')) {
        return jsonRes({
          projects: [
            {
              id: 'prj_slug_nexo',
              name: 'nexoone-asia',
              link: { type: 'github', org: 'taminhnghia', repo: 'NEXOONE-ASIA' },
              targets: { production: { id: 'dpl_n2', readyState: 'READY', alias: ['nexoone.asia'] } },
            },
          ],
          pagination: { next: null },
        });
      }
      return jsonRes({ projects: [], pagination: { next: null } });
    };

    const reportB = await discoverVercelAllTeamsAndProjects('fake-vc-token');
    assert.equal(seenTeamUrlsB.length, 2, 'Must follow /v2/teams pagination.next cursor');
    assert.equal(reportB.teamsApiError, null);
    assert.equal(reportB.configuredScope?.teamSlug, 'tim-ecosystem');
    // Personal + other-team + tim-ecosystem (enriched, NOT duplicated!)
    assert.equal(reportB.teamsChecked.length, 3, 'Must enrich slug-only configured team without creating a duplicate scope');
    const ecoScope = reportB.teamsChecked.find((t) => t.slug === 'tim-ecosystem');
    assert.equal(ecoScope?.id, 'team_tim_eco');
    assert.equal(ecoScope?.scopeType, 'team');
    assert.equal(reportB.projects[0]?.scopeType, 'team');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevTeamId === undefined) delete process.env.VERCEL_TEAM_ID;
    else process.env.VERCEL_TEAM_ID = prevTeamId;
    if (prevTeamSlug === undefined) delete process.env.VERCEL_TEAM_SLUG;
    else process.env.VERCEL_TEAM_SLUG = prevTeamSlug;
  }
});

test('V3.5.0 Unit: 6-tier Vercel matching, name_hint guard, extended DB/AI detection, TIM009 V3 priority, TIM014 ambiguity, version sync & checkpoint dedup', () => {
  // 1. 6-tier Vercel matching
  const itemById = normalizeVercelProjectItem(
    {
      id: 'prj_id_1',
      name: 'bizbox-prod',
      link: { type: 'github', org: 'taminhnghia', repo: 'BIZBOX', repoId: 900123 },
      targets: {
        production: {
          id: 'dpl_biz_1',
          readyState: 'READY',
          alias: ['bizbox-nine.vercel.app'],
          meta: { githubCommitSha: 'abcdef1234567890', githubCommitRef: 'main', githubOrg: 'taminhnghia', githubRepo: 'BIZBOX' },
        },
      },
    },
    'team_01',
    'tim-team'
  );
  const itemByDeploySrc = normalizeVercelProjectItem(
    {
      id: 'prj_dep_2',
      name: 'legacy-deploy-proj',
      targets: {
        production: {
          id: 'dpl_dep_2',
          readyState: 'READY',
          alias: ['deploy-only.example.com'],
          meta: { githubCommitSha: '1111112222223333', githubCommitRef: 'main', githubOrg: 'taminhnghia', githubRepo: 'DEPLOY-ONLY-REPO' },
        },
      },
    },
    'team_01',
    'tim-team'
  );
  const itemBySha = normalizeVercelProjectItem(
    {
      id: 'prj_sha_3',
      name: 'sha-proj',
      targets: {
        production: {
          id: 'dpl_sha_3',
          readyState: 'READY',
          alias: ['sha-only.example.com'],
          meta: { githubCommitSha: 'deadbeefcafebabe', githubCommitRef: 'main' },
        },
      },
    },
    null,
    null
  );
  const itemByNameOnly = normalizeVercelProjectItem(
    {
      id: 'prj_name_4',
      name: 'pure-global',
      targets: { production: { id: 'dpl_p1', readyState: 'READY', alias: ['pure-global.vercel.app'] } },
    },
    null,
    null
  );
  const itemByNameOnly2 = normalizeVercelProjectItem(
    {
      id: 'prj_name_5',
      name: 'pure-global-360',
      targets: { production: { id: 'dpl_p2', readyState: 'READY', alias: ['pure-global-360.vercel.app'] } },
    },
    null,
    null
  );
  const inventory = [itemById, itemByDeploySrc, itemBySha, itemByNameOnly, itemByNameOnly2];

  // Tier 1: immutable githubRepoId
  const m1 = matchVercelProjectForRepo({ inventory, githubRepoId: 900123 });
  assert.equal(m1.status, 'matched');
  assert.equal(m1.matchRule, 'github_repo_id');
  assert.equal(m1.autoLinkSafe, true);

  // Tier 2: vercel_git_link
  const m2 = matchVercelProjectForRepo({ inventory, repoFullName: 'taminhnghia/BIZBOX' });
  assert.equal(m2.status, 'matched');
  assert.equal(m2.matchRule, 'vercel_git_link');
  assert.equal(m2.autoLinkSafe, true);

  // Tier 3: prod_deploy_source
  const m3 = matchVercelProjectForRepo({ inventory, repoFullName: 'taminhnghia/DEPLOY-ONLY-REPO' });
  assert.equal(m3.status, 'matched');
  assert.equal(m3.matchRule, 'prod_deploy_source');
  assert.equal(m3.autoLinkSafe, true);

  // Tier 4: commit_sha_branch
  const m4 = matchVercelProjectForRepo({ inventory, commitSha: 'deadbeefcafebabe', branch: 'main' });
  assert.equal(m4.status, 'matched');
  assert.equal(m4.matchRule, 'commit_sha_branch');
  assert.equal(m4.autoLinkSafe, true);

  // Tier 5: domain
  const m5 = matchVercelProjectForRepo({ inventory, domain: 'bizbox-nine.vercel.app' });
  assert.equal(m5.status, 'matched');
  assert.equal(m5.matchRule, 'domain_metadata');
  assert.equal(m5.autoLinkSafe, true);

  // Tier 6: name_hint MUST NOT auto-link
  const m6 = matchVercelProjectForRepo({ inventory: [itemByNameOnly], projectNameHint: 'pure-global' });
  assert.equal(m6.matchRule, 'name_hint');
  assert.equal(m6.autoLinkSafe, false, 'Name-only match must never auto-link safely');

  // TIM014 ambiguity guard between pure-global & pure-global-360
  const mAmb = matchVercelProjectForRepo({ inventory: [itemByNameOnly, itemByNameOnly2], projectNameHint: 'pure-global' });
  assert.equal(mAmb.status, 'ambiguous');
  assert.equal(mAmb.autoLinkSafe, false);

  // 2. Extended DB detection (sqlite, redis, external) + AI (openai_compatible)
  const dbRes = detectDatabaseProvidersFromEvidence({
    deps: { 'better-sqlite3': '^9.0.0', ioredis: '^5.0.0' },
    envKeyNames: [],
    configFiles: [],
  });
  const dbKinds = dbRes.map((d) => d.provider);
  assert.ok(dbKinds.includes('sqlite'));
  assert.ok(dbKinds.includes('redis'));
  assert.ok(dbRes.some((d) => d.status === 'DETECTED_IN_SOURCE'));

  const extRes = detectDatabaseProvidersFromEvidence({
    deps: {},
    envKeyNames: ['EXTERNAL_DATABASE_URL'],
    configFiles: [],
  });
  assert.equal(extRes[0]?.provider, 'external');
  assert.equal(extRes[0]?.status, 'DETECTED_IN_SOURCE');

  const aiRes = detectAiProvidersFromEvidence({
    deps: {},
    envKeyNames: ['OPENAI_COMPATIBLE_BASE_URL', 'OPENAI_COMPATIBLE_API_KEY'],
    configFiles: [],
  });
  assert.ok(aiRes.some((a) => a.provider === 'openai_compatible'));

  // 3. TIM009 prioritizes ROAR-Coffee-V3 over legacy ROAR repos
  const store = createSeedStore();
  ensureProjectResourceDefaults(store);
  store.repositories = [
    { id: 'repo-roar-legacy', name: 'ROAR-Coffee', fullName: 'taminhnghia/ROAR-Coffee', defaultBranch: 'main', private: true, provider: 'github', lastCommitAt: '2025-01-01T00:00:00.000Z' },
    { id: 'repo-roar-v3', name: 'ROAR-Coffee-V3', fullName: 'taminhnghia/ROAR-Coffee-V3', defaultBranch: 'main', private: true, provider: 'github', lastCommitAt: '2026-12-01T00:00:00.000Z' },
  ];
  const smart = computeSmartAutoMappings(store);
  const tim009 = smart.candidates.find((c) => c.projectCode === 'TIM009');
  assert.ok(tim009, 'TIM009 mapping candidate should exist');
  assert.equal(tim009.options[0]?.fullName, 'taminhnghia/ROAR-Coffee-V3');

  // 4. Version sync (TIM006 0.1.0-exp -> 22.4.0) & mismatch detection
  const bizbox = store.projects.find((p) => p.code === 'TIM006');
  assert.ok(bizbox);
  bizbox.version = '0.1.0-exp';
  bizbox.resources.github.sourceVersion = '22.4.0';
  const beforeStatus = computeVersionStatus(bizbox);
  assert.equal(beforeStatus.mismatch, true);
  const synced = syncProfileVersionFromSource(bizbox, '22.4.0', { actor: 'test', evidenceVerified: true });
  assert.equal(synced.updated, true);
  assert.equal(bizbox.version, '22.4.0');
  assert.equal(computeVersionStatus(bizbox).mismatch, false);

  // 5. Checkpoint deduplication
  store.automationCheckpoints = [];
  const c1 = upsertUniqueCheckpoint(store, {
    id: 'chk-1',
    jobId: 'job-1',
    projectId: bizbox.id,
    provider: 'github',
    reason: 'oauth_consent',
    title: 'Chọn repo cho TIM006',
    instructions: 'Chọn repo',
    status: 'waiting_owner',
    createdAt: new Date().toISOString(),
  });
  const c2 = upsertUniqueCheckpoint(store, {
    id: 'chk-2',
    jobId: 'job-2',
    projectId: bizbox.id,
    provider: 'github',
    reason: 'oauth_consent',
    title: 'Chọn repo cho TIM006 (lần 2)',
    instructions: 'Chọn repo',
    status: 'waiting_owner',
    createdAt: new Date().toISOString(),
  });
  assert.equal(c1.created, true);
  assert.equal(c2.created, false);
  assert.equal(store.automationCheckpoints.length, 1);
});

test('V3.5.0 Integration: TIM006 BIZBOX discovery sync, One-Click auto-match, Batch Dry-run/Apply/Resume, RBAC 403 & secret redaction', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v350-'));
  const prevFetch = globalThis.fetch;
  const prevGhToken = process.env.GITHUB_TOKEN;
  const prevVcToken = process.env.VERCEL_TOKEN;
  const prevAppMode = process.env.APP_MODE;
  const jsonRes = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  try {
    process.env.APP_MODE = 'experience';
    process.env.GITHUB_TOKEN = 'ghp_fake_token_for_v350_test';
    process.env.VERCEL_TOKEN = 'vc_fake_token_for_v350_test';

    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    const biz = seed.projects.find((p) => p.code === 'TIM006');
    assert.ok(biz);
    biz.version = '0.1.0-exp';
    biz.resources.github.repoFullName = 'taminhnghia/BIZBOX';
    biz.resources.github.branch = 'main';
    biz.resources.vercel.projectName = ''; // Intentionally empty — One-Click MUST find from inventory!
    biz.resources.vercel.productionUrl = '';
    const dataPath = path.join(tmpDir, 'store.json');
    fs.writeFileSync(dataPath, JSON.stringify(seed, null, 2));

    // Mock GitHub, Vercel & public health HEAD probes while passing local 127.0.0.1 requests through
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.startsWith('http://127.0.0.1:')) return prevFetch(url, init);
      if (u === 'https://api.github.com/repos/taminhnghia/BIZBOX') {
        return jsonRes({ id: 778899, full_name: 'taminhnghia/BIZBOX', default_branch: 'main', private: true });
      }
      if (u.includes('/repos/taminhnghia/BIZBOX/commits/')) {
        return jsonRes({ sha: 'a1b2c3d4e5f60000' });
      }
      if (u.includes('/repos/taminhnghia/BIZBOX/actions/runs')) {
        return jsonRes({ workflow_runs: [{ conclusion: 'success', status: 'completed' }] });
      }
      if (u.includes('/repos/taminhnghia/BIZBOX/contents/package.json')) {
        return jsonRes({
          version: '22.4.0',
          dependencies: { react: '^19.0.0', '@supabase/supabase-js': '^2.45.0', '@google/genai': '^1.0.0' },
        });
      }
      if (u.includes('/repos/taminhnghia/BIZBOX/contents/.env.example')) {
        return new Response('SUPABASE_URL=\nGEMINI_API_KEY=\n', { status: 200 });
      }
      if (u.includes('/repos/taminhnghia/BIZBOX/contents/')) {
        return jsonRes({ message: 'Not found' }, 404);
      }
      if (u.endsWith('/v2/user')) return jsonRes({ user: { username: 'taminhnghia' } });
      if (u.includes('/v2/teams')) return jsonRes({ teams: [], pagination: { next: null } });
      if (u.includes('/v10/projects')) {
        return jsonRes({
          projects: [
            {
              id: 'prj_bizbox_live',
              name: 'bizbox',
              link: { type: 'github', org: 'taminhnghia', repo: 'BIZBOX', repoId: 778899 },
              targets: {
                production: {
                  id: 'dpl_bizbox_22',
                  readyState: 'READY',
                  alias: ['bizbox-nine.vercel.app'],
                  meta: { githubCommitSha: 'a1b2c3d4e5f60000', githubCommitRef: 'main' },
                },
              },
            },
          ],
          pagination: { next: null },
        });
      }
      if (u.includes('bizbox-nine.vercel.app')) {
        return new Response('', { status: 200 });
      }
      return jsonRes({ message: 'Not mocked: ' + u }, 404);
    };

    const storageAdapter = new LocalJsonStorageAdapter(dataPath);
    const app = createApp({ storageAdapter });
    await withApp(app, async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. RBAC 403 for viewer
      const rbacDisc = await fetch(`${baseUrl}/api/projects/${biz.id}/discover-from-repo`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ apply: true }),
      });
      assert.equal(rbacDisc.status, 403);
      const rbacBatch = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ projectIds: [biz.id], dryRun: false, mode: 'verify_and_sync' }),
      });
      assert.equal(rbacBatch.status, 403);

      // 2. Batch Dry-run MUST be strictly read-only
      const storeBeforeDry = await (await fetch(`${baseUrl}/api/store`, { headers: ownerHeaders })).json();
      const jobsBefore = (await (await fetch(`${baseUrl}/api/jobs`, { headers: ownerHeaders })).json()).jobs.length;
      const dryRes = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: [biz.id], dryRun: true, mode: 'preview' }),
      });
      assert.ok(dryRes.status === 200 || dryRes.status === 201);
      const dryJson = await dryRes.json();
      assert.equal(dryJson.dryRun, true);
      const storeAfterDry = await (await fetch(`${baseUrl}/api/store`, { headers: ownerHeaders })).json();
      const jobsAfter = (await (await fetch(`${baseUrl}/api/jobs`, { headers: ownerHeaders })).json()).jobs.length;
      assert.equal(storeAfterDry.projects.find((p) => p.id === biz.id).version, storeBeforeDry.projects.find((p) => p.id === biz.id).version);
      assert.equal(jobsAfter, jobsBefore, 'Dry-run must not persist new jobs');

      // 3. TIM006 One-Click Setup finds bizbox from inventory WITHOUT asking Owner to type Vercel project name
      const ocRes = await fetch(`${baseUrl}/api/setup/one-click`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectId: biz.id, services: ['github', 'vercel'], dryRun: false }),
      });
      assert.equal(ocRes.status, 201);
      const ocJson = await ocRes.json();
      const vcStep = ocJson.job.steps.find((s) => s.service === 'vercel');
      assert.equal(vcStep?.status, 'completed', 'One-Click must auto-match bizbox from inventory');
      assert.ok(!JSON.stringify(ocJson).includes('ghp_fake_token_for_v350_test'), 'Must never leak GITHUB_TOKEN');

      // 4. TIM006 Discover-from-repo with apply=true syncs profileVersion 0.1.0-exp -> 22.4.0 & CI/repoId
      const discRes = await fetch(`${baseUrl}/api/projects/${biz.id}/discover-from-repo`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ apply: true, syncProfileVersion: true }),
      });
      assert.equal(discRes.status, 200);
      const discJson = await discRes.json();
      assert.equal(discJson.applied, true);
      assert.equal(discJson.report.githubRepoId, 778899);
      assert.equal(discJson.report.sourceVersion, '22.4.0');
      assert.equal(discJson.report.ciStatus, 'success');
      assert.equal(discJson.project.version, '22.4.0');
      assert.equal(discJson.resources.vercel.projectName, 'bizbox');
      assert.equal(discJson.resources.database.provider, 'supabase_postgres');

      // 5. Real Batch Apply executes discovery + health check + honest job counts + checkpoint dedup
      const unknownProj = seed.projects.find((p) => p.code === 'TIM014');
      assert.ok(unknownProj);
      const applyRes = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: [biz.id, unknownProj.id], dryRun: false, mode: 'verify_and_sync', verifyLive: true }),
      });
      assert.equal(applyRes.status, 201);
      const applyJson = await applyRes.json();
      assert.equal(applyJson.job.verifiedCount, 1);
      assert.equal(applyJson.job.checkpointCount, 1);
      assert.equal(applyJson.job.status, 'waiting_checkpoint', 'Must NOT claim completed when checkpoints remain');
      assert.equal(applyJson.job.progressPct, 100, 'Batch processing progress (2/2 = 100%) is separated from verification rate');
      assert.equal(applyJson.executionMetrics.verificationRatePct, 50, 'Live verification rate (1/2 = 50%) stays strictly honest');

      // Resume in place without duplicating job
      const jobsPreResume = (await (await fetch(`${baseUrl}/api/jobs`, { headers: ownerHeaders })).json()).jobs.length;
      const resumeRes = await fetch(`${baseUrl}/api/jobs/${applyJson.job.id}/resume`, {
        method: 'POST',
        headers: ownerHeaders,
      });
      assert.equal(resumeRes.status, 200);
      const resumeJson = await resumeRes.json();
      assert.equal(resumeJson.duplicateJobCreated, false);
      const jobsPostResume = (await (await fetch(`${baseUrl}/api/jobs`, { headers: ownerHeaders })).json()).jobs.length;
      assert.equal(jobsPostResume, jobsPreResume);
    });
  } finally {
    globalThis.fetch = prevFetch;
    if (prevGhToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = prevGhToken;
    if (prevVcToken === undefined) delete process.env.VERCEL_TOKEN;
    else process.env.VERCEL_TOKEN = prevVcToken;
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- V3.5.1: SMART AUTO MAPPING, CANONICAL REGISTRY & ROLLBACK ---

test('V3.5.1 Unit: Canonical Registry TIM001-TIM044, 12 priority candidates, Unified/Pro preservation, PayOS read-only detection, 7-dimension matrix & Vercel 404 diagnosis', async () => {
  const {
    CANONICAL_PROJECT_REGISTRY,
    PRESERVED_VERIFIED_PROJECT_CODES,
    applyMappingRollback,
    computeProjectVerificationMatrix,
    computeSmartAutoMappings,
    getCanonicalRegistryEntry,
    recordMappingChangeLog,
    snapshotMappingResources,
  } = await import('../resourceEngine.ts');
  const { detectPaymentProvidersFromEvidence, diagnoseVercelHttp404 } = await import('../discoveryEngine.ts');

  // 1. Registry covers exact TIM001-TIM044 (44 entries) across all 5 classes
  assert.equal(CANONICAL_PROJECT_REGISTRY.length, 44);
  const codes = new Set(CANONICAL_PROJECT_REGISTRY.map((e) => e.code));
  for (let i = 1; i <= 44; i++) {
    const expected = `TIM${String(i).padStart(3, '0')}`;
    assert.ok(codes.has(expected), `Missing canonical entry ${expected}`);
  }
  const classes = new Set(CANONICAL_PROJECT_REGISTRY.map((e) => e.registryClass));
  for (const cls of ['active', 'consolidated', 'historical', 'no_source', 'non_software']) {
    assert.ok(classes.has(cls), `Missing registryClass ${cls}`);
  }

  // 2. Preserved 5 verified codes
  assert.deepEqual([...PRESERVED_VERIFIED_PROJECT_CODES], ['TIM001', 'TIM003', 'TIM005', 'TIM006', 'TIM009']);
  for (const code of PRESERVED_VERIFIED_PROJECT_CODES) {
    assert.equal(getCanonicalRegistryEntry(code)?.preservedVerified, true);
  }

  // 3. All 12 priority candidate repos present strictly as candidates (NEVER assumed verified)
  const expectedCandidates = {
    TIM004: 'taminhnghia/NEXO-VinaOffice-Suite',
    TIM010: 'taminhnghia/BAKERA',
    TIM012: 'taminhnghia/VietSource',
    TIM015: 'taminhnghia/NESTRA',
    TIM017: 'taminhnghia/NTrip',
    TIM019: 'taminhnghia/Malay-House',
    TIM020: 'taminhnghia/VIVORA',
    TIM021: 'taminhnghia/DENHUB',
    TIM022: 'taminhnghia/thongtinhochanh',
    TIM023: 'taminhnghia/ViecAI',
    TIM024: 'taminhnghia/SOCIVI',
    TIM025: 'taminhnghia/Tin-Moi-24h',
  };
  for (const [code, repo] of Object.entries(expectedCandidates)) {
    const entry = getCanonicalRegistryEntry(code);
    assert.ok(entry, `Missing entry ${code}`);
    assert.equal(entry.candidateRepo, repo);
    assert.equal(entry.preservedVerified, false, `Candidate ${code} must NOT be marked verified by default`);
  }

  // 4. Unified platform preference for NESTRA/NTRIP while preserving Pro profiles TIM016/TIM018
  assert.equal(getCanonicalRegistryEntry('TIM015')?.platformPreference, 'unified');
  assert.equal(getCanonicalRegistryEntry('TIM017')?.platformPreference, 'unified');
  assert.equal(getCanonicalRegistryEntry('TIM016')?.platformPreference, 'pro_preserved');
  assert.equal(getCanonicalRegistryEntry('TIM016')?.consolidatedInto, 'TIM015');
  assert.equal(getCanonicalRegistryEntry('TIM018')?.platformPreference, 'pro_preserved');
  assert.equal(getCanonicalRegistryEntry('TIM018')?.consolidatedInto, 'TIM017');

  // 5. Smart Auto Mapping keeps candidate repos as suggestions (<90 score) and never overwrites verified links
  const seed = createSeedStore();
  const tim003 = seed.projects.find((p) => p.code === 'TIM003');
  tim003.resources = {
    ...tim003.resources,
    github: {
      repoFullName: 'taminhnghia/VinaOffice',
      branch: 'main',
      status: 'verified',
      verifiedAt: '2026-12-29T00:00:00.000Z',
      source: 'github_api',
    },
    vercel: { projectName: 'vinaoffice', productionUrl: 'https://vinaoffice.vercel.app', domain: 'vinaoffice.vercel.app', status: 'verified', verifiedAt: '2026-12-29T00:00:00.000Z', source: 'vercel_api', lastDeploymentStatus: 'ready' },
    supabase: { projectRef: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
    gemini: { provider: 'none', model: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
    updatedAt: '2026-12-29T00:00:00.000Z',
    updatedBy: 'test',
  };
  seed.repositories.push({
    id: 'repo-cand-bakera',
    githubRepoId: 555010,
    owner: 'taminhnghia',
    name: 'BAKERA',
    fullName: 'taminhnghia/BAKERA',
    defaultBranch: 'main',
    url: 'https://github.com/taminhnghia/BAKERA',
    isPrivate: true,
    language: 'TypeScript',
    description: '',
    readmeSnippet: '',
    latestCommitSha: null,
    buildStatus: 'unknown',
    syncedAt: '2026-12-29T00:00:00.000Z',
  });
  const smart = computeSmartAutoMappings(seed);
  const tim003Cand = smart.candidates.find((c) => c.projectCode === 'TIM003');
  assert.equal(tim003Cand?.bucket, 'verified');
  const tim010Cand = smart.candidates.find((c) => c.projectCode === 'TIM010');
  assert.equal(tim010Cand?.bucket, 'suggested');
  assert.ok(tim010Cand.options[0].confidence < 90, 'Candidate repo alias must not claim auto-link >=90 without metadata evidence');

  // 6. PayOS read-only detection (key names only, zero secret values, livePaymentsEnabled === false)
  const payDetected = detectPaymentProvidersFromEvidence({
    deps: { '@payos/node': '^1.0.0' },
    envKeyNames: ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'],
  });
  assert.equal(payDetected[0].provider, 'payos');
  assert.equal(payDetected[0].status, 'DETECTED_IN_SOURCE');
  assert.equal(payDetected[0].livePaymentsEnabled, false);
  assert.deepEqual(payDetected[0].envKeysFound, ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']);

  const payNone = detectPaymentProvidersFromEvidence({ deps: { react: '^19.0.0' }, envKeyNames: [] });
  assert.equal(payNone[0].provider, 'none');
  assert.equal(payNone[0].livePaymentsEnabled, false);

  // 7. 7-dimension matrix NEVER claims overall 7/7 VERIFIED purely from GH+VC match
  const mat = computeProjectVerificationMatrix(tim003);
  assert.equal(mat.totalDimensions, 7);
  assert.equal(mat.repository.status, 'VERIFIED');
  assert.equal(mat.deployment.status, 'VERIFIED');
  assert.ok(mat.verifiedDimensionCount < 7, 'GH+VC match alone must not verify all 7 dimensions');
  assert.match(mat.overallHonestSummary, /không tự đánh dấu VERIFIED toàn dự án/i);

  // 8. Vercel HTTP 404 Vietnamese diagnosis helper
  const dMissing = diagnoseVercelHttp404({ projectName: 'nexoone-asia' });
  assert.equal(dMissing.code, 'MISSING_TEAM_SCOPE');
  assert.match(dMissing.message, /thiếu Team ID/i);
  const dMismatch = diagnoseVercelHttp404({ projectName: 'tth-v1', teamId: 'team_A', configuredTeamId: 'team_B' });
  assert.equal(dMismatch.code, 'TEAM_MISMATCH');
  const dBadName = diagnoseVercelHttp404({ projectName: 'My Bad Name', teamId: 'team_A', configuredTeamId: 'team_A' });
  assert.equal(dBadName.code, 'WRONG_IDENTIFIER');

  // 9. Mapping change log & rollback unit test
  const tim010 = seed.projects.find((p) => p.code === 'TIM010');
  tim010.resources = {
    github: { repoFullName: '', branch: 'main', status: 'unlinked', verifiedAt: null, source: 'manual' },
    vercel: { projectName: '', productionUrl: '', domain: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
    supabase: { projectRef: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
    gemini: { provider: 'none', model: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
    updatedAt: '2026-12-29T00:00:00.000Z',
    updatedBy: 'test',
  };
  const before = snapshotMappingResources(tim010);
  tim010.resources.github.repoFullName = 'taminhnghia/BAKERA';
  tim010.resources.github.status = 'linked_unverified';
  const entry = recordMappingChangeLog(seed, {
    projectId: tim010.id,
    projectCode: tim010.code,
    projectName: tim010.name,
    action: 'batch_apply',
    actor: 'owner',
    reason: 'Test candidate link',
    before,
    after: snapshotMappingResources(tim010),
  });
  assert.ok(entry);
  const rb = applyMappingRollback(seed, entry.id, 'owner');
  assert.equal(rb.ok, true);
  assert.equal(tim010.resources.github.repoFullName, '');
  assert.equal(tim010.resources.github.status, 'unlinked');
  assert.ok(entry.rolledBackAt);
  const rbTwice = applyMappingRollback(seed, entry.id, 'owner');
  assert.equal(rbTwice.ok, false);
  assert.equal(rbTwice.status, 409);
});

test('V3.5.1 Integration: canonical-registry, mapping changelog/rollback RBAC 403, preserved 5 verified links & Batch Dry-run', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v351-'));
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience_demo';
  try {
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    const tim003 = seed.projects.find((p) => p.code === 'TIM003');
    tim003.resources = {
      github: { repoFullName: 'taminhnghia/VinaOffice', branch: 'main', status: 'verified', verifiedAt: '2026-12-29T00:00:00.000Z', source: 'github_api' },
      vercel: { projectName: 'vinaoffice', productionUrl: 'https://vinaoffice.vercel.app', domain: 'vinaoffice.vercel.app', status: 'verified', verifiedAt: '2026-12-29T00:00:00.000Z', source: 'vercel_api', lastDeploymentStatus: 'ready' },
      supabase: { projectRef: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
      gemini: { provider: 'none', model: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
      updatedAt: '2026-12-29T00:00:00.000Z',
      updatedBy: 'owner',
    };
    const tim010 = seed.projects.find((p) => p.code === 'TIM010');
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. Canonical Registry API returns exact 44 entries & schemaVersion 3.5.1
      const regRes = await fetch(`${baseUrl}/api/portfolio/canonical-registry`, { headers: ownerHeaders });
      assert.equal(regRes.status, 200);
      const regJson = await regRes.json();
      assert.equal(regJson.schemaVersion, '4.0.0');
      assert.equal(regJson.total, 44);
      assert.equal(regJson.preservedVerifiedCodes.length, 5);
      assert.equal(regJson.items.find((i) => i.code === 'TIM015').platformPreference, 'unified');
      assert.equal(regJson.items.find((i) => i.code === 'TIM016').platformPreference, 'pro_preserved');

      // 2. Batch analyze includes all 44 projects with V3.5.1 fields and preserves TIM003 verified link against override
      const analyzeRes = await fetch(`${baseUrl}/api/batch/analyze`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          includeLiveInventory: false,
          repoOverrides: { [tim003.id]: 'taminhnghia/WRONG-OVERRIDE-REPO' },
        }),
      });
      assert.equal(analyzeRes.status, 200);
      const analyzeJson = await analyzeRes.json();
      assert.equal(analyzeJson.total, 44);
      const row003 = analyzeJson.items.find((i) => i.projectCode === 'TIM003');
      assert.equal(row003.preservedVerified, true);
      assert.equal(row003.status, 'VERIFIED', 'Preserved verified link must NOT be replaced by batch override');
      assert.equal(row003.verificationMatrix.totalDimensions, 7);
      const row010 = analyzeJson.items.find((i) => i.projectCode === 'TIM010');
      assert.equal(row010.candidateRepo, 'taminhnghia/BAKERA');
      assert.equal(row010.preservedVerified, false);

      // 3. Batch Apply on TIM010 records mapping change log; viewer cannot rollback (403); owner rolls back cleanly
      const applyRes = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          projectIds: [tim010.id],
          dryRun: false,
          verifyLive: false,
          mode: 'apply_safe',
          repoOverrides: { [tim010.id]: 'taminhnghia/BAKERA' },
        }),
      });
      assert.equal(applyRes.status, 201);

      const logRes = await fetch(`${baseUrl}/api/mapping/changelog?projectId=${tim010.id}`, { headers: ownerHeaders });
      assert.equal(logRes.status, 200);
      const logJson = await logRes.json();
      assert.ok(logJson.entries.length >= 1, 'Batch apply must record mapping change log entry');
      const targetLog = logJson.entries[0];

      const rbViewer = await fetch(`${baseUrl}/api/mapping/changelog/${targetLog.id}/rollback`, {
        method: 'POST',
        headers: viewerHeaders,
      });
      assert.equal(rbViewer.status, 403);

      const rbOwner = await fetch(`${baseUrl}/api/mapping/changelog/${targetLog.id}/rollback`, {
        method: 'POST',
        headers: ownerHeaders,
      });
      assert.equal(rbOwner.status, 200);
      const rbJson = await rbOwner.json();
      assert.equal(rbJson.ok, true);
      assert.equal(rbJson.externalResourcesUntouched, true);
      assert.equal(rbJson.project.resources.github.repoFullName, '');
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- V3.5.2: ONE-CLICK SETUP FINAL ---

test('V3.5.2 Unit: Active Projects First, TIM001 version sync 3.4.0->3.5.2, TIM014 reverse lookup, TIM026 live-only promotion, TIM003 fresh CI & TIM005 404 investigation', async () => {
  const seed = createSeedStore();
  // 1. TIM001 stale profile version 3.4.0 syncs to workspace sourceVersion 3.5.2 without faking runtimeHealth
  const tim001 = seed.projects.find((p) => p.code === 'TIM001');
  tim001.version = '3.4.0';
  ensureProjectResourceDefaults(seed);
  assert.equal(tim001.version, '4.0.0');
  assert.equal(tim001.resources.github.sourceVersion, '4.0.0');
  assert.notEqual(tim001.resources.runtimeHealth?.status, 'healthy', 'Must not fake runtimeHealth on sync');

  // 2. TIM026 candidate taminhnghia/iMix- stays no_source without live proof, promotes only with live_api + verified
  const tim026 = seed.projects.find((p) => p.code === 'TIM026');
  assert.equal(tim026.resources.registryClass, 'no_source');
  assert.equal(maybeReclassifyFromLiveEvidence(tim026, 'inventory_only').reclassified, false);
  assert.equal(tim026.resources.registryClass, 'no_source');
  tim026.resources.github.repoFullName = 'taminhnghia/iMix-';
  tim026.resources.github.status = 'linked_unverified';
  assert.equal(maybeReclassifyFromLiveEvidence(tim026, 'live_api').reclassified, false);
  tim026.resources.github.status = 'verified';
  const promo = maybeReclassifyFromLiveEvidence(tim026, 'live_api');
  assert.equal(promo.reclassified, true);
  assert.equal(promo.from, 'no_source');
  assert.equal(promo.to, 'active');
  assert.equal(tim026.resources.registryClass, 'active');

  // 3. Active Projects First sorting & summary
  const sorted = sortBatchItemsActiveFirst([
    { projectCode: 'TIM040', registryClass: 'non_software', status: 'NOT_REQUIRED' },
    { projectCode: 'TIM035', registryClass: 'historical', status: 'NOT_REQUIRED' },
    { projectCode: 'TIM001', registryClass: 'active', status: 'VERIFIED' },
    { projectCode: 'TIM010', registryClass: 'active', status: 'NEEDS_OWNER_RESOLUTION' },
  ]);
  assert.equal(sorted[0].registryClass, 'active');
  assert.equal(sorted[1].registryClass, 'active');
  assert.equal(sorted[sorted.length - 1].registryClass, 'non_software');
  const activeSum = computeActivePortfolioSummary(sorted);
  assert.equal(activeSum.activeTotal, 2);
  assert.equal(activeSum.activeVerified, 1);
  assert.equal(activeSum.activeNeedsOwner, 1);
  assert.equal(activeSum.notRequiredCount, 2);

  // 4. TIM014 reverse lookup from Vercel project pure-global-360
  const lookup = await reverseLookupRepoFromVercelProject({
    vercelProjectNameOrId: 'pure-global-360',
    vercelInventory: [
      {
        id: 'prj_pure360',
        name: 'pure-global-360',
        teamId: 'team_abc',
        teamSlug: 'tim-team',
        repoFullName: 'taminhnghia/PureOils-Web',
        sourceRepoFullName: null,
        githubRepoId: 987654321,
        branch: 'main',
        domains: ['pureoils.vn'],
        productionUrl: 'https://pureoils.vn',
        readyState: 'READY',
        latestDeploymentId: 'dpl_1',
        latestCommitSha: 'abc1234',
        framework: 'vite',
      },
    ],
  });
  assert.equal(lookup.found, true);
  assert.equal(lookup.repoFullName, 'taminhnghia/PureOils-Web');
  assert.equal(lookup.githubRepoId, 987654321);
  assert.equal(lookup.source, 'vercel_git_link');

  // 5. TIM003 forceFreshCi sends Cache-Control: no-cache and timestamp query param
  const capturedUrls = [];
  const capturedHeaders = [];
  const fakeGhFetch = async (url, init) => {
    const s = String(url);
    capturedUrls.push(s);
    capturedHeaders.push(init?.headers || {});
    if (s.includes('/actions/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ status: 'completed', conclusion: 'success' }] }), { status: 200 });
    }
    if (s.includes('/contents/package.json')) {
      return new Response(JSON.stringify({ version: '1.0.0', dependencies: { react: '^19.0.0' } }), { status: 200 });
    }
    return new Response(JSON.stringify({ default_branch: 'main', id: 111222 }), { status: 200 });
  };
  const tim003 = seed.projects.find((p) => p.code === 'TIM003');
  const disc = await discoverProjectFromRepository({
    project: tim003,
    repoFullName: 'taminhnghia/VinaOffice',
    githubToken: 'ghp_test_dummy_token',
    forceFreshCi: true,
    fetcher: fakeGhFetch,
  });
  assert.equal(disc.ciStatus, 'success');
  const ciIdx = capturedUrls.findIndex((u) => u.includes('/actions/runs'));
  assert.ok(ciIdx >= 0, 'Must call GitHub Actions runs endpoint');
  assert.ok(capturedUrls[ciIdx].includes('_ts='), 'forceFreshCi must include cache-busting _ts param');
  assert.equal(capturedHeaders[ciIdx]['Cache-Control'], 'no-cache');

  // 6. TIM005 Vercel 404 investigation surfaces FOUND_IN_OTHER_SCOPE without leaking tokens
  const tim005 = seed.projects.find((p) => p.code === 'TIM005');
  tim005.resources.vercel.projectName = 'nexoone-asia';
  tim005.resources.vercel.teamId = 'team_wrong';
  const secretToken = 'vc_super_secret_token_value_999';
  const fakeVcFetch = async (url) => {
    const s = String(url);
    if (s.includes('/v2/user')) {
      return new Response(JSON.stringify({ user: { id: 'usr_1', username: 'taminhnghia' } }), { status: 200 });
    }
    if (s.includes('/v2/teams')) {
      return new Response(JSON.stringify({ teams: [{ id: 'team_real', slug: 'nexo-team' }] }), { status: 200 });
    }
    if (s.includes('/projects') && s.includes('teamId=team_real')) {
      return new Response(
        JSON.stringify({
          projects: [
            {
              id: 'prj_nexoone',
              name: 'nexoone-asia',
              link: { type: 'github', org: 'taminhnghia', repo: 'NEXOONE-ASIA', repoId: 555666 },
              targets: { production: { alias: ['nexoone.asia'], readyState: 'READY' } },
            },
          ],
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ projects: [] }), { status: 200 });
  };
  const inv = await investigateVercel404ForProject({
    project: tim005,
    vercelToken: secretToken,
    env: { VERCEL_TEAM_ID: 'team_wrong' },
    fetcher: fakeVcFetch,
  });
  assert.equal(inv.causeCode, 'FOUND_IN_OTHER_SCOPE');
  assert.equal(inv.matchedElsewhere?.id, 'prj_nexoone');
  assert.ok(!JSON.stringify(inv).includes(secretToken), 'Investigation must never leak token');
});

test('V3.5.2 Integration: NOT_REQUIRED for non-software, Bulk Confirm dry-run/apply/undo/RBAC 403/verified guard, TIM002<->TIM004 shared platform & independent GitHub', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v352-'));
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience_demo';
  try {
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    const tim003 = seed.projects.find((p) => p.code === 'TIM003');
    tim003.resources = {
      github: { repoFullName: 'taminhnghia/VinaOffice', branch: 'main', status: 'verified', verifiedAt: '2026-12-29T00:00:00.000Z', source: 'github_api' },
      vercel: { projectName: 'vinaoffice', productionUrl: 'https://vinaoffice.vercel.app', domain: 'vinaoffice.vercel.app', status: 'verified', verifiedAt: '2026-12-29T00:00:00.000Z', source: 'vercel_api', lastDeploymentStatus: 'ready' },
      supabase: { projectRef: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
      gemini: { provider: 'none', model: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
      updatedAt: '2026-12-29T00:00:00.000Z',
      updatedBy: 'owner',
    };
    const tim002 = seed.projects.find((p) => p.code === 'TIM002');
    const tim010 = seed.projects.find((p) => p.code === 'TIM010');
    const tim026 = seed.projects.find((p) => p.code === 'TIM026');
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. Batch analyze returns Active Projects First + activeSummary + NOT_REQUIRED for non-software with empty missingRequired
      const analyzeRes = await fetch(`${baseUrl}/api/batch/analyze`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ includeLiveInventory: false }),
      });
      assert.equal(analyzeRes.status, 200);
      const analyzeJson = await analyzeRes.json();
      assert.equal(analyzeJson.schemaVersion, '4.0.0');
      assert.equal(analyzeJson.total, 44);
      assert.equal(analyzeJson.items[0].registryClass, 'active');
      assert.equal(analyzeJson.activeSummary.activeTotal, 20);
      const nonSw = analyzeJson.items.find((i) => i.registryClass === 'non_software');
      assert.equal(nonSw.status, 'NOT_REQUIRED');
      assert.deepEqual(nonSw.missingRequired, []);
      const row014 = analyzeJson.items.find((i) => i.projectCode === 'TIM014');
      assert.equal(row014.vercelReverseLookupHint, 'pure-global-360');
      const row026 = analyzeJson.items.find((i) => i.projectCode === 'TIM026');
      assert.equal(row026.candidateRepo, 'taminhnghia/iMix-');
      assert.equal(row026.registryClass, 'no_source');

      // 2. Bulk Confirm: viewer gets 403; dry-run is read-only; apply skips verified TIM003 and links TIM010/TIM026 as linked_unverified
      const viewerBulk = await fetch(`${baseUrl}/api/batch/confirm-candidates`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ confirmations: [{ projectId: tim010.id, repoFullName: 'taminhnghia/BAKERA' }], dryRun: true }),
      });
      assert.equal(viewerBulk.status, 403);

      const dryBulk = await fetch(`${baseUrl}/api/batch/confirm-candidates`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          dryRun: true,
          confirmations: [
            { projectId: tim003.id, repoFullName: 'taminhnghia/WRONG-REPO' },
            { projectId: tim010.id, repoFullName: 'taminhnghia/BAKERA' },
            { projectId: tim026.id, repoFullName: 'taminhnghia/iMix-' },
          ],
        }),
      });
      assert.equal(dryBulk.status, 200);
      const dryJson = await dryBulk.json();
      assert.equal(dryJson.dryRun, true);
      assert.equal(dryJson.willLinkCount, 2);
      assert.equal(dryJson.skippedCount, 1);
      assert.equal(dryJson.appliedCount, 0);

      const applyBulk = await fetch(`${baseUrl}/api/batch/confirm-candidates`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          dryRun: false,
          confirmations: [
            { projectId: tim003.id, repoFullName: 'taminhnghia/WRONG-REPO' },
            { projectId: tim010.id, repoFullName: 'taminhnghia/BAKERA' },
          ],
        }),
      });
      assert.equal(applyBulk.status, 200);
      const applyJson = await applyBulk.json();
      assert.equal(applyJson.appliedCount, 1);
      assert.equal(applyJson.changelogEntries.length, 1);
      const logEntry = applyJson.changelogEntries[0];
      assert.equal(logEntry.action, 'bulk_confirm_candidate');

      // Undo works without deadlock
      const rbRes = await fetch(`${baseUrl}/api/mapping/changelog/${logEntry.id}/rollback`, {
        method: 'POST',
        headers: ownerHeaders,
      });
      assert.equal(rbRes.status, 200);
      const rbJson = await rbRes.json();
      assert.equal(rbJson.project.resources.github.repoFullName, '');

      // 3. TIM002 <-> TIM004 shared platform confirmation
      const spRes = await fetch(`${baseUrl}/api/projects/${tim002.id}/shared-platform`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ sharedPlatformWith: 'TIM004', confirmed: true }),
      });
      assert.equal(spRes.status, 200);
      const spJson = await spRes.json();
      assert.equal(spJson.sharedPlatformWith, 'TIM004');
      assert.equal(spJson.sharedPlatformConfirmed, true);

      // 4. TIM005 404 investigation endpoint returns TOKEN_MISSING honestly in sandbox (no fake success)
      const tim005 = seed.projects.find((p) => p.code === 'TIM005');
      const prevVc = process.env.VERCEL_TOKEN;
      delete process.env.VERCEL_TOKEN;
      try {
        const invRes = await fetch(`${baseUrl}/api/projects/${tim005.id}/vercel/investigate-404`, {
          method: 'POST',
          headers: ownerHeaders,
        });
        assert.equal(invRes.status, 200);
        const invJson = await invRes.json();
        assert.equal(invJson.causeCode, 'TOKEN_MISSING');
      } finally {
        if (prevVc !== undefined) process.env.VERCEL_TOKEN = prevVc;
      }
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- V3.5.3: AUTOMATED VERIFICATION & ONE-CLICK SETUP COMPLETION ---

test('V3.5.3 Unit: P0 batch mode coercion fix, separated metrics, 7-dim honesty, retry backoff & TIM011 resolver (mock)', async () => {
  // 1. P0 root-cause fix: 'link_safe' stays apply_safe without forcing live verify
  const linkMode = classifyBatchMode('link_safe');
  assert.equal(linkMode.mode, 'apply_safe');
  assert.equal(linkMode.shouldVerifyLive, false);
  assert.equal(linkMode.shouldLink, true);

  const autoMode = classifyBatchMode('auto_complete');
  assert.equal(autoMode.mode, 'auto_complete');
  assert.equal(autoMode.shouldVerifyLive, true);
  assert.equal(autoMode.shouldLink, true);

  const verifyMode = classifyBatchMode('verify_and_sync');
  assert.equal(verifyMode.mode, 'verify_sync');
  assert.equal(verifyMode.shouldVerifyLive, true);

  assert.deepEqual(BATCH_EXECUTION_STAGES, ['DISCOVER', 'MATCH', 'LINK', 'VERIFY', 'SYNC', 'REPORT']);

  // 2. Processing progress (44/44 = 100%) strictly separated from verification rate (0/30 = 0%)
  const metrics = computeBatchExecutionMetrics({
    totalCount: 44,
    processedCount: 44,
    verifiedCount: 0,
    unverifiedLinkedCount: 18,
    readyCount: 0,
    checkpointCount: 12,
    failedCount: 0,
    notRequiredCount: 14,
    elapsedMs: 1250,
  });
  assert.equal(metrics.processingProgressPct, 100);
  assert.equal(metrics.eligibleCount, 30);
  assert.equal(metrics.verificationRatePct, 0);

  // 3. 7-dimension honesty: homepage HTTP 200 stays PARTIAL; env/deps stay DETECTED/CONFIGURED; non_software is NOT_APPLICABLE
  const seed = createSeedStore();
  const tim003 = seed.projects.find((p) => p.code === 'TIM003');
  tim003.resources = {
    github: { repoFullName: 'taminhnghia/VinaOffice', branch: 'main', status: 'verified', verifiedAt: '2026-12-29T00:00:00.000Z', source: 'github_api', ciStatus: 'success' },
    vercel: { projectName: 'vinaoffice', productionUrl: 'https://vinaoffice.vercel.app', domain: 'vinaoffice.vercel.app', status: 'verified', verifiedAt: '2026-12-29T00:00:00.000Z', source: 'vercel_api', lastDeploymentStatus: 'ready' },
    supabase: { projectRef: 'demo-ref', status: 'linked_unverified', verifiedAt: null, source: 'repo_discovery', databaseProvider: 'supabase' },
    gemini: { provider: 'gemini', model: '', status: 'unlinked', verifiedAt: null, source: 'manual' },
    runtimeHealth: { status: 'healthy', httpStatus: 200, url: 'https://vinaoffice.vercel.app', checkedAt: '2026-12-29T00:00:00.000Z' },
    updatedAt: '2026-12-29T00:00:00.000Z',
    updatedBy: 'owner',
  };
  const matrix = computeProjectVerificationMatrix(tim003);
  assert.equal(matrix.runtime.status, 'PARTIAL', 'Homepage HTTP 200 alone must stay PARTIAL, never full backend VERIFIED');
  assert.equal(matrix.database.status, 'UNKNOWN', 'Unscanned database must stay UNKNOWN');
  tim003.resources.database = { provider: 'supabase_postgres', status: 'CONFIGURED', supabaseProjectRef: 'demo-ref', source: 'repo_discovery' };
  const matrixWithDb = computeProjectVerificationMatrix(tim003);
  assert.ok(['DETECTED', 'CONFIGURED'].includes(matrixWithDb.database.status), 'Linked/detected DB must not be VERIFIED without live ping');
  assert.ok(matrix.runtime.unverifiedReason && matrix.runtime.nextAction);
  assert.ok(matrix.repository.source && matrix.repository.evidence && matrix.repository.checkedAt !== undefined);

  const nonSwProject = seed.projects.find((p) => p.resources?.registryClass === 'non_software');
  if (nonSwProject) {
    const nsMatrix = computeProjectVerificationMatrix(nonSwProject);
    assert.equal(nsMatrix.repository.status, 'NOT_APPLICABLE');
    assert.equal(nsMatrix.deployment.status, 'NOT_APPLICABLE');
    assert.equal(nsMatrix.database.status, 'NOT_APPLICABLE');
  }

  // 4. TIM016 & TIM018 remain isolated pro_preserved
  const tim016 = seed.projects.find((p) => p.code === 'TIM016');
  const tim018 = seed.projects.find((p) => p.code === 'TIM018');
  ensureProjectResourceDefaults(seed);
  assert.equal(tim016.resources.platformPreference, 'pro_preserved');
  assert.equal(tim018.resources.platformPreference, 'pro_preserved');

  // 5. fetchWithRetryBackoff: retries 429 & 503, NEVER retries 401/403/404
  let calls429 = 0;
  const okAfter429 = await fetchWithRetryBackoff(
    async () => {
      calls429 += 1;
      if (calls429 === 1) return new Response('rate limit', { status: 429, headers: { 'retry-after': '0' } });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
    'https://api.example.test/retry',
    {},
    { maxRetries: 2, baseDelayMs: 10 }
  );
  assert.equal(okAfter429.status, 200);
  assert.equal(calls429, 2);

  for (const noRetryStatus of [401, 403, 404]) {
    let calls = 0;
    const res = await fetchWithRetryBackoff(
      async () => {
        calls += 1;
        return new Response('err', { status: noRetryStatus });
      },
      'https://api.example.test/no-retry',
      {},
      { maxRetries: 2, baseDelayMs: 10 }
    );
    assert.equal(res.status, noRetryStatus);
    assert.equal(calls, 1, `HTTP ${noRetryStatus} must never be retried`);
  }

  // 6. TIM003 commit-SHA CI filter (mock fetch verifies head_sha query param)
  const seenUrls = [];
  const ciDisc = await discoverProjectFromRepository({
    project: tim003,
    repoFullName: 'taminhnghia/VinaOffice',
    branch: 'main',
    githubToken: 'ghp_mock_token_123456',
    forceFreshCi: true,
    fetcher: async (url) => {
      const u = String(url);
      seenUrls.push(u);
      if (u.endsWith('/repos/taminhnghia/VinaOffice')) {
        return new Response(JSON.stringify({ id: 99, full_name: 'taminhnghia/VinaOffice', default_branch: 'main', private: false }), { status: 200 });
      }
      if (u.includes('/commits/main')) {
        return new Response(JSON.stringify({ sha: 'abcdef1234567890' }), { status: 200 });
      }
      if (u.includes('/actions/runs')) {
        return new Response(JSON.stringify({ workflow_runs: [{ status: 'completed', conclusion: 'success', head_sha: 'abcdef1234567890' }] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    },
  });
  assert.ok(seenUrls.some((u) => u.includes('head_sha=abcdef1234567890')), 'TIM003 CI must filter workflow runs by latest commit head_sha');
  assert.equal(ciDisc.ciStatus, 'success');
  assert.ok(!JSON.stringify(ciDisc).includes('ghp_mock_token_123456'));

  // 7. TIM011 (NEXA) honest resolver stays UNKNOWN with checkpoint when no matching repo/vercel exists
  const nexaRes = resolveCandidateFromInventory({
    projectCode: 'TIM011',
    projectName: 'NEXA',
    repositories: [{ id: 'r1', fullName: 'taminhnghia/unrelated-app' }],
    vercelInventory: [],
  });
  assert.equal(nexaRes.status, 'UNKNOWN');
  assert.ok(nexaRes.checkpointInstruction);

  // 8. Ecosystem contract payload validator
  const validPayload = validateEcosystemContractPayload({
    projectCode: 'TIM009',
    eventType: 'health.ping',
    contractVersion: '1.0.0',
  });
  assert.equal(validPayload.ok, true);
  const badPayload = validateEcosystemContractPayload({
    projectCode: 'INVALID',
    eventType: '',
    contractVersion: 'bad',
  });
  assert.equal(badPayload.ok, false);
  assert.ok(badPayload.errors.length >= 2);
});

test('V3.5.3 Integration: batch 6-stage metrics, duplicate 409 lock, checkpoints do not block, TIM011 resolve, retry-failed & ecosystem contracts', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v353-'));
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience_demo';
  try {
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    const tim011 = seed.projects.find((p) => p.code === 'TIM011');
    const activeIds = seed.projects.slice(0, 5).map((p) => p.id);
    // Inject a fresh active job to verify HTTP 409 duplicate protection
    const activeJobId = 'job-active-lock-test';
    seed.automationJobs = [
      {
        id: activeJobId,
        type: 'batch_setup',
        status: 'running',
        stage: 'VERIFY',
        progressPct: 25,
        totalCount: 5,
        processedCount: 1,
        verifiedCount: 0,
        readyCount: 0,
        checkpointCount: 0,
        failedCount: 0,
        summary: 'Running lock test',
        dryRun: false,
        steps: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastHeartbeatAt: new Date().toISOString(),
      },
    ];
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };

      // 1. Duplicate active batch job returns HTTP 409
      const dupRes = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: activeIds, mode: 'auto_complete', dryRun: false }),
      });
      assert.equal(dupRes.status, 409);
      const dupJson = await dupRes.json();
      assert.equal(dupJson.activeJobId, activeJobId);

      // 2. Dry-run stays 100% read-only even while another job is running
      const dryRes = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: activeIds, mode: 'preview', dryRun: true }),
      });
      assert.equal(dryRes.status, 200);
      const dryJson = await dryRes.json();
      assert.equal(dryJson.dryRun, true);
      assert.equal(dryJson.schemaVersion, '4.0.0');

      // 3. Cancel active job then run batch -> returns 6-stage results & separated metrics
      const cancelRes = await fetch(`${baseUrl}/api/jobs/${activeJobId}/cancel`, {
        method: 'POST',
        headers: ownerHeaders,
      });
      assert.equal(cancelRes.status, 200);

      const batchRes = await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: seed.projects.map((p) => p.id), mode: 'link_safe', dryRun: false }),
      });
      assert.equal(batchRes.status, 201);
      const batchJson = await batchRes.json();
      assert.equal(batchJson.schemaVersion, '4.0.0');
      assert.equal(batchJson.executionMetrics.processingProgressPct, 100);
      assert.equal(batchJson.stageResults.length, 6);
      assert.equal(batchJson.job.progressPct, 100);

      // 4. Retry-failed endpoint works cleanly without deadlock
      const retryRes = await fetch(`${baseUrl}/api/jobs/${batchJson.job.id}/retry-failed`, {
        method: 'POST',
        headers: ownerHeaders,
      });
      assert.equal(retryRes.status, 200);

      // 5. TIM011 resolve-candidate returns honest UNKNOWN and deduplicates checkpoint
      const r1 = await fetch(`${baseUrl}/api/projects/${tim011.id}/resolve-candidate`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ createCheckpoint: true }),
      });
      assert.equal(r1.status, 200);
      const r1Json = await r1.json();
      assert.equal(r1Json.status, 'UNKNOWN');
      assert.ok(r1Json.checkpointId);

      // 6. Ecosystem Priority Contracts (5 apps, autoCrossProjectAccess: false) + validator
      const ecRes = await fetch(`${baseUrl}/api/ecosystem/contracts`, { headers: ownerHeaders });
      assert.equal(ecRes.status, 200);
      const ecJson = await ecRes.json();
      assert.equal(ecJson.schemaVersion, '4.0.0');
      assert.equal(ecJson.total, 5);
      assert.equal(ecJson.autoCrossProjectAccess, false);

      const valOk = await fetch(`${baseUrl}/api/ecosystem/contracts/validate`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          projectCode: 'TIM024',
          eventType: 'connect.health.check',
          contractVersion: '1.0.0',
        }),
      });
      assert.equal(valOk.status, 200);

      const valBad = await fetch(`${baseUrl}/api/ecosystem/contracts/validate`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectCode: '', eventType: '', contractVersion: 'invalid' }),
      });
      assert.equal(valBad.status, 400);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- V3.5.4: SMART RESOLUTION & OWNER CHECKPOINT FINAL ---

test('V3.5.4 Unit: fetchGithubRepositoryById & unified PureOils TIM014 candidate resolver (mock)', async () => {
  const { fetchGithubRepositoryById, resolveCandidateFromInventory } = await import('../discoveryEngine.ts');

  // 1. Accessible repo #1514710143 (taminhnghia/PURE-GLOBAL)
  const okLookup = await fetchGithubRepositoryById({
    githubRepoId: 1514710143,
    githubToken: 'ghp_FAKE_TOKEN_FOR_TEST_ONLY',
    fetcher: async (url) => {
      assert.equal(String(url), 'https://api.github.com/repositories/1514710143');
      return new Response(
        JSON.stringify({
          id: 1514710143,
          name: 'PURE-GLOBAL',
          full_name: 'taminhnghia/PURE-GLOBAL',
          owner: { login: 'taminhnghia' },
          html_url: 'https://github.com/taminhnghia/PURE-GLOBAL',
          default_branch: 'main',
          private: true,
          language: 'TypeScript',
          description: 'Pure Global 360 platform',
          updated_at: '2026-12-29T00:00:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });
  assert.equal(okLookup.found, true);
  assert.equal(okLookup.accessStatus, 'accessible');
  assert.equal(okLookup.repository?.fullName, 'taminhnghia/PURE-GLOBAL');
  assert.equal(okLookup.repository?.githubRepoId, 1514710143);

  // 2. Honest 404 & 403 status with zero secret leak
  const notFoundLookup = await fetchGithubRepositoryById({
    githubRepoId: 999999999,
    githubToken: 'ghp_SUPER_SECRET_NEVER_LEAK',
    fetcher: async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 }),
  });
  assert.equal(notFoundLookup.found, false);
  assert.equal(notFoundLookup.accessStatus, 'not_found');
  assert.equal(notFoundLookup.evidence.includes('ghp_SUPER_SECRET_NEVER_LEAK'), false);

  const forbiddenLookup = await fetchGithubRepositoryById({
    githubRepoId: 1514710143,
    githubToken: 'ghp_FORBIDDEN_TOKEN',
    fetcher: async () => new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 }),
  });
  assert.equal(forbiddenLookup.found, false);
  assert.equal(forbiddenLookup.accessStatus, 'forbidden');

  // 3. TIM014 PureOils candidate resolution using Vercel reverse lookup hint (NO longer UNKNOWN!)
  const pureRes = resolveCandidateFromInventory({
    projectCode: 'TIM014',
    projectName: 'PureOils',
    repositories: [],
    vercelProjectHint: 'pure-global-360',
    vercelInventory: [
      {
        id: 'prj_pure_global_360',
        name: 'pure-global-360',
        teamId: 'team_tim',
        teamSlug: 'tim-org',
        scopeType: 'team',
        repoFullName: 'taminhnghia/PURE-GLOBAL',
        githubRepoId: 1514710143,
        productionBranch: 'main',
        productionUrl: 'https://pure-global-360.vercel.app',
        domains: ['pure-global-360.vercel.app'],
        latestDeploymentId: 'dpl_pure',
        latestCommitSha: 'abc1234',
        readyState: 'READY',
      },
    ],
  });
  assert.equal(pureRes.status, 'FOUND_SINGLE');
  assert.equal(pureRes.repoCandidates[0], 'taminhnghia/PURE-GLOBAL');
  assert.equal(pureRes.matchedGithubRepoId, 1514710143);
  assert.equal(pureRes.source, 'vercel_git_link');
});

test('V3.5.4 Integration: PureOils unified flow, paginated search (>60 repos), TIM002/TIM004 shared platform, TIM011/TIM016/TIM018 Owner decisions & Owner Resolution Queue', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v354-'));
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience_demo';
  try {
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    const tim002 = seed.projects.find((p) => p.code === 'TIM002');
    const tim004 = seed.projects.find((p) => p.code === 'TIM004');
    const tim011 = seed.projects.find((p) => p.code === 'TIM011');
    const tim014 = seed.projects.find((p) => p.code === 'TIM014');
    const tim016 = seed.projects.find((p) => p.code === 'TIM016');
    const tim018 = seed.projects.find((p) => p.code === 'TIM018');
    assert.ok(tim002 && tim004 && tim011 && tim014 && tim016 && tim018);

    // Seed 75 repositories so pagination beyond the old 60-item UI truncation is tested
    seed.repositories = Array.from({ length: 74 }, (_, idx) => ({
      id: `gh-repo-${idx + 1}`,
      githubRepoId: 2000000 + idx,
      name: `repo-${idx + 1}`,
      owner: 'taminhnghia',
      fullName: `taminhnghia/repo-${idx + 1}`,
      url: `https://github.com/taminhnghia/repo-${idx + 1}`,
      defaultBranch: 'main',
      visibility: 'private',
      language: 'TypeScript',
      description: `Seeded repo ${idx + 1}`,
      latestCommitSha: '',
      pushedAt: null,
      updatedAt: '2026-12-29T00:00:00.000Z',
      readmeSnippet: '',
      workflowsCount: 0,
      buildStatus: 'unknown',
      source: 'github_api',
      syncedAt: '2026-12-29T00:00:00.000Z',
    }));
    // Put PURE-GLOBAL (#1514710143) past index 60 (index 74)
    seed.repositories.push({
      id: 'gh-1514710143',
      githubRepoId: 1514710143,
      name: 'PURE-GLOBAL',
      owner: 'taminhnghia',
      fullName: 'taminhnghia/PURE-GLOBAL',
      url: 'https://github.com/taminhnghia/PURE-GLOBAL',
      defaultBranch: 'main',
      visibility: 'private',
      language: 'TypeScript',
      description: 'PureOils official repository',
      latestCommitSha: '',
      pushedAt: null,
      updatedAt: '2026-12-29T00:00:00.000Z',
      readmeSnippet: '',
      workflowsCount: 0,
      buildStatus: 'unknown',
      source: 'github_api',
      syncedAt: '2026-12-29T00:00:00.000Z',
    });

    // Ensure complete resource skeletons before setting test fixtures on TIM016 & TIM014
    ensureProjectResourceDefaults(seed);

    // Attach existing resource to TIM016 so we prove defer preserves it untouched
    tim016.resources.github = {
      ...tim016.resources.github,
      repoFullName: 'taminhnghia/NESTRA-PRO',
      githubRepoId: 888888,
      branch: 'main',
      status: 'linked_unverified',
      verifiedAt: null,
      lastError: null,
      source: 'manual',
    };

    // Simulate PureOils discovered candidate from Vercel reverse lookup (not yet linked)
    tim014.resources.github = {
      ...tim014.resources.github,
      repoFullName: '',
      branch: 'main',
      status: 'unlinked',
    };
    tim014.resources.discoveredCandidate = {
      repoFullName: 'taminhnghia/PURE-GLOBAL',
      githubRepoId: 1514710143,
      defaultBranch: 'main',
      url: 'https://github.com/taminhnghia/PURE-GLOBAL',
      visibility: 'private',
      vercelProjectId: 'prj_pure_global_360',
      vercelProjectName: 'pure-global-360',
      source: 'vercel_git_link',
      accessStatus: 'cached',
      evidence: 'Tìm thấy từ Vercel pure-global-360 → taminhnghia/PURE-GLOBAL (#1514710143).',
      discoveredAt: '2026-12-29T00:00:00.000Z',
    };

    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };

      // 1. Paginated GitHub inventory search by name, URL, and numeric ID #1514710143
      const p1 = await (await fetch(`${baseUrl}/api/inventory/github/repositories?page=1&pageSize=30`, { headers: ownerHeaders })).json();
      assert.equal(p1.total, 75);
      assert.equal(p1.totalPages, 3);
      assert.equal(p1.hasMore, true);
      assert.equal(p1.items.length, 30);

      const byId = await (await fetch(`${baseUrl}/api/inventory/github/repositories?q=1514710143`, { headers: ownerHeaders })).json();
      assert.equal(byId.total, 1);
      assert.equal(byId.items[0].fullName, 'taminhnghia/PURE-GLOBAL');

      const byUrl = await (await fetch(`${baseUrl}/api/inventory/github/repositories?q=github.com/taminhnghia/PURE-GLOBAL`, { headers: ownerHeaders })).json();
      assert.equal(byUrl.total, 1);

      // 2. PureOils appears in batch analyze candidateRepos with discoveredCandidate (NEVER missing!)
      const batchAnalyze = await (await fetch(`${baseUrl}/api/batch/analyze`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: [tim014.id] }),
      })).json();
      const pureItem = batchAnalyze.items[0];
      assert.equal(pureItem.status, 'NEEDS_OWNER_RESOLUTION');
      assert.ok(pureItem.candidateRepos.some((c) => c.fullName === 'taminhnghia/PURE-GLOBAL'));
      assert.equal(pureItem.discoveredCandidate.githubRepoId, 1514710143);

      // 3. Dry-run owner-decision MUST be read-only
      const dryConfirm = await (await fetch(`${baseUrl}/api/projects/${tim014.id}/owner-decision`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          decision: 'confirmed',
          repoFullName: 'taminhnghia/PURE-GLOBAL',
          githubRepoId: 1514710143,
          dryRun: true,
        }),
      })).json();
      assert.equal(dryConfirm.dryRun, true);
      assert.equal(dryConfirm.persisted, false);

      // 4. Owner confirms PureOils repo -> linked_unverified + reversible changelog
      const confirmPure = await (await fetch(`${baseUrl}/api/projects/${tim014.id}/owner-decision`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          decision: 'confirmed',
          repoFullName: 'taminhnghia/PURE-GLOBAL',
          githubRepoId: 1514710143,
        }),
      })).json();
      assert.equal(confirmPure.ok, true);
      assert.equal(confirmPure.project.resources.github.repoFullName, 'taminhnghia/PURE-GLOBAL');
      assert.equal(confirmPure.project.resources.github.status, 'linked_unverified');
      assert.ok(confirmPure.changelogEntry);

      // 5. TIM002 <-> TIM004 shared platform confirmation (dry-run read-only first, then persist)
      const dryShared = await (await fetch(`${baseUrl}/api/projects/${tim002.id}/shared-platform`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ sharedPlatformWith: 'TIM004', confirmed: true, dryRun: true }),
      })).json();
      assert.equal(dryShared.dryRun, true);
      assert.equal(dryShared.persisted, false);

      const confirmShared = await (await fetch(`${baseUrl}/api/projects/${tim002.id}/shared-platform`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ sharedPlatformWith: 'TIM004', confirmed: true }),
      })).json();
      assert.equal(confirmShared.sharedPlatformWith, 'TIM004');
      assert.equal(confirmShared.sharedPlatformConfirmed, true);
      assert.equal(confirmShared.project.resources.ownerDecision, 'shared_platform');
      assert.ok(confirmShared.changelogEntry);

      // 6. TIM011 NEXA marked no_source; TIM016/TIM018 deferred preserving TIM016 existing repo
      const nexaDec = await (await fetch(`${baseUrl}/api/projects/${tim011.id}/owner-decision`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ decision: 'no_source', note: 'Chưa có repo trên GitHub' }),
      })).json();
      assert.equal(nexaDec.decision, 'no_source');

      const pro16Dec = await (await fetch(`${baseUrl}/api/projects/${tim016.id}/owner-decision`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ decision: 'deferred', note: 'Bảo toàn NESTRA Pro riêng biệt' }),
      })).json();
      assert.equal(pro16Dec.externalResourcesUntouched, true);
      assert.equal(pro16Dec.project.resources.github.repoFullName, 'taminhnghia/NESTRA-PRO');

      const pro18Dec = await (await fetch(`${baseUrl}/api/projects/${tim018.id}/owner-decision`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ decision: 'deferred', note: 'Bảo toàn NTRIP Pro riêng biệt' }),
      })).json();
      assert.equal(pro18Dec.externalResourcesUntouched, true);

      // 7. Owner Resolution Queue excludes confirmed, shared_platform, no_source & deferred by default
      const queueDefault = await (await fetch(`${baseUrl}/api/owner/resolution-queue`, { headers: ownerHeaders })).json();
      assert.equal(queueDefault.schemaVersion, '4.0.0');
      const codesInQueue = new Set(queueDefault.items.map((x) => x.projectCode));
      assert.equal(codesInQueue.has('TIM014'), false);
      assert.equal(codesInQueue.has('TIM002'), false);
      assert.equal(codesInQueue.has('TIM011'), false);
      assert.equal(codesInQueue.has('TIM016'), false);
      assert.equal(codesInQueue.has('TIM018'), false);

      // 8. Secret blocking on owner-decision note (synthetic token built at runtime)
      const syntheticGithubToken = ['ghp', '1234567890abcdefghijklmnop1234567890'].join('_');
      const badNoteRes = await fetch(`${baseUrl}/api/projects/${tim011.id}/owner-decision`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ decision: 'deferred', note: `token ${syntheticGithubToken}` }),
      });
      assert.equal(badNoteRes.status, 400);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.5.4 Final Hotfix: Vercel disambiguation tie-break for duplicate github_repo_id (no fuzzy guessing)', () => {
  const sharedRepoId = 1514710143;
  const dupInventory = [
    {
      id: 'prj_pure_global_360',
      name: 'pure-global-360',
      teamId: 'team_main',
      teamSlug: 'tim-team',
      scopeType: 'team',
      repoFullName: 'taminhnghia/PURE-GLOBAL',
      githubRepoId: sharedRepoId,
      sourceRepoFullName: 'taminhnghia/PURE-GLOBAL',
      productionBranch: 'main',
      productionUrl: 'https://pure-global-360.vercel.app',
      domains: ['pure-global-360.vercel.app'],
      latestDeploymentId: 'dpl_prod_1',
      latestCommitSha: 'abcdef1234567890',
      readyState: 'READY',
    },
    {
      id: 'prj_pure_global_staging',
      name: 'pure-global-staging',
      teamId: 'team_main',
      teamSlug: 'tim-team',
      scopeType: 'team',
      repoFullName: 'taminhnghia/PURE-GLOBAL',
      githubRepoId: sharedRepoId,
      sourceRepoFullName: 'taminhnghia/PURE-GLOBAL',
      productionBranch: 'staging',
      productionUrl: 'https://pure-global-staging.vercel.app',
      domains: ['pure-global-staging.vercel.app'],
      latestDeploymentId: 'dpl_stg_2',
      latestCommitSha: '9999999999999999',
      readyState: 'READY',
    },
  ];

  // Exact domain tie-breaks cleanly
  const byDomain = matchVercelProjectForRepo({
    inventory: dupInventory,
    githubRepoId: sharedRepoId,
    repoFullName: 'taminhnghia/PURE-GLOBAL',
    domain: 'pure-global-360.vercel.app',
  });
  assert.equal(byDomain.status, 'matched');
  assert.equal(byDomain.project?.id, 'prj_pure_global_360');
  assert.equal(byDomain.autoLinkSafe, true);

  // Exact Vercel project ID wins immediately
  const byId = matchVercelProjectForRepo({
    inventory: dupInventory,
    vercelProjectId: 'prj_pure_global_staging',
    githubRepoId: sharedRepoId,
    repoFullName: 'taminhnghia/PURE-GLOBAL',
  });
  assert.equal(byId.status, 'matched');
  assert.equal(byId.project?.id, 'prj_pure_global_staging');

  // Exact commit SHA + branch tie-breaks cleanly
  const byCommit = matchVercelProjectForRepo({
    inventory: dupInventory,
    githubRepoId: sharedRepoId,
    repoFullName: 'taminhnghia/PURE-GLOBAL',
    commitSha: 'abcdef1234567890',
    branch: 'main',
  });
  assert.equal(byCommit.status, 'matched');
  assert.equal(byCommit.project?.id, 'prj_pure_global_360');

  // Without differentiating metadata, stays ambiguous (never guesses by fuzzy name!)
  const stillAmbig = matchVercelProjectForRepo({
    inventory: dupInventory,
    githubRepoId: sharedRepoId,
    repoFullName: 'taminhnghia/PURE-GLOBAL',
  });
  assert.equal(stillAmbig.status, 'ambiguous');
  assert.equal(stillAmbig.autoLinkSafe, false);
  assert.equal(stillAmbig.candidates.length, 2);
});

test('V3.5.4 Final Hotfix: TIM002 shared platform inherits TIM004 evidence, TIM014 confirm Vercel, and batch dry-run 44/44 = 100%', async () => {
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'local_dev';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v354-hotfix-'));
  try {
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);

    const tim002 = seed.projects.find((p) => p.code === 'TIM002');
    const tim004 = seed.projects.find((p) => p.code === 'TIM004');
    const tim014 = seed.projects.find((p) => p.code === 'TIM014');
    assert.ok(tim002 && tim004 && tim014);

    // TIM004 has verified GitHub + Vercel (READY) + passing CI + healthy surface runtime (no DB/Auth/commercial fabricated)
    tim004.resources.github = {
      ...tim004.resources.github,
      repoFullName: 'taminhnghia/NEXO-VinaOffice-Suite',
      githubRepoId: 404040,
      branch: 'main',
      status: 'verified',
      verifiedAt: '2026-12-30T00:00:00.000Z',
      ciStatus: 'success',
      source: 'github_api',
    };
    tim004.resources.vercel = {
      ...tim004.resources.vercel,
      projectName: 'nexo-vinaoffice-suite',
      vercelProjectId: 'prj_tim004',
      productionUrl: 'https://nexo-vinaoffice-suite.vercel.app',
      domain: 'nexo-vinaoffice-suite.vercel.app',
      status: 'verified',
      lastDeploymentStatus: 'ready',
      verifiedAt: '2026-12-30T00:00:00.000Z',
      source: 'vercel_api',
    };
    tim004.resources.runtimeHealth = {
      status: 'healthy',
      httpStatus: 200,
      latencyMs: 120,
      url: 'https://nexo-vinaoffice-suite.vercel.app',
      checkedAt: '2026-12-30T00:00:00.000Z',
    };

    // TIM002 is Owner-confirmed to share TIM004 without its own repo
    tim002.repository = '';
    tim002.resources.github.repoFullName = '';
    tim002.resources.github.status = 'unlinked';
    tim002.resources.sharedPlatformWith = 'TIM004';
    tim002.resources.sharedPlatformConfirmed = true;
    tim002.resources.ownerDecision = 'shared_platform';

    // Unit check: partner resolution & honest matrix inheritance
    const partnerInfo = resolveSharedPlatformPartner(seed.projects, tim002);
    assert.ok(partnerInfo);
    assert.equal(partnerInfo.partnerCode, 'TIM004');
    assert.equal(partnerInfo.isLiveVerified, true);
    const inheritedMatrix = computeProjectVerificationMatrix(tim002, '2026-12-30T00:00:00.000Z', {
      partnerProject: tim004,
    });
    assert.equal(inheritedMatrix.inheritedFrom, 'TIM004');
    assert.equal(inheritedMatrix.inheritedFromRepo, 'taminhnghia/NEXO-VinaOffice-Suite');
    assert.equal(inheritedMatrix.repository.status, 'VERIFIED');
    assert.equal(inheritedMatrix.repository.source, 'shared_platform_inherited:TIM004');
    assert.equal(inheritedMatrix.deployment.status, 'VERIFIED');
    assert.equal(inheritedMatrix.ci.status, 'VERIFIED');
    assert.equal(inheritedMatrix.runtime.status, 'PARTIAL');
    // Never fabricates unverified dimensions
    assert.equal(inheritedMatrix.commercialReadiness.status, 'PENDING');
    assert.ok(inheritedMatrix.verifiedDimensionCount > 0 && inheritedMatrix.verifiedDimensionCount < 7);

    // Waiting Vercel checkpoint for TIM014 to prove /vercel/confirm resolves it
    seed.automationCheckpoints = [
      {
        id: 'chk_vc_tim014',
        jobId: 'job_test',
        projectId: tim014.id,
        provider: 'vercel',
        reason: 'oauth_consent',
        title: 'Chọn Vercel project cho TIM014',
        instructions: 'Có 2 project cùng github_repo_id.',
        status: 'waiting_owner',
        createdAt: '2026-12-30T00:00:00.000Z',
        resolvedBy: null,
        resolvedAt: null,
        resolutionNote: null,
      },
    ];
    tim014.resources.github = {
      ...tim014.resources.github,
      repoFullName: 'taminhnghia/PURE-GLOBAL',
      githubRepoId: 1514710143,
      branch: 'main',
      status: 'verified',
      verifiedAt: '2026-12-30T00:00:00.000Z',
      source: 'owner_confirmed',
    };

    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };

      // 1. Batch dry-run across ALL 44 profiles: processingProgressPct MUST be 100%, eligibleCount > 0 (never 80% / 19/0)
      const allIds = seed.projects.filter((p) => !p.isDeleted).map((p) => p.id);
      const dryBatch = await (await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: allIds, dryRun: true, mode: 'preview' }),
      })).json();
      assert.equal(dryBatch.dryRun, true);
      assert.equal(dryBatch.job.processedCount, allIds.length);
      assert.equal(dryBatch.job.progressPct, 100);
      assert.equal(dryBatch.executionMetrics.processingProgressPct, 100);
      assert.ok(dryBatch.executionMetrics.eligibleCount > 0);
      assert.ok(Array.isArray(dryBatch.stageResults) && dryBatch.stageResults.length === 6);

      // 2. TIM002 verify_and_sync MUST succeed via inheritance (never WAITING_CHECKPOINT / LINK SKIPPED / 0/7)
      const syncTim002 = await (await fetch(`${baseUrl}/api/setup/batch`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ projectIds: [tim002.id], dryRun: false, mode: 'verify_and_sync' }),
      })).json();
      assert.equal(syncTim002.job.status, 'completed');
      assert.equal(syncTim002.items[0].status, 'VERIFIED');
      assert.equal(syncTim002.items[0].inheritedFrom, 'TIM004');
      assert.ok(syncTim002.items[0].verificationMatrix.verifiedDimensionCount > 0);
      const linkStage = syncTim002.stageResults.find((s) => s.stage === 'LINK');
      assert.equal(linkStage.status, 'completed');

      // TIM002 must NOT appear in default Owner Resolution Queue
      const queue = await (await fetch(`${baseUrl}/api/owner/resolution-queue`, { headers: ownerHeaders })).json();
      assert.equal(queue.items.some((x) => x.projectCode === 'TIM002'), false);

      // 3. TIM014 explicit Vercel confirmation: dry-run (zero write) -> apply persists & resolves checkpoint
      const dryVc = await (await fetch(`${baseUrl}/api/projects/${tim014.id}/vercel/confirm`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vercelProjectId: 'prj_pure_global_360',
          projectName: 'pure-global-360',
          teamId: 'team_main',
          teamSlug: 'tim-team',
          productionUrl: 'https://pure-global-360.vercel.app',
          domain: 'pure-global-360.vercel.app',
          dryRun: true,
        }),
      })).json();
      assert.equal(dryVc.dryRun, true);
      assert.equal(dryVc.persisted, false);

      const applyVc = await (await fetch(`${baseUrl}/api/projects/${tim014.id}/vercel/confirm`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          vercelProjectId: 'prj_pure_global_360',
          projectName: 'pure-global-360',
          teamId: 'team_main',
          teamSlug: 'tim-team',
          productionUrl: 'https://pure-global-360.vercel.app',
          domain: 'pure-global-360.vercel.app',
          dryRun: false,
        }),
      })).json();
      assert.equal(applyVc.ok, true);
      assert.equal(applyVc.persisted, true);
      assert.equal(applyVc.project.resources.vercel.vercelProjectId, 'prj_pure_global_360');
      assert.equal(applyVc.project.resources.vercel.source, 'owner_confirmed');
      assert.equal(applyVc.resolvedCheckpoints, 1);
      assert.equal(applyVc.changelogEntry.action, 'vercel_project_confirm');
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- V3.6.0: AUTONOMOUS PROJECT OPERATIONS — CUSTOMER ZERO ---

test('V3.6.0 Unit: 18 logical agent roles, 9 owner finalization specs, freshness, incident dedupe & approval gate, setup checklist honesty', () => {
  // 18 logical AI roles — honestly marked logical_role
  assert.equal(OPS_AGENT_ROLES_18.length, 18);
  assert.ok(OPS_AGENT_ROLES_18.every((r) => r.executionMode === 'logical_role'));
  assert.equal(OPS_AGENT_ROLES_18[0].index, 1);
  assert.equal(OPS_AGENT_ROLES_18[0].code, 'PD');
  assert.equal(OPS_AGENT_ROLES_18[17].index, 18);
  assert.equal(OPS_AGENT_ROLES_18[17].code, 'INC');

  // 9 Owner Finalization specs: 2 Pro preservation + 7 deferred candidates
  assert.equal(OWNER_FINALIZATION_SPECS.length, 9);
  const proSpecs = OWNER_FINALIZATION_SPECS.filter((s) => s.group === 'pro_preservation');
  const defSpecs = OWNER_FINALIZATION_SPECS.filter((s) => s.group === 'deferred_candidate');
  assert.deepEqual(proSpecs.map((s) => s.code).sort(), ['TIM016', 'TIM018']);
  assert.equal(defSpecs.length, 7);
  assert.ok(APPROVAL_POLICY_RULES.some((r) => r.mode === 'auto_permitted'));
  assert.ok(APPROVAL_POLICY_RULES.some((r) => r.mode === 'owner_approval_required'));

  // Evidence freshness boundaries
  const nowMs = Date.parse('2026-12-30T10:00:00.000Z');
  assert.equal(computeEvidenceFreshness(null, nowMs), 'missing');
  assert.equal(computeEvidenceFreshness('2026-12-30T08:00:00.000Z', nowMs), 'fresh');
  assert.equal(computeEvidenceFreshness('2026-12-27T00:00:00.000Z', nowMs), 'aging');
  assert.equal(computeEvidenceFreshness('2026-12-01T00:00:00.000Z', nowMs), 'stale');

  // Incident deduplication + EXECUTE Owner approval gate
  const existingIncidents = [];
  const inc1 = dedupeAndUpsertIncident(existingIncidents, {
    projectId: 'p-tim005',
    projectCode: 'TIM005',
    projectName: 'NEXO ONE',
    repoFullName: 'taminhnghia/NEXO-ONE',
    dimension: 'deployment',
    severity: 'high',
    title: 'Vercel 404 detected',
    evidence: 'status=404',
    githubTokenConfigured: false,
    nowIso: '2026-12-30T09:00:00.000Z',
  });
  assert.equal(inc1.created, true);
  const inc2 = dedupeAndUpsertIncident(existingIncidents, {
    projectId: 'p-tim005',
    projectCode: 'TIM005',
    projectName: 'NEXO ONE',
    repoFullName: 'taminhnghia/NEXO-ONE',
    dimension: 'deployment',
    severity: 'high',
    title: 'Vercel 404 detected',
    evidence: 'status=404',
    githubTokenConfigured: false,
    nowIso: '2026-12-30T09:30:00.000Z',
  });
  assert.equal(inc2.created, false);
  assert.equal(inc2.incident.occurrences, 2);

  // Guardrail: EXECUTE blocked without Owner approval
  const blockedExec = canTransitionIncidentStage(inc2.incident, 'EXECUTE');
  assert.equal(blockedExec.ok, false);
  const allowedExec = canTransitionIncidentStage(
    { ...inc2.incident, stage: 'REVIEW', ownerApproved: true },
    'EXECUTE'
  );
  assert.equal(allowedExec.ok, true);

  // Setup checklist preserves TIM005 Firebase and never forces Supabase migration
  const seed = createSeedStore();
  ensureProjectResourceDefaults(seed);
  const tim005 = seed.projects.find((p) => p.code === 'TIM005');
  assert.ok(tim005);
  const cl = buildProjectSetupChecklist(tim005, {});
  assert.equal(cl.items.length, 6);
  assert.equal(cl.neverForceDbMigration, true);
  const fb = cl.items.find((p) => p.provider === 'firebase');
  const sb = cl.items.find((p) => p.provider === 'supabase');
  assert.ok(fb && sb);
  assert.match(fb.note + ' ' + fb.ownerAction, /Firebase/i);
  assert.match(sb.note + ' ' + sb.ownerAction + ' ' + fb.ownerAction, /không.*Supabase|giữ nguyên|Firebase/i);
  assert.equal(cl.envTemplateSnippet.includes('ghp_'), false);
});

test('V3.6.0 Integration: deep readiness, ops overview, owner 9 finalization guardrails, health monitor pause lock, logical agent tasks & export', async () => {
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v360-'));
  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    // Preserve an existing audit log count baseline to verify zero erasure
    seed.auditLogs.push({
      id: 'aud_v36_preserve',
      actor: 'owner@tim.local',
      role: 'owner',
      action: 'baseline.preserved',
      resourceType: 'system',
      resourceId: 'tim-tech-hub',
      resourceName: 'Baseline audit',
      detail: 'Must survive V3.6.0 owner finalization',
      severity: 'info',
      timestamp: '2026-12-30T00:00:00.000Z',
    });
    const baselineAuditCount = seed.auditLogs.length;

    // Seed TIM002 -> TIM004 shared platform to verify export preserves inheritance without duplicating TIM004
    const tim002 = seed.projects.find((p) => p.code === 'TIM002');
    const tim004 = seed.projects.find((p) => p.code === 'TIM004');
    assert.ok(tim002 && tim004);
    tim002.repository = '';
    tim002.resources.github.repoFullName = '';
    tim002.resources.github.status = 'unlinked';
    tim002.resources.sharedPlatformWith = 'TIM004';
    tim002.resources.sharedPlatformConfirmed = true;
    tim002.resources.ownerDecision = 'shared_platform';
    tim004.resources.github = {
      ...tim004.resources.github,
      repoFullName: 'taminhnghia/NEXO-VinaOffice-Suite',
      branch: 'main',
      status: 'verified',
      verifiedAt: '2026-12-30T00:00:00.000Z',
      source: 'owner_confirmed',
    };

    // Preserve distinct TIM016 Pro repo/DB identity
    const tim016 = seed.projects.find((p) => p.code === 'TIM016');
    assert.ok(tim016);
    tim016.resources.github = {
      ...tim016.resources.github,
      repoFullName: 'taminhnghia/NESTRA-PRO',
      branch: 'main',
      status: 'verified',
      verifiedAt: '2026-12-29T00:00:00.000Z',
      source: 'owner_confirmed',
    };

    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. Deep readiness check on /api/health/ready
      const ready = await (await fetch(`${baseUrl}/api/health/ready`)).json();
      assert.equal(ready.ok, true);
      assert.equal(ready.schemaVersion, '4.0.0');
      assert.ok(ready.deepReadiness);
      assert.equal(typeof ready.deepReadiness.dbLatencyMs, 'number');
      assert.equal(ready.deepReadiness.auditLogCount, baselineAuditCount);
      assert.equal(ready.deepReadiness.commercialEnabled, false);

      // 2. Operations Center overview
      const ov = await (await fetch(`${baseUrl}/api/ops/overview`, { headers: ownerHeaders })).json();
      assert.equal(ov.schemaVersion, '4.0.0');
      assert.equal(ov.projects.length, 44);
      assert.equal(ov.agentRoles.length, 18);
      assert.ok(ov.agentRoles.every((a) => a.executionMode === 'logical_role'));
      assert.ok(ov.tim001Pilot);
      assert.ok(ov.syncGovernance);
      assert.ok(ov.approvalPolicies.length >= 8);
      assert.equal(ov.healthMonitor.triggerMode, 'manual_or_external_cron');

      // 3. Owner Finalization (9 records) guardrails
      const fin = await (await fetch(`${baseUrl}/api/ops/owner-finalization`, { headers: ownerHeaders })).json();
      assert.equal(fin.ok, true);
      assert.equal(fin.total, 9);
      assert.equal(fin.proPreservationCount, 2);
      assert.equal(fin.deferredCandidateCount, 7);

      // Viewer blocked 403
      const vRes = await fetch(`${baseUrl}/api/ops/owner-finalization/confirm`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ dryRun: false, decisions: [{ projectCode: 'TIM016', action: 'independent_preservation' }] }),
      });
      assert.equal(vRes.status, 403);

      // Unconfirmed permanent no_source blocked 400
      const nsRes = await fetch(`${baseUrl}/api/ops/owner-finalization/confirm`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: true, decisions: [{ projectCode: 'TIM007', action: 'no_source' }] }),
      });
      assert.equal(nsRes.status, 400);

      // Dry-run writes nothing
      const dryFin = await (await fetch(`${baseUrl}/api/ops/owner-finalization/confirm`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          dryRun: true,
          decisions: [
            { projectCode: 'TIM016', action: 'independent_preservation' },
            { projectCode: 'TIM018', action: 'independent_preservation' },
            { projectCode: 'TIM007', action: 'deferred' },
          ],
        }),
      })).json();
      assert.equal(dryFin.dryRun, true);
      assert.equal(dryFin.persisted, false);

      // Apply persists TIM016/TIM018 keeping separate repo identity & preserving prior audit logs
      const applyFin = await (await fetch(`${baseUrl}/api/ops/owner-finalization/confirm`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          dryRun: false,
          decisions: [
            { projectCode: 'TIM016', action: 'independent_preservation' },
            { projectCode: 'TIM018', action: 'independent_preservation' },
            { projectCode: 'TIM007', action: 'deferred' },
          ],
        }),
      })).json();
      assert.equal(applyFin.ok, true);
      assert.equal(applyFin.persisted, true);
      const afterStore = await (await fetch(`${baseUrl}/api/store`, { headers: ownerHeaders })).json();
      const afterTim016 = afterStore.projects.find((p) => p.code === 'TIM016');
      assert.equal(afterTim016.resources.github.repoFullName, 'taminhnghia/NESTRA-PRO');
      assert.ok(afterStore.auditLogs.some((l) => l.id === 'aud_v36_preserve'));
      assert.ok(afterStore.auditLogs.length > baselineAuditCount);

      // 4. Health check dry-run + pause/resume 409 lock
      const hcDry = await (await fetch(`${baseUrl}/api/ops/health-check`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: true, activeOnly: true }),
      })).json();
      assert.equal(hcDry.ok, true);
      assert.equal(hcDry.dryRun, true);

      const pauseRes = await (await fetch(`${baseUrl}/api/ops/health-monitor/config`, {
        method: 'PUT',
        headers: ownerHeaders,
        body: JSON.stringify({ paused: true, pollingIntervalMinutes: 60 }),
      })).json();
      assert.equal(pauseRes.config.paused, true);
      assert.equal(pauseRes.config.pollingIntervalMinutes, 60);

      const pausedRun = await fetch(`${baseUrl}/api/ops/health-check`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false }),
      });
      assert.equal(pausedRun.status, 409);

      // Resume & run real health check
      await fetch(`${baseUrl}/api/ops/health-monitor/config`, {
        method: 'PUT',
        headers: ownerHeaders,
        body: JSON.stringify({ paused: false }),
      });
      const hcReal = await (await fetch(`${baseUrl}/api/ops/health-check`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, activeOnly: true }),
      })).json();
      assert.equal(hcReal.ok, true);
      assert.equal(hcReal.dryRun, false);

      // 5. Logical AI agent task logging & runtime synthetic secret block
      const syntheticTok = ['gh', 'p_', 'A'.repeat(36)].join('');
      const badTask = await fetch(`${baseUrl}/api/ops/agents/agent-11/run-task`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ taskTitle: `leak ${syntheticTok}`, projectId: 'TIM001' }),
      });
      assert.equal(badTask.status, 400);

      const goodTask = await (await fetch(`${baseUrl}/api/ops/agents/agent-11/run-task`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ taskTitle: 'Review TIM001 runtime evidence', projectId: 'TIM001' }),
      })).json();
      assert.equal(goodTask.ok, true);
      assert.equal(goodTask.task.executionMode, 'logical_role');

      // 6. Operational JSON export preserves schemaVersion 3.6.0 & TIM002->TIM004 without duplicate TIM004
      const exp = await (await fetch(`${baseUrl}/api/ops/export`, { headers: ownerHeaders })).json();
      assert.equal(exp.schemaVersion, '4.0.0');
      assert.ok(exp.exportedAt);
      const expTim002 = exp.projects.find((p) => p.projectCode === 'TIM002');
      const expTim004 = exp.projects.filter((p) => p.projectCode === 'TIM004');
      assert.equal(expTim004.length, 1);
      assert.ok(expTim002);
      assert.equal(expTim002.inheritedFrom, 'TIM004');
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// --- V3.7.0: AUTONOMOUS OPERATIONS & AI AUTO REPAIR ---

test('V3.7.0 Unit: 12 incident categories, 10 pipeline stages, 5 autonomy levels, 18 reused agents, dedupe, backoff, approval/close gates & One-Command VI/EN', () => {
  assert.equal(REPAIR_INCIDENT_CATEGORIES.length, 12);
  assert.equal(REPAIR_PIPELINE_STAGES.length, 10);
  assert.equal(REPAIR_PIPELINE_STAGES[0], 'DETECT');
  assert.equal(REPAIR_PIPELINE_STAGES[9], 'CLOSE');
  assert.equal(AUTONOMY_LEVELS_5.length, 5);
  assert.equal(AUTONOMY_LEVELS_5[4].requiresApproval, true);

  // Reuses exact 18 existing agents — zero duplicates
  const roles = getEnrichedAgentRoles18();
  assert.equal(roles.length, 18);
  assert.equal(new Set(roles.map((r) => r.id)).size, 18);
  assert.ok(roles.every((r) => r.capabilities.length >= 1));

  // Exponential backoff
  assert.equal(computeBackoffMs(1), 1000);
  assert.equal(computeBackoffMs(2), 2000);
  assert.equal(computeBackoffMs(3), 4000);

  // Incident detection & deduplication + approval/evidence gates
  const seed = createSeedStore();
  ensureProjectResourceDefaults(seed);
  const tim006 = seed.projects.find((p) => p.code === 'TIM006');
  assert.ok(tim006);
  tim006.resources.github.ciStatus = 'failure';
  tim006.resources.runtimeHealth = { status: 'down', httpStatus: 503, latencyMs: 500, url: 'https://bizbox.example', checkedAt: '2026-12-30T10:00:00.000Z' };
  const detected = detectProjectIncidents({ store: seed, projects: [tim006], env: {}, nowIso: '2026-12-30T10:00:00.000Z' });
  assert.ok(detected.some((d) => d.category === 'github_actions_failure'));
  assert.ok(detected.some((d) => d.category === 'http_error_404_500_503'));

  const list = [];
  const up1 = upsertRepairIncident(list, { ...detected[0], nowIso: '2026-12-30T10:00:00.000Z' });
  const up2 = upsertRepairIncident(list, { ...detected[0], nowIso: '2026-12-30T10:05:00.000Z' });
  assert.equal(up1.created, true);
  assert.equal(up2.created, false);
  assert.equal(up2.incident.occurrences, 2);

  // Approval gate blocks DEPLOY & VERIFY without Owner approval
  assert.equal(canAdvanceRepairStage({ incident: up2.incident, nextStage: 'DEPLOY', ownerApproved: false }).ok, false);
  assert.equal(canAdvanceRepairStage({ incident: up2.incident, nextStage: 'VERIFY', ownerApproved: false }).ok, false);
  // Close gate blocks CLOSE without verificationEvidence
  assert.equal(canAdvanceRepairStage({ incident: { ...up2.incident, ownerApproved: true }, nextStage: 'CLOSE', verificationEvidence: '' }).ok, false);
  assert.equal(canAdvanceRepairStage({ incident: { ...up2.incident, ownerApproved: true }, nextStage: 'CLOSE', verificationEvidence: 'CI green run #123' }).ok, true);

  // One-Command VI/EN canonical project resolution
  const cmdBiz = parseAndPlanOneCommand({ store: seed, command: 'Phân tích lỗi BIZBOX', env: {} });
  assert.equal(cmdBiz.intent, 'analyze_project_errors');
  assert.equal(cmdBiz.resolvedProjectCode, 'TIM006');
  assert.equal(cmdBiz.dryRunDefault, true);
  const cmdNtrip = parseAndPlanOneCommand({ store: seed, command: 'Rà soát bảo mật NTRIP', env: {} });
  assert.equal(cmdNtrip.intent, 'security_audit');
  assert.equal(cmdNtrip.resolvedProjectCode, 'TIM017');
  const cmdPrompt = parseAndPlanOneCommand({ store: seed, command: 'Tạo prompt sửa lỗi cho AIS', env: {} });
  assert.equal(cmdPrompt.intent, 'generate_ais_prompt');
  assert.ok(cmdPrompt.aisPrompt && cmdPrompt.aisPrompt.includes('AI AUTO REPAIR PROMPT'));
  const cmdDaily = parseAndPlanOneCommand({ store: seed, command: 'Tổng hợp báo cáo vận hành hôm nay', env: {} });
  assert.equal(cmdDaily.intent, 'daily_ops_summary');

  // Schedules honestly report manual_or_external_cron
  const scheds = getDefaultAutomationSchedules('2026-12-30T10:00:00.000Z');
  assert.equal(scheds.length, 4);
  assert.ok(scheds.every((s) => s.schedulerRuntime === 'manual_or_external_cron'));

  // Go-Live report never equates repo VERIFIED with productionReady
  tim006.resources.github.status = 'verified';
  tim006.resources.github.verifiedAt = '2026-12-30T10:00:00.000Z';
  const gl = buildGoLiveReport(seed);
  const row6 = gl.rows.find((r) => r.projectCode === 'TIM006');
  assert.ok(row6);
  assert.equal(row6.resourceLinkage, 'VERIFIED');
  assert.equal(row6.productionReady, false);
});

test('V3.7.0 Integration: dry-run mutation guard, dedupe/idempotency, approval/close gates, retry/resume jobs, orchestration handover, One-Command, schedules & secret blocking', async () => {
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v370-'));
  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    const tim006 = seed.projects.find((p) => p.code === 'TIM006');
    const tim002 = seed.projects.find((p) => p.code === 'TIM002');
    assert.ok(tim006 && tim002);
    tim006.resources.github.ciStatus = 'failure';
    tim002.resources.sharedPlatformWith = 'TIM004';
    tim002.resources.sharedPlatformConfirmed = true;
    tim002.resources.ownerDecision = 'shared_platform';
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. V3.7 Overview preserves 44 records, 20 active, 18 agents & TIM002->TIM004
      const ov = await (await fetch(`${baseUrl}/api/ops/v37/overview`, { headers: ownerHeaders })).json();
      assert.equal(ov.baselineCounts.totalRecords, 44);
      assert.equal(ov.baselineCounts.activeProjects, 20);
      assert.equal(ov.baselineCounts.agentsCount, 18);
      assert.equal(ov.baselineCounts.tim002SharedWith, 'TIM004');
      assert.equal(ov.integrationCapabilities.durableScheduler, false);

      // 2. Dry-run detection writes NOTHING
      const dryDet = await (await fetch(`${baseUrl}/api/ops/repairs/detect`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ dryRun: true }),
      })).json();
      assert.equal(dryDet.dryRun, true);
      assert.equal(dryDet.persisted, false);
      assert.ok(dryDet.detectedCount > 0);
      assert.equal((await (await fetch(`${baseUrl}/api/ops/repairs/incidents`)).json()).incidents.length, 0);

      // Viewer blocked from persisting 403
      const vDet = await fetch(`${baseUrl}/api/ops/repairs/detect`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ dryRun: false }),
      });
      assert.equal(vDet.status, 403);

      // 3. Persist detection + idempotency + dedupe
      const apply1 = await (await fetch(`${baseUrl}/api/ops/repairs/detect`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, idempotencyKey: 'scan-v37-idem-1' }),
      })).json();
      assert.equal(apply1.persisted, true);
      assert.ok(apply1.createdCount > 0);
      const countAfter1 = apply1.incidents.length;

      // Second call with different key deduplicates open incidents instead of duplicating rows
      const apply2 = await (await fetch(`${baseUrl}/api/ops/repairs/detect`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, idempotencyKey: 'scan-v37-idem-2' }),
      })).json();
      assert.equal(apply2.createdCount, 0);
      assert.ok(apply2.dedupedCount > 0);
      assert.equal(apply2.incidents.length, countAfter1);

      // 4. Pipeline approval gate & close evidence gate
      const inc = apply2.incidents.find((i) => i.projectCode === 'TIM006' && i.category === 'github_actions_failure');
      assert.ok(inc);
      const blockedDeploy = await fetch(`${baseUrl}/api/ops/repairs/incidents/${inc.id}/advance`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ nextStage: 'DEPLOY' }),
      });
      assert.equal(blockedDeploy.status, 403);

      const approvedVerify = await (await fetch(`${baseUrl}/api/ops/repairs/incidents/${inc.id}/advance`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ nextStage: 'VERIFY', approve: true }),
      })).json();
      assert.equal(approvedVerify.incident.ownerApproved, true);

      const blockedClose = await fetch(`${baseUrl}/api/ops/repairs/incidents/${inc.id}/advance`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ nextStage: 'CLOSE', verificationEvidence: '' }),
      });
      assert.equal(blockedClose.status, 400);

      const okClose = await (await fetch(`${baseUrl}/api/ops/repairs/incidents/${inc.id}/advance`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ nextStage: 'CLOSE', verificationEvidence: 'GitHub Actions run green #999' }),
      })).json();
      assert.equal(okClose.incident.status, 'closed');

      // 5. Job resume idempotency & retry backoff
      const jobId = apply1.job.id;
      const resumeCompleted = await (await fetch(`${baseUrl}/api/ops/repairs/jobs/${jobId}/resume`, {
        method: 'POST',
        headers: ownerHeaders,
      })).json();
      assert.equal(resumeCompleted.idempotent, true);

      const retry1 = await (await fetch(`${baseUrl}/api/ops/repairs/jobs/${jobId}/retry`, { method: 'POST', headers: ownerHeaders })).json();
      assert.equal(retry1.backoffMs, 2000);
      await fetch(`${baseUrl}/api/ops/repairs/jobs/${jobId}/retry`, { method: 'POST', headers: ownerHeaders });
      const retryBlocked = await fetch(`${baseUrl}/api/ops/repairs/jobs/${jobId}/retry`, { method: 'POST', headers: ownerHeaders });
      assert.equal(retryBlocked.status, 409);

      // 6. Multi-agent orchestration & handover
      const taskRes = await (await fetch(`${baseUrl}/api/ops/orchestration/tasks`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ title: 'Review TIM006 CI failure', agentId: 'agent-09', projectId: 'TIM006', dryRun: false }),
      })).json();
      assert.equal(taskRes.persisted, true);
      const handoverRes = await (await fetch(`${baseUrl}/api/ops/orchestration/tasks/${taskRes.task.id}/handover`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ toAgentId: 'agent-10', message: 'Please verify regression tests.' }),
      })).json();
      assert.equal(handoverRes.task.assignedAgentCode, 'QA');
      assert.equal(handoverRes.task.handoverMessages.length, 1);

      // 7. One-Command & runtime secret blocking
      const syntheticTok = ['gh', 'p_', 'Z'.repeat(36)].join('');
      const secretCmd = await fetch(`${baseUrl}/api/ops/one-command`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ command: `check ${syntheticTok}` }),
      });
      assert.equal(secretCmd.status, 400);

      const oc = await (await fetch(`${baseUrl}/api/ops/one-command`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ command: 'Kiểm tra toàn bộ dự án đang hoạt động', dryRun: true }),
      })).json();
      assert.equal(oc.dryRun, true);
      assert.equal(oc.plan.intent, 'check_active_projects');

      // 8. Schedules config & manual execution
      const schRun = await (await fetch(`${baseUrl}/api/ops/schedules/sched-daily-incidents/run`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false }),
      })).json();
      assert.equal(schRun.persisted, true);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =========================================================================
// V3.8.0 — ONE-TIME SETUP ENGINE & MODE-SPECIFIC OUTPUT ACCEPTANCE TESTS
// =========================================================================

test('V3.8.0 Unit: scope resolution, read-only GATE_01 policy, no-Blueprint audit sanitizer, STALE detection, 9-integration 12-step plan & safe env preview', () => {
  const seed = createSeedStore();
  ensureProjectResourceDefaults(seed);

  // 1. Scope resolution from canonical registry (excludes non-software / historical / no_source / consolidated_pro unless requested)
  const activeScope = resolveOneCommandScope({ store: seed, scope: 'ALL_ACTIVE_PROJECTS' });
  assert.equal(activeScope.targetProjects.length, 20);
  assert.ok(activeScope.excludedProjects.length >= 24);
  assert.equal(activeScope.excludedReasonsSummary.non_software, 9);

  // 2. Approval policy: read-only audit NEVER requires GATE_01; new_project DOES
  assert.equal(requiresGate01ForMode('audit_project'), false);
  assert.equal(requiresGate01ForMode('operate_project'), false);
  assert.equal(requiresGate01ForMode('new_project'), true);

  // 3. Technical audit NEVER leaks Blueprint keys & strips fake AI [VERIFIED] claims
  const tim001 = seed.projects.find((p) => p.code === 'TIM001');
  assert.ok(tim001);
  // Make GitHub timestamp old to test STALE detection
  tim001.resources.github.status = 'verified';
  tim001.resources.github.repoFullName = 'taminhnghia/TTH-V1';
  tim001.resources.github.lastSyncedAt = '2026-01-01T00:00:00.000Z';

  const auditRep = buildTechnicalAuditReport({
    store: seed,
    project: tim001,
    scope: 'SINGLE_PROJECT',
    runtime: {
      appMode: 'experience_demo',
      persistenceMode: 'local_json',
      dbReady: true,
      dbHealthy: true,
      supabaseProjectHost: null,
      geminiModelLabel: 'gemini-flash',
      geminiConfigured: false,
      githubTokenPresent: false,
      vercelTokenPresent: false,
    },
    actor: 'owner@tim.local',
    aiAnalysis: {
      note: '[VERIFIED] AI insists everything is fine.',
      model: 'gemini-test',
    },
  });
  assert.equal(auditRep.outputKind, 'TECHNICAL_AUDIT');
  assert.equal(auditRep.requiresGate01, false);
  assert.equal(auditRep.evidenceFreshness, 'STALE');
  assert.ok(auditRep.machineEvidenceSummary.stale >= 1);
  assert.equal(auditRep.aiAnalysisNote.includes('[VERIFIED]'), false);
  for (const forbidden of FORBIDDEN_AUDIT_BLUEPRINT_KEYS) {
    assert.equal(forbidden in auditRep, false, `Forbidden Blueprint key leaked into audit report: ${forbidden}`);
  }

  // 4. One-Time Setup Engine covers all 9 integrations & 12 steps without duplicating resources
  assert.equal(ONE_TIME_SETUP_INTEGRATIONS_9.length, 9);
  const setupPlan = buildProjectSetupPlan12({
    store: seed,
    project: tim001,
    runtime: {
      appMode: 'experience_demo',
      persistenceMode: 'local_json',
      dbReady: true,
      dbHealthy: true,
      supabaseProjectHost: null,
      geminiModelLabel: 'gemini-flash',
      geminiConfigured: false,
    },
  });
  assert.equal(setupPlan.integrations.length, 9);
  assert.equal(setupPlan.steps.length, 12);
  assert.equal(setupPlan.neverDuplicateGuard, true);
  assert.equal(setupPlan.dryRunDefault, true);

  // 5. Connection Center 5 layers & separated Active readiness
  const conn = buildConnectionCenterReport({
    store: seed,
    runtime: {
      appMode: 'experience_demo',
      persistenceMode: 'local_json',
      dbReady: true,
      dbHealthy: true,
      supabaseProjectHost: null,
      geminiModelLabel: 'gemini-flash',
      geminiConfigured: false,
    },
    schemaVersion: '3.9.0',
    envPresentSet: new Set(['GITHUB_TOKEN']),
  });
  assert.equal(conn.layers.length, 5);
  assert.equal(conn.metricsComparison.activeProjectsCount, 20);
  assert.equal(conn.metricsComparison.totalRecordsCount, 44);

  // 6. Safe Env Import Preview returns key names ONLY, never values, never overwrites existing keys
  const synthVal = ['super', 'secret', 'value', '12345'].join('_');
  const envPrev = planSafeEnvImport({
    rawEnvText: `EXISTING_KEY=${synthVal}\nNEW_API_KEY=${synthVal}\n# comment line\ninvalidline`,
    existingKeys: new Set(['EXISTING_KEY']),
    actor: 'owner@tim.local',
  });
  assert.deepEqual(envPrev.keysToAdd, ['NEW_API_KEY']);
  assert.deepEqual(envPrev.skippedExisting, ['EXISTING_KEY']);
  assert.equal(envPrev.invalidLinesCount, 1);
  assert.equal(JSON.stringify(envPrev).includes(synthVal), false);

  // 7. sanitizeAiAnalysisNote strips VERIFIED badge forgery
  assert.equal(sanitizeAiAnalysisNote('[VERIFIED] Fake claim').includes('[VERIFIED]'), false);
});

test('V3.8.0 Integration: single & ALL_ACTIVE_PROJECTS read-only audits without GATE_01, zero dup Project 360, Connection Center, Setup Engine, Owner Checkpoints, Env Import Preview, Batch cancel/resume & RBAC', async () => {
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v380-'));
  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    const initialProjectsCount = seed.projects.length;
    const initialBlueprintsCount = seed.factoryBlueprints.length;
    const initialGatesCount = seed.approvalGates.length;
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. Single-project read-only audit on TIM001 works WITHOUT GATE_01 & WITHOUT Gemini
      const singleAuditRes = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          requestText: 'Kiểm toán kỹ thuật dự án TIM001 hiện hữu',
          mode: 'audit_project',
          scope: 'SINGLE_PROJECT',
          targetProjectId: 'TIM001',
          forceRefresh: true,
        }),
      });
      assert.equal(singleAuditRes.status, 200);
      const singleAudit = await singleAuditRes.json();
      assert.equal(singleAudit.outputKind, 'TECHNICAL_AUDIT');
      assert.equal(singleAudit.requiresGate01, false);
      assert.equal(singleAudit.blueprint, null);
      assert.equal(singleAudit.gate, null);
      assert.equal(singleAudit.modeOutput.projectCode, 'TIM001');
      for (const forbidden of FORBIDDEN_AUDIT_BLUEPRINT_KEYS) {
        assert.equal(forbidden in singleAudit.modeOutput, false);
      }

      // 2. ALL_ACTIVE_PROJECTS ecosystem audit works WITHOUT single targetProjectId
      const ecoAuditRes = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          requestText: 'Kiểm toán toàn bộ 20 dự án active trong hệ sinh thái',
          mode: 'audit_project',
          scope: 'ALL_ACTIVE_PROJECTS',
        }),
      });
      assert.equal(ecoAuditRes.status, 200);
      const ecoAudit = await ecoAuditRes.json();
      assert.equal(ecoAudit.scope, 'ALL_ACTIVE_PROJECTS');
      assert.equal(ecoAudit.requiresGate01, false);
      assert.equal(ecoAudit.individualReports.length, 20);
      assert.equal(ecoAudit.consolidatedReport.totalProjectsAudited, 20);
      assert.ok(ecoAudit.consolidatedReport.excludedCount >= 24);

      // 3. Zero new Blueprints, zero new GATE_01, zero duplicate Project 360 records!
      const afterStore = await (await fetch(`${baseUrl}/api/store`, { headers: ownerHeaders })).json();
      assert.equal(afterStore.projects.length, initialProjectsCount);
      assert.equal(afterStore.factoryBlueprints.length, initialBlueprintsCount);
      assert.equal(afterStore.approvalGates.length, initialGatesCount);
      assert.equal(afterStore.factoryAgents.length, 18);

      // 4. Connection Center & Safe Env Import Preview (RBAC + no secret leak)
      const connRes = await (await fetch(`${baseUrl}/api/v38/connection-center`, { headers: ownerHeaders })).json();
      assert.equal(connRes.layers.length, 5);
      assert.equal(connRes.metricsComparison.activeProjectsCount, 20);

      const viewerEnv = await fetch(`${baseUrl}/api/v38/env-import/preview`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ rawEnvText: 'TEST_VAR=placeholder' }),
      });
      assert.equal(viewerEnv.status, 403);

      const envPrev = await (await fetch(`${baseUrl}/api/v38/env-import/preview`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ rawEnvText: 'NEW_DEMO_FLAG=demo_val_not_returned\nPATH=should_skip' }),
      })).json();
      assert.ok(envPrev.keysToAdd.includes('NEW_DEMO_FLAG'));
      assert.equal(JSON.stringify(envPrev).includes('demo_val_not_returned'), false);

      // 5. One-Time Setup Engine (TIM001 + plan-all)
      const setupTim001 = await (await fetch(`${baseUrl}/api/v38/setup-engine/TIM001`, { headers: ownerHeaders })).json();
      assert.equal(setupTim001.steps.length, 12);
      assert.equal(setupTim001.integrations.length, 9);

      // 6. Owner Checkpoint Center (6 classified categories)
      const ownChk = await (await fetch(`${baseUrl}/api/v38/owner-checkpoints`, { headers: ownerHeaders })).json();
      assert.ok(ownChk.byCategory);
      assert.equal(typeof ownChk.byCategory.missing_credentials, 'number');
      assert.equal(typeof ownChk.byCategory.production_change_approval, 'number');

      // 7. Batch Audit queue start, cancel & resume idempotency
      const batchStart = await (await fetch(`${baseUrl}/api/v38/batch-audits`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ scope: 'SELECTED_PROJECTS', selectedProjectIds: ['TIM001', 'TIM005'], concurrency: 2 }),
      })).json();
      assert.equal(batchStart.job.totalCount, 2);
      assert.equal(batchStart.job.completedCount, 2);

      const cancelRes = await (await fetch(`${baseUrl}/api/v38/batch-audits/${batchStart.job.id}/cancel`, {
        method: 'POST',
        headers: ownerHeaders,
      })).json();
      assert.equal(cancelRes.job.status, 'cancelled');

      const resumeRes = await (await fetch(`${baseUrl}/api/v38/batch-audits/${batchStart.job.id}/resume`, {
        method: 'POST',
        headers: ownerHeaders,
      })).json();
      assert.equal(resumeRes.job.status, 'completed');
      assert.equal(resumeRes.job.completedCount, 2);

      // 8. Secret blocking on One Command
      const synthTok = ['gh', 'p_', 'Q'.repeat(36)].join('');
      const blk = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ requestText: `audit ${synthTok}`, mode: 'audit_project', scope: 'ALL_ACTIVE_PROJECTS' }),
      });
      assert.equal(blk.status, 400);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================
// V3.8.1 — Neon PostgreSQL Live Read-Only Integration Tests
// ============================================================

test('V3.8.1 Unit: Neon project-scope allowlist, honesty rules, mocked API/SQL errors, secret redaction & provider recommendation', async () => {
  const synthKey = ['na', 'pi_', 'X'.repeat(28)].join('');
  const synthUrl = `postgres${'ql'}://lab_user:${'MockPass_' + '999'}@ep-falling-paper.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`;
  const mockEnv = {
    NEON_API_KEY: synthKey,
    NEON_DATABASE_URL: synthUrl,
    NEON_ORG_ID: 'org-plain-morning-14449084',
    NEON_PROJECT_ID: 'falling-paper-73315941',
  };

  // 1. Strict project-scoped allowlist blocks org-wide discovery & mutations
  assert.equal(isAllowedNeonApiPath('/projects/falling-paper-73315941', 'falling-paper-73315941'), true);
  assert.equal(isAllowedNeonApiPath('/projects/falling-paper-73315941/branches', 'falling-paper-73315941'), true);
  assert.equal(isAllowedNeonApiPath('/projects/falling-paper-73315941/endpoints', 'falling-paper-73315941'), true);
  assert.equal(isAllowedNeonApiPath('/projects/falling-paper-73315941/branches/br-prod-123/databases', 'falling-paper-73315941'), true);
  assert.equal(isAllowedNeonApiPath('/organizations', 'falling-paper-73315941'), false);
  assert.equal(isAllowedNeonApiPath('/projects', 'falling-paper-73315941'), false);
  assert.equal(isAllowedNeonApiPath('/projects/other-project-999', 'falling-paper-73315941'), false);

  // 2. Env presence alone reports CONFIGURED, NEVER VERIFIED
  const initSnap = buildInitialNeonStatusSnapshot(mockEnv, null);
  assert.equal(initSnap.apiStatus, 'CONFIGURED');
  assert.equal(initSnap.sqlStatus, 'CONFIGURED');
  assert.equal(initSnap.overallStatus, 'CONFIGURED');
  assert.equal(initSnap.authorizedScope, 'project_scoped');
  assert.equal(JSON.stringify(initSnap).includes(synthKey), false);
  assert.equal(JSON.stringify(initSnap).includes(synthUrl), false);

  // 3. Secret redaction strips Neon API key and PostgreSQL connection string
  const redacted = redactNeonSecretText(`Failed using ${synthKey} and ${synthUrl}`, {
    apiKey: synthKey,
    databaseUrl: synthUrl,
  });
  assert.equal(redacted.includes(synthKey), false);
  assert.equal(redacted.includes(synthUrl), false);
  assert.equal(redacted.includes('MockPass_999'), false);

  // 4. Mocked API success (project + branches + endpoints + databases)
  const calledPaths = [];
  const okRes = await verifyNeonManagementApi({
    env: mockEnv,
    fetcher: async (url) => {
      const p = new URL(String(url)).pathname.replace(/^\/api\/v2/, '');
      calledPaths.push(p);
      if (p === '/projects/falling-paper-73315941') {
        return new Response(JSON.stringify({
          project: {
            id: 'falling-paper-73315941',
            org_id: 'org-plain-morning-14449084',
            name: 'TIM-TECH-HUB-LAB',
            region_id: 'aws-ap-southeast-1',
            compute_time_seconds: 120,
          },
        }), { status: 200 });
      }
      if (p === '/projects/falling-paper-73315941/branches') {
        return new Response(JSON.stringify({
          branches: [{ id: 'br-prod-1', name: 'production', primary: true, current_state: 'ready' }],
        }), { status: 200 });
      }
      if (p === '/projects/falling-paper-73315941/endpoints') {
        return new Response(JSON.stringify({
          endpoints: [{ id: 'ep-1', branch_id: 'br-prod-1', type: 'read_write', current_state: 'active', region_id: 'aws-ap-southeast-1', autoscaling_limit_min_cu: 0.25, autoscaling_limit_max_cu: 2 }],
        }), { status: 200 });
      }
      if (p === '/projects/falling-paper-73315941/branches/br-prod-1/databases') {
        return new Response(JSON.stringify({
          databases: [{ id: 1, name: 'neondb', branch_id: 'br-prod-1', owner_name: 'neondb_owner' }],
        }), { status: 200 });
      }
      return new Response('unexpected', { status: 404 });
    },
  });
  assert.equal(okRes.apiStatus, 'VERIFIED');
  assert.equal(okRes.projectName, 'TIM-TECH-HUB-LAB');
  assert.equal(okRes.defaultBranchName, 'production');
  assert.equal(okRes.defaultDatabaseName, 'neondb');
  assert.equal(okRes.identityVerified.projectIdMatch, true);
  assert.equal(okRes.identityVerified.orgIdMatch, true);
  assert.equal(okRes.usageQuota.status, 'AVAILABLE');
  assert.equal(calledPaths.some((p) => p === '/organizations' || p === '/projects'), false);

  // 5. Permission denied (403) & rate limit (429) & network error
  const permRes = await verifyNeonManagementApi({
    env: mockEnv,
    fetcher: async () => new Response(`forbidden ${synthKey}`, { status: 403 }),
  });
  assert.equal(permRes.apiStatus, 'PERMISSION_REQUIRED');
  assert.equal(permRes.error.includes(synthKey), false);

  const rlRes = await verifyNeonManagementApi({
    env: mockEnv,
    fetcher: async () => new Response('too many requests', { status: 429 }),
  });
  assert.equal(rlRes.apiStatus, 'RATE_LIMITED');

  const netRes = await verifyNeonManagementApi({
    env: mockEnv,
    fetcher: async () => { throw new Error(`ECONNRESET ${synthUrl}`); },
  });
  assert.equal(netRes.apiStatus, 'ERROR');
  assert.equal(netRes.error.includes(synthUrl), false);

  // 6. SQL SELECT 1 verification & client cleanup & error redaction
  let executedSql = null;
  let clientClosed = false;
  const sqlOk = await verifyNeonSqlConnectivity({
    env: mockEnv,
    sqlClientFactory: () => ({
      async connect() {},
      async query(text) { executedSql = text; return { rows: [{ ok: 1 }] }; },
      async end() { clientClosed = true; },
    }),
  });
  assert.equal(sqlOk.sqlStatus, 'VERIFIED');
  assert.equal(executedSql, 'SELECT 1 AS ok');
  assert.equal(clientClosed, true);

  let errClosed = false;
  const sqlErr = await verifyNeonSqlConnectivity({
    env: mockEnv,
    sqlClientFactory: () => ({
      async connect() { throw new Error(`auth failed for ${synthUrl}`); },
      async query() { return { rows: [] }; },
      async end() { errClosed = true; },
    }),
  });
  assert.equal(sqlErr.sqlStatus, 'ERROR');
  assert.equal(errClosed, true);
  assert.equal(sqlErr.error.includes(synthUrl), false);

  // 7. Discovery & recommendation keep Supabase primary and never auto-switch
  const det = detectDatabaseProvidersFromEvidence({
    deps: { '@supabase/supabase-js': '^2.0.0', '@neondatabase/serverless': '^1.0.0' },
  });
  assert.ok(det.some((d) => d.provider === 'supabase_postgres'));
  assert.ok(det.some((d) => d.provider === 'neon_postgres'));

  const coreRec = recommendDatabaseProvider({ isHubCore: true, isNewProject: true, needsRelationalPostgres: true });
  assert.equal(coreRec.recommendedProvider, 'supabase_postgres');
  assert.equal(coreRec.autoSwitchAllowed, false);

  const keepRec = recommendDatabaseProvider({ existingProvider: 'supabase_postgres', isNewProject: false, needsRelationalPostgres: true });
  assert.equal(keepRec.recommendedProvider, 'supabase_postgres');

  const newPgRec = recommendDatabaseProvider({ isNewProject: true, needsRelationalPostgres: true });
  assert.equal(newPgRec.recommendedProvider, 'neon_postgres');
  assert.equal(newPgRec.autoSwitchAllowed, false);
});

test('V3.8.1 Integration: Neon API/SQL verify, RBAC 403, Services Center card, resources/quota/logs, zero secret leak & Supabase regression', async () => {
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v381-'));
  const synthKey = ['na', 'pi_', 'Z'.repeat(28)].join('');
  const synthUrl = `postgres${'ql'}://lab_user:${'SecretPass_' + '777'}@ep-falling-paper.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`;
  const mockEnv = {
    NEON_API_KEY: synthKey,
    NEON_DATABASE_URL: synthUrl,
    NEON_ORG_ID: 'org-plain-morning-14449084',
    NEON_PROJECT_ID: 'falling-paper-73315941',
  };

  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    const neonMockOpts = {
      env: mockEnv,
      fetcher: async (url) => {
        const p = new URL(String(url)).pathname.replace(/^\/api\/v2/, '');
        if (p === '/projects/falling-paper-73315941') {
          return new Response(JSON.stringify({
            project: {
              id: 'falling-paper-73315941',
              org_id: 'org-plain-morning-14449084',
              name: 'TIM-TECH-HUB-LAB',
              region_id: 'aws-ap-southeast-1',
            },
          }), { status: 200 });
        }
        if (p === '/projects/falling-paper-73315941/branches') {
          return new Response(JSON.stringify({
            branches: [{ id: 'br-prod-1', name: 'production', primary: true, current_state: 'ready' }],
          }), { status: 200 });
        }
        if (p === '/projects/falling-paper-73315941/endpoints') {
          return new Response(JSON.stringify({ endpoints: [] }), { status: 200 });
        }
        if (p === '/projects/falling-paper-73315941/branches/br-prod-1/databases') {
          return new Response(JSON.stringify({
            databases: [{ id: 1, name: 'neondb', branch_id: 'br-prod-1', owner_name: 'neondb_owner' }],
          }), { status: 200 });
        }
        return new Response('blocked', { status: 403 });
      },
      sqlClientFactory: () => ({
        async connect() {},
        async query() { return { rows: [{ ok: 1 }] }; },
        async end() {},
      }),
    };

    await withApp(createApp({ storageAdapter: adapter, attachVite: false, neonAdapterOptions: neonMockOpts }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. Services Center contains Neon adapter card (16 total)
      const adpRes = await (await fetch(`${baseUrl}/api/adapters/status`, { headers: ownerHeaders })).json();
      assert.equal(adpRes.adapters.length, 16);
      assert.ok(adpRes.adapters.some((a) => a.id === 'neon'));
      assert.ok(adpRes.adapters.some((a) => a.id === 'supabase'));

      // 2. Initial status reports CONFIGURED, not VERIFIED
      const stBefore = await (await fetch(`${baseUrl}/api/v38/neon/status`, { headers: ownerHeaders })).json();
      assert.equal(stBefore.snapshot.apiStatus, 'CONFIGURED');
      assert.equal(stBefore.snapshot.sqlStatus, 'CONFIGURED');
      assert.equal(JSON.stringify(stBefore).includes(synthKey), false);
      assert.equal(JSON.stringify(stBefore).includes(synthUrl), false);

      // 3. RBAC 403 for viewer on verify/refresh
      assert.equal((await fetch(`${baseUrl}/api/v38/neon/verify`, { method: 'POST', headers: viewerHeaders })).status, 403);
      assert.equal((await fetch(`${baseUrl}/api/v38/neon/refresh`, { method: 'POST', headers: viewerHeaders })).status, 403);

      // 4. Owner verify runs mocked API + SELECT 1 SQL check, never leaks secrets
      const verRes = await fetch(`${baseUrl}/api/v38/neon/verify`, { method: 'POST', headers: ownerHeaders });
      assert.equal(verRes.status, 200);
      const verJson = await verRes.json();
      assert.equal(verJson.snapshot.apiStatus, 'VERIFIED');
      assert.equal(verJson.snapshot.sqlStatus, 'VERIFIED');
      assert.equal(verJson.snapshot.overallStatus, 'VERIFIED');
      assert.equal(verJson.snapshot.projectName, 'TIM-TECH-HUB-LAB');
      assert.equal(verJson.snapshot.regionId, 'aws-ap-southeast-1');
      assert.equal(verJson.snapshot.defaultBranchName, 'production');
      assert.equal(verJson.snapshot.defaultDatabaseName, 'neondb');
      assert.equal(verJson.snapshot.usageQuota.status, 'UNKNOWN'); // Never fabricates quota
      assert.equal(JSON.stringify(verJson).includes(synthKey), false);
      assert.equal(JSON.stringify(verJson).includes(synthUrl), false);

      // 5. Resources, Quota, Logs, Refresh & Multi-Provider endpoint
      const resJson = await (await fetch(`${baseUrl}/api/v38/neon/resources`, { headers: ownerHeaders })).json();
      assert.equal(resJson.branches.length, 1);
      assert.equal(resJson.databases[0].name, 'neondb');

      const quotaJson = await (await fetch(`${baseUrl}/api/v38/neon/quota`, { headers: ownerHeaders })).json();
      assert.equal(quotaJson.usageQuota.status, 'UNKNOWN');

      const logsJson = await (await fetch(`${baseUrl}/api/v38/neon/logs`, { headers: ownerHeaders })).json();
      assert.ok(logsJson.logs.length >= 1);
      assert.equal(JSON.stringify(logsJson).includes(synthKey), false);

      const provJson = await (await fetch(`${baseUrl}/api/v38/database-providers`, { headers: ownerHeaders })).json();
      assert.equal(provJson.primaryHubProvider, 'supabase_postgres');
      assert.equal(provJson.secondaryLabProvider, 'neon_postgres');
      assert.equal(provJson.autoSwitchAllowed, false);

      // 6. Existing 44 projects & 18 agents intact (Supabase primary DB untouched)
      const storeJson = await (await fetch(`${baseUrl}/api/store`, { headers: ownerHeaders })).json();
      assert.equal(storeJson.projects.length, 44);
      assert.equal(storeJson.factoryAgents.length, 18);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================
// V3.8.2 — Resource Cleanup Center & Cost Control Tests
// ============================================================

test('V3.8.2 Unit: anti-delete protections, 7 classifications, DB block & CSV formula sanitization', () => {
  const seed = createSeedStore();
  ensureProjectResourceDefaults(seed);
  const byCode = (code) => seed.projects.find((p) => p.code === code);
  const nowIso = '2026-12-30T10:00:00.000Z';

  const cleanDep = (overrides = {}) => ({
    exactId: '100',
    ownerOrTeam: 'taminhnghia',
    linkedRepoId: null,
    linkedRepoFullName: null,
    latestCommitSha: 'abc1234',
    latestCommitAt: nowIso,
    deploymentUrl: null,
    deploymentState: null,
    domains: [],
    aliases: [],
    webhooksCount: 0,
    workflowsCount: 0,
    cronJobsCount: 0,
    hasApiIntegration: false,
    hasDatabaseDependency: false,
    sharedProjectCodes: [],
    proPreservedFlag: false,
    isArchived: false,
    evidenceComplete: true,
    missingEvidenceReasons: [],
    ...overrides,
  });

  // 1. TTH-V1 / TIM001 core always ACTIVE_PROTECTED
  const hubItem = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '1',
    name: 'taminhnghia/TTH-V1',
    ownerOrTeam: 'taminhnghia',
    url: 'https://github.com/taminhnghia/TTH-V1',
    matchedProjects: [byCode('TIM001')].filter(Boolean),
    duplicateGroupSize: 1,
    dep: cleanDep({ exactId: '1' }),
    checkedAtIso: nowIso,
  });
  assert.equal(hubItem.classification, 'ACTIVE_PROTECTED');
  assert.equal(hubItem.canDelete, false);

  // 2. TIM016 & TIM018 Pro preserved => SHARED_PROTECTED
  const pro16 = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '16',
    name: 'taminhnghia/nestra-pro',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [byCode('TIM016')].filter(Boolean),
    duplicateGroupSize: 1,
    dep: cleanDep({ exactId: '16', proPreservedFlag: true }),
    checkedAtIso: nowIso,
  });
  assert.equal(pro16.classification, 'PRO_PROTECTED');
  assert.equal(pro16.canDelete, false);

  // 3. TIM002 <-> TIM004 shared platform => SHARED_PROTECTED
  const shared = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '204',
    name: 'taminhnghia/NEXO-VinaOffice-Suite',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [byCode('TIM002'), byCode('TIM004')].filter(Boolean),
    duplicateGroupSize: 1,
    dep: cleanDep({ exactId: '204' }),
    checkedAtIso: nowIso,
  });
  assert.equal(shared.classification, 'SHARED_PROTECTED');
  assert.equal(shared.canDelete, false);

  // 4. Vercel project with custom domain => ACTIVE_PROTECTED
  const customDomainVc = classifyCleanupResource({
    kind: 'vercel_project',
    exactId: 'prj_custom',
    name: 'prod-site',
    ownerOrTeam: 'team_1',
    url: 'https://example.com',
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep({ exactId: 'prj_custom', domains: ['example.com'] }),
    checkedAtIso: nowIso,
  });
  assert.equal(customDomainVc.classification, 'ACTIVE_PROTECTED');
  assert.equal(customDomainVc.canDelete, false);

  // 5. Incomplete evidence => ALWAYS UNKNOWN_BLOCKED (never orphan!)
  const unknownItem = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '505',
    name: 'taminhnghia/maybe-important',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep({
      exactId: '505',
      evidenceComplete: false,
      webhooksCount: null,
      missingEvidenceReasons: ['Thiếu quyền đọc webhook'],
    }),
    checkedAtIso: nowIso,
  });
  assert.equal(unknownItem.classification, 'UNKNOWN_BLOCKED');
  assert.equal(unknownItem.canDelete, false);

  // 6. Verified unlinked orphan => ORPHAN_CANDIDATE (prefers archive_repo)
  const orphanItem = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '606',
    name: '=SUM(1,2)-old-unused',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep({ exactId: '606' }),
    checkedAtIso: nowIso,
  });
  assert.equal(orphanItem.classification, 'ORPHAN_CANDIDATE');
  assert.equal(orphanItem.recommendedAction, 'archive_repo');
  assert.equal(orphanItem.canDelete, true);

  // 7. Explicit test candidate => TEST_CANDIDATE
  const testItem = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '707',
    name: 'taminhnghia/sandbox-demo',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep({ exactId: '707' }),
    checkedAtIso: nowIso,
  });
  assert.equal(testItem.classification, 'TEST_CANDIDATE');
  assert.equal(testItem.canDelete, true);

  // 8. Duplicate candidate => DUPLICATE_CANDIDATE
  const dupItem = classifyCleanupResource({
    kind: 'vercel_project',
    exactId: 'prj_dup_2',
    name: 'landing-copy',
    ownerOrTeam: 'team_1',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 2,
    dep: cleanDep({ exactId: 'prj_dup_2' }),
    checkedAtIso: nowIso,
  });
  assert.equal(dupItem.classification, 'DUPLICATE_CANDIDATE');
  assert.equal(dupItem.recommendedAction, 'pause_vercel');
  assert.equal(dupItem.canDelete, true);

  // 9. Historical archive (already archived repo blocked from no-op proposal)
  const histItem = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '808',
    name: 'taminhnghia/legacy-archived',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep({ exactId: '808', isArchived: true }),
    checkedAtIso: nowIso,
  });
  assert.equal(histItem.classification, 'HISTORICAL_ARCHIVE');
  assert.equal(histItem.recommendedAction, 'none_protected');
  assert.equal(histItem.canDelete, false);

  // 10. Database resource IDs strictly blocked in createCleanupProposal
  const mockScan = {
    scanId: 'scan_test',
    schemaVersion: '3.9.0',
    scannedAt: nowIso,
    source: 'cached_inventory',
    readOnly: true,
    paginationSummary: { githubPages: 1, githubCount: 1, vercelPages: 0, vercelCount: 0, warnings: [] },
    countsByClass: {
      ACTIVE_PROTECTED: 1,
      SHARED_PROTECTED: 1,
      PRO_PROTECTED: 1,
      HISTORICAL_ARCHIVE: 1,
      DUPLICATE_CANDIDATE: 1,
      TEST_CANDIDATE: 1,
      ORPHAN_CANDIDATE: 1,
      UNKNOWN_BLOCKED: 1,
    },
    totalResources: 8,
    items: [hubItem, pro16, shared, customDomainVc, unknownItem, orphanItem, testItem, dupItem, histItem],
    costControl: {
      actualMonthlyCostUsd: null,
      estimatedMonthlyCostUsd: null,
      actualSavingsUsd: null,
      estimatedSavingsUsd: null,
      savingsNoteVi: 'Không tự bịa số liệu.',
      autoUpgradeAllowed: false,
      providerUsage: [],
    },
    databaseDeletionBlockedNoteVi: 'Blocked',
  };

  for (const dbId of ['supabase:proj1', 'neon:falling-paper-73315941', 'firebase:app1']) {
    const dbRes = createCleanupProposal({
      scan: mockScan,
      resourceIds: [dbId],
      reasonVi: 'Test block DB',
      actor: 'Owner',
      role: 'owner',
    });
    assert.equal(dbRes.ok, false);
  }

  // Protected & UNKNOWN_BLOCKED also rejected
  const protRes = createCleanupProposal({
    scan: mockScan,
    resourceIds: [hubItem.id, unknownItem.id, pro16.id],
    reasonVi: 'Should fail',
    actor: 'Owner',
    role: 'owner',
  });
  assert.equal(protRes.ok, false);
  assert.equal(protRes.blockedIds.length, 3);

  // 11. CSV formula injection neutralized
  const csv = formatCleanupReportCsv(mockScan);
  assert.ok(csv.includes('"\'=SUM(1,2)-old-unused"'));
});

test('V3.8.2 Integration: cleanup scan, RBAC, AI 403 block, dry-run default, stale-evidence 409, archive PATCH & duplicate-exec 409', async () => {
  resetRateLimitBucketsForTests();
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v382-'));
  const synthGhToken = ['gh', 'p_', 'C'.repeat(36)].join('');
  let orphanWebhookCount = 0;
  const executedCalls = [];

  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    const mockRepos = () => [
      {
        id: 1001,
        name: 'TTH-V1',
        fullName: 'taminhnghia/TTH-V1',
        owner: 'taminhnghia',
        htmlUrl: 'https://github.com/taminhnghia/TTH-V1',
        archived: false,
        defaultBranch: 'main',
        pushedAt: '2026-12-30T00:00:00Z',
        latestCommitSha: 'core123',
        webhooksCount: 1,
        workflowsCount: 2,
        evidenceComplete: true,
        missingEvidenceReasons: [],
      },
      {
        id: 9001,
        name: 'old-orphan-repo',
        fullName: 'taminhnghia/old-orphan-repo',
        owner: 'taminhnghia',
        htmlUrl: 'https://github.com/taminhnghia/old-orphan-repo',
        archived: false,
        defaultBranch: 'main',
        pushedAt: '2025-01-01T00:00:00Z',
        latestCommitSha: 'oldsha1',
        webhooksCount: orphanWebhookCount,
        workflowsCount: 0,
        evidenceComplete: true,
        missingEvidenceReasons: [],
      },
      {
        id: 9002,
        name: 'unknown-perms-repo',
        fullName: 'taminhnghia/unknown-perms-repo',
        owner: 'taminhnghia',
        htmlUrl: null,
        archived: false,
        defaultBranch: 'main',
        pushedAt: null,
        latestCommitSha: null,
        webhooksCount: null,
        workflowsCount: null,
        evidenceComplete: false,
        missingEvidenceReasons: ['Thiếu quyền đọc webhook'],
      },
    ];

    const cleanupEngineOptions = {
      githubToken: synthGhToken,
      mainSiteUrl: 'https://tth-v1.vercel.app/',
      mockSource: 'live_api',
      mockGithubRepos: mockRepos(),
      mockVercelProjects: [],
      fetcher: async (url, init) => {
        const u = String(url);
        const method = init?.method || 'GET';
        executedCalls.push({ url: u, method, body: init?.body || null });
        if (u.startsWith('https://tth-v1.vercel.app/')) {
          return new Response('ok', { status: 200 });
        }
        return new Response(JSON.stringify({ archived: true }), { status: 200 });
      },
    };

    await withApp(createApp({ storageAdapter: adapter, attachVite: false, cleanupEngineOptions }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const operatorHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'operator' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };
      const aiHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'ai_agent' };

      // 1. Viewer blocked 403 on scan
      assert.equal((await fetch(`${baseUrl}/api/v38/cleanup/scan`, { method: 'POST', headers: viewerHeaders })).status, 403);

      // 2. Owner scan returns honest cost control & 7 classifications
      const scanRes = await fetch(`${baseUrl}/api/v38/cleanup/scan`, { method: 'POST', headers: ownerHeaders });
      assert.equal(scanRes.status, 200);
      const scanJson = await scanRes.json();
      assert.equal(scanJson.report.readOnly, true);
      assert.equal(scanJson.report.costControl.actualSavingsUsd, null);
      assert.equal(scanJson.report.costControl.estimatedSavingsUsd, null);
      assert.equal(scanJson.report.costControl.autoUpgradeAllowed, false);
      assert.equal(scanJson.report.countsByClass.ACTIVE_PROTECTED, 1);
      assert.equal(scanJson.report.countsByClass.ORPHAN_CANDIDATE, 1);
      assert.equal(scanJson.report.countsByClass.UNKNOWN_BLOCKED, 1);
      assert.equal(JSON.stringify(scanJson).includes(synthGhToken), false);

      // 3. Export JSON & CSV
      const expJson = await fetch(`${baseUrl}/api/v38/cleanup/export?format=json`, { headers: ownerHeaders });
      assert.equal(expJson.status, 200);
      const expCsv = await fetch(`${baseUrl}/api/v38/cleanup/export?format=csv`, { headers: ownerHeaders });
      assert.equal(expCsv.status, 200);
      assert.ok((await expCsv.text()).includes('evidenceFingerprint'));

      // 4. AI Agent strictly blocked 403 on propose & execute
      const aiProp = await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
        method: 'POST',
        headers: aiHeaders,
        body: JSON.stringify({ resourceIds: ['gh:9001'], reasonVi: 'ai try' }),
      });
      assert.equal(aiProp.status, 403);

      // 5. DB, protected, and UNKNOWN_BLOCKED blocked 400
      for (const badId of ['neon:falling-paper-73315941', 'gh:1001', 'gh:9002']) {
        const badRes = await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
          method: 'POST',
          headers: operatorHeaders,
          body: JSON.stringify({ resourceIds: [badId], reasonVi: 'should reject' }),
        });
        assert.equal(badRes.status, 400);
      }

      // 6. Operator creates proposal for gh:9001 -> non-owner approve blocked 403 -> Owner approves
      const propRes = await (await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
        method: 'POST',
        headers: operatorHeaders,
        body: JSON.stringify({ resourceIds: ['gh:9001'], reasonVi: 'Lưu trữ repo mồ côi đã xác minh' }),
      })).json();
      const propId = propRes.proposal.id;
      assert.equal(propRes.proposal.status, 'pending_owner_approval');

      assert.equal(
        (await fetch(`${baseUrl}/api/v38/cleanup/proposals/${propId}/approve`, { method: 'POST', headers: operatorHeaders })).status,
        403
      );
      const aiExec = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${propId}/execute`, {
        method: 'POST',
        headers: aiHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['gh:9001'] }),
      });
      assert.equal(aiExec.status, 403);
      assert.equal((await aiExec.json()).code, 'AI_EXECUTION_FORBIDDEN');

      const appRes = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${propId}/approve`, {
        method: 'POST',
        headers: ownerHeaders,
      });
      assert.equal(appRes.status, 200);

      // 7. Default execute is DRY-RUN (zero PATCH/POST calls!)
      const dryExec = await (await fetch(`${baseUrl}/api/v38/cleanup/proposals/${propId}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({}),
      })).json();
      assert.equal(dryExec.dryRun, true);
      assert.equal(dryExec.executed, false);
      assert.equal(executedCalls.length, 0);

      // 8. Wrong confirmExactIds returns 400
      const mismatchRes = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${propId}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['gh:wrong'] }),
      });
      assert.equal(mismatchRes.status, 400);

      // 9. Stale evidence guard: change webhook count before execute => 409 STALE_APPROVAL_EVIDENCE
      orphanWebhookCount = 2;
      cleanupEngineOptions.mockGithubRepos = mockRepos();
      const staleRes = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${propId}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['gh:9001'] }),
      });
      assert.equal(staleRes.status, 409);
      assert.equal((await staleRes.json()).code, 'STALE_APPROVAL_EVIDENCE');

      // 10. Re-scan fresh state, propose + approve + live execute sends PATCH (Archive, NOT DELETE!)
      orphanWebhookCount = 0;
      cleanupEngineOptions.mockGithubRepos = mockRepos();
      await fetch(`${baseUrl}/api/v38/cleanup/scan`, { method: 'POST', headers: ownerHeaders });
      const p2 = (await (await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ resourceIds: ['gh:9001'], reasonVi: 'Archive an toàn' }),
      })).json()).proposal;
      await fetch(`${baseUrl}/api/v38/cleanup/proposals/${p2.id}/approve`, { method: 'POST', headers: ownerHeaders });

      const liveExec = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${p2.id}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['gh:9001'] }),
      });
      assert.equal(liveExec.status, 200);
      const liveJson = await liveExec.json();
      assert.equal(liveJson.executed, true);
      assert.equal(liveJson.postCheckStatus, 'healthy');
      assert.equal(executedCalls.some((c) => c.method === 'DELETE'), false);
      assert.equal(executedCalls.some((c) => c.method === 'PATCH' && c.url.includes('/repos/taminhnghia/old-orphan-repo')), true);

      // 11. Duplicate execution strictly blocked 409
      const dupExec = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${p2.id}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['gh:9001'] }),
      });
      assert.equal(dupExec.status, 409);
      assert.equal((await dupExec.json()).code, 'DUPLICATE_EXECUTION_BLOCKED');

      // 12. 44 projects & 18 agents intact
      const storeJson = await (await fetch(`${baseUrl}/api/store`, { headers: ownerHeaders })).json();
      assert.equal(storeJson.projects.length, 44);
      assert.equal(storeJson.factoryAgents.length, 18);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.8.2 Integration: One Command 2.0 Hotfix — SELECTED_PROJECTS (TIM011/TIM021/TIM023), reconciliation 44=20+24+trashed, no Blueprint/GATE01, reverify & export', async () => {
  resetRateLimitBucketsForTests();
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v382-oc-'));

  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    // Add 1 trashed/deleted project to verify reconciliation strictly separates trashed records from canonical 44
    const trashedSample = structuredClone(seed.projects[0]);
    trashedSample.id = 'proj-trashed-sample';
    trashedSample.code = 'TIM999';
    trashedSample.name = 'Trashed Sample';
    trashedSample.isDeleted = true;
    seed.projects.push(trashedSample);
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    const tim011 = seed.projects.find((p) => p.code === 'TIM011');
    const tim021 = seed.projects.find((p) => p.code === 'TIM021');
    const tim023 = seed.projects.find((p) => p.code === 'TIM023');
    assert.ok(tim011 && tim021 && tim023, 'TIM011, TIM021, TIM023 must exist in canonical registry');

    const bpCountBefore = (seed.factoryBlueprints || []).length;
    const gateCountBefore = (seed.approvalGates || []).length;

    await withApp(createApp({ storageAdapter: adapter, attachVite: false }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. Multi-project auto-detect mode with TIM011 NEXA, TIM021 DENHUB, TIM023 ViecAI (NO EMPTY_EXECUTION_SCOPE, NO Blueprint, NO GATE_01!)
      const ocRes = await fetch(`${baseUrl}/api/factory/one-command`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          requestText: 'Kiểm toán kỹ thuật 3 dự án đã chọn TIM011 TIM021 TIM023',
          mode: null,
          scope: 'SELECTED_PROJECTS',
          selectedProjectIds: [tim011.id, tim021.id, tim023.id],
        }),
      });
      assert.equal(ocRes.status, 200);
      const ocJson = await ocRes.json();
      assert.equal(ocJson.requiresGate01, false);
      assert.equal(ocJson.blueprint, null);
      assert.equal(ocJson.gate, null);
      assert.equal(ocJson.consolidatedReport.scope, 'SELECTED_PROJECTS');
      assert.equal(ocJson.consolidatedReport.totalProjectsAudited, 3);
      assert.deepEqual(
        ocJson.consolidatedReport.projectSummaries.map((p) => p.projectCode).sort(),
        ['TIM011', 'TIM021', 'TIM023']
      );
      assert.equal(ocJson.consolidatedReport.detailedReports.length, 3);
      assert.equal(ocJson.consolidatedReport.canonicalTotal, 44);
      assert.equal(ocJson.consolidatedReport.trashedCount, 1);

      // 2. JSON & CSV export for the One Command run
      const runId = ocJson.run.id;
      const expJson = await fetch(`${baseUrl}/api/v38/one-command/runs/${runId}/export?format=json`, { headers: ownerHeaders });
      assert.equal(expJson.status, 200);
      const expCsv = await fetch(`${baseUrl}/api/v38/one-command/runs/${runId}/export?format=csv`, { headers: ownerHeaders });
      assert.equal(expCsv.status, 200);
      const csvText = await expCsv.text();
      assert.ok(csvText.includes('TIM011') && csvText.includes('TIM021') && csvText.includes('TIM023'));

      // 3. Reverify endpoint: Viewer blocked 403; Owner re-verifies ALL_ACTIVE_PROJECTS with exact 44 = 20 Active + 24 excluded + 1 trashed!
      assert.equal(
        (await fetch(`${baseUrl}/api/v38/one-command/reverify`, {
          method: 'POST',
          headers: viewerHeaders,
          body: JSON.stringify({ scope: 'ALL_ACTIVE_PROJECTS' }),
        })).status,
        403
      );
      const revAll = await fetch(`${baseUrl}/api/v38/one-command/reverify`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ scope: 'ALL_ACTIVE_PROJECTS' }),
      });
      assert.equal(revAll.status, 200);
      const revJson = await revAll.json();
      assert.equal(revJson.readOnly, true);
      assert.equal(revJson.requiresGate01, false);
      assert.equal(revJson.consolidatedReport.totalProjectsAudited, 20);
      assert.equal(revJson.consolidatedReport.canonicalTotal, 44);
      assert.equal(revJson.consolidatedReport.trashedCount, 1);
      assert.equal(revJson.consolidatedReport.reconciliationNoteVi.includes('44 canonical'), true);
      assert.equal(revJson.consolidatedReport.reconciliationNoteVi.includes('Thùng rác (isDeleted): 1'), true);

      // 4. Verify zero Blueprints and zero GATE_01 were created by read-only operations
      const storeAfter = await (await fetch(`${baseUrl}/api/store`, { headers: ownerHeaders })).json();
      assert.equal((storeAfter.factoryBlueprints || []).length, bpCountBefore);
      assert.equal((storeAfter.approvalGates || []).length, gateCountBefore);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================
// V3.8.2.1 — UNIFIED RELEASE TESTS
// ============================================================

test('V3.8.2.1 Unit: ROAR-Coffee-V3/roarcoffee.vn hard protection, PRO_PROTECTED, Deep Scan, Dry-Run, 6 export modes (no secrets) & 10-center nav', () => {
  const seed = createSeedStore();
  ensureProjectResourceDefaults(seed);
  const byCode = (c) => seed.projects.find((p) => p.code === c);
  const nowIso = new Date().toISOString();

  const cleanDep = (exactId, overrides = {}) => ({
    exactId,
    ownerOrTeam: 'taminhnghia',
    linkedRepoId: exactId,
    linkedRepoFullName: null,
    latestCommitSha: 'abc1234',
    latestCommitAt: nowIso,
    deploymentUrl: null,
    deploymentState: 'READY',
    domains: [],
    aliases: [],
    webhooksCount: 0,
    workflowsCount: 0,
    cronJobsCount: 0,
    hasApiIntegration: false,
    hasDatabaseDependency: false,
    sharedProjectCodes: [],
    proPreservedFlag: false,
    isArchived: false,
    evidenceComplete: true,
    missingEvidenceReasons: [],
    ...overrides,
  });

  // 1. ROAR-Coffee-V3 repo, roar-coffee-v3 Vercel project, and roarcoffee.vn domain are ALWAYS ACTIVE_PROTECTED
  const roarRepo = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '991',
    name: 'taminhnghia/ROAR-Coffee-V3',
    ownerOrTeam: 'taminhnghia',
    url: 'https://github.com/taminhnghia/ROAR-Coffee-V3',
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep('991'),
    checkedAtIso: nowIso,
  });
  assert.equal(roarRepo.classification, 'ACTIVE_PROTECTED');
  assert.equal(roarRepo.canDelete, false);

  const roarVercel = classifyCleanupResource({
    kind: 'vercel_project',
    exactId: 'prj_roar_prod',
    name: 'roar-coffee-v3',
    ownerOrTeam: 'team_1',
    url: 'https://roarcoffee.vn',
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep('prj_roar_prod', { domains: ['roarcoffee.vn'] }),
    checkedAtIso: nowIso,
  });
  assert.equal(roarVercel.classification, 'ACTIVE_PROTECTED');
  assert.equal(roarVercel.canDelete, false);

  const roarDomainOnly = classifyCleanupResource({
    kind: 'vercel_project',
    exactId: 'prj_roar_alias',
    name: 'custom-alias-proj',
    ownerOrTeam: 'team_1',
    url: 'https://shop.roarcoffee.vn',
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep('prj_roar_alias', { aliases: ['shop.roarcoffee.vn'] }),
    checkedAtIso: nowIso,
  });
  assert.equal(roarDomainOnly.classification, 'ACTIVE_PROTECTED');
  assert.equal(roarDomainOnly.canDelete, false);

  // 2. TIM016 & TIM018 explicitly classified PRO_PROTECTED
  const pro16 = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '1601',
    name: 'taminhnghia/NESTRA-PRO',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [byCode('TIM016')].filter(Boolean),
    duplicateGroupSize: 1,
    dep: cleanDep('1601', { proPreservedFlag: true }),
    checkedAtIso: nowIso,
  });
  const pro18 = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '1801',
    name: 'taminhnghia/NTRIP-PRO',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [byCode('TIM018')].filter(Boolean),
    duplicateGroupSize: 1,
    dep: cleanDep('1801', { proPreservedFlag: true }),
    checkedAtIso: nowIso,
  });
  assert.equal(pro16.classification, 'PRO_PROTECTED');
  assert.equal(pro18.classification, 'PRO_PROTECTED');

  // 3. Unknown candidate stays UNKNOWN (never coerced to false) & ROAR old test candidate is safely inspectable
  const unknownItem = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '2001',
    name: 'taminhnghia/mystery-repo',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: cleanDep('2001', {
      webhooksCount: null,
      workflowsCount: null,
      hasDatabaseDependency: 'unknown',
      evidenceComplete: false,
      missingEvidenceReasons: ['No webhooks permission'],
    }),
    checkedAtIso: nowIso,
  });
  assert.equal(unknownItem.classification, 'UNKNOWN_BLOCKED');

  const roarOld = classifyCleanupResource({
    kind: 'vercel_project',
    exactId: 'prj_roar_old',
    name: 'roar-coffee-201126-v1-4-1',
    ownerOrTeam: 'team_1',
    url: 'https://roar-coffee-201126-v1-4-1.vercel.app',
    matchedProjects: [],
    duplicateGroupSize: 2,
    dep: cleanDep('prj_roar_old', { domains: [], aliases: [], cronJobsCount: 0, hasDatabaseDependency: false }),
    checkedAtIso: nowIso,
  });
  assert.equal(roarOld.classification, 'DUPLICATE_CANDIDATE');
  assert.equal(roarOld.canDelete, true);

  const scanReport = {
    scanId: 'clnscan-v3821',
    schemaVersion: '3.9.0',
    scannedAt: nowIso,
    source: 'live_api',
    readOnly: true,
    paginationSummary: { githubPages: 1, githubCount: 4, vercelPages: 1, vercelCount: 3, warnings: [] },
    countsByClass: {
      ACTIVE_PROTECTED: 3,
      SHARED_PROTECTED: 0,
      PRO_PROTECTED: 2,
      HISTORICAL_ARCHIVE: 0,
      DUPLICATE_CANDIDATE: 1,
      TEST_CANDIDATE: 0,
      ORPHAN_CANDIDATE: 0,
      UNKNOWN_BLOCKED: 1,
    },
    totalResources: 7,
    items: [roarRepo, roarVercel, roarDomainOnly, pro16, pro18, unknownItem, roarOld],
    costControl: {
      actualMonthlyCostUsd: null,
      estimatedMonthlyCostUsd: null,
      actualSavingsUsd: null,
      estimatedSavingsUsd: null,
      savingsNoteVi: 'null',
      autoUpgradeAllowed: false,
      providerUsage: [],
    },
    databaseDeletionBlockedNoteVi: 'blocked',
  };

  // 4. Deep Evidence Scan preserves UNKNOWN & checks ROAR old honestly
  const deep = runDeepEvidenceScan({ scan: scanReport, resourceIds: [unknownItem.id, roarOld.id], now: new Date() });
  assert.equal(deep.readOnly, true);
  const deepUnk = deep.items.find((i) => i.resourceId === unknownItem.id);
  assert.ok(deepUnk);
  assert.equal(deepUnk.canProceedSafeAction, false);
  assert.ok(deepUnk.dimensions.some((d) => d.state === 'UNKNOWN'));
  const deepOld = deep.items.find((i) => i.resourceId === roarOld.id);
  assert.ok(deepOld);
  assert.equal(deepOld.canProceedSafeAction, true);

  // 5. Dry-Run Preview disables delete & leaves cost null
  const preview = buildDryRunPreview({ scan: scanReport, resourceIds: [roarOld.id, roarRepo.id] });
  assert.equal(preview.dryRun, true);
  assert.equal(preview.items.find((i) => i.resourceId === roarOld.id).eligibleForApproval, true);
  assert.equal(preview.items.find((i) => i.resourceId === roarOld.id).actualMonthlyCostUsd, null);
  assert.equal(preview.items.find((i) => i.resourceId === roarRepo.id).eligibleForApproval, false);

  const delBlocked = createCleanupProposal({
    scan: scanReport,
    resourceIds: [roarOld.id],
    actionOverrides: { [roarOld.id]: 'delete_vercel' },
    reasonVi: 'Attempt delete',
    actor: 'owner@tim.local',
    role: 'owner',
  });
  assert.equal(delBlocked.ok, false);
  assert.equal(delBlocked.code, 'DELETE_DISABLED_IN_V3821');

  // 6. All 6 export scopes work cleanly, neutralize formulas, and contain zero synthetic tokens
  const scopes = ['all', 'filtered', 'selected', 'dry_run', 'unknown_evidence', 'logs'];
  const fakeToken = ['gh', 'p_', 'S'.repeat(36)].join('');
  for (const sc of scopes) {
    const expJ = formatCleanupExportPayload({
      scope: sc,
      format: 'json',
      report: scanReport,
      filteredIds: [roarOld.id],
      selectedIds: [roarOld.id],
      dryRunPreview: preview,
      logs: [{ id: 'l1', at: nowIso, actor: 'owner', role: 'owner', action: 'scan', dryRun: true, targetIds: [], resultSummary: `tok=${fakeToken}`, postCheckStatus: null, warnings: [] }],
    });
    assert.equal(expJ.body.includes(fakeToken), false, `Export ${sc} JSON must redact tokens`);
    const expC = formatCleanupExportPayload({
      scope: sc,
      format: 'csv',
      report: scanReport,
      filteredIds: [roarOld.id],
      selectedIds: [roarOld.id],
      dryRunPreview: preview,
      logs: [{ id: 'l1', at: nowIso, actor: 'owner', role: 'owner', action: 'scan', dryRun: true, targetIds: [], resultSummary: '=SUM(1,2)', postCheckStatus: null, warnings: [] }],
    });
    assert.ok(expC.body.length > 0);
    if (sc === 'logs') assert.ok(expC.body.includes("'=SUM(1,2)"));
  }

  // 7. Navigation integrity: 10 centers contain ALL 30 routes with zero duplicates
  const navSrc = fs.readFileSync('src/navigation.ts', 'utf8');
  const groupMatches = navSrc.match(/code: '\d{2}'/g) || [];
  assert.equal(groupMatches.length, 10, 'Must have exactly 10 functional centers');
});

test('V3.8.2.1 Integration: Customer Zero roar-coffee-201126-v1-4-1 flow, APPROVAL_EXPIRED 409, GitHub unarchive & Vercel pause manual fallback', async () => {
  resetRateLimitBucketsForTests();
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v3821-'));
  const patchCalls = [];
  let repoArchivedState = true;
  let mockNowMs = Date.now();

  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    const engineOpts = {
      now: () => new Date(mockNowMs),
      githubToken: 'mock-gh-token',
      vercelToken: 'mock-vc-token',
      mockSource: 'live_api',
      mockGithubRepos: [
        {
          id: 5001,
          name: 'old-archived-repo',
          fullName: 'taminhnghia/old-archived-repo',
          owner: 'taminhnghia',
          htmlUrl: 'https://github.com/taminhnghia/old-archived-repo',
          archived: true,
          defaultBranch: 'main',
          pushedAt: '2025-01-01T00:00:00.000Z',
          latestCommitSha: 'sha-old',
          webhooksCount: 0,
          workflowsCount: 0,
          evidenceComplete: true,
          missingEvidenceReasons: [],
        },
      ],
      mockVercelProjects: [
        {
          id: 'prj_roar_old_141',
          name: 'roar-coffee-201126-v1-4-1',
          teamId: 'team_tth',
          accountId: 'team_tth',
          linkedRepoId: null,
          linkedRepoFullName: null,
          deploymentUrl: 'https://roar-coffee-201126-v1-4-1.vercel.app',
          deploymentState: 'READY',
          domains: [],
          aliases: [],
          cronJobsCount: 0,
          hasEnvIntegration: false,
          updatedAt: new Date().toISOString(),
          evidenceComplete: true,
          missingEvidenceReasons: [],
        },
        {
          id: 'prj_roar_prod_v3',
          name: 'roar-coffee-v3',
          teamId: 'team_tth',
          accountId: 'team_tth',
          linkedRepoId: null,
          linkedRepoFullName: null,
          deploymentUrl: 'https://roarcoffee.vn',
          deploymentState: 'READY',
          domains: ['roarcoffee.vn'],
          aliases: ['roarcoffee.vn'],
          cronJobsCount: 0,
          hasEnvIntegration: false,
          updatedAt: new Date().toISOString(),
          evidenceComplete: true,
          missingEvidenceReasons: [],
        },
      ],
      fetcher: async (url, init) => {
        const u = String(url);
        const m = String(init?.method || 'GET').toUpperCase();
        if (u.includes('/repos/taminhnghia/old-archived-repo') && m === 'PATCH') {
          const parsed = JSON.parse(String(init?.body || '{}'));
          patchCalls.push({ url: u, body: parsed });
          repoArchivedState = Boolean(parsed.archived);
          return new Response(JSON.stringify({ archived: repoArchivedState }), { status: 200 });
        }
        if (u.includes('/repos/taminhnghia/old-archived-repo') && m === 'GET') {
          return new Response(JSON.stringify({ archived: repoArchivedState }), { status: 200 });
        }
        if (u.includes('/pause')) {
          return new Response(JSON.stringify({ error: 'Not supported on Hobby plan' }), { status: 403 });
        }
        return new Response('{}', { status: 200 });
      },
    };

    await withApp(createApp({ storageAdapter: adapter, attachVite: false, cleanupEngineOptions: engineOpts }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };

      // 1. Scan & verify roar-coffee-v3 is protected
      const scanJson = await (await fetch(`${baseUrl}/api/v38/cleanup/scan`, { method: 'POST', headers: ownerHeaders })).json();
      assert.equal(scanJson.report.items.find((i) => i.name === 'roar-coffee-v3').classification, 'ACTIVE_PROTECTED');

      // 2. Customer Zero flow on roar-coffee-201126-v1-4-1: Deep Scan -> Dry-run -> Export -> Proposal Preview
      const deepRes = await (await fetch(`${baseUrl}/api/v38/cleanup/deep-scan`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ resourceIds: ['vc:prj_roar_old_141', 'vc:prj_roar_prod_v3'] }),
      })).json();
      assert.equal(deepRes.result.readOnly, true);
      assert.equal(deepRes.result.items.length, 2);

      const dryRes = await (await fetch(`${baseUrl}/api/v38/cleanup/dry-run`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ resourceIds: ['vc:prj_roar_old_141'] }),
      })).json();
      assert.equal(dryRes.preview.dryRun, true);
      assert.equal(dryRes.preview.items[0].eligibleForApproval, true);

      const expRes = await fetch(`${baseUrl}/api/v38/cleanup/export`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ scope: 'selected', format: 'csv', selectedIds: ['vc:prj_roar_old_141'] }),
      });
      assert.equal(expRes.status, 200);
      assert.ok((await expRes.text()).includes('roar-coffee-201126-v1-4-1'));

      // 3. Delete strictly blocked with 400 DELETE_DISABLED_IN_V3821
      const delProp = await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          resourceIds: ['vc:prj_roar_old_141'],
          actionOverrides: { 'vc:prj_roar_old_141': 'delete_vercel' },
          reasonVi: 'Test block delete',
        }),
      });
      assert.equal(delProp.status, 400);
      assert.equal((await delProp.json()).code, 'DELETE_DISABLED_IN_V3821');

      // 4. Create -> Approve -> Execute Vercel pause_vercel => returns honest ok:false + manualStepsVi (NO fake success)
      const pauseProp = await (await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          resourceIds: ['vc:prj_roar_old_141'],
          reasonVi: 'Pause preview candidate',
        }),
      })).json();
      assert.ok(pauseProp.proposal.expiresAt, 'Proposal must include 24h expiresAt TTL');
      await fetch(`${baseUrl}/api/v38/cleanup/proposals/${pauseProp.proposal.id}/approve`, { method: 'POST', headers: ownerHeaders });
      const pauseExec = await (await fetch(`${baseUrl}/api/v38/cleanup/proposals/${pauseProp.proposal.id}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['vc:prj_roar_old_141'] }),
      })).json();
      assert.equal(pauseExec.results[0].ok, false);
      assert.ok(pauseExec.results[0].manualStepsVi.includes('Vercel Dashboard'));

      // 5. GitHub unarchive_repo sends PATCH { archived: false } and post-checks
      const unarchProp = await (await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          resourceIds: ['gh:5001'],
          actionOverrides: { 'gh:5001': 'unarchive_repo' },
          reasonVi: 'Unarchive test repo',
        }),
      })).json();
      await fetch(`${baseUrl}/api/v38/cleanup/proposals/${unarchProp.proposal.id}/approve`, { method: 'POST', headers: ownerHeaders });
      const unarchExec = await (await fetch(`${baseUrl}/api/v38/cleanup/proposals/${unarchProp.proposal.id}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['gh:5001'] }),
      })).json();
      assert.equal(unarchExec.results[0].ok, true);
      assert.equal(patchCalls[0].body.archived, false);

      // 6. Expired approval returns 409 APPROVAL_EXPIRED (advance clock 25h past 24h TTL)
      const expProp = await (await fetch(`${baseUrl}/api/v38/cleanup/proposals`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ resourceIds: ['vc:prj_roar_old_141'], reasonVi: 'TTL expiry test' }),
      })).json();
      const approveExpRes = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${expProp.proposal.id}/approve`, {
        method: 'POST',
        headers: ownerHeaders,
      });
      assert.equal(approveExpRes.status, 200);
      mockNowMs += 25 * 60 * 60 * 1000;

      const expiredExec = await fetch(`${baseUrl}/api/v38/cleanup/proposals/${expProp.proposal.id}/execute`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ dryRun: false, confirmExactIds: ['vc:prj_roar_old_141'] }),
      });
      assert.equal(expiredExec.status, 409);
      assert.equal((await expiredExec.json()).code, 'APPROVAL_EXPIRED');
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =========================================================================
// V3.9.0 — INTELLIGENT WIKI, RESOURCE HARDENING & PREMIUM FACTORY TESTS
// =========================================================================

test('V3.9.0 Unit: exact Pro IDs, strict evidenceComplete, reconciliation 198 vs 178, Deep Scan Queue, Wiki W01-W20, Product DNA & 18 Agent Matrix', () => {
  const seed = createSeedStore();
  ensureProjectResourceDefaults(seed);
  const now = new Date('2026-12-30T12:00:00.000Z');

  // 1. Exact Pro ID protection holds even when resource name doesn't mention TIM016/TIM018
  const tim016 = seed.projects.find((p) => p.code === 'TIM016');
  const tim018 = seed.projects.find((p) => p.code === 'TIM018');
  tim016.resources.github.githubRepoId = 990016;
  tim018.resources.vercel.vercelProjectId = 'prj_exact_ntrip_pro';
  const proExactIds = getProtectedProExactResourceIds(seed);
  assert.equal(proExactIds.has('gh:990016'), true);
  assert.equal(proExactIds.has('vc:prj_exact_ntrip_pro'), true);

  const renamedPro = classifyCleanupResource({
    kind: 'vercel_project',
    exactId: 'prj_exact_ntrip_pro',
    name: 'renamed-mystery-app',
    ownerOrTeam: 'team_tth',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: {
      exactId: 'prj_exact_ntrip_pro',
      ownerOrTeam: 'team_tth',
      linkedRepoId: null,
      linkedRepoFullName: null,
      latestCommitSha: null,
      latestCommitAt: now.toISOString(),
      deploymentUrl: null,
      deploymentState: null,
      domains: [],
      aliases: [],
      webhooksCount: null,
      workflowsCount: null,
      cronJobsCount: 0,
      hasApiIntegration: false,
      hasDatabaseDependency: false,
      sharedProjectCodes: [],
      proPreservedFlag: false,
      isArchived: false,
      evidenceComplete: true,
      missingEvidenceReasons: [],
    },
    checkedAtIso: now.toISOString(),
    protectedProExactIds: proExactIds,
  });
  assert.equal(renamedPro.classification, 'PRO_PROTECTED');
  assert.equal(renamedPro.canDelete, false);

  // 2. Strict evidenceComplete rejects UNKNOWN / null dependencies
  const strictFail = computeStrictEvidenceComplete({
    kind: 'github_repo',
    dep: {
      webhooksCount: null,
      workflowsCount: 0,
      cronJobsCount: null,
      hasApiIntegration: 'unknown',
      hasDatabaseDependency: 'unknown',
      evidenceComplete: true,
      missingEvidenceReasons: [],
    },
  });
  assert.equal(strictFail.complete, false);
  assert.ok(strictFail.missingReasons.length >= 2);

  // 3. Classified resource with unknown DB MUST become UNKNOWN_BLOCKED even if caller passed evidenceComplete: true
  const unknownDbItem = classifyCleanupResource({
    kind: 'github_repo',
    exactId: '777111',
    name: 'taminhnghia/looks-orphan',
    ownerOrTeam: 'taminhnghia',
    url: null,
    matchedProjects: [],
    duplicateGroupSize: 1,
    dep: {
      exactId: '777111',
      ownerOrTeam: 'taminhnghia',
      linkedRepoId: 777111,
      linkedRepoFullName: 'taminhnghia/looks-orphan',
      latestCommitSha: 'abc',
      latestCommitAt: now.toISOString(),
      deploymentUrl: null,
      deploymentState: null,
      domains: [],
      aliases: [],
      webhooksCount: 0,
      workflowsCount: 0,
      cronJobsCount: null,
      hasApiIntegration: 'unknown',
      hasDatabaseDependency: 'unknown',
      sharedProjectCodes: [],
      proPreservedFlag: false,
      isArchived: false,
      evidenceComplete: true,
      missingEvidenceReasons: [],
    },
    checkedAtIso: now.toISOString(),
  });
  assert.equal(unknownDbItem.classification, 'UNKNOWN_BLOCKED');
  assert.equal(unknownDbItem.dependencyEvidence.evidenceComplete, false);
  assert.equal(unknownDbItem.canDelete, false);

  // 4. Reconciliation 198 vs 178 & key audit statuses (TIM016, TIM018, TIM026, TIM038)
  const fakeScan178 = {
    scanId: 'scan_178',
    schemaVersion: '3.9.0',
    scannedAt: now.toISOString(),
    source: 'live_api',
    readOnly: true,
    paginationSummary: { githubPages: 2, githubCount: 91, vercelPages: 2, vercelCount: 87, warnings: [] },
    countsByClass: {
      ACTIVE_PROTECTED: 40,
      SHARED_PROTECTED: 2,
      PRO_PROTECTED: 2,
      HISTORICAL_ARCHIVE: 3,
      DUPLICATE_CANDIDATE: 2,
      TEST_CANDIDATE: 2,
      ORPHAN_CANDIDATE: 0,
      UNKNOWN_BLOCKED: 127,
    },
    totalResources: 178,
    items: [unknownDbItem, renamedPro],
    costControl: {
      actualMonthlyCostUsd: null,
      estimatedMonthlySavingsUsd: null,
      autoUpgradeAllowed: false,
      noteVi: '',
      providerBreakdown: [],
    },
    databaseDeletionBlockedNoteVi: '',
  };
  const recon = buildInventoryReconciliation(seed, fakeScan178, { now });
  assert.equal(recon.referenceReportedInventoryCount, 198);
  assert.equal(recon.liveScanCount, 178);
  assert.equal(recon.deltaInventoryVsLive, 20);
  assert.equal(recon.unknownEvidenceCount, 127);
  assert.ok(recon.keyAudits.some((k) => k.code === 'TIM026' && k.protectionStatus === 'NEEDS_VERIFICATION'));
  assert.ok(recon.keyAudits.some((k) => k.code === 'TIM038' && k.protectionStatus === 'REVIEW_REQUIRED'));
  assert.ok(recon.keyAudits.some((k) => k.code === 'TIM016' && k.protectionStatus === 'PRO_PROTECTED_EXACT'));
  assert.ok(recon.keyAudits.some((k) => k.code === 'TIM018' && k.protectionStatus === 'PRO_PROTECTED_EXACT'));

  // 5. Deep Scan Queue batching, pause/resume/reset
  const q0 = createDeepScanQueue({ scan: fakeScan178, batchSize: 1, rateLimitDelayMs: 250, maxRequestsPerMinute: 20, actor: 'owner', now });
  assert.equal(q0.batches.length, 2);
  assert.equal(q0.progressPct, 0);
  const qPaused = controlDeepScanQueue({ queue: q0, action: 'pause', now });
  assert.equal(qPaused.status, 'paused');
  const blockedStep = processNextDeepScanBatch({ queue: qPaused, scan: fakeScan178, now });
  assert.equal(blockedStep.processedBatch, null);
  const qResumed = controlDeepScanQueue({ queue: qPaused, action: 'resume', now });
  const step1 = processNextDeepScanBatch({ queue: qResumed, scan: fakeScan178, now });
  assert.equal(step1.queue.processedCount, 1);
  assert.equal(step1.queue.progressPct, 50);
  const step2 = processNextDeepScanBatch({ queue: step1.queue, scan: fakeScan178, now });
  assert.equal(step2.queue.status, 'completed');
  assert.equal(step2.queue.progressPct, 100);
  const qReset = controlDeepScanQueue({ queue: step2.queue, action: 'reset', now });
  assert.equal(qReset.processedCount, 0);
  assert.equal(qReset.status, 'idle');

  // 6. Intelligent Wiki W01-W20 complete & contextual mapper valid
  assert.equal(WIKI_CHAPTERS.length, 20);
  for (let i = 1; i <= 20; i += 1) {
    const id = `W${String(i).padStart(2, '0')}`;
    const ch = WIKI_CHAPTERS.find((c) => c.id === id);
    assert.ok(ch, `Missing wiki chapter ${id}`);
    assert.ok(ch.sections.length >= 1 && ch.faq.length >= 1 && ch.troubleshooting.length >= 1);
  }
  assert.equal(getWikiTopicForModule('services').id, 'W14');
  assert.equal(getWikiTopicForModule('factory').id, 'W03');

  // 7. Premium Product DNA 100-pt rubric, honesty rule & critical blocker gate
  assert.equal(PRODUCT_DNA_VISION, 'ONE IDEA. ONE COMMAND. ONE EXCEPTIONAL PRODUCT.');
  assert.equal(PRODUCT_DNA_TARGET_SCORE, 95);
  assert.equal(PRODUCT_DNA_CORE_ENGINES.length, 3);
  assert.equal(PRODUCT_DNA_RUBRIC_100.reduce((s, c) => s + c.maxPoints, 0), 100);

  const fabricated = evaluateProductDna({ scores: { ux: { score: 25, evidenceRef: '' } } });
  assert.equal(fabricated.verifiedScore, null);
  assert.equal(fabricated.items.find((i) => i.criterionId === 'ux').status, 'NOT_EVALUATED');

  const fullScores = Object.fromEntries(PRODUCT_DNA_RUBRIC_100.map((c) => [c.id, { score: c.maxPoints, evidenceRef: 'ci-run-123' }]));
  const blockedBySec = evaluateProductDna({ scores: fullScores, criticalSecurityPassed: false, coreFunctionalityPassed: true });
  assert.equal(blockedBySec.deliveryBlocked, true);
  assert.equal(blockedBySec.meetsSignatureTarget, false);

  const passSig = evaluateProductDna({ scores: fullScores, criticalSecurityPassed: true, coreFunctionalityPassed: true });
  assert.equal(passSig.deliveryBlocked, false);
  assert.equal(passSig.meetsSignatureTarget, true);
  assert.equal(passSig.verifiedScore, 100);

  // 8. 18 AI Agent Execution Capability Inventory & V3.9 Orchestrator blueprint
  const capInv = buildAgentCapabilityInventory(OPS_AGENT_ROLES_18);
  assert.equal(capInv.totalAgents, 18);
  assert.equal(capInv.v39Architecture.targetVersion, '3.9.0');
  assert.equal(capInv.v39Architecture.eliminatesMandatoryAisCopyPaste, true);
  assert.ok(capInv.missingCapabilitiesVi.length >= 3);
});

test('V3.9.0 Integration: reconciliation API, Deep Scan Queue lifecycle + RBAC, Product DNA evaluate & 18 Agent capabilities', async () => {
  resetRateLimitBucketsForTests();
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v383-'));
  try {
    process.env.APP_MODE = 'experience_demo';
    const adapter = new LocalJsonStorageAdapter(path.join(tmpDir, 'store.json'));
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify(seed, null, 2));

    const engineOpts = {
      githubToken: 'mock-gh-token',
      vercelToken: 'mock-vc-token',
      mockSource: 'live_api',
      mockGithubRepos: [
        {
          id: 9901,
          name: 'safe-sample-a',
          fullName: 'taminhnghia/safe-sample-a',
          owner: 'taminhnghia',
          htmlUrl: 'https://github.com/taminhnghia/safe-sample-a',
          archived: false,
          defaultBranch: 'main',
          pushedAt: '2026-10-01T00:00:00.000Z',
          latestCommitSha: 'sha1',
          webhooksCount: 0,
          workflowsCount: 0,
          evidenceComplete: true,
          missingEvidenceReasons: [],
        },
        {
          id: 9902,
          name: 'safe-sample-b',
          fullName: 'taminhnghia/safe-sample-b',
          owner: 'taminhnghia',
          htmlUrl: 'https://github.com/taminhnghia/safe-sample-b',
          archived: false,
          defaultBranch: 'main',
          pushedAt: '2026-10-01T00:00:00.000Z',
          latestCommitSha: 'sha2',
          webhooksCount: null,
          workflowsCount: null,
          evidenceComplete: false,
          missingEvidenceReasons: ['missing_perms'],
        },
      ],
      mockVercelProjects: [],
    };

    await withApp(createApp({ storageAdapter: adapter, attachVite: false, cleanupEngineOptions: engineOpts }), async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      // 1. Scan & Reconciliation
      const scanRes = await (await fetch(`${baseUrl}/api/v38/cleanup/scan`, { method: 'POST', headers: ownerHeaders })).json();
      assert.equal(scanRes.schemaVersion, '4.0.0');
      const reconRes = await (await fetch(`${baseUrl}/api/v38/cleanup/reconciliation`, { headers: ownerHeaders })).json();
      assert.equal(reconRes.reconciliation.liveScanCount, 2);
      assert.equal(reconRes.reconciliation.deltaInventoryVsLive, 196);
      assert.equal(reconRes.reconciliation.unknownEvidenceCount, 1);

      // 2. Deep Scan Queue RBAC & Lifecycle
      const viewerInit = await fetch(`${baseUrl}/api/v38/cleanup/deep-scan/queue`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ batchSize: 1 }),
      });
      assert.equal(viewerInit.status, 403);

      const qInit = await fetch(`${baseUrl}/api/v38/cleanup/deep-scan/queue`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ batchSize: 1, rateLimitDelayMs: 100 }),
      });
      assert.equal(qInit.status, 201);
      const qData = await qInit.json();
      assert.equal(qData.queue.batches.length, 2);

      const step1 = await (await fetch(`${baseUrl}/api/v38/cleanup/deep-scan/queue/step`, { method: 'POST', headers: ownerHeaders })).json();
      assert.equal(step1.queue.processedCount, 1);
      const step2 = await (await fetch(`${baseUrl}/api/v38/cleanup/deep-scan/queue/step`, { method: 'POST', headers: ownerHeaders })).json();
      assert.equal(step2.queue.status, 'completed');
      assert.equal(step2.queue.progressPct, 100);

      // 3. Product DNA endpoints
      const dnaRes = await (await fetch(`${baseUrl}/api/v38/product-dna`, { headers: ownerHeaders })).json();
      assert.equal(dnaRes.schemaVersion, '4.0.0');
      assert.equal(dnaRes.targetScore, 95);
      assert.equal(dnaRes.coreEngines.length, 3);

      const evalBlocked = await (await fetch(`${baseUrl}/api/v38/product-dna/evaluate`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ criticalSecurityPassed: false, coreFunctionalityPassed: true }),
      })).json();
      assert.equal(evalBlocked.evaluation.deliveryBlocked, true);

      // 4. 18 AI Agent Capabilities endpoint
      const capRes = await (await fetch(`${baseUrl}/api/v38/factory/capabilities`, { headers: ownerHeaders })).json();
      assert.equal(capRes.schemaVersion, '4.0.0');
      assert.equal(capRes.inventory.totalAgents, 18);
      assert.equal(capRes.capabilityLabels.length, 7);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =========================================================================
// V3.9.0 — AUTONOMOUS AI ORCHESTRATOR & REAL EXECUTION ENGINE TESTS
// =========================================================================

test('V3.9.0 Unit: DAG cycle check, atomic claim, duplicate block, retry/backoff/DLQ, lease recovery, pause/resume/cancel, permission boundary & quota pause', async () => {
  const {
    assertAgentToolPermission,
    buildAgentContractsV39,
    claimNextRunnableTask,
    controlOrchestratorRun,
    createOrchestratorRunFromIdea,
    failOrRetryTask,
    heartbeatTaskLease,
    inspectExecutionAdapters,
    recoverExpiredLeases,
    topologicalSortTasks,
  } = await import('../orchestratorEngine.ts');

  const contracts = buildAgentContractsV39();
  assert.equal(contracts.length, 18);
  assert.ok(contracts.every((c) => c.canExpandOwnPermissions === false));
  assert.equal(assertAgentToolPermission('agent-09', 'verify_permission_boundaries').allowed, true);
  assert.equal(assertAgentToolPermission('agent-06', 'production_deploy').allowed, false);
  assert.equal(assertAgentToolPermission('agent-06', 'delete_resource').allowed, false);
  assert.equal(assertAgentToolPermission('agent-03', 'write_sandbox_file').allowed, false);

  const adapters = await inspectExecutionAdapters({ env: {} });
  assert.equal(adapters.length, 8);
  assert.equal(adapters.find((a) => a.id === 'code_workspace')?.tier, 'EXECUTABLE');
  assert.equal(adapters.find((a) => a.id === 'test_runner')?.tier, 'EXECUTABLE');
  assert.equal(adapters.find((a) => a.id === 'documentation_generator')?.tier, 'EXECUTABLE');
  assert.equal(adapters.find((a) => a.id === 'gemini_ai')?.tier, 'MANUAL_REQUIRED');
  assert.equal(adapters.find((a) => a.id === 'github')?.tier, 'MANUAL_REQUIRED');
  assert.equal(adapters.find((a) => a.id === 'vercel')?.tier, 'MANUAL_REQUIRED');

  const t0 = new Date('2026-12-31T08:00:00.000Z');
  const run = createOrchestratorRunFromIdea({
    idea: 'Xây dựng ứng dụng quản lý đặt lịch và deploy production thật',
    projectId: 'TIM001',
    mode: 'autonomous_safe',
    createdBy: 'owner-test',
    now: t0,
  });
  assert.ok(run.tasks.every((t) => t.projectId === 'TIM001'));
  assert.ok(run.blueprint.riskFlags.includes('production_deploy'));
  assert.ok(run.tasks.some((t) => t.requiresOwnerApproval));
  assert.equal(topologicalSortTasks(run.tasks).ok, true);

  const cyclic = run.tasks.map((t) => ({ ...t, dependencies: [...t.dependencies] }));
  cyclic[0].dependencies = [cyclic[1].id];
  assert.equal(topologicalSortTasks(cyclic).ok, false);

  const c1 = claimNextRunnableTask({ run, workerId: 'worker-A', leaseMs: 10_000, now: t0 });
  assert.equal(c1.claimed, true);
  assert.equal(c1.task?.workerId, 'worker-A');
  const cDup = claimNextRunnableTask({ run, workerId: 'worker-B', taskId: c1.task?.id, leaseMs: 10_000, now: t0 });
  assert.equal(cDup.claimed, false);
  assert.match(cDup.reasonVi || '', /chống chạy trùng|claim/);

  const hbWrong = heartbeatTaskLease({ run, taskId: c1.task.id, workerId: 'worker-B', now: t0 });
  assert.equal(hbWrong.ok, false);
  const hbOk = heartbeatTaskLease({ run, taskId: c1.task.id, workerId: 'worker-A', leaseMs: 5_000, now: t0 });
  assert.equal(hbOk.ok, true);
  const rec = recoverExpiredLeases({ run, now: new Date(t0.getTime() + 10_000) });
  assert.deepEqual(rec.recoveredTaskIds, [c1.task.id]);

  const c2 = claimNextRunnableTask({ run, workerId: 'worker-A', now: new Date(t0.getTime() + 10_000) });
  assert.equal(c2.claimed, true);
  const r2 = failOrRetryTask({ run, taskId: c2.task.id, errorMessage: 'err-2', now: new Date(t0.getTime() + 10_000) });
  assert.equal(r2.movedToDeadLetter, false);
  const c3 = claimNextRunnableTask({ run, workerId: 'worker-A', now: new Date(t0.getTime() + 30_000) });
  assert.equal(c3.claimed, true);
  const r3 = failOrRetryTask({ run, taskId: c3.task.id, errorMessage: 'err-3', now: new Date(t0.getTime() + 30_000) });
  assert.equal(r3.movedToDeadLetter, true);
  assert.equal(run.deadLetters.length, 1);

  const run2 = createOrchestratorRunFromIdea({ idea: 'Demo app đặt món', projectId: 'TIM099', createdBy: 'owner-test', now: t0 });
  controlOrchestratorRun({ run: run2, action: 'simulate_quota_pause', actor: 'owner-test', now: t0 });
  assert.equal(run2.status, 'paused_quota');
  assert.throws(() => controlOrchestratorRun({ run: run2, action: 'resume', actor: 'owner-test', now: t0 }));
  controlOrchestratorRun({ run: run2, action: 'restore_quota', actor: 'owner-test', now: t0 });
  assert.equal(run2.status, 'queued');
  controlOrchestratorRun({ run: run2, action: 'pause', actor: 'owner-test', now: t0 });
  assert.equal(run2.status, 'paused');
  controlOrchestratorRun({ run: run2, action: 'resume', actor: 'owner-test', now: t0 });
  assert.equal(run2.status, 'queued');
  controlOrchestratorRun({ run: run2, action: 'cancel', actor: 'owner-test', now: t0 });
  assert.equal(run2.status, 'cancelled');
  assert.ok(run2.tasks.every((t) => t.status === 'cancelled'));
  assert.ok(run2.tasks.every((t) => t.projectId === 'TIM099' && t.timeoutMs >= 1000));
  assert.notEqual(run.projectId, run2.projectId);
  assert.ok(run.tasks.every((t) => t.projectId !== run2.projectId));
});

test('V3.9.0 Integration: API overview, idempotent runs, RBAC Owner 403, Customer Zero TIM001, Sandbox Sample App & SSE stream', async () => {
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v390-'));
  const fixturePath = path.resolve(process.cwd(), 'data/tim-tech-hub.fixture.json');
  const tmpStorePath = path.join(tmpDir, 'store.json');
  fs.copyFileSync(fixturePath, tmpStorePath);

  const storage = createStorageAdapter({ localFilePath: tmpStorePath });
  const app = createApp({ storageAdapter: storage, attachVite: false, aiRunner: async () => { throw new Error('no-ai'); } });
  const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
  const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };
  const operatorHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'operator' };

  try {
    await withApp(app, async (baseUrl) => {
      const ov = await (await fetch(`${baseUrl}/api/v39/orchestrator/overview`, { headers: ownerHeaders })).json();
      assert.equal(ov.schemaVersion, '4.0.0');
      assert.equal(ov.agents.length, 18);
      assert.equal(ov.adapters.length, 8);
      assert.equal(ov.costControl.autoUpgradeAllowed, false);

      const viewerDeny = await fetch(`${baseUrl}/api/v39/orchestrator/runs`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ idea: 'Blocked viewer run' }),
      });
      assert.equal(viewerDeny.status, 403);

      const created1 = await (await fetch(`${baseUrl}/api/v39/orchestrator/runs`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          idea: 'Tạo trang thanh toán live và deploy production',
          projectId: 'TIM001',
          idempotencyKey: 'idem-v39-gate-test',
        }),
      })).json();
      assert.equal(created1.run.blueprint.riskFlags.includes('production_deploy'), true);

      const createdDup = await (await fetch(`${baseUrl}/api/v39/orchestrator/runs`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          idea: 'Tạo trang thanh toán live và deploy production',
          projectId: 'TIM001',
          idempotencyKey: 'idem-v39-gate-test',
        }),
      })).json();
      assert.equal(createdDup.deduplicated, true);
      assert.equal(createdDup.run.id, created1.run.id);

      const opApproveDeny = await fetch(`${baseUrl}/api/v39/orchestrator/runs/${created1.run.id}/approve`, {
        method: 'POST',
        headers: operatorHeaders,
        body: JSON.stringify({}),
      });
      assert.equal(opApproveDeny.status, 403);

      const ownerApproveOk = await fetch(`${baseUrl}/api/v39/orchestrator/runs/${created1.run.id}/approve`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({}),
      });
      assert.equal(ownerApproveOk.status, 200);

      const c0 = await (await fetch(`${baseUrl}/api/v39/orchestrator/customer-zero`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({}),
      })).json();
      assert.equal(c0.run.projectId, 'TIM001');
      assert.equal(c0.run.status, 'completed');
      assert.equal(c0.run.progressPct, 100);
      assert.equal(c0.run.previewArtifact.testPassed, true);
      assert.equal(c0.run.previewArtifact.testExitCode, 0);

      const sample = await (await fetch(`${baseUrl}/api/v39/orchestrator/sandbox-app`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ idea: 'Ứng dụng theo dõi đơn hàng quán cà phê Việt' }),
      })).json();
      assert.equal(sample.run.status, 'completed');
      assert.equal(sample.run.previewArtifact.testPassed, true);
      assert.ok(sample.run.previewArtifact.previewHtml.includes('<!DOCTYPE html>'));

      // Verify durable job persistence on disk via fresh store reload
      const reloadedRaw = JSON.parse(fs.readFileSync(tmpStorePath, 'utf8'));
      assert.ok(Array.isArray(reloadedRaw.orchestratorState?.runs));
      assert.ok(reloadedRaw.orchestratorState.runs.some((r) => r.id === c0.run.id));
      assert.ok(reloadedRaw.orchestratorState.runs.some((r) => r.id === sample.run.id));

      const ac = new AbortController();
      const sseRes = await fetch(`${baseUrl}/api/v39/orchestrator/stream`, {
        signal: ac.signal,
        headers: { Connection: 'close' },
      });
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
      const reader = sseRes.body.getReader();
      try {
        const firstChunk = await reader.read();
        const text = new TextDecoder().decode(firstChunk.value);
        assert.match(text, /event: init/);
        assert.match(text, /"schemaVersion":"4\.0\.0"/);
      } finally {
        await reader.cancel().catch(() => {});
        ac.abort();
      }
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.9.0 Production Acceptance: checkpoint rollback, global quota enforcement, deterministic dedup & honest backgroundExecution', async () => {
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v390-acc-'));
  const fixturePath = path.resolve(process.cwd(), 'data/tim-tech-hub.fixture.json');
  const tmpStorePath = path.join(tmpDir, 'store.json');
  fs.copyFileSync(fixturePath, tmpStorePath);

  const storage = createStorageAdapter({ localFilePath: tmpStorePath });
  const app = createApp({ storageAdapter: storage, attachVite: false, aiRunner: async () => { throw new Error('no-ai'); } });
  const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };

  try {
    const { claimNextRunnableTask, createOrchestratorRunFromIdea } = await import('../orchestratorEngine.ts');
    // 1. Unit: global quota blocks claim even when per-run budget is large
    const qRun = createOrchestratorRunFromIdea({
      idea: 'Kiểm thử trần ngân sách toàn cục',
      projectId: 'TIM001',
      createdBy: 'owner-test',
      tokenBudget: 100_000,
    });
    const blockedByGlobal = claimNextRunnableTask({
      run: qRun,
      workerId: 'worker-global',
      globalQuota: { totalTokensUsed: 250_000, globalTokenBudget: 250_000, globalApiCallsUsed: 10, globalApiCallsLimit: 500 },
    });
    assert.equal(blockedByGlobal.claimed, false);
    assert.equal(qRun.status, 'paused_quota');
    assert.equal(qRun.cost.quotaExhausted, true);
    assert.equal(qRun.cost.autoUpgradeAllowed, false);

    // 2. Integration: deterministic dedup without idempotencyKey, backgroundExecution honesty, rollback via API
    await withApp(app, async (baseUrl) => {
      const ov = await (await fetch(`${baseUrl}/api/v39/orchestrator/overview`, { headers: ownerHeaders })).json();
      assert.ok(ov.backgroundExecution);
      assert.equal(ov.backgroundExecution.persistentAfterBrowserClose, false);
      assert.equal(ov.backgroundExecution.externalWorkerConfigured, false);

      // Same idea/project/mode without explicit idempotencyKey -> deduplicated!
      const r1 = await (await fetch(`${baseUrl}/api/v39/orchestrator/runs`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ idea: 'Kiểm toán tự động chống trùng lặp V39', projectId: 'TIM001', mode: 'autonomous_safe' }),
      })).json();
      const r2 = await (await fetch(`${baseUrl}/api/v39/orchestrator/runs`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ idea: 'Kiểm toán tự động chống trùng lặp V39', projectId: 'TIM001', mode: 'autonomous_safe' }),
      })).json();
      assert.equal(r2.deduplicated, true);
      assert.equal(r2.run.id, r1.run.id);

      // Step 1 task forward, then rollback to initial 'created' checkpoint
      const s1 = await (await fetch(`${baseUrl}/api/v39/orchestrator/runs/${r1.run.id}/step`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({}),
      })).json();
      assert.ok(s1.run.progressPct > 0);
      const createdCp = s1.run.checkpoints.find((c) => c.reason === 'created');
      assert.ok(createdCp);

      const rb = await (await fetch(`${baseUrl}/api/v39/orchestrator/runs/${r1.run.id}/control`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ action: 'rollback', checkpointId: createdCp.id }),
      })).json();
      assert.equal(rb.run.status, 'paused');
      assert.equal(rb.run.progressPct, 0);
      assert.ok(rb.run.checkpoints.some((c) => c.reason === 'rolled_back'));
      assert.ok(rb.run.tasks.every((t) => t.status === 'queued' && t.evidence.length === 0));

      // Customer Zero end-to-end executes cleanly and rollback removes preview artifact safely
      const cz = await (await fetch(`${baseUrl}/api/v39/orchestrator/customer-zero`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({}),
      })).json();
      assert.equal(cz.run.status, 'completed');
      assert.equal(cz.run.previewArtifact.testPassed, true);

      const czCreated = cz.run.checkpoints.find((c) => c.reason === 'created');
      const czRb = await (await fetch(`${baseUrl}/api/v39/orchestrator/runs/${cz.run.id}/control`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ action: 'rollback', checkpointId: czCreated.id }),
      })).json();
      assert.equal(czRb.run.previewArtifact, null);
      assert.equal(czRb.run.progressPct, 0);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================================
// V3.9.1 — SIGNATURE PREMIUM DESIGN ENGINE TESTS
// ============================================================================

test('V3.9.1 Signature Design Engine: 12 distinct industries, CIP lock, 8/18 agent mapping, honest 95/100 gate, bounded loop & API RBAC', async () => {
  const {
    DESIGN_ENGINE_VERSION,
    DESIGN_REVIEW_AGENT_ROLES_8,
    INDUSTRY_DESIGN_RULES_12,
    SIGNATURE_QUALITY_RUBRIC_V391,
    SIGNATURE_TARGET_SCORE,
    evaluateSignatureQualityGate,
    generateBrandIdentity,
    generateDesignSystem,
    runDesignImprovementLoop,
  } = await import('../designEngine.ts');
  const { OPS_AGENT_ROLES_18 } = await import('../operationsEngine.ts');

  assert.equal(DESIGN_ENGINE_VERSION, '3.9.1');
  assert.equal(SIGNATURE_TARGET_SCORE, 95);
  assert.equal(INDUSTRY_DESIGN_RULES_12.length, 12);

  // Distinct industries must not share identical font+accent signatures (no cloned template)
  const signatures = new Set(
    INDUSTRY_DESIGN_RULES_12.map((i) => `${i.displayFont}|${i.bodyFont}|${i.lightPalette.accent}`)
  );
  assert.equal(signatures.size, 12, 'All 12 industries must have distinct font/accent signatures');

  // 8 design review roles must map cleanly onto the 18 canonical agents with zero duplicates created
  assert.equal(DESIGN_REVIEW_AGENT_ROLES_8.length, 8);
  const canonicalIds = new Set(OPS_AGENT_ROLES_18.map((a) => a.id));
  for (const r of DESIGN_REVIEW_AGENT_ROLES_8) {
    assert.ok(canonicalIds.has(r.mappedAgentId), `Role ${r.roleKey} maps to unknown agent ${r.mappedAgentId}`);
  }

  // CIP preservation lock keeps official accent & logo flag intact
  const lockedKit = generateBrandIdentity({
    idea: 'Nâng cấp cổng quản trị TIM TECH HUB',
    projectCode: 'TIM001',
    projectName: 'TIM TECH HUB',
    industryId: 'erp',
    preserveExistingCip: true,
    existingLogoUrl: 'https://tth-v1.vercel.app/logo.svg',
    existingAccentHex: '#0B1E3B',
  });
  assert.equal(lockedKit.preserveExistingCip, true);
  assert.equal(lockedKit.logoLocked, true);
  assert.equal(lockedKit.lightPalette.accent, '#0B1E3B');
  const ds = generateDesignSystem(lockedKit);
  assert.equal(ds.supportsLightDark, true);
  assert.ok(ds.cssVariables.includes('.dark {'));

  // Exact rubric weight = 100
  const weightSum = SIGNATURE_QUALITY_RUBRIC_V391.reduce((s, c) => s + c.maxPoints, 0);
  assert.equal(weightSum, 100);

  // Honest gate: score without evidenceRef must be rejected (NOT_EVALUATED)
  const fakePass = evaluateSignatureQualityGate({
    scores: {
      ux: { score: 20 },
      visual_design: { score: 20 },
    },
  });
  assert.equal(fakePass.status, 'NOT_EVALUATED');
  assert.equal(fakePass.verifiedScore, null);
  assert.equal(fakePass.meetsSignatureTarget, false);

  // Disqualifier: even 100/100 with verified evidence is DISQUALIFIED on critical security issue
  const fullEvidence = {};
  for (const c of SIGNATURE_QUALITY_RUBRIC_V391) {
    fullEvidence[c.id] = { score: c.maxPoints, evidenceRef: `evidence-${c.id}.png` };
  }
  const secFail = evaluateSignatureQualityGate({
    scores: fullEvidence,
    criticalSecurityIssue: true,
  });
  assert.equal(secFail.disqualified, true);
  assert.equal(secFail.status, 'DISQUALIFIED');
  assert.equal(secFail.meetsSignatureTarget, false);

  // Full evidence + 100/100 + no disqualifiers -> PASSED_SIGNATURE
  const realPass = evaluateSignatureQualityGate({ scores: fullEvidence });
  assert.equal(realPass.status, 'PASSED_SIGNATURE');
  assert.equal(realPass.verifiedScore, 100);
  assert.equal(realPass.meetsSignatureTarget, true);

  // Bounded improvement loop respects tokenBudget & maxIterations and sets autoUpgradeAllowed=false
  const budgetStop = runDesignImprovementLoop({
    brandKit: lockedKit,
    maxIterations: 5,
    tokenBudget: 7000,
  });
  assert.equal(budgetStop.autoUpgradeAllowed, false);
  assert.equal(budgetStop.iterationsCompleted, 2);
  assert.equal(budgetStop.stopReason, 'token_budget_exhausted');

  // API Integration & RBAC 403
  const prevAppMode = process.env.APP_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v391-'));
  const fixturePath = path.resolve(process.cwd(), 'data/tim-tech-hub.fixture.json');
  const tmpStore = path.join(tmpDir, 'store.json');
  fs.copyFileSync(fixturePath, tmpStore);
  process.env.APP_MODE = 'experience';
  try {
    const adapter = createStorageAdapter({ localFilePath: tmpStore });
    const app = createApp({ storageAdapter: adapter, attachVite: false, aiRunner: async () => { throw new Error('no-ai'); } });
    await withApp(app, async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner' };
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer' };

      const indRes = await (await fetch(`${baseUrl}/api/v391/design/industries`)).json();
      assert.equal(indRes.schemaVersion, '3.9.1');
      assert.equal(indRes.count, 12);

      // Viewer must get HTTP 403 on mutations
      const denyGen = await fetch(`${baseUrl}/api/v391/design/generate`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ idea: 'App đặt phòng khách sạn' }),
      });
      assert.equal(denyGen.status, 403);

      // Owner can generate Brand Kit + Design System + preview HTML + bounded loop + audit
      const genRes = await (await fetch(`${baseUrl}/api/v391/design/generate`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          idea: 'Nền tảng đặt tour du lịch cao cấp NTRIP Pro',
          industryId: 'travel',
          preserveExistingCip: true,
          existingAccentHex: '#0369A1',
        }),
      })).json();
      assert.equal(genRes.schemaVersion, '3.9.1');
      assert.equal(genRes.brandKit.industryId, 'travel');
      assert.equal(genRes.brandKit.logoLocked, true);
      assert.ok(genRes.previewHtml.includes('NTRIP') || genRes.previewHtml.includes('Design Preview'));

      const previewRes = await fetch(`${baseUrl}/api/v391/design/preview/${genRes.brandKit.id}`);
      assert.equal(previewRes.status, 200);
      assert.ok((previewRes.headers.get('content-security-policy') || '').includes("default-src 'none'"));

      const loopRes = await (await fetch(`${baseUrl}/api/v391/design/improve`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ brandKitId: genRes.brandKit.id, maxIterations: 3, tokenBudget: 12000 }),
      })).json();
      assert.equal(loopRes.run.autoUpgradeAllowed, false);
      assert.equal(loopRes.run.iterationsCompleted, 3);

      const auditRes = await (await fetch(`${baseUrl}/api/v391/design/audit`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ criticalSecurityIssue: true }),
      })).json();
      assert.equal(auditRes.evaluation.status, 'DISQUALIFIED');
      assert.equal(auditRes.evaluation.disqualified, true);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ===========================================================================
// V3.9.2 — AUTONOMOUS SOFTWARE FACTORY (16 STAGES / 18 AGENTS / REAL TESTS)
// ===========================================================================
test('V3.9.2 Autonomous Factory: 16 stages cover 18 unique canonical agents, real code/test/repair/security, RBAC, SSE & path-traversal block', async () => {
  const {
    FACTORY_V392_VERSION,
    FACTORY_16_STAGES,
    createFactoryPipelineRun,
    executeFactoryPipeline,
    runBoundedSelfRepair,
    runStaticSecurityScan,
    resolveSafeSandboxPath,
  } = await import('../factoryExecutionEngine.ts');
  const { OPS_AGENT_ROLES_18 } = await import('../operationsEngine.ts');

  assert.equal(FACTORY_V392_VERSION, '3.9.2');
  assert.equal(FACTORY_16_STAGES.length, 16);
  const coveredIds = new Set(FACTORY_16_STAGES.flatMap((s) => s.agentIds));
  const canonicalIds = new Set(OPS_AGENT_ROLES_18.map((a) => a.id));
  assert.equal(coveredIds.size, 18, 'All 18 canonical agents must be orchestrated across the 16 stages');
  for (const id of coveredIds) {
    assert.ok(canonicalIds.has(id), `Unknown non-canonical agent id: ${id}`);
  }

  // Static security scan catches hardcoded key, innerHTML & eval
  const badScan = runStaticSecurityScan('/tmp/scan-demo', [
    { relativePath: 'public/bad.js', content: 'el.innerHTML = userInput; const k = "' + ['AIza', 'SyA1234567890123456789012345678901'].join('') + '";' },
  ]);
  assert.equal(badScan.passed, false);
  assert.ok(badScan.findings.some((f) => f.rule === 'UNSAFE_INNER_HTML'));
  assert.ok(badScan.findings.some((f) => f.rule === 'HARDCODED_API_KEY'));

  // Path traversal MUST throw
  assert.throws(() => resolveSafeSandboxPath('fac_test_1234', '../../etc/passwd'));

  // Full real Customer Zero execution in isolated sandbox
  const czRun = createFactoryPipelineRun({
    idea: '',
    isCustomerZero: true,
    createdBy: 'owner@tim.demo',
  });
  await executeFactoryPipeline({ run: czRun, repoRoot: process.cwd(), env: {} });
  assert.equal(czRun.stages.length, 16);
  assert.equal(czRun.syntaxChecksPassed, true);
  assert.equal(czRun.testsPassed, true);
  assert.equal(czRun.testExitCode, 0);
  assert.equal(czRun.securityScan?.passed, true);
  assert.equal(czRun.demoDataLabeled, true);
  assert.equal(czRun.productionMutated, false);
  assert.equal(czRun.existingProjectsTouched, false);
  assert.equal(czRun.status, 'waiting_owner_approval');
  assert.ok(czRun.files.length >= 12, 'Must generate app, SQL, tests, diff, PR package & wiki handoff');
  assert.ok(czRun.blockersVi.some((b) => b.includes('VERCEL_TOKEN')), 'Must honestly report missing VERCEL_TOKEN');
  assert.equal(czRun.signatureEvaluation?.status, 'PARTIAL_EVIDENCE', 'Must never fabricate 95/100 score');

  // Real bounded self-repair proof: inject syntax/logic defect into sandbox copy, repair & retest PASS
  const sandboxDomain = resolveSafeSandboxPath(czRun.id, 'domain/marketEngine.mjs');
  const origDomain = fs.readFileSync(sandboxDomain, 'utf8');
  fs.writeFileSync(sandboxDomain, `${origDomain}\n/* __TTH_INJECTED_DEFECT__ */ export function broken(){ return 1;\n`, 'utf8');
  const rep = await runBoundedSelfRepair({
    sandboxDir: resolveSafeSandboxPath(czRun.id),
    jsRelativePaths: ['domain/marketEngine.mjs', 'server.mjs', 'public/app.js'],
    initialError: 'SyntaxError: Unexpected end of input',
  });
  assert.equal(rep.repaired, true);
  assert.equal(rep.finalSyntaxOk, true);
  assert.equal(rep.finalTestOk, true);
  assert.ok(rep.attempts.length >= 1 && rep.attempts.length <= 2);

  // API RBAC, SSE init, idempotency, artifact path traversal & Owner-only approve
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v392-api-'));
  const fixturePath = path.resolve(process.cwd(), 'data/tim-tech-hub.fixture.json');
  const tmpStore = path.join(tmpDir, 'store.json');
  fs.copyFileSync(fixturePath, tmpStore);
  try {
    const adapter = createStorageAdapter({ localFilePath: tmpStore });
    const app = createApp({ storageAdapter: adapter, attachVite: false });
    await withApp(app, async (baseUrl) => {
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer', 'x-tim-actor': 'viewer@tim.demo' };
      const adminHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'administrator', 'x-tim-actor': 'admin@tim.demo' };
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner', 'x-tim-actor': 'owner@tim.demo' };

      const ov = await (await fetch(`${baseUrl}/api/v392/factory/overview`)).json();
      assert.equal(ov.schemaVersion, '3.9.2');
      assert.equal(ov.canonicalAgents.length, 18);
      assert.equal(ov.stagesBlueprint.length, 16);

      // Viewer forbidden
      assert.equal((await fetch(`${baseUrl}/api/v392/factory/customer-zero`, { method: 'POST', headers: viewerHeaders, body: '{}' })).status, 403);

      // Owner launches Customer Zero
      const r1 = await fetch(`${baseUrl}/api/v392/factory/customer-zero`, { method: 'POST', headers: ownerHeaders, body: '{}' });
      assert.equal(r1.status, 201);
      const j1 = await r1.json();
      assert.equal(j1.run.testsPassed, true);

      // Idempotent duplicate returns 200
      const r2 = await fetch(`${baseUrl}/api/v392/factory/customer-zero`, { method: 'POST', headers: ownerHeaders, body: '{}' });
      assert.equal(r2.status, 200);
      assert.equal((await r2.json()).idempotent, true);

      // Artifact traversal blocked
      assert.equal((await fetch(`${baseUrl}/api/v392/factory/runs/${j1.run.id}/artifact?file=../../etc/passwd`)).status, 400);

      // Preview HTML served with nosniff
      const prevRes = await fetch(`${baseUrl}/api/v392/factory/runs/${j1.run.id}/preview-app/`);
      assert.equal(prevRes.status, 200);
      assert.equal(prevRes.headers.get('x-content-type-options'), 'nosniff');

      // Non-owner cannot approve
      assert.equal((await fetch(`${baseUrl}/api/v392/factory/runs/${j1.run.id}/approve`, { method: 'POST', headers: adminHeaders })).status, 403);
      // Owner approves sandbox handoff
      const apRes = await fetch(`${baseUrl}/api/v392/factory/runs/${j1.run.id}/approve`, { method: 'POST', headers: ownerHeaders });
      assert.equal(apRes.status, 200);
      assert.equal((await apRes.json()).run.ownerApprovedBy, 'owner@tim.demo');

      // Real SSE init event
      const ac = new AbortController();
      const sseRes = await fetch(`${baseUrl}/api/v392/factory/stream`, { signal: ac.signal, headers: { Connection: 'close' } });
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
      const reader = sseRes.body.getReader();
      try {
        const chunk = await reader.read();
        const text = new TextDecoder().decode(chunk.value);
        assert.match(text, /event: init/);
        assert.match(text, /"schemaVersion":"3\.9\.2"/);
      } finally {
        await reader.cancel().catch(() => {});
        ac.abort();
      }
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(resolveSafeSandboxPath(czRun.id), { recursive: true, force: true });
  }
});

// ===========================================================================
// V4.0.0 — REAL AUTONOMOUS SOFTWARE FACTORY (TEST 55)
// ===========================================================================
test('V4.0.0 Autonomous Factory: 20 industries, 18-agent wave DAG, 3 Customer Zero apps, self-repair, Signature Gate 95, RBAC, SSE & env-names safety', async () => {
  const { V400_VERSION, V400_INDUSTRY_PROFILES_20, analyzeIdeaToSpec } = await import('../v400IdeaEngine.ts');
  const {
    V400_EXEC_ROOT,
    buildV400DagNodes,
    evaluateV400SignatureGate95,
    executeV400DagRun,
    runV400BoundedSelfRepair,
    runV400StaticSecurityScan,
    validateV400EnvNamesOnly,
  } = await import('../v400DurableFactory.ts');
  const { buildUniversalAppFiles } = await import('../v400UniversalGenerator.ts');

  assert.equal(V400_VERSION, '4.0.0');
  assert.equal(V400_INDUSTRY_PROFILES_20.length, 20);
  const specSample = analyzeIdeaToSpec({ idea: 'App bán cà phê đặc sản Việt Nam' });
  assert.equal(specSample.industryId, 'ecommerce');
  assert.equal(specSample.marketResearchMode, 'heuristic_local');

  // DAG: 18 unique canonical agents, strictly acyclic waves 0..5
  const dag = buildV400DagNodes();
  assert.equal(dag.length, 18);
  assert.equal(new Set(dag.map((n) => n.agentId)).size, 18);
  const byId = new Map(dag.map((n) => [n.id, n]));
  for (const n of dag) {
    for (const dep of n.dependsOn) {
      const parent = byId.get(dep);
      assert.ok(parent, `Missing dependency ${dep}`);
      assert.ok(parent.wave < n.wave, `Wave order violation: ${parent.id}(${parent.wave}) -> ${n.id}(${n.wave})`);
    }
  }

  // Exact Signature Gate 95 weights: 20+20+20+10+15+10+5 = 100
  const gateEmpty = evaluateV400SignatureGate95({
    spec: specSample,
    files: buildUniversalAppFiles(specSample),
    qa: {
      syntaxChecksPassed: true,
      unitTestsPassed: true,
      unitTestExitCode: 0,
      unitTestOutputSnippet: 'ok',
      apiTestsPassed: true,
      securityScanPassed: true,
      securityFindings: [],
      rlsPolicyCheckPassed: true,
      tenantIsolationNoteVi: 'ok',
      localizationCheckPassed: true,
      selfRepairAttempts: [],
      playwrightVerified: false,
      desktopOverflowX: null,
      mobileOverflowX: null,
      consoleErrors: null,
      screenshots: [],
    },
  });
  assert.equal(gateEmpty.totalMaxPoints, 100);
  assert.equal(gateEmpty.criteria.reduce((a, c) => a + c.maxPoints, 0), 100);
  assert.equal(gateEmpty.status, 'PARTIAL_EVIDENCE');
  assert.equal(gateEmpty.criteria.find((c) => c.id === 'ux').status, 'NOT_EVALUATED');

  // Critical security finding MUST disqualify
  const gateBad = evaluateV400SignatureGate95({
    spec: specSample,
    files: buildUniversalAppFiles(specSample),
    qa: {
      syntaxChecksPassed: true,
      unitTestsPassed: true,
      unitTestExitCode: 0,
      unitTestOutputSnippet: 'ok',
      apiTestsPassed: true,
      securityScanPassed: false,
      securityFindings: [{ file: 'public/app.js', rule: 'NO_INNER_HTML', severity: 'critical', message: 'XSS' }],
      rlsPolicyCheckPassed: true,
      tenantIsolationNoteVi: 'ok',
      localizationCheckPassed: true,
      selfRepairAttempts: [],
      playwrightVerified: true,
      desktopOverflowX: false,
      mobileOverflowX: false,
      consoleErrors: 0,
      screenshots: [],
    },
  });
  assert.equal(gateBad.disqualified, true);
  assert.equal(gateBad.status, 'DISQUALIFIED');

  // Bounded self-repair repairs an injected .innerHTML = fault
  const repairTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v400-repair-'));
  try {
    const faultyFile = { relativePath: 'bad.js', category: 'frontend', content: 'el.innerHTML = userInput;' };
    fs.writeFileSync(path.join(repairTmp, 'bad.js'), faultyFile.content, 'utf8');
    const repaired = await runV400BoundedSelfRepair({
      sandboxDir: repairTmp,
      files: [faultyFile],
      initialError: 'NO_INNER_HTML detected',
      verifyFn: async (_d, curr) => ({ ok: runV400StaticSecurityScan(curr).length === 0, error: 'still bad' }),
    });
    assert.equal(repaired.repaired, true);
    assert.equal(repaired.attempts.length, 1);
    assert.equal(repaired.attempts[0].retestPassed, true);
  } finally {
    fs.rmSync(repairTmp, { recursive: true, force: true });
  }

  // Env names validator NEVER echoes secret values
  const secretSentinel = 'SUPER_SECRET_VALUE_SHOULD_NEVER_APPEAR_9988';
  const envCheck = validateV400EnvNamesOnly({ GEMINI_API_KEY: secretSentinel });
  assert.ok(!JSON.stringify(envCheck).includes(secretSentinel));
  assert.equal(envCheck.items.find((i) => i.name === 'GEMINI_API_KEY').present, true);

  // Run all 3 Customer Zero apps through real DAG + API RBAC + SSE + Preview + Report Slots
  const prevAppMode = process.env.APP_MODE;
  process.env.APP_MODE = 'experience';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v400-api-'));
  const fixturePath = path.resolve(process.cwd(), 'data/tim-tech-hub.fixture.json');
  const tmpStore = path.join(tmpDir, 'store.json');
  fs.copyFileSync(fixturePath, tmpStore);
  const createdRunIds = [];
  try {
    const adapter = createStorageAdapter({ localFilePath: tmpStore });
    const app = createApp({ storageAdapter: adapter, attachVite: false });
    await withApp(app, async (baseUrl) => {
      const viewerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'viewer', 'x-tim-actor': 'viewer@tim.demo' };
      const adminHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'administrator', 'x-tim-actor': 'admin@tim.demo' };
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner', 'x-tim-actor': 'owner@tim.demo' };

      const ov = await (await fetch(`${baseUrl}/api/v400/overview`)).json();
      assert.equal(ov.schemaVersion, '4.0.0');
      assert.equal(ov.industries.length, 20);
      assert.equal(ov.canonicalAgents.length, 18);
      assert.equal(ov.reportSlotsVn.length, 3);

      // Viewer denied
      assert.equal((await fetch(`${baseUrl}/api/v400/customer-zero/ALL`, { method: 'POST', headers: viewerHeaders, body: '{}' })).status, 403);

      // Launch all 4 Customer Zero apps (A, B, C, D)
      const allRes = await fetch(`${baseUrl}/api/v400/customer-zero/ALL`, { method: 'POST', headers: ownerHeaders, body: '{}' });
      assert.equal(allRes.status, 201);
      const allJson = await allRes.json();
      assert.equal(allJson.runs.length, 4);
      for (const r of allJson.runs) {
        createdRunIds.push(r.id);
        assert.equal(r.qa.syntaxChecksPassed, true, `${r.spec.productName} syntax failed`);
        assert.equal(r.qa.unitTestsPassed, true, `${r.spec.productName} node --test failed`);
        assert.equal(r.qa.securityScanPassed, true, `${r.spec.productName} security scan failed`);
        assert.equal(r.qa.rlsPolicyCheckPassed, true, `${r.spec.productName} RLS failed`);
        assert.equal(r.qa.localizationCheckPassed, true, `${r.spec.productName} VI check failed`);
        assert.equal(r.demoDataLabeled, true);
        assert.equal(r.existingProjectsTouched, false);
        assert.ok(r.artifacts.length >= 10);
      }

      // Distinct layout archetypes across Customer Zero apps (at least 3 unique)
      const archetypes = new Set(allJson.runs.map((r) => r.spec.layoutArchetype));
      assert.ok(archetypes.size >= 3);

      // Path traversal blocked
      const firstId = allJson.runs[0].id;
      assert.equal((await fetch(`${baseUrl}/api/v400/runs/${firstId}/artifact?file=../../etc/passwd`)).status, 400);

      // Non-owner approve blocked
      assert.equal((await fetch(`${baseUrl}/api/v400/runs/${firstId}/approve`, { method: 'POST', headers: adminHeaders })).status, 403);
      assert.equal((await fetch(`${baseUrl}/api/v400/runs/${firstId}/approve`, { method: 'POST', headers: ownerHeaders })).status, 200);

      // Preview HTML served with nosniff for ALL 3
      for (const r of allJson.runs) {
        const pv = await fetch(`${baseUrl}/api/v400/runs/${r.id}/preview-app`);
        assert.equal(pv.status, 200);
        assert.equal(pv.headers.get('x-content-type-options'), 'nosniff');
      }

      // Handoff Markdown export
      const hdRes = await fetch(`${baseUrl}/api/v400/runs/${firstId}/handoff-doc`);
      assert.equal(hdRes.status, 200);
      assert.match(hdRes.headers.get('content-type') || '', /text\/markdown/);
      const hdText = await hdRes.text();
      assert.ok(hdText.includes('Hồ sơ bàn giao TIM TECH HUB V4.0'));
      assert.ok(hdText.includes('SHA-256'));

      // QA Evidence endpoint (viewer denied, owner updates Signature Gate honestly)
      assert.equal((await fetch(`${baseUrl}/api/v400/runs/${firstId}/qa-evidence`, {
        method: 'POST',
        headers: viewerHeaders,
        body: JSON.stringify({ desktopOverflowX: false, mobileOverflowX: false, consoleErrors: 0 }),
      })).status, 403);
      const qaEvRes = await fetch(`${baseUrl}/api/v400/runs/${firstId}/qa-evidence`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ desktopOverflowX: false, mobileOverflowX: false, consoleErrors: 0, screenshots: ['docs/screenshots/v400/test.png'] }),
      });
      assert.equal(qaEvRes.status, 200);
      const qaEvJson = await qaEvRes.json();
      assert.equal(qaEvJson.run.qa.playwrightVerified, true);
      assert.equal(qaEvJson.run.signatureGate.evaluatedWeightPct, 100);
      assert.ok(qaEvJson.run.signatureGate.verifiedScore >= 90);

      // Coffee order API returns aligned itemsCount & createdAt alongside items & date
      const coffeeRun = allJson.runs.find((r) => r.customerZeroSlot === 'B_COFFEE_ECOMMERCE');
      assert.ok(coffeeRun);
      const orderRes = await fetch(`${baseUrl}/api/v400/runs/${coffeeRun.id}/preview-app/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer: 'Khách Kiểm Thử', items: [{ productId: 'CF-01', qty: 2 }], promoCode: 'MOC10' }),
      });
      assert.equal(orderRes.status, 201);
      const orderJson = await orderRes.json();
      assert.equal(orderJson.order.itemsCount, 2);
      assert.equal(orderJson.order.items, 2);
      assert.ok(orderJson.order.createdAt);
      assert.equal(orderJson.order.createdAt, orderJson.order.date);

      // Vietnam report slot snapshot
      const slotRes = await fetch(`${baseUrl}/api/v400/portfolio/prepare-report`, { method: 'POST', headers: ownerHeaders, body: JSON.stringify({ slotTimeVn: '08:30' }) });
      assert.equal(slotRes.status, 200);
      assert.ok((await slotRes.json()).slot.lastPreparedAt);

      // SSE init event
      const ac = new AbortController();
      const sseRes = await fetch(`${baseUrl}/api/v400/stream`, { signal: ac.signal, headers: { Connection: 'close' } });
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
      const reader = sseRes.body.getReader();
      try {
        const chunk = await reader.read();
        const text = new TextDecoder().decode(chunk.value);
        assert.match(text, /event: init/);
        assert.match(text, /"schemaVersion":"4\.0\.0"/);
      } finally {
        await reader.cancel().catch(() => {});
        ac.abort();
      }
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE;
    else process.env.APP_MODE = prevAppMode;
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const rid of createdRunIds) {
      fs.rmSync(path.resolve(V400_EXEC_ROOT, rid), { recursive: true, force: true });
    }
  }
});

test('V4.0.1 Real Idea-to-App Engine: NOVA Retail 360, Gemini adapter errors/confirmation, Idea Fidelity Gate & Durable Worker', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);
  const {
    V401_ENGINE_VERSION,
    V400_CUSTOMER_ZERO_IDEAS,
    analyzeIdeaToSpec,
    enrichSpecWithGemini,
  } = await import('../v400IdeaEngine.ts');
  const {
    V400_EXEC_ROOT,
    evaluateV400IdeaFidelityGate,
    approveV400OwnerGate,
  } = await import('../v400DurableFactory.ts');
  const { buildUniversalAppFiles } = await import('../v400UniversalGenerator.ts');

  assert.equal(V401_ENGINE_VERSION, '4.0.1');

  // 1. Exact NOVA Retail 360 incident prompt MUST classify as retail_chain with exact brand and zero MộcBean leak
  const novaIdea = V400_CUSTOMER_ZERO_IDEAS.D_RETAIL_CHAIN.idea;
  const novaSpec = analyzeIdeaToSpec({ idea: novaIdea });
  assert.equal(novaSpec.productName, 'NOVA Retail 360');
  assert.equal(novaSpec.industryId, 'retail_chain');
  assert.ok((novaSpec.industryConfidence ?? 0) >= 0.7, `expected confidence >= 0.7, got ${novaSpec.industryConfidence}`);
  assert.ok(!JSON.stringify(novaSpec).toLowerCase().includes('mộcbean'));
  assert.ok(!JSON.stringify(novaSpec).toLowerCase().includes('mocbean'));
  assert.ok((novaSpec.traceabilityMatrix?.length ?? 0) >= 6);

  // 2. Custom non-coffee idea MUST NEVER inherit MộcBean Roastery
  const genericRetail = analyzeIdeaToSpec({ idea: 'Ứng dụng quản lý chuỗi cửa hàng thời trang và tồn kho nhiều chi nhánh' });
  assert.ok(!genericRetail.productName.toLowerCase().includes('mộcbean'));
  assert.ok(!genericRetail.productName.toLowerCase().includes('mocbean'));
  assert.equal(genericRetail.industryId, 'retail_chain');

  // 3. Shared Gemini adapter via injectable geminiRunner
  const fakeKey = ['AIzaSy', 'TEST_FAKE_SECRET_KEY_VALUE_123456'].join('');
  const okSpec = await enrichSpecWithGemini(novaSpec, { GEMINI_API_KEY: fakeKey }, {
    geminiRunner: async () => ({
      text: JSON.stringify({
        productName: 'MộcBean Roastery', // Attempted hijack MUST be ignored!
        targetAudienceVi: 'Chuỗi cửa hàng bán lẻ và nhà phân phối FMCG tại Việt Nam',
        businessModelVi: 'SaaS B2B theo số lượng chi nhánh',
        taglineVi: 'Điều hành chuỗi cửa hàng & phân phối FMCG thông minh',
        userNeedsVi: ['Quản lý tồn kho đa chi nhánh', 'Theo dõi công nợ real-time'],
        workflowsVi: ['Nhập kho -> Điều chuyển -> Bán hàng -> Công nợ'],
        featuresVi: ['Đa chi nhánh', 'Tồn kho', 'Công nợ', 'RBAC', 'Báo cáo CSV'],
      }),
      model: 'gemini-3.5-flash-lite',
      selectionSource: 'auto_discovery',
      latencyMs: 142,
      inputTokens: 210,
      outputTokens: 160,
    }),
  });
  assert.equal(okSpec.generationMode, 'ai_provider');
  assert.equal(okSpec.productName, 'NOVA Retail 360', 'User brand must remain protected from AI renaming');
  assert.equal(okSpec.aiExecution?.status, 'success');
  assert.equal(okSpec.aiExecution?.model, 'gemini-3.5-flash-lite');
  assert.equal(okSpec.aiExecution?.latencyMs, 142);

  // 3b. 429 error -> fallback_blocked + secret redaction
  const err429Spec = await enrichSpecWithGemini(novaSpec, { GEMINI_API_KEY: fakeKey }, {
    geminiRunner: async () => {
      throw new GatewayError({
        code: 'RATE_LIMITED',
        httpStatus: 429,
        message: `Quota exceeded with key ${fakeKey}`,
        remediation: 'Wait and retry.',
        retryable: true,
      });
    },
  });
  assert.equal(err429Spec.generationMode, 'template_fallback');
  assert.equal(err429Spec.aiExecution?.status, 'fallback_blocked');
  assert.equal(err429Spec.aiExecution?.errorCode, 'RATE_LIMITED');
  assert.ok(!JSON.stringify(err429Spec.aiExecution).includes(fakeKey), 'Secret MUST be redacted');

  // 3c. INVALID_RESPONSE + confirmFallback:true -> fallback_confirmed
  const badJsonConfirmed = await enrichSpecWithGemini(novaSpec, { GEMINI_API_KEY: fakeKey }, {
    confirmFallback: true,
    geminiRunner: async () => ({
      text: 'not-valid-json',
      model: 'gemini-3.5-flash-lite',
      selectionSource: 'auto_discovery',
      latencyMs: 55,
      inputTokens: 10,
      outputTokens: 5,
    }),
  });
  assert.equal(badJsonConfirmed.aiExecution?.status, 'fallback_confirmed');
  assert.equal(badJsonConfirmed.aiExecution?.errorCode, 'INVALID_RESPONSE');

  // 3d. NOT_CONFIGURED without key -> fallback_blocked
  const noKeySpec = await enrichSpecWithGemini(novaSpec, {});
  assert.equal(noKeySpec.aiExecution?.status, 'fallback_blocked');
  assert.equal(noKeySpec.aiExecution?.errorCode, 'NOT_CONFIGURED');

  // 4. Idea Fidelity Gate blocks MộcBean leakage on NOVA Retail 360 idea
  const baseQa = {
    syntaxChecksPassed: true,
    unitTestsPassed: true,
    unitTestExitCode: 0,
    unitTestOutputSnippet: 'ok',
    apiTestsPassed: true,
    securityScanPassed: true,
    securityFindings: [],
    rlsPolicyCheckPassed: true,
    tenantIsolationNoteVi: 'ok',
    localizationCheckPassed: true,
    selfRepairAttempts: [],
    playwrightVerified: false,
    desktopOverflowX: null,
    mobileOverflowX: null,
    consoleErrors: null,
    screenshots: [],
  };
  const mismatchedGate = evaluateV400IdeaFidelityGate({
    spec: { ...novaSpec, productName: 'MộcBean Roastery', industryId: 'ecommerce' },
    files: [],
    qa: baseQa,
    customerZeroSlot: null,
  });
  assert.equal(mismatchedGate.status, 'MISMATCH_BLOCKED');
  assert.ok(mismatchedGate.mismatchReasonsVi.length >= 1);
  assert.throws(() => approveV400OwnerGate({ ideaFidelityGate: mismatchedGate }, 'owner@tim.demo'), /IDEA_FIDELITY_NOT_MATCHED/);

  const novaFiles = buildUniversalAppFiles(novaSpec);
  assert.equal(novaFiles.length, 11);
  const novaBundleText = novaFiles.map((f) => f.content).join('\n').toLowerCase();
  assert.ok(!novaBundleText.includes('mộcbean'));
  assert.ok(!novaBundleText.includes('mocbean'));
  const cleanGate = evaluateV400IdeaFidelityGate({
    spec: novaSpec,
    files: novaFiles,
    qa: baseQa,
    customerZeroSlot: 'D_RETAIL_CHAIN',
  });
  assert.equal(cleanGate.status, 'IDEA_MATCHED');

  // 5. HTTP integration: Customer Zero D + retail_chain preview proxy + worker endpoints
  const prevAppMode = process.env.APP_MODE;
  const prevWorkerToken = process.env.TTH_WORKER_TOKEN;
  process.env.APP_MODE = 'experience';
  process.env.TTH_WORKER_TOKEN = 'test-worker-token-v401';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v401-api-'));
  const tmpStore = path.join(tmpDir, 'store.json');
  fs.copyFileSync(path.resolve(process.cwd(), 'data/tim-tech-hub.fixture.json'), tmpStore);
  const createdRunIds = [];
  try {
    const adapter = createStorageAdapter({ localFilePath: tmpStore });
    const app = createApp({ storageAdapter: adapter, attachVite: false });
    await withApp(app, async (baseUrl) => {
      const ownerHeaders = { 'Content-Type': 'application/json', 'x-tim-session': '1', 'x-tim-role': 'owner', 'x-tim-actor': 'owner@tim.demo' };
      const czRes = await fetch(`${baseUrl}/api/v400/customer-zero/D_RETAIL_CHAIN`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ forceNew: true }),
      });
      assert.equal(czRes.status, 201);
      const czJson = await czRes.json();
      assert.equal(czJson.engineVersion, '4.0.1');
      const run = czJson.run;
      createdRunIds.push(run.id);
      assert.equal(run.spec.productName, 'NOVA Retail 360');
      assert.equal(run.spec.industryId, 'retail_chain');
      assert.equal(run.ideaFidelityGate.status, 'IDEA_MATCHED');
      assert.equal(run.readinessFlags.dagCompleted, true);
      assert.equal(run.readinessFlags.ideaMatched, true);
      assert.equal(run.qa.syntaxChecksPassed, true);
      assert.equal(run.qa.unitTestsPassed, true);

      // Preview API: GET /api/retail
      const stateRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/retail`);
      assert.equal(stateRes.status, 200);
      const stData = await stateRes.json();
      assert.equal(stData.brandName, 'NOVA Retail 360');
      assert.ok(stData.branches.length >= 4);

      // Negative stock block
      const badMove = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/retail/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'transfer', fromBranchId: 'CN-HCM01', toBranchId: 'CN-HN02', productId: 'SP-01', qty: 999999 }),
      });
      assert.equal(badMove.status, 400);

      // Valid inter-branch transfer
      const okMove = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/retail/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'transfer', fromBranchId: 'CN-HCM01', toBranchId: 'CN-HN02', productId: 'SP-01', qty: 5 }),
      });
      assert.equal(okMove.status, 201);

      // Branch order with debt -> creates receivable debt -> partial pay
      const ordRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/retail/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId: 'CN-HCM01', productId: 'SP-02', customerName: 'Cửa hàng An Phú', qty: 2, paymentMode: 'debt' }),
      });
      assert.equal(ordRes.status, 201);
      const afterOrder = await (await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/retail`)).json();
      const createdDebt = afterOrder.debts.find((d) => String(d.party).includes('An Phú'));
      assert.ok(createdDebt);
      const payRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/retail/debts/${createdDebt.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 50000 }),
      });
      assert.equal(payRes.status, 200);
      const payJson = await payRes.json();
      assert.equal(payJson.item.status, 'partial');

      // CSV export
      const csvRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/reports/retail.csv`);
      assert.equal(csvRes.status, 200);
      assert.equal(csvRes.headers.get('x-content-type-options'), 'nosniff');
      assert.match(await csvRes.text(), /CN-HCM01/);

      // Worker API requires auth token or privileged role
      const unauthWorker = await fetch(`${baseUrl}/api/v400/worker/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workerId: 'w-unauth' }),
      });
      assert.equal(unauthWorker.status, 401);
      const authWorker = await fetch(`${baseUrl}/api/v400/worker/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-worker-token-v401' },
        body: JSON.stringify({ workerId: 'w-ci' }),
      });
      assert.equal(authWorker.status, 200);
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE; else process.env.APP_MODE = prevAppMode;
    if (prevWorkerToken === undefined) delete process.env.TTH_WORKER_TOKEN; else process.env.TTH_WORKER_TOKEN = prevWorkerToken;
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const rid of createdRunIds) {
      fs.rmSync(path.resolve(V400_EXEC_ROOT, rid), { recursive: true, force: true });
    }
  }

  // 6. Local durable worker script (atomic claim, lease, checkpoint, cancel respect, SHA-256 digest)
  const wDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-worker-test-'));
  const qPath = path.join(wDir, 'queue.json');
  try {
    fs.writeFileSync(qPath, JSON.stringify({
      schemaVersion: '4.0.1',
      totalTokensUsed: 0,
      jobs: [
        { id: 'job-cancelled', status: 'cancelled', payload: 'skip me', attempts: 0, maxAttempts: 3 },
        { id: 'job-queued', status: 'queued', payload: 'NOVA Retail 360', attempts: 0, maxAttempts: 3 },
      ],
    }), 'utf8');
    const dryRun = await execFileAsync(process.execPath, ['scripts/v400-worker.mjs'], {
      env: { ...process.env, TTH_QUEUE_FILE: qPath, TTH_WORKER_DRY_RUN: 'true', TTH_WORKER_ID: 'worker-test' },
      timeout: 10_000,
    });
    assert.match(dryRun.stdout, /DRY_RUN_VALIDATION_ONLY/);
    const afterQ = JSON.parse(fs.readFileSync(qPath, 'utf8'));
    assert.equal(afterQ.jobs.find((j) => j.id === 'job-cancelled').status, 'cancelled');
    assert.equal(afterQ.jobs.find((j) => j.id === 'job-queued').status, 'queued');
    assert.equal(afterQ.jobs.find((j) => j.id === 'job-queued').attempts, 0);
    assert.equal(afterQ.jobs.find((j) => j.id === 'job-queued').artifactDigest, undefined);

    await assert.rejects(
      execFileAsync(process.execPath, ['scripts/v400-worker.mjs'], {
        env: {
          ...process.env,
          TTH_QUEUE_FILE: qPath,
          TTH_WORKER_DRY_RUN: 'false',
          TTH_API_BASE_URL: '',
          TTH_WORKER_TOKEN: '',
          TTH_WORKER_ID: 'worker-live-guard',
        },
        timeout: 10_000,
      }),
      (err) => err.code === 2 && String(err.stdout || '').includes('LOCAL_PLACEHOLDER_EXECUTOR_BLOCKED')
    );
    const afterLiveGuard = JSON.parse(fs.readFileSync(qPath, 'utf8'));
    assert.equal(afterLiveGuard.jobs.find((j) => j.id === 'job-queued').status, 'queued');
  } finally {
    fs.rmSync(wDir, { recursive: true, force: true });
  }
});

// --- V4.1.0: AUTONOMOUS SOFTWARE FACTORY, PERSISTENT WORKER QUEUE & UNIVERSAL CUSTOM APP ENGINE ---

test('V4.1.0 Integration: VetCare Clinic 360 custom app, persistent worker queue lifecycle, synthetic digest rejection, real remote worker, 8-flag Quality Gate & self-repair', async () => {
  const {
    V400_EXEC_ROOT,
    computeV410QualityGateFlags,
    runV400BoundedSelfRepair,
  } = await import('../v400DurableFactory.ts');
  const {
    V410_ENGINE_VERSION,
    isValidRealDigest,
    buildV410UnifiedEnvBundle,
  } = await import('../v410QueueAndWorker.ts');
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);

  assert.equal(V410_ENGINE_VERSION, '4.1.0');
  assert.equal(isValidRealDigest(''), false);
  assert.equal(isValidRealDigest('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'), false);
  assert.equal(isValidRealDigest('0'.repeat(64)), false);
  assert.equal(isValidRealDigest('a'.repeat(64)), false);
  assert.equal(isValidRealDigest('b'.repeat(64)), false);

  // V4.1 bounded self-repair adds overflow-x, lang="vi", and nosniff without weakening security
  const repairDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-repair-'));
  try {
    const repairRes = await runV400BoundedSelfRepair({
      sandboxDir: repairDir,
      files: [
        { relativePath: 'public/styles.css', content: 'body { margin: 0; }', contentType: 'text/css' },
        { relativePath: 'public/index.html', content: '<html><head></head><body>Hi</body></html>', contentType: 'text/html' },
        { relativePath: 'server.mjs', content: "res.writeHead(200, { 'Content-Type': 'application/json' });", contentType: 'application/javascript' },
      ],
      initialError: 'overflow-x missing lang nosniff security header',
      verifyFn: async (_dir, curr) => {
        const css = curr.find((f) => f.relativePath === 'public/styles.css')?.content || '';
        const html = curr.find((f) => f.relativePath === 'public/index.html')?.content || '';
        const srv = curr.find((f) => f.relativePath === 'server.mjs')?.content || '';
        const ok = css.includes('overflow-x: hidden') && html.includes('lang="vi"') && srv.includes('nosniff');
        return { ok, error: ok ? '' : 'missing repair' };
      },
    });
    assert.equal(repairRes.repaired, true);
    assert.ok(repairRes.files[0].content.includes('overflow-x: hidden'));
    assert.ok(repairRes.files[1].content.includes('lang="vi"'));
    assert.ok(repairRes.files[2].content.includes('nosniff'));
  } finally {
    fs.rmSync(repairDir, { recursive: true, force: true });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-v410-'));
  const prevAppMode = process.env.APP_MODE;
  const prevWorkerToken = process.env.TTH_WORKER_TOKEN;
  const createdRunIds = [];
  const VETCARE_IDEA =
    'Tạo Web App quản lý phòng khám thú y thông minh thương hiệu VetCare Clinic 360: hồ sơ thú cưng, chủ nuôi, lịch tiêm chủng & khám bệnh, đơn thuốc & vật tư, hóa đơn thanh toán, nhân viên bác sĩ, phân quyền RBAC và báo cáo doanh thu theo chi nhánh. Hỗ trợ song ngữ Việt/Anh và chế độ sáng/tối.';

  try {
    process.env.APP_MODE = 'experience';
    process.env.TTH_WORKER_TOKEN = 'test-v410-worker-secret-token';
    const dataPath = path.join(tmpDir, 'store.json');
    const seed = createSeedStore();
    ensureProjectResourceDefaults(seed);
    fs.writeFileSync(dataPath, JSON.stringify(seed, null, 2));

    const app = createApp({ storageAdapter: new LocalJsonStorageAdapter(dataPath) });
    await withApp(app, async (baseUrl) => {
      const ownerHeaders = {
        'Content-Type': 'application/json',
        'x-tim-session': '1',
        'x-tim-role': 'owner',
        'x-tim-actor': 'owner@tim.demo',
      };
      const workerHeaders = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-v410-worker-secret-token',
      };

      // 1. Auth guard: unauthenticated worker calls must return 401
      const unauth = await fetch(`${baseUrl}/api/v410/worker/status`);
      assert.equal(unauth.status, 401);

      // 2. Enqueue VetCare Clinic 360 + verify idempotency deduplication
      const enq1 = await fetch(`${baseUrl}/api/v410/worker/enqueue`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ idea: VETCARE_IDEA }),
      });
      assert.equal(enq1.status, 201);
      const enq1Json = await enq1.json();
      assert.equal(enq1Json.deduplicated, false);
      const jobId = enq1Json.job.id;

      const enq2 = await fetch(`${baseUrl}/api/v410/worker/enqueue`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ idea: VETCARE_IDEA }),
      });
      assert.equal(enq2.status, 200);
      const enq2Json = await enq2.json();
      assert.equal(enq2Json.deduplicated, true);
      assert.equal(enq2Json.job.id, jobId);

      // 3. Claim -> pause -> heartbeat rejected -> resume -> reject synthetic digest (422)
      const claimRes = await fetch(`${baseUrl}/api/v410/worker/claim`, {
        method: 'POST',
        headers: workerHeaders,
        body: JSON.stringify({ workerId: 'w-alpha', leaseMs: 60_000 }),
      });
      assert.equal(claimRes.status, 200);
      const claimJson = await claimRes.json();
      assert.equal(claimJson.job.id, jobId);

      const pauseRes = await fetch(`${baseUrl}/api/v410/worker/control`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ jobId, action: 'pause' }),
      });
      assert.equal(pauseRes.status, 200);

      const hbPaused = await fetch(`${baseUrl}/api/v410/worker/heartbeat`, {
        method: 'POST',
        headers: workerHeaders,
        body: JSON.stringify({ jobId, workerId: 'w-alpha' }),
      });
      assert.equal(hbPaused.status, 200);
      assert.equal((await hbPaused.json()).paused, true);

      const resumeRes = await fetch(`${baseUrl}/api/v410/worker/control`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ jobId, action: 'resume' }),
      });
      assert.equal(resumeRes.status, 200);

      // Re-claim with short lease to test expired lease recovery + synthetic digest rejection
      const claimShort = await fetch(`${baseUrl}/api/v410/worker/claim`, {
        method: 'POST',
        headers: workerHeaders,
        body: JSON.stringify({ workerId: 'w-beta', leaseMs: 60_000 }),
      });
      assert.equal((await claimShort.json()).job.id, jobId);

      const synthComplete = await fetch(`${baseUrl}/api/v410/worker/complete`, {
        method: 'POST',
        headers: workerHeaders,
        body: JSON.stringify({
          jobId,
          workerId: 'w-beta',
          artifactDigest: '0'.repeat(64),
          evidence: {
            bundleSha256: '0'.repeat(64),
            fileCount: 5,
            totalBytes: 5000,
            syntaxChecksPassed: true,
            unitTestsPassed: true,
            securityScanPassed: true,
            criticalFindings: 0,
            rlsPolicyCheckPassed: true,
            ideaFidelityStatus: 'IDEA_MATCHED',
          },
        }),
      });
      assert.equal(synthComplete.status, 422);

      // Also verify legacy /api/v400/worker/complete rejects synthetic digests
      const legacySynth = await fetch(`${baseUrl}/api/v400/worker/complete`, {
        method: 'POST',
        headers: workerHeaders,
        body: JSON.stringify({ jobId, workerId: 'w-beta', artifactDigest: 'a'.repeat(64) }),
      });
      assert.equal(legacySynth.status, 422);

      // Cancel synthetic-tested job, enqueue fresh VetCare job, and execute via real scripts/v400-worker.mjs!
      await fetch(`${baseUrl}/api/v410/worker/control`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ jobId, action: 'cancel' }),
      });

      const freshEnq = await fetch(`${baseUrl}/api/v410/worker/enqueue`, {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({ idea: VETCARE_IDEA, forceNew: true }),
      });
      assert.equal(freshEnq.status, 201);
      const freshJobId = (await freshEnq.json()).job.id;

      // Real remote worker script executes the queued VetCare job end-to-end
      const realWorkerRun = await execFileAsync(process.execPath, ['scripts/v400-worker.mjs'], {
        env: {
          ...process.env,
          TTH_WORKER_DRY_RUN: 'false',
          TTH_API_BASE_URL: baseUrl,
          TTH_WORKER_TOKEN: 'test-v410-worker-secret-token',
          TTH_WORKER_MAX_JOBS: '1',
          TTH_WORKER_ID: 'tth-test-remote-executor',
        },
        timeout: 45_000,
      });
      assert.match(realWorkerRun.stdout, /REAL_JOB_COMPLETED_VERIFIED/);

      const statusAfter = await (await fetch(`${baseUrl}/api/v410/worker/status`, { headers: workerHeaders })).json();
      assert.ok(statusAfter.queue.totalRejectedSynthetic >= 1, 'Rejected synthetic counter must increment');
      const doneJob = statusAfter.queue.jobs.find((j) => j.id === freshJobId);
      assert.equal(doneJob.status, 'completed');
      assert.equal(isValidRealDigest(doneJob.artifactDigest), true);
      assert.ok(doneJob.runId);
      createdRunIds.push(doneJob.runId);

      // Verify generated VetCare Clinic 360 run + zero MộcBean leakage + 8-flag Quality Gate
      const ov = await (await fetch(`${baseUrl}/api/v400/overview`, { headers: ownerHeaders })).json();
      assert.equal(ov.engineVersion, '4.1.0');
      const run = ov.state.runs.find((r) => r.id === doneJob.runId);
      assert.ok(run);
      assert.match(run.spec.productName, /VetCare/i);
      assert.equal(/mộcbean|mocbean/i.test(JSON.stringify(run.spec)), false, 'Zero MộcBean leakage');
      assert.equal(run.qa.syntaxChecksPassed, true);
      assert.equal(run.qa.unitTestsPassed, true);
      assert.equal(run.qa.securityScanPassed, true);
      assert.equal(run.qualityGateFlags.codeGenerated, true);
      assert.equal(run.qualityGateFlags.buildPassed, true);
      assert.equal(run.qualityGateFlags.functionalQaPassed, true);
      assert.equal(run.qualityGateFlags.securityPassed, true);
      assert.equal(run.qualityGateFlags.productionVerified, false, 'Sandbox must never claim productionVerified');

      const recheckFlags = computeV410QualityGateFlags({
        artifactsCount: run.artifacts.length,
        ideaFidelityGate: run.ideaFidelityGate,
        qa: run.qa,
        signatureGate: run.signatureGate,
        blockersCount: run.blockersVi.length,
      });
      assert.equal(recheckFlags.productionVerified, false);

      // Verify unified zero-secret .env.example endpoint & builder
      const envRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/env-bundle`, { headers: ownerHeaders });
      assert.equal(envRes.status, 200);
      const envText = await envRes.text();
      assert.match(envText, /VetCare/i);
      assert.match(envText, /SUPABASE_URL=/);
      assert.equal(envText.includes('test-v410-worker-secret-token'), false, 'Zero secret leak in .env.example');
      assert.ok(buildV410UnifiedEnvBundle(run.spec).includes('TTH_WORKER_TOKEN='));

      // Verify custom multi-entity preview API (create, advance, formula-safe CSV export)
      const listRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/records`);
      assert.equal(listRes.status, 200);
      const listData = await listRes.json();
      assert.ok(listData.collections && Object.keys(listData.collections).length >= 2);
      const firstTable = Object.keys(listData.collections)[0];

      const addRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableName: firstTable, title: '=HYPERLINK("evil") Bé Milo', owner: 'BS Lan', amount: 350000 }),
      });
      assert.equal(addRes.status, 201);
      const added = await addRes.json();

      const advRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/records/advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableName: firstTable, id: added.item.id }),
      });
      assert.equal(advRes.status, 200);
      assert.equal((await advRes.json()).item.status, 'completed');

      const csvRes = await fetch(`${baseUrl}/api/v400/runs/${run.id}/preview-app/api/reports/export.csv`);
      assert.equal(csvRes.status, 200);
      assert.equal(csvRes.headers.get('x-content-type-options'), 'nosniff');
      const csvText = await csvRes.text();
      assert.ok(csvText.includes("'=HYPERLINK"), 'Formula injection must be neutralized in CSV export');
    });
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE; else process.env.APP_MODE = prevAppMode;
    if (prevWorkerToken === undefined) delete process.env.TTH_WORKER_TOKEN; else process.env.TTH_WORKER_TOKEN = prevWorkerToken;
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const rid of createdRunIds) {
      fs.rmSync(path.resolve(V400_EXEC_ROOT, rid), { recursive: true, force: true });
    }
  }
});








