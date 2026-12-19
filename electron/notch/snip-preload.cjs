const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('snipHost', {
  getImage: () => ipcRenderer.invoke('notch-snip:image'),
  confirm: (rect) => ipcRenderer.send('notch-snip:confirm', rect),
  cancel: () => ipcRenderer.send('notch-snip:cancel'),
});