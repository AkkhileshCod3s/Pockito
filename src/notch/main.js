import './style.css';

const host = window.notchHost;

const ICONS = {
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5.5v13l8.5-6.5z"/><rect x="16" y="5" width="3" height="14" rx="1"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 5.5v13L9.5 12z"/><rect x="5" y="5" width="3" height="14" rx="1"/></svg>',
  volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor" stroke="none"/><line x1="15" y1="9" x2="21" y2="15"/><line x1="21" y1="9" x2="15" y2="15"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2.5 9a15 15 0 0 1 19 0"/><path d="M5.5 12.5a10.5 10.5 0 0 1 13 0"/><path d="M8.5 16a6 6 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1.3" fill="currentColor" stroke="none"/></svg>',
  bluetooth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 7 10 10-5 5V2l5 5L7 17"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  plane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>',
  battery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="7" width="17" height="10" rx="2.5"/><line x1="22" y1="10.5" x2="22" y2="13.5"/><rect x="4.5" y="9.5" width="8" height="5" rx="1" fill="currentColor" stroke="none"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5z"/></svg>',
  plug: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2v6M15 2v6M6 8h12l-1.5 6a4.5 4.5 0 0 1-9 0z"/><path d="M12 18v4"/></svg>',
  ethernet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="18" height="11" rx="2"/><path d="M7 9V5h10v4M8 13v3M12 13v3M16 13v3"/></svg>',
  offline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2.5 9a15 15 0 0 1 19 0"/><path d="M8.5 16a6 6 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1.3" fill="currentColor" stroke="none"/><line x1="3" y1="3" x2="21" y2="21"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="17" rx="3"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><line x1="8" y1="2.5" x2="8" y2="6.5"/><line x1="16" y1="2.5" x2="16" y2="6.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55h.09a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z"/></svg>',
  chevronUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 14 6-6 6 6"/></svg>',
  scissors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r="0.5" fill="currentColor"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  shelf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="5" rx="1.5"/><path d="M4.5 9v9a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9"/><line x1="9.5" y1="13" x2="14.5" y2="13"/></svg>',
};

const state = {
  platform: 'win32',
  caps: {},
  reasons: {},
  bridgeDown: null,
  media: null,
  volume: null,
  battery: null,
  network: null,
  toggles: null,
  clipboard: [],
  shelf: [],
  alerts: [],
  badge: 0,
};

let open = false;
let pinned = false;
let collapseTimer = null;
let pointerOver = false;
let activePop = null;
let seeking = false;
let seekReleaseTimer = null;
let volumeDragging = false;
let volumeDebounce = null;
let mediaBase = { pos: 0, at: 0 };
let calDate = new Date();
let alertsDismissed = false;
let toastTimer = null;

const root = document.getElementById('notch-root');
root.innerHTML = `
  <div class="notch" id="notch">
    <div class="pill glass" id="pill" title="Click to open">
      <span class="pill__clock" id="clock">--:--</span>
      <span class="eq" id="eq"><i></i><i></i><i></i></span>
      <span class="badge-dot" id="badgeDot" title="Needs attention"></span>
    </div>
    <div class="capsule glass" id="capsule">
      <div class="row" id="row">
        <span class="row__clock" id="clockRow">--:--</span>
        <button class="ico-btn" id="mediaBtn" title="Now playing">${ICONS.music}</button>
        <div class="vol" id="volume"></div>
        <span class="sep"></span>
        <span class="row" id="toggles" style="gap:4px"></span>
        <span class="sep"></span>
        <span class="row" id="status" style="gap:6px"></span>
        <span class="sep"></span>
        <button class="ico-btn" id="clipBtn" title="Clipboard history">${ICONS.copy}</button>
        <button class="ico-btn" id="shelfBtn" title="File shelf">${ICONS.shelf}</button>
        <button class="ico-btn" id="snipBtn" title="Snip screen (Win+Shift+S)">${ICONS.scissors}</button>
        <button class="ico-btn" id="calBtn" title="Calendar">${ICONS.calendar}</button>
        <button class="ico-btn" id="gearBtn" title="Pockito settings">${ICONS.gear}</button>
        <button class="ico-btn" id="collapseBtn" title="Collapse">${ICONS.chevronUp}</button>
      </div>
    </div>
    <div class="alert-strip" id="alerts">
      ${ICONS.alert}
      <span class="alert-strip__text" id="alertsText"></span>
      <button class="alert-strip__close" id="alertsClose" title="Dismiss">×</button>
    </div>
    <div class="popover glass" id="popover">
      <div class="pop" id="pop-media">
        <div class="pop__head"><span>Now playing</span></div>
        <div class="media" id="media"></div>
      </div>
      <div class="pop" id="pop-clip">
        <div class="pop__head"><span>Clipboard</span><button class="link-btn" id="clipClear">Clear</button></div>
        <div class="clip-list" id="clipList"></div>
      </div>
      <div class="pop" id="pop-shelf">
        <div class="pop__head"><span>File shelf</span></div>
        <div class="shelf" id="shelf"></div>
      </div>
      <div class="pop" id="pop-cal">
        <div class="cal" id="cal"></div>
      </div>
    </div>
  </div>
  <div class="toast" id="toast"></div>
`;

