import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTelemetryReader, summarizeSession } from './telemetry.mjs';
import { CODEX_DIR, HOST, ID_PATTERN, PANEL_URL, PLUGIN_VERSION, PORT, ROLLOUT, STATE_DIR, readFocusedSession } from './session-focus.mjs';

const PANEL_DIR = dirname(fileURLToPath(import.meta.url));
const STATIC = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/fonts/Geist.ttf', ['fonts/Geist.ttf', 'font/ttf']],
  ['/fonts/GeistMono.ttf', ['fonts/GeistMono.ttf', 'font/ttf']],
]);
const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
};

async function readDirectory(directory) {
  try {
    return await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function* dateDirectories(directory, level = 0) {
  if (level === 3) {
    yield directory;
    return;
  }
  const pattern = level === 0 ? /^\d{4}$/ : /^\d{2}$/;
  const names = (await readDirectory(directory))
    .filter((entry) => entry.isDirectory() && pattern.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  for (const name of names) yield* dateDirectories(join(directory, name), level + 1);
}

async function describeRollout(directory, name, conversationId) {
  const filePath = join(directory, name);
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return null;
    const etag = [conversationId, info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join('-');
    return { conversationId, filePath, mtime: info.mtimeMs, etag };
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function collectRollouts(sessionsDir, requested = '') {
  const candidates = [];
  for await (const directory of dateDirectories(sessionsDir)) {
    const names = (await readDirectory(directory))
      .filter((entry) => entry.isFile() && ROLLOUT.test(entry.name))
      .map((entry) => entry.name)
      .sort()
      .reverse();
    for (const name of names) {
      const id = ROLLOUT.exec(name)[1].toLowerCase();
      if (requested && requested !== id) continue;
      candidates.push([directory, name, id]);
      if (requested || candidates.length === 120) break;
    }
    if ((requested && candidates.length) || candidates.length === 120) break;
  }
  return (await Promise.all(candidates.map((candidate) => describeRollout(...candidate))))
    .filter(Boolean)
    .sort((a, b) => b.mtime - a.mtime);
}

function createSessionStore(sessionsDir) {
  const cache = new Map();
  let catalog;
  let expiresAt = 0;

  function recent() {
    if (Date.now() >= expiresAt) {
      expiresAt = Date.now() + 4_000;
      catalog = collectRollouts(sessionsDir).catch((error) => {
        expiresAt = 0;
        throw error;
      });
    }
    return catalog;
  }

  function load(rollout) {
    const cached = cache.get(rollout.conversationId);
    if (cached?.etag === rollout.etag) return cached.data;
    const sameFile = cached?.filePath === rollout.filePath;
    const reader = sameFile ? cached.reader : createTelemetryReader(rollout.filePath);
    const previous = sameFile ? cached.data.catch(() => null) : Promise.resolve();
    cache.delete(rollout.conversationId);
    const data = previous.then(() => reader.read(rollout)).catch((error) => {
      if (cache.get(rollout.conversationId)?.data === data) cache.delete(rollout.conversationId);
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    cache.set(rollout.conversationId, { etag: rollout.etag, filePath: rollout.filePath, reader, data });
    if (cache.size > 64) cache.delete(cache.keys().next().value);
    return data;
  }

  async function find(requested) {
    const catalog = await recent();
    if (requested) {
      const rollout = catalog.find((entry) => entry.conversationId === requested)
        ?? (await collectRollouts(sessionsDir, requested))[0];
      return rollout ? load(rollout) : null;
    }
    for (const rollout of catalog) {
      const data = await load(rollout);
      if (data) return data;
    }
    return null;
  }

  async function list(limit) {
    const catalog = await recent();
    const sessions = [];
    for (let cursor = 0; cursor < catalog.length && sessions.length < limit; cursor += 4) {
      const batch = await Promise.all(catalog.slice(cursor, cursor + 4).map(load));
      sessions.push(...batch.filter(Boolean).map(summarizeSession));
    }
    return sessions.slice(0, limit);
  }

  return { find, list };
}

function sendJson(res, status, value) {
  res.writeHead(status, { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

export function createContextServer({
  sessionsDir = join(CODEX_DIR, 'sessions'),
  focusedSession = async () => null,
  instance = null,
  demo = false,
} = {}) {
  const sessions = createSessionStore(sessionsDir);
  const server = createServer(async (req, res) => {
    const origin = `http://${HOST}:${server.address().port}`;
    if (req.headers.host !== new URL(origin).host || req.headers['sec-fetch-site'] === 'cross-site') {
      return sendJson(res, 403, { error: 'Local origin required' });
    }
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'GET required' });
    try {
      const url = new URL(req.url || '/', origin);
      if (url.origin !== origin) return sendJson(res, 403, { error: 'Local origin required' });
      const asset = STATIC.get(url.pathname);
      if (asset) {
        const [filename, contentType] = asset;
        const body = demo && filename === 'index.html'
          ? (await readFile(join(PANEL_DIR, filename), 'utf8')).replace('<html ', '<html data-demo="true" ')
          : await readFile(join(PANEL_DIR, filename));
        res.writeHead(200, { ...BASE_HEADERS, 'Content-Type': contentType });
        return res.end(body);
      }

      if (url.pathname === '/health') {
        return sendJson(res, 200, { service: 'codex-context-window', version: PLUGIN_VERSION, instance });
      }
      if (url.pathname === '/api/sessions') {
        const limit = Math.max(1, Math.min(24, Number.parseInt(url.searchParams.get('limit'), 10) || 24));
        return sendJson(res, 200, { source: 'codex', sessions: await sessions.list(limit) });
      }
      if (url.pathname === '/api/context') {
        const requested = (url.searchParams.get('conversationId') || '').toLowerCase();
        if (requested && !ID_PATTERN.test(requested)) return sendJson(res, 400, { error: 'Invalid conversation ID' });
        const focus = requested ? null : await focusedSession();
        const target = requested || focus;
        const data = await sessions.find(target);
        if (!data) {
          return sendJson(res, 200, {
            found: false, source: 'codex', conversationId: target || null, isFallbackLatest: !requested,
          });
        }
        const status = { found: true, isFallbackLatest: !requested, conversationId: data.conversationId, etag: data.etag };
        if (url.searchParams.get('etag') === data.etag) return sendJson(res, 200, { ...status, unchanged: true });
        return sendJson(res, 200, { ...data, ...status });
      }
      return sendJson(res, 404, { error: 'Not found' });
    } catch {
      return sendJson(res, 500, { error: 'Could not read local context telemetry' });
    }
  });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const instance = randomUUID();
  const server = createContextServer({ focusedSession: readFocusedSession, instance });
  server.once('error', (error) => {
    console.error(`Context Window could not start: ${error.code ?? error.message}`);
    process.exitCode = 1;
  });
  server.listen(PORT, HOST, async () => {
    try {
      await mkdir(STATE_DIR, { recursive: true, mode: 0o700 });
      await writeFile(join(STATE_DIR, 'server.json'), JSON.stringify({ pid: process.pid, instance }), { mode: 0o600 });
      console.log(PANEL_URL);
    } catch {
      server.close();
      process.exitCode = 1;
    }
  });
}
