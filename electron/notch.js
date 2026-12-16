import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BrowserWindow, ipcMain, clipboard, screen, shell, nativeImage, Notification } from 'electron';
import { PsBridge } from './notch/ps-bridge.js';
import { createMedia } from './notch/media.js';
import { createVolume } from './notch/volume.js';
import { createToggles } from './notch/toggles.js';
import { createBattery } from './notch/battery.js';
import { createNetwork } from './notch/network.js';
import { createBluetooth } from './notch/bluetooth.js';
import { createClipboardHistory } from './notch/clipboard.js';
import { notchColor } from '../src/shared/notchColors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
// Fixed at the capsule's max footprint (with horizontal shadow gutter and room
// for one popover below or beside); the window never resizes on hover.
const NOTCH_WIDTH = 900;
const NOTCH_HEIGHT = 600;
const PILL_EDGE_HALF = 90;
const HORIZ_CAP_HALF = 415;
const REFLOW_START_DIST = 435;
const REFLOW_END_DIST = 260;

let notchWin = null;
let bridge = null;
let media = null;
let volume = null;
let toggles = null;
let battery = null;
let network = null;
let bluetooth = null;
let clipboardHistory = null;
let timers = [];
let deps = null;
let ipcReady = false;
let loggedBridgeFailure = false;
let dragOrigin = null;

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
    bluetooth: null,
    toggles: null,
    clipboard: [],
    shelf: [],
    alerts: [],
    badge: 0,
    accent: null,
    layout: { localX: NOTCH_WIDTH / 2, mode: 'horizontal', edge: 'center' },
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

const clampWinX = (x, workArea) => {
  const minX = workArea.x;
  const maxX = Math.max(minX, workArea.x + workArea.width - NOTCH_WIDTH);
  return Math.min(maxX, Math.max(minX, x));
};

const clampPillX = (x, workArea) => {
  const minP = workArea.x + PILL_EDGE_HALF;
  const maxP = Math.max(minP, workArea.x + workArea.width - PILL_EDGE_HALF);
  return Math.min(maxP, Math.max(minP, x));
};

function computeNotchLayout(pillX, workArea) {
  const clampedPill = Math.round(clampPillX(pillX, workArea));
  const winX = Math.round(clampWinX(clampedPill - NOTCH_WIDTH / 2, workArea));
  const localX = Math.round(clampedPill - winX);
  const leftRoom = clampedPill - workArea.x;
  const rightRoom = (workArea.x + workArea.width) - clampedPill;
  const edgeDist = Math.min(leftRoom, rightRoom);
  const rawProgress = (REFLOW_START_DIST - edgeDist) / (REFLOW_START_DIST - REFLOW_END_DIST);
  const progress = Math.max(0, Math.min(1, Number(rawProgress.toFixed(3))));
  const mode = progress >= 0.82 ? 'vertical' : 'horizontal';
  const edge = progress > 0 ? (leftRoom <= rightRoom ? 'left' : 'right') : 'center';
  return {
    pillX: clampedPill,
    bounds: { x: winX, y: workArea.y, width: NOTCH_WIDTH, height: NOTCH_HEIGHT },
    layout: { localX, mode, edge, progress },
  };
}

function getNotchPlacement() {
  const pos = deps?.getNotchPosition?.();
  let display = screen.getPrimaryDisplay();
  if (pos && pos.displayId != null) {
    const match = screen.getAllDisplays().find((d) => d.id === pos.displayId);
    if (match) display = match;
  }
  const { workArea } = display;
  const rawPillX = pos && typeof pos.x === 'number'
    ? pos.x
    : workArea.x + workArea.width / 2;
  return { display, ...computeNotchLayout(rawPillX, workArea) };
}

