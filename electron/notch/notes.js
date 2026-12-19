import { loadStore, saveStore } from './store.js';

const MAX_NOTES = 60;

export function createNotes() {
  let notes = loadStore('notes', []);
  if (!Array.isArray(notes)) notes = [];
  let nextId = notes.reduce((m, n) => Math.max(m, n.id || 0), 0) + 1;

  const persist = () => saveStore('notes', notes);

  return {
    list() {
      return [...notes].sort((a, b) => (b.updated || 0) - (a.updated || 0));
    },
    save(note) {
      if (!note || typeof note !== 'object') return null;
      const title = String(note.title ?? '').slice(0, 120);
      const body = String(note.body ?? '').slice(0, 20000);
      const now = Date.now();
      let existing = note.id != null ? notes.find((n) => n.id === note.id) : null;
      if (existing) {
        existing.title = title;
        existing.body = body;
        existing.updated = now;
      } else {
        existing = { id: nextId++, title, body, created: now, updated: now };
        notes = [existing, ...notes].slice(0, MAX_NOTES);
      }
      persist();
      return existing;
    },
    remove(id) {
      notes = notes.filter((n) => n.id !== id);
      persist();
    },
  };
}