const $ = (id) => document.getElementById(id);
const notchEl = $('notch');
const pill = $('pill');
const capsule = $('capsule');
const popover = $('popover');
const alertsEl = $('alerts');
const els = {
  clock: $('clock'), clockRow: $('clockRow'), eq: $('eq'), badgeDot: $('badgeDot'),
  media: $('media'), volume: $('volume'), toggles: $('toggles'), status: $('status'),
  clipList: $('clipList'), shelf: $('shelf'), alertsText: $('alertsText'),
  cal: $('cal'), toast: $('toast'),
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(text, ms = 2400) {
  els.toast.textContent = text;
  els.toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('on'), ms);
}

const fmtTime = (sec) => {
  sec = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

/* ---------- expand / collapse ---------- */
function setPointer(over) {
  if (over === pointerOver) return;
  pointerOver = over;
  host.setPointerOver(over);
}

function expand(focus) {
  clearTimeout(collapseTimer);
  if (!open) {
    open = true;
    notchEl.classList.add('open');
    host.setExpanded(true, !!focus);
  } else if (focus) {
    host.setExpanded(true, true);
  }
  if (focus) pinned = true;
}

function collapse() {
  clearTimeout(collapseTimer);
  if (!open) return;
  open = false;
  pinned = false;
  closePop();
  notchEl.classList.remove('open');
  host.setExpanded(false, false);
  setPointer(false);
}

function scheduleCollapse() {
  if (pinned) return;
  clearTimeout(collapseTimer);
  collapseTimer = setTimeout(collapse, 350);
}

/* ---------- popovers: one widget at a time ---------- */
const POP_BTNS = { media: 'mediaBtn', clip: 'clipBtn', shelf: 'shelfBtn', cal: 'calBtn' };

function openPop(name) {
  expand(true);
  if (activePop === name) {
    closePop();
    return;
  }
  activePop = name;
  notchEl.dataset.pop = name;
  notchEl.classList.add('pop-open');
  for (const [key, id] of Object.entries(POP_BTNS)) $(id).classList.toggle('active', key === name);
  if (name === 'cal') {
    calDate = new Date();
    renderCal();
  }
}

function closePop() {
  activePop = null;
  delete notchEl.dataset.pop;
  notchEl.classList.remove('pop-open');
  for (const id of Object.values(POP_BTNS)) $(id).classList.remove('active');
}

document.addEventListener('mousemove', (e) => {
  setPointer(!!e.target.closest('.pill, .capsule, .popover, .alert-strip'));
});
pill.addEventListener('mouseenter', () => {
  clearTimeout(collapseTimer);
  if (!open) expand(false);
});
pill.addEventListener('click', () => {
  if (!open) expand(true);
});
for (const layer of [capsule, popover, alertsEl]) {
  layer.addEventListener('mouseenter', () => clearTimeout(collapseTimer));
  layer.addEventListener('mouseleave', (e) => {
    const to = e.relatedTarget;
    if (to && (capsule.contains(to) || popover.contains(to) || alertsEl.contains(to) || pill.contains(to))) return;
    scheduleCollapse();
  });
}
capsule.addEventListener('mousedown', (e) => {
  if (e.target.closest('button, input')) return;
  expand(true);
});
for (const [name, id] of Object.entries(POP_BTNS)) {
  $(id).addEventListener('click', (e) => {
    e.stopPropagation();
    openPop(name);
  });
}
$('collapseBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  collapse();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (activePop) closePop();
  else collapse();
});
host.onCollapse(() => collapse());

/* ---------- clock ---------- */
function tickClock() {
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  els.clock.textContent = time;
  els.clockRow.textContent = time;
}
setInterval(tickClock, 1000);
tickClock();

