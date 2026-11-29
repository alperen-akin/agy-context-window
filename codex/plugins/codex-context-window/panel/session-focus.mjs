import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, win32 } from 'node:path';

export const HOST = '127.0.0.1';
export const PORT = 18948;
export const PANEL_URL = 'http://' + HOST + ':' + PORT + '/';
export const PLUGIN_VERSION = JSON.parse(await readFile(new URL('../plugin.json', import.meta.url), 'utf8')).version;
export const CODEX_DIR = process.env.CODEX_HOME || join(homedir(), '.codex');
export const STATE_DIR = join(CODEX_DIR, 'context-window');
const UUID = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
export const ID_PATTERN = new RegExp('^' + UUID + '$', 'i');
export const ROLLOUT = new RegExp('^rollout-.*-(' + UUID + ')\\.jsonl$', 'i');
const SOURCES = new Set(['startup', 'resume', 'clear', 'fork']);

export function focusedIdFromHook(event) {
  if (event?.hook_event_name !== 'SessionStart' || !SOURCES.has(event.source)) return null;
  const requested = typeof event.session_id === 'string' && ID_PATTERN.test(event.session_id)
    ? event.session_id.toLowerCase()
    : null;
  const filename = typeof event.transcript_path === 'string' ? win32.basename(event.transcript_path) : '';
  const recorded = ROLLOUT.exec(filename)?.[1]?.toLowerCase();
  // Child rollouts can carry their parent's ID in hook input.
  if (requested && recorded && requested !== recorded) return null;
  return requested || recorded || null;
}

export async function writeFocusedSession(id, stateDir = STATE_DIR) {
  if (!ID_PATTERN.test(id)) return;
  await mkdir(stateDir, { recursive: true, mode: 0o700 });
  const tmp = join(stateDir, 'focus-' + randomUUID() + '.tmp');
  try {
    await writeFile(tmp, id.toLowerCase() + '\n', { mode: 0o600, flag: 'wx' });
    await rename(tmp, join(stateDir, 'focus'));
  } finally {
    await rm(tmp, { force: true });
  }
}

export async function readFocusedSession(stateDir = STATE_DIR) {
  try {
    const id = (await readFile(join(stateDir, 'focus'), 'utf8')).trim();
    return ID_PATTERN.test(id) ? id.toLowerCase() : null;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
