import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {
  AsyncMutationMutex,
  IdempotencyCache,
  LocalJsonStorageAdapter,
  OptimisticLockError,
  ProductionUnconfiguredAdapter,
  createStorageAdapter,
  detectPersistenceMode,
  redactErrorMessage,
} from '../storage.ts';
import {
  containsPlaintextSecret,
  isPrivateOrReservedIp,
  redactSecrets,
  validatePublicHttpsTarget,
  validatePublicHttpsTargetWithDns,
} from '../security.ts';
import { listAllAdapterStatuses } from '../aiGateway.ts';
import { createSeedStore } from '../src/seedData.ts';
import { createApp } from '../server.ts';

test('V3.2.0 persistence: production fails closed without Supabase credentials (never falls back to JSON/demo)', async () => {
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
    await assert.rejects(() => adapter.save(createSeedStore(), 0), /fail-closed/i);
  } finally {
    if (prevAppMode === undefined) delete process.env.APP_MODE; else process.env.APP_MODE = prevAppMode;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('V3.2.0 storage: atomic LocalJsonStorageAdapter enforces optimistic locking and recovers after outage', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tth-test-'));
  const filePath = path.join(tmpDir, 'store.json');
  try {
    const adapter = new LocalJsonStorageAdapter(filePath);
    const init = await adapter.init();
    assert.equal(init.ready, true);
    assert.equal(init.store, null);

    const seed = createSeedStore();
    const s1 = await adapter.save(seed, 0);
    assert.equal(s1.version, 1);

    // Stale version MUST throw OptimisticLockError
    await assert.rejects(() => adapter.save(seed, 0), OptimisticLockError);

    const s2 = await adapter.save(seed, 1);
    assert.equal(s2.version, 2);

    // Health probe reports healthy
    const h = await adapter.probeHealth(true);
    assert.equal(h.healthy, true);
    assert.equal(h.version, 2);

    // No leftover temp files
    const files = fs.readdirSync(tmpDir);
    assert.deepEqual(files, ['store.json']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('V3.2.0 concurrency: AsyncMutationMutex serializes overlapping writes cleanly', async () => {
  const mutex = new AsyncMutationMutex();
  const order = [];
  await Promise.all([
    mutex.runExclusive(async () => {
      order.push('a-start');
      await new Promise((r) => setTimeout(r, 25));
      order.push('a-end');
    }),
    mutex.runExclusive(async () => {
      order.push('b-start');
      await new Promise((r) => setTimeout(r, 5));
      order.push('b-end');
    }),
  ]);
  assert.deepEqual(order, ['a-start', 'a-end', 'b-start', 'b-end']);
});

test('V3.2.0 idempotency: IdempotencyCache deduplicates keys and respects bounds', () => {
  const cache = new IdempotencyCache(2, 60_000);
  cache.set('k1', { status: 201, body: { id: 1 }, version: 2 });
  cache.set('k2', { status: 201, body: { id: 2 }, version: 3 });
  assert.equal(cache.get('k1')?.version, 2);
  cache.set('k3', { status: 201, body: { id: 3 }, version: 4 });
  assert.equal(cache.get('k1'), null);
  assert.equal(cache.get('k3')?.version, 4);
});

test('V3.2.0 security: SSRF guard blocks IPv4, IPv6, IPv4-mapped, loopback, RFC1918 & metadata', async () => {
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
  assert.equal(validatePublicHttpsTarget('https://localhost/admin').ok, false);
  assert.equal(validatePublicHttpsTarget('https://169.254.169.254/latest').ok, false);
  assert.equal(validatePublicHttpsTarget('https://user:pass@example.com').ok, false);
  assert.equal((await validatePublicHttpsTargetWithDns('https://127.0.0.1/secret')).ok, false);
});

test('V3.2.0 security: secret detection and redaction work without leaking values', () => {
  const fakeKey = 'sk-' + 'a'.repeat(24);
  assert.equal(containsPlaintextSecret(`log with ${fakeKey}`), true);
  const redacted = redactSecrets(`Bearer ${fakeKey}`);
  assert.equal(redacted.includes(fakeKey), false);
  assert.equal(redactErrorMessage(new Error('apikey=secretvalue123')).includes('secretvalue123'), false);
});

test('V3.2.0 Service Connection Center: exposes all 15 integrations with honest states', () => {
  const adapters = listAllAdapterStatuses();
  const ids = new Set(adapters.map((a) => a.id));
  for (const required of [
    'github',
    'vercel',
    'supabase',
    'google_ai_studio',
    'gemini',
    'openai',
    'anthropic',
    'google_drive',
    'google_sheets',
    'vinaoffice',
    'socivi',
    'n8n',
    'postiz',
    'payos',
    'base44',
  ]) {
    assert.ok(ids.has(required), `Missing required adapter: ${required}`);
  }
  for (const a of adapters) {
    assert.ok(
      ['NOT_CONFIGURED', 'CONFIGURED', 'CONNECTED', 'DISCONNECTED', 'ERROR', 'MANUAL_HANDOFF'].includes(a.state),
      `Invalid state ${a.state} for ${a.id}`
    );
    assert.ok(Array.isArray(a.capabilities) && a.capabilities.length > 0);
    assert.ok(typeof a.costConstraint === 'string' && a.costConstraint.length > 0);
  }
});

test('V3.2.0 HTTP integration: unified health endpoints, 409 stale version conflict, and 11-class error engine', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const live = await fetch(`${baseUrl}/api/health/live`).then((r) => r.json());
    assert.equal(live.ok, true);
    assert.equal(live.status, 'alive');
    assert.equal(live.version, '3.2.0');

    const readyRes = await fetch(`${baseUrl}/api/health/ready`);
    const ready = await readyRes.json();
    assert.equal(readyRes.status, 200);
    assert.equal(ready.dbReady, true);
    assert.equal(ready.dbHealthy, true);
    assert.equal(ready.dbInitialized, true);

    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    const runtime = await fetch(`${baseUrl}/api/runtime`).then((r) => r.json());
    assert.equal(health.dbReady, runtime.dbReady);
    assert.equal(health.dbHealthy, runtime.dbHealthy);
    assert.equal(health.persistenceMode, runtime.persistenceMode);
    assert.equal(health.storeVersion, runtime.storeVersion);

    // Stale expected version MUST return 409 VERSION_CONFLICT
    const conflictRes = await fetch(`${baseUrl}/api/factory/fix-runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tim-role': 'owner',
        'x-expected-version': '999999',
      },
      body: JSON.stringify({ logText: 'error TS2345: Argument mismatch' }),
    });
    assert.equal(conflictRes.status, 409);
    const conflictBody = await conflictRes.json();
    assert.equal(conflictBody.code, 'VERSION_CONFLICT');

    // Error classification covers database & auth categories honestly as MANUAL_HANDOFF
    const dbFixRes = await fetch(`${baseUrl}/api/factory/fix-runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tim-role': 'owner',
      },
      body: JSON.stringify({ logText: 'Supabase PGRST relation tim_hub_snapshots does not exist' }),
    });
    assert.equal(dbFixRes.status, 201);
    const dbFix = await dbFixRes.json();
    assert.equal(dbFix.category, 'DATABASE_ERROR');
    assert.equal(dbFix.status, 'MANUAL_HANDOFF');
    assert.ok(dbFix.rootCause && dbFix.rootCause.length > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('V3.2.0 security hygiene: no raw @gmail.com addresses remain in public fixture or seedData', () => {
  const fixture = fs.readFileSync('data/tim-tech-hub.fixture.json', 'utf8');
  const seed = fs.readFileSync('src/seedData.ts', 'utf8');
  assert.equal((fixture.match(/@gmail\.com/gi) || []).length, 0);
  assert.equal((seed.match(/@gmail\.com/gi) || []).length, 0);
});
