import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { shell } from 'electron';
import { runPs } from './ps-once.js';
import { loadStore, saveStore } from './store.js';

const SETTINGS_PAGES = [
  ['Display', 'ms-settings:display'],
  ['Sound', 'ms-settings:sound'],
  ['Network & internet', 'ms-settings:network'],
  ['Wi-Fi', 'ms-settings:network-wifi'],
  ['Bluetooth', 'ms-settings:bluetooth'],
  ['Airplane mode', 'ms-settings:network-airplanemode'],
  ['Personalization', 'ms-settings:personalization'],
  ['Background', 'ms-settings:personalization-background'],
  ['Colors', 'ms-settings:colors'],
  ['Themes', 'ms-settings:themes'],
  ['Taskbar', 'ms-settings:taskbar'],
  ['Apps & features', 'ms-settings:appsfeatures'],
  ['Default apps', 'ms-settings:defaultapps'],
  ['Startup apps', 'ms-settings:startupapps'],
  ['Accounts', 'ms-settings:accounts'],
  ['Sign-in options', 'ms-settings:signinoptions'],
  ['Date & time', 'ms-settings:dateandtime'],
  ['Region', 'ms-settings:regionformatting'],
  ['Language', 'ms-settings:regionlanguage'],
  ['Typing', 'ms-settings:typing'],
  ['Pen & Windows Ink', 'ms-settings:pen'],
  ['AutoPlay', 'ms-settings:autoplay'],
  ['USB', 'ms-settings:usb'],
  ['Battery / Power', 'ms-settings:powersleep'],
  ['Storage', 'ms-settings:storagesense'],
  ['Multitasking', 'ms-settings:multitasking'],
  ['Notifications', 'ms-settings:notifications'],
  ['Focus / Do not disturb', 'ms-settings:quiethours'],
  ['Privacy & security', 'ms-settings:privacy'],
  ['Windows Update', 'ms-settings:windowsupdate'],
  ['Recovery', 'ms-settings:recovery'],
  ['About your PC', 'ms-settings:about'],
  ['Ease of access', 'ms-settings:easeofaccess'],
  ['Live captions', 'ms-settings:easeofaccess-closedcaptioning'],
  ['Mouse', 'ms-settings:mousetouchpad'],
  ['Keyboard', 'ms-settings:keyboard'],
  ['Printers & scanners', 'ms-settings:printers'],
  ['Camera', 'ms-settings:camera'],
  ['Microphone', 'ms-settings:privacy-microphone'],
  ['Gaming / Game Mode', 'ms-settings:gaming-gamemode'],
  ['Xbox Game Bar', 'ms-settings:gaming-gamebar'],
].map(([name, uri]) => ({ kind: 'setting', name, target: uri }));

let appsCache = null;
let appsLoading = null;
let recents = loadStore('search-recents', []);
if (!Array.isArray(recents)) recents = [];
recents = recents.filter((r) => typeof r?.target === 'string' && typeof r.name === 'string');

async function getApps() {
  if (appsCache) return appsCache;
  if (appsLoading) return appsLoading;
  appsLoading = (async () => {
    const res = await runPs(
      "$apps = @(Get-StartApps | ForEach-Object { @{ name = $_.Name; id = $_.AppID } }); ConvertTo-Json -Compress -Depth 4 -InputObject $apps",
      25000
    );
    appsLoading = null;
    if (res.ok && Array.isArray(res.data)) {
      appsCache = res.data
        .filter((a) => a && a.name && a.id)
        .map((a) => ({ kind: 'app', name: String(a.name), target: String(a.id) }));
      return appsCache;
    }
    if (res.ok && res.data && res.data.name) {
      appsCache = [{ kind: 'app', name: String(res.data.name), target: String(res.data.id) }];
      return appsCache;
    }
    return [];
  })();
  return appsLoading;
}

