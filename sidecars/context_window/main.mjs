/**
 * Antigravity Context Window sidecar backend (v2.1).
 *
 * Read-only observer of Antigravity transcripts:
 *   <appData>/brain/<conversationId>/.system_generated/logs/transcript.jsonl
 *
 * Exposes:
 *   GET /
 *   GET /styles.css, /app.js, /fonts/Geist.ttf, /fonts/GeistMono.ttf
 *   GET /api/context?conversationId=<id>&etag=<etag>
 *   GET /api/sessions?limit=120
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SidecarApp, Response } from 'sidecar_sdk';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ID_RE = /^[0-9a-f-]{8,}$/i;

const STATIC = {
  '/styles.css': ['styles.css', 'text/css; charset=utf-8', false],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8', false],
  '/fonts/Geist.ttf': ['fonts/Geist.ttf', 'font/ttf', true],
  '/fonts/GeistMono.ttf': ['fonts/GeistMono.ttf', 'font/ttf', true],
};

function safeReaddir(p) {
  try {
    return readdirSync(p);
  } catch {
    return [];
  }
}

function statOf(p) {
  try {
    const s = statSync(p);
    return { size: s.size, mtime: s.mtimeMs, ino: s.ino };
  } catch {
    return { size: -1, mtime: 0, ino: 0 };
  }
}

function findAppDataDirs() {
  const dataDir = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
  if (dataDir) {
    for (let d = dataDir; d !== dirname(d); d = dirname(d)) {
      if (basename(d) !== 'sidecar_data') continue;
      const appData = dirname(d);
      if (existsSync(join(appData, 'brain'))) return [appData];
    }
  }
  const root = join(homedir(), '.gemini');
  return safeReaddir(root)
    .sort()
    .map((name) => join(root, name))
    .filter((c) => existsSync(join(c, 'brain')));
}

function findTranscriptPath(convId) {
  if (!convId || !ID_RE.test(convId)) return null;
  for (const appData of findAppDataDirs()) {
    const p = join(appData, 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
    if (existsSync(p)) return p;
  }
  return null;
}

function inferContextLimit(model, maxSeenTotal = 0) {
  const m = String(model || '').toLowerCase();
  if (m.includes('gemini')) return 1_000_000;
  if (m.includes('claude')) return maxSeenTotal > 200_000 ? 1_000_000 : 200_000;
  if (m.includes('gpt-6') || m.includes('gpt-5')) return maxSeenTotal > 475_000 ? 1_000_000 : 475_000;
  if (m.includes('gpt-4') || m.includes('o3') || m.includes('o4')) return 200_000;
  return maxSeenTotal > 200_000 ? 1_000_000 : 1_000_000;
}

function formatModelLabel(model) {
  if (!model) return 'Bilinmiyor';
  return String(model)
    .replace(/^models\//i, '')
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function cleanSnippet(raw, maxLen = 68) {
  if (!raw) return '';
  let text = String(raw);
  const m = text.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
  if (m) text = m[1];
  text = text.replace(/https?:\/\/\S+/g, '[link]').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > maxLen ? text.slice(0, maxLen - 3) + '…' : text;
}

function extractAgyToolSummary(toolCalls) {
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
// Antigravity transcript parser (cached by mtime:size:ino)
// ---------------------------------------------------------------------------

const agyCache = new Map();

function parseAgyTranscript(convId, filePath) {
  const st = statOf(filePath);
  if (st.size < 0) {
    agyCache.delete(filePath);
    return null;
  }
  const key = `${st.mtime}:${st.size}:${st.ino}`;
  const cached = agyCache.get(filePath);
  if (cached && cached.key === key) return cached.parsed;

  let raw = '';
  try {
    raw = readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }

  const lines = raw.split(/\r?\n/);
  const turns = [];
  let title = '';
  let firstTs = null;
  let lastTs = null;
  let totalOutputTokens = 0;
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
      typeof obj.output_tokens === 'number';

    if (hasUsage && obj.model) {
      const uncached = Number(obj.input_tokens) || 0;
      const cachedTok = Number(obj.cache_read_tokens) || 0;
      const outTok = Number(obj.output_tokens) || 0;
      const total = uncached + cachedTok;
      const hitPct = total > 0 ? (cachedTok / total) * 100 : 0;
      const delta = turns.length === 0 ? total : total - prevTotal;
      const currentTools = extractAgyToolSummary(obj.tool_calls);

      totalOutputTokens += outTok;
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
    title: title || `Sohbet ${convId.slice(0, 8)}`,
    subtitle: '',
    etag: key,
    mtime: st.mtime,
    turns,
    totalOutputTokens,
    totalToolCalls,
    firstTs,
    lastTs,
    explicitLimit: 0,
  });

  if (agyCache.size > 200) {
    agyCache.delete(agyCache.keys().next().value);
  }
  agyCache.set(filePath, { key, parsed });
  return parsed;
}

// ---------------------------------------------------------------------------
// Result Builder
// ---------------------------------------------------------------------------

function buildResult({
  source,
  conversationId,
  title,
  subtitle,
  etag,
  mtime,
  turns,
  totalOutputTokens,
  totalToolCalls,
  firstTs,
  lastTs,
  explicitLimit,
}) {
  const latest = turns.length ? turns[turns.length - 1] : null;
  const maxSeen = turns.reduce((acc, t) => Math.max(acc, t.total), 0);
  const contextLimit = explicitLimit > 0 ? explicitLimit : inferContextLimit(latest?.model, maxSeen);
  const currentTotal = latest?.total || 0;
  const currentCached = latest?.cached || 0;
  const currentUncached = latest?.uncached || 0;
  const freeTokens = Math.max(0, contextLimit - currentTotal);
  const usagePct = contextLimit > 0 ? Math.round((currentTotal / contextLimit) * 1000) / 10 : 0;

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
    subtitle,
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
      lastOut: latest?.out || 0,
      lastCreatedAt: latest?.createdAt || null,
    },
    totals: {
      turns: turns.length,
      tools: totalToolCalls,
      outputTokens: totalOutputTokens,
      durationMs,
    },
    topSpikes: spikeCandidates,
    timeline: turns.map((t) => ({
      turnNumber: t.turnNumber,
      stepIndex: t.stepIndex,
      createdAt: t.createdAt,
      model: t.model,
      modelLabel: formatModelLabel(t.model),
      total: t.total,
      cached: t.cached,
      uncached: t.uncached,
      out: t.out,
      hitPct: t.hitPct,
      delta: t.delta,
      toolCount: t.tools.length,
    })),
  };
}

function summarizeSession(d) {
  return {
    source: d.source,
    conversationId: d.conversationId,
    title: d.title,
    subtitle: d.subtitle || '',
    modelLabel: d.modelLabel || '',
    usagePct: d.current?.usagePct ?? 0,
    total: d.current?.total ?? 0,
    cached: d.current?.cached ?? 0,
    uncached: d.current?.uncached ?? 0,
    cacheHitPct: d.current?.cacheHitPct ?? 0,
    contextLimit: d.contextLimit ?? 1_000_000,
    turns: d.totals?.turns ?? 0,
    tools: d.totals?.tools ?? 0,
    outputTokens: d.totals?.outputTokens ?? 0,
    mtime: d.mtime || 0,
    lastCreatedAt: d.current?.lastCreatedAt || null,
  };
}

function listAgySessions(limit = 100) {
  const items = [];
  for (const appData of findAppDataDirs()) {
    const brainDir = join(appData, 'brain');
    for (const name of safeReaddir(brainDir)) {
      if (!ID_RE.test(name)) continue;
      const tp = join(brainDir, name, '.system_generated', 'logs', 'transcript.jsonl');
      const st = statOf(tp);
      if (st.size <= 0) continue;
      items.push({ id: name, path: tp, mtime: st.mtime });
    }
  }
  items.sort((a, b) => b.mtime - a.mtime);
  const out = [];
  for (const item of items.slice(0, limit)) {
    const d = parseAgyTranscript(item.id, item.path);
    if (d && d.totals.turns > 0) out.push(summarizeSession(d));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Sidecar HTTP App
// ---------------------------------------------------------------------------

const app = new SidecarApp();

app.page('/', () => readFileSync(join(__dirname, 'index.html'), 'utf-8'));

for (const [route, [file, contentType, isBinary]] of Object.entries(STATIC)) {
  app.api(
    route,
    () =>
      new Response(
        isBinary ? readFileSync(join(__dirname, file)) : readFileSync(join(__dirname, file), 'utf-8'),
        {
          contentType,
          headers: isBinary ? { 'Cache-Control': 'public, max-age=86400' } : undefined,
        },
      ),
    'GET',
  );
}

app.api(
  '/api/sessions',
  (data) => {
    const limit = Math.max(1, Math.min(200, Number(data.limit) || 120));
    return { source: 'agy', sessions: listAgySessions(limit) };
  },
  'GET',
);

// Keep /api/conversations as alias for backwards compatibility
app.api(
  '/api/conversations',
  (data) => {
    const limit = Math.max(1, Math.min(100, Number(data.limit) || 30));
    return { conversations: listAgySessions(limit) };
  },
  'GET',
);

app.api(
  '/api/context',
  (data) => {
    const source = 'agy';
    let conv = String(data.conversationId || app.config.conversationId || '').trim();

    if (!conv || !ID_RE.test(conv)) {
      const recent = listAgySessions(1);
      if (!recent.length) return { source, conversationId: null, found: false };
      conv = recent[0].conversationId;
    }
    const tp = findTranscriptPath(conv);
    if (!tp) return { source, conversationId: conv, found: false };
    const st = statOf(tp);
    const etag = `agy:${st.mtime}:${st.size}:${st.ino}`;
    if (data.etag && data.etag === etag) {
      return { source, conversationId: conv, found: true, unchanged: true, etag };
    }
    const parsed = parseAgyTranscript(conv, tp);
    if (!parsed) return { source, conversationId: conv, found: false };
    return { found: true, ...parsed, etag };
  },
  'GET',
);

app.run();
