import test from 'node:test';
import assert from 'node:assert/strict';
import { attachVerifiedActor, getVerifiedActor } from '../auth.ts';

test('production worker token passes only exact remote executor routes, without Owner promotion', async () => {
  const keys = ['APP_MODE', 'TTH_WORKER_TOKEN', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'];
  const original = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  const fetchBefore = globalThis.fetch;
  const calls = [];
  try {
    process.env.APP_MODE = 'production';
    process.env.TTH_WORKER_TOKEN = 'synthetic-test-worker-credential';
    process.env.SUPABASE_URL = 'https://auth.invalid';
    process.env.SUPABASE_ANON_KEY = 'test-anon';
    globalThis.fetch = async (url, init) => {
      calls.push(String(init?.headers?.Authorization || ''));
      return new Response(null, { status: 401 });
    };
    async function check(method, route, token) {
      const req = { method, path: route, headers: token === undefined ? {} : { authorization: 'Bearer ' + token } };
      let status = 200, next = false;
      const res = {
        setHeader() {},
        status(code) { status = code; return this; },
        json() { return this; },
      };
      await attachVerifiedActor(req, res, () => { next = true; });
      return { status, next, actor: getVerifiedActor(req) };
    }
    for (const [method, route] of [['GET','/v410/worker/status'],['POST','/v410/worker/execute-next']]) {
      const result = await check(method, route, process.env.TTH_WORKER_TOKEN);
      assert.equal(result.next, true);
      assert.equal(result.actor.role, 'viewer');
      assert.equal(result.actor.authenticated, false);
      assert.deepEqual(result.actor.allowedProjects, []);
    }
    for (const [method, route] of [['GET','/projects'],['POST','/v410/worker/enqueue'],['POST','/v410/worker/complete'],['GET','/v410/worker/execute-next'],['POST','/v410/worker/status'],['GET','/v410/worker/status/extra']]) {
      const result = await check(method, route, process.env.TTH_WORKER_TOKEN);
      assert.equal(result.status, 401);
      assert.equal(result.next, false);
    }
    assert.equal(calls.length, 0, 'valid machine credential must never be sent to Supabase');
    for (const token of [undefined, '', 'wrong-token']) {
      const result = await check('POST', '/v410/worker/execute-next', token);
      assert.equal(result.status, 401);
      assert.equal(result.next, false);
    }
    delete process.env.TTH_WORKER_TOKEN;
    const missing = await check('GET', '/v410/worker/status', 'synthetic-test-worker-credential');
    assert.equal(missing.status, 401);
    assert.equal(missing.next, false);
  } finally {
    globalThis.fetch = fetchBefore;
    for (const k of keys) {
      if (original[k] === undefined) delete process.env[k];
      else process.env[k] = original[k];
    }
  }
});
