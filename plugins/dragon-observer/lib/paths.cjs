const path = require('node:path');
const home = path.resolve(process.env.CODEX_HOME || path.join(require('node:os').homedir(), '.codex'));
const data = path.join(home, 'dragon-observer');
module.exports = {
  home,
  data,
  signals: path.join(data, 'signals'),
  runtime: path.join(data, 'runtime'),
};
