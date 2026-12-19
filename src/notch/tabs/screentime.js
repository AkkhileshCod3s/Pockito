import { ICONS } from '../icons.js';
import { esc, h, fmtDuration } from '../util.js';

export function create(ctx) {
  const el = h('div', 'view view--screentime');
  el.innerHTML = `
    <div class="st-top">
      <div class="st-tabs">
        <button class="chipbtn is-active" data-range="today">Today</button>
        <button class="chipbtn" data-range="week">7 days</button>
      </div>
      <div class="st-total"></div>
      <button class="iconbtn st-refresh" title="Refresh">${ICONS.refresh}</button>
    </div>
    <div class="st-chart"></div>
    <div class="st-legend"><span><i class="dot dot--active"></i>Active</span><span><i class="dot dot--bg"></i>Background</span></div>
    <div class="st-apps"></div>
    <div class="st-note">Tracked from the OS foreground window while Pockito runs. Idle over 5 minutes is ignored.</div>`;

  const chart = el.querySelector('.st-chart');
  const appsEl = el.querySelector('.st-apps');
  const totalEl = el.querySelector('.st-total');
  let range = 'today';
  let data = null;

  function bar(label, active, background, max) {
    const aPct = max ? (active / max) * 100 : 0;
    const bPct = max ? (background / max) * 100 : 0;
    return `<div class="st-bar-row">
      <span class="st-bar-row__label" title="${esc(label)}">${esc(label)}</span>
      <span class="st-bar-row__track">
        <span class="st-bar-row__active" style="width:${aPct.toFixed(1)}%"></span><span class="st-bar-row__bg" style="width:${bPct.toFixed(1)}%"></span>
      </span>
      <span class="st-bar-row__time">${fmtDuration(active + background)}</span>
    </div>`;
  }

  function render() {
    if (!data) return;
    if (range === 'today') {
      const apps = data.today || [];
      const total = apps.reduce((s, a) => s + a.active + a.background, 0);
      totalEl.textContent = total ? `${fmtDuration(total)} tracked` : '';
      if (!apps.length) {
        chart.innerHTML = '<div class="widget__loading">No usage recorded yet today — keep Pockito running.</div>';
        appsEl.innerHTML = '';
        return;
      }
      const max = Math.max(...apps.map((a) => a.active + a.background), 1);
      chart.innerHTML = apps.slice(0, 10).map((a) => bar(a.name, a.active, a.background, max)).join('');
      appsEl.innerHTML = '';
    } else {
      const days = data.days || [];
      const total = days.reduce((s, d) => s + d.total, 0);
      totalEl.textContent = total ? `${fmtDuration(total)} this week` : '';
      if (!days.length) {
        chart.innerHTML = '<div class="widget__loading">No history yet.</div>';
        appsEl.innerHTML = '';
        return;
      }
      const max = Math.max(...days.map((d) => d.total), 1);
      chart.innerHTML = `<div class="st-days">${days.map((d) => `
        <div class="st-day">
          <span class="st-day__col" title="${fmtDuration(d.total)}"><span style="height:${((d.total / max) * 100).toFixed(1)}%"></span></span>
          <span class="st-day__label">${esc(d.label)}</span>
        </div>`).join('')}</div>`;
      const week = (data.week || []).slice(0, 8);
      const wmax = Math.max(...week.map((a) => a.active + a.background), 1);
      appsEl.innerHTML = week.length
        ? `<div class="st-apps-head">Top apps this week</div>${week.map((a) => bar(a.name, a.active, a.background || 0, wmax)).join('')}`
        : '';
    }
  }

  async function refresh() {
    try { data = await ctx.host.screenTime(); } catch { data = null; }
    render();
  }

  el.querySelectorAll('.st-tabs .chipbtn').forEach((btn) => {
    btn.addEventListener('click', () => {
      range = btn.dataset.range;
      el.querySelectorAll('.st-tabs .chipbtn').forEach((b) => b.classList.toggle('is-active', b === btn));
      render();
    });
  });
  el.querySelector('.st-refresh').addEventListener('click', refresh);

  refresh();
  const poll = setInterval(refresh, 30000);

  return {
    el,
    onState() {},
    destroy() { clearInterval(poll); },
  };
}