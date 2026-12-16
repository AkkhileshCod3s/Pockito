const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsHost', {
  getState: () => ipcRenderer.invoke('settingsui:get-state'),
  set: (patch) => ipcRenderer.invoke('settingsui:set', patch),
  saveName: (mob, name) => ipcRenderer.invoke('settingsui:save-name', mob, name),
  deleteKey: () => ipcRenderer.invoke('settingsui:delete-key'),
  openSetup: () => ipcRenderer.send('settingsui:open-setup'),
  openChat: () => ipcRenderer.send('settingsui:open-chat'),
  checkUpdates: () => ipcRenderer.send('settingsui:check-updates'),
  openReleases: () => ipcRenderer.send('settingsui:open-releases'),
  installUpdate: () => ipcRenderer.send('settingsui:install-update'),
  close: () => ipcRenderer.send('settingsui:close'),
  onState: (fn) => {
    if (typeof fn !== 'function') return () => {};
    const listener = (_e, data) => fn(data);
    ipcRenderer.on('settingsui:state', listener);
    return () => ipcRenderer.removeListener('settingsui:state', listener);
  },
});