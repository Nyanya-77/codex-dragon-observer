// Observe only. No stdout, no approval decisions and no prompt/tool content on disk.
const fs = require('node:fs');
const path = require('node:path');
const { signals, data } = require('../lib/paths.cjs');
const actions = {
  SessionStart: 'idle',
  UserPromptSubmit: 'eat',
  PermissionRequest: 'wait',
  PostToolUse: 'eat',
  Stop: 'grin',
  Interrupt: 'idle',
  SessionEnd: 'idle',
};
function handle(input) {
  const { session_id: id, hook_event_name: event, cwd, agent_id } = input;
  if (
    agent_id ||
    typeof id !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(id) ||
    !Object.hasOwn(actions, event)
  )
    return;
  fs.mkdirSync(signals, { recursive: true, mode: 0o700 });
  const file = path.join(signals, id + '.json');
  const tmp = file + '.' + process.pid + '.tmp';
  const model = typeof input.model === 'string' ? input.model.slice(0, 100) : '';
  const project = path.basename(String(cwd || '')).slice(0, 70);
  fs.writeFileSync(tmp, JSON.stringify({ id, project, model, state: actions[event], at: Date.now() }), {
    mode: 0o600,
  });
  fs.renameSync(tmp, file);
  if (
    event === 'SessionStart' &&
    fs.existsSync(path.join(data, 'runtime', 'node_modules', 'electron', 'path.txt')) &&
    fs.existsSync(path.join(data, 'autostart')) &&
    (process.platform !== 'linux' || process.env.DISPLAY || process.env.WAYLAND_DISPLAY)
  ) {
    require('../lib/launch.cjs');
  }
}
module.exports = handle;
if (!module.parent || module.parent.id === '[eval]' || module.parent.filename?.endsWith('[eval]')) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (data) => {
    if (raw.length < 16 * 1024 * 1024) raw += data;
  });
  process.stdin.on('end', () => {
    try {
      handle(JSON.parse(raw));
    } catch {
      /* telemetry must never stop Codex */
    }
  });
}