function walkDir(dir, q, out, depth, budget) {
  if (depth > 3 || out.length >= 12 || budget.n <= 0) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const ent of entries) {
    if (out.length >= 12 || budget.n <= 0) return;
    budget.n--;
    if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walkDir(full, q, out, depth + 1, budget);
    } else if (ent.name.toLowerCase().includes(q)) {
      out.push({ kind: 'file', name: ent.name, target: full });
    }
  }
}

async function searchFiles(query) {
  const q = query.toLowerCase();
  // Primary: the Windows Search index (fast, covers the whole user profile).
  const safe = query.replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
  if (safe) {
    const home = os.homedir().replace(/\\/g, '/');
    const script = `
$ErrorActionPreference = 'Stop'
try {
  $safe = '${safe}'
  $home2 = '${home}'
  $quoted = [char]34 + $safe + '*' + [char]34
  $conn = New-Object System.Data.OleDb.OleDbConnection("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';")
  $conn.Open()
  $cmd = $conn.CreateCommand()
  $cmd.CommandText = "SELECT TOP 12 System.ItemPathDisplay, System.ItemNameDisplay FROM SystemIndex WHERE CONTAINS(System.FileName, '$quoted') AND SCOPE='file:$home2'"
  $r = $cmd.ExecuteReader()
  $items = @()
  while ($r.Read()) { $items += @{ name = "$($r.GetValue(1))"; path = "$($r.GetValue(0))" } }
  $r.Close(); $conn.Close()
  ConvertTo-Json -Compress -Depth 4 -InputObject $items
} catch { ConvertTo-Json -Compress -InputObject @() }
`;
    const res = await runPs(script, 9000);
    if (res.ok) {
      const rows = Array.isArray(res.data) ? res.data : res.data && res.data.path ? [res.data] : [];
      const items = rows.filter((r) => r && r.path).map((r) => ({ kind: 'file', name: String(r.name || path.basename(r.path)), target: String(r.path) }));
      if (items.length) return items;
    }
  }
  // Fallback: shallow walk of the common user folders.
  const out = [];
  const budget = { n: 6000 };
  const home = os.homedir();
  for (const sub of ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos']) {
    walkDir(path.join(home, sub), q, out, 0, budget);
    if (out.length >= 12) break;
  }
  return out;
}

function recordRecent(item) {
  recents = [{ ...item, time: Date.now() }, ...recents.filter((r) => r.target !== item.target)].slice(0, 10);
  saveStore('search-recents', recents);
}

export function createSearch() {
  return {
    warm() { getApps().catch(() => {}); },
    recents() { return recents; },
    async query(text) {
      const q = String(text || '').trim();
      if (!q) return { apps: [], settings: [], files: [], recents };
      const lower = q.toLowerCase();
      const apps = (await getApps()).filter((a) => a.name.toLowerCase().includes(lower)).slice(0, 8);
      const settings = SETTINGS_PAGES.filter((s) => s.name.toLowerCase().includes(lower)).slice(0, 5);
      const files = q.length >= 2 ? await searchFiles(q) : [];
      return { apps, settings, files, recents: [] };
    },
    async launch(item) {
      if (!item || typeof item.target !== 'string') return { ok: false, error: 'Nothing to launch' };
      try {
        if (item.kind === 'setting') {
          if (!SETTINGS_PAGES.some((s) => s.target === item.target)) return { ok: false, error: 'Unknown settings page' };
          await shell.openExternal(item.target);
        } else if (item.kind === 'app' && item.target.includes('!')) {
          await new Promise((resolve, reject) => {
            const child = spawn('explorer.exe', [`shell:AppsFolder\\${item.target}`], { detached: true, windowsHide: true });
            child.once('error', reject);
            child.once('spawn', () => { child.unref(); resolve(); });
          });
        } else {
          const err = await shell.openPath(item.target);
          if (err) return { ok: false, error: err };
        }
        recordRecent(item);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    },
  };
}