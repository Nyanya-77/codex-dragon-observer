const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '../plugins/dragon-observer');
const read = (file) => fs.readFileSync(path.join(dir, 'ui', file), 'utf8');
const assets = path.join(dir, 'assets');
const embedded = {};
for (const name of fs.readdirSync(assets, { recursive: true })) {
  if (!/\.(wav|webp)$/.test(name)) continue;
  const type = name.endsWith('.wav') ? 'audio/wav' : 'image/webp';
  embedded[name.split(path.sep).join('/')] =
    'data:' + type + ';base64,' + fs.readFileSync(path.join(assets, name)).toString('base64');
}
const html = read('index.html')
  .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + read('style.css') + '</style>')
  .replace(/<script src="lens.js"><\/script>/, () => '<script>' + read('lens.js') + '</script>')
  .replace(
    /<script src="app.js"><\/script>/,
    () => '<script>window.embedded=' + JSON.stringify(embedded) + ';\n' + read('app.js') + '</script>',
  );
fs.writeFileSync(path.join(__dirname, '../preview.html'), html);
