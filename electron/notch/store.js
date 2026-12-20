import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

// Small JSON documents in userData, one file per feature. Writes are atomic
// (tmp + rename) so a crash mid-save never corrupts the previous copy.
const file = (name) => path.join(app.getPath('userData'), `notch-${name}.json`);

export function loadStore(name, fallback) {
  try {
    const p = file(name);
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {}
  return fallback;
}

export function saveStore(name, data) {
  try {
    const p = file(name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, p);
    return true;
  } catch (err) {
    console.warn(`[Notch] could not persist ${name}:`, err.message);
    return false;
  }
}