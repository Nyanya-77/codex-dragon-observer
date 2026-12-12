const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runtime } = require('./plugins/dragon-observer/lib/paths.cjs');
const id = 'dragon-observer@dragon-glass';
function run(command, args, cwd = __dirname) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error || result.status !== 0)
    throw new Error(
      command + ' ' + args.join(' ') + ' 执行失败，请确认已安装 Node.js 22.12+ 和最新版 Codex CLI。',
    );
}
function install() {
  if (process.argv.includes('--uninstall')) {
    run('codex', ['plugin', 'remove', id]);
    run('codex', ['plugin', 'marketplace', 'remove', 'dragon-glass']);
    console.log('已卸载插件。保留的设置和运行时位于 ' + path.dirname(runtime));
    return;
  }
  fs.mkdirSync(runtime, { recursive: true, mode: 0o700 });
  for (const file of ['package.json', 'package-lock.json'])
    fs.copyFileSync(path.join(__dirname, file), path.join(runtime, file));
  run('npm', ['install', '--no-audit', '--no-fund'], runtime);
  console.log('Electron ' + require(path.join(runtime, 'node_modules/electron')));
  run('codex', ['plugin', 'marketplace', 'add', '.']);
  run('codex', ['plugin', 'add', id]);
  console.log('安装完成。请保留解压目录，在 Codex 中通过 /hooks 审阅并信任龙娘事件钩子。');
  if (!process.argv.includes('--no-start')) {
    process.argv.push('--panel');
    require('./plugins/dragon-observer/lib/launch.cjs');
  }
}
try {
  install();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
