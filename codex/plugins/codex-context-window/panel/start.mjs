import { spawn } from 'node:child_process';
import { access, mkdir, open, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { uptime } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { PANEL_URL, PLUGIN_VERSION, STATE_DIR, focusedIdFromHook, writeFocusedSession } from './session-focus.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));
const SERVICE = 'codex-context-window';
const WINDOW_STATE = join(STATE_DIR, 'browser.json');
const BOOT_TIME = Date.now() - uptime() * 1000;

function startDetached(executable, args, { showWindow = false } = {}) {
  const child = spawn(executable, args, { detached: true, stdio: 'ignore', windowsHide: !showWindow });
  return new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('spawn', () => {
      child.unref();
      ok(child.pid);
    });
  });
}

async function health() {
  try {
    const res = await fetch(PANEL_URL + 'health', { signal: AbortSignal.timeout(400) });
    const status = res.ok ? await res.json() : null;
    return status?.service === SERVICE ? status : null;
  } catch {
    return null;
  }
}

async function ensureServer() {
  let status = await health();
  if (status?.version === PLUGIN_VERSION) return;
  if (status) {
    const record = await readFile(join(STATE_DIR, 'server.json'), 'utf8')
      .then(JSON.parse, () => null);
    if (!record || !status.instance || record.instance !== status.instance ||
      !Number.isInteger(record.pid) || record.pid <= 0) {
      throw new Error('An older Context Window server is already running. Restart it to load the update.');
    }
    try {
      process.kill(record.pid);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
    for (let attempt = 0; attempt < 12; attempt++) {
      status = await health();
      if (!status) break;
      if (status.version === PLUGIN_VERSION) return;
      await delay(125);
    }
  }
  await startDetached(process.execPath, [join(DIR, 'server.mjs')]);
  for (let attempt = 0; attempt < 32; attempt++) {
    status = await health();
    if (status?.version === PLUGIN_VERSION) return;
    await delay(125);
  }
  throw new Error('Context Window could not start. Check port 18948 and the Node.js installation.');
}

async function findBrowser() {
  if (process.platform !== 'win32') return null;
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
    .flatMap((relative) => roots.map((root) => join(root, relative)));
  for (const folder of (process.env.PATH || '').split(delimiter).filter(Boolean)) {
    candidates.push(join(folder, 'chrome.exe'), join(folder, 'msedge.exe'));
  }
  for (const path of candidates) {
    try {
      await access(path);
      return path;
    } catch {
      // Continue to the next standard installation path.
    }
  }
  return null;
}

async function windowIsRunning() {
  try {
    const { pid, startedAt } = JSON.parse(await readFile(WINDOW_STATE, 'utf8'));
    if (!Number.isInteger(pid) || pid <= 0 || !Number.isFinite(startedAt) || startedAt < BOOT_TIME - 2_000) return false;
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function acquireWindowLock(filename) {
  try {
    return await open(filename, 'wx', 0o600);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existing = await stat(filename).catch(() => null);
    if (existing && Date.now() - existing.mtimeMs > 15_000) await rm(filename, { force: true });
    return null;
  }
}

async function openWindow() {
  const browser = await findBrowser();
  if (!browser) return false;
  await mkdir(STATE_DIR, { recursive: true, mode: 0o700 });
  const lockPath = join(STATE_DIR, 'window.lock');
  const lock = await acquireWindowLock(lockPath);
  if (!lock) return true;
  try {
    if (await windowIsRunning()) return true;
    const profile = join(STATE_DIR, 'browser-profile');
    const pid = await startDetached(browser, [
      '--app=' + PANEL_URL,
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-background-mode',
    ], { showWindow: true });
    await writeFile(WINDOW_STATE, JSON.stringify({ pid, startedAt: Date.now() }), { mode: 0o600 });
    return true;
  } finally {
    await lock.close();
    await rm(lockPath, { force: true });
  }
}

async function handleSessionStart() {
  process.stdin.setEncoding('utf8');
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 64_000) return;
  }
  const id = focusedIdFromHook(JSON.parse(input));
  if (!id) return;
  await writeFocusedSession(id);
  await ensureServer();
  await openWindow();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  try {
    if (mode === '--session-start') {
      await handleSessionStart();
    } else {
      await ensureServer();
      if (mode === '--open' && !(await openWindow())) {
        console.error('Open the URL below in your browser.');
      }
      console.log(PANEL_URL);
    }
  } catch (error) {
    console.error(mode === '--session-start' ? 'Context Window could not follow this session.' : error.message);
    process.exitCode = 1;
  }
}
