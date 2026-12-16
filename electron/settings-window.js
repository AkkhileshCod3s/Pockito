import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, screen } from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
// Transparent gutter around the glass card, sized to fully contain its drop
// shadow. If the gutter is smaller than the shadow's spread, the shadow gets
// clipped by the window rect and reads as a dark rectangular halo.
const SHADOW_MARGIN = 48;
const CARD_WIDTH = 456;
const CARD_HEIGHT = 656;
const WIDTH = CARD_WIDTH + SHADOW_MARGIN * 2;
const HEIGHT = CARD_HEIGHT + SHADOW_MARGIN * 2;

let settingsWin = null;
let deps = null;
let ipcReady = false;
let windowReady = false;
let openRequested = false;
let quitting = false;

app.on('before-quit', () => {
  quitting = true;
});

function fromSettings(event) {
  return settingsWin && !settingsWin.isDestroyed() && event.sender.id === settingsWin.webContents.id;
}

function sendState() {
  if (settingsWin && !settingsWin.isDestroyed() && !settingsWin.webContents.isDestroyed()) {
    settingsWin.webContents.send('settingsui:state', deps.getState());
  }
}

/** Push fresh state after any settings/updater change elsewhere in the app. */
export function broadcastSettings() {
  if (settingsWin) sendState();
}

function settingsBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.min(WIDTH, workArea.width - 24);
  const height = Math.min(HEIGHT, workArea.height - 24);
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2),
    width,
    height,
  };
}

function clampSettingsToWorkArea() {
  if (!settingsWin || settingsWin.isDestroyed()) return;
  const b = settingsWin.getBounds();
  const { workArea } = screen.getDisplayMatching(b);
  const width = Math.min(b.width, workArea.width - 24);
  const height = Math.min(b.height, workArea.height - 24);
  const x = Math.max(workArea.x, Math.min(workArea.x + workArea.width - width, b.x));
  const y = Math.max(workArea.y, Math.min(workArea.y + workArea.height - height, b.y));
  if (x !== b.x || y !== b.y || width !== b.width || height !== b.height) {
    settingsWin.setBounds({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) });
  }
}

// Created once, prewarmed hidden at startup; opening is only show + focus.
// Closing hides the window so the renderer, DOM and glass layer stay live.
function createSettingsWindow() {
  windowReady = false;
  settingsWin = new BrowserWindow({
    ...settingsBounds(),
    title: 'Pockito Settings',
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'settings-preload.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  settingsWin.setAlwaysOnTop(true, 'floating');
  settingsWin.setMenu(null);
  settingsWin.webContents.on('will-navigate', (e) => e.preventDefault());
  settingsWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  settingsWin.once('ready-to-show', () => {
    windowReady = true;
    if (openRequested) {
      openRequested = false;
      clampSettingsToWorkArea();
      settingsWin.show();
      settingsWin.focus();
      sendState();
    }
  });
  settingsWin.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      settingsWin.hide();
    }
  });
  settingsWin.on('closed', () => {
    settingsWin = null;
    windowReady = false;
  });

  if (DEV_URL) settingsWin.loadURL(`${DEV_URL}/settings.html`);
  else settingsWin.loadFile(path.join(__dirname, '..', 'dist', 'settings.html'));
}

function registerIpc() {
  if (ipcReady) return;
  ipcReady = true;

  ipcMain.handle('settingsui:get-state', (e) => {
    if (!fromSettings(e)) throw new Error('Unauthorized');
    return deps.getState();
  });

  ipcMain.handle('settingsui:set', (e, patch) => {
    if (!fromSettings(e) || !patch || typeof patch !== 'object') return deps?.getState();
    deps.apply(patch);
    return deps.getState();
  });

  ipcMain.handle('settingsui:save-name', (e, mob, name) => {
    if (!fromSettings(e)) return null;
    deps.saveName(mob, name);
    return deps.getState();
  });

  ipcMain.handle('settingsui:delete-key', (e) => {
    if (!fromSettings(e)) return null;
    deps.deleteAIKey();
    return deps.getState();
  });

  ipcMain.on('settingsui:open-setup', (e) => {
    if (fromSettings(e)) deps.openSetup();
  });

  ipcMain.on('settingsui:open-chat', (e) => {
    if (fromSettings(e)) deps.openChat();
  });

  ipcMain.on('settingsui:check-updates', (e) => {
    if (fromSettings(e)) deps.checkUpdates();
  });

  ipcMain.on('settingsui:open-releases', (e) => {
    if (fromSettings(e)) deps.openReleases();
  });

  ipcMain.on('settingsui:install-update', (e) => {
    if (fromSettings(e)) deps.installUpdate();
  });

  ipcMain.on('settingsui:close', (e) => {
    if (fromSettings(e) && settingsWin && !settingsWin.isDestroyed()) settingsWin.hide();
  });
}

export function initSettingsWindow(options) {
  deps = options;
  registerIpc();
  createSettingsWindow();
}

export function openSettingsWindow() {
  if (!settingsWin || settingsWin.isDestroyed()) createSettingsWindow();
  if (windowReady) {
    clampSettingsToWorkArea();
    settingsWin.show();
    settingsWin.focus();
    sendState();
  } else {
    openRequested = true;
  }
}

export function hideSettingsWindow() {
  openRequested = false;
  if (settingsWin && !settingsWin.isDestroyed() && settingsWin.isVisible()) settingsWin.hide();
}