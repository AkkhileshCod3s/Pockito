const { contextBridge, ipcRenderer } = require('electron');

const subscribe = (channel) => (fn) => {
  if (typeof fn !== 'function') return () => {};
  const listener = (_e, data) => fn(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('dockHost', {
  getState: () => ipcRenderer.invoke('dock:get-state'),
  reportResize: (width, dpr) => ipcRenderer.send('dock:resize', width, dpr),
  reportRects: (rects) => ipcRenderer.send('dock:rects', rects),
  clickApp: (app) => ipcRenderer.invoke('dock:click-app', app),
  startMenu: () => ipcRenderer.invoke('dock:start'),
  notifications: () => ipcRenderer.invoke('dock:notifications'),
  search: (anchor) => ipcRenderer.invoke('dock:search', anchor),
  openExternal: (url) => ipcRenderer.send('dock:open-external', url),
  onUpdate: subscribe('dock:update'),
  onReady: subscribe('dock:ready'),
  onDown: subscribe('dock:down'),
  onBounds: subscribe('dock:bounds'),
});
