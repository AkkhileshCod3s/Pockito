import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, Notification, shell } from 'electron';
import electronUpdater from 'electron-updater';

// electron-updater is a CommonJS package, so it is imported as a default export in this ES-module app.
const { autoUpdater } = electronUpdater;

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000; // re-check every 4 hours
const FIRST_CHECK_MS = 10_000; // first check shortly after launch
const MANUAL_TIMEOUT_MS = 30_000; // a manual check must always end with a visible result
const IS_MAC = process.platform === 'darwin';
// Only an installed Windows build can self-install. Mac (unsigned) and dev runs
// link to the GitHub releases page instead.
const CAN_INSTALL = app.isPackaged && !IS_MAC;

// idle | checking | downloading (Windows) | available (Mac/dev) | ready (Windows)
let state = 'idle';
let version = null;
let manualCheck = false;
let manualTimer = null;
let notifiedVersion = null;
let onChange = () => {};

function setState(next, v = version) {
  state = next;
  version = v;
  onChange();
}

function notify(title, body) {
  if (Notification.isSupported()) new Notification({ title, body }).show();
}

function feedInfo() {
  // Installed builds: electron-builder bakes owner/repo into app-update.yml.
  try {
    const yml = fs.readFileSync(path.join(process.resourcesPath || '', 'app-update.yml'), 'utf8');
    const owner = /owner:\s*(\S+)/.exec(yml)?.[1];
    const repo = /repo:\s*(\S+)/.exec(yml)?.[1];
    if (owner && repo) return { owner, repo };
  } catch {
    /* fall through to package.json */
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8'));
    const pubs = Array.isArray(pkg.build?.publish) ? pkg.build.publish : [pkg.build?.publish];
    const gh = pubs.find((p) => p && p.provider === 'github' && p.owner && p.repo);
    if (gh) return { owner: gh.owner, repo: gh.repo };
  } catch {
    /* ignore */
  }
  return null;
}

function releasesUrl() {
  const feed = feedInfo();
  return feed ? `https://github.com/${feed.owner}/${feed.repo}/releases/latest` : null;
}

export function openReleases() {
  const url = releasesUrl();
  if (url) shell.openExternal(url);
  else dialog.showMessageBox({ type: 'error', title: 'Pockito', message: 'No release page configured.', detail: 'Could not find the GitHub owner/repo in app-update.yml or package.json.' });
}

export function updaterState() {
  return { state, version, current: app.getVersion(), canInstall: CAN_INSTALL };
}

export function installUpdate() {
  if (state === 'ready') autoUpdater.quitAndInstall(true, true);
}

function clearManual() {
  manualCheck = false;
  if (manualTimer) {
    clearTimeout(manualTimer);
    manualTimer = null;
  }
}

function manualError(err) {
  if (!manualCheck) return;
  clearManual();
  dialog.showMessageBox({
    type: 'error',
    title: 'Pockito',
    message: "Couldn't check for updates",
    detail: `${err?.message ?? err}\n\nCheck your internet connection and try again.`,
    buttons: ['OK'],
  });
}

function promptDownload(v) {
  dialog
    .showMessageBox({
      type: 'info',
      title: 'Pockito',
      message: `Update available: Pockito ${v}`,
      detail: `You're on ${app.getVersion()}. Download the new version from the GitHub releases page.`,
      buttons: ['Download', 'Later'],
      defaultId: 0,
      cancelId: 1,
    })
    .then(({ response }) => {
      if (response === 0) openReleases();
    });
}

function promptRestart(v) {
  dialog
    .showMessageBox({
      type: 'info',
      title: 'Pockito',
      message: `Update ready: Pockito ${v}`,
      detail: 'The update has been downloaded. Restart Pockito now to install it.',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1,
    })
    .then(({ response }) => {
      if (response === 0) installUpdate();
    });
}

