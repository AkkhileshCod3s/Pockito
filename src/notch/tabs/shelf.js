import { ICONS } from '../icons.js';
import { esc, h } from '../util.js';

const EXT_COLORS = {
  pdf: '#ef5350', doc: '#42a5f5', docx: '#42a5f5', txt: '#9e9e9e', md: '#9e9e9e',
  png: '#ab47bc', jpg: '#ab47bc', jpeg: '#ab47bc', gif: '#ab47bc', webp: '#ab47bc',
  mp3: '#26c6da', wav: '#26c6da', mp4: '#ff7043', mkv: '#ff7043', mov: '#ff7043',
  zip: '#ffa726', rar: '#ffa726', '7z': '#ffa726', exe: '#66bb6a', msi: '#66bb6a',
  xls: '#66bb6a', xlsx: '#66bb6a', csv: '#66bb6a', ppt: '#ff7043', pptx: '#ff7043',
};

export function create(ctx) {
  const el = h('div', 'view view--shelf');
  el.innerHTML = `
    <div class="view-head">
      <div class="view-head__title">File shelf</div>
      <div class="view-head__sub">Drop files anywhere on the panel to stash them. Drag a chip out to drop it into another app.</div>
    </div>
    <div class="shelf-actions">
      <button class="btn shelf-copy">${ICONS.copy}<span>Copy all to…</span></button>
      <button class="btn shelf-move">${ICONS.swap}<span>Move all to…</span></button>
      <button class="btn shelf-clear">${ICONS.trash}<span>Clear</span></button>
    </div>
    <div class="shelf-drop">
      <div class="shelf-drop__inner">
        <div class="shelf-chips"></div>
        <div class="shelf-empty">
          <div class="shelf-empty__icon">${ICONS.shelf}</div>
          <div>Drop files here</div>
          <div class="shelf-empty__sub">Up to 12 files. Paths only — nothing is copied until you ask.</div>
        </div>
      </div>
    </div>`;

  const chipsEl = el.querySelector('.shelf-chips');
  const emptyEl = el.querySelector('.shelf-empty');
  const dropZone = el.querySelector('.shelf-drop');

  function render() {
    const items = ctx.state.shelf || [];
    emptyEl.hidden = items.length > 0;
    chipsEl.innerHTML = items.map((it) => {
      const color = EXT_COLORS[it.ext] || 'var(--accent-ink)';
      return `<div class="shelf-chip" data-id="${it.id}" draggable="true" title="${esc(it.path)}">
        <span class="shelf-chip__ext" style="--ext-color:${color}">${esc((it.ext || 'file').slice(0, 4).toUpperCase())}</span>
        <span class="shelf-chip__name">${esc(it.name)}</span>
        <button class="shelf-chip__x" title="Remove">${ICONS.x}</button>
      </div>`;
    }).join('');
    chipsEl.querySelectorAll('.shelf-chip').forEach((chip) => {
      const id = Number(chip.dataset.id);
      chip.querySelector('.shelf-chip__x').addEventListener('click', (e) => {
        e.stopPropagation();
        ctx.host.removeShelf(id);
      });
      chip.addEventListener('dblclick', () => ctx.host.revealShelf(id));
      chip.addEventListener('dragstart', (e) => {
        e.preventDefault();
        ctx.host.dragShelf(id);
      });
    });
    el.querySelectorAll('.shelf-actions .btn').forEach((b) => { b.disabled = !items.length; });
  }

  async function transfer(mode) {
    const ids = (ctx.state.shelf || []).map((i) => i.id);
    if (!ids.length) return;
    const res = await ctx.host.transferShelf(mode, ids);
    if (res?.ok) ctx.toast(`${mode === 'copy' ? 'Copied' : 'Moved'} ${res.data.done} file${res.data.done === 1 ? '' : 's'}`);
    else if (res?.error && res.error !== 'cancelled') ctx.toast(res.error);
  }

  el.querySelector('.shelf-copy').addEventListener('click', () => transfer('copy'));
  el.querySelector('.shelf-move').addEventListener('click', () => transfer('move'));
  el.querySelector('.shelf-clear').addEventListener('click', () => { ctx.host.clearShelf(); ctx.toast('Shelf cleared'); });

  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('is-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('is-over'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('is-over');
    const paths = [...(e.dataTransfer?.files || [])].map((f) => {
      try { return ctx.host.getPathForFile(f); } catch { return ''; }
    }).filter(Boolean);
    if (paths.length) ctx.host.addShelfFiles(paths);
  });

  render();

  return {
    el,
    onState(patch) { if ('shelf' in patch) render(); },
    destroy() {},
  };
}