import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BrowserWindow, ipcMain, clipboard, screen, shell, nativeImage } from 'electron';
import { PsBridge } from './notch/ps-bridge.js';
import { createMedia } from './notch/media.js';
import { createVolume } from './notch/volume.js';
import { createToggles } from './notch/toggles.js';
import { createBattery } from './notch/battery.js';
import { createNetwork } from './notch/network.js';
import { createClipboardHistory } from './notch/clipboard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
// Fixed at the capsule's max footprint (720px row + shadow margin, room for
// one popover below); the window never resizes on hover — morph is renderer-only.
const NOTCH_WIDTH = 780;
const NOTCH_HEIGHT = 500;

let notchWin = null;
let bridge = null;
let media = null;
let volume = null;
let toggles = null;
let battery = null;
let network = null;
let clipboardHistory = null;
let timers = [];
let deps = null;
let ipcReady = false;
let loggedBridgeFailure = false;

let state = null;
let shelfId = 1;
let alertId = 1;
let badge = 0;
let lowBatteryAlerted = false;

function freshState() {
  return {
    platform: process.platform,
    caps: {},
    reasons: {},
    bridgeDown: null,
    media: null,
    volume: null,
    battery: null,
    network: null,
    toggles: null,
    clipboard: [],
    shelf: [],
    alerts: [],
    badge: 0,
  };
}
state = freshState();

function send(channel, payload) {
  if (notchWin && !notchWin.isDestroyed() && !notchWin.webContents.isDestroyed()) {
    notchWin.webContents.send(channel, payload);
  }
}

function pushUpdate(patch) {
  Object.assign(state, patch);
  send('notch:update', patch);
}

function pushBadge(delta, alert) {
  badge = Math.max(0, badge + delta);
  state.badge = badge;
  if (alert) {
    state.alerts = [{ id: alertId++, text: alert, time: Date.now() }, ...state.alerts].slice(0, 5);
    send('notch:update', { alerts: state.alerts });
  }
  send('notch:badge', badge);
}

function notchBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.min(NOTCH_WIDTH, workArea.width);
  const height = Math.min(NOTCH_HEIGHT, workArea.height - 4);
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: workArea.y,
    width,
    height,
  };
}

export function repositionNotch() {
  if (notchWin && !notchWin.isDestroyed()) notchWin.setBounds(notchBounds());
}

function fromNotch(event) {
  return notchWin && !notchWin.isDestroyed() && event.sender.id === notchWin.webContents.id;
}

function stopServices() {
  for (const t of timers) clearInterval(t);
  timers = [];
  clipboardHistory?.stop();
  clipboardHistory = null;
  bridge?.stop();
  bridge = null;
  media = volume = toggles = battery = network = null;
}

async function refreshVolume() {
  if (!volume) return;
  const res = await volume.get();
  if (res.ok) pushUpdate({ volume: res.data });
}
async function refreshBattery() {
  if (!battery) return;
  const res = await battery.get();
  if (!res.ok) return;
  pushUpdate({ battery: res.data });
  const b = res.data;
  if (b.present && b.discharging && b.percent <= 20 && !lowBatteryAlerted) {
    lowBatteryAlerted = true;
    pushBadge(1, `Battery low: ${b.percent}%`);
  } else if (!b.present || b.charging || b.percent > 25) {
    lowBatteryAlerted = false;
  }
}
async function refreshNetwork() {
  if (!network) return;
  const res = await network.get();
  if (res.ok) pushUpdate({ network: res.data });
}
async function refreshToggles() {
  if (!toggles) return;
  const res = await toggles.getAll();
  if (res.ok) pushUpdate({ toggles: res.data });
}

function startServices() {
  clipboardHistory = createClipboardHistory(clipboard, (items, isNew) => {
    pushUpdate({ clipboard: items });
    if (isNew && !(notchWin && !notchWin.isDestroyed() && notchWin.isFocused())) pushBadge(1);
  });
  clipboardHistory.start();

  bridge = new PsBridge();
  media = createMedia(bridge);
  volume = createVolume(bridge);
  toggles = createToggles(bridge);
  battery = createBattery(bridge);
  network = createNetwork(bridge);

  bridge.onReady = (msg) => {
    pushUpdate({ caps: msg.caps, reasons: msg.reasons, bridgeDown: null });
    refreshVolume();
    refreshBattery();
    refreshNetwork();
    refreshToggles();
  };
  bridge.onMedia = ((prev) => (data) => {
    prev?.(data);
    pushUpdate({ media: data });
  })(bridge.onMedia);
  bridge.onDown = (reason) => {
    if (!loggedBridgeFailure) {
      loggedBridgeFailure = true;
      console.warn('[Notch] system bridge disabled (logged once):', reason);
    }
    pushUpdate({
      bridgeDown: reason,
      caps: { media: false, volume: false, radios: false, dnd: false, battery: false, network: false },
    });
  };

  try {
    bridge.start();
  } catch (err) {
    if (!loggedBridgeFailure) {
      loggedBridgeFailure = true;
      console.warn('[Notch] system bridge unavailable (logged once):', err.message);
    }
    pushUpdate({
      bridgeDown: err.message,
      caps: { media: false, volume: false, radios: false, dnd: false, battery: false, network: false },
    });
  }

  timers.push(setInterval(refreshVolume, 5000));
  timers.push(setInterval(refreshBattery, 30000));
  timers.push(setInterval(refreshNetwork, 15000));
  timers.push(setInterval(refreshToggles, 10000));
}

function dragIcon() {
  const candidates = [
    path.join(__dirname, '..', 'build', 'icon-256.png'),
    path.join(process.resourcesPath || '', 'build', 'icon-256.png'),
    path.join(__dirname, '..', 'assets', 'trayWin.png'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      const img = nativeImage.createFromPath(c);
      if (!img.isEmpty()) return img.resize({ width: 32, height: 32 });
    }
  }
  return nativeImage.createEmpty();
}

