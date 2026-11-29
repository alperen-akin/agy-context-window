import { open } from 'node:fs/promises';
import { formatModelLabel, inferModelFamily } from './model-labels.mjs';

const CONVERSATION_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const MODEL_ID = /^[a-z0-9][a-z0-9._-]{0,79}$/i;
const TELEMETRY_TYPE = /"(?:session_meta|turn_context|task_started|task_complete|turn_started|turn_complete|token_count|compacted)"/;

const READ_SIZE = 512 * 1024;

function tokenCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function contextSize(value) {
  return tokenCount(value) > 0 ? value : null;
}

function difference(total, part) {
  return total !== null && part !== null && part <= total ? total - part : null;
}

function percent(part, total) {
  return part !== null && total > 0 ? Math.round((part / total) * 1000) / 10 : null;
}

function parseUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const input = tokenCount(usage.input_tokens);
  const cached = tokenCount(usage.cached_input_tokens);
  const output = tokenCount(usage.output_tokens);
  const thinking = tokenCount(usage.reasoning_output_tokens);
  const total = tokenCount(usage.total_tokens);
  if ([input, cached, output, thinking, total].every((value) => value === null)) return null;
  return { input, cached, output, thinking, total, fresh: difference(input, cached) };
}

function outputExcludingReasoning(usage) {
  const { input, output, thinking, total } = usage;
  if (output === null || thinking === null) return null;
  if (thinking === 0) return output;
  if (input === null || total === null) return null;
  // The rollout's reasoning flag concerns retained reasoning from earlier turns.
  // Reconcile the current response counters before presenting a disjoint split.
  if (total === input + output) return difference(output, thinking);
  if (total === input + output + thinking) return output;
  return null;
}

function tokenBreakdown(sample, output) {
  const { cached, fresh, thinking, total } = sample;
  if ([cached, fresh, output, thinking, total].some((value) => value === null)) return null;
  if (cached + fresh + output + thinking !== total) return null;
  return {
    cached,
    freshInput: fresh,
    output,
    thinking,
    total,
    cachedPct: percent(cached, total),
    freshInputPct: percent(fresh, total),
    outputPct: percent(output, total),
    thinkingPct: percent(thinking, total),
  };
}

function createSessionState() {
  return {
    excluded: false,
    model: null,
    taskWindow: null,
    turnId: null,
    turnSequence: 0,
    measuredTurnSequence: -1,
    measuredTurns: 0,
    firstTime: null,
    lastTime: null,
    latest: null,
    cumulative: null,
    previousFingerprint: null,
    markedCompactions: 0,
    timeline: [],
    compactions: [],
    modelCounts: new Map(),
    topSpikes: [],
  };
}

