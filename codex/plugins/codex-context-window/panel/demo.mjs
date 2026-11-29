import { once } from 'node:events';
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContextServer } from './server.mjs';

const HOST = '127.0.0.1';
const PORT = 18949;
const MINUTE = 60_000;
const SOL = 'gpt-6.2-sol';
const ASTRA = 'gpt-6.2-astra';

const DEMO_SESSIONS = [
  {
    id: 'd3a00001-0000-4000-8000-000000000001', age: 0, limit: 200_000,
    turns: [
      [SOL, [14, 16, 22, 28]],
      [SOL, [30, 39, 56, 61]],
      [SOL, [64, 72, 75, 85]],
      [SOL, [88, 91, 105, 109]],
      [ASTRA, [112, 125, 141, 146]],
      [ASTRA, [152, 168, 170, 174]],
      [ASTRA, [62, 68, 73, 84], true],
      [ASTRA, [88, 99, 107, 117]],
    ],
  },
  {
    id: 'd3a00002-0000-4000-8000-000000000002', age: 13, limit: 200_000,
    turns: [[SOL, [24, 31, 44]], [SOL, [58, 65, 84]], [SOL, [130, 168, 193]]],
  },
  {
    id: 'd3a00003-0000-4000-8000-000000000003', age: 38, limit: 200_000,
    turns: [[ASTRA, [38, 52, 68]], [ASTRA, [107, 134, 153]]],
  },
  {
    id: 'd3a00004-0000-4000-8000-000000000004', age: 144, limit: 200_000,
    turns: [[SOL, [8, 12, 20]], [SOL, [27, 36, 42]]],
  },
];

function demoRows({ id, limit, turns }, endTime) {
  const records = [];
  const add = (type, payload) => records.push({ type, payload });
  const event = (type, payload) => add('event_msg', { type, ...payload });
  const totalUsage = {
    input_tokens: 0, cached_input_tokens: 0, output_tokens: 0,
    reasoning_output_tokens: 0, total_tokens: 0,
  };

  add('session_meta', { id, source: 'vscode' });
  for (const [index, [model, samples, compacted]] of turns.entries()) {
    const turnId = `demo-turn-${index + 1}`;
    event('task_started', { turn_id: turnId, model_context_window: limit });
    add('turn_context', { turn_id: turnId, model });
    if (compacted) add('compacted', { message: 'Synthetic context checkpoint.' });

    for (const [step, total] of samples.entries()) {
      const output = 250 + (index * 83) + (step * 121);
      const input = (total * 1000) - output;
      const usage = {
        input_tokens: input,
        cached_input_tokens: Math.floor(input * (0.62 + (step * 0.04))),
        output_tokens: output,
        reasoning_output_tokens: Math.floor(output * 0.35),
        total_tokens: total * 1000,
      };
      for (const field of Object.keys(totalUsage)) totalUsage[field] += usage[field];
      event('token_count', {
        info: { last_token_usage: usage, total_token_usage: { ...totalUsage }, model_context_window: limit },
      });
    }
    event('task_complete', { turn_id: turnId });
  }

  return records.map((record, index) => JSON.stringify({
    timestamp: new Date(endTime - ((records.length - index - 1) * 36_000)).toISOString(),
    ...record,
  })).join('\n') + '\n';
}

async function writeDemoSessions(sessionsDir) {
  const now = Date.now();
  for (const session of DEMO_SESSIONS) {
    const endTime = now - (session.age * MINUTE);
    const date = new Date(endTime);
    const timestamp = date.toISOString().slice(0, 19);
    const directory = join(sessionsDir, ...timestamp.slice(0, 10).split('-'));
    await mkdir(directory, { recursive: true });
    const path = join(directory, `rollout-${timestamp.replaceAll(':', '-')}-${session.id}.jsonl`);
    await writeFile(path, demoRows(session, endTime), { flag: 'wx' });
    await utimes(path, date, date);
  }
}

export async function startDemo({ port = PORT } = {}) {
  const sessionsDir = await mkdtemp(join(tmpdir(), 'codex-context-demo-'));
  try {
    await writeDemoSessions(sessionsDir);
    const server = createContextServer({ sessionsDir, demo: true });
    const listening = once(server, 'listening');
    server.listen(port, HOST);
    await listening;
    const url = `http://${HOST}:${server.address().port}/`;
    let stopping;
    return {
      url,
      stop() {
        stopping ??= new Promise((resolve) => server.close(resolve))
          .then(() => rm(sessionsDir, { recursive: true, force: true }));
        return stopping;
      },
    };
  } catch (error) {
    await rm(sessionsDir, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const demo = await startDemo();
    process.once('SIGINT', demo.stop);
    process.once('SIGTERM', demo.stop);
    console.log(`Context Window demo (synthetic data): ${demo.url}`);
  } catch (error) {
    console.error(`Context Window demo could not start: ${error.code ?? error.message}`);
    process.exitCode = 1;
  }
}