/* ---------- media ---------- */
let mediaRenderKey = '';
function renderMedia() {
  const m = state.media;
  const available = state.caps.media;
  const playing = !!(m && m.session && m.status === 'Playing');
  els.eq.classList.toggle('on', !!(m && m.session));
  els.eq.classList.toggle('paused', !playing);
  $('mediaBtn').classList.toggle('playing', playing);
  $('mediaBtn').title = m && m.session ? `Now playing: ${m.title || 'Unknown'} — ${m.artist || 'Unknown'}` : 'Now playing';

  const key = !available
    ? `off|${state.reasons.media || state.bridgeDown || ''}`
    : !m || !m.session
      ? 'idle'
      : `${m.title}|${m.artist}|${m.status}|${m.canSeek}|${m.start}|${m.end}|${m.canPrev}|${m.canNext}|${m.canPlay}|${m.canPause}`;
  if (key === mediaRenderKey && els.media.childElementCount) {
    updateMediaProgress();
    return;
  }
  mediaRenderKey = key;

  if (!available) {
    els.media.className = 'media unavailable';
    els.media.innerHTML = `<div class="media__note">Now Playing is unavailable on this system.<br><span style="opacity:.75">${esc(state.reasons.media || state.bridgeDown || 'Needs Windows 10 1809+ with an active media session.')}</span></div>`;
    return;
  }
  if (!m || !m.session) {
    els.media.className = 'media unavailable';
    els.media.innerHTML = '<div class="media__note">Nothing playing right now. Start a song in Spotify, your browser, or any media app.</div>';
    return;
  }

  const dur = Math.max(0, (m.end || 0) - (m.start || 0));
  const hasTimeline = dur > 1 && m.canSeek;
  els.media.className = 'media';
  els.media.innerHTML = `
    <div class="media__row">
      <div class="media__art">${ICONS.music}</div>
      <div class="media__meta">
        <div class="media__title" title="${esc(m.title)}">${esc(m.title || 'Unknown track')}</div>
        <div class="media__artist" title="${esc(m.artist)}">${esc(m.artist || 'Unknown artist')}</div>
      </div>
      <div class="media__controls">
        <button class="media__btn" id="mPrev" title="Previous" ${m.canPrev ? '' : 'disabled'}>${ICONS.prev}</button>
        <button class="media__btn media__btn--main" id="mToggle" title="${playing ? 'Pause' : 'Play'}" ${m.canPlay || m.canPause ? '' : 'disabled'}>${playing ? ICONS.pause : ICONS.play}</button>
        <button class="media__btn" id="mNext" title="Next" ${m.canNext ? '' : 'disabled'}>${ICONS.next}</button>
      </div>
    </div>
    ${hasTimeline ? `
    <div class="media__timeline">
      <span class="media__time" id="mCur">0:00</span>
      <input type="range" id="mSeek" min="0" max="${Math.round(dur)}" step="1" value="0" />
      <span class="media__time">${fmtTime(dur)}</span>
    </div>` : ''}
  `;
  $('mPrev')?.addEventListener('click', () => host.mediaCommand('prev'));
  $('mNext')?.addEventListener('click', () => host.mediaCommand('next'));
  $('mToggle')?.addEventListener('click', () => host.mediaCommand('toggle'));
  const seek = $('mSeek');
  if (seek) {
    seek.addEventListener('input', () => {
      seeking = true;
      clearTimeout(seekReleaseTimer);
      $('mCur').textContent = fmtTime(Number(seek.value));
      seek.style.setProperty('--fill', `${(seek.value / seek.max) * 100}%`);
    });
    seek.addEventListener('change', () => {
      const ticks = Math.round(((m.start || 0) + Number(seek.value)) * 1e7);
      host.mediaCommand('seek', ticks).then((res) => {
        if (!res.ok) toast(res.error || 'Seek failed');
      });
      seekReleaseTimer = setTimeout(() => (seeking = false), 900);
    });
  }
  updateMediaProgress();
}

function updateMediaProgress() {
  const m = state.media;
  const seek = document.getElementById('mSeek');
  if (!m || !m.session || !seek || seeking) return;
  const dur = Math.max(1, (m.end || 0) - (m.start || 0));
  let pos = mediaBase.pos;
  if (m.status === 'Playing') pos += (Date.now() - mediaBase.at) / 1000;
  pos = Math.min(Math.max(pos - (m.start || 0), 0), dur);
  seek.value = String(Math.round(pos));
  seek.style.setProperty('--fill', `${(pos / dur) * 100}%`);
  const cur = document.getElementById('mCur');
  if (cur) cur.textContent = fmtTime(pos);
}
setInterval(updateMediaProgress, 500);

