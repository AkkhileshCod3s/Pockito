import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, screen, desktopCapturer, dialog, shell } from 'electron';
import { marked } from 'marked';
import { runPs } from './ps-once.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const IMAGE_FORMATS = {
  png: 'Png', jpg: 'Jpeg', jpeg: 'Jpeg', bmp: 'Bmp', gif: 'Gif', tiff: 'Tiff', tif: 'Tiff',
};

function shotsDir() {
  let dir;
  try { dir = path.join(app.getPath('pictures'), 'Pockito'); } catch { dir = path.join(app.getPath('userData'), 'screenshots'); }
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function saveShot(img, prefix) {
  const file = path.join(shotsDir(), `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`);
  fs.writeFileSync(file, img.toPNG());
  const thumb = img.resize({ width: 360 });
  return { path: file, thumb: `data:image/png;base64,${thumb.toPNG().toString('base64')}` };
}

async function grabDisplay(display) {
  const scale = display.scaleFactor || 1;
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: Math.round(display.size.width * scale), height: Math.round(display.size.height * scale) },
  });
  const src = sources.find((s) => s.display_id === String(display.id)) || sources[0];
  if (!src || src.thumbnail.isEmpty()) throw new Error('No screen source available to capture');
  return src.thumbnail;
}

let snipWin = null;
let snipBusy = false;

async function snipArea() {
  if (snipBusy) return { ok: false, error: 'A snip is already in progress' };
  snipBusy = true;
  try {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const frozen = await grabDisplay(display);
    const dataUrl = frozen.toDataURL();

    const rect = await new Promise((resolve) => {
      let settled = false;
      const finish = (r) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        ipcMain.removeListener('notch-snip:confirm', onConfirm);
        ipcMain.removeListener('notch-snip:cancel', onCancel);
        ipcMain.removeHandler('notch-snip:image');
        resolve(r);
      };
      const fromSnip = (e) => snipWin && !snipWin.isDestroyed() && e.sender.id === snipWin.webContents.id;
      const onConfirm = (e, r) => {
        if (!fromSnip(e) || !r || r.width < 10 || r.height < 10) return;
        finish(r);
      };
      const onCancel = (e) => { if (fromSnip(e)) finish(null); };
      const guard = setTimeout(() => finish(null), 120000);
      ipcMain.handle('notch-snip:image', (e) => (fromSnip(e) ? dataUrl : null));
      ipcMain.on('notch-snip:confirm', onConfirm);
      ipcMain.on('notch-snip:cancel', onCancel);

      snipWin = new BrowserWindow({
        x: display.bounds.x, y: display.bounds.y, width: display.bounds.width, height: display.bounds.height,
        frame: false, transparent: false, backgroundColor: '#000000', skipTaskbar: true,
        resizable: false, movable: false, alwaysOnTop: true, show: false,
        webPreferences: {
          preload: path.join(__dirname, 'snip-preload.cjs'),
          contextIsolation: true,
          sandbox: true,
        },
      });
      snipWin.setAlwaysOnTop(true, 'screen-saver');
      snipWin.webContents.on('will-navigate', (e) => e.preventDefault());
      snipWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      snipWin.once('ready-to-show', () => { snipWin.show(); snipWin.focus(); });
      snipWin.on('closed', () => { snipWin = null; finish(null); });
      snipWin.loadFile(path.join(__dirname, 'snip-overlay.html')).catch(() => finish(null));
    });

    if (snipWin && !snipWin.isDestroyed()) snipWin.destroy();
    snipWin = null;
    if (!rect) return { ok: false, error: 'Snip cancelled' };

    const scale = display.scaleFactor || 1;
    const size = frozen.getSize();
    const crop = {
      x: Math.max(0, Math.round(rect.x * scale)),
      y: Math.max(0, Math.round(rect.y * scale)),
      width: Math.min(size.width - Math.round(rect.x * scale), Math.round(rect.width * scale)),
      height: Math.min(size.height - Math.round(rect.y * scale), Math.round(rect.height * scale)),
    };
    if (crop.width < 2 || crop.height < 2) return { ok: false, error: 'Selection too small' };
    return { ok: true, data: saveShot(frozen.crop(crop), 'Snip') };
  } catch (err) {
    if (snipWin && !snipWin.isDestroyed()) snipWin.destroy();
    snipWin = null;
    return { ok: false, error: err.message };
  } finally {
    snipBusy = false;
  }
}

