import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BrowserWindow, ipcMain, clipboard, screen, shell, nativeImage, Notification, globalShortcut, dialog } from 'electron';
import { PsBridge } from './notch/ps-bridge.js';
import { createMedia, normalizeMedia } from './notch/media.js';
import { createVolume } from './notch/volume.js';
import { createToggles } from './notch/toggles.js';
import { createBattery } from './notch/battery.js';
import { createNetwork } from './notch/network.js';
import { createBluetooth } from './notch/bluetooth.js';
import { createClipboardHistory } from './notch/clipboard.js';
import { createFeed } from './notch/feed.js';
import { createNotes } from './notch/notes.js';
import { createReminders } from './notch/reminders.js';
import { createSearch } from './notch/search.js';
import { createWeather } from './notch/weather.js';
import { createTools } from './notch/tools.js';
import { createSysmon } from './notch/sysmon.js';
import { createScreenTime } from './notch/screentime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// The window is sized to exactly the visible card plus a transparent shadow
// gutter (M). Nothing is painted outside the card, so there is no dark halo.
const M = 26;
const PANEL_H_W = 640;
const PANEL_H_H = 400;
// Fixed window sized to the expanded panel bounding box so hover events never
// miss and the notch always sits centered at the top of the primary display.
const WIN_W = PANEL_H_W + M * 2;
const WIN_H = PANEL_H_H + M;

let notchWin = null;
let bridge = null;
let media = null;
let volume = null;
let toggles = null;
let quickVisible = false;
let toggleRevision = 0;
let battery = null;
let network = null;
let bluetooth = null;
let clipboardHistory = null;
let feed = null;
let notes = null;
let reminders = null;
let search = null;
let weather = null;
let tools = null;
let sysmon = null;
let screenTime = null;
let timers = [];
let deps = null;
let ipcReady = false;
let loggedBridgeFailure = false;
let hotkeyOk = false;
let focusSettingsPending = false;
let notchReady = false;

let state = null;
let shelfId = 1;
let lowBatteryAlerted = false;

