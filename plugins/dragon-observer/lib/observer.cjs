const fs = require('node:fs/promises');
const path = require('node:path');
const { home, signals } = require('./paths.cjs');
const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
const label = (v) => (typeof v === 'string' ? v.slice(0, 100) : '');
const basename = (s) => label(s?.split?.(/[\\/]/).filter(Boolean).pop());

function quota(q, at) {
  if (!at || num(q?.used_percent) == null) return null;
  const reset = num(q.resets_at) === null ? null : q.resets_at * 1000;
  if (reset !== null && reset <= at) return null;
  return {
    recordedAt: at,
    left: Math.max(0, 100 - q.used_percent),
    minutes: num(q.window_minutes),
    reset,
  };
}
function blank(id) {
  return {
    id,
    project: '',
    model: '',
    turns: 0,
    calls: 0,
    tools: {},
    state: 'idle',
    at: 0,
    updated: 0,
    usageAt: 0,
  };
}
function apply(s, line) {
  const { type, payload: p, timestamp } = line || {};
  if (!p) return;
  const at = Date.parse(timestamp) || 0;
  s.updated = Math.max(s.updated, at);
  function change(state) {
    s.at = at;
    s.state = state;
  }
  if (type === 'session_meta') {
    // A fork may replay the parent metadata after its own header.
    if (s.subagent !== undefined) return;
    s.id = label(p.id) || s.id;
    s.project = basename(p.cwd);
    s.subagent = !!p.source?.subagent;
  }
  if (type === 'turn_context') {
    s.model = label(p.model) || s.model;
    s.project ||= basename(p.cwd);
  }
  if (type === 'response_item') {
    if (['function_call', 'custom_tool_call', 'tool_search_call'].includes(p.type)) {
      const tool = label(p.name) || p.type;
      if (!Object.hasOwn(Object.prototype, tool)) s.tools[tool] = (s.tools[tool] || 0) + 1;
      s.calls++;
      if (['request_user_input', 'request_user_input_async', 'request_permissions'].includes(tool)) {
        s.question = p.call_id;
        change('wait');
      }
    }
    if (p.type?.endsWith('_call_output') && (!s.question || p.call_id === s.question)) {
      s.question = null;
      change('eat');
    }
  }
  if (type !== 'event_msg') return;
  switch (p.type) {
    case 'task_started':
    case 'turn_started':
      s.turns++;
      s.started = at;
      s.before = s.total ?? (s.turns === 1 ? 0 : null);
      s.beforeOut = s.output ?? 0;
      s.beforeQuota = s.primary;
      s.question = null;
      s.delta = s.rate = s.spent = null;
      change('eat');
      break;
    case 'exec_approval_request':
    case 'apply_patch_approval_request':
    case 'request_user_input':
      change('wait');
      break;
    case 'task_complete':
    case 'turn_completed':
      s.question = null;
      change('grin');
      break;
    case 'turn_aborted':
    case 'task_failed':
      s.question = null;
      change('idle');
      break;
    case 'token_count': {
      const total = p.info?.total_token_usage;
      if (total && num(total.total_tokens) !== null) {
        s.usageAt = at;
        s.total = total.total_tokens;
        s.input = num(total.input_tokens);
        s.output = num(total.output_tokens);
        s.cached = num(total.cached_input_tokens);
        s.reasoning = num(total.reasoning_output_tokens);
        s.context = num(p.info.last_token_usage?.total_tokens);
        s.limit = num(p.info.model_context_window);
        if (s.before != null && s.total >= s.before) s.delta = s.total - s.before;
        if (s.started && at > s.started && s.output != null && s.output > s.beforeOut)
          s.rate = ((s.output - s.beforeOut) * 1000) / (at - s.started);
      }
      const r = p.rate_limits;
      if (r && (!r.limit_id || r.limit_id === 'codex') && (r.primary || r.secondary)) {
        for (const key of ['primary', 'secondary']) {
          const sample = quota(r[key], at);
          if (!sample || at < (s[key]?.recordedAt ?? 0)) continue;
          s[key] = sample;
          s.quotaAt = Math.max(s.quotaAt ?? 0, at);
          if (key === 'primary' && s.beforeQuota)
            s.spent = s.beforeQuota.reset === sample.reset
              ? Math.max(0, s.beforeQuota.left - sample.left)
              : null;
        }
      }
      break;
    }
  }
}