function registerIpc() {
  if (ipcReady) return;
  ipcReady = true;

  ipcMain.handle('notch:get-state', (e) => {
    if (!fromNotch(e)) throw new Error('Unauthorized');
    return state;
  });

  ipcMain.on('notch:pointer', (e, over) => {
    if (!fromNotch(e)) return;
    notchWin.setIgnoreMouseEvents(!over, { forward: true });
  });

  ipcMain.on('notch:expand', (e, on, focus) => {
    if (!fromNotch(e)) return;
    if (on) {
      if (badge > 0) {
        badge = 0;
        state.badge = 0;
        send('notch:badge', 0);
      }
      if (focus) {
        notchWin.setFocusable(true);
        notchWin.focus();
      }
    } else {
      notchWin.setFocusable(false);
      notchWin.setIgnoreMouseEvents(true, { forward: true });
    }
  });

  ipcMain.handle('notch:media-command', async (e, action, ticks) => {
    if (!fromNotch(e) || !media) return { ok: false, error: 'Unavailable' };
    const res = await media.action(action, ticks);
    return res;
  });

  ipcMain.handle('notch:volume-set', async (e, value) => {
    if (!fromNotch(e) || !volume) return { ok: false, error: 'Unavailable' };
    const res = await volume.set(value);
    if (res.ok) pushUpdate({ volume: res.data });
    return res;
  });

  ipcMain.handle('notch:volume-mute', async (e, on) => {
    if (!fromNotch(e) || !volume) return { ok: false, error: 'Unavailable' };
    const res = await volume.setMute(on);
    if (res.ok) pushUpdate({ volume: res.data });
    return res;
  });

  ipcMain.handle('notch:toggle-set', async (e, kind, on) => {
    if (!fromNotch(e) || !toggles) return { ok: false, error: 'Unavailable' };
    const res = await toggles.set(kind, on);
    await refreshToggles();
    return res;
  });

  ipcMain.handle('notch:clipboard-copy', (e, index) => {
    if (!fromNotch(e) || !clipboardHistory) return false;
    return clipboardHistory.copy(index);
  });

  ipcMain.on('notch:clipboard-clear', (e) => {
    if (!fromNotch(e)) return;
    clipboardHistory?.clear();
  });

  ipcMain.on('notch:shelf-add', (e, paths) => {
    if (!fromNotch(e) || !Array.isArray(paths)) return;
    const added = [];
    for (const p of paths.slice(0, 12)) {
      if (typeof p !== 'string' || p.length > 4096) continue;
      try {
        if (!fs.existsSync(p)) continue;
      } catch {
        continue;
      }
      if (state.shelf.some((i) => i.path === p)) continue;
      added.push({ id: shelfId++, name: path.basename(p), path: p, ext: path.extname(p).toLowerCase().replace('.', '') });
    }
    if (added.length) {
      pushUpdate({ shelf: [...state.shelf, ...added].slice(0, 12) });
    }
  });

  ipcMain.on('notch:shelf-remove', (e, id) => {
    if (!fromNotch(e)) return;
    pushUpdate({ shelf: state.shelf.filter((i) => i.id !== id) });
  });

  ipcMain.on('notch:shelf-drag', (e, id) => {
    if (!fromNotch(e)) return;
    const item = state.shelf.find((i) => i.id === id);
    if (!item || !fs.existsSync(item.path)) return;
    try {
      e.sender.startDrag({ file: item.path, icon: dragIcon() });
    } catch (err) {
      console.warn('[Notch] shelf drag failed:', err.message);
    }
  });

  ipcMain.on('notch:shelf-reveal', (e, id) => {
    if (!fromNotch(e)) return;
    const item = state.shelf.find((i) => i.id === id);
    if (item) shell.showItemInFolder(item.path);
  });

  ipcMain.on('notch:screenshot', (e) => {
    if (!fromNotch(e)) return;
    if (process.platform === 'win32') {
      shell.openExternal('ms-screenclip:').catch(() => {});
    }
  });

  ipcMain.on('notch:open-settings', (e) => {
    if (!fromNotch(e)) return;
    deps?.popUpTrayMenu();
  });
}

export function initNotch(options) {
  deps = options;
  registerIpc();
}

export function setNotchEnabled(on) {
  if (on) {
    if (notchWin && !notchWin.isDestroyed()) return;
    state = freshState();
    badge = 0;
    lowBatteryAlerted = false;

    notchWin = new BrowserWindow({
      ...notchBounds(),
      title: 'Pockito Notch',
      transparent: true,
      frame: false,
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      acceptFirstMouse: true,
      hiddenInMissionControl: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'notch-preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    notchWin.setAlwaysOnTop(true, 'floating');
    notchWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    notchWin.setIgnoreMouseEvents(true, { forward: true });
    notchWin.webContents.on('will-navigate', (e) => e.preventDefault());
    notchWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    notchWin.once('ready-to-show', () => {
      notchWin.showInactive();
      startServices();
      console.log('[Notch] panel ready');
    });
    notchWin.on('blur', () => send('notch:collapse'));
    notchWin.on('closed', () => {
      notchWin = null;
      stopServices();
    });

    if (DEV_URL) notchWin.loadURL(`${DEV_URL}/notch.html`);
    else notchWin.loadFile(path.join(__dirname, '..', 'dist', 'notch.html'));
  } else {
    if (!notchWin) {
      stopServices();
      return;
    }
    const w = notchWin;
    notchWin = null;
    stopServices();
    state = freshState();
    badge = 0;
    if (!w.isDestroyed()) w.destroy();
    console.log('[Notch] panel disabled, services stopped');
  }
}