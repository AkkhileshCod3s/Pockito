import { ICONS } from '../icons.js';
import { esc, h, timeAgo } from '../util.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'text', label: 'Text' },
  { id: 'link', label: 'Links' },
  { id: 'image', label: 'Images' },
  { id: 'files', label: 'Files' },
];

export function create(ctx) {
  const el = h('div', 'view view--clipboard');
  el.innerHTML = `
    <div class="clip-top">
      <div class="clip-filters">${FILTERS.map((f) => `<button class="chipbtn${f.id === 'all' ? ' is-active' : ''}" data-f="${f.id}">${f.label}</button>`).join('')}</div>
      <button class="btn btn--sm clip-clear">${ICONS.trash}<span>Clear</span></button>
    </div>
    <div class="clip-search">
      <span class="searchbar__icon">${ICONS.search}</span>
      <input class="clip-search__input" type="text" placeholder="Filter history…" spellcheck="false">
    </div>
    <div class="clip-list"></div>`;

  const listEl = el.querySelector('.clip-list');
  const searchInput = el.querySelector('.clip-search__input');
  let filter = 'all';

  function itemMatches(it) {
    if (filter !== 'all' && it.kind !== filter) return false;
    const q = searchInput.value.trim().toLowerCase();
    if (!q) return true;
    if (it.kind === 'files') return (it.paths || []).some((p) => p.toLowerCase().includes(q));
    if (it.kind === 'image') return 'image'.includes(q);
    return (it.text || '').toLowerCase().includes(q);
  }

  function bodyFor(it) {
    if (it.kind === 'image') {
      return `<img class="clip-item__img" src="${it.thumbUrl || it.dataUrl}" alt="Copied image" draggable="false">
        <span class="clip-item__dim">${it.width}×${it.height}</span>`;
    }
    if (it.kind === 'files') {
      return `<span class="clip-item__files">${(it.paths || []).slice(0, 3).map((p) => `<span class="clip-item__file">${ICONS.file} ${esc(p.split(/[\\/]/).pop())}</span>`).join('')}
        ${it.paths.length > 3 ? `<span class="clip-item__more">+${it.paths.length - 3} more</span>` : ''}</span>`;
    }
    const icon = it.kind === 'link' ? ICONS.link : ICONS.copy;
    return `<span class="clip-item__icon">${icon}</span><span class="clip-item__text">${esc((it.text || '').slice(0, 220))}</span>`;
  }

  function render() {
    const items = ctx.state.clipboard || [];
    const visible = items.map((it, index) => ({ it, index })).filter(({ it }) => itemMatches(it));
    if (!visible.length) {
      listEl.innerHTML = `<div class="view-empty"><div class="view-empty__text">${items.length ? 'Nothing matches this filter.' : 'Copy something — text, links, images or files — and it lands here.'}</div></div>`;
      return;
    }
    listEl.innerHTML = visible.map(({ it, index }) => `
      <div class="clip-item${it.pinned ? ' is-pinned' : ''}" data-index="${index}"${it.kind === 'image' || it.kind === 'files' ? ' draggable="true"' : ''}>
        <div class="clip-item__body">${bodyFor(it)}</div>
        <div class="clip-item__side">
          <span class="clip-item__time">${esc(timeAgo(it.time))}</span>
          <div class="clip-item__btns">
            <button class="iconbtn clip-copy" title="Copy again">${ICONS.copy}</button>
            <button class="iconbtn clip-pin${it.pinned ? ' is-on' : ''}" title="${it.pinned ? 'Unpin' : 'Pin'}">${ICONS.pin}</button>
            <button class="iconbtn clip-del" title="Remove">${ICONS.x}</button>
          </div>
        </div>
      </div>`).join('');
    listEl.querySelectorAll('.clip-item').forEach((row) => {
      const index = Number(row.dataset.index);
      row.querySelector('.clip-copy').addEventListener('click', async () => {
        const ok = await ctx.host.copyClipboard(index);
        ctx.toast(ok ? 'Copied to clipboard' : 'Could not copy');
      });
      row.querySelector('.clip-pin').addEventListener('click', () => ctx.host.pinClipboard(index));
      row.querySelector('.clip-del').addEventListener('click', () => ctx.host.removeClipboard(index));
      row.addEventListener('dragstart', (e) => {
        e.preventDefault();
        ctx.host.dragClipboard(index);
      });
      row.querySelector('.clip-item__body').addEventListener('dblclick', async () => {
        const it = items[index];
        if (it?.kind === 'link') ctx.host.openExternal(it.text);
        else await ctx.host.copyClipboard(index);
      });
    });
  }

  el.querySelectorAll('.clip-filters .chipbtn').forEach((btn) => {
    btn.addEventListener('click', () => {
      filter = btn.dataset.f;
      el.querySelectorAll('.clip-filters .chipbtn').forEach((b) => b.classList.toggle('is-active', b === btn));
      render();
    });
  });
  searchInput.addEventListener('input', render);
  el.querySelector('.clip-clear').addEventListener('click', () => { ctx.host.clearClipboard(); ctx.toast('History cleared — pins kept'); });

  render();

  return {
    el,
    onState(patch) { if ('clipboard' in patch) render(); },
    destroy() {},
  };
}