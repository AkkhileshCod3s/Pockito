import { loadStore, saveStore } from './store.js';

const MAX_NOTES = 60;

export function createNotes() {
  let notes = loadStore('notes', []);
  if (!Array.isArray(notes)) notes = [];
  notes = notes.filter((item) => Number.isSafeInteger(item?.id));
  notes = notes.map((n) => ({ ...n, title: String(n.title ?? ''), body: String(n.body ?? '') }));
  let nextId = notes.reduce((m, n) => Math.max(m, n.id || 0), 0) + 1;

  return {
    list() {
      return [...notes].sort((a, b) => (b.updated || 0) - (a.updated || 0));
    },
    save(note) {
      if (!note || typeof note !== 'object') return null;
      const title = String(note.title ?? '').slice(0, 120);
      const body = String(note.body ?? '').slice(0, 20000);
      const now = Date.now();
      const existing = notes.find((n) => n.id === note.id);
      if (note.id != null && !existing) return null;
      const saved = { ...(existing || { id: nextId++, created: now }), title, body, updated: now };
      const next = existing ? notes.map((n) => n === existing ? saved : n)
        : [saved, ...notes].slice(0, MAX_NOTES);
      if (!saveStore('notes', next)) return null;
      notes = next;
      return saved;
    },
    remove(id) {
      const next = notes.filter((n) => n.id !== id);
      if (!saveStore('notes', next)) return false;
      notes = next;
      return true;
    },
  };
}