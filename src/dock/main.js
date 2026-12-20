import './style.css';
import { WINDOWS_LOGO, ICONS } from './icons.js';

const host = window.dockHost;
const root = document.getElementById('dock-root');

let state = { windows: [], pins: [], foreground: 0, badge: 0, platform: 'win32', bridgeDown: null };

/* ---------- shell ---------- */
root.innerHTML = `
  <div class="dock" id="dock">
    <button class="dock__start" id="start" title="Start" aria-label="Start">${WINDOWS_LOGO}</button>
    <button class="dock__iconbtn" id="search" title="Search" aria-label="Search">${ICONS.search}</button>
    <div class="dock__tiles" id="tiles"></div>
    <div class="dock__div" role="separator"></div>
    <button class="dock__iconbtn dock__bell" id="bell" title="Notifications" aria-label="Notifications">
      ${ICONS.bell}<span class="dock__badge" hidden></span>
    </button>
  </div>`;

const tilesEl = document.getElementById('tiles');
const startBtn = document.getElementById('start');
const searchBtn = document.getElementById('search');
const bellBtn = document.getElementById('bell');
const badgeEl = bellBtn.querySelector('.dock__badge');

/* ---------- helpers ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TILE_COLORS = [
  'linear-gradient(145deg,#3b82f6,#1e3a8a)',
  'linear-gradient(145deg,#22c55e,#155e34)',
  'linear-gradient(145deg,#f59e0b,#7c3f00)',
  'linear-gradient(145deg,#a855f7,#5b1a8c)',
  'linear-gradient(145deg,#ef4444,#7f1d1d)',
  'linear-gradient(145deg,#06b6d4,#0e5670)',
  'linear-gradient(145deg,#ec4899,#701a48)',
];
function tileColor(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return TILE_COLORS[h % TILE_COLORS.length];
}

/* ---------- build a merged tile model ---------- */
function buildTiles() {
  const apps = state.windows || [];
  const byKey = new Map();
  for (const a of apps) byKey.set(a.key, a);

  const tiles = [];
  const usedAppKeys = new Set();
  for (const p of state.pins || []) {
    const targetExe = (p.target || '').toLowerCase();
    const match = apps.find((a) => a.exe && a.exe.toLowerCase() === targetExe);
    if (match) usedAppKeys.add(match.key);
    const app = match || null;
    tiles.push({
      id: 'pin:' + p.key,
      key: (app && app.key) || ('pin:' + p.key),
      pid: app ? app.pid : 0,
      name: p.name || 'App',
      icon: app ? app.icon : p.icon,
      running: !!app,
      fg: app ? app.fg : false,
      minimized: app ? app.minimized : false,
      launch: p.launch,
      target: p.target,
    });
  }
  for (const a of apps) {
    if (usedAppKeys.has(a.key)) continue;
    tiles.push({
      id: 'app:' + a.key,
      key: a.key,
      pid: a.pid,
      name: (a.title || a.exe || 'App').split(/[\\/]/).pop().replace(/\.exe$/i, '') || 'App',
      icon: a.icon,
      running: true,
      fg: a.fg,
      minimized: a.minimized,
      launch: a.exe,
      target: a.exe,
    });
  }
  return tiles;
}

const tileEls = new Map();

function makeTile(t) {
  const el = document.createElement('button');
  el.className = 'tile';
  el.dataset.key = t.key;
  el.title = t.name;
  const inner = document.createElement('span');
  inner.className = 'tile__icon';
  el.appendChild(inner);
  const dot = document.createElement('span');
  dot.className = 'tile__dot';
  el.appendChild(dot);
  el.addEventListener('click', () => onTileClick(t.key, el));
  return el;
}