/* ---------- volume (inline cluster) ---------- */
function renderVolume() {
  const v = state.volume;
  const available = state.caps.volume && !!v;
  const pct = v ? Math.round(v.value * 100) : 0;
  const muted = !!v?.muted;
  els.volume.innerHTML = `
    <button class="ico-btn ${muted ? 'muted' : ''}" id="muteBtn" title="${available ? (muted ? 'Unmute' : 'Mute') : esc(state.reasons.volume || state.bridgeDown || 'Volume unavailable')}" ${available ? '' : 'disabled'}>${muted ? ICONS.mute : ICONS.volume}</button>
    <input type="range" id="volSlider" min="0" max="100" step="1" value="${pct}" ${available ? '' : 'disabled'} title="${available ? `System volume ${pct}%` : 'Volume unavailable'}" />
  `;
  const slider = $('volSlider');
  slider.style.setProperty('--fill', `${pct}%`);
  $('muteBtn').addEventListener('click', () => {
    if (!available) return;
    host.setMute(!muted);
  });
  slider.addEventListener('pointerdown', () => (volumeDragging = true));
  slider.addEventListener('pointerup', () => (volumeDragging = false));
  slider.addEventListener('input', () => {
    const val = Number(slider.value);
    slider.style.setProperty('--fill', `${val}%`);
    slider.title = `System volume ${val}%`;
    clearTimeout(volumeDebounce);
    volumeDebounce = setTimeout(() => host.setVolume(val / 100), 120);
  });
}

/* ---------- toggles (icon buttons) ---------- */
const TOGGLE_DEFS = [
  { kind: 'wifi', label: 'Wi-Fi', icon: ICONS.wifi },
  { kind: 'bluetooth', label: 'Bluetooth', icon: ICONS.bluetooth },
  { kind: 'dnd', label: 'Focus', icon: ICONS.moon },
  { kind: 'airplane', label: 'Airplane', icon: ICONS.plane },
];

function renderToggles() {
  els.toggles.innerHTML = '';
  for (const def of TOGGLE_DEFS) {
    const t = state.toggles?.[def.kind] || { supported: false, on: false, reason: state.bridgeDown || 'Waiting for system status…' };
    const btn = document.createElement('button');
    btn.className = `ico-btn${t.on ? ' on' : ''}${t.supported ? '' : ' limited'}`;
    btn.innerHTML = def.icon;
    btn.title = t.supported ? `${def.label}: ${t.on ? 'On' : 'Off'} — click to turn ${t.on ? 'off' : 'on'}` : `${def.label}: ${t.reason || 'not available'}`;
    btn.addEventListener('click', async () => {
      if (!t.supported) {
        toast(t.reason || 'Not available on this system');
        return;
      }
      const target = !t.on;
      t.on = target;
      renderToggles();
      const res = await host.setToggle(def.kind, target);
      if (!res.ok) {
        t.on = !target;
        renderToggles();
        toast(res.error || `Could not change ${def.label}`);
      } else if (def.kind === 'dnd') {
        toast(target ? 'Focus assist on — some apps may need a moment to pick it up' : 'Focus assist off');
      }
    });
    els.toggles.appendChild(btn);
  }
}

/* ---------- status chips ---------- */
function renderStatus() {
  const b = state.battery;
  const n = state.network;
  let batHtml;
  if (!b) {
    batHtml = `<span class="chipmini" title="${esc(state.bridgeDown || 'Waiting for battery status…')}">${ICONS.battery}<span>—</span></span>`;
  } else if (!b.present) {
    batHtml = `<span class="chipmini good" title="AC power — no battery">${ICONS.plug}<span>AC</span></span>`;
  } else {
    const cls = b.charging ? 'good' : b.percent <= 20 ? 'bad' : b.percent <= 40 ? 'warn' : '';
    const sub = b.charging ? 'charging' : b.minutes ? `${Math.floor(b.minutes / 60)}h ${b.minutes % 60}m left` : 'on battery';
    batHtml = `<span class="chipmini ${cls}" title="Battery ${b.percent}% — ${sub}">${b.charging ? ICONS.bolt : ICONS.battery}<span>${b.percent}%</span></span>`;
  }

  let netHtml;
  if (!n) {
    netHtml = `<span class="chipmini" title="${esc(state.bridgeDown || 'Waiting for network status…')}">${ICONS.wifi}<span>—</span></span>`;
  } else if (!n.online) {
    netHtml = `<span class="chipmini bad" title="No network connection">${ICONS.offline}<span>Off</span></span>`;
  } else if (n.ssid) {
    netHtml = `<span class="chipmini" title="${esc(n.ssid)}${n.signal != null ? ` — signal ${n.signal}%` : ''}">${ICONS.wifi}<span>${n.signal != null ? `${n.signal}%` : 'On'}</span></span>`;
  } else if (n.ethernet) {
    netHtml = `<span class="chipmini good" title="Ethernet connected">${ICONS.ethernet}<span>ETH</span></span>`;
  } else {
    netHtml = `<span class="chipmini good" title="Connected">${ICONS.wifi}<span>On</span></span>`;
  }
  els.status.innerHTML = batHtml + netHtml;
}

