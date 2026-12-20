import { loadStore, saveStore } from './store.js';

const MAX_REMINDERS = 80;

// Parses a simple time out of free text: "call mum 6pm", "standup 9:30am
// tomorrow", "stretch in 20 min", "email boss 18:00". Returns null when no
// time is found so the UI can ask for one.
export function parseReminder(raw) {
  const text = String(raw || '').trim().slice(0, 200);
  if (!text) return null;
  const now = new Date();
  let at = null;
  let label = text;
  const tomorrow = /\btomorrow\b/i.test(text);
  if (tomorrow) label = label.replace(/\btomorrow\b/i, '').trim();

  let m = text.match(/\bin\s+(\d{1,3})\s*(minutes?|mins?|m|hours?|hrs?|h)\b/i);
  if (m) {
    const n = Math.min(720, parseInt(m[1], 10));
    const mins = /^h/i.test(m[2]) ? n * 60 : n;
    at = new Date(now.getTime() + mins * 60000);
    label = label.replace(m[0], '').trim();
  }
  if (!at) {
    m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
    if (m) {
      if (+m[1] < 1 || +m[1] > 12 || +m[2] > 59) return null;
      let h = parseInt(m[1], 10) % 12;
      if (/pm/i.test(m[3])) h += 12;
      const min = m[2] ? Math.min(59, parseInt(m[2], 10)) : 0;
      at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (tomorrow ? 1 : 0), h, min);
      if (at <= now) at.setDate(at.getDate() + 1);
      label = label.replace(m[0], '').trim();
    }
  }
  if (!at) {
    m = text.match(/\b(\d{1,2}):(\d{2})\b/);
    if (m) {
      if (+m[1] > 23 || +m[2] > 59) return null;
      const h = parseInt(m[1], 10);
      const min = Math.min(59, parseInt(m[2], 10));
      at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (tomorrow ? 1 : 0), h, min);
      if (at <= now) at.setDate(at.getDate() + 1);
      label = label.replace(m[0], '').trim();
    }
  }
  if (!at) return null;
  label = label.replace(/\s+at\s*$/i, '').replace(/\s{2,}/g, ' ').trim() || 'Reminder';
  return { label, at: at.getTime() };
}

export function createReminders(onFire) {
  let items = loadStore('reminders', []);
  if (!Array.isArray(items)) items = [];
  items = items.filter((item) => Number.isSafeInteger(item?.id));
  let nextId = items.reduce((m, i) => Math.max(m, i.id || 0), 0) + 1;
  let timer = null;

  const persist = () => saveStore('reminders', items);

  const check = () => {
    const now = Date.now();
    let changed = false;
    for (const r of items) {
      if (!r.done && r.at <= now) {
        r.done = true;
        changed = true;
        onFire(r);
      }
    }
    // Prune fired reminders older than a day.
    const before = items.length;
    items = items.filter((r) => !r.done || now - r.at < 86400000);
    if (changed || items.length !== before) persist();
  };

  return {
    start() {
      check();
      timer = setInterval(check, 10000);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    list() {
      return [...items].sort((a, b) => a.at - b.at);
    },
    add(text) {
      const parsed = parseReminder(text);
      if (!parsed) return { ok: false, error: 'No time found — try “call mum 6pm” or “in 20 min”' };
      const item = { id: nextId++, label: parsed.label, at: parsed.at, done: false, created: Date.now() };
      items = [...items, item].slice(-MAX_REMINDERS);
      persist();
      return { ok: true, data: item };
    },
    remove(id) {
      items = items.filter((r) => r.id !== id);
      persist();
    },
  };
}