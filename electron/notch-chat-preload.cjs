const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('notchChatHost', {
  getState: () => ipcRenderer.invoke('notchchat:get-state'),
  send: (data) => ipcRenderer.invoke('notchchat:send', data),
  pickFile: () => ipcRenderer.invoke('notchchat:pick-file'),
  deleteAttachment: (id) => ipcRenderer.send('notchchat:delete-attachment', id),
  clearHistory: () => ipcRenderer.send('notchchat:clear'),
  openSetup: () => ipcRenderer.send('notchchat:open-setup'),
  openExternal: (url) => ipcRenderer.invoke('system:open-external', url),
  close: () => ipcRenderer.send('notchchat:close'),
  onState: (fn) => {
    if (typeof fn !== 'function') return () => {};
    const listener = (_e, data) => fn(data);
    ipcRenderer.on('notchchat:state', listener);
    return () => ipcRenderer.removeListener('notchchat:state', listener);
  },
});