/* ---------- clipboard ---------- */
function renderClipboard() {
  const items = state.clipboard || [];
  $('clipClear').style.visibility = items.length ? 'visible' : 'hidden';
  $('clipBtn').title = items.length ? `Clipboard history (${items.length})` : 'Clipboard history';
  if (!items.length) {
    els.clipList.innerHTML = '<div class="empty">Copy any text and it will appear here (last 8 snippets).</div>';
    return;
  }
  els.clipList.innerHTML = '';
  items.forEach((item, index) => {
    const row = document.createElement('button');
    row.className = 'clip';
    row.title = 'Click to copy again';
    const preview = item.text.replace(/\s+/g, ' ').slice(0, 90);
    row.innerHTML = `<span class="clip__text">${esc(preview)}</span><span class="clip__hint">Copy</span>`;
    row.addEventListener('click', async () => {
      const ok = await host.copyClipboard(index);
      if (ok) {
        row.classList.add('copied');
        row.querySelector('.clip__hint').textContent = 'Copied ✓';
        setTimeout(() => {
          row.classList.remove('copied');
          const hint = row.querySelector('.clip__hint');
          if (hint) hint.textContent = 'Copy';
        }, 1200);
      }
    });
    els.clipList.appendChild(row);
  });
}
$('clipClear').addEventListener('click', () => host.clearClipboard());

/* ---------- shelf ---------- */
function renderShelf() {
  const items = state.shelf || [];
  $('shelfBtn').classList.toggle('active', activePop === 'shelf');
  $('shelfBtn').title = items.length ? `File shelf (${items.length})` : 'File shelf';
  els.shelf.innerHTML = '';
  if (!items.length) {
    els.shelf.innerHTML = '<span class="shelf__hint">Drop files here to hold them. Drag a chip out to drop it anywhere, double-click to reveal.</span>';
    return;
  }
  for (const item of items) {
    const chip = document.createElement('div');
    chip.className = 'file-chip';
    chip.draggable = true;
    chip.title = `${item.path}\nDrag out to copy elsewhere · double-click to reveal`;
    chip.innerHTML = `<span class="file-chip__ext">${esc(item.ext || 'file')}</span><span class="file-chip__name">${esc(item.name)}</span><button class="file-chip__x" title="Remove">×</button>`;
    chip.addEventListener('dragstart', (e) => {
      e.preventDefault();
      host.dragShelf(item.id);
    });
    chip.addEventListener('dblclick', () => host.revealShelf(item.id));
    chip.querySelector('.file-chip__x').addEventListener('click', (e) => {
      e.stopPropagation();
      host.removeShelf(item.id);
    });
    els.shelf.appendChild(chip);
  }
}

function acceptDrop(e) {
  e.preventDefault();
  notchEl.classList.remove('dragover');
  els.shelf.classList.remove('over');
  const paths = [];
  for (const file of Array.from(e.dataTransfer?.files || [])) {
    try {
      const p = host.getPathForFile(file);
      if (p) paths.push(p);
    } catch {}
  }
  if (paths.length) {
    host.addShelfFiles(paths);
    toast(`${paths.length} file${paths.length > 1 ? 's' : ''} added to shelf`);
  }
}
for (const target of [pill, capsule, popover]) {
  target.addEventListener('dragenter', (e) => {
    e.preventDefault();
    expand(false);
    if (activePop !== 'shelf') openPop('shelf');
    notchEl.classList.add('dragover');
  });
  target.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.shelf.classList.add('over');
  });
  target.addEventListener('dragleave', (e) => {
    const to = e.relatedTarget;
    if (to && (pill.contains(to) || capsule.contains(to) || popover.contains(to))) return;
    notchEl.classList.remove('dragover');
    els.shelf.classList.remove('over');
    scheduleCollapse();
  });
  target.addEventListener('drop', acceptDrop);
}

