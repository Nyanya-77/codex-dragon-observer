'use strict';
const $ = (s) => document.querySelector(s);
const host = window.dragon,
  demo = !host;
const icons = {
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  back: 'M19 12H5m6-6-6 6 6 6',
  refresh: 'M20 7v5h-5 M4 17v-5h5 M5 9a8 8 0 0 1 14-2l1 5 M4 12l1 5a8 8 0 0 0 14-2',
  config:
    'M3 7h6m4 0h8M3 17h10m4 0h4M13 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  minimize: 'M5 12h14',
  folder: 'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z',
  stack: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  details: 'M4 19v-7M10 19V5M16 19V9M22 19V3',
  right: 'm9 6 6 6-6 6',
};
function icon(id) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[id]}"/></svg>`;
}
const poses = { idle: '待机', eat: '思考中', wait: '待确认', xd: '戳一戳', grin: '完成' };
const versions = {
  collar: '白紫立领',
  black: '黑色立领',
  wings: '龙翼半身',
  profile: '侧脸',
  original: '初版正脸',
};
const defaults = {
  version: 'collar',
  corner: 'br',
  skin: 'frames',
  size: 112,
  opacity: 100,
  scale: 100,
  theme: 'auto',
  volume: 35,
  sound: 'boing',
  notify: true,
  review: true,
  alert: true,
  compact: false,
  autostart: false,
  lines: [],
};
const load = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
let prefs = { ...defaults, ...load('dragon-v1') };
const save = () => localStorage.setItem('dragon-v1', JSON.stringify(prefs));
const custom = (key) => {
  try {
    return localStorage.getItem('custom-' + key);
  } catch {
    return null;
  }
};
const asset = (src) => window.embedded?.[src] || '../assets/' + src;
const art = (version, pose) =>
  asset((version === 'collar' ? '' : 'variants/' + version + '/') + prefs.skin + '/' + pose + '.webp');
const picture = (pose) =>
  custom(prefs.version + '-' + prefs.skin + '-' + pose) || art(prefs.version, pose);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const fmt = (n) =>
  n == null
    ? '—'
    : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const percent = (v) => (Number.isFinite(v) ? Number(v.toFixed(1)) + '%' : '—');
const ratio = (a, b) => (a != null && b > 0 ? (a * 100) / b : null);
const when = (t) =>
  t
    ? new Date(t).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';
const left = (q) => (q && (!q.reset || q.reset > Date.now()) ? q.left : null);
const qname = (q, fallback) =>
  q?.minutes === 10080
    ? '每周'
    : q?.minutes && q.minutes % 60 === 0
      ? q.minutes / 60 + ' 小时'
      : q?.minutes
        ? q.minutes + ' 分钟'
        : fallback;
function reset(q) {
  if (!q?.reset) return q ? '重置时间未知' : '暂无记录';
  let m = Math.ceil((q.reset - Date.now()) / 60000);
  if (m <= 0) return '等待用量更新';
  return (
    (m >= 1440
      ? Math.floor(m / 1440) + ' 天 ' + Math.floor((m % 1440) / 60) + ' 小时'
      : (m >= 60 ? Math.floor(m / 60) + ' 小时 ' : '') + (m % 60) + ' 分') + '后重置'
  );
}
const now = Date.now();
const sample = {
  id: 'demo-01',
  project: 'dragon-observer',
  model: 'GPT-5.4',
  state: 'idle',
  at: now,
  updated: now,
  usageAt: now,
  quotaAt: now,
  context: 96832,
  limit: 258400,
  total: 1284725,
  input: 1212050,
  cached: 1045639,
  output: 72675,
  reasoning: 36194,
  turns: 24,
  calls: 83,
  delta: 8492,
  rate: 52.4,
  spent: 1.2,
  primary: { left: 78, reset: now + 8820000, minutes: 300 },
  secondary: { left: 62, reset: now + 387000000, minutes: 10080 },
  tools: [
    ['exec_command', 47],
    ['apply_patch', 22],
    ['view_image', 14],
  ],
};
let sessions = demo
  ? [
      sample,
      {
        ...sample,
        id: 'demo-02',
        project: 'liquid-glass',
        context: 32540,
        total: 159240,
        input: 139240,
        cached: 76000,
        output: 20000,
        reasoning: 8477,
        turns: 6,
      },
    ]
  : [];