export function repositionNotch() {
  if (notchWin && !notchWin.isDestroyed()) {
    const { bounds, layout } = getNotchPlacement();
    notchWin.setBounds(bounds);
    pushUpdate({ layout });
  }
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
  media = volume = toggles = battery = network = bluetooth = null;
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
async function refreshBluetooth() {
  if (!bluetooth) return;
  const res = await bluetooth.getState();
  if (res.ok) pushUpdate({ bluetooth: res.data });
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
  bluetooth = createBluetooth(bridge);

  bridge.onReady = (msg) => {
    pushUpdate({ caps: msg.caps, reasons: msg.reasons, bridgeDown: null });
    refreshVolume();
    refreshBattery();
    refreshNetwork();
    refreshBluetooth();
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
      caps: { media: false, volume: false, radios: false, dnd: false, battery: false, network: false, bluetooth: false },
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
      caps: { media: false, volume: false, radios: false, dnd: false, battery: false, network: false, bluetooth: false },
    });
  }

  timers.push(setInterval(refreshVolume, 5000));
  timers.push(setInterval(refreshBattery, 30000));
  timers.push(setInterval(refreshNetwork, 15000));
  timers.push(setInterval(refreshBluetooth, 15000));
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
    if (kind === 'wifi') await refreshNetwork();
    if (kind === 'bluetooth') await refreshBluetooth();
    return res;
  });

  ipcMain.handle('notch:wifi-scan', async (e) => {
    if (!fromNotch(e) || !network) return { ok: false, error: 'Unavailable' };
    const res = await network.scan();
    if (res.ok && res.data?.connectedSsid !== undefined) {
      await refreshNetwork();
    }
    return res;
  });

  ipcMain.handle('notch:wifi-connect', async (e, opts) => {
    if (!fromNotch(e) || !network) return { ok: false, error: 'Unavailable' };
    const res = await network.connect(opts);
    if (res.ok && res.data?.network) {
      pushUpdate({ network: res.data.network });
    } else {
      await refreshNetwork();
    }
    return res;
  });

  ipcMain.handle('notch:wifi-disconnect', async (e) => {
    if (!fromNotch(e) || !network) return { ok: false, error: 'Unavailable' };
    const res = await network.disconnect();
    if (res.ok && res.data) pushUpdate({ network: res.data });
    else await refreshNetwork();
    return res;
  });

  ipcMain.handle('notch:bt-list', async (e, scan) => {
    if (!fromNotch(e) || !bluetooth) return { ok: false, error: 'Unavailable' };
    const res = await bluetooth.list(!!scan);
    if (res.ok && res.data) {
      pushUpdate({
        bluetooth: {
          supported: res.data.supported,
          radioOn: res.data.radioOn,
          connectedNames: res.data.connectedNames || [],
          connectedName: res.data.connectedName || null,
          reason: res.data.reason || null,
        },
      });
    }
    return res;
  });

  ipcMain.handle('notch:bt-connect', async (e, device) => {
    if (!fromNotch(e) || !bluetooth) return { ok: false, error: 'Unavailable' };
    const res = await bluetooth.connect(device);
    const bt = res.data?.bluetooth;
    if (bt) {
      pushUpdate({
        bluetooth: {
          supported: bt.supported,
          radioOn: bt.radioOn,
          connectedNames: bt.connectedNames || [],
          connectedName: bt.connectedName || null,
          reason: bt.reason || null,
        },
      });
    } else {
      await refreshBluetooth();
    }
    return res;
  });

  ipcMain.handle('notch:bt-disconnect', async (e, device) => {
    if (!fromNotch(e) || !bluetooth) return { ok: false, error: 'Unavailable' };
    const res = await bluetooth.disconnect(device);
    const bt = res.data?.bluetooth;
    if (bt) {
      pushUpdate({
        bluetooth: {
          supported: bt.supported,
          radioOn: bt.radioOn,
          connectedNames: bt.connectedNames || [],
          connectedName: bt.connectedName || null,
          reason: bt.reason || null,
        },
      });
    } else {
      await refreshBluetooth();
    }
    return res;
  });

  ipcMain.handle('notch:battery-saver', async (e, on) => {
    if (!fromNotch(e) || !battery) return { ok: false, error: 'Unavailable' };
    const res = await battery.setSaver(!!on);
    if (res.ok && res.data) pushUpdate({ battery: res.data });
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

  ipcMain.on('notch:drag-start', (e) => {
    if (!fromNotch(e)) return;
    const b = notchWin.getBounds();
    const display = screen.getDisplayMatching(b);
    const curLocal = state.layout?.localX ?? NOTCH_WIDTH / 2;
    dragOrigin = {
      pillX: clampPillX(b.x + curLocal, display.workArea),
      workArea: display.workArea,
      displayId: display.id,
      lastPillX: clampPillX(b.x + curLocal, display.workArea),
    };
  });

  ipcMain.on('notch:drag-move', (e, totalDx) => {
    if (!fromNotch(e) || typeof totalDx !== 'number' || !Number.isFinite(totalDx)) return;
    if (!dragOrigin) {
      const b = notchWin.getBounds();
      const display = screen.getDisplayMatching(b);
      const curLocal = state.layout?.localX ?? NOTCH_WIDTH / 2;
      dragOrigin = {
        pillX: clampPillX(b.x + curLocal, display.workArea),
        workArea: display.workArea,
        displayId: display.id,
        lastPillX: clampPillX(b.x + curLocal, display.workArea),
      };
    }
    const { pillX, bounds, layout } = computeNotchLayout(dragOrigin.pillX + totalDx, dragOrigin.workArea);
    dragOrigin.lastPillX = pillX;
    const b = notchWin.getBounds();
    if (bounds.x !== b.x || bounds.y !== b.y || b.width !== NOTCH_WIDTH || b.height !== NOTCH_HEIGHT) {
      notchWin.setBounds(bounds);
    }
    send('notch:drag-layout', {
      localX: layout.localX,
      mode: layout.mode,
      edge: layout.edge,
      progress: layout.progress,
    });
  });

  ipcMain.on('notch:drag-end', (e) => {
    if (!fromNotch(e)) return;
    const origin = dragOrigin;
    dragOrigin = null;
    const b = notchWin.getBounds();
    const display = origin
      ? (screen.getAllDisplays().find((d) => d.id === origin.displayId) || screen.getDisplayMatching(b))
      : screen.getDisplayMatching(b);
    const rawPill = origin ? origin.lastPillX : (b.x + (state.layout?.localX ?? NOTCH_WIDTH / 2));
    const { pillX, bounds, layout } = computeNotchLayout(rawPill, display.workArea);
    if (bounds.x !== b.x || bounds.y !== b.y || b.width !== NOTCH_WIDTH || b.height !== NOTCH_HEIGHT) {
      notchWin.setBounds(bounds);
    }
    pushUpdate({ layout });
    deps?.setNotchPosition?.(pillX, display.id);
  });

  ipcMain.on('notch:timer-done', (e, label) => {
    if (!fromNotch(e)) return;
    const text = typeof label === 'string' && label.trim() ? label.trim() : 'Countdown finished';
    pushBadge(1, text);
    if (Notification.isSupported()) {
      try {
        new Notification({ title: 'Pockito Timer', body: text }).show();
      } catch {}
    }
  });

  ipcMain.on('notch:open-settings', (e) => {
    if (!fromNotch(e)) return;
    deps?.popUpTrayMenu();
  });

  ipcMain.on('notch:chat', (e) => {
    if (!fromNotch(e)) return;
    deps?.hideSettings?.();
    deps?.openNotchChat?.();
  });
}

export function initNotch(options) {
  deps = options;
  registerIpc();
}

export function setNotchColor(key) {
  pushUpdate({ accent: notchColor(key) });
}

export function setNotchEnabled(on) {
  if (on) {
    if (notchWin && !notchWin.isDestroyed()) return;
    state = freshState();
    state.accent = notchColor(deps?.getNotchColor?.());
    const placement = getNotchPlacement();
    state.layout = placement.layout;
    badge = 0;
    lowBatteryAlerted = false;

    notchWin = new BrowserWindow({
      ...placement.bounds,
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