import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, screen, shell } from 'electron';
import { DockBridge } from './dock-bridge.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// Bar geometry (CSS px). The window hugs the bar with a little top/side gutter so
// the drop-shadow is not clipped; width is auto-fit to content by the renderer.
const BAR_H = 52;
const GUTTER_X = 18;
const GUTTER_TOP = 16;
const BOTTOM_GAP = 10;

let dockWin = null;
let bridge = null;
let watchdog = null;
let batteryTimer = null;
let enabled = false;
let trayHidden = false;
let origTrayState = 2;
let loggedBridgeFailure = false;

// Icon + window bookkeeping, keyed by lowercase exe path.
const exeIcon = new Map();      // exe -> dataUrl
const pinIcon = new Map();       // iconPath -> dataUrl
let windows = [];                // last snapshot windows
let pins = [];                   // last pins list
let foregroundHwnd = 0;
let battery = null;
let notifCount = 0;
let contentWidth = 620;          // CSS px reported by renderer
let scale = 1;

const markerPath = () => path.join(app.getPath('userData'), 'dock-taskbar-hidden.json');
const feedPath = () => path.join(app.getPath('userData'), 'notch-feed.json');
let feedWatcher = null;

function send(channel, payload) {
  if (dockWin && !dockWin.isDestroyed() && !dockWin.webContents.isDestroyed()) {
    dockWin.webContents.send(channel, payload);
  }
}

function writeMarker() {
  try { fs.writeFileSync(markerPath(), JSON.stringify({ pid: process.pid, ts: Date.now() })); } catch {}
}
function clearMarker() {
  try { if (fs.existsSync(markerPath())) fs.unlinkSync(markerPath()); } catch {}
}

/* ---------- window geometry ---------- */

function physicalSize() {
  const s = scale || screen.getPrimaryDisplay().scaleFactor || 1;
  const wCss = Math.min(contentWidth + GUTTER_X * 2, Math.max(240, (screen.getPrimaryDisplay().workAreaSize.width / s) - 24));
  return { w: Math.round(wCss * s), h: Math.round((BAR_H + GUTTER_TOP) * s) };
}

function barBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  const { w, h } = physicalSize();
  const x = workArea.x + Math.round((workArea.width - w) / 2);
  const y = workArea.y + workArea.height - h + Math.round(GUTTER_TOP * (scale || 1)) - BOTTOM_GAP;
  return { x, y, width: w, height: h };
}

function applyBounds() {
  if (!dockWin || dockWin.isDestroyed()) return;
  const b = barBounds();
  const cur = dockWin.getBounds();
  if (cur.x !== b.x || cur.y !== b.y || cur.width !== b.width || cur.height !== b.height) {
    dockWin.setBounds(b);
  }
  send('dock:bounds', { x: b.x, y: b.y, scale: scale || screen.getPrimaryDisplay().scaleFactor });
}

/* ---------- taskbar hide / restore ---------- */

function stopWatchdog() {
  if (watchdog) { clearInterval(watchdog); watchdog = null; }
}

async function hideTaskbar() {
  if (!bridge) return;
  const res = await bridge.request('taskbar:hide', {}, 8000, 1, true);
  if (res.ok && res.data) {
    origTrayState = Number(res.data.orig) || 0;
    trayHidden = true;
    writeMarker();
    stopWatchdog();
    watchdog = setInterval(() => {
      if (bridge) bridge.request('taskbar:watch', {}, 5000, 0, true).catch(() => {});
    }, 400);
    // Taskbar is gone: the work area grew, so re-seat the dock flush to the bottom.
    applyBounds();
    console.log('[Dock] taskbar hidden, watchdog running');
  } else {
    console.warn('[Dock] could not hide taskbar:', res && res.error);
  }
}

async function restoreTaskbar(reason) {
  stopWatchdog();
  if (bridge && trayHidden) {
    try { await bridge.request('taskbar:restore', { orig: origTrayState }, 8000, 2, true); } catch {}
  }
  trayHidden = false;
  origTrayState = 2;
  clearMarker();
  console.log('[Dock] taskbar restored (' + (reason || 'normal') + ')');
}

