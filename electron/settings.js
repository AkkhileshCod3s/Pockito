import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

export const SIZES = { small: 95, medium: 130, large: 175 };
const OLD_SIZES = { 150: 'small', 210: 'medium', 290: 'large' };
export const MOBS = { bluefish: 'Blue Fish', wolf: 'Wolf', guineapig: 'Guinea Pig', bunny: 'Bunny', duckling: 'Duckling', wraith: 'Wraith' };

export const MAX_PET_NAME = 16;

/** Keeps letters (any language, including their vowel/combining marks), numbers, spaces, - and '. Used for every pet name. */
export function cleanPetName(raw) {
  if (typeof raw !== 'string') return '';
  const name = raw
    .replace(/[^\p{L}\p{M}\p{N} '\-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PET_NAME)
    .trim();
  // A name needs at least one real letter or number (not only marks, dashes or quotes).
  return /[\p{L}\p{N}]/u.test(name) ? name : '';
}

export const DEFAULT_NOTCH_ACCENT = '#4da3ff';

export function cleanHexColor(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toLowerCase()}`;
  return null;
}

export const DEFAULTS = {
  mob: 'bluefish',
  petSize: SIZES.medium,
  autoWalk: true,
  walkSpeed: 1,
  idleSleepMin: 5,
  openAtLogin: false,
  aiEnabled: false,
  notchEnabled: true,
  notchAccent: DEFAULT_NOTCH_ACCENT,
  dockEnabled: false,
  petHidden: false,
  petNames: {}, // one custom name per pet, e.g. { bluefish: 'Bubbles' }
};

const file = () => path.join(app.getPath('userData'), 'settings.json');

export function loadSettings() {
  let stored = {};
  const currentPath = file();
  if (fs.existsSync(currentPath)) {
    try {
      stored = JSON.parse(fs.readFileSync(currentPath, 'utf8'));
    } catch {
      stored = {};
    }
  } else {
    // Migration: check old app userData folder
    try {
      const oldPath = path.join(app.getPath('appData'), 'minecraft_pet_v2', 'settings.json');
      if (fs.existsSync(oldPath)) {
        stored = JSON.parse(fs.readFileSync(oldPath, 'utf8'));
      }
    } catch {}
  }

  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) stored = {};
  // Migrate legacy mob names
  if (stored.mob === 'bee') stored.mob = 'bluefish';
  else if (stored.mob === 'axolotl') stored.mob = 'wolf';

  const settings = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) if (key in stored) settings[key] = stored[key];
  for (const [key, value] of Object.entries(DEFAULTS)) {
    if (typeof value === 'boolean' && typeof settings[key] !== 'boolean') settings[key] = value;
  }
  if (!Number.isFinite(settings.walkSpeed) || settings.walkSpeed <= 0) settings.walkSpeed = DEFAULTS.walkSpeed;
  if (!Number.isFinite(settings.idleSleepMin) || settings.idleSleepMin < 0) settings.idleSleepMin = DEFAULTS.idleSleepMin;
  if (typeof settings.mob !== 'string' || !Object.hasOwn(MOBS, settings.mob)) settings.mob = DEFAULTS.mob;
  // Pet names: keep only known pets with a valid, cleaned name.
  const names = {};
  if (settings.petNames && typeof settings.petNames === 'object') {
    for (const key of Object.keys(MOBS)) {
      const name = cleanPetName(settings.petNames[key]);
      if (name) names[key] = name;
    }
  }
  settings.petNames = names;
  // Move users who saved an old size preset onto the matching new one.
  if (typeof settings.petSize === 'string' && /^\d+$/.test(settings.petSize)) settings.petSize = Number(settings.petSize);
  if (!Number.isFinite(settings.petSize) || settings.petSize <= 0 || settings.petSize > 10000) settings.petSize = DEFAULTS.petSize;
  if (Object.hasOwn(OLD_SIZES, settings.petSize)) settings.petSize = SIZES[OLD_SIZES[settings.petSize]];
  settings.notchAccent = cleanHexColor(settings.notchAccent) || DEFAULT_NOTCH_ACCENT;
  return settings;
}

export function saveSettings(settings) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
  fs.renameSync(tmp, file());
}