/* ---------- alerts / badge ---------- */
function renderAlerts() {
  const latest = state.alerts?.[0];
  const show = !!latest && !alertsDismissed;
  alertsEl.classList.toggle('on', show);
  if (show) els.alertsText.textContent = latest.text;
}
$('alertsClose').addEventListener('click', () => {
  alertsDismissed = true;
  renderAlerts();
});
host.onBadge((n) => {
  els.badgeDot.classList.toggle('on', n > 0);
  els.badgeDot.title = n > 1 ? `${n} things need attention` : 'Needs attention';
  if (n > 0) alertsDismissed = false;
});

/* ---------- calendar ---------- */
function renderCal() {
  const y = calDate.getFullYear();
  const m = calDate.getMonth();
  const today = new Date();
  const first = new Date(y, m, 1);
  const startDow = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevDays = new Date(y, m, 0).getDate();
  let cells = '';
  for (const d of ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']) cells += `<span class="cal__dow">${d}</span>`;
  for (let i = 0; i < 42; i++) {
    const dayNum = i - startDow + 1;
    let label = dayNum;
    let dim = false;
    let isToday = false;
    if (dayNum < 1) {
      label = prevDays + dayNum;
      dim = true;
    } else if (dayNum > daysInMonth) {
      label = dayNum - daysInMonth;
      dim = true;
    } else {
      isToday = dayNum === today.getDate() && m === today.getMonth() && y === today.getFullYear();
    }
    cells += `<span class="cal__day${dim ? ' dim' : ''}${isToday ? ' today' : ''}">${label}</span>`;
  }
  els.cal.innerHTML = `
    <div class="cal__head">
      <button class="cal__nav" id="calPrev" title="Previous month">‹</button>
      <span class="cal__title">${calDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}</span>
      <button class="cal__nav" id="calNext" title="Next month">›</button>
    </div>
    <div class="cal__grid">${cells}</div>
  `;
  $('calPrev').addEventListener('click', () => {
    calDate = new Date(y, m - 1, 1);
    renderCal();
  });
  $('calNext').addEventListener('click', () => {
    calDate = new Date(y, m + 1, 1);
    renderCal();
  });
}

/* ---------- footer actions ---------- */
$('gearBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  host.openSettings();
});
const snipBtn = $('snipBtn');
if (state.platform !== 'win32') {
  snipBtn.classList.add('limited');
  snipBtn.title = 'Snipping shortcut is only wired up on Windows';
}
snipBtn.addEventListener('click', () => {
  if (state.platform !== 'win32') {
    toast('Snipping shortcut is only wired up on Windows');
    return;
  }
  collapse();
  setTimeout(() => host.screenshot(), 280);
});

/* ---------- state sync ---------- */
const RENDERERS = {
  media: renderMedia,
  volume: () => {
    if (!volumeDragging) renderVolume();
  },
  toggles: renderToggles,
  battery: renderStatus,
  network: renderStatus,
  clipboard: renderClipboard,
  shelf: renderShelf,
  alerts: renderAlerts,
  caps: () => {
    renderMedia();
    renderVolume();
    renderToggles();
    renderStatus();
  },
};

function applyPatch(patch) {
  const touched = new Set();
  for (const key of Object.keys(patch)) {
    state[key] = patch[key];
    if (key === 'media' && patch.media) {
      mediaBase = { pos: patch.media.position || 0, at: Date.now() };
    }
    if (RENDERERS[key]) touched.add(RENDERERS[key]);
    if (key === 'bridgeDown') {
      touched.add(renderMedia);
      touched.add(renderVolume);
      touched.add(renderToggles);
      touched.add(renderStatus);
    }
  }
  for (const fn of touched) fn();
}

host.onUpdate(applyPatch);

async function init() {
  try {
    const initial = await host.getState();
    if (initial.media) mediaBase = { pos: initial.media.position || 0, at: Date.now() };
    Object.assign(state, initial);
  } catch {}
  if (state.platform !== 'win32') {
    snipBtn.classList.add('limited');
    snipBtn.title = 'Snipping shortcut is only wired up on Windows';
  }
  els.badgeDot.classList.toggle('on', state.badge > 0);
  renderMedia();
  renderVolume();
  renderToggles();
  renderStatus();
  renderClipboard();
  renderShelf();
  renderAlerts();
}
init();