function freshState() {
  return {
    platform: process.platform,
    caps: {},
    reasons: {},
    errors: {},
    bridgeDown: null,
    media: null,
    volume: null,
    battery: null,
    network: null,
    bluetooth: null,
    toggles: null,
    clipboard: [],
    shelf: [],
    notifications: [],
    badge: 0,
    hotkeyOk: false,
    accent: deps?.settingsUiState?.()?.settings?.notchAccent || '#4da3ff',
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

function notify(title, body, app = 'Pockito') {
  feed?.add(title, body, app);
  if (Notification.isSupported()) {
    try { new Notification({ title, body }).show(); } catch {}
  }
}

function centeredBounds(display = screen.getPrimaryDisplay()) {
  const { workArea } = display;
  const winW = Math.min(WIN_W, workArea.width);
  const winH = Math.min(WIN_H, workArea.height);
  const winX = Math.round(workArea.x + (workArea.width - winW) / 2);
  return { x: winX, y: workArea.y, width: winW, height: winH };
}

function applyCenteredBounds() {
  if (!notchWin || notchWin.isDestroyed()) return;
  const bounds = centeredBounds();
  const b = notchWin.getBounds();
  if (b.x !== bounds.x || b.y !== bounds.y || b.width !== bounds.width || b.height !== bounds.height) {
    notchWin.setBounds(bounds);
  }
}

export function repositionNotch() {
  applyCenteredBounds();
}

function fromNotch(event) {
  return notchWin && !notchWin.isDestroyed() && event.sender.id === notchWin.webContents.id;
}

function stopServices() {
  for (const t of timers) clearInterval(t);
  timers = [];
  sysmon?.stop();
  screenTime?.stop();
  reminders?.stop();
  clipboardHistory?.stop();
  clipboardHistory = null;
  quickVisible = false;
  toggleRevision++;
  toggles?.stop();
  bluetooth?.stop();
  bridge?.stop();
  bridge = null;
  media = volume = toggles = battery = network = bluetooth = null;
  feed = notes = reminders = search = weather = tools = sysmon = screenTime = null;
}

const refreshing = new Set();

function setFeatureError(key, errMsg) {
  const prev = state.errors?.[key] || null;
  const next = errMsg || null;
  if (prev === next) return;
  const errors = { ...(state.errors || {}) };
  if (next) errors[key] = next;
  else delete errors[key];
  pushUpdate({ errors });
}

const lastJson = new Map();

function pushIfChanged(key, value) {
  let sig;
  try { sig = JSON.stringify(value); } catch { sig = null; }
  if (sig != null && lastJson.get(key) === sig) return;
  if (sig != null) lastJson.set(key, sig);
  pushUpdate({ [key]: value });
}

async function refreshVolume() {
  if (!volume || !bridge?.ready || refreshing.has('volume')) return;
  refreshing.add('volume');
  try {
    const res = await volume.get();
    if (res.ok) {
      setFeatureError('volume', null);
      pushIfChanged('volume', res.data);
    } else {
      setFeatureError('volume', res.error || 'unavailable');
    }
  } finally {
    refreshing.delete('volume');
  }
}
async function refreshBattery() {
  if (!battery || !bridge?.ready || refreshing.has('battery')) return;
  refreshing.add('battery');
  try {
    const res = await battery.get();
    if (!res.ok) {
      setFeatureError('battery', res.error || 'unavailable');
      return;
    }
    setFeatureError('battery', null);
    pushIfChanged('battery', res.data);
    const b = res.data;
    if (b.present && b.discharging && b.percent <= 20 && !lowBatteryAlerted) {
      lowBatteryAlerted = true;
      feed?.add('Battery low', `${b.percent}% remaining — plug in soon`, 'Battery');
    } else if (!b.present || b.charging || b.percent > 25) {
      lowBatteryAlerted = false;
    }
  } finally {
    refreshing.delete('battery');
  }
}
async function refreshNetwork() {
  if (!network || !bridge?.ready || refreshing.has('network')) return;
  refreshing.add('network');
  try {
    const revision = toggleRevision;
    const res = await network.get();
    if (revision !== toggleRevision && !state.toggles?.wifi?.on) return;
    if (res.ok) {
      setFeatureError('network', null);
      pushIfChanged('network', res.data);
    } else {
      setFeatureError('network', res.error || 'unavailable');
    }
  } finally {
    refreshing.delete('network');
  }
}
async function refreshBluetooth() {
  if (!bluetooth || !bridge?.ready || refreshing.has('bluetooth')) return;
  refreshing.add('bluetooth');
  try {
    const revision = toggleRevision;
    const res = await bluetooth.getState();
    if (revision !== toggleRevision && !state.toggles?.bluetooth?.on) return;
    if (res.ok) {
      setFeatureError('bluetooth', null);
      pushIfChanged('bluetooth', res.data);
    } else {
      setFeatureError('bluetooth', res.error || 'unavailable');
    }
  } finally {
    refreshing.delete('bluetooth');
  }
}
async function refreshToggles() {
  if (!toggles || (!quickVisible && !bridge?.ready) || refreshing.has('toggles')) return;
  refreshing.add('toggles');
  try {
    const revision = toggleRevision;
    const res = await toggles.getAll();
    if (revision !== toggleRevision) return;
    if (res.ok) {
      setFeatureError('toggles', null);
      pushIfChanged('toggles', res.data);
    } else {
      setFeatureError('toggles', res.error || 'unavailable');
    }
  } finally {
    refreshing.delete('toggles');
  }
}

function startServices() {
  feed = createFeed(
    (items, unread) => pushUpdate({ notifications: items, badge: unread }),
    (entry) => send('notch:banner', entry)
  );
  notes = createNotes();
  reminders = createReminders((r) => notify('Reminder', r.label, 'Calendar'));
  reminders.start();
  search = createSearch();
  search.warm();
  weather = createWeather();
  tools = createTools();
  sysmon = createSysmon((data) => send('notch:sysmon', data));

  bridge = new PsBridge();
  media = createMedia(bridge);
  volume = createVolume(bridge);
  toggles = createToggles(bridge);
  battery = createBattery(bridge);
  network = createNetwork(bridge);
  bluetooth = createBluetooth(bridge);

  clipboardHistory = createClipboardHistory(clipboard, bridge, (items) => {
    // The original image stays in the main process for copy and drag.
    const previews = items.map((item) => {
      if (!item.thumbUrl) return item;
      const preview = { ...item };
      delete preview.dataUrl;
      return preview;
    });
    pushUpdate({ clipboard: previews });
  });
  clipboardHistory.start();

  screenTime = createScreenTime(bridge);
  screenTime.start();

  bridge.onReady = (msg) => {
    loggedBridgeFailure = false;
    pushUpdate({ caps: msg.caps, reasons: msg.reasons, bridgeDown: null, errors: {} });
    refreshVolume();
    refreshBattery();
    refreshToggles();
    if (quickVisible) {
      refreshNetwork();
      refreshBluetooth();
    }
  };
  bridge.onMedia = ((prev) => (rawData) => {
    const data = normalizeMedia(rawData);
    prev?.(data);
    const sameTrack = data.session && state.media?.session &&
      state.media.title === data.title && state.media.artist === data.artist;
    const keepThumb = sameTrack && data.thumb == null && state.media.thumb;
    const signature = JSON.stringify({ ...data, thumb: undefined });
    if (lastJson.get('media') === signature && (keepThumb || data.thumb === state.media?.thumb)) return;
    lastJson.set('media', signature);
    if (keepThumb) {
      state.media = { ...data, thumb: state.media.thumb };
      send('notch:update', { media: { ...data, keepThumb: true } });
    } else {
      pushUpdate({ media: data });
    }
  })(bridge.onMedia);
  bridge.onDown = (reason) => {
    if (!loggedBridgeFailure) {
      loggedBridgeFailure = true;
      console.warn('[Notch] system bridge disabled (logged once):', reason);
    }
    pushUpdate({
      bridgeDown: reason,
      caps: { media: false, volume: false, radios: false, dnd: false, battery: false, network: false, bluetooth: false, shell: false },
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
      caps: { media: false, volume: false, radios: false, dnd: false, battery: false, network: false, bluetooth: false, shell: false },
    });
  }

  timers.push(setInterval(refreshVolume, 10000));
  timers.push(setInterval(refreshBattery, 45000));
  timers.push(setInterval(() => { if (quickVisible) refreshNetwork(); }, 30000));
  timers.push(setInterval(() => { if (quickVisible) refreshBluetooth(); }, 30000));
  timers.push(setInterval(() => { if (quickVisible) refreshToggles(); }, 20000));

  feed.emit();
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

function uniqueDest(destDir, name) {
  let dest = path.join(destDir, name);
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  let n = 1;
  while (fs.existsSync(dest)) dest = path.join(destDir, `${base} (${n++})${ext}`);
  return dest;
}

async function shelfTransfer(mode, ids) {
  const items = state.shelf.filter((i) => ids.includes(i.id) && fs.existsSync(i.path));
  if (!items.length) return { ok: false, error: 'Nothing on the shelf to transfer' };
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: mode === 'copy' ? 'Copy shelf files to…' : 'Move shelf files to…',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (canceled || !filePaths[0]) return { ok: false, error: 'cancelled' };
  const destDir = filePaths[0];
  let done = 0;
  const errors = [];
  const movedIds = [];
  for (const item of items) {
    try {
      const dest = uniqueDest(destDir, item.name);
      if (mode === 'copy') await fs.promises.copyFile(item.path, dest, fs.constants.COPYFILE_EXCL);
      else fs.renameSync(item.path, dest);
      done++;
      movedIds.push(item.id);
    } catch (err) {
      errors.push(`${item.name}: ${err.message}`);
    }
  }
  if (mode === 'move' && movedIds.length) {
    pushUpdate({ shelf: state.shelf.filter((i) => !movedIds.includes(i.id)) });
  }
  if (errors.length) return { ok: false, error: `${done} transferred, ${errors.length} failed — ${errors[0]}` };
  return { ok: true, data: { done, destDir } };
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
    if (over) notchWin.setIgnoreMouseEvents(false);
    else notchWin.setIgnoreMouseEvents(true, { forward: true });
  });

  ipcMain.on('notch:expand', (e, on, focus) => {
    if (!fromNotch(e)) return;
    if (on) {
      if (focus) {
        notchWin.setFocusable(true);
        notchWin.focus();
      }
      notchWin.setIgnoreMouseEvents(false);
    } else {
      notchWin.setFocusable(false);
      notchWin.setIgnoreMouseEvents(true, { forward: true });
    }
    applyCenteredBounds();
  });

  ipcMain.handle('notch:media-command', async (e, action, ticks) => {
    if (!fromNotch(e) || !media) return { ok: false, error: 'Unavailable' };
    return media.action(action, ticks);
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

  ipcMain.on('notch:quick-visible', (e, visible) => {
    if (!fromNotch(e) || quickVisible === !!visible) return;
    quickVisible = !!visible;
    toggles?.setVisible(quickVisible);
    if (quickVisible) {
      refreshToggles();
      refreshNetwork();
      refreshBluetooth();
    }
  });

  ipcMain.handle('notch:toggle-set', async (e, kind, on) => {
    if (!fromNotch(e) || !toggles) return { ok: false, error: 'Unavailable' };
    const service = toggles;
    const res = await service.set(kind, on);
    if (service !== toggles) return { ok: false, error: 'Panel closed' };
    toggleRevision++;
    if (res.ok && res.data && ['wifi', 'bluetooth', 'dnd'].includes(kind)) {
      const nextToggles = { ...(state.toggles || {}), [kind]: res.data };
      pushIfChanged('toggles', nextToggles);
      // Run slow network/device state refresh asynchronously after returning so the
      // toggle itself feels immediate and is never blocked by a scan.
      if (kind !== 'dnd') {
        if (!on && kind === 'wifi') pushIfChanged('network', { ...state.network, ssid: null, signal: null });
        if (!on && kind === 'bluetooth') pushIfChanged('bluetooth', { ...state.bluetooth, connectedNames: [], connectedName: null, radioOn: false });
        setTimeout(() => {
          if (quickVisible && toggles === service) {
            if (kind === 'wifi') refreshNetwork();
            else refreshBluetooth();
          }
        }, 600);
      }
    } else if (!res.ok) {
      setTimeout(() => { if (service === toggles) refreshToggles(); }, 500);
    }
    return res;
  });

  ipcMain.handle('notch:wifi-scan', async (e) => {
    if (!fromNotch(e) || !network) return { ok: false, error: 'Unavailable' };
    const res = await network.scan();
    if (res.ok && res.data?.connectedSsid !== undefined) void refreshNetwork();
    return res;
  });

  ipcMain.handle('notch:wifi-connect', async (e, opts) => {
    if (!fromNotch(e) || !network) return { ok: false, error: 'Unavailable' };
    const res = await network.connect(opts);
    if (res.ok && res.data?.network) pushUpdate({ network: res.data.network });
    else void refreshNetwork();
    return res;
  });

  ipcMain.handle('notch:wifi-disconnect', async (e) => {
    if (!fromNotch(e) || !network) return { ok: false, error: 'Unavailable' };
    const res = await network.disconnect();
    if (res.ok && res.data) pushUpdate({ network: res.data });
    else void refreshNetwork();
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
          supported: bt.supported, radioOn: bt.radioOn,
          connectedNames: bt.connectedNames || [], connectedName: bt.connectedName || null,
          reason: bt.reason || null,
        },
      });
    } else void refreshBluetooth();
    return res;
  });

  ipcMain.handle('notch:bt-disconnect', async (e, device) => {
    if (!fromNotch(e) || !bluetooth) return { ok: false, error: 'Unavailable' };
    const res = await bluetooth.disconnect(device);
    const bt = res.data?.bluetooth;
    if (bt) {
      pushUpdate({
        bluetooth: {
          supported: bt.supported, radioOn: bt.radioOn,
          connectedNames: bt.connectedNames || [], connectedName: bt.connectedName || null,
          reason: bt.reason || null,
        },
      });
    } else void refreshBluetooth();
    return res;
  });

  ipcMain.handle('notch:battery-saver', async (e, on) => {
    if (!fromNotch(e) || !battery) return { ok: false, error: 'Unavailable' };
    const res = await battery.setSaver(!!on);
    if (res.ok && res.data) pushUpdate({ battery: res.data });
    return res;
  });

  ipcMain.handle('notch:brightness-get', async (e) => {
    if (!fromNotch(e) || !bridge) return { ok: false, error: 'Unavailable' };
    return bridge.request('brightness:get');
  });

  ipcMain.handle('notch:brightness-set', async (e, value) => {
    if (!fromNotch(e) || !bridge) return { ok: false, error: 'Unavailable' };
    return bridge.request('brightness:set', { value: Math.round(Number(value) || 0) });
  });

  ipcMain.handle('notch:live-captions', async (e) => {
    if (!fromNotch(e) || !bridge) return { ok: false, error: 'Unavailable' };
    return bridge.request('livecaptions:toggle');
  });

  ipcMain.on('notch:open-settings-page', (e, uri) => {
    if (!fromNotch(e) || typeof uri !== 'string' || !/^ms-settings:[\w-]*$/.test(uri)) return;
    shell.openExternal(uri).catch(() => {});
  });

  ipcMain.on('notch:open-external', (e, url) => {
    if (!fromNotch(e) || typeof url !== 'string' || !/^https:\/\//.test(url)) return;
    shell.openExternal(url).catch(() => {});
  });

  /* ---------- clipboard ---------- */
  ipcMain.handle('notch:clipboard-copy', (e, index) => {
    if (!fromNotch(e) || !clipboardHistory) return false;
    return clipboardHistory.copy(index);
  });
  ipcMain.handle('notch:clipboard-pin', (e, index) => {
    if (!fromNotch(e) || !clipboardHistory) return false;
    return clipboardHistory.togglePin(index);
  });
  ipcMain.on('notch:clipboard-remove', (e, index) => {
    if (!fromNotch(e)) return;
    clipboardHistory?.remove(index);
  });
  ipcMain.on('notch:clipboard-clear', (e) => {
    if (!fromNotch(e)) return;
    clipboardHistory?.clear();
  });
  ipcMain.on('notch:clipboard-drag', (e, index) => {
    if (!fromNotch(e) || !clipboardHistory) return;
    const file = clipboardHistory.dragFile(index);
    if (!file) return;
    try {
      e.sender.startDrag({ file, icon: dragIcon() });
    } catch (err) {
      console.warn('[Notch] clipboard drag failed:', err.message);
    }
  });

  /* ---------- shelf ---------- */
  ipcMain.on('notch:shelf-add', (e, paths) => {
    if (!fromNotch(e) || !Array.isArray(paths)) return;
    const added = [];
    for (const p of paths.slice(0, 12)) {
      if (typeof p !== 'string' || p.length > 4096) continue;
      try {
        if (!fs.existsSync(p)) continue;
      } catch { continue; }
      if (state.shelf.some((i) => i.path === p) || added.some((i) => i.path === p)) continue;
      added.push({ id: shelfId++, name: path.basename(p), path: p, ext: path.extname(p).toLowerCase().replace('.', '') });
    }
    if (added.length) pushUpdate({ shelf: [...state.shelf, ...added].slice(0, 12) });
  });

  ipcMain.on('notch:shelf-remove', (e, id) => {
    if (!fromNotch(e)) return;
    const n = Number(id);
    pushUpdate({ shelf: state.shelf.filter((i) => i.id !== n) });
  });

  ipcMain.on('notch:shelf-clear', (e) => {
    if (!fromNotch(e)) return;
    pushUpdate({ shelf: [] });
  });

  ipcMain.handle('notch:shelf-transfer', async (e, mode, ids) => {
    if (!fromNotch(e) || !['copy', 'move'].includes(mode) || !Array.isArray(ids)) return { ok: false, error: 'Bad request' };
    return shelfTransfer(mode, ids.map(Number));
  });

  ipcMain.on('notch:shelf-drag', (e, id) => {
    if (!fromNotch(e)) return;
    const item = state.shelf.find((i) => i.id === Number(id));
    if (!item || !fs.existsSync(item.path)) return;
    try {
      e.sender.startDrag({ file: item.path, icon: dragIcon() });
    } catch (err) {
      console.warn('[Notch] shelf drag failed:', err.message);
    }
  });

  ipcMain.on('notch:shelf-reveal', (e, id) => {
    if (!fromNotch(e)) return;
    const item = state.shelf.find((i) => i.id === Number(id));
    if (item) shell.showItemInFolder(item.path);
  });

  /* ---------- search ---------- */
  ipcMain.handle('notch:search', async (e, query) => {
    if (!fromNotch(e) || !search) return { apps: [], settings: [], files: [], recents: [] };
    return search.query(query);
  });
  ipcMain.handle('notch:search-launch', async (e, item) => {
    if (!fromNotch(e) || !search) return { ok: false, error: 'Unavailable' };
    return search.launch(item);
  });

  /* ---------- notes ---------- */
  ipcMain.handle('notch:notes-list', (e) => {
    if (!fromNotch(e) || !notes) return [];
    return notes.list();
  });
  ipcMain.handle('notch:notes-save', (e, note) => {
    if (!fromNotch(e) || !notes) return null;
    return notes.save(note);
  });
  ipcMain.handle('notch:notes-delete', (e, id) => {
    if (!fromNotch(e)) return;
    return notes?.remove(Number(id));
  });

  /* ---------- reminders ---------- */
  ipcMain.handle('notch:reminders-list', (e) => {
    if (!fromNotch(e) || !reminders) return [];
    return reminders.list();
  });
  ipcMain.handle('notch:reminders-add', (e, text) => {
    if (!fromNotch(e) || !reminders) return { ok: false, error: 'Unavailable' };
    return reminders.add(text);
  });
  ipcMain.on('notch:reminders-delete', (e, id) => {
    if (!fromNotch(e)) return;
    reminders?.remove(Number(id));
  });

  /* ---------- widgets ---------- */
  ipcMain.handle('notch:weather', async (e, force) => {
    if (!fromNotch(e) || !weather) return { ok: false, error: 'Unavailable' };
    return weather.get(!!force);
  });
  ipcMain.handle('notch:disks', async (e) => {
    if (!fromNotch(e) || !bridge) return { ok: false, error: 'Unavailable' };
    return bridge.request('disks:get', {}, 9000);
  });

  /* ---------- tools ---------- */
  ipcMain.handle('notch:snip', async (e, mode) => {
    if (!fromNotch(e) || !tools) return { ok: false, error: 'Unavailable' };
    const owner = notchWin;
    const wasVisible = owner.isVisible();
    if (wasVisible) owner.hide();
    await new Promise((r) => setTimeout(r, 180));
    if (notchWin !== owner || !tools) return { ok: false, error: 'Capture cancelled' };
    let res;
    try {
      res = mode === 'full' ? await tools.captureFull() : await tools.snipArea();
    } catch {
      return { ok: false, error: 'Capture failed' };
    } finally {
      if (notchWin === owner && !owner.isDestroyed() && wasVisible) owner.showInactive();
    }
    if (res.ok) feed?.add('Screenshot saved', path.basename(res.data.path), 'Tools');
    return res;
  });
  ipcMain.handle('notch:convert-pick', async (e) => {
    if (!fromNotch(e) || !tools) return { ok: false, error: 'Unavailable' };
    return tools.pick();
  });
  ipcMain.handle('notch:convert', async (e, src, target) => {
    if (!fromNotch(e) || !tools) return { ok: false, error: 'Unavailable' };
    const res = await tools.convert(src, String(target || ''));
    if (res.ok) feed?.add('Conversion finished', path.basename(res.data.path), 'Tools');
    return res;
  });
  ipcMain.on('notch:reveal-path', (e, p) => {
    if (!fromNotch(e)) return;
    tools?.reveal(p);
  });
  ipcMain.on('notch:open-path', (e, p) => {
    if (!fromNotch(e)) return;
    tools?.open(p);
  });

  /* ---------- task manager ---------- */
  ipcMain.on('notch:sysmon-start', (e) => {
    if (!fromNotch(e)) return;
    sysmon?.start();
  });
  ipcMain.on('notch:sysmon-stop', (e) => {
    if (!fromNotch(e)) return;
    sysmon?.stop();
  });
  ipcMain.handle('notch:sysmon-kill', async (e, pid) => {
    if (!fromNotch(e) || !sysmon) return { ok: false, error: 'Unavailable' };
    return sysmon.kill(pid);
  });

  /* ---------- screen time ---------- */
  ipcMain.handle('notch:screentime', (e) => {
    if (!fromNotch(e) || !screenTime) return { today: [], week: [], days: [] };
    return screenTime.summary();
  });

  /* ---------- notifications feed ---------- */
  ipcMain.on('notch:feed-read-all', (e) => {
    if (!fromNotch(e)) return;
    feed?.markAllRead();
  });
  ipcMain.on('notch:feed-remove', (e, id) => {
    if (!fromNotch(e)) return;
    feed?.remove(Number(id));
  });
  ipcMain.on('notch:feed-clear', (e) => {
    if (!fromNotch(e)) return;
    feed?.clear();
  });

  /* ---------- settings (rendered as a notch tab) ---------- */
  ipcMain.handle('notch:settings-get-state', (e) => {
    if (!fromNotch(e) || !deps?.settingsUiState) return null;
    return deps.settingsUiState();
  });
  ipcMain.handle('notch:settings-set', async (e, patch) => {
    if (!fromNotch(e) || !deps?.applySettingsPatch) return { ok: false, error: 'Unavailable' };
    try {
      return { ok: true, settings: await deps.applySettingsPatch(patch || {}) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('notch:settings-save-name', async (e, mob, name) => {
    if (!fromNotch(e) || !deps?.savePetName) return { ok: false, error: 'Unavailable' };
    try {
      return { ok: true, settings: await deps.savePetName(mob, name) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('notch:settings-delete-key', async (e) => {
    if (!fromNotch(e) || !deps?.deleteAIKey) return { ok: false, error: 'Unavailable' };
    await deps.deleteAIKey();
    return { ok: true };
  });
  ipcMain.on('notch:settings-open-setup', (e) => {
    if (!fromNotch(e)) return;
    deps?.openSetup?.();
  });
  ipcMain.on('notch:settings-open-chat', (e) => {
    if (!fromNotch(e)) return;
    deps?.openNotchChat?.();
  });
  ipcMain.on('notch:settings-check-updates', (e) => {
    if (!fromNotch(e)) return;
    deps?.checkUpdates?.();
  });
  ipcMain.on('notch:settings-open-releases', (e) => {
    if (!fromNotch(e)) return;
    deps?.openReleases?.();
  });
  ipcMain.on('notch:settings-install-update', (e) => {
    if (!fromNotch(e)) return;
    deps?.installUpdate?.();
  });

  ipcMain.on('notch:timer-done', (e, label) => {
    if (!fromNotch(e)) return;
    const text = typeof label === 'string' && label.trim() ? label.trim() : 'Countdown finished';
    notify('Timer finished', text, 'Timer');
  });

  ipcMain.on('notch:open-settings', (e) => {
    if (!fromNotch(e)) return;
    openNotchSettings();
  });

  ipcMain.on('notch:chat', (e) => {
    if (!fromNotch(e)) return;
    deps?.openNotchChat?.();
  });
}

export function initNotch(options) {
  deps = options;
  registerIpc();
}

export function broadcastNotchSettings() {
  if (!deps?.settingsUiState) return;
  const ui = deps.settingsUiState();
  const accent = ui?.settings?.notchAccent;
  if (accent && accent !== state.accent) {
    pushUpdate({ accent });
  }
  send('notch:settings-state', ui);
}

export function openNotchSettings() {
  if (!notchWin || notchWin.isDestroyed() || !notchReady) {
    focusSettingsPending = true;
    return;
  }
  if (!notchWin.isVisible()) notchWin.showInactive();
  applyCenteredBounds();
  notchWin.setFocusable(true);
  notchWin.focus();
  send('notch:focus-settings');
}

export function setNotchEnabled(on) {
  if (on) {
    if (notchWin && !notchWin.isDestroyed()) return;
    state = freshState();
    loggedBridgeFailure = false;
    refreshing.clear();
    lastJson.clear();
    const bounds = centeredBounds();
    lowBatteryAlerted = false;

    notchReady = false;
    notchWin = new BrowserWindow({
      ...bounds,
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
    const createdWindow = notchWin;
    notchWin.once('ready-to-show', () => {
      if (notchWin !== createdWindow || createdWindow.isDestroyed()) return;
      notchReady = true;
      notchWin.showInactive();
      startServices();
      console.log('[Notch] panel ready');
      if (focusSettingsPending) {
        focusSettingsPending = false;
        openNotchSettings();
      }
    });
    notchWin.on('blur', () => send('notch:collapse'));
    notchWin.on('closed', () => {
      if (notchWin !== createdWindow) return;
      notchWin = null;
      stopServices();
    });

    hotkeyOk = globalShortcut.register('Alt+Space', () => {
      if (notchWin && !notchWin.isDestroyed()) {
        if (!notchWin.isVisible()) notchWin.showInactive();
        send('notch:focus-search');
      }
    });
    if (!hotkeyOk) console.warn('[Notch] Alt+Space hotkey unavailable (already registered by another app)');
    state.hotkeyOk = hotkeyOk;

    if (DEV_URL) notchWin.loadURL(`${DEV_URL}/notch.html`);
    else notchWin.loadFile(path.join(__dirname, '..', 'dist', 'notch.html'));
  } else {
    globalShortcut.unregister('Alt+Space');
    hotkeyOk = false;
    if (!notchWin) {
      stopServices();
      return;
    }
    const w = notchWin;
    notchWin = null;
    stopServices();
    state = freshState();
    loggedBridgeFailure = false;
    refreshing.clear();
    lastJson.clear();
    if (!w.isDestroyed()) w.destroy();
    console.log('[Notch] panel disabled, services stopped');
  }
}