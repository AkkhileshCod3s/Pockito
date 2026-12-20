import { ICONS, WEATHER_ICONS } from '../icons.js';
import { tabPoll, esc, h, fmtBytes, fmtTime } from '../util.js';

export function create(ctx) {
  const el = h('div', 'view view--widgets');
  el.innerHTML = `
    <div class="widget-grid">
      <div class="widget widget--weather">
        <div class="widget__head"><span>Weather</span><button class="iconbtn wx-refresh" title="Refresh">${ICONS.refresh}</button></div>
        <div class="wx-body"><div class="widget__loading">Locating…</div></div>
      </div>
      <div class="widget widget--timer">
        <div class="widget__head"><span>Timer</span><span class="timer-state"></span></div>
        <div class="timer-body">
          <div class="timer-display">0:00</div>
          <div class="timer-presets">
            <button class="chipbtn" data-min="5">5m</button>
            <button class="chipbtn" data-min="15">15m</button>
            <button class="chipbtn" data-min="25">25m</button>
            <button class="chipbtn" data-min="60">60m</button>
          </div>
          <div class="timer-actions">
            <button class="btn timer-toggle" disabled>${ICONS.pause}<span>Pause</span></button>
            <button class="btn timer-plus" disabled>${ICONS.plus}<span>5 min</span></button>
            <button class="btn timer-cancel" disabled>${ICONS.x}<span>Cancel</span></button>
          </div>
        </div>
      </div>
      <div class="widget widget--disks">
        <div class="widget__head"><span>Drives</span><button class="iconbtn disk-refresh" title="Refresh">${ICONS.refresh}</button></div>
        <div class="disk-body"><div class="widget__loading">Reading drives…</div></div>
      </div>
    </div>`;

  /* ---------- weather ---------- */
  const wxBody = el.querySelector('.wx-body');
  async function loadWeather(force) {
    wxBody.innerHTML = '<div class="widget__loading">Fetching weather…</div>';
    const res = await ctx.host.weather(force);
    if (!res?.ok) {
      wxBody.innerHTML = `<div class="widget__error">${esc(res?.error || 'Weather unavailable')}</div>`;
      return;
    }
    const w = res.data;
    const icon = WEATHER_ICONS[w.icon] || ICONS.cloud;
    wxBody.innerHTML = `
      <div class="wx-now">
        <span class="wx-now__icon">${icon}</span>
        <span class="wx-now__temp">${Math.round(w.temp)}°</span>
        <span class="wx-now__meta">
          <span class="wx-now__label">${esc(w.label)}</span>
          <span class="wx-now__city">${esc(w.city || '')}</span>
        </span>
      </div>
      <div class="wx-details">Feels ${Math.round(w.feels)}° · Humidity ${Math.round(w.humidity)}% · Wind ${Math.round(w.wind)} km/h</div>
      <div class="wx-days">${(w.days || []).slice(1, 4).map((d) => `
        <div class="wx-day">
          <span class="wx-day__name">${esc(new Date(d.date + 'T12:00').toLocaleDateString([], { weekday: 'short' }))}</span>
          <span class="wx-day__icon">${WEATHER_ICONS[d.icon] || ICONS.cloud}</span>
          <span class="wx-day__hi">${Math.round(d.max)}°</span>
          <span class="wx-day__lo">${Math.round(d.min)}°</span>
        </div>`).join('')}</div>
      <div class="widget__credit">Open-Meteo · location by IP</div>`;
  }
  el.querySelector('.wx-refresh').addEventListener('click', () => loadWeather(true));

  /* ---------- disks ---------- */
  const diskBody = el.querySelector('.disk-body');
  async function loadDisks() {
    const res = await ctx.host.disks();
    const drives = res?.ok ? (res.data?.drives || []) : [];
    if (!drives.length) {
      diskBody.innerHTML = `<div class="widget__error">${esc(res?.error || 'Drive info unavailable')}</div>`;
      return;
    }
    diskBody.innerHTML = drives.map((d) => {
      const pct = d.size > 0 ? Math.round(((d.size - d.free) / d.size) * 100) : 0;
      const name = d.label ? `${d.drive} ${d.label}` : d.drive;
      return `<div class="disk-row">
        <div class="disk-row__top"><span class="disk-row__name">${ICONS.drive} ${esc(name)}</span>
        <span class="disk-row__nums">${fmtBytes(d.size - d.free)} used of ${fmtBytes(d.size)}</span></div>
        <div class="bar"><div class="bar__fill${pct > 90 ? ' is-danger' : pct > 75 ? ' is-warn' : ''}" style="width:${pct}%"></div></div>
      </div>`;
    }).join('');
  }
  el.querySelector('.disk-refresh').addEventListener('click', loadDisks);

  /* ---------- timer ---------- */
  const display = el.querySelector('.timer-display');
  const stateEl = el.querySelector('.timer-state');
  const toggleBtn = el.querySelector('.timer-toggle');
  const plusBtn = el.querySelector('.timer-plus');
  const cancelBtn = el.querySelector('.timer-cancel');

  let controlState;
  function renderTimer() {
    const t = ctx.timer.status();
    const time = fmtTime(t.remainingSec);
    if (display.textContent !== time) display.textContent = time;
    const key = [t.running, t.paused, t.totalMin].join('/');
    if (controlState === key) return;
    controlState = key;
    display.classList.toggle('is-live', t.running);
    stateEl.textContent = t.running ? (t.paused ? 'Paused' : 'Running') : '';
    toggleBtn.disabled = !t.running;
    plusBtn.disabled = !t.running;
    cancelBtn.disabled = !t.running;
    toggleBtn.innerHTML = t.paused ? `${ICONS.play}<span>Resume</span>` : `${ICONS.pause}<span>Pause</span>`;
    el.querySelectorAll('.chipbtn').forEach((b) => b.classList.toggle('is-active', t.running && t.totalMin === Number(b.dataset.min)));
  }

  el.querySelectorAll('.chipbtn').forEach((btn) => {
    btn.addEventListener('click', () => { ctx.timer.start(Number(btn.dataset.min)); renderTimer(); });
  });
  toggleBtn.addEventListener('click', () => { ctx.timer.toggle(); renderTimer(); });
  plusBtn.addEventListener('click', () => { ctx.timer.add(5); renderTimer(); });
  cancelBtn.addEventListener('click', () => { ctx.timer.cancel(); renderTimer(); });


  loadWeather(false);
  loadDisks();
  renderTimer();

  return {
    el,
    onState(patch) { if ('timer' in patch) renderTimer(); },
    ...tabPoll(renderTimer, 500),
  };
}