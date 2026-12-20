import { ICONS } from '../icons.js';
import { tabPoll, esc, h } from '../util.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function create(ctx) {
  const el = h('div', 'view view--calendar');
  el.innerHTML = `
    <div class="cal">
      <div class="cal__head">
        <button class="mbtn mbtn--sm cal__prev" title="Previous month">${ICONS.chevronLeft}</button>
        <div class="cal__month"></div>
        <button class="mbtn mbtn--sm cal__next" title="Next month">${ICONS.chevronRight}</button>
      </div>
      <div class="cal__grid"></div>
    </div>
    <div class="rem">
      <div class="rem__form">
        <input class="rem__input" type="text" placeholder='Add a reminder — “call mum 6pm”, “in 20 min”…' spellcheck="false">
        <button class="btn btn--accent rem__add">${ICONS.plus}<span>Add</span></button>
      </div>
      <div class="rem__list"></div>
    </div>`;

  const monthEl = el.querySelector('.cal__month');
  const grid = el.querySelector('.cal__grid');
  const remInput = el.querySelector('.rem__input');
  const remList = el.querySelector('.rem__list');

  const now = new Date();
  let viewY = now.getFullYear();
  let viewM = now.getMonth();
  let reminders = [];

  function renderCal() {
    monthEl.textContent = `${MONTHS[viewM]} ${viewY}`;
    const first = new Date(viewY, viewM, 1);
    const startOffset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === viewY && today.getMonth() === viewM;
    let html = DAYS.map((d) => `<div class="cal__dow">${d}</div>`).join('');
    for (let i = 0; i < startOffset; i++) html += '<div class="cal__cell cal__cell--blank"></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const dayStart = new Date(viewY, viewM, d).getTime();
      const dayEnd = new Date(viewY, viewM, d + 1).getTime();
      const hasRem = reminders.some((r) => !r.done && r.at >= dayStart && r.at < dayEnd);
      const isToday = isCurrentMonth && d === today.getDate();
      html += `<div class="cal__cell${isToday ? ' is-today' : ''}">${d}${hasRem ? '<span class="cal__dot"></span>' : ''}</div>`;
    }
    grid.innerHTML = html;
  }

  function fmtWhen(ts) {
    const d = new Date(ts);
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === today.toDateString()) return `Today ${time}`;
    if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow ${time}`;
    return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`;
  }

  function renderReminders() {
    const upcoming = reminders.filter((r) => !r.done).sort((a, b) => a.at - b.at);
    if (!upcoming.length) {
      remList.innerHTML = '<div class="rem__empty">No reminders yet. They notify you here and on the pill.</div>';
      return;
    }
    remList.innerHTML = upcoming.map((r) => `
      <div class="rem-item" data-id="${esc(r.id)}">
        <span class="rem-item__bell">${ICONS.bell}</span>
        <span class="rem-item__body">
          <span class="rem-item__label">${esc(r.label)}</span>
          <span class="rem-item__when">${esc(fmtWhen(r.at))}</span>
        </span>
        <button class="iconbtn rem-item__del" title="Delete">${ICONS.x}</button>
      </div>`).join('');
    remList.querySelectorAll('.rem-item__del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        ctx.host.remindersDelete(btn.closest('.rem-item').dataset.id);
        await refresh();
      });
    });
  }

  async function refresh() {
    try { reminders = (await ctx.host.remindersList()) || []; } catch { reminders = []; }
    renderCal();
    renderReminders();
  }

  async function add() {
    const text = remInput.value.trim();
    if (!text) return;
    const res = await ctx.host.remindersAdd(text);
    if (!res?.ok) { ctx.toast(res?.error || 'Could not parse that reminder'); return; }
    remInput.value = '';
    ctx.toast(`Reminder set — ${fmtWhen(res.data.at)}`);
    await refresh();
  }

  el.querySelector('.rem__add').addEventListener('click', add);
  remInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  el.querySelector('.cal__prev').addEventListener('click', () => { viewM--; if (viewM < 0) { viewM = 11; viewY--; } renderCal(); });
  el.querySelector('.cal__next').addEventListener('click', () => { viewM++; if (viewM > 11) { viewM = 0; viewY++; } renderCal(); });

  renderCal();
  refresh();

  return {
    el,
    onState() {},
    ...tabPoll(refresh, 30000),
  };
}