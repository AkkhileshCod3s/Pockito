import { ICONS } from '../icons.js';
import { esc, h, timeAgo } from '../util.js';

export function create(ctx) {
  const el = h('div', 'view view--feed');
  el.innerHTML = `
    <div class="feed-top">
      <div class="feed-title">Pockito activity</div>
      <button class="btn btn--sm feed-clear">${ICONS.trash}<span>Clear all</span></button>
    </div>
    <div class="feed-note">Pockito's own feed — timers, reminders, captures and system events. Windows' notification center can't be mirrored without a native bridge.</div>
    <div class="feed-list"></div>`;

  const listEl = el.querySelector('.feed-list');

  function render() {
    const items = ctx.state.notifications || [];
    if (!items.length) {
      listEl.innerHTML = `<div class="view-empty"><div class="view-empty__icon">${ICONS.bell}</div><div class="view-empty__text">All quiet. Timer finishes, reminders and screenshots will show up here.</div></div>`;
      return;
    }
    listEl.innerHTML = items.map((n) => `
      <div class="feed-item${n.read ? '' : ' is-unread'}" data-id="${n.id}">
        <span class="feed-item__dot"></span>
        <div class="feed-item__body">
          <div class="feed-item__title">${esc(n.title)}</div>
          ${n.body ? `<div class="feed-item__text">${esc(n.body)}</div>` : ''}
          <div class="feed-item__meta">${esc(n.app || 'Pockito')} · ${esc(timeAgo(n.time))}</div>
        </div>
        <button class="iconbtn feed-item__x" title="Dismiss">${ICONS.x}</button>
      </div>`).join('');
    listEl.querySelectorAll('.feed-item__x').forEach((btn) => {
      btn.addEventListener('click', () => ctx.host.feedRemove(Number(btn.closest('.feed-item').dataset.id)));
    });
  }

  el.querySelector('.feed-clear').addEventListener('click', () => { ctx.host.feedClear(); ctx.toast('Feed cleared'); });

  ctx.host.feedReadAll();
  render();

  return {
    el,
    onState(patch) { if ('notifications' in patch) render(); },
    destroy() {},
  };
}