// Runs on every launch, independent of dockEnabled: if a previous crash left the
// taskbar hidden, bring it back before anything else so the user is never stuck.
export async function recoverTaskbarIfNeeded() {
  if (process.platform !== 'win32') return;
  if (!fs.existsSync(markerPath())) return;
  let meta = null;
  try { meta = JSON.parse(fs.readFileSync(markerPath(), 'utf8')); } catch {}
  try {
    const b = new DockBridge();
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; try { b.stop(); } catch {} resolve(); } };
      b.onReady = async (msg) => {
        const caps = msg.caps || {};
        if (caps.dock) {
          try { await b.request('taskbar:restore', { orig: 2 }, 8000, 2, true); } catch {}
        }
        finish();
      };
      b.onDown = finish;
      setTimeout(finish, 20000);
      try { b.start(); } catch { finish(); }
    });
    console.log('[Dock] crash-recovery: taskbar restored from stale marker' + (meta && meta.pid ? ` (prev pid ${meta.pid})` : ''));
  } catch {}
  clearMarker();
}

/* ---------- notification badge (read-only reuse of the notch feed store) ---------- */

function readNotifCount() {
  let n = 0;
  try {
    if (fs.existsSync(feedPath())) {
      const items = JSON.parse(fs.readFileSync(feedPath(), 'utf8'));
      if (Array.isArray(items)) n = items.filter((i) => i && !i.read).length;
    }
  } catch {}
  if (n !== notifCount) {
    notifCount = n;
    push();
  }
}

function watchFeed() {
  try {
    const dir = path.dirname(feedPath());
    if (!fs.existsSync(dir)) return;
    feedWatcher = fs.watch(dir, (_ev, file) => {
      if (file && file.includes('notch-feed')) readNotifCount();
    });
  } catch {}
}

/* ---------- windows / pins / battery state ---------- */

function groupByExe(list) {
  const byExe = new Map();
  for (const w of list) {
    const key = (w.exe || ('pid:' + w.pid)).toLowerCase();
    if (!byExe.has(key)) byExe.set(key, []);
    byExe.get(key).push(w);
  }
  return byExe;
}

function mergedWindows() {
  const byExe = groupByExe(windows);
  const apps = [];
  for (const [key, wins] of byExe) {
    const first = wins[0];
    const fg = wins.some((w) => w.fg);
    const anyShown = wins.some((w) => !w.min);
    const iconKey = (first.exe || '').toLowerCase();
    apps.push({
      key,
      pid: first.pid,
      exe: first.exe || null,
      title: first.title,
      hwnd: (wins.find((w) => w.fg) || wins.find((w) => !w.min) || wins[0]).hwnd,
      minimized: wins.every((w) => w.min),
      fg,
      running: true,
      count: wins.length,
      icon: iconKey ? exeIcon.get(iconKey) || null : null,
    });
  }
  return apps;
}

function mergedPins() {
  const runningExes = new Set(windows.map((w) => (w.exe || '').toLowerCase()).filter(Boolean));
  return pins.map((p) => {
    const targetExe = (p.target || '').toLowerCase();
    const running = targetExe ? runningExes.has(targetExe) : false;
    return { ...p, running, icon: pinIcon.get(p.iconPath) || null };
  });
}

function push() {
  send('dock:update', {
    platform: process.platform,
    windows: mergedWindows(),
    pins: mergedPins(),
    foreground: foregroundHwnd,
    badge: notifCount,
    battery,
  });
}

async function requestPinIcons(list) {
  for (const p of list) {
    const key = p.iconPath || p.target || p.launch;
    if (!key || pinIcon.has(key)) continue;
    pinIcon.set(key, null); // placeholder to avoid duplicate in-flight fetches
    try {
      const res = await bridge.request('icon:get', { path: key }, 8000, 0);
      if (res.ok && res.data && res.data.url) pinIcon.set(key, res.data.url);
      else pinIcon.delete(key);
    } catch { pinIcon.delete(key); }
  }
  push();
}

function ingestWindows(data) {
  if (!data || !Array.isArray(data.windows)) return;
  windows = data.windows;
  foregroundHwnd = Number(data.foreground) || 0;
  for (const w of windows) {
    if (w.icon && w.exe) exeIcon.set(w.exe.toLowerCase(), w.icon);
  }
  push();
}

function ingestPins(data) {
  if (!data || !Array.isArray(data.pins)) return;
  pins = data.pins;
  requestPinIcons(pins);
}

/* ---------- services ---------- */

