const { contextBridge, ipcRenderer, webUtils } = require('electron');

const subscribe = (channel) => (fn) => {
  if (typeof fn !== 'function') return () => {};
  const listener = (_e, data) => fn(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('notchHost', {
  getState: () => ipcRenderer.invoke('notch:get-state'),
  setPointerOver: (over) => ipcRenderer.send('notch:pointer', over),
  setExpanded: (on, focus) => ipcRenderer.send('notch:expand', on, focus),
  mediaCommand: (action, ticks) => ipcRenderer.invoke('notch:media-command', action, ticks),
  setVolume: (value) => ipcRenderer.invoke('notch:volume-set', value),
  setMute: (on) => ipcRenderer.invoke('notch:volume-mute', on),
  setToggle: (kind, on) => ipcRenderer.invoke('notch:toggle-set', kind, on),
  wifiScan: () => ipcRenderer.invoke('notch:wifi-scan'),
  wifiConnect: (opts) => ipcRenderer.invoke('notch:wifi-connect', opts),
  wifiDisconnect: () => ipcRenderer.invoke('notch:wifi-disconnect'),
  btList: (scan) => ipcRenderer.invoke('notch:bt-list', scan),
  btConnect: (device) => ipcRenderer.invoke('notch:bt-connect', device),
  btDisconnect: (device) => ipcRenderer.invoke('notch:bt-disconnect', device),
  setBatterySaver: (on) => ipcRenderer.invoke('notch:battery-saver', on),
  copyClipboard: (index) => ipcRenderer.invoke('notch:clipboard-copy', index),
  clearClipboard: () => ipcRenderer.send('notch:clipboard-clear'),
  addShelfFiles: (paths) => ipcRenderer.send('notch:shelf-add', paths),
  removeShelf: (id) => ipcRenderer.send('notch:shelf-remove', id),
  dragShelf: (id) => ipcRenderer.send('notch:shelf-drag', id),
  revealShelf: (id) => ipcRenderer.send('notch:shelf-reveal', id),
  screenshot: () => ipcRenderer.send('notch:screenshot'),
  openSettings: () => ipcRenderer.send('notch:open-settings'),
  openChat: () => ipcRenderer.send('notch:chat'),
  timerDone: (label) => ipcRenderer.send('notch:timer-done', label),
  dragStart: () => ipcRenderer.send('notch:drag-start'),
  dragMove: (totalDx) => ipcRenderer.send('notch:drag-move', totalDx),
  dragEnd: () => ipcRenderer.send('notch:drag-end'),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  onUpdate: subscribe('notch:update'),
  onBadge: subscribe('notch:badge'),
  onCollapse: subscribe('notch:collapse'),
  onDragLayout: subscribe('notch:drag-layout'),
});