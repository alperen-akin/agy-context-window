/**
 * Antigravity Context Window sidecar backend (v3.0.0).
 *
 * Read-only observer of Google Antigravity transcripts:
 *   <appData>/brain/<conversationId>/.system_generated/logs/transcript.jsonl
 *
 * Supports standalone preview mode via `--demo` or `DEMO_MODE=1`.
 *
 * Exposes:
 *   GET /
 *   GET /styles.css, /app.js, /fonts/Geist.ttf, /fonts/GeistMono.ttf
 *   GET /api/context?conversationId=<id>&etag=<etag>
 *   GET /api/sessions?limit=120
 */
import { access, readdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ID_RE = /^[0-9a-f-]{8,}$/i;
const DEMO_MODE = process.argv.includes('--demo') || process.env.DEMO_MODE === '1';

const STATIC = {
  '/styles.css': ['styles.css', 'text/css; charset=utf-8', false],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8', false],
  '/fonts/Geist.ttf': ['fonts/Geist.ttf', 'font/ttf', true],
  '/fonts/GeistMono.ttf': ['fonts/GeistMono.ttf', 'font/ttf', true],
};

// ---------------------------------------------------------------------------
// Async filesystem helpers
// ---------------------------------------------------------------------------

async function pathExists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function safeReaddir(p) {
  try {
    return await readdir(p);
  } catch {
    return [];
  }
}

async function statOf(p) {
  try {
    const s = await stat(p);
    return { size: s.size, mtimeMs: s.mtimeMs, ino: s.ino };
  } catch {
    return { size: -1, mtimeMs: 0, ino: 0 };
  }
}

async function findAppDataDirs() {
  const dataDir = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
  if (dataDir) {
    for (let d = dataDir; d !== dirname(d); d = dirname(d)) {
      if (basename(d) !== 'sidecar_data') continue;
      const appData = dirname(d);
      if (await pathExists(join(appData, 'brain'))) return [appData];
    }
  }
  const root = join(homedir(), '.gemini');
  const entries = (await safeReaddir(root)).sort();
  const checks = await Promise.all(
    entries.map(async (name) => {
      const candidate = join(root, name);
      return (await pathExists(join(candidate, 'brain'))) ? candidate : null;
    }),
  );
  return checks.filter(Boolean);
}

async function findTranscriptPath(convId) {
  if (!convId || !ID_RE.test(convId)) return null;
  const dirs = await findAppDataDirs();
  for (const appData of dirs) {
    const p = join(appData, 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
    if (await pathExists(p)) return p;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Formatting & inference helpers
// ---------------------------------------------------------------------------

export function inferContextLimit(model, maxSeenTotal = 0) {
  const m = String(model || '').toLowerCase();
  if (m.includes('gemini')) return 1_000_000;
  if (m.includes('claude')) return maxSeenTotal > 200_000 ? 1_000_000 : 200_000;
  if (m.includes('gpt-6') || m.includes('gpt-5')) return maxSeenTotal > 475_000 ? 1_000_000 : 475_000;
  if (m.includes('gpt-4') || m.includes('o3') || m.includes('o4')) return 200_000;
  return 1_000_000;
}

export function formatModelLabel(model) {
  if (!model) return 'Unknown';
  return String(model)
    .replace(/^models\//i, '')
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export function inferModelFamily(modelOrLabel) {
  const m = String(modelOrLabel || '').toLowerCase();
  if (m.includes('gemini')) return 'Gemini';
  if (m.includes('claude')) return 'Claude';
  if (m.includes('gpt') || /\bo[134]\b/.test(m)) return 'GPT';
  return 'Other';
}

export function cleanSnippet(raw, maxLen = 68) {
  if (!raw) return '';
  let text = String(raw);
  const m = text.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  if (m) text = m[1];
  text = text.replace(/https?:\/\/\S+/g, '[link]').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > maxLen ? text.slice(0, maxLen - 3) + '…' : text;
}

export function extractAgyToolSummary(toolCalls) {
  if (!Array.isArray(toolCalls) || !toolCalls.length) return [];
  return toolCalls.map((tc) => {
    const name = String(tc?.name || tc?.tool || 'tool');
    let argHint = '';
    const args = tc?.args || tc?.arguments || tc?.input;
    if (args && typeof args === 'object') {
      const candidate =
        args.Path ||
        args.path ||
        args.CommandLine ||
        args.query ||
        args.toolSummary ||
        args.TypeName ||
        args.Role ||
        args.focus ||
        '';
      if (candidate) {
        const s = String(candidate).replace(/\s+/g, ' ').trim();
        argHint = s.includes('\\') || s.includes('/') ? basename(s) : s.slice(0, 36);
      }
    }
    return { name, hint: argHint };
  });
}

// ---------------------------------------------------------------------------
// Antigravity transcript parser (incremental cache by mtimeMs + size)
// ---------------------------------------------------------------------------

const agyCache = new Map();

async function parseAgyTranscript(convId, filePath, knownStat = null) {
  const st = knownStat || (await statOf(filePath));
  if (st.size < 0) {
    agyCache.delete(filePath);
    return null;
  }

  const key = `${st.mtimeMs}:${st.size}`;
  const cached = agyCache.get(filePath);
  if (cached && cached.key === key) return cached.parsed;

  let raw = '';
  try {
    raw = await readFile(filePath, 'utf-8');
  } catch {
    return null;
  }

  const lines = raw.split(/\r?\n/);
  const turns = [];
  let title = '';
  let firstTs = null;
  let lastTs = null;
  let totalOutputTokens = 0;
  let totalThinkingTokens = 0;
  let totalToolCalls = 0;
  let prevTotal = 0;
  let pendingTools = [];

  for (const line of lines) {
    if (!line || line[0] !== '{') continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    if (obj.created_at) {
      const ts = Date.parse(obj.created_at);
      if (Number.isFinite(ts)) {
        if (firstTs === null) firstTs = ts;
        lastTs = ts;
      }
    }

    if (
      !title &&
      (obj.source === 'USER_EXPLICIT' || obj.source === 'USER' || obj.type === 'USER_INPUT') &&
      typeof obj.content === 'string'
    ) {
      title = cleanSnippet(obj.content);
    }

    const hasUsage =
      typeof obj.input_tokens === 'number' ||
      typeof obj.cache_read_tokens === 'number' ||
      typeof obj.output_tokens === 'number' ||
      typeof obj.thinking_tokens === 'number' ||
      typeof obj.reasoning_tokens === 'number';

    if (hasUsage && obj.model) {
      const uncached = Number(obj.input_tokens) || 0;
      const cachedTok = Number(obj.cache_read_tokens) || 0;
      const outTok = Number(obj.output_tokens) || 0;
      const thinkingTok = Number(obj.thinking_tokens ?? obj.reasoning_tokens) || 0;
      const total = uncached + cachedTok;
      const hitPct = total > 0 ? (cachedTok / total) * 100 : 0;
      const delta = turns.length === 0 ? total : total - prevTotal;
      const currentTools = extractAgyToolSummary(obj.tool_calls);

      totalOutputTokens += outTok;
      totalThinkingTokens += thinkingTok;
      totalToolCalls += currentTools.length;

      turns.push({
        turnNumber: turns.length + 1,
        stepIndex: Number(obj.step_index) || turns.length + 1,
        createdAt: obj.created_at || null,
        model: String(obj.model || ''),
        total,
        cached: cachedTok,
        uncached,
        out: outTok,
        thinking: thinkingTok,
        hitPct: Math.round(hitPct * 10) / 10,
        delta,
        tools: currentTools,
        causedBy: pendingTools,
      });

      prevTotal = total;
      pendingTools = currentTools;
    }
  }

  const parsed = buildResult({
    source: 'agy',
    conversationId: convId,
    title: title || `Conversation ${convId.slice(0, 8)}`,
    etag: `agy:${key}`,
    mtime: st.mtimeMs,
    turns,
    totalOutputTokens,
    totalThinkingTokens,
    totalToolCalls,
    firstTs,
    lastTs,
  });

  if (agyCache.size >= 250) {
    agyCache.delete(agyCache.keys().next().value);
  }
  agyCache.set(filePath, { key, parsed });
  return parsed;
}

// ---------------------------------------------------------------------------
// Result Builder (with Token Breakdown & Context Runway)
// ---------------------------------------------------------------------------

export function buildResult({
  source,
  conversationId,
  title,
  etag,
  mtime,
  turns,
  totalOutputTokens,
  totalThinkingTokens = 0,
  totalToolCalls,
  firstTs,
  lastTs,
}) {
  const latest = turns.length ? turns[turns.length - 1] : null;
  const maxSeen = turns.reduce((acc, t) => Math.max(acc, t.total), 0);
  const contextLimit = inferContextLimit(latest?.model, maxSeen);
  const currentTotal = latest?.total || 0;
  const currentCached = latest?.cached || 0;
  const currentUncached = latest?.uncached || 0;
  const freeTokens = Math.max(0, contextLimit - currentTotal);
  const usagePct = contextLimit > 0 ? Math.round((currentTotal / contextLimit) * 1000) / 10 : 0;

  // Token breakdown for active/latest turn
  const cacheReadTokens = currentCached;
  const inputTokens = currentTotal;
  const freshInput = Math.max(0, inputTokens - cacheReadTokens);
  const outputTokens = latest?.out || 0;
  const thinkingTokens = latest?.thinking || 0;
  const breakdownTotal = cacheReadTokens + freshInput + outputTokens + thinkingTokens;
  const pctOf = (v) => (breakdownTotal > 0 ? Math.round((v / breakdownTotal) * 1000) / 10 : 0);
  const breakdown = {
    cached: cacheReadTokens,
    freshInput,
    output: outputTokens,
    thinking: thinkingTokens,
    total: breakdownTotal,
    cachedPct: pctOf(cacheReadTokens),
    freshInputPct: pctOf(freshInput),
    outputPct: pctOf(outputTokens),
    thinkingPct: pctOf(thinkingTokens),
  };

  // Context runway toward 85% threshold using last up to 5 positive-growth turns
  const thresholdPct = 85;
  const positiveDeltas = turns
    .slice(1)
    .filter((t) => t.delta > 0)
    .slice(-5)
    .map((t) => t.delta);
  const avgDeltaPerTurn =
    positiveDeltas.length >= 2
      ? Math.round(positiveDeltas.reduce((acc, d) => acc + d, 0) / positiveDeltas.length)
      : 0;

  let turnsTo85 = null;
  if (usagePct >= thresholdPct) {
    turnsTo85 = 0;
  } else if (positiveDeltas.length >= 2 && avgDeltaPerTurn > 0) {
    turnsTo85 = Math.max(1, Math.ceil((contextLimit * 0.85 - currentTotal) / avgDeltaPerTurn));
  }

  const alertLevel = usagePct >= 90 ? 'critical' : usagePct >= 75 ? 'warn' : 'ok';
  const runway = {
    thresholdPct,
    avgDeltaPerTurn,
    turnsTo85,
    alertLevel,
  };

  // Compactions, cumulative cache savings, tool impact & model switches
  const compactions = [];
  const toolStats = new Map();
  const modelMap = new Map();
  let totalCachedRead = 0;
  let totalFreshInput = 0;
  let totalPositiveDelta = 0;

  const timeline = turns.map((t, i) => {
    const prev = i > 0 ? turns[i - 1] : null;
    const prevTotal = prev ? prev.total : 0;
    const isCompaction = Boolean(
      prev && prevTotal > 0 && t.delta < 0 && Math.abs(t.delta) >= Math.max(5_000, prevTotal * 0.15),
    );
    if (isCompaction) {
      compactions.push({
        turnNumber: t.turnNumber,
        stepIndex: t.stepIndex,
        freed: Math.abs(t.delta),
        before: prevTotal,
        after: t.total,
        createdAt: t.createdAt,
      });
    }

    const modelChanged = Boolean(prev && t.model && prev.model && t.model !== prev.model);
    if (t.model) {
      const entry = modelMap.get(t.model) || { id: t.model, label: formatModelLabel(t.model), turns: 0 };
      entry.turns += 1;
      modelMap.set(t.model, entry);
    }

    totalCachedRead += t.cached || 0;
    totalFreshInput += t.uncached || 0;

    if (t.delta > 0) {
      totalPositiveDelta += t.delta;
      const srcTools = t.causedBy.length ? t.causedBy : t.tools;
      const names = srcTools.length
        ? srcTools.map((x) => x.name || 'tool')
        : [t.turnNumber === 1 ? 'system_prompt' : 'user_message'];
      const share = t.delta / names.length;
      for (const name of names) {
        const cur = toolStats.get(name) || { tool: name, tokens: 0, calls: 0 };
        cur.tokens += share;
        cur.calls += 1;
        toolStats.set(name, cur);
      }
    }

    return {
      turnNumber: t.turnNumber,
      stepIndex: t.stepIndex,
      createdAt: t.createdAt,
      model: t.model,
      modelLabel: formatModelLabel(t.model),
      total: t.total,
      cached: t.cached,
      uncached: t.uncached,
      out: t.out,
      thinking: t.thinking,
      hitPct: t.hitPct,
      delta: t.delta,
      toolCount: t.tools.length,
      tools: t.tools.slice(0, 4),
      causedBy: t.causedBy.slice(0, 4),
      isCompaction,
      modelChanged,
    };
  });

  const totalInputRead = totalCachedRead + totalFreshInput;
  const cacheSavingsPct = totalInputRead > 0 ? Math.round((totalCachedRead / totalInputRead) * 1000) / 10 : 0;
  const totalFreedTokens = compactions.reduce((acc, c) => acc + c.freed, 0);

  const toolImpact = [...toolStats.values()]
    .sort((a, b) => b.tokens - a.tokens)
    .slice(0, 6)
    .map((entry) => ({
      tool: entry.tool,
      tokens: Math.round(entry.tokens),
      calls: entry.calls,
      pct: totalPositiveDelta > 0 ? Math.round((entry.tokens / totalPositiveDelta) * 1000) / 10 : 0,
    }));

  const modelsUsed = [...modelMap.values()];

  const spikeCandidates = turns
    .filter((t, idx) => t.delta > 0 && (turns.length <= 2 || idx > 0))
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 5)
    .map((t) => {
      const srcTools = t.causedBy.length ? t.causedBy : t.tools;
      const primary = srcTools[0] || null;
      return {
        stepIndex: t.stepIndex,
        turnNumber: t.turnNumber,
        delta: t.delta,
        total: t.total,
        toolCount: srcTools.length,
        primaryTool: primary ? primary.name : t.turnNumber === 1 ? 'system_prompt' : 'user_message',
        hint: primary?.hint || '',
        tools: srcTools.slice(0, 4),
      };
    });

  const durationMs = firstTs !== null && lastTs !== null ? Math.max(0, lastTs - firstTs) : 0;

  return {
    source,
    conversationId,
    title,
    etag,
    mtime,
    model: latest?.model || null,
    modelLabel: formatModelLabel(latest?.model),
    contextLimit,
    current: {
      total: currentTotal,
      cached: currentCached,
      uncached: currentUncached,
      free: freeTokens,
      usagePct,
      cacheHitPct: latest?.hitPct || 0,
      lastOut: outputTokens,
      lastThinking: thinkingTokens,
      lastCreatedAt: latest?.createdAt || null,
    },
    breakdown,
    runway,
    totals: {
      turns: turns.length,
      tools: totalToolCalls,
      outputTokens: totalOutputTokens,
      thinkingTokens: totalThinkingTokens,
      durationMs,
      totalCachedRead,
      totalFreshInput,
      cacheSavingsPct,
      compactionCount: compactions.length,
      totalFreedTokens,
    },
    compactions,
    toolImpact,
    modelsUsed,
    topSpikes: spikeCandidates,
    timeline,
  };
}

export function summarizeSession(d) {
  return {
    source: d.source,
    conversationId: d.conversationId,
    title: d.title,
    modelLabel: d.modelLabel || '',
    modelFamily: inferModelFamily(d.model || d.modelLabel),
    usagePct: d.current?.usagePct ?? 0,
    total: d.current?.total ?? 0,
    cached: d.current?.cached ?? 0,
    uncached: d.current?.uncached ?? 0,
    cacheHitPct: d.current?.cacheHitPct ?? 0,
    cacheSavingsPct: d.totals?.cacheSavingsPct ?? 0,
    compactionCount: d.totals?.compactionCount ?? 0,
    contextLimit: d.contextLimit ?? 1_000_000,
    turns: d.totals?.turns ?? 0,
    tools: d.totals?.tools ?? 0,
    outputTokens: d.totals?.outputTokens ?? 0,
    alertLevel: d.runway?.alertLevel ?? 'ok',
    turnsTo85: d.runway?.turnsTo85 ?? null,
    mtime: d.mtime || 0,
    lastCreatedAt: d.current?.lastCreatedAt || null,
  };
}

async function listAgySessions(limit = 100) {
  const dirs = await findAppDataDirs();
  const candidates = [];

  for (const appData of dirs) {
    const brainDir = join(appData, 'brain');
    const names = (await safeReaddir(brainDir)).filter((name) => ID_RE.test(name));
    const stats = await Promise.all(
      names.map(async (name) => {
        const tp = join(brainDir, name, '.system_generated', 'logs', 'transcript.jsonl');
        const st = await statOf(tp);
        return st.size > 0 ? { id: name, path: tp, st } : null;
      }),
    );
    for (const entry of stats) {
      if (entry) candidates.push(entry);
    }
  }

  candidates.sort((a, b) => b.st.mtimeMs - a.st.mtimeMs);
  const selected = candidates.slice(0, limit);
  const parsedList = await Promise.all(
    selected.map((item) => parseAgyTranscript(item.id, item.path, item.st)),
  );

  const out = [];
  for (const d of parsedList) {
    if (d && d.totals.turns > 0) out.push(summarizeSession(d));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Standalone Demo Fixture Generator (--demo / DEMO_MODE=1)
// ---------------------------------------------------------------------------

function buildDemoTurnSequence({ model, startMs, stepMs, specs }) {
  const turns = [];
  let prevTotal = 0;
  let pendingTools = [];
  let totalOutputTokens = 0;
  let totalThinkingTokens = 0;
  let totalToolCalls = 0;

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const cached = s.cached;
    const uncached = s.uncached;
    const total = cached + uncached;
    const out = s.out;
    const thinking = s.thinking || 0;
    const hitPct = total > 0 ? Math.round((cached / total) * 1000) / 10 : 0;
    const delta = i === 0 ? total : total - prevTotal;
    const tools = (s.tools || []).map(([name, hint]) => ({ name, hint: hint || '' }));

    totalOutputTokens += out;
    totalThinkingTokens += thinking;
    totalToolCalls += tools.length;

    turns.push({
      turnNumber: i + 1,
      stepIndex: (i + 1) * 2,
      createdAt: new Date(startMs + i * stepMs).toISOString(),
      model,
      total,
      cached,
      uncached,
      out,
      thinking,
      hitPct,
      delta,
      tools,
      causedBy: pendingTools,
    });

    prevTotal = total;
    pendingTools = tools;
  }

  return {
    turns,
    totalOutputTokens,
    totalThinkingTokens,
    totalToolCalls,
    firstTs: startMs,
    lastTs: startMs + Math.max(0, specs.length - 1) * stepMs,
  };
}

export function createDemoDataset() {
  const now = Date.now();

  // 1) Active conversation: ~78.0% full (warn) with a mid-session compaction, rich breakdown & runway
  const s1 = buildDemoTurnSequence({
    model: 'gemini-2.5-pro',
    startMs: now - 26 * 60_000,
    stepMs: 2 * 60_000,
    specs: [
      { cached: 0, uncached: 185_000, out: 1_900, thinking: 1_200, tools: [['read_file', 'auth-middleware.ts'], ['grep_search', 'verifyAccessToken']] },
      { cached: 185_000, uncached: 112_000, out: 2_800, thinking: 1_800, tools: [['read_file', 'session-store.ts'], ['read_file', 'jwt-keys.ts']] },
      { cached: 294_000, uncached: 118_000, out: 3_400, thinking: 2_100, tools: [['run_command', 'npm test -- auth']] },
      { cached: 410_000, uncached: 128_000, out: 2_600, thinking: 1_500, tools: [['read_file', 'refresh-handler.ts'], ['read_file', 'cookie-policy.ts']] },
      { cached: 536_000, uncached: 146_000, out: 3_100, thinking: 2_000, tools: [['edit_file', 'auth-middleware.ts'], ['edit_file', 'session-store.ts']] },
      { cached: 680_000, uncached: 14_000, out: 2_900, thinking: 1_600, tools: [['run_command', 'npm run test:integration']] },
      { cached: 280_000, uncached: 30_000, out: 3_500, thinking: 1_900, tools: [['read_file', 'rate-limiter.ts']] },
      { cached: 308_000, uncached: 122_000, out: 2_200, thinking: 1_400, tools: [['edit_file', 'refresh-handler.ts']] },
      { cached: 428_000, uncached: 118_000, out: 2_700, thinking: 1_600, tools: [['run_command', 'npm test -- --coverage']] },
      { cached: 544_000, uncached: 108_000, out: 3_100, thinking: 1_800, tools: [['edit_file', 'jwt-keys.ts']] },
      { cached: 650_000, uncached: 82_000, out: 3_600, thinking: 2_100, tools: [['read_file', 'auth.spec.ts']] },
      { cached: 716_000, uncached: 64_000, out: 14_400, thinking: 6_800, tools: [['run_command', 'npm run lint && npm test']] },
    ],
  });

  // 2) Critical conversation: ~91.2% full on 200K window
  const s2 = buildDemoTurnSequence({
    model: 'claude-sonnet-4',
    startMs: now - 42 * 60_000,
    stepMs: 3 * 60_000,
    specs: [
      { cached: 0, uncached: 48_000, out: 1_600, thinking: 900, tools: [['read_file', 'schema.sql']] },
      { cached: 47_500, uncached: 34_500, out: 2_100, thinking: 1_200, tools: [['run_command', 'psql -c EXPLAIN ANALYZE']] },
      { cached: 81_000, uncached: 29_000, out: 2_400, thinking: 1_400, tools: [['read_file', 'orders-repo.ts'], ['read_file', 'migrations.sql']] },
      { cached: 109_000, uncached: 25_000, out: 1_900, thinking: 1_100, tools: [['edit_file', 'orders-repo.ts']] },
      { cached: 133_500, uncached: 18_500, out: 2_200, thinking: 1_300, tools: [['run_command', 'npm run bench:queries']] },
      { cached: 151_200, uncached: 12_800, out: 1_800, thinking: 1_000, tools: [['edit_file', '202611_orders_idx.sql']] },
      { cached: 163_400, uncached: 10_600, out: 2_300, thinking: 1_500, tools: [['run_command', 'psql -f verify-plan.sql']] },
      { cached: 171_800, uncached: 10_600, out: 4_800, thinking: 2_900, tools: [['run_command', 'npm test -- db']] },
    ],
  });

  // 3) Healthy conversation: ~42.0% full on 1M window (thinking = 0 to test clean zero-hiding)
  const s3 = buildDemoTurnSequence({
    model: 'gemini-2.5-flash',
    startMs: now - 95 * 60_000,
    stepMs: 4 * 60_000,
    specs: [
      { cached: 0, uncached: 145_000, out: 1_500, thinking: 0, tools: [['read_file', 'tokens.css'], ['read_file', 'spacing.json']] },
      { cached: 144_000, uncached: 82_000, out: 2_100, thinking: 0, tools: [['grep_search', '--space-']] },
      { cached: 225_000, uncached: 68_000, out: 2_400, thinking: 0, tools: [['read_file', 'Button.tsx'], ['read_file', 'Card.tsx']] },
      { cached: 292_000, uncached: 56_000, out: 1_900, thinking: 0, tools: [['edit_file', 'tokens.css']] },
      { cached: 347_000, uncached: 41_000, out: 2_300, thinking: 0, tools: [['edit_file', 'Card.tsx']] },
      { cached: 387_000, uncached: 33_000, out: 6_200, thinking: 0, tools: [['run_command', 'npm run storybook:build']] },
    ],
  });

  // 4) Low usage conversation: ~24.8% full on 475K window
  const s4 = buildDemoTurnSequence({
    model: 'gpt-5.2',
    startMs: now - 220 * 60_000,
    stepMs: 5 * 60_000,
    specs: [
      { cached: 0, uncached: 44_000, out: 1_400, thinking: 800, tools: [['read_file', 'cursor.ts']] },
      { cached: 43_000, uncached: 26_000, out: 1_800, thinking: 1_100, tools: [['read_file', 'resolvers.ts']] },
      { cached: 68_200, uncached: 21_800, out: 2_100, thinking: 900, tools: [['edit_file', 'cursor.ts']] },
      { cached: 89_400, uncached: 15_600, out: 1_700, thinking: 750, tools: [['edit_file', 'cursor.test.ts']] },
      { cached: 104_600, uncached: 13_200, out: 3_100, thinking: 1_450, tools: [['run_command', 'vitest run cursor']] },
    ],
  });

  const items = [
    buildResult({
      source: 'agy',
      conversationId: '11111111-2222-4333-8444-555555555501',
      title: 'Refactor auth token middleware',
      etag: 'demo:11111111-2222-4333-8444-555555555501:v22',
      mtime: now - 45_000,
      ...s1,
    }),
    buildResult({
      source: 'agy',
      conversationId: '11111111-2222-4333-8444-555555555502',
      title: 'Postgres query plan optimization',
      etag: 'demo:11111111-2222-4333-8444-555555555502:v22',
      mtime: now - 14 * 60_000,
      ...s2,
    }),
    buildResult({
      source: 'agy',
      conversationId: '11111111-2222-4333-8444-555555555503',
      title: 'Design system spacing audit',
      etag: 'demo:11111111-2222-4333-8444-555555555503:v22',
      mtime: now - 68 * 60_000,
      ...s3,
    }),
    buildResult({
      source: 'agy',
      conversationId: '11111111-2222-4333-8444-555555555504',
      title: 'GraphQL cursor pagination tests',
      etag: 'demo:11111111-2222-4333-8444-555555555504:v22',
      mtime: now - 195 * 60_000,
      ...s4,
    }),
  ];

  const byId = new Map(items.map((item) => [item.conversationId, item]));
  return { items, byId };
}

// ---------------------------------------------------------------------------
// Standalone Demo HTTP Server
// ---------------------------------------------------------------------------

async function runDemoServer() {
  const port = Number(process.env.PORT) || 18947;
  const { items, byId } = createDemoDataset();
  const summaries = items.map(summarizeSession);

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
      const pathname = url.pathname;

      if (pathname === '/' || pathname === '/index.html') {
        const html = await readFile(join(__dirname, 'index.html'), 'utf-8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (pathname === '/preload.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end('// Standalone demo mode\n');
        return;
      }

      if (STATIC[pathname]) {
        const [file, contentType, isBinary] = STATIC[pathname];
        const body = await readFile(join(__dirname, file), isBinary ? undefined : 'utf-8');
        const headers = { 'Content-Type': contentType };
        if (isBinary) headers['Cache-Control'] = 'public, max-age=86400';
        res.writeHead(200, headers);
        res.end(body);
        return;
      }

      if (pathname === '/api/sessions') {
        const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit')) || 120));
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ source: 'agy', demo: true, sessions: summaries.slice(0, limit) }));
        return;
      }

      if (pathname === '/api/context') {
        const requested = String(url.searchParams.get('conversationId') || '').trim();
        const etagParam = String(url.searchParams.get('etag') || '').trim();
        let isFallbackLatest = false;
        let item = null;

        if (!requested || !ID_RE.test(requested)) {
          item = items[0] || null;
          isFallbackLatest = Boolean(item);
        } else {
          item = byId.get(requested) || null;
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        if (!item) {
          res.end(JSON.stringify({ source: 'agy', demo: true, conversationId: requested || null, found: false, isFallbackLatest }));
          return;
        }
        if (etagParam && etagParam === item.etag) {
          res.end(JSON.stringify({ source: 'agy', demo: true, conversationId: item.conversationId, found: true, unchanged: true, isFallbackLatest, etag: item.etag }));
          return;
        }
        res.end(JSON.stringify({ found: true, demo: true, isFallbackLatest, ...item }));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: String(err?.message || err) }));
    }
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.listen(port, '127.0.0.1', () => {
    console.log(`[context-window] demo server listening on http://127.0.0.1:${port}`);
  });
}

// ---------------------------------------------------------------------------
// Antigravity Sidecar App
// ---------------------------------------------------------------------------

async function runSidecarApp() {
  const { SidecarApp, Response } = await import('sidecar_sdk');
  const app = new SidecarApp();

  const indexHtml = await readFile(join(__dirname, 'index.html'), 'utf-8');
  app.page('/', () => indexHtml);

  for (const [route, [file, contentType, isBinary]] of Object.entries(STATIC)) {
    app.api(
      route,
      async () => {
        try {
          return new Response(
            await readFile(join(__dirname, file), isBinary ? undefined : 'utf-8'),
            {
              contentType,
              headers: isBinary ? { 'Cache-Control': 'public, max-age=86400' } : undefined,
            },
          );
        } catch (err) {
          return new Response(JSON.stringify({ error: String(err?.message || err) }), {
            status: 500,
            contentType: 'application/json; charset=utf-8',
          });
        }
      },
      'GET',
    );
  }

  app.api(
    '/api/sessions',
    async (data) => {
      try {
        const limit = Math.max(1, Math.min(200, Number(data?.limit) || 120));
        return { source: 'agy', sessions: await listAgySessions(limit) };
      } catch (err) {
        return { source: 'agy', sessions: [], error: String(err?.message || err) };
      }
    },
    'GET',
  );

  app.api(
    '/api/context',
    async (data) => {
      const source = 'agy';
      try {
        let conv = String(data?.conversationId || app.config?.conversationId || '').trim();
        let isFallbackLatest = false;

        if (!conv || !ID_RE.test(conv)) {
          const recent = await listAgySessions(1);
          if (!recent.length) return { source, conversationId: null, found: false, isFallbackLatest: false };
          conv = recent[0].conversationId;
          isFallbackLatest = true;
        }

        const tp = await findTranscriptPath(conv);
        if (!tp) return { source, conversationId: conv, found: false, isFallbackLatest };

        const st = await statOf(tp);
        const etag = `agy:${st.mtimeMs}:${st.size}`;
        if (data?.etag && data.etag === etag) {
          return { source, conversationId: conv, found: true, unchanged: true, isFallbackLatest, etag };
        }

        const parsed = await parseAgyTranscript(conv, tp, st);
        if (!parsed) return { source, conversationId: conv, found: false, isFallbackLatest };

        return { found: true, isFallbackLatest, ...parsed, etag };
      } catch (err) {
        return { source, conversationId: null, found: false, isFallbackLatest: false, error: String(err?.message || err) };
      }
    },
    'GET',
  );

  app.run();
}

const isMain =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isMain) {
  if (DEMO_MODE) {
    await runDemoServer();
  } else {
    await runSidecarApp();
  }
}
