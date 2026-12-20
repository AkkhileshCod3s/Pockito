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
          <input class="notes__title" maxlength="120" type="text" placeholder="Title" spellcheck="false">
          <button class="iconbtn notes__del" title="Delete note">${ICONS.trash}</button>
        </div>
        <textarea class="notes__body" maxlength="20000" placeholder="Write something… saved automatically." spellcheck="false"></textarea>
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
      btn.addEventListener('click', () => navigate(() => select(Number(btn.dataset.id))));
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
    delBtn.disabled = !n;
    renderList();
  }

  let pending = null;
  const save = debounce(flush, 600);

  async function flush() {
    save.cancel();
    if (pending) {
      if (!await pending) return false;
      return flush();
    }
    if (!dirty) return true;
    dirty = false;
    pending = saveCurrent();
    try { return await pending; }
    finally { pending = null; }
  }

  async function saveCurrent() {
    try {
      const saved = await ctx.host.notesSave({ id: currentId, title: titleEl.value, body: bodyEl.value });
      if (saved) {
        currentId = saved.id;
        delBtn.disabled = false;
        notes = [saved, ...notes.filter((n) => n.id !== saved.id)].slice(0, 60);
        if (!dirty) statusEl.textContent = 'Saved just now';
        renderList();
        return true;
      }
    } catch {}
    dirty = true;
    statusEl.textContent = 'Could not save note';
    ctx.toast('Could not save note');
    return false;
  }

  async function navigate(action) {
    if (el.inert) return;
    el.inert = true;
    try {
      if (await flush()) await action();
    } catch {
      ctx.toast('Could not update notes');
    } finally {
      el.inert = false;
    }
  }

  const markDirty = () => { dirty = true; statusEl.textContent = 'Saving…'; save(); };
  titleEl.addEventListener('input', markDirty);
  bodyEl.addEventListener('input', markDirty);

  el.querySelector('.notes__new').addEventListener('click', async () => {
    await navigate(async () => {
      const saved = await ctx.host.notesSave({ title: '', body: '' });
      if (!saved) { ctx.toast('Could not create note'); return; }
      // The store evicts by creation order, while this list is sorted by edit time.
      notes = notes.length >= 60 ? await ctx.host.notesList() : [saved, ...notes];
      select(saved.id);
    });
    titleEl.focus();
  });

  delBtn.addEventListener('click', () => {
    if (currentId == null) return;
    navigate(async () => {
      if (!await ctx.host.notesDelete(currentId)) { ctx.toast('Could not delete note'); return; }
      notes = notes.filter((n) => n.id !== currentId);
      select(notes[0]?.id ?? null);
      ctx.toast('Note deleted');
    });
  });

  el.inert = true;
  (async () => {
    try { notes = (await ctx.host.notesList()) || []; }
    catch { ctx.toast('Could not load notes'); return; }
    select(notes[0]?.id ?? null);
    if (!notes.length) editor.classList.add('is-open');
    el.inert = false;
  })();

  return {
    el,
    onState() {},
    destroy() { flush(); },
  };
}