async function entries(dir) {
  try {
    return await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}
async function discover(dir, depth = 0, result = []) {
  for (const e of await entries(dir)) {
    const file = path.join(dir, e.name);
    if (e.isDirectory() && depth < 3 && /^\d{2,4}$/.test(e.name))
      await discover(file, depth + 1, result);
    if (e.isFile() && /^rollout-.*\.jsonl$/.test(e.name)) {
      const stat = await fs.stat(file).catch(() => null);
      if (stat) result.push({ file, time: stat.mtimeMs });
    }
  }
  return result;
}
// Keep a byte offset and unfinished line per session. Never load a whole transcript in memory.
async function readSession(file, cache) {
  const stat = await fs.stat(file);
  let c = cache.get(file);
  if (
    !c ||
    c.ino !== stat.ino ||
    stat.size < c.offset ||
    (stat.size === c.offset && c.mtime !== stat.mtimeMs)
  ) {
    c = { ino: stat.ino, offset: 0, tail: '', s: blank(path.basename(file, '.jsonl').slice(-36)) };
    cache.set(file, c);
  }
  c.mtime = stat.mtimeMs;
  if (c.offset < stat.size) {
    const f = await fs.open(file, 'r');
    try {
      while (c.offset < stat.size) {
        const length = Math.min(stat.size - c.offset, 256 * 1024);
        const { buffer, bytesRead } = await f.read({
          position: c.offset,
          length,
          buffer: Buffer.alloc(length),
        });
        if (!bytesRead) break;
        c.offset += bytesRead;
        const rows = (c.tail + buffer.toString('latin1', 0, bytesRead)).split('\n');
        c.tail = rows.pop();
        for (const line of rows) {
          if (!c.skip && line.length < 8 * 1024 * 1024) {
            try {
              apply(c.s, JSON.parse(Buffer.from(line, 'latin1').toString()));
            } catch {}
          }
          c.skip = false;
        }
        if (c.tail.length > 8 * 1024 * 1024) {
          c.tail = '';
          c.skip = true;
        }
      }
    } finally {
      await f.close();
    }
  }
  return c.s;
}
function combine(sessions, hooks, now) {
  const mainSessions = sessions.filter((s) => !s.subagent);
  const map = new Map();
  for (const s of mainSessions) {
    const previous = map.get(s.id);
    if (!previous || s.updated > previous.updated) map.set(s.id, { ...s });
  }
  for (const h of hooks) {
    if (sessions.some((s) => s.id === h.id && s.subagent)) continue;
    const s = map.get(h.id) || blank(h.id);
    if (h.at > s.at && !(s.question && h.state === 'eat')) {
      s.state = h.state;
      s.at = h.at;
      s.updated = Math.max(s.updated, h.at);
      s.project ||= h.project;
      s.model ||= h.model;
      if (h.state === 'grin' && s.started && s.usageAt < s.started) s.delta = null;
    }
    map.set(h.id, s);
  }
  // Share account windows only in the display snapshot. Turn costs use the original session.
  const shared = { primary: undefined, secondary: undefined, quotaAt: undefined };
  for (const s of mainSessions) {
    for (const key of ['primary', 'secondary']) {
      const sample = s[key];
      if (!sample || (sample.reset != null && sample.reset <= now)) continue;
      const at = sample.recordedAt ?? s.quotaAt;
      if (!at || at < (shared[key]?.recordedAt ?? 0)) continue;
      shared[key] = { ...sample, recordedAt: at };
      shared.quotaAt = Math.max(shared.quotaAt ?? 0, at);
    }
  }
  const priority = { wait: 2, eat: 1, grin: 0, idle: 0 };
  return [...map.values()]
    .map((s) => {
      if ((s.state === 'grin' && now - s.at > 2500) || now - Math.max(s.updated, s.at) > 30 * 60 * 1000)
        s.state = 'idle';
      const { question, beforeQuota, beforeOut, before, subagent, ...publicData } = s;
      return {
        ...publicData,
        ...shared,
        tools: Object.entries(s.tools)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8),
      };
    })
    .sort((a, b) => priority[b.state] - priority[a.state] || b.updated - a.updated);
}
function observer(dir = path.join(home, 'sessions'), hookDir = signals) {
  const cache = new Map();
  let files = [],
    scan = 0;
  return async function poll(force = false) {
    const now = Date.now();
    if (force || now - scan > 5000) {
      const all = await discover(dir);
      files = all
        .sort((a, b) => b.time - a.time)
        .slice(0, 16)
        .map((v) => v.file);
      for (const file of cache.keys()) if (!files.includes(file)) cache.delete(file);
      scan = now;
    }
    const sessions = [];
    for (const file of files) {
      try {
        sessions.push(await readSession(file, cache));
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
      }
    }
    const hookFiles = (await entries(hookDir))
      .filter((e) => e.isFile() && e.name.endsWith('.json'))
      .map((e) => path.join(hookDir, e.name));
    const hooks = [];
    for (const file of hookFiles) {
      try {
        if (now - (await fs.stat(file)).mtimeMs > 1800000) continue;
        const h = JSON.parse(await fs.readFile(file, 'utf8'));
        if (now - h.at < 1800000 && typeof h.id === 'string') hooks.push(h);
      } catch {}
    }
    return combine(sessions, hooks, now);
  };
}
module.exports = { observer, apply, blank, combine };