let comparing = false;
let page = '',
  pin = '',
  error = '',
  flash = '',
  flashTimer,
  bubbleTimer,
  clicks = [],
  polling = false,
  lastKey = '';
let bubble = '',
  lastState = new Map();
const current = () => sessions.find((s) => s.id === pin) || sessions[0] || { state: 'idle', tools: [] };
const ctx = (s) => ratio(s.context, s.limit);
const cache = (s) => ratio(s.cached, s.input);
const media = matchMedia('(prefers-color-scheme: light)');
const effective = (s) => (s.state === 'wait' && !prefs.review ? 'eat' : s.state);
function style() {
  const root = document.documentElement;
  root.classList.toggle(
    'light',
    prefs.theme === 'light' || (prefs.theme === 'auto' && media.matches && !demo),
  );
  root.style.setProperty('--pet', prefs.size + 'px');
  root.style.setProperty('--alpha', prefs.opacity / 100);
  root.style.setProperty('--bubble', prefs.scale / 100);
  $('#widget').className =
    (prefs.corner[1] === 'l' ? 'left ' : 'right ') +
    (prefs.corner[0] === 't' ? 'top' : 'bottom') +
    (prefs.compact ? ' stats' : '');
}
media.onchange = style;
function layout() {
  const el = $(page ? '#panel' : '#widget');
  host?.layout({
    width: el.offsetWidth,
    height: page ? Math.min(el.scrollHeight + 3, 760) : el.offsetHeight,
    corner: prefs.corner,
    passive: !page && bubble === 'wait',
    petTop: $('#pet').offsetTop,
    petHeight: $('#pet').offsetHeight,
    size: prefs.size,
  });
}
function pose() {
  const p = flash || effective(current());
  for (const img of document.querySelectorAll('#pet img,#portrait img')) {
    const src = picture(p);
    if (img.getAttribute('src') !== src) img.src = src;
    img.dataset.pose = p;
  }
}
function animate(p, ms) {
  clearTimeout(flashTimer);
  flash = p;
  pose();
  flashTimer = setTimeout(() => {
    flash = '';
    pose();
  }, ms);
}
function play(key) {
  if (!prefs.volume) return;
  const src =
    key === 'poke'
      ? custom('audio') || asset(`sounds/${prefs.sound}_release.wav`)
      : asset(`sounds/${key}.wav`);
  const a = new Audio(src);
  a.volume = prefs.volume / 100;
  a.play().catch(() => {});
}
function dialogue(s) {
  const lines = [
    '龙角可以摸，提交前记得跑测试。',
    '今天也在替你守着上下文。',
    '我把这一轮的 Token 都数过啦。',
    '饭吃饱了，下一行写什么？',
    ...prefs.lines,
  ];
  const vars = {
    model: s.model || '—',
    tokens: fmt(s.total),
    ctx_pct: percent(ctx(s)).replace('%', ''),
    ctx_used: fmt(s.context),
    ctx_max: fmt(s.limit),
    quota_5h: s.primary?.minutes === 300 ? (left(s.primary) ?? '—') : '—',
    quota_week: s.secondary?.minutes === 10080 ? (left(s.secondary) ?? '—') : '—',
  };
  return lines[Math.floor(Math.random() * lines.length)].replace(/\{(\w+)\}/g, (m, k) =>
    Object.hasOwn(vars, k) ? vars[k] : m,
  );
}
function summary(s) {
  return `${qname(s.primary, '5 小时')} ${percent(left(s.primary))} · ${qname(s.secondary, '每周')} ${percent(left(s.secondary))}\n上下文 ${percent(ctx(s))} · ${fmt(s.total)} Token`;
}
function bubbleReset(q) {
  if (!q?.reset || q.reset <= Date.now()) return reset(q);
  const minutes = Math.ceil((q.reset - Date.now()) / 60000);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return Math.floor(hours / 24) + 'd' + (hours % 24) + 'h重置';
  return (hours ? hours + 'h' : '') + (minutes % 60) + 'm重置';
}
function renderUsage(s) {
  const b = $('#bubble');
  const primary = left(s.primary);
  const weekly = left(s.secondary);
  const title = document.createElement('span');
  title.textContent = 'Codex ' + qname(s.primary, '5 小时') + ' 额度';
  const amount = document.createElement('strong');
  amount.textContent = primary == null ? '剩余 —' : '剩 ' + percent(primary);
  const week = document.createElement('small');
  week.textContent = qname(s.secondary, '每周') + '剩 ' + percent(weekly) + ' · ' + bubbleReset(s.secondary);
  const detail = document.createElement('small');
  detail.textContent = s.id ? '上下文 ' + percent(ctx(s)) : '暂无活跃会话';
  if (s.primary?.reset) detail.textContent += ' · ' + bubbleReset(s.primary);
  else if (s.total != null) detail.textContent += ' · ' + fmt(s.total) + ' Token';
  b.title = summary(s);
  b.replaceChildren(title, amount, week, detail);
}
function show(kind = '', text = '', ms = 0) {
  clearTimeout(bubbleTimer);
  bubble = kind;
  const b = $('#bubble');
  b.hidden = !kind;
  if (kind === 'usage') renderUsage(current());
  else {
    b.removeAttribute('title');
    b.textContent = text;
  }
  b.classList.toggle('wait', kind === 'wait');
  if (ms) bubbleTimer = setTimeout(() => show(), ms);
  layout();
}
function poke(e) {
  const t = Date.now();
  clicks = clicks.filter((n) => t - n < 1000);
  clicks.push(t);
  const combo = clicks.length >= 3;
  if (combo) clicks = [];
  animate(combo ? 'grin' : 'xd', combo ? 2200 : 550);
  play(combo ? 'combo_chime' : 'poke');
  if (!page) show('usage', '', 10000);
  const rect = e.currentTarget.getBoundingClientRect();
  for (let i = 0; i < (combo ? 10 : 4); i++) {
    const p = document.createElement('span');
    p.className = 'particle';
    p.textContent = i % 2 ? '✦' : '♥';
    p.style.left = rect.left + rect.width * (0.2 + Math.random() * 0.6) + 'px';
    p.style.top = rect.top + rect.height * (0.3 + Math.random() * 0.35) + 'px';
    p.style.color = i % 2 ? '#fbc979' : '#fd91b8';
    document.body.append(p);
    setTimeout(() => p.remove(), 950);
  }
}
function quotaBox(q, title) {
  const l = left(q);
  return `<div class="box"><div class="label">${qname(q, title)}剩余额度</div>
  <div class="row quota"><svg class="ring" viewBox="0 0 48 48" fill="none" stroke-width="5"><circle cx="24" cy="24" r="20" stroke="var(--track)"/><circle cx="24" cy="24" r="20" stroke="currentColor" pathLength="100" stroke-dasharray="${l || 0} 100" stroke-linecap="${l ? 'round' : 'butt'}"/></svg>
  <span>${l == null ? '—' : Number(l.toFixed(1)) + '<small>%</small>'}</span></div><small>${reset(q)}</small></div>`;
}
function overview(s) {
  const pct = ctx(s);
  return `<div class="hero">
    <div class="badge" data-state="${effective(s)}">${s.id ? poses[effective(s)] : '等待会话'}</div>
    <strong title="${esc(s.model)}">${esc(s.model || 'Codex')}</strong>
    <div class="row project">${icon('folder')}<span>${esc(s.project || '本机会话')}</span></div>
    <i class="star">✦</i><i class="star">✧</i>
    <button id="portrait" title="戳一戳"><img alt="白龙娘" draggable="false"></button></div>
  <div class="box">
    <div class="line"><div class="label">${icon('stack')}上下文占用</div><strong>${percent(pct)}</strong></div>
    <div class="track"><div style="width:${Math.min(100, pct || 0)}%"></div></div>
    <div class="line"><small>${fmt(s.context)} / ${fmt(s.limit)} Token</small><small>${s.turns ?? '—'} 轮对话</small></div>
  </div>
  <div class="group">${quotaBox(s.primary, '短期')}${quotaBox(s.secondary, '长期')}</div>
  <div class="metrics"><div><strong>${fmt(s.total)}</strong><small>累计 Token</small></div><div><strong>${percent(cache(s))}</strong><small>缓存命中</small></div><div><strong>${s.calls ?? '—'}</strong><small>工具调用</small></div></div>
  <button class="wide primary" id="details">${icon('details')}会话详情${icon('right')}</button>
  <div class="stamp">${error || (!s.id ? '等待本机 Codex 写入会话记录' : demo ? '离线预览 · 示例数据' : s.usageAt ? '用量记录于 ' + when(s.usageAt) : '暂无 Token 记录')}</div>`;
}
const line = (a, b) =>
  `<div class="line"><span class="muted">${esc(a)}</span><b class="clip">${esc(b)}</b></div>`;