function parseTelemetryRow(line) {
  // Most transcript records need no JSON parsing. The envelope is checked below too.
  if (!TELEMETRY_TYPE.test(line)) return null;
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

function accumulate(state, row) {
  const payload = row?.payload;
  if (!payload || typeof payload !== 'object') return;
  if (row.type === 'session_meta') {
    state.excluded = Boolean(payload.parent_thread_id || payload.source?.subagent);
    return;
  }
  const isTurnContext = row.type === 'turn_context';
  const isCompactionRecord = row.type === 'compacted';
  const event = row.type === 'event_msg' ? payload.type : null;
  const isTurnStart = event === 'task_started' || event === 'turn_started';
  if (isTurnContext || isTurnStart) {
    const eventTurnId = typeof payload.turn_id === 'string' ? payload.turn_id : null;
    const startsNewTurn = isTurnStart
      ? !eventTurnId || eventTurnId !== state.turnId
      : eventTurnId !== null && eventTurnId !== state.turnId;
    if (startsNewTurn) {
      state.turnId = eventTurnId;
      state.turnSequence += 1;
      state.taskWindow = null;
    }
    const recordedWindow = contextSize(payload.model_context_window);
    if (isTurnContext) {
      const recordedModel = typeof payload.model === 'string' && MODEL_ID.test(payload.model) ? payload.model : null;
      if (recordedModel !== state.model && !startsNewTurn && state.measuredTurnSequence === state.turnSequence) {
        state.taskWindow = null;
      }
      state.model = recordedModel;
    }
    state.taskWindow = recordedWindow ?? state.taskWindow;
  } else if (!isCompactionRecord && event !== 'task_complete' && event !== 'turn_complete' && event !== 'token_count') {
    return;
  }

  const timestamp = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN;
  const createdAt = Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
  if (createdAt !== null) {
    state.firstTime = state.firstTime === null ? timestamp : Math.min(state.firstTime, timestamp);
    state.lastTime = state.lastTime === null ? timestamp : Math.max(state.lastTime, timestamp);
  }
  if (isCompactionRecord) {
    // The separate context_compacted notification can describe the same checkpoint.
    state.compactions.push({ turnNumber: null, stepIndex: null, freed: null, before: null, after: null, createdAt });
    return;
  }
  if (event !== 'token_count') return;
  const info = payload.info;
  if (!info || typeof info !== 'object') return;

  const usage = parseUsage(info.last_token_usage);
  const recordedCumulative = parseUsage(info.total_token_usage);
  if (recordedCumulative) state.cumulative = recordedCumulative;
  if (!usage || usage.total === null) return;
  const contextLimit = contextSize(info.model_context_window) ?? state.taskWindow;
  const fingerprint = JSON.stringify([usage, state.cumulative]);
  if (fingerprint === state.previousFingerprint) {
    if (state.latest.contextLimit === null && contextLimit !== null && state.measuredTurnSequence === state.turnSequence) {
      state.latest = { ...state.latest, contextLimit };
    }
    return;
  }
  state.previousFingerprint = fingerprint;
  state.taskWindow = contextLimit;

  const { model, latest, timeline, compactions, modelCounts, topSpikes } = state;
  if (state.measuredTurnSequence !== state.turnSequence) {
    state.measuredTurnSequence = state.turnSequence;
    state.measuredTurns += 1;
    if (model) modelCounts.set(model, (modelCounts.get(model) ?? 0) + 1);
  }
  const turnNumber = state.measuredTurns;
  const stepIndex = timeline.length + 1;
  const isCompaction = state.markedCompactions < compactions.length;
  while (state.markedCompactions < compactions.length) {
    const index = state.markedCompactions;
    compactions[index] = { ...compactions[index], turnNumber, stepIndex };
    state.markedCompactions += 1;
  }
  const modelLabel = formatModelLabel(model);
  const modelChanged = Boolean(latest?.model && model && model !== latest.model);
  const output = outputExcludingReasoning(usage);
  const cacheHitPct = usage.fresh !== null ? percent(usage.cached, usage.input) : null;
  const delta = latest ? usage.total - latest.usage.total : 0;
  if (delta > 0 && !isCompaction && !modelChanged) {
    topSpikes.push({ stepIndex, turnNumber, delta });
    topSpikes.sort((a, b) => b.delta - a.delta);
    if (topSpikes.length > 5) topSpikes.pop();
  }
  timeline.push({
    turnNumber,
    stepIndex,
    createdAt,
    model,
    modelLabel,
    total: usage.total,
    cached: usage.cached,
    uncached: usage.fresh,
    out: output,
    thinking: usage.thinking,
    hitPct: cacheHitPct,
    delta,
    toolCount: null,
    isCompaction,
    modelChanged,
  });
  state.latest = { usage, contextLimit, createdAt, model, modelLabel, output, cacheHitPct };
}

function sessionData(state, { conversationId, mtime, etag }) {
  const { excluded, latest, cumulative, measuredTurns, firstTime, lastTime, compactions, timeline, modelCounts, topSpikes } = state;
  if (excluded || !latest) return null;

  const { usage, contextLimit, createdAt, modelLabel, output, cacheHitPct } = latest;
  const usagePct = percent(usage.total, contextLimit);
  const alertLevel = usagePct >= 90 ? 'critical' : usagePct >= 75 ? 'warn' : 'ok';
  return {
    source: 'codex',
    conversationId,
    title: `Codex · ${conversationId.slice(0, 8)}`,
    etag,
    mtime,
    model: latest.model,
    modelLabel,
    contextLimit,
    current: {
      total: usage.total,
      cached: usage.cached,
      uncached: usage.fresh,
      free: contextLimit === null ? null : Math.max(0, contextLimit - usage.total),
      usagePct,
      cacheHitPct,
      lastOut: output,
      lastThinking: usage.thinking,
      lastCreatedAt: createdAt,
    },
    breakdown: tokenBreakdown(usage, output),
    runway: { thresholdPct: 85, avgDeltaPerTurn: null, turnsTo85: null, alertLevel },
    totals: {
      turns: measuredTurns,
      tools: null,
      inputTokens: cumulative?.input ?? null,
      outputTokens: cumulative?.output ?? null,
      thinkingTokens: cumulative?.thinking ?? null,
      totalTokens: cumulative?.total ?? null,
      durationMs: firstTime !== null && lastTime !== null ? lastTime - firstTime : null,
      totalCachedRead: cumulative?.cached ?? null,
      totalFreshInput: cumulative?.fresh ?? null,
      cacheSavingsPct: cumulative?.fresh != null ? percent(cumulative.cached, cumulative.input) : null,
      compactionCount: compactions.length,
      totalFreedTokens: null,
    },
    compactions: compactions.map((marker) => ({ ...marker })),
    toolImpact: [],
    modelsUsed: [...modelCounts].map(([id, turns]) => ({ id, label: formatModelLabel(id), turns })),
    topSpikes: topSpikes.map((spike) => ({ ...spike })),
    timeline: timeline.map((step) => ({ ...step, tools: [], causedBy: [] })),
  };
}

function accumulateChunk(state, pending, chunk) {
  let start = 0;
  for (let end = chunk.indexOf(0x0a); end !== -1; end = chunk.indexOf(0x0a, start)) {
    let line;
    if (pending.length) {
      pending.push(chunk.subarray(start, end));
      line = Buffer.concat(pending).toString('utf8');
      pending.length = 0;
    } else {
      line = chunk.toString('utf8', start, end);
    }
    accumulate(state, parseTelemetryRow(line));
    if (state.excluded) return;
    start = end + 1;
  }
  // Copy only the unfinished record. The next read reuses the chunk buffer.
  if (start < chunk.length) pending.push(Buffer.from(chunk.subarray(start)));
}

function withFinalRecord(state, pending) {
  if (state.excluded || pending.length === 0) return state;
  // A complete JSON object at EOF is visible, but may still acquire more bytes
  // before its newline. Apply it only to this result, keeping the cursor intact.
  let lastByte;
  tail: for (let part = pending.length - 1; part >= 0; part -= 1) {
    const bytes = pending[part];
    for (let i = bytes.length - 1; i >= 0; i -= 1) {
      lastByte = bytes[i];
      if (lastByte !== 0x20 && lastByte !== 0x09 && lastByte !== 0x0d) break tail;
    }
  }
  if (lastByte !== 0x7d) return state;
  const row = parseTelemetryRow(Buffer.concat(pending).toString('utf8'));
  if (!row) return state;
  const preview = {
    ...state,
    timeline: state.timeline.slice(),
    compactions: state.compactions.slice(),
    modelCounts: new Map(state.modelCounts),
    topSpikes: state.topSpikes.slice(),
  };
  accumulate(preview, row);
  return preview;
}

function canResume(previous, current) {
  return previous
    && previous.dev === current.dev
    && previous.ino === current.ino
    && previous.birthtimeNs === current.birthtimeNs
    && (previous.size < current.size || (
      previous.size === current.size && previous.mtimeNs === current.mtimeNs && previous.ctimeNs === current.ctimeNs
    ));
}

export function createTelemetryReader(filePath) {
  let state = createSessionState();
  let pending = [];
  let previous = null;

  async function read(options = {}) {
    const { conversationId } = options;
    if (typeof conversationId !== 'string' || !CONVERSATION_ID.test(conversationId)) return null;

    const file = await open(filePath, 'r');
    try {
      const current = await file.stat({ bigint: true });
      // For a growing file with the same identity, the rollout writer appends.
      // Shrinks, same-size edits and replacements all restart from byte zero.
      const resume = canResume(previous, current);
      let offset = resume ? Number(previous.size) : 0;
      const end = Number(current.size);
      if (!resume) {
        state = createSessionState();
        pending = [];
      }
      // Leave the read state uncommitted until all requested bytes were read.
      previous = null;
      if (!state.excluded && offset < end) {
        const buffer = Buffer.allocUnsafe(Math.min(READ_SIZE, end - offset));
        while (offset < end && !state.excluded) {
          const { bytesRead } = await file.read(buffer, 0, Math.min(buffer.length, end - offset), offset);
          if (bytesRead === 0) return null;
          accumulateChunk(state, pending, buffer.subarray(0, bytesRead));
          offset += bytesRead;
        }
      }
      previous = current;
      return sessionData(withFinalRecord(state, pending), options);
    } finally {
      await file.close();
    }
  }

  return { read };
}

export function parseCodexSession(filePath, options) {
  return createTelemetryReader(filePath).read(options);
}

export function summarizeSession(data) {
  const { source, conversationId, title, model, modelLabel, contextLimit, totals, current, runway, mtime } = data;
  return {
    source,
    conversationId,
    title,
    modelLabel,
    modelFamily: inferModelFamily(model),
    usagePct: current.usagePct,
    total: current.total,
    cached: current.cached,
    uncached: current.uncached,
    cacheHitPct: current.cacheHitPct,
    cacheSavingsPct: totals.cacheSavingsPct,
    compactionCount: totals.compactionCount,
    contextLimit,
    turns: totals.turns,
    tools: totals.tools,
    outputTokens: totals.outputTokens,
    alertLevel: runway.alertLevel,
    turnsTo85: runway.turnsTo85,
    mtime,
    lastCreatedAt: current.lastCreatedAt,
  };
}