async function captureFull() {
  try {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const img = await grabDisplay(display);
    return { ok: true, data: saveShot(img, 'Screenshot') };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

const psQuote = (p) => `'${String(p).replace(/'/g, "''")}'`;

function stripDocxXml(xml) {
  return xml
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Preserve existing documents, including files from earlier conversions.
function outputPath(base, ext) {
  let dest = base + '.' + ext;
  for (let i = 1; fs.existsSync(dest); i++) dest = base + ' (' + i + ').' + ext;
  return dest;
}

async function convert(src, target) {
  if (typeof src !== 'string' || !fs.existsSync(src)) return { ok: false, error: 'Source file not found' };
  const ext = path.extname(src).toLowerCase().replace('.', '');
  const base = src.slice(0, src.length - path.extname(src).length);
  try {
    if (typeof target === 'string' && Object.hasOwn(IMAGE_FORMATS, ext) && Object.hasOwn(IMAGE_FORMATS, target)) {
      if (ext === target || (ext === 'jpeg' && target === 'jpg') || (ext === 'jpg' && target === 'jpeg')) {
        return { ok: false, error: 'Source is already in that format' };
      }
      const dest = outputPath(base + '-converted', target);
      const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile(${psQuote(src)})
try {
  $out = [System.IO.File]::Open(${psQuote(dest)}, [System.IO.FileMode]::CreateNew)
  try { $img.Save($out, [System.Drawing.Imaging.ImageFormat]::${IMAGE_FORMATS[target]}) }
  finally { $out.Dispose() }
} finally { $img.Dispose() }
ConvertTo-Json -Compress -InputObject @{ done = $true }
`;
      const res = await runPs(script, 30000);
      if (!res.ok) return res;
      return { ok: true, data: { path: dest } };
    }
    if (ext === 'docx' && target === 'txt') {
      const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead(${psQuote(src)})
$entry = $zip.GetEntry('word/document.xml')
if ($null -eq $entry) { $zip.Dispose(); throw 'Not a readable DOCX (no word/document.xml)' }
if ($entry.Length -gt 8000000) { $zip.Dispose(); throw 'Document too large to convert' }
$reader = New-Object System.IO.StreamReader($entry.Open())
$xml = $reader.ReadToEnd()
$reader.Close(); $zip.Dispose()
ConvertTo-Json -Compress -Depth 3 -InputObject @{ xml = $xml }
`;
      const res = await runPs(script, 20000);
      if (!res.ok) return res;
      const text = stripDocxXml(String(res.data?.xml || ''));
      const dest = outputPath(base, 'txt');
      await fs.promises.writeFile(dest, text, { encoding: 'utf8', flag: 'wx' });
      return { ok: true, data: { path: dest } };
    }
    if ((ext === 'md' || ext === 'txt') && target === 'html') {
      if ((await fs.promises.stat(src)).size > 2000000) return { ok: false, error: 'Document too large to convert' };
      const raw = await fs.promises.readFile(src, 'utf8');
      if (raw.length > 500000) return { ok: false, error: 'Document too large to convert' };
      const body = ext === 'md' ? marked.parse(raw) : `<pre>${raw.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</pre>`;
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"><title>${path.basename(base).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title><style>body{font:16px/1.6 Georgia,serif;max-width:720px;margin:40px auto;padding:0 20px;color:#1a1a1a}pre{white-space:pre-wrap;font:14px/1.5 Consolas,monospace}img{max-width:100%}</style></head><body>${body}</body></html>`;
      const dest = outputPath(base, 'html');
      await fs.promises.writeFile(dest, html, { encoding: 'utf8', flag: 'wx' });
      return { ok: true, data: { path: dest } };
    }
    return { ok: false, error: `Conversion ${ext} → ${target} is not supported` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function createTools() {
  return {
    snipArea,
    captureFull,
    convert,
    async pick(filters) {
      const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Pick a file to convert',
        properties: ['openFile'],
        filters: filters || [{ name: 'Supported', extensions: ['png', 'jpg', 'jpeg', 'bmp', 'gif', 'tiff', 'docx', 'md', 'txt'] }],
      });
      if (canceled || !filePaths[0]) return { ok: false, error: 'cancelled' };
      return { ok: true, data: { path: filePaths[0] } };
    },
    reveal(p) {
      if (typeof p === 'string' && fs.existsSync(p)) shell.showItemInFolder(p);
    },
    open(p) {
      if (typeof p === 'string' && fs.existsSync(p)) shell.openPath(p);
    },
  };
}