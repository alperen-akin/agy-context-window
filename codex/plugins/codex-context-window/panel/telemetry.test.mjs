import assert from 'node:assert/strict';
import { appendFile, mkdtemp, open, rename, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createTelemetryReader, parseCodexSession, summarizeSession } from './telemetry.mjs';

const conversationId = '01a22042-e5a7-7132-89df-fc6dc3a85e49';
const options = { conversationId, mtime: 42, etag: 'test-etag' };
const sensitiveText = 'test-only private transcript content';

function row(type, payload, second = 0) {
  return { type, payload, timestamp: new Date(Date.UTC(2026, 10, 28, 7, 0, second)).toISOString() };
}

function event(type, payload, second) {
  return row('event_msg', { type, ...payload }, second);
}

function usage(input, cached, output, reasoning, total = input + output) {
  return {
    input_tokens: input,
    cached_input_tokens: cached,
    output_tokens: output,
    reasoning_output_tokens: reasoning,
    total_tokens: total,
  };
}

function count(last, accumulated, window, second, includesEarlierReasoning = true) {
  return event('token_count', {
    info: {
      last_token_usage: last,
      total_token_usage: accumulated,
      model_context_window: window,
      last_usage_includes_reasoning: includesEarlierReasoning,
    },
    rate_limits: { limit_id: sensitiveText },
  }, second);
}

