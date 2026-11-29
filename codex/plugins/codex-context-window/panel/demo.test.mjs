import assert from 'node:assert/strict';
import test from 'node:test';
import { startDemo } from './demo.mjs';

test('uses the latest fake session by default and never falls back for an unknown ID', async (t) => {
  const demo = await startDemo({ port: 0 });
  t.after(demo.stop);
  assert.equal(new URL(demo.url).hostname, '127.0.0.1');
  assert.equal((await fetch(demo.url)).status, 200);

  async function load(route) {
    const response = await fetch(new URL(route, demo.url));
    assert.equal(response.status, 200);
    return response.json();
  }

  const latest = await load('/api/context');
  assert.equal(latest.found, true);
  assert.equal(latest.isFallbackLatest, true);
  assert.equal(latest.conversationId, 'd3a00001-0000-4000-8000-000000000001');
  assert.equal(latest.current.usagePct, 58.5);
  assert.equal(latest.totals.compactionCount, 1);
  assert.equal(latest.timeline.length, 32);
  assert.equal(latest.timeline.filter((point) => point.modelChanged).length, 1);

  const { sessions } = await load('/api/sessions');
  assert.deepEqual(sessions.map((session) => session.usagePct), [58.5, 96.5, 76.5, 21]);
  const named = await load(`/api/context?conversationId=${sessions[1].conversationId}`);
  assert.equal(named.isFallbackLatest, false);
  assert.equal(named.current.usagePct, 96.5);
  const missing = await load('/api/context?conversationId=00000000-0000-4000-8000-000000000000');
  assert.equal(missing.found, false);
});
