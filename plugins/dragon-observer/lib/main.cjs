const { app, BrowserWindow, ipcMain, screen, Menu, Tray, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { data } = require('./paths.cjs');
const poll = require('./observer.cjs').observer();
fs.mkdirSync(data, { recursive: true, mode: 0o700 });
app.setPath('userData', path.join(data, 'desktop'));
app.setName('龙娘视察窗');
let win,
  tray,
  drag,
  display,
  layout = { corner: 'br', width: 112, height: 116 },
  pending,
  passTimer;
function place() {
  const area = (screen.getAllDisplays().find((d) => d.id === display) || screen.getPrimaryDisplay())
    .workArea;
  const { corner } = layout;
  const width = Math.min(layout.width, area.width),
    height = Math.min(layout.height, area.height);
  win.setBounds({
    x: area.x + (corner[1] === 'r' ? area.width - width : 0),
    y: area.y + (corner[0] === 'b' ? area.height - height : 0),
    width,
    height,
  });
}
function action(name) {
  win.webContents.send('action', name);
  win.show();
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_, argv) => {
    if (win && argv.includes('--panel')) action('overview');
  });
  app.whenReady().then(() => {
    win = new BrowserWindow({
      width: 120,
      height: 120,
      show: false,
      title: '龙娘视察窗',
      transparent: true,
      frame: false,
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    ipcMain.handle('sessions', (_, force) => {
      pending ||= poll(!!force).finally(() => (pending = null));
      return pending;
    });
    ipcMain.on('autostart', (_, enabled) => {
      const file = path.join(data, 'autostart');
      if (enabled === true) fs.writeFileSync(file, '1', { mode: 0o600 });
      else fs.rmSync(file, { force: true });
    });
    ipcMain.on('quit', () => app.quit());
    ipcMain.on('layout', (_, l) => {
      if (!/^[tb][lr]$/.test(l.corner) || !Number.isFinite(l.height + l.width)) return;
      layout = {
        corner: l.corner,
        width: Math.max(64, Math.min(680, Math.ceil(l.width))),
        height: Math.max(64, Math.min(850, Math.ceil(l.height))),
      };
      if (!drag) place();
      clearInterval(passTimer);
      win.setIgnoreMouseEvents(false);
      // Pass review bubbles through to the permission prompt below.
      if (l.passive)
        passTimer = setInterval(() => {
          const cursor = screen.getCursorScreenPoint();
          const bounds = win.getBounds();
          const x = cursor.x - bounds.x;
          const y = cursor.y - bounds.y;
          const besidePet = l.corner[1] === 'r' ? x < layout.width - l.size : x > l.size;
          win.setIgnoreMouseEvents(besidePet || y < l.petTop || y >= l.petTop + l.petHeight);
        }, 60);
    });
    ipcMain.on('drag', (_, stage) => {
      const pt = screen.getCursorScreenPoint();
      if (stage === 'start') drag = { pt, bounds: win.getBounds() };
      if (!drag) return;
      if (stage === 'move')
        win.setPosition(drag.bounds.x + pt.x - drag.pt.x, drag.bounds.y + pt.y - drag.pt.y);
      if (stage === 'end') {
        const d = screen.getDisplayNearestPoint(pt),
          a = d.workArea;
        display = d.id;
        drag = null;
        layout.corner = (pt.y < a.y + a.height / 2 ? 't' : 'b') + (pt.x < a.x + a.width / 2 ? 'l' : 'r');
        win.webContents.send('corner', layout.corner);
        place();
      }
    });
    screen.on('display-metrics-changed', place);
    screen.on('display-removed', place);
    if (!app.commandLine.hasSwitch('test-window')) {
      try {
        tray = new Tray(
          nativeImage
            .createFromPath(path.join(__dirname, '../assets/logo.png'))
            .resize({ width: 20, height: 20 }),
        );
        tray.setToolTip('龙娘视察窗');
        tray.on('click', () => action('overview'));
        tray.setContextMenu(
          Menu.buildFromTemplate([
            { label: '打开视察窗', click: () => action('overview') },
            { label: '挂件设置', click: () => action('settings') },
            { label: '退出', click: () => app.quit() },
          ]),
        );
      } catch {
        /* Tray support is optional on Linux. */
      }
    }
    win.once('ready-to-show', () => {
      place();
      win.showInactive();
    });
    win.on('closed', () => app.quit());
    win.loadFile(path.join(__dirname, '../ui/index.html'), {
      query: { panel: process.argv.includes('--panel') ? '1' : '0' },
    });
  });
}
