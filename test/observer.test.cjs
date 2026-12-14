const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../plugins/dragon-observer');
const { observer, blank, apply, combine } = require(path.join(root, 'lib/observer.cjs'));
const tmp = () => fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'dragon-test-'));
const at = Date.now();
const row = (type, payload, ms = 0) =>
  JSON.stringify({ type, payload, timestamp: new Date(at + ms).toISOString() }) + '\n';
const tokens = (n, used) => ({
  type: 'token_count',
  info: {
    total_token_usage: {
      input_tokens: n * 0.8,
      cached_input_tokens: n * 0.4,
      output_tokens: n * 0.2,
      total_tokens: n,
      reasoning_output_tokens: n * 0.1,
    },
    last_token_usage: { total_tokens: 600 },
    model_context_window: 4000,
  },
  rate_limits: {
    primary: { used_percent: used, window_minutes: 300, resets_at: Math.ceil(at / 1000) + 300 },
    secondary: { used_percent: 25, window_minutes: 10080 },
  },
});
test('增量读取、跨块 UTF-8、会话累计、本轮消耗及工具次数', async () => {
  const dir = tmp(),
    file = path.join(dir, 'rollout-1.jsonl'),
    poll = observer(dir, path.join(dir, 'no-signals'));
  const r = Buffer.from(row('session_meta', { id: 'demo', cwd: 'C:\\code\\白龙娘' }));
  const cut = r.indexOf(Buffer.from('白')) + 1;
  fs.writeFileSync(file, r.subarray(0, cut));
  await poll();
  fs.appendFileSync(file, r.subarray(cut));
  fs.appendFileSync(
    file,
    'invalid\n' +
      row('turn_context', { model: 'model-x' }) +
      row('event_msg', tokens(1000, 2)) +
      row('event_msg', { type: 'task_started' }, 10) +
      row('response_item', { type: 'function_call', name: 'exec_command', arguments: 'private' }, 12),
  );
  const [a] = await poll();
  assert.equal(a.project, '白龙娘');
  assert.equal(a.calls, 1);
  assert.equal(a.state, 'eat');
  assert(!JSON.stringify(a).includes('private'));
  fs.appendFileSync(
    file,
    row('event_msg', tokens(1500, 4), 1010) + row('event_msg', { type: 'task_complete' }, 1050),
  );
  const [s] = await poll();
  assert.equal(s.model, 'model-x');
  assert.equal(s.turns, 1);
  assert.equal(s.rate, 100);
  assert.equal(s.delta, 500);
  assert.equal(s.primary.left, 96);
  assert.equal(s.spent, 2);
  assert.equal(s.total, 1500);
  assert.equal(s.cached, 600);
  assert.equal(s.context, 600);
  assert.equal(s.limit, 4000);
  assert.equal(s.secondary.left, 75);
  assert.equal(s.state, 'grin');
  assert.deepEqual((await poll())[0].tools, [['exec_command', 1]]);
  fs.writeFileSync(file, row('session_meta', { id: 'new' }));
  assert.equal((await poll())[0].id, 'new');
});
test('长时间待机后恢复旧对话，子代理回放的父会话头不能覆盖工作状态', async (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'rollout-main.jsonl');
  const poll = observer(dir, path.join(dir, 'signals'));
  const header = row('session_meta', { id: 'main' }, -7200000);
  fs.writeFileSync(file, header + row('event_msg', { type: 'task_started' }, -3600000));
  fs.writeFileSync(
    path.join(dir, 'rollout-child.jsonl'),
    row('session_meta', { id: 'child', source: { subagent: {} } }, -3600000) +
      header + row('event_msg', { type: 'task_complete' }, -3500000),
  );
  assert.equal((await poll())[0].state, 'idle');
  fs.appendFileSync(file, row('event_msg', { type: 'task_started' }));
  const list = await poll();
  assert.deepEqual(list.map((s) => [s.id, s.state]), [['main', 'eat']]);
  fs.appendFileSync(file, row('event_msg', { type: 'task_complete' }, 100));
  assert.equal((await poll())[0].state, 'grin');
});
test('同一会话保留最新记录，自动跟随优先待确认、工作中、待机', () => {
  const active = { ...blank('main'), updated: at, at, state: 'eat' };
  const old = { ...blank('main'), updated: at - 3600000 };
  const idle = { ...blank('other'), updated: at + 50 };
  for (const records of [[active, old, idle], [old, active, idle]]) {
    const result = combine(records, [{ id: 'review', at, state: 'wait' }], at + 100);
    assert.deepEqual(result.map((s) => s.state), ['wait', 'eat', 'idle']);
  }
});
test('询问、回复、取消及旧状态失效', () => {
  const s = blank('one');
  const call = (type, payload, t) => apply(s, JSON.parse(row(type, payload, t)));
  call('response_item', { type: 'function_call', name: 'request_user_input', call_id: '1' }, 0);
  call('response_item', { type: 'function_call_output', call_id: '2' }, 500);
  assert.equal(s.state, 'wait');
  call('response_item', { type: 'function_call_output', call_id: '1' }, 1000);
  assert.equal(s.state, 'eat');
  assert.equal(combine([s], [], at + 1900000)[0].state, 'idle');
  call('event_msg', { type: 'turn_aborted' }, 2000);
  assert.equal(s.state, 'idle');
});
test('真实插件钩子命令，不输出审批结果，不保存参数或消息', async () => {
  const dir = tmp(),
    poll = observer(path.join(dir, 'sessions'), path.join(dir, 'dragon-observer', 'signals'));
  const { hooks } = require(path.join(root, 'hooks/hooks.json'));
  for (const [event, state] of Object.entries({
    SessionStart: 'idle',
    UserPromptSubmit: 'eat',
    PermissionRequest: 'wait',
    PostToolUse: 'eat',
    Stop: 'grin',
    Interrupt: 'idle',
    SessionEnd: 'idle',
  })) {
    const r = spawnSync(hooks[event][0].hooks[0].command, {
      shell: true,
      encoding: 'utf8',
      env: { ...process.env, CODEX_HOME: dir, PLUGIN_ROOT: root },
      input: JSON.stringify({
        session_id: 'example',
        cwd: '/tmp/example',
        hook_event_name: event,
        tool_input: 'DO_NOT_STORE',
        prompt: 'DO_NOT_STORE',
      }),
    });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
    assert.equal(r.stderr, '');
    const [s] = await poll();
    assert.equal(s.state, state);
    assert(
      !fs
        .readFileSync(path.join(dir, 'dragon-observer/signals/example.json'), 'utf8')
        .includes('DO_NOT_STORE'),
    );
  }
});
test('等待优先，不混淆其他会话，缺失额度时不填示例值', () => {
  const s = { ...blank('second'), updated: at + 200, state: 'eat', at };
  const [one, two] = combine([s], [{ id: 'first', at, state: 'wait' }], at + 300);
  assert.equal(one.id, 'first');
  assert.equal(two.id, 'second');
  assert.equal(one.primary, undefined);
});
test('切回旧会话时共享最新有效额度，保留会话上下文、用量和原始读数', () => {
  const old = blank('old');
  const fresh = blank('fresh');
  const agent = blank('agent');
  agent.subagent = true;
  apply(old, JSON.parse(row('event_msg', tokens(100, 80), -600000)));
  apply(fresh, JSON.parse(row('event_msg', tokens(900, 2))));
  apply(agent, JSON.parse(row('event_msg', tokens(500, 40), 100)));
  apply(old, JSON.parse(row('event_msg', { type: 'request_user_input' }, 200)));
  const [selected, other] = combine([old, fresh, agent], [], at + 300);
  assert.equal(selected.id, 'old');
  assert.equal(selected.primary.left, 98);
  assert.equal(selected.quotaAt, at);
  assert.equal(selected.total, 100);
  assert.equal(other.total, 900);
  assert.equal(old.primary.left, 20);
  assert.equal(combine([old, fresh], [], at + 301000)[0].primary, undefined);
});
test('部分额度更新按窗口独立合并，忽略过期、乱序和无效记录', () => {
  const a = blank('a');
  const b = blank('b');
  const update = (s, rate_limits, ms) =>
    apply(s, JSON.parse(row('event_msg', { type: 'token_count', rate_limits }, ms)));
  update(a, tokens(100, 10).rate_limits, 0);
  update(b, { primary: { used_percent: 100 } }, 10);
  update(b, { primary: { used_percent: 1 } }, 5);
  update(a, { secondary: { used_percent: 38 } }, 20);
  update(a, { primary: { used_percent: 2, resets_at: 1 } }, 30);
  update(a, { secondary: { used_percent: null } }, 40);
  const [s] = combine([a, b], [], at + 50);
  assert.equal(s.primary.left, 0);
  assert.equal(s.secondary.left, 62);
  assert.equal(s.quotaAt, at + 20);
});
test('五版各含两套五帧透明 WebP', () => {
  for (const v of ['', 'variants/profile', 'variants/black', 'variants/wings', 'variants/original'])
    for (const skin of ['frames', 'skins/heterochromia'])
      for (const pose of ['idle', 'eat', 'wait', 'xd', 'grin']) {
        const b = fs.readFileSync(path.join(root, 'assets', v, skin, pose + '.webp'));
        assert.equal(b.toString('ascii', 8, 16), 'WEBPVP8X');
        assert.ok(b[20] & 16);
        assert.equal(b.readUIntLE(24, 3) + 1, 360);
        assert.equal(b.readUIntLE(27, 3) + 1, 360);
      }
});
