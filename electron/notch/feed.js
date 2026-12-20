import { loadStore, saveStore } from './store.js';

const MAX_ITEMS = 40;

// Pockito's own notification feed (timers, reminders, battery, captures…).
// Windows' notification center cannot be read reliably without a native UWP
// bridge, so this in-app feed backs the Notifications tab and the pill badge.
export function createFeed(onChange, onAdd) {
  let items = loadStore('feed', []);
  if (!Array.isArray(items)) items = [];
  items = items.filter((item) => Number.isSafeInteger(item?.id));
  let nextId = items.reduce((m, i) => Math.max(m, i.id || 0), 0) + 1;

  const unread = () => items.filter((i) => !i.read).length;
  const emit = () => onChange(items, unread());

  return {
    get items() { return items; },
    get unread() { return unread(); },
    add(title, body = '', app = 'Pockito') {
      const entry = { id: nextId++, title: String(title).slice(0, 120), body: String(body).slice(0, 300), app, time: Date.now(), read: false };
      items = [entry, ...items].slice(0, MAX_ITEMS);
      saveStore('feed', items);
      emit();
      onAdd?.(entry);
    },
    markAllRead() {
      let changed = false;
      for (const i of items) if (!i.read) { i.read = true; changed = true; }
      if (changed) { saveStore('feed', items); emit(); }
    },
    remove(id) {
      items = items.filter((i) => i.id !== id);
      saveStore('feed', items);
      emit();
    },
    clear() {
      items = [];
      saveStore('feed', items);
      emit();
    },
    emit,
  };
}