function paintTile(el, t) {
  const inner = el.querySelector('.tile__icon');
  const dot = el.querySelector('.tile__dot');
  if (t.icon) {
    if (inner.dataset.src !== t.icon) {
      inner.dataset.src = t.icon;
      inner.style.backgroundImage = '';
      inner.style.background = '';
      inner.innerHTML = `<img class="tile__img" src="${t.icon}" alt="">`;
    }
  } else {
    const label = (t.name || '?').trim().charAt(0).toUpperCase() || '?';
    if (inner.dataset.ph !== label + tileColor(t.key)) {
      inner.dataset.ph = label + tileColor(t.key);
      inner.style.backgroundImage = '';
      inner.style.background = tileColor(t.key);
      inner.innerHTML = `<span class="tile__mono">${esc(label)}</span>`;
    }
  }
  el.classList.toggle('is-running', !!t.running);
  el.classList.toggle('is-active', !!t.fg);
  el.classList.toggle('is-minimized', !!t.minimized);
  dot.style.opacity = t.running ? '1' : '0';
  dot.classList.toggle('is-active', !!t.fg);
}

function reconcile() {
  const tiles = buildTiles();
  const seen = new Set();
  for (const t of tiles) {
    seen.add(t.key);
    let el = tileEls.get(t.key);
    if (!el) {
      el = makeTile(t);
      tileEls.set(t.key, el);
    }
    paintTile(el, t);
    tilesEl.appendChild(el); // appended in order → reorder without re-creating
  }
  for (const [key, el] of tileEls) {
    if (!seen.has(key)) { el.remove(); tileEls.delete(key); }
  }
  afterLayout(tiles);
}

/* ---------- genie rects + width ---------- */
let rectRaf = 0;
function afterLayout(tiles) {
  if (rectRaf) cancelAnimationFrame(rectRaf);
  rectRaf = requestAnimationFrame(() => {
    rectRaf = 0;
    // Auto-fit window width to the bar content.
    const dock = document.getElementById('dock');
    const w = Math.ceil(dock.getBoundingClientRect().width);
    host.reportResize(w, window.devicePixelRatio || 1);
    // Physical rects (viewport CSS px) for the native minimize genie.
    const rects = [];
    for (const t of tiles) {
      if (!t.running || !t.pid) continue;
      const el = tileEls.get(t.key);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      rects.push({ pid: t.pid, left: r.left, top: r.top, width: r.width, height: r.height });
    }
    if (rects.length) host.reportRects(rects);
  });
}

/* ---------- interactions ---------- */
function pulse(el) {
  el.classList.remove('is-pulse');
  void el.offsetWidth;
  el.classList.add('is-pulse');
  setTimeout(() => el.classList.remove('is-pulse'), 220);
}

async function onTileClick(key, el) {
  pulse(el);
  const t = buildTiles().find((x) => x.key === key);
  if (!t) return;
  try { await host.clickApp({ key: t.key, launch: t.launch, target: t.target, exe: t.key }); } catch {}
}

startBtn.addEventListener('click', async () => {
  pulse(startBtn);
  try { await host.startMenu(); } catch {}
});
searchBtn.addEventListener('click', async () => {
  pulse(searchBtn);
  const r = searchBtn.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  // Anchor just above the dock, near the search icon (best-effort on Win11).
  const anchor = { x: Math.round(r.left * scale), y: Math.round(r.top * scale) - Math.round(520 * scale), w: Math.round(640 * scale), h: Math.round(500 * scale) };
  try { await host.search(anchor); } catch {}
});
bellBtn.addEventListener('click', async () => {
  pulse(bellBtn);
  try { await host.notifications(); } catch {}
});

/* ---------- state ---------- */
function applyState(next) {
  if (next.badge !== undefined) {
    state.badge = next.badge;
    badgeEl.hidden = !next.badge;
    badgeEl.textContent = next.badge > 99 ? '99+' : String(next.badge || '');
  }
  if (next.windows) state.windows = next.windows;
  if (next.pins) state.pins = next.pins;
  if (next.foreground !== undefined) state.foreground = next.foreground;
  reconcile();
}

host.onBounds(() => afterLayout(buildTiles()));
host.onReady(() => { });
host.onDown((d) => { state.bridgeDown = d && d.reason; });
host.onUpdate(applyState);

(async () => {
  try {
    const s = await host.getState();
    if (s) applyState(s);
  } catch {}
})();