function startBridge() {
  bridge = new DockBridge();
  bridge.onReady = (msg) => {
    loggedBridgeFailure = false;
    const caps = (msg && msg.caps) || {};
    send('dock:ready', { caps, platform: process.platform });
    if (caps.dock) {
      bridge.request('hooks:start', {}, 5000, 0, true).catch(() => {});
      bridge.request('battery:get', {}, 6000, 0).then((res) => {
        if (res.ok) { battery = res.data; push(); }
      }).catch(() => {});
    }
    readNotifCount();
    // Prime pins once immediately, then rely on pins push + file watcher.
    bridge.request('pins:list', {}, 12000, 0).then((res) => { if (res.ok) ingestPins(res.data); }).catch(() => {});
  };
  bridge.onEvent = (name, data) => {
    if (name === 'windows') ingestWindows(data);
    else if (name === 'pins') ingestPins(data);
    else if (name === 'shell') { /* live window create/destroy/activated already dirtied a snapshot */ }
  };
  bridge.onDown = (reason) => {
    if (!loggedBridgeFailure) {
      loggedBridgeFailure = true;
      console.warn('[Dock] bridge disabled (logged once):', reason);
    }
    send('dock:down', { reason });
  };
  try {
    bridge.start();
  } catch (err) {
    loggedBridgeFailure = true;
    console.warn('[Dock] bridge unavailable (logged once):', err.message);
    send('dock:down', { reason: err.message });
  }
}

function stopServices() {
  stopWatchdog();
  if (batteryTimer) { clearInterval(batteryTimer); batteryTimer = null; }
  if (feedWatcher) { try { feedWatcher.close(); } catch {} feedWatcher = null; }
  if (bridge) { bridge.stop(); bridge = null; }
}

/* ---------- IPC ---------- */

