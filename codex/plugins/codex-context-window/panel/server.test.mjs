import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createContextServer } from './server.mjs';

const MAIN = '01a22042-e5a7-7132-89df-fc6dc3a85e49';
const CHILD = '01a22042-e5a7-7132-89df-fc6dc3a85e50';
const PRIVATE = 'private fixture body';

async function fixture(t, options = {}) {
  const sessionsDir = await mkdtemp(join(tmpdir(), 'codex-context-http-'));
  const dated = join(sessionsDir, '2026', '11', '28');
  await mkdir(dated, { recursive: true });
  const usage = { input_tokens: 16_000, cached_input_tokens: 10_000, output_tokens: 80, total_tokens: 16_080 };
  async function add(id, source, second) {
    const rows = [
      { type: 'session_meta', payload: { id, source, cwd: PRIVATE, base_instructions: PRIVATE } },
      { type: 'turn_context', payload: { model: 'gpt-6.2-sol' } },
      { type: 'event_msg', payload: { type: 'user_message', message: PRIVATE } },
      { type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: usage, total_token_usage: usage, model_context_window: 160_800 } } },
    ];
    const lines = rows.map((record) => JSON.stringify({ timestamp: '2026-11-28T09:00:00Z', ...record })).join('\n');
    await writeFile(join(dated, `rollout-2026-11-28T09-00-${second}-${id}.jsonl`), lines + '\n');
  }
  await add(MAIN, 'vscode', '00');
  await add(CHILD, { subagent: {} }, '01');
  const server = createContextServer({ sessionsDir, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(sessionsDir, { recursive: true, force: true });
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test('serves the panel and only exposes telemetry for main sessions', async (t) => {
  const origin = await fixture(t);
  const page = await fetch(origin);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Context Window for Codex/);
  const list = await fetch(`${origin}/api/sessions`);
  const text = await list.text();
  assert.ok(!text.includes(PRIVATE));
  assert.deepEqual(JSON.parse(text).sessions.map((session) => session.conversationId), [MAIN]);
  const detail = await (await fetch(`${origin}/api/context`)).json();
  assert.equal(detail.conversationId, MAIN);
  assert.equal(detail.isFallbackLatest, true);
  assert.equal(detail.current.usagePct, 10);
  assert.ok(!JSON.stringify(detail).includes(PRIVATE));
  const unchanged = await (await fetch(`${origin}/api/context?conversationId=${MAIN}&etag=${encodeURIComponent(detail.etag)}`)).json();
  assert.equal(unchanged.unchanged, true);
  assert.equal(unchanged.isFallbackLatest, false);
});

test('rejects cross-site access, write methods and invalid conversation IDs', async (t) => {
  const origin = await fixture(t);
  assert.equal((await fetch(`${origin}/api/context`, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await fetch(`${origin}/api/context`, { method: 'POST' })).status, 405);
  assert.equal((await fetch(`${origin}/api/context?conversationId=..`)).status, 400);
  assert.equal((await fetch(`${origin}/telemetry.mjs`)).status, 404);
});

test('follows a new session as it starts, with explicit links overriding the default', async (t) => {
  const pending = '01a22042-e5a7-7132-89df-fc6dc3a85e51';
  let focus = MAIN;
  const origin = await fixture(t, { focusedSession: async () => focus });
  const first = await (await fetch(origin + '/api/context')).json();
  assert.equal(first.conversationId, MAIN);
  assert.equal(first.found, true);
  focus = pending;
  const next = await (await fetch(origin + '/api/context?etag=' + encodeURIComponent(first.etag))).json();
  assert.equal(next.conversationId, pending);
  assert.equal(next.found, false);
  const pinned = await (await fetch(origin + '/api/context?conversationId=' + MAIN)).json();
  assert.equal(pinned.conversationId, MAIN);
  assert.equal(pinned.found, true);
});