function details(s) {
  return `<select id="sessions" aria-label="选择会话"><option value="">自动跟随 · 优先待确认</option>${sessions.map((v) => `<option value="${esc(v.id)}" ${v.id === pin ? 'selected' : ''}>${esc(v.project || 'Codex')} · ${when(v.updated)} · ${esc(v.id.slice(-6))}</option>`).join('')}</select>
    <div class="setting">${line('当前项目', s.project || '—')}${line('模型', s.model || '—')}${line('会话', s.id?.slice(-12) || '—')}${line('额度记录时间', when(s.quotaAt))}
    ${line('上下文用量', fmt(s.context) + ' / ' + fmt(s.limit))}${line('本轮新增 Token', fmt(s.delta))}${line('本轮平均输出', s.rate ? s.rate.toFixed(1) + ' tok/s' : '—')}</div>
    <div class="setting"><h3>累计 Token 构成</h3>${line('输入', fmt(s.input))}${line('其中缓存输入', fmt(s.cached))}${line('输出', fmt(s.output))}${line('其中推理输出', fmt(s.reasoning))}${line('累计', fmt(s.total))}</div>
    <div class="setting"><h3>高频工具</h3>${s.tools.length ? s.tools.map(([k, v]) => line(k, v + ' 次')).join('') : '暂无调用记录'}</div>
    <button class="wide primary" id="return" style="margin-top:12px">返回概览</button>`;
}
function settings() {
  const range = (k, name, min, max, unit) =>
    `<label class="line">${name}<input type="range" data-key="${k}" min="${min}" max="${max}" value="${prefs[k]}"><small>${prefs[k]}${unit}</small></label>`;
  const toggle = (k, name) =>
    `<label class="line">${name}<input type="checkbox" data-key="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
  const choice = (k, names) =>
    `<div class="btns">${Object.entries(names)
      .map(
        ([v, name]) =>
          `<button data-select="${k}" data-value="${v}" class="${prefs[k] === v ? 'active' : ''}">${name}</button>`,
      )
      .join('')}</div>`;
  return `<div class="setting"><h3>选择形象</h3>
    <div class="btns versions">${Object.entries(versions)
      .map(
        ([id, v]) =>
          `<button data-select="version" data-value="${id}" class="${id === prefs.version ? 'active' : ''}"><img src="${art(id, 'idle')}" alt="">${v}</button>`,
      )
      .join('')}</div>
    <h3 style="margin-top:15px">瞳色</h3>${choice('skin', { frames: '经典紫瞳', 'skins/heterochromia': '粉金异瞳' })}
    <div id="frames" class="btns" style="margin-top:10px">${Object.entries(poses)
      .map(
        ([p, n]) =>
          `<button data-frame="${p}" title="点击预览动作"><img src="${picture(p)}" alt="">${n}</button>`,
      )
      .join('')}</div></div>
    <div class="setting">${range('size', '挂件大小', 64, 180, 'px')}${range('opacity', '不透明度', 35, 100, '%')}${range('scale', '气泡大小', 65, 160, '%')}
    <h3 style="margin-top:15px">停靠位置</h3>${choice('corner', { tl: '左上', tr: '右上', bl: '左下', br: '右下' })}
    <h3 style="margin-top:15px">界面主题</h3>${choice('theme', { auto: '跟随系统', light: '浅色', dark: '深色' })}</div>
    <div class="setting">${host ? toggle('autostart', '随本机 Codex 会话启动') : ''}${toggle('compact', '挂件底部统计条')}${toggle('notify', '回合结束播报')}${toggle('review', '等待确认提醒')}${toggle('alert', '确认提示音')}
    ${range('volume', '音量', 0, 100, '%')}${choice('sound', { boing: '弹跳', duck: '小黄鸭', crystal: '水晶铃' })}</div>
    <div class="setting"><h3>自定义台词</h3><form class="row" id="add"><input type="text" placeholder="当前上下文 {ctx_pct}%" maxlength="90" required style="flex:3"><button class="small">添加</button></form>
    ${prefs.lines.map((v, i) => `<div class="line"><span class="clip">${esc(v)}</span><button data-delete="${i}">删除</button></div>`).join('')}</div>
    <div class="setting"><h3>替换单个动作或戳戳音效</h3><div class="row"><select id="asset">${Object.entries(
      { ...poses, audio: '音效' },
    )
      .map(([k, v]) => `<option value="${k}">${v}${custom(assetKey(k)) ? ' · 自定义' : ''}</option>`)
      .join(
        '',
      )}</select><button id="upload" class="small">本地文件</button><button id="reset" class="small">恢复默认</button><input type="file" hidden></div><small id="fileStatus">图片或音频，每项最多 1 MB</small></div>
    ${host ? '<button class="wide" id="quit" style="margin-top:12px">退出龙娘视察窗</button>' : ''}`;
}
function assetKey(k) {
  return k === 'audio' ? k : prefs.version + '-' + prefs.skin + '-' + k;
}
function bindSettings() {
  for (const el of document.querySelectorAll('[data-key]'))
    el.oninput = () => {
      prefs[el.dataset.key] = el.type === 'checkbox' ? el.checked : Number(el.value);
      if (el.dataset.key === 'autostart') host.autostart(el.checked);
      if (el.type === 'range')
        el.nextElementSibling.textContent = el.value + (el.dataset.key === 'size' ? 'px' : '%');
      style();
      save();
    };
  for (const el of document.querySelectorAll('[data-select]'))
    el.onclick = () => {
      prefs[el.dataset.select] = el.dataset.value;
      if (el.dataset.select === 'sound') {
        localStorage.removeItem('custom-audio');
        play('poke');
      }
      save();
      style();
      render();
    };
  for (const el of document.querySelectorAll('[data-frame]'))
    el.onclick = () => {
      open('overview');
      animate(el.dataset.frame, 3000);
    };
  $('#add').onsubmit = (e) => {
    e.preventDefault();
    const v = $('#add input').value.trim();
    if (v) {
      prefs.lines.push(v);
      save();
      render();
    }
  };
  for (const el of document.querySelectorAll('[data-delete]'))
    el.onclick = () => {
      prefs.lines.splice(Number(el.dataset.delete), 1);
      save();
      render();
    };
  const input = $('input[type=file]');
  $('#reset').onclick = () => {
    localStorage.removeItem('custom-' + assetKey($('#asset').value));
    render();
  };
  $('#upload').onclick = () => {
    input.accept =
      $('#asset').value === 'audio' ? 'audio/*' : 'image/png,image/webp,image/jpeg,image/gif';
    input.click();
  };
  input.onchange = () => {
    const f = input.files[0],
      k = $('#asset').value,
      target = assetKey(k);
    if (!f) return;
    if (
      f.size > 1024 * 1024 ||
      !(k === 'audio'
        ? f.type.startsWith('audio/')
        : ['image/png', 'image/webp', 'image/jpeg', 'image/gif'].includes(f.type))
    ) {
      $('#fileStatus').textContent = '文件格式或大小不符合要求';
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      try {
        localStorage.setItem('custom-' + target, r.result);
        render();
      } catch {
        $('#fileStatus').textContent = '存储空间不足，请先恢复部分默认素材';
      }
    };
    r.readAsDataURL(f);
  };
  if (host) $('#quit').onclick = host.quit;
}
function render() {
  const s = current();
  const panel = $('#panel'),
    scroll = panel.scrollTop;
  panel.hidden = !page || comparing;
  $('#widget').hidden = !!page || comparing;
  if (page) {
    $('#title').textContent = {
      overview: 'Codex 龙娘视察窗',
      settings: '挂件设置',
      details: '会话详情',
    }[page];
    $('#back').innerHTML = icon(page === 'overview' ? 'pulse' : 'back');
    $('#back').disabled = page === 'overview';
    $('#refresh').hidden = $('#config').hidden = page === 'settings';
    $('#content').innerHTML =
      page === 'overview' ? overview(s) : page === 'details' ? details(s) : settings();
    if (page === 'overview') {
      $('#portrait').onclick = poke;
      $('#details').onclick = () => open('details');
    } else if (page === 'details') {
      $('#sessions').onchange = (e) => {
        pin = e.target.value;
        render();
      };
      $('#return').onclick = () => open('overview');
    } else bindSettings();
    panel.scrollTop = scroll;
  }
  if (bubble === 'usage') renderUsage(s);
  $('#compact').hidden = !prefs.compact;
  $('#compact').textContent = fmt(s.total) + ' · 上下文 ' + percent(ctx(s));
  if (demo) {
    $('#compare').hidden = !comparing;
    $('#compareBtn').textContent = comparing ? '返回概览' : '同屏对比';
    if (comparing) {
      $('#compare').innerHTML =
        `<h2>形象对比 <small>${prefs.skin === 'frames' ? '经典紫瞳' : '粉金异瞳'} · ${poses[s.state]}</small></h2><div class="forms">${Object.entries(
          versions,
        )
          .map(
            ([id, v]) =>
              `<button data-compare="${id}" class="${id === prefs.version ? 'chosen' : ''}"><img data-pose="${s.state}" src="${art(id, s.state)}" alt="">${v}</button>`,
          )
          .join('')}</div>`;
      document.querySelectorAll('[data-compare]').forEach(
        (el) =>
          (el.onclick = () => {
            prefs.version = el.dataset.compare;
            save();
            open('overview');
          }),
      );
    }
    $('#demo').classList.toggle('docked', !page && !comparing);
    $('#demo select').value = prefs.version;
    $('#skin').textContent = prefs.skin === 'frames' ? '切换异瞳' : '切换紫瞳';
    $('#switch').textContent = page ? '看挂件' : '视察窗';
    for (const b of document.querySelectorAll('#demo [data-p]'))
      b.classList.toggle('current', b.dataset.p === s.state);
  }
  style();
  pose();
  layout();
}
function open(next) {
  comparing = false;
  page = next;
  show();
  $('#panel').scrollTop = 0;
  render();
}
function update(list) {
  sessions = list;
  if (pin && !list.some((s) => s.id === pin)) pin = '';
  const s = current(),
    prev = lastState.get(s.id);
  if (s.state === 'wait' && prefs.review && prev !== 'wait') {
    if (prefs.alert) play('review_alert');
    if (!page) show('wait', (s.project || 'Codex') + '\n等你确认或回答', 4000);
  } else if (prev === 'wait' && bubble === 'wait') show();
  if (prev && prev !== 'grin' && s.state === 'grin') {
    if (prefs.notify) {
      play('combo_chime');
      const cost = s.spent != null ? ' · 额度 −' + percent(s.spent) : '';
      if (!page)
        show(
          'done',
          '本轮完成' +
            (s.delta != null ? ' · +' + fmt(s.delta) + ' Token' : '') +
            cost +
            '\n' +
            summary(s),
          10000,
        );
    }
  }
  lastState = new Map(list.map((s) => [s.id, s.state]));
  const key = JSON.stringify([list, Math.floor(Date.now() / 60000), error]);
  if (key !== lastKey && page !== 'settings' && document.activeElement?.id !== 'sessions') {
    render();
    lastKey = key;
  }
}
async function refresh(force = false) {
  if (demo) {
    render();
    return;
  }
  if (polling) return;
  polling = true;
  try {
    const list = await host.poll(force);
    error = '';
    update(list);
  } catch {
    error = '读取失败，请检查 CODEX_HOME 和文件权限';
    update([]);
  } finally {
    polling = false;
  }
}
for (const id of ['refresh', 'minimize', 'config']) $('#' + id).innerHTML = icon(id);
$('#refresh').onclick = () => {
  $('#refresh svg').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], 350);
  refresh(true);
};
$('#back').onclick = () => open('overview');
$('#minimize').onclick = () => open('');
$('#config').onclick = () => open('settings');
$('#compact').onclick = () => open('details');
$('#bubble').onclick = () =>
  bubble === 'usage' ? show('dialogue', dialogue(current()), 10000) : show();
$('#panel').onpointermove = (e) => {
  const r = $('#panel').getBoundingClientRect();
  $('#panel').style.setProperty('--mx', e.clientX - r.left + 'px');
  $('#panel').style.setProperty('--my', e.clientY - r.top + 'px');
};
$('#panel').onscroll = () => $('#panel').classList.toggle('scrolled', $('#panel').scrollTop > 3);
const pet = $('#pet');
let pointer = null;
pet.oncontextmenu = (e) => {
  e.preventDefault();
  open('overview');
};
pet.onpointerdown = (e) => {
  if (e.button !== 0) return;
  pet.setPointerCapture(e.pointerId);
  pointer = { x: e.screenX, y: e.screenY, drag: false };
  if (prefs.sound !== 'crystal' && !custom('audio')) play(prefs.sound + '_press');
};
pet.onpointermove = (e) => {
  if (!pointer) return;
  if (!pointer.drag && Math.hypot(pointer.x - e.screenX, pointer.y - e.screenY) > 5) {
    pointer.drag = true;
    host?.drag('start');
  }
  if (pointer.drag) {
    if (host) host.drag('move');
    else
      $('#widget').style.transform =
        'translate(' + (e.screenX - pointer.x) + 'px,' + (e.screenY - pointer.y) + 'px)';
  }
};
pet.onpointerup = pet.onpointercancel = (e) => {
  if (!pointer) return;
  if (pointer.drag) {
    if (host) host.drag('end');
    else {
      prefs.corner =
        (e.clientY < innerHeight / 2 ? 't' : 'b') + (e.clientX < innerWidth / 2 ? 'l' : 'r');
      $('#widget').style.transform = '';
      style();
      save();
    }
  } else if (e.type !== 'pointercancel') poke(e);
  pointer = null;
};
pet.onclick = (e) => {
  if (e.detail === 0) poke(e);
};
document.onkeydown = (e) => {
  if (e.key === 'Escape') open(page === 'settings' || page === 'details' ? 'overview' : '');
};
if (demo) {
  document.body.classList.add('preview');
  $('#sample').hidden = $('#demo').hidden = false;
  $('#demo').innerHTML = `<select aria-label="选择形象">${Object.entries(versions)
    .map(([k, n]) => `<option value="${k}">${n}</option>`)
    .join('')}</select>
    ${Object.entries(poses)
      .map(([p, n]) => `<button data-p="${p}">${n}</button>`)
      .join(
        '',
      )}<button id="skin"></button><button id="switch"></button><button id="compareBtn">同屏对比</button>`;
  $('#demo select').onchange = (e) => {
    prefs.version = e.target.value;
    save();
    render();
  };
  $('#skin').onclick = () => {
    prefs.skin = prefs.skin === 'frames' ? 'skins/heterochromia' : 'frames';
    save();
    render();
  };
  $('#compareBtn').onclick = () => {
    if (comparing) open('overview');
    else {
      open('overview');
      comparing = true;
      render();
    }
  };
  $('#switch').onclick = () => open(page ? '' : 'overview');
  for (const b of document.querySelectorAll('#demo [data-p]'))
    b.onclick = () => {
      clearTimeout(flashTimer);
      flash = '';
      current().state = b.dataset.p;
      if (page && page !== 'overview') open('overview');
      update(sessions);
      render();
    };
  open('overview');
  update(sessions);
} else {
  window.addEventListener('resize', () => requestAnimationFrame(layout));
  host.onAction(open);
  host.onCorner((c) => {
    prefs.corner = c;
    style();
    save();
    layout();
  });
  open(new URLSearchParams(location.search).get('panel') === '1' ? 'overview' : '');
  refresh(true);
  setInterval(() => refresh(), 1000);
}
