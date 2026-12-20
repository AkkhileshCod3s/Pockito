import { ICONS } from '../icons.js';
import { esc, h, debounce } from '../util.js';

const KIND_LABEL = { app: 'Apps', setting: 'Settings', file: 'Files' };
const KIND_ICON = { app: ICONS.widgets, setting: ICONS.gear, file: ICONS.file };

export function create(ctx) {
  const el = h('div', 'view view--search');
  el.innerHTML = `
    <div class="searchbar">
      <span class="searchbar__icon">${ICONS.search}</span>
      <input class="searchbar__input" type="text" placeholder="Search apps, settings and files…" spellcheck="false" autocomplete="off">
      <span class="searchbar__kbd">Alt + Space</span>
    </div>
    <div class="search-results"></div>`;

  const input = el.querySelector('.searchbar__input');
  const results = el.querySelector('.search-results');
  let items = [];
  let selected = -1;
  let reqSeq = 0;

  if (!ctx.state.hotkeyOk) el.querySelector('.searchbar__kbd').textContent = '';

  function detailFor(it) {
    if (it.kind === 'file') return it.target;
    if (it.kind === 'setting') return 'Windows settings';
    return 'Application';
  }

  function render(list, emptyMsg) {
    items = list;
    selected = list.length ? 0 : -1;
    if (!list.length) {
      results.innerHTML = `<div class="view-empty"><div class="view-empty__text">${esc(emptyMsg)}</div></div>`;
      return;
    }
    let html = '';
    let lastGroup = '';
    list.forEach((it, i) => {
      const group = it.recent ? 'Recent' : (KIND_LABEL[it.kind] || 'Results');
      if (group !== lastGroup) {
        html += `<div class="search-group">${esc(group)}</div>`;
        lastGroup = group;
      }
      html += `<button class="search-item${i === selected ? ' is-selected' : ''}" data-i="${i}">
        <span class="search-item__icon">${it.recent ? ICONS.clock : (KIND_ICON[it.kind] || ICONS.file)}</span>
        <span class="search-item__body"><span class="search-item__name">${esc(it.name)}</span>
        <span class="search-item__detail">${esc(detailFor(it))}</span></span>
        <span class="search-item__go">${ICONS.chevronRight}</span>
      </button>`;
    });
    results.innerHTML = html;
    results.querySelectorAll('.search-item').forEach((btn) => {
      btn.addEventListener('click', () => launch(Number(btn.dataset.i)));
      btn.addEventListener('mousemove', () => select(Number(btn.dataset.i), false));
    });
  }

  function select(i, scroll = true) {
    if (i < 0 || i >= items.length) return;
    selected = i;
    results.querySelectorAll('.search-item').forEach((b, j) => b.classList.toggle('is-selected', j === i));
    if (scroll) results.querySelector(`.search-item[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  async function launch(i) {
    const it = items[i];
    if (!it) return;
    const res = await ctx.host.searchLaunch(it);
    if (res && res.ok === false) ctx.toast(res.error || 'Could not open that');
    else ctx.collapse();
  }

  const run = debounce(async () => {
    const q = input.value.trim();
    const seq = ++reqSeq;
    results.classList.add('is-loading');
    let res;
    try { res = await ctx.host.search(q); } catch { res = null; }
    if (seq !== reqSeq) return;
    results.classList.remove('is-loading');
    if (!res) { render([], 'Search unavailable'); return; }
    const list = q
      ? [...(res.apps || []), ...(res.settings || []), ...(res.files || [])]
      : (res.recents || []).map((r) => ({ ...r, recent: true }));
    render(list, q ? 'No matches' : 'Recent launches appear here — type to search apps, settings and files');
  }, 180);

  input.addEventListener('input', () => {
    reqSeq++;
    items = [];
    selected = -1;
    results.replaceChildren();
    run();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); select(Math.min(items.length - 1, selected + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(Math.max(0, selected - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (selected >= 0) launch(selected); }
  });

  run();
  const focusTimer = setTimeout(() => input.focus(), 60);

  return {
    el,
    onState() {},
    focusSearch() { input.focus(); input.select(); },
    destroy() { clearTimeout(focusTimer); run.cancel(); reqSeq++; },
  };
}