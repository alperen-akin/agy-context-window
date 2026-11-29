import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { focusedIdFromHook, readFocusedSession, writeFocusedSession } from './session-focus.mjs';

const MAIN = '01a22042-e5a7-7132-89df-fc6dc3a85e49';
const OTHER = '01a22042-e5a7-7132-89df-fc6dc3a85e50';
const event = { hook_event_name: 'SessionStart', source: 'startup', session_id: MAIN };

test('recognizes startup and resume, excluding compaction and child rollouts', () => {
  assert.equal(focusedIdFromHook(event), MAIN);
  assert.equal(focusedIdFromHook({ ...event, source: 'resume' }), MAIN);
  assert.equal(focusedIdFromHook({ ...event, source: 'compact' }), null);
  assert.equal(focusedIdFromHook({
    ...event,
    transcript_path: 'C:\\Codex\\rollout-2026-11-28-' + OTHER + '.jsonl',
  }), null);
  assert.equal(focusedIdFromHook({
    ...event,
    session_id: 'unrecognized',
    transcript_path: '/Codex/rollout-2026-11-28-' + MAIN + '.jsonl',
  }), MAIN);
});

test('replaces the selected UUID and ignores invalid input', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'codex-context-focus-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  assert.equal(await readFocusedSession(temp), null);
  await writeFocusedSession(MAIN, temp);
  assert.equal(await readFocusedSession(temp), MAIN);
  await writeFocusedSession(OTHER, temp);
  assert.equal(await readFocusedSession(temp), OTHER);
  await writeFocusedSession('../invalid', temp);
  assert.equal(await readFocusedSession(temp), OTHER);
});
