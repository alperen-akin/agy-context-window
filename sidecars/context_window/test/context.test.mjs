import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResult,
  cleanSnippet,
  createDemoDataset,
  extractAgyToolSummary,
  formatModelLabel,
  inferContextLimit,
  inferModelFamily,
  summarizeSession,
} from '../main.mjs';

test('inferContextLimit infers limits across Gemini, Claude, and GPT models', () => {
  assert.equal(inferContextLimit('gemini-2.5-pro'), 1_000_000);
  assert.equal(inferContextLimit('claude-sonnet-4', 120_000), 200_000);
  assert.equal(inferContextLimit('claude-sonnet-4', 250_000), 1_000_000);
  assert.equal(inferContextLimit('gpt-5.2', 100_000), 475_000);
  assert.equal(inferContextLimit('gpt-5.2', 520_000), 1_000_000);
  assert.equal(inferContextLimit('gpt-4o'), 200_000);
});

test('formatModelLabel and inferModelFamily normalize model identifiers', () => {
  assert.equal(formatModelLabel('models/gemini-2.5-pro'), 'Gemini 2.5 Pro');
  assert.equal(formatModelLabel(''), 'Unknown');
  assert.equal(inferModelFamily('gemini-2.5-flash'), 'Gemini');
  assert.equal(inferModelFamily('claude-sonnet-4'), 'Claude');
  assert.equal(inferModelFamily('gpt-5.2'), 'GPT');
  assert.equal(inferModelFamily('custom-local-llm'), 'Other');
});

test('cleanSnippet extracts <USER_REQUEST> and truncates safely', () => {
  const wrapped = 'System header <USER_REQUEST>  Fix   contrast in https://example.com/ui  </USER_REQUEST>';
  assert.equal(cleanSnippet(wrapped), 'Fix contrast in [link]');
  const longText = 'a'.repeat(80);
  const clipped = cleanSnippet(longText, 20);
  assert.equal(clipped, 'a'.repeat(17) + '…');
  assert.ok(clipped.length <= 20);
});

test('extractAgyToolSummary extracts tool names and compact argument hints', () => {
  const out = extractAgyToolSummary([
    { name: 'read_file', args: { Path: 'C:\\repo\\src\\styles.css' } },
    { tool: 'run_command', input: { CommandLine: 'npm   test' } },
  ]);
  assert.deepEqual(out, [
    { name: 'read_file', hint: 'styles.css' },
    { name: 'run_command', hint: 'npm test' },
  ]);
});

test('buildResult calculates breakdown, runway, compactions, cache savings, toolImpact, and modelsUsed', () => {
  const turns = [
    {
      turnNumber: 1,
      stepIndex: 2,
      createdAt: '2026-11-28T00:00:00Z',
      model: 'gemini-2.5-pro',
      total: 200_000,
      cached: 0,
      uncached: 200_000,
      out: 2_000,
      thinking: 1_000,
      hitPct: 0,
      delta: 200_000,
      tools: [{ name: 'read_file', hint: 'a.ts' }, { name: 'grep_search', hint: 'foo' }],
      causedBy: [],
    },
    {
      turnNumber: 2,
      stepIndex: 4,
      createdAt: '2026-11-28T00:02:00Z',
      model: 'gemini-2.5-pro',
      total: 500_000,
      cached: 190_000,
      uncached: 310_000,
      out: 3_000,
      thinking: 1_500,
      hitPct: 38,
      delta: 300_000,
      tools: [{ name: 'run_command', hint: 'npm test' }],
      causedBy: [{ name: 'read_file', hint: 'a.ts' }, { name: 'grep_search', hint: 'foo' }],
    },
    {
      turnNumber: 3,
      stepIndex: 6,
      createdAt: '2026-11-28T00:04:00Z',
      model: 'gemini-2.5-pro',
      total: 260_000,
      cached: 230_000,
      uncached: 30_000,
      out: 1_500,
      thinking: 500,
      hitPct: 88.5,
      delta: -240_000,
      tools: [{ name: 'edit_file', hint: 'a.ts' }],
      causedBy: [{ name: 'run_command', hint: 'npm test' }],
    },
    {
      turnNumber: 4,
      stepIndex: 8,
      createdAt: '2026-11-28T00:06:00Z',
      model: 'gemini-2.5-flash',
      total: 780_000,
      cached: 700_000,
      uncached: 80_000,
      out: 4_000,
      thinking: 0,
      hitPct: 89.7,
      delta: 520_000,
      tools: [],
      causedBy: [{ name: 'edit_file', hint: 'a.ts' }],
    },
  ];

  const res = buildResult({
    source: 'agy',
    conversationId: '11111111-2222-4333-8444-555555555599',
    title: 'Unit test session',
    etag: 'agy:test',
    mtime: 1000,
    turns,
    totalOutputTokens: 10_500,
    totalThinkingTokens: 3_000,
    totalToolCalls: 4,
    firstTs: Date.parse('2026-11-28T00:00:00Z'),
    lastTs: Date.parse('2026-11-28T00:06:00Z'),
  });

  assert.equal(res.current.usagePct, 78);
  assert.equal(res.runway.alertLevel, 'warn');
  assert.equal(res.runway.turnsTo85, 1);

  assert.equal(res.compactions.length, 1);
  assert.equal(res.compactions[0].turnNumber, 3);
  assert.equal(res.compactions[0].freed, 240_000);
  assert.equal(res.totals.compactionCount, 1);
  assert.equal(res.totals.totalFreedTokens, 240_000);

  // Total cached read = 0 + 190k + 230k + 700k = 1,120,000; fresh = 200k + 310k + 30k + 80k = 620,000
  assert.equal(res.totals.totalCachedRead, 1_120_000);
  assert.equal(res.totals.totalFreshInput, 620_000);
  assert.equal(res.totals.cacheSavingsPct, 64.4);

  assert.equal(res.modelsUsed.length, 2);
  assert.equal(res.timeline[2].isCompaction, true);
  assert.equal(res.timeline[3].modelChanged, true);

  // toolImpact: edit_file got 520,000, read_file got 100k + 150k = 250k, grep_search got 250k
  assert.equal(res.toolImpact[0].tool, 'edit_file');
  assert.equal(res.toolImpact[0].tokens, 520_000);
  assert.equal(res.toolImpact.length, 3);

  const summary = summarizeSession(res);
  assert.equal(summary.compactionCount, 1);
  assert.equal(summary.cacheSavingsPct, 64.4);
  assert.equal(summary.modelFamily, 'Gemini');
});

test('createDemoDataset provides 4 sessions with rich v3 telemetry in active demo session', () => {
  const { items, byId } = createDemoDataset();
  assert.equal(items.length, 4);
  assert.equal(byId.size, 4);

  const active = items[0];
  assert.equal(active.current.usagePct, 78);
  assert.ok(active.compactions.length >= 1);
  assert.ok(active.toolImpact.length >= 3);
  assert.ok(active.totals.cacheSavingsPct > 50);
  assert.ok(active.topSpikes.length === 5);
});
