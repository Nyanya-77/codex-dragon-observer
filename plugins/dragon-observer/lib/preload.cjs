const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dragon', {
  poll: (force) => ipcRenderer.invoke('sessions', force),
  layout: (l) => ipcRenderer.send('layout', l),
  drag: (stage) => ipcRenderer.send('drag', stage),
  autostart: (value) => ipcRenderer.send('autostart', value),
  quit: () => ipcRenderer.send('quit'),
  onAction: (fn) => ipcRenderer.on('action', (_, v) => fn(v)),
  onCorner: (fn) => ipcRenderer.on('corner', (_, v) => fn(v)),
});
