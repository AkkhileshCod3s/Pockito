import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { nativeImage } from 'electron';
import { loadStore, saveStore } from './store.js';

// Clipboard history: text, links, images and (Windows) copied files. Text is
// read through Electron; file lists come from the PowerShell bridge because
// CF_HDROP is not exposed by Electron's clipboard API.
const MAX_ITEMS = 30;
const MAX_IMAGES = 6;
const MAX_CHARS = 4000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const POLL_MS = 1000;

export function createClipboardHistory(clipboard, bridge, onChange) {
  let items = [];
  let timer = null;
  let nextId = 1;
  let lastText = '';
  let lastImageSig = '';
  let lastFileSig = '';

  const imageSignature = (image) => {
    const { width, height } = image.getSize();
    return width + 'x' + height + ':' + createHash('sha256').update(image.toBitmap()).digest('hex');
  };

  const pins = loadStore('clip-pins', []);
  if (Array.isArray(pins)) {
    for (const p of pins.slice(0, MAX_ITEMS)) {
      if (p && (p.text || p.dataUrl || p.paths)) items.push({ ...p, id: nextId++, pinned: true });
    }
  }

  const persistPins = () => saveStore('clip-pins', items.filter((i) => i.pinned).map(({ id, ...rest }) => rest));

  const emit = (isNew) => onChange(items, isNew);

  const trimImages = () => {
    let count = 0;
    items = items.filter((i) => {
      if (i.kind !== 'image' || i.pinned) return true;
      count++;
      return count <= MAX_IMAGES;
    });
  };

  const push = (item) => {
    if (items.length >= MAX_ITEMS) {
      const oldest = items.findLastIndex((entry) => !entry.pinned);
      if (oldest < 0) return;
      items.splice(oldest, 1);
    }
    items.unshift({ ...item, id: nextId++, time: Date.now(), pinned: false });
    trimImages();
    emit(true);
  };

  const poll = () => {
    let text = '';
    try { text = (clipboard.readText() || '').trim(); } catch { return; }
    if (text) {
      if (text !== lastText) {
        lastText = text;
        lastImageSig = '';
        lastFileSig = '';
        if (!items.some((i) => i.text === text)) {
          const isLink = /^https?:\/\/\S+$/i.test(text);
          push({ kind: isLink ? 'link' : 'text', text: text.slice(0, MAX_CHARS) });
        }
      }
      return;
    }
    // Files (Windows): FileNameW holds the first copied path in UTF-16.
    if (process.platform === 'win32') {
      try {
        const buf = clipboard.readBuffer('FileNameW');
        if (buf && buf.length > 2) {
          const first = buf.toString('utf16le').replace(/\0.*$/s, '').trim();
          if (first && first !== lastFileSig) {
            lastFileSig = first;
            lastImageSig = '';
            lastText = '';
            if (bridge?.ready && !bridge.stopped) {
              bridge.request('clipboard:files', {}, 8000, 0).then((res) => {
                if (!timer) return;
                const paths = res.ok && Array.isArray(res.data?.paths) && res.data.paths.length
                  ? res.data.paths.slice(0, 12)
                  : [first];
                if (!items.some((i) => i.kind === 'files' && i.paths?.[0] === paths[0])) {
                  push({ kind: 'files', paths });
                }
              }).catch(() => {});
            } else if (!items.some((i) => i.kind === 'files' && i.paths?.[0] === first)) {
              push({ kind: 'files', paths: [first] });
            }
          }
          return;
        }
      } catch {}
    }
    try {
      const img = clipboard.readImage();
      if (!img.isEmpty()) {
        const size = img.getSize();
        const sig = imageSignature(img);
        if (sig !== lastImageSig) {
          lastImageSig = sig;
          lastText = '';
          lastFileSig = '';
          const png = img.toPNG();
          if (png.length <= MAX_IMAGE_BYTES) {
            const thumb = img.resize({ width: 280 });
            push({
              kind: 'image',
              width: size.width,
              height: size.height,
              dataUrl: `data:image/png;base64,${png.toString('base64')}`,
              thumbUrl: `data:image/png;base64,${thumb.toPNG().toString('base64')}`,
            });
          }
        }
      }
    } catch {}
  };

  return {
    start() {
      try { lastText = (clipboard.readText() || '').trim(); } catch {}
      emit(false);
      timer = setInterval(poll, POLL_MS);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      persistPins();
      items = [];
    },
    getItems() { return items; },
    copy(index) {
      const item = items[index];
      if (!item) return false;
      try {
        if (item.kind === 'image') {
          const image = nativeImage.createFromDataURL(item.dataUrl);
          clipboard.writeImage(image);
          lastImageSig = imageSignature(image);
          lastText = lastFileSig = '';
        } else if (item.kind === 'files') {
          clipboard.writeText(item.paths.join('\n'));
          lastText = item.paths.join('\n');
        } else {
          clipboard.writeText(item.text);
          lastText = item.text;
          lastImageSig = lastFileSig = '';
        }
      } catch { return false; }
      items = [item, ...items.filter((i) => i !== item)];
      emit(false);
      return true;
    },
    togglePin(index) {
      const item = items[index];
      if (!item) return false;
      item.pinned = !item.pinned;
      if (item.pinned) items = [item, ...items.filter((i) => i !== item)];
      persistPins();
      emit(false);
      return true;
    },
    remove(index) {
      const item = items[index];
      if (!item) return;
      items = items.filter((i) => i !== item);
      persistPins();
      emit(false);
    },
    dragFile(index) {
      const item = items[index];
      if (!item) return null;
      if (item.kind === 'files') return item.paths.find((p) => fs.existsSync(p)) || null;
      if (item.kind === 'image') {
        try {
          const file = path.join(os.tmpdir(), `pockito-clip-${item.id}.png`);
          fs.writeFileSync(file, Buffer.from(item.dataUrl.split(',')[1], 'base64'));
          return file;
        } catch { return null; }
      }
      return null;
    },
    clear() {
      items = items.filter((i) => i.pinned);
      persistPins();
      emit(false);
    },
  };
}