export function initUpdater(changed) {
  onChange = changed;

  const feed = feedInfo();
  if (!feed) {
    console.error('[updater] no GitHub feed configured (missing owner/repo in app-update.yml and package.json build.publish)');
    return;
  }
  // Set the feed explicitly so checks also work in dev and in builds whose
  // app-update.yml is missing or incomplete.
  autoUpdater.setFeedURL({ provider: 'github', owner: feed.owner, repo: feed.repo });
  autoUpdater.forceDevUpdateConfig = true;
  autoUpdater.autoDownload = CAN_INSTALL;
  autoUpdater.autoInstallOnAppQuit = CAN_INSTALL;
  autoUpdater.logger = console;

  autoUpdater.on('checking-for-update', () => setState('checking'));

  autoUpdater.on('update-available', (info) => {
    setState(CAN_INSTALL ? 'downloading' : 'available', info.version);
    if (manualCheck) {
      clearManual();
      if (CAN_INSTALL) {
        dialog.showMessageBox({
          type: 'info',
          title: 'Pockito',
          message: `Update found: Pockito ${info.version}`,
          detail: `You're on ${app.getVersion()}. The update is downloading in the background — you'll be asked to restart when it's ready.`,
          buttons: ['OK'],
        });
      } else {
        promptDownload(info.version);
      }
    } else if (notifiedVersion !== info.version) {
      notifiedVersion = info.version;
      notify(
        'Pockito update available',
        CAN_INSTALL ? `Downloading version ${info.version}…` : `Version ${info.version} is out. Open the tray menu to download it.`,
      );
    }
  });

  autoUpdater.on('update-not-available', () => {
    setState('idle');
    if (manualCheck) {
      clearManual();
      dialog.showMessageBox({
        type: 'info',
        title: 'Pockito',
        message: "You're on the latest version",
        detail: `Pockito ${app.getVersion()} is up to date.`,
        buttons: ['OK'],
      });
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    setState('ready', info.version);
    if (CAN_INSTALL) promptRestart(info.version);
    else notify('Pockito update ready', `Version ${info.version} is ready. Choose "Restart to update" in the tray menu.`);
  });

  autoUpdater.on('error', (err) => {
    console.error('[updater] update check failed:', err);
    setState('idle');
    manualError(err);
  });

  setTimeout(() => checkForUpdates(false), FIRST_CHECK_MS);
  setInterval(() => checkForUpdates(false), CHECK_EVERY_MS);
}

export function checkForUpdates(manual = false) {
  if (state === 'checking' || state === 'downloading') {
    if (manual) {
      dialog.showMessageBox({
        type: 'info',
        title: 'Pockito',
        message: state === 'checking' ? 'Already checking for updates…' : `Update ${version} is downloading…`,
        detail: 'You will be notified when it finishes.',
        buttons: ['OK'],
      });
    }
    return;
  }
  if (state === 'ready') {
    if (manual) promptRestart(version);
    return;
  }
  if (state === 'available') {
    if (manual) promptDownload(version);
    return;
  }
  manualCheck = manual;
  if (manual) {
    manualTimer = setTimeout(() => {
      if (state === 'checking') {
        setState('idle');
        console.error('[updater] manual check timed out after', MANUAL_TIMEOUT_MS, 'ms');
        manualError(new Error('The update check timed out.'));
      }
    }, MANUAL_TIMEOUT_MS);
  }
  autoUpdater
    .checkForUpdates()
    .then((result) => result?.downloadPromise?.catch((err) => console.error('[updater] download failed:', err)))
    .catch((err) => {
      // The 'error' event usually fires too; manualError is guarded so the
      // user only ever sees one dialog per check.
      console.error('[updater] checkForUpdates failed:', err);
      setState('idle');
      manualError(err);
    });
}

/** Tray menu items for the current update state (always ends with a separator). */
export function updateMenuItems() {
  let items;
  switch (state) {
    case 'checking':
      items = [{ label: 'Checking for updates…', enabled: false }];
      break;
    case 'downloading':
      items = [{ label: `Downloading update ${version}…`, enabled: false }];
      break;
    case 'ready':
      // Silent install, then relaunch.
      items = [{ label: `Restart to update to ${version}`, click: installUpdate }];
      break;
    case 'available':
      items = [{ label: `Download Pockito ${version}`, click: openReleases }];
      break;
    default:
      items = [{ label: 'Check for updates', click: () => checkForUpdates(true) }];
  }
  return [...items, { type: 'separator' }];
}