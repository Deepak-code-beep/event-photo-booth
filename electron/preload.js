const { contextBridge, ipcRenderer } = require('electron');

// Context isolation stays on: the page gets a tiny, explicit surface and never
// touches Node APIs directly.
contextBridge.exposeInMainWorld('booth', {
  isKiosk: true,
  exitKiosk: () => ipcRenderer.invoke('booth:exit'),
  reload: () => ipcRenderer.invoke('booth:reload')
});