let ipcReady = false;
function registerIpc() {
  if (ipcReady) return;
  ipcReady = true;

  const fromDock = (event) => dockWin && !dockWin.isDestroyed() && event.sender.id === dockWin.webContents.id;

  ipcMain.handle('dock:get-state', (e) => {
    if (!fromDock(e)) throw new Error('Unauthorized');
    return {
      platform: process.platform,
      windows: mergedWindows(),
      pins: mergedPins(),
      foreground: foregroundHwnd,
      badge: notifCount,
      battery,
    };
  });

  ipcMain.on('dock:resize', (e, width, dpr) => {
    if (!fromDock(e)) return;
    const w = Math.max(240, Math.min(2600, Number(width) || contentWidth));
    const s = Number(dpr) || screen.getPrimaryDisplay().scaleFactor || 1;
    if (w !== contentWidth || Math.abs(s - scale) > 0.001) {
      contentWidth = w;
      scale = s;
      applyBounds();
    }
  });

  // Minimize/restore rectangles for the native genie (physical screen px).
  ipcMain.on('dock:rects', (e, rects) => {
    if (!fromDock(e) || !bridge) return;
    if (!Array.isArray(rects)) return;
    const bounds = dockWin.getBounds();
    const s = scale || screen.getPrimaryDisplay().scaleFactor || 1;
    const out = [];
    for (const r of rects) {
      const pid = Number(r.pid);
      if (!Number.isFinite(pid) || pid <= 0) continue;
      out.push({
        pid,
        x: Math.round(bounds.x + Number(r.left || 0) * s),
        y: Math.round(bounds.y + Number(r.top || 0) * s),
        w: Math.round(Number(r.width || 40) * s),
        h: Math.round(Number(r.height || 40) * s),
      });
    }
    bridge.request('hooks:rects', { rects: out }, 5000, 0, true).catch(() => {});
  });

  ipcMain.handle('dock:click-app', async (e, app) => {
    if (!fromDock(e) || !bridge || !app) return { ok: false, error: 'Unavailable' };
    // Exact rule: not running -> launch; one window foreground & not minimized ->
    // minimize; one window not foreground/minimized -> restore+activate;
    // multiple windows -> activate the most recent (no chooser).
    const key = String(app.key || '').toLowerCase();
    const wins = windows.filter((w) => ((w.exe || ('pid:' + w.pid)).toLowerCase()) === key);
    if (!wins.length) {
      const target = app.target || app.launch || app.exe;
      if (!target) return { ok: false, error: 'Nothing to launch' };
      return bridge.request('app:launch', { path: target }, 12000, 0);
    }
    if (wins.length === 1) {
      const w = wins[0];
      if (w.fg && !w.min) return bridge.request('win:minimize', { hwnd: w.hwnd }, 6000, 0);
      return bridge.request('win:activate', { hwnd: w.hwnd }, 6000, 0);
    }
    const recent = wins.find((w) => w.fg) || wins.find((w) => !w.min) || wins[0];
    return bridge.request('win:activate', { hwnd: recent.hwnd }, 6000, 0);
  });

  ipcMain.handle('dock:start', async (e) => {
    if (!fromDock(e) || !bridge) return { ok: false, error: 'Unavailable' };
    return bridge.request('start:toggle', {}, 6000, 0);
  });

  // Notification icon -> real Windows Action Center (Win+A toggles open/closed).
  ipcMain.handle('dock:notifications', async (e) => {
    if (!fromDock(e) || !bridge) return { ok: false, error: 'Unavailable' };
    return bridge.request('notif:panel', {}, 6000, 0);
  });

  let searchOpen = false;
  ipcMain.handle('dock:search', async (e, anchor) => {
    if (!fromDock(e) || !bridge) return { ok: false, error: 'Unavailable' };
    if (searchOpen) {
      await bridge.request('flyout:close', {}, 4000, 0).catch(() => {});
      searchOpen = false;
      return { ok: true, toggled: 'closed' };
    }
    const res = await bridge.request('search:open', {}, 6000, 0);
    searchOpen = true;
    // Best-effort anchor of the flyout just above the dock; native Win11 flyouts
    // often ignore this, so it is opportunistic, not guaranteed.
    if (anchor && Number.isFinite(anchor.x)) {
      setTimeout(() => { bridge?.request('flyout:anchor', anchor, 3000, 0).catch(() => {}); }, 220);
    }
    return res;
  });

  ipcMain.on('dock:open-external', (e, url) => {
    if (!fromDock(e) || typeof url !== 'string' || !/^https:\/\//.test(url)) return;
    shell.openExternal(url).catch(() => {});
  });
}

/* ---------- lifecycle ---------- */

function createWindow() {
  const bounds = barBounds();
  dockWin = new BrowserWindow({
    ...bounds,
    title: 'Pockito Dock',
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: true,
    skipTaskbar: true,
    alwaysOnTop: true,
    acceptFirstMouse: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'dock-preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  dockWin.setAlwaysOnTop(true, 'screen-saver');
  dockWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  scale = screen.getPrimaryDisplay().scaleFactor || 1;
  dockWin.webContents.on('did-finish-load', () => {
    applyBounds();
    push();
  });
  dockWin.webContents.on('will-navigate', (e) => e.preventDefault());
  dockWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  dockWin.on('closed', () => {
    dockWin = null;
    stopServices();
  });
  if (DEV_URL) dockWin.loadURL(`${DEV_URL}/src/dock/dock.html`);
  else dockWin.loadFile(path.join(__dirname, '..', '..', 'dist', 'src', 'dock', 'dock.html'));
  dockWin.once('ready-to-show', () => {
    if (dockWin && !dockWin.isDestroyed()) dockWin.showInactive();
  });
}

export function setDockEnabled(on) {
  if (process.platform !== 'win32') {
    enabled = false;
    return;
  }
  if (on === enabled && (on ? dockWin && !dockWin.isDestroyed() : !dockWin)) return;
  enabled = !!on;
  if (enabled) {
    contentWidth = 620;
    startBridge();
    hideTaskbar();
    watchFeed();
    createWindow();
    batteryTimer = setInterval(() => {
      bridge?.request('battery:get', {}, 6000, 0).then((res) => { if (res.ok) { battery = res.data; push(); } }).catch(() => {});
    }, 45000);
    console.log('[Dock] enabled');
  } else {
    clearMarker();
    const restore = restoreTaskbar('disabled');
    if (dockWin && !dockWin.isDestroyed()) dockWin.destroy();
    dockWin = null;
    stopServices();
    Promise.resolve(restore);
    console.log('[Dock] disabled');
  }
}

export function repositionDock() {
  applyBounds();
}

// True when the dock is running or the taskbar is currently hidden, so main can
// decide whether it must wait for a clean restore before quitting.
export function isDockActive() {
  return enabled || trayHidden || !!(dockWin && !dockWin.isDestroyed());
}

// Called from main before-quit: restore the taskbar cleanly and stop the watchdog
// BEFORE the window goes away, so there is no flash or leftover hidden taskbar.
export async function shutdownDock() {
  if (!enabled && !trayHidden) { clearMarker(); return; }
  await restoreTaskbar('shutdown');
  stopServices();
  enabled = false;
}

export function initDock() {
  registerIpc();
  screen.on('display-metrics-changed', () => { if (dockWin) applyBounds(); });
}
