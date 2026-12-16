import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, screen } from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const SHADOW_MARGIN = 48;
const CARD_WIDTH = 440;
const CARD_HEIGHT = 600;
const WIDTH = CARD_WIDTH + SHADOW_MARGIN * 2;
const HEIGHT = CARD_HEIGHT + SHADOW_MARGIN * 2;

let chatWin = null;
let deps = null;
let ipcReady = false;
let windowReady = false;
let openRequested = false;
let quitting = false;

app.on('before-quit', () => {
  quitting = true;
});

function fromNotchChat(event) {
  return chatWin && !chatWin.isDestroyed() && event.sender.id === chatWin.webContents.id;
}

function sendState() {
  if (chatWin && !chatWin.isDestroyed() && !chatWin.webContents.isDestroyed()) {
    chatWin.webContents.send('notchchat:state', deps.getState());
  }
}

export function broadcastNotchChat() {
  if (chatWin) sendState();
}

function chatBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.min(WIDTH, workArea.width - 24);
  const height = Math.min(HEIGHT, workArea.height - 24);
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + Math.max(24, Math.round((workArea.height - height) * 0.25))),
    width,
    height,
  };
}

function clampChatToWorkArea() {
  if (!chatWin || chatWin.isDestroyed()) return;
  const b = chatWin.getBounds();
  const { workArea } = screen.getDisplayMatching(b);
  const width = Math.min(b.width, workArea.width - 24);
  const height = Math.min(b.height, workArea.height - 24);
  const x = Math.max(workArea.x, Math.min(workArea.x + workArea.width - width, b.x));
  const y = Math.max(workArea.y, Math.min(workArea.y + workArea.height - height, b.y));
  if (x !== b.x || y !== b.y || width !== b.width || height !== b.height) {
    chatWin.setBounds({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) });
  }
}

function createChatWindow() {
  windowReady = false;
  chatWin = new BrowserWindow({
    ...chatBounds(),
    title: 'Pockito Chat',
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
      preload: path.join(__dirname, 'notch-chat-preload.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  chatWin.setAlwaysOnTop(true, 'floating');
  chatWin.setMenu(null);
  chatWin.webContents.on('will-navigate', (e) => e.preventDefault());
  chatWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  chatWin.once('ready-to-show', () => {
    windowReady = true;
    if (openRequested) {
      openRequested = false;
      clampChatToWorkArea();
      chatWin.show();
      chatWin.focus();
      sendState();
    }
  });
  chatWin.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      chatWin.hide();
    }
  });
  chatWin.on('closed', () => {
    chatWin = null;
    windowReady = false;
  });

  if (DEV_URL) chatWin.loadURL(`${DEV_URL}/notch-chat.html`);
  else chatWin.loadFile(path.join(__dirname, '..', 'dist', 'notch-chat.html'));
}

function registerIpc() {
  if (ipcReady) return;
  ipcReady = true;

  ipcMain.handle('notchchat:get-state', (e) => {
    if (!fromNotchChat(e)) throw new Error('Unauthorized');
    return deps.getState();
  });

  ipcMain.handle('notchchat:send', async (e, payload) => {
    if (!fromNotchChat(e)) throw new Error('Unauthorized');
    return deps.send(payload);
  });

  ipcMain.handle('notchchat:pick-file', async (e) => {
    if (!fromNotchChat(e)) throw new Error('Unauthorized');
    return deps.pickFile(chatWin);
  });

  ipcMain.on('notchchat:delete-attachment', (e, id) => {
    if (fromNotchChat(e)) deps.deleteAttachment(id);
  });

  ipcMain.on('notchchat:clear', (e) => {
    if (fromNotchChat(e)) deps.clear();
  });

  ipcMain.on('notchchat:open-setup', (e) => {
    if (fromNotchChat(e)) deps.openSetup();
  });

  ipcMain.on('notchchat:close', (e) => {
    if (fromNotchChat(e) && chatWin && !chatWin.isDestroyed()) chatWin.hide();
  });
}

export function initNotchChatWindow(options) {
  deps = options;
  registerIpc();
  createChatWindow();
}

export function openNotchChatWindow() {
  if (!chatWin || chatWin.isDestroyed()) createChatWindow();
  if (windowReady) {
    clampChatToWorkArea();
    chatWin.show();
    chatWin.focus();
    sendState();
  } else {
    openRequested = true;
  }
}

export function hideNotchChatWindow() {
  openRequested = false;
  if (chatWin && !chatWin.isDestroyed() && chatWin.isVisible()) chatWin.hide();
}