async function fixturePath(t) {
  const folder = await mkdtemp(join(tmpdir(), 'codex-context-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return join(folder, 'session.jsonl');
}

async function parseFixture(t, rows, unfinished = '', config = options) {
  const path = await fixturePath(t);
  await writeFile(path, rows.map((entry) => JSON.stringify(entry)).join('\n') + unfinished);
  return parseCodexSession(path, config);
}

test('keeps raw context and accumulated counters distinct while grouping actual turns', async (t) => {
  const repeated = count(usage(44_000, 30_000, 600, 200), usage(80_000, 50_000, 1_250, 400), 258_400, 8, false);
  const data = await parseFixture(t, [
    row('session_meta', { id: conversationId, source: 'vscode', cwd: sensitiveText, instructions: sensitiveText }),
    event('task_started', { turn_id: 'first', model_context_window: 200_000 }, 1),
    row('turn_context', { turn_id: 'first', model: 'gpt-6.2-sol' }, 2),
    count(usage(20_000, 8_000, 500, 150), usage(20_000, 8_000, 500, 150), null, 3),
    row('response_item', { type: 'function_call', name: sensitiveText, arguments: sensitiveText }, 4),
    count(usage(34_000, 22_000, 150, 50), usage(54_000, 30_000, 650, 200), null, 5),
    event('task_complete', { turn_id: 'first', last_agent_message: sensitiveText }, 6),
    event('task_started', { turn_id: 'second', model_context_window: 250_000 }, 7),
    row('turn_context', { turn_id: 'second', model: 'gpt-6.2-astra' }, 7),
    repeated,
    { ...repeated, timestamp: new Date(Date.UTC(2026, 10, 28, 7, 0, 9)).toISOString() },
    event('task_complete', { turn_id: 'second', last_agent_message: sensitiveText }, 10),
  ], '\n{"type":"event_msg","payload":');

  assert.equal(data.title, 'Codex · 01a22042');
  assert.equal(data.contextLimit, 258_400);
  assert.equal(data.current.usagePct, 17.3);
  assert.equal(data.current.total, 44_600);
  assert.equal(data.current.free, 213_800);
  assert.equal(data.current.uncached, 14_000);
  assert.equal(data.current.cacheHitPct, 68.2);
  assert.equal(data.current.lastOut, 400);
  assert.equal(data.current.lastThinking, 200);
  assert.equal(data.current.lastCreatedAt, repeated.timestamp);
  assert.equal(data.breakdown.total, data.current.total);
  assert.equal(data.totals.totalTokens, 81_250);
  assert.equal(data.totals.outputTokens, 1250);
  assert.equal(data.totals.thinkingTokens, 400);
  assert.equal(data.totals.cacheSavingsPct, 62.5);
  assert.equal(data.totals.durationMs, 9000);
  assert.equal(data.totals.turns, 2);
  assert.equal(data.totals.tools, null);
  assert.deepEqual(data.timeline.map(({ turnNumber, stepIndex, modelChanged }) => [turnNumber, stepIndex, modelChanged]), [
    [1, 1, false], [1, 2, false], [2, 3, true],
  ]);
  assert.deepEqual(data.topSpikes, [{ stepIndex: 2, turnNumber: 1, delta: 13_650 }]);
  assert.deepEqual(data.modelsUsed.map(({ id, turns }) => [id, turns]), [['gpt-6.2-sol', 1], ['gpt-6.2-astra', 1]]);
  assert.equal(summarizeSession(data).modelFamily, 'GPT');
  assert.doesNotMatch(JSON.stringify(data), new RegExp(sensitiveText));
});

test('leaves missing counters, limit and unsupported metrics unknown after a model change', async (t) => {
  const data = await parseFixture(t, [
    event('task_started', { turn_id: 'first', model_context_window: 200_000 }, 1),
    row('turn_context', { turn_id: 'first', model: 'gpt-6.2-sol' }, 2),
    count(usage(30_000, 1, 10, 0), null, null, 3),
    event('task_started', { turn_id: 'second' }, 4),
    row('turn_context', { turn_id: 'second', model: 'gpt-6.2-astra' }, 4),
    count({ total_tokens: 5_000, input_tokens: 10, cached_input_tokens: 20 }, null, null, 6),
  ]);
  const summary = summarizeSession(data);
  assert.equal(data.contextLimit, null);
  assert.equal(summary.contextLimit, null);
  assert.equal(summary.usagePct, null);
  assert.equal(summary.cacheHitPct, null);
  assert.equal(summary.outputTokens, null);
  assert.equal(data.current.free, null);
  assert.equal(data.current.uncached, null);
  assert.equal(data.breakdown, null);
  assert.equal(data.timeline[1].delta, -25_010);
  assert.equal(data.timeline[1].isCompaction, false);
  assert.equal(data.totals.compactionCount, 0);
  assert.equal(data.totals.turns, 2);
  assert.deepEqual(data.toolImpact, []);
  assert.deepEqual(data.topSpikes, []);
});

test('counts persisted compaction checkpoints once and never attributes a token delta to them', async (t) => {
  const checkpoint = row('compacted', { message: sensitiveText, replacement_history: [] }, 3);
  const data = await parseFixture(t, [
    event('task_started', { turn_id: 'only' }, 1),
    count(usage(30_000, 100, 0, 0), usage(30_000, 100, 0, 0), 200_000, 2),
    checkpoint,
    event('context_compacted', {}, 3),
    count(usage(10_000, 100, 0, 0), usage(40_000, 200, 0, 0), 200_000, 4),
    row('compacted', { message: sensitiveText, replacement_history: [] }, 5),
    event('context_compacted', {}, 6),
  ]);
  assert.equal(data.totals.compactionCount, 2);
  assert.equal(data.totals.totalFreedTokens, null);
  assert.equal(data.timeline[0].isCompaction, false);
  assert.equal(data.timeline[1].isCompaction, true);
  assert.deepEqual(data.compactions[0], {
    turnNumber: 1, stepIndex: 2, freed: null, before: null, after: null, createdAt: checkpoint.timestamp,
  });
  assert.equal(data.compactions[1].stepIndex, null);
  assert.doesNotMatch(JSON.stringify(data), new RegExp(sensitiveText));
});

test('skips child rollouts and sessions without context telemetry', async (t) => {
  const tokenCount = count(usage(100, 20, 10, 0), null, 200_000, 2);
  const cases = [
    [row('session_meta', { parent_thread_id: conversationId }), tokenCount],
    [row('session_meta', { source: { subagent: { thread_spawn: { parent_thread_id: conversationId } } } }), tokenCount],
    [event('task_started', { turn_id: 'empty' }, 0), event('token_count', { info: null }, 1)],
  ];
  for (const records of cases) assert.equal(await parseFixture(t, records), null);
  assert.equal(await parseFixture(t, [tokenCount], '', { conversationId: sensitiveText }), null);
});

test('reads across stream chunks and handles a complete final record without a newline', async (t) => {
  const data = await parseFixture(t, [
    row('response_item', { type: 'message', content: 'İ'.repeat(400_000) }),
    event('turn_started', { turn_id: 'only', model_context_window: 20_000 }, 1),
    row('turn_context', { turn_id: 'only', model: '<script>unapproved model</script>' }, 1),
    count(usage(19_999, 0, 1, 0), null, null, 2),
  ]);
  assert.equal(data.contextLimit, 20_000);
  assert.equal(data.current.usagePct, 100);
  assert.equal(data.current.free, 0);
  assert.equal(data.model, null);
  assert.equal(data.runway.alertLevel, 'critical');
});

test('reads only appended bytes and continues across a split UTF-8 character and record', async (t) => {
  const path = await fixturePath(t);
  const first = event('task_started', { turn_id: 'first' }, 1);
  const firstCount = count(usage(100, 0, 1, 0), null, 20_000, 2);
  const transcript = row('response_item', { type: 'message', content: sensitiveText.repeat(40_000) });
  const initial = [transcript, first, firstCount].map((entry) => JSON.stringify(entry) + '\n').join('');
  await writeFile(path, initial);

  const handle = await open(path, 'r');
  const handlePrototype = Object.getPrototypeOf(handle);
  await handle.close();
  const read = t.mock.method(handlePrototype, 'read');
  const reader = createTelemetryReader(path);
  const before = await reader.read(options);
  const initialReads = read.mock.calls.length;
  assert.ok(initialReads > 1);
  assert.equal(read.mock.calls[0].arguments[3], 0);
  assert.equal(before.totals.turns, 1);

  const turnId = 'ş';
  const context = Buffer.from(JSON.stringify(row('turn_context', { turn_id: turnId, model: 'gpt-6.2-sol' }, 3)) + '\n');
  const split = context.indexOf(Buffer.from(turnId)) + 1;
  await appendFile(path, context.subarray(0, split));
  assert.deepEqual(await reader.read(options), before);
  assert.deepEqual(read.mock.calls[initialReads].arguments.slice(1), [0, split, Buffer.byteLength(initial)]);

  const more = [
    count(usage(120, 0, 1, 0), null, 20_000, 4),
    event('task_started', { turn_id: turnId }, 5),
    count(usage(140, 0, 1, 0), null, 20_000, 6),
  ].map((entry) => JSON.stringify(entry) + '\n').join('');
  const append = Buffer.concat([context.subarray(split), Buffer.from(more)]);
  await appendFile(path, append);
  const after = await reader.read({ ...options, mtime: 43, etag: 'appended' });
  assert.deepEqual(read.mock.calls[initialReads + 1].arguments.slice(1), [0, append.length, Buffer.byteLength(initial) + split]);
  assert.equal(read.mock.calls.length, initialReads + 2);
  assert.equal(after.totals.turns, 2);
  assert.deepEqual(after.timeline.map((step) => step.turnNumber), [1, 2, 2]);
  assert.equal(after.mtime, 43);
  assert.equal(after.etag, 'appended');
  assert.doesNotMatch(JSON.stringify(after), new RegExp(sensitiveText));
  assert.deepEqual(after, await parseCodexSession(path, { ...options, mtime: 43, etag: 'appended' }));
});

test('previews an unterminated record without mutating committed state or returned snapshots', async (t) => {
  const path = await fixturePath(t);
  const sample = JSON.stringify(count(usage(200, 0, 1, 0), null, 20_000, 3));
  await writeFile(path, [
    count(usage(100, 0, 1, 0), null, 20_000, 1),
    row('compacted', { message: sensitiveText }, 2),
  ].map((entry) => JSON.stringify(entry) + '\n').join('') + sample);
  const reader = createTelemetryReader(path);
  const preview = await reader.read(options);
  assert.equal(preview.current.total, 201);
  assert.equal(preview.compactions[0].stepIndex, 2);
  preview.timeline[0].total = 0;
  preview.timeline[0].tools.push(sensitiveText);
  preview.compactions[0].stepIndex = -1;

  await appendFile(path, 'invalid\n');
  const discarded = await reader.read(options);
  assert.equal(discarded.current.total, 101);
  assert.equal(discarded.timeline[0].total, 101);
  assert.deepEqual(discarded.timeline[0].tools, []);
  assert.equal(discarded.compactions[0].stepIndex, null);

  await appendFile(path, sample);
  await reader.read(options);
  await appendFile(path, '\n');
  const committed = await reader.read(options);
  assert.equal(committed.timeline.length, 2);
  assert.equal(committed.compactions[0].stepIndex, 2);
  assert.equal(discarded.compactions[0].stepIndex, null);
});

test('rebuilds after truncation, an equal-size edit and replacement at the same path', async (t) => {
  const path = await fixturePath(t);
  const line = (input) => JSON.stringify(count(usage(input, 0, 1, 0), null, 20_000, 1)) + '\n';
  const reader = createTelemetryReader(path);
  await writeFile(path, line(100) + line(110));
  assert.equal((await reader.read(options)).timeline.length, 2);

  await writeFile(path, line(200));
  assert.deepEqual((await reader.read(options)).timeline.map((step) => step.total), [201]);

  await writeFile(path, line(300));
  await utimes(path, 1, 1);
  assert.deepEqual((await reader.read(options)).timeline.map((step) => step.total), [301]);

  await rename(path, path + '.old');
  await writeFile(path, line(400) + line(500));
  assert.deepEqual((await reader.read(options)).timeline.map((step) => step.total), [401, 501]);
});
