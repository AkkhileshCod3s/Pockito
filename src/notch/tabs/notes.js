import { ICONS } from '../icons.js';
import { esc, h, debounce, timeAgo } from '../util.js';

export function create(ctx) {
  const el = h('div', 'view view--notes');
  el.innerHTML = `
    <div class="notes">
      <div class="notes__side">
        <button class="btn btn--accent notes__new">${ICONS.plus}<span>New note</span></button>
        <div class="notes__list"></div>
      </div>
      <div class="notes__editor">
        <div class="notes__editor-head">
          <input class="notes__title" type="text" placeholder="Title" spellcheck="false">
          <button class="iconbtn notes__del" title="Delete note">${ICONS.trash}</button>
        </div>
        <textarea class="notes__body" placeholder="Write something… saved automatically." spellcheck="false"></textarea>
        <div class="notes__status"></div>
      </div>
    </div>`;

  const listEl = el.querySelector('.notes__list');
  const titleEl = el.querySelector('.notes__title');
  const bodyEl = el.querySelector('.notes__body');
  const statusEl = el.querySelector('.notes__status');
  const delBtn = el.querySelector('.notes__del');
  const editor = el.querySelector('.notes__editor');

  let notes = [];
  let currentId = null;
  let dirty = false;

  function renderList() {
    if (!notes.length) {
      listEl.innerHTML = '<div class="notes__empty">No notes yet.</div>';
      return;
    }
    listEl.innerHTML = notes.map((n) => `
      <button class="note-item${n.id === currentId ? ' is-active' : ''}" data-id="${n.id}">
        <span class="note-item__title">${esc(n.title || 'Untitled')}</span>
        <span class="note-item__snippet">${esc((n.body || '').slice(0, 60).replace(/\n/g, ' '))}</span>
        <span class="note-item__time">${esc(timeAgo(n.updated))}</span>
      </button>`).join('');
    listEl.querySelectorAll('.note-item').forEach((btn) => {
      btn.addEventListener('click', () => { flush(); select(Number(btn.dataset.id)); });
    });
  }

  function select(id) {
    currentId = id;
    const n = notes.find((x) => x.id === id);
    editor.classList.toggle('is-open', !!n);
    titleEl.value = n?.title || '';
    bodyEl.value = n?.body || '';
    statusEl.textContent = n ? `Saved ${timeAgo(n.updated)}` : '';
    dirty = false;
    renderList();
  }

  const save = debounce(async () => {
    if (!dirty) return;
    dirty = false;
    const saved = await ctx.host.notesSave({ id: currentId, title: titleEl.value, body: bodyEl.value });
    if (saved) {
      currentId = saved.id;
      const i = notes.findIndex((n) => n.id === saved.id);
      if (i >= 0) notes[i] = saved; else notes.unshift(saved);
      notes.sort((a, b) => b.updated - a.updated);
      statusEl.textContent = 'Saved just now';
      renderList();
    }
  }, 600);

  function flush() { save.cancel(); saveImmediate(); }
  async function saveImmediate() {
    if (!dirty) return;
    dirty = false;
    const saved = await ctx.host.notesSave({ id: currentId, title: titleEl.value, body: bodyEl.value });
    if (saved) {
      currentId = saved.id;
      const i = notes.findIndex((n) => n.id === saved.id);
      if (i >= 0) notes[i] = saved; else notes.unshift(saved);
    }
  }

  const markDirty = () => { dirty = true; statusEl.textContent = 'Saving…'; save(); };
  titleEl.addEventListener('input', markDirty);
  bodyEl.addEventListener('input', markDirty);

  el.querySelector('.notes__new').addEventListener('click', async () => {
    await saveImmediate();
    const saved = await ctx.host.notesSave({ title: '', body: '' });
    if (saved) { notes.unshift(saved); select(saved.id); titleEl.focus(); }
  });

  delBtn.addEventListener('click', async () => {
    if (currentId == null) return;
    save.cancel();
    dirty = false;
    ctx.host.notesDelete(currentId);
    notes = notes.filter((n) => n.id !== currentId);
    select(notes[0]?.id ?? null);
    ctx.toast('Note deleted');
  });

  (async () => {
    try { notes = (await ctx.host.notesList()) || []; } catch { notes = []; }
    select(notes[0]?.id ?? null);
    if (!notes.length) editor.classList.add('is-open');
  })();

  return {
    el,
    onState() {},
    destroy() { save.cancel(); saveImmediate(); },
  };
}