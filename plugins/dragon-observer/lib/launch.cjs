const { runtime } = require('./paths.cjs');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const electron = path.join(runtime, 'node_modules', 'electron');
if (!fs.existsSync(path.join(electron, 'path.txt'))) {
  console.error('请先在完整项目目录执行 node setup.cjs 安装桌面运行时');
  process.exit(1);
}
const args = [path.join(__dirname, 'main.cjs')];
if (process.argv.includes('--panel')) args.push('--panel');
const child = spawn(require(electron), args, { detached: true, stdio: 'ignore', windowsHide: true });
child.on('error', (e) => {
  console.error(e.message);
  process.exitCode = 1;
});
child.unref();
