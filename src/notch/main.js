import './style.css';

const host = window.notchHost;

const ICONS = {
  grip: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5.5v13l8.5-6.5z"/><rect x="16" y="5" width="3" height="14" rx="1"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 5.5v13L9.5 12z"/><rect x="5" y="5" width="3" height="14" rx="1"/></svg>',
  volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor" stroke="none"/><line x1="15" y1="9" x2="21" y2="15"/><line x1="21" y1="9" x2="15" y2="15"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2.5 9a15 15 0 0 1 19 0"/><path d="M5.5 12.5a10.5 10.5 0 0 1 13 0"/><path d="M8.5 16a6 6 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1.3" fill="currentColor" stroke="none"/></svg>',
  bluetooth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 7 10 10-5 5V2l5 5L7 17"/></svg>',
  timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="10" y1="2" x2="14" y2="2"/><line x1="12" y1="14" x2="15.5" y2="10.5"/><circle cx="12" cy="14" r="8"/></svg>',
  plane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>',
  battery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="7" width="17" height="10" rx="2.5"/><line x1="22" y1="10.5" x2="22" y2="13.5"/><rect x="4.5" y="9.5" width="8" height="5" rx="1" fill="currentColor" stroke="none"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5z"/></svg>',
  leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
  plug: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2v6M15 2v6M6 8h12l-1.5 6a4.5 4.5 0 0 1-9 0z"/><path d="M12 18v4"/></svg>',
  ethernet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="18" height="11" rx="2"/><path d="M7 9V5h10v4M8 13v3M12 13v3M16 13v3"/></svg>',
  offline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2.5 9a15 15 0 0 1 19 0"/><path d="M8.5 16a6 6 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1.3" fill="currentColor" stroke="none"/><line x1="3" y1="3" x2="21" y2="21"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 5v6h-6"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="17" rx="3"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><line x1="8" y1="2.5" x2="8" y2="6.5"/><line x1="16" y1="2.5" x2="16" y2="6.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55h.09a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z"/></svg>',
  chevronUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 14 6-6 6 6"/></svg>',
  scissors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r="0.5" fill="currentColor"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  shelf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="5" rx="1.5"/><path d="M4.5 9v9a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9"/><line x1="9.5" y1="13" x2="14.5" y2="13"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-8 8H4l2.5-2.5A8 8 0 1 1 21 12z"/></svg>',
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
  bluetooth: null,
  toggles: null,
  clipboard: [],
  shelf: [],
  alerts: [],
  badge: 0,
  accent: null,
  layout: { localX: 450, mode: 'horizontal', edge: 'center' },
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

// Wi-Fi popover state
let wifiLoading = false;
let wifiScanData = null;
let wifiPromptSsid = null;
let wifiPromptError = '';
let wifiConnectingSsid = null;

// Bluetooth popover state
let btLoading = false;
let btListData = null;
let btBusyKey = null;

// Battery popover state
let saverBusy = false;
let batterySaverPendingOn = false;

// Countdown timer state (max 240 minutes)
const MAX_TIMER_MIN = 240;
let timerMinutes = 15;
let timerEndAt = 0;
let timerPausedLeftMs = 0;
let timerStatus = 'idle'; // 'idle' | 'running' | 'paused'
let timerTotalMin = 15;
let timerInterval = null;

const root = document.getElementById('notch-root');
root.innerHTML = `
  <div class="notch" id="notch">
    <div class="pill glass" id="pill" title="Click to pin open">
      <span class="pill__clock" id="clock">--:--</span>
      <span class="pill__timer" id="pillTimer"></span>
      <span class="eq" id="eq"><i></i><i></i><i></i></span>
      <span class="badge-dot" id="badgeDot" title="Needs attention"></span>
    </div>
    <div class="capsule glass" id="capsule">
      <div class="row" id="row">
        <button class="drag-handle" id="dragHandle" title="Drag to move along top edge" aria-label="Drag notch">${ICONS.grip}</button>
        <span class="row__clock" id="clockRow">--:--</span>
        <button class="ico-btn" id="mediaBtn" title="Now playing">${ICONS.music}</button>
        <div class="vol" id="volume"></div>
        <span class="sep"></span>
        <button class="chipbtn chipbtn--wifi" id="wifiBtn" title="Wi-Fi networks">${ICONS.wifi}<span class="chipbtn__label">Wi-Fi</span></button>
        <button class="chipbtn chipbtn--bt" id="btBtn" title="Bluetooth devices">${ICONS.bluetooth}<span class="chipbtn__label">BT</span></button>
        <button class="ico-btn" id="timerBtn" title="Countdown timer">${ICONS.timer}</button>
        <span class="row" id="toggles" style="gap:3px"></span>
        <span class="sep"></span>
        <button class="chipbtn chipbtn--bat" id="batBtn" title="Battery">${ICONS.battery}<span>—</span></button>
        <span class="sep"></span>
        <button class="ico-btn" id="clipBtn" title="Clipboard history">${ICONS.copy}</button>
        <button class="ico-btn" id="shelfBtn" title="File shelf">${ICONS.shelf}</button>
        <button class="ico-btn" id="snipBtn" title="Snip screen (Win+Shift+S)">${ICONS.scissors}</button>
        <button class="ico-btn" id="calBtn" title="Calendar">${ICONS.calendar}</button>
        <button class="ico-btn" id="chatBtn" title="Notch AI chat">${ICONS.chat}</button>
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
      <div class="pop" id="pop-wifi">
        <div class="pop__head">
          <span>Wi-Fi</span>
          <div class="pop__head-actions">
            <button class="pop__icon-btn" id="wifiRefresh" title="Scan for networks">${ICONS.refresh}</button>
            <button class="switch" id="wifiPower" role="switch" aria-checked="false" aria-label="Toggle Wi-Fi"></button>
          </div>
        </div>
        <div id="wifiBody"></div>
      </div>
      <div class="pop" id="pop-bluetooth">
        <div class="pop__head">
          <span>Bluetooth</span>
          <div class="pop__head-actions">
            <button class="link-btn" id="btScanBtn" title="Scan for nearby devices">Scan</button>
            <button class="switch" id="btPower" role="switch" aria-checked="false" aria-label="Toggle Bluetooth"></button>
          </div>
        </div>
        <div id="btBody"></div>
      </div>
      <div class="pop" id="pop-timer">
        <div class="pop__head"><span>Timer</span></div>
        <div id="timerBody"></div>
      </div>
      <div class="pop" id="pop-battery">
        <div class="pop__head"><span>Battery</span></div>
        <div id="batBody"></div>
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
const dragHandle = $('dragHandle');
const els = {
  clock: $('clock'), clockRow: $('clockRow'), pillTimer: $('pillTimer'), eq: $('eq'), badgeDot: $('badgeDot'),
  media: $('media'), volume: $('volume'), toggles: $('toggles'),
  wifiBtn: $('wifiBtn'), btBtn: $('btBtn'), timerBtn: $('timerBtn'), batBtn: $('batBtn'),
  wifiBody: $('wifiBody'), wifiPower: $('wifiPower'), wifiRefresh: $('wifiRefresh'),
  btBody: $('btBody'), btPower: $('btPower'), btScanBtn: $('btScanBtn'),
  timerBody: $('timerBody'),
  batBody: $('batBody'),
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
  if (pinned || dragState) return;
  clearTimeout(collapseTimer);
  collapseTimer = setTimeout(collapse, 350);
}

/* ---------- popovers: one widget at a time ---------- */
const POP_BTNS = {
  media: 'mediaBtn',
  wifi: 'wifiBtn',
  bluetooth: 'btBtn',
  timer: 'timerBtn',
  battery: 'batBtn',
  clip: 'clipBtn',
  shelf: 'shelfBtn',
  cal: 'calBtn',
};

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
  } else if (name === 'wifi') {
    wifiPromptSsid = null;
    wifiPromptError = '';
    scanWifi();
  } else if (name === 'bluetooth') {
    openBluetoothPop();
  } else if (name === 'timer') {
    renderTimerPop();
  } else if (name === 'battery') {
    renderBatteryPop();
  }
}

function closePop() {
  activePop = null;
  wifiPromptSsid = null;
  wifiPromptError = '';
  delete notchEl.dataset.pop;
  notchEl.classList.remove('pop-open');
  for (const id of Object.values(POP_BTNS)) $(id).classList.remove('active');
}

document.addEventListener('mousemove', (e) => {
  if (dragState) return;
  setPointer(!!e.target.closest('.pill, .capsule, .popover, .alert-strip'));
});
pill.addEventListener('mouseenter', () => {
  if (dragState) return;
  clearTimeout(collapseTimer);
  if (!open) expand(false);
});
pill.addEventListener('click', () => {
  if (!open) expand(true);
});

/* ---------- horizontal drag (drag handle on expanded notch only) ---------- */
let dragState = null;
let cachedHorizW = 760;
let lastFlipW = null;
let flipRaf = 0;
let flipCleanupTimer = null;
let horizResetTimer = null;
const mainRow = capsule.querySelector('.row');

function getRowFlipItems() {
  if (!mainRow) return [];
  const items = [];
  for (const el of mainRow.children) {
    if (el.id === 'toggles') {
      for (const child of el.children) items.push(child);
    } else if (!el.classList.contains('sep')) {
      items.push(el);
    }
  }
  return items;
}

function applyLayout() {
  const { localX = 450, mode = 'horizontal', edge = 'center' } = state.layout || {};
  const rawProgress = typeof state.layout?.progress === 'number'
    ? state.layout.progress
    : (mode === 'vertical' ? 1 : 0);
  const progress = Math.max(0, Math.min(1, rawProgress));
  const isVertical = mode === 'vertical' || progress >= 0.82;
  const isWrapping = !isVertical && progress > 0.03;

  const wasVertical = notchEl.classList.contains('vertical');
  const wasWrapping = notchEl.classList.contains('wrapping');

  if (!wasVertical && !wasWrapping && !capsule.style.width) {
    const measured = capsule.offsetWidth || capsule.scrollWidth;
    if (measured > 300) cachedHorizW = Math.max(720, Math.round(measured));
  }

  let targetW = null;
  if (isVertical) {
    targetW = 196;
  } else if (isWrapping) {
    const smoothP = progress * progress * (3 - 2 * progress);
    targetW = Math.max(196, Math.min(cachedHorizW, Math.round(cachedHorizW - smoothP * (cachedHorizW - 196))));
  }

  const winW = window.innerWidth || 900;
  const effectiveCapW = targetW !== null ? targetW : cachedHorizW;
  const capHalf = effectiveCapW / 2;
  const minAnchor = Math.min(winW / 2, capHalf + 12);
  const maxAnchor = Math.max(minAnchor, winW - capHalf - 12);
  const anchorX = Math.max(minAnchor, Math.min(maxAnchor, localX));

  notchEl.style.left = `${Math.round(anchorX)}px`;
  const pillHalf = Math.max(82, (pill.offsetWidth || 164) / 2);
  const clampedPillCenter = Math.max(pillHalf + 4, Math.min(winW - pillHalf - 4, localX));
  pill.style.setProperty('--pill-dx', `${Math.round(clampedPillCenter - anchorX)}px`);

  const modeChanged = isVertical !== wasVertical || isWrapping !== wasWrapping;
  const bucketChanged = (targetW === null) !== (lastFlipW === null)
    || (targetW !== null && lastFlipW !== null && Math.abs(targetW - lastFlipW) >= 22);
  const shouldFlip = open && (modeChanged || bucketChanged)
    && (wasVertical || wasWrapping || isVertical || isWrapping);

  clearTimeout(horizResetTimer);

  if (shouldFlip) {
    lastFlipW = targetW;
    cancelAnimationFrame(flipRaf);
    clearTimeout(flipCleanupTimer);

    const items = getRowFlipItems();
    const rCap1 = capsule.getBoundingClientRect();
    const first = new Map();
    for (const el of items) {
      const r = el.getBoundingClientRect();
      first.set(el, { x: r.left - rCap1.left, y: r.top - rCap1.top });
    }

    capsule.style.transition = 'none';
    for (const el of items) {
      el.style.transition = 'none';
      el.style.transform = '';
    }

    notchEl.classList.toggle('wrapping', isWrapping);
    notchEl.classList.toggle('vertical', isVertical);
    notchEl.classList.toggle('edge-left', (isVertical || isWrapping) && edge === 'left');
    notchEl.classList.toggle('edge-right', (isVertical || isWrapping) && edge === 'right');
    capsule.style.width = targetW !== null ? `${targetW}px` : `${cachedHorizW}px`;

    const rCap2 = capsule.getBoundingClientRect();
    const moved = [];
    for (const el of items) {
      const prev = first.get(el);
      if (!prev) continue;
      const r = el.getBoundingClientRect();
      const dx = prev.x - (r.left - rCap2.left);
      const dy = prev.y - (r.top - rCap2.top);
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        moved.push(el);
      }
    }

    capsule.style.width = `${Math.round(rCap1.width)}px`;
    void capsule.offsetWidth;
    capsule.style.transition = '';
    capsule.style.width = targetW !== null ? `${targetW}px` : `${cachedHorizW}px`;

    flipRaf = requestAnimationFrame(() => {
      for (const el of moved) {
        el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = '';
      }
      flipCleanupTimer = setTimeout(() => {
        for (const el of moved) el.style.transition = '';
      }, 240);
    });

    if (targetW === null) {
      horizResetTimer = setTimeout(() => {
        if (!notchEl.classList.contains('wrapping') && !notchEl.classList.contains('vertical')) {
          capsule.style.width = '';
        }
      }, 250);
    }
  } else {
    notchEl.classList.toggle('wrapping', isWrapping);
    notchEl.classList.toggle('vertical', isVertical);
    notchEl.classList.toggle('edge-left', (isVertical || isWrapping) && edge === 'left');
    notchEl.classList.toggle('edge-right', (isVertical || isWrapping) && edge === 'right');
    capsule.style.width = targetW !== null ? `${targetW}px` : '';
    if (modeChanged || targetW === null) lastFlipW = targetW;
  }
}

host.onDragLayout?.((dl) => {
  if (!dl) return;
  state.layout = {
    ...(state.layout || {}),
    localX: dl.localX,
    mode: dl.mode ?? state.layout?.mode,
    edge: dl.edge,
    progress: dl.progress ?? state.layout?.progress,
  };
  applyLayout();
});

dragHandle.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !open) return;
  e.preventDefault();
  e.stopPropagation();
  clearTimeout(collapseTimer);
  dragState = { id: e.pointerId, startX: e.screenX };
  notchEl.classList.add('dragging');
  dragHandle.classList.add('dragging');
  dragHandle.setPointerCapture(e.pointerId);
  setPointer(true);
  host.dragStart();
});

dragHandle.addEventListener('pointermove', (e) => {
  if (!dragState || e.pointerId !== dragState.id) return;
  const totalDx = e.screenX - dragState.startX;
  host.dragMove(totalDx);
});

function endHandleDrag(e) {
  if (!dragState || (e && e.pointerId !== dragState.id)) return;
  const id = dragState.id;
  dragState = null;
  notchEl.classList.remove('dragging');
  dragHandle.classList.remove('dragging');
  try {
    if (dragHandle.hasPointerCapture?.(id)) dragHandle.releasePointerCapture(id);
  } catch {}
  host.dragEnd();
  if (e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const over = !!(el && el.closest('.pill, .capsule, .popover, .alert-strip'));
    setPointer(over);
    if (!over && !pinned) scheduleCollapse();
  }
}
dragHandle.addEventListener('pointerup', endHandleDrag);
dragHandle.addEventListener('pointercancel', endHandleDrag);
dragHandle.addEventListener('lostpointercapture', endHandleDrag);

for (const layer of [capsule, popover, alertsEl]) {
  layer.addEventListener('mouseenter', () => clearTimeout(collapseTimer));
  layer.addEventListener('mouseleave', (e) => {
    if (dragState) return;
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
  if (wifiPromptSsid) {
    wifiPromptSsid = null;
    wifiPromptError = '';
    renderWifiPop();
    return;
  }
  if (activePop) closePop();
  else collapse();
});
host.onCollapse(() => {
  if (!dragState) collapse();
});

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
window.addEventListener('pointerup', () => { volumeDragging = false; });
window.addEventListener('pointercancel', () => { volumeDragging = false; });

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
  slider.addEventListener('change', () => (volumeDragging = false));
  slider.addEventListener('input', () => {
    const val = Number(slider.value);
    slider.style.setProperty('--fill', `${val}%`);
    slider.title = `System volume ${val}%`;
    clearTimeout(volumeDebounce);
    volumeDebounce = setTimeout(() => host.setVolume(val / 100), 120);
  });
}

/* ---------- quick icon toggles (Airplane) ---------- */
const TOGGLE_DEFS = [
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

/* ---------- persistent notch chips: Wi-Fi, Bluetooth, Battery (claymorphic) ---------- */
function renderStatus() {
  const n = state.network;
  const wifiToggle = state.toggles?.wifi;
  const wifiSupported = wifiToggle ? wifiToggle.supported !== false : !state.bridgeDown;
  const wifiOn = wifiToggle ? !!wifiToggle.on : true;

  let wifiIcon = ICONS.wifi;
  let wifiLabel = 'Wi-Fi';
  let wifiTitle = 'Wi-Fi networks';
  let wifiCls = 'chipbtn chipbtn--wifi';

  if (state.bridgeDown || (wifiToggle && !wifiSupported && !n?.ethernet)) {
    wifiIcon = ICONS.offline;
    wifiLabel = 'N/A';
    wifiCls += ' off limited';
    wifiTitle = wifiToggle?.reason || state.bridgeDown || 'Wi-Fi unavailable';
  } else if (n?.ssid) {
    wifiIcon = ICONS.wifi;
    wifiLabel = n.ssid;
    wifiCls += ' connected';
    wifiTitle = `Wi-Fi: ${n.ssid}${n.signal != null ? ` (${n.signal}%)` : ''} — click to manage`;
  } else if (n?.ethernet) {
    wifiIcon = ICONS.ethernet;
    wifiLabel = 'ETH';
    wifiCls += ' good';
    wifiTitle = 'Ethernet connected — click for Wi-Fi';
  } else if (wifiToggle && !wifiOn) {
    wifiIcon = ICONS.offline;
    wifiLabel = 'Off';
    wifiCls += ' off';
    wifiTitle = 'Wi-Fi is off — click to manage';
  } else if (n && !n.online) {
    wifiIcon = ICONS.offline;
    wifiLabel = 'Wi-Fi';
    wifiCls += ' bad';
    wifiTitle = 'Not connected — click to pick a network';
  } else {
    wifiIcon = ICONS.wifi;
    wifiLabel = 'Wi-Fi';
  }
  if (activePop === 'wifi') wifiCls += ' active';
  els.wifiBtn.className = wifiCls;
  els.wifiBtn.title = wifiTitle;
  els.wifiBtn.innerHTML = `${wifiIcon}<span class="chipbtn__label">${esc(wifiLabel)}</span>`;

  // Bluetooth chip
  const bt = state.bluetooth;
  const btToggle = state.toggles?.bluetooth;
  const btSupported = btToggle ? btToggle.supported !== false : (bt ? bt.supported !== false : !state.bridgeDown);
  const btOn = btToggle ? !!btToggle.on : !!bt?.radioOn;

  let btLabel = 'BT';
  let btTitle = 'Bluetooth devices';
  let btCls = 'chipbtn chipbtn--bt';
  if (state.bridgeDown || (btToggle && !btSupported)) {
    btLabel = 'N/A';
    btCls += ' off limited';
    btTitle = btToggle?.reason || bt?.reason || state.bridgeDown || 'Bluetooth unavailable';
  } else if (!btOn) {
    btLabel = 'Off';
    btCls += ' off';
    btTitle = 'Bluetooth is off — click to manage';
  } else if (bt?.connectedName) {
    const extra = (bt.connectedNames?.length || 1) - 1;
    btLabel = extra > 0 ? `${bt.connectedName} +${extra}` : bt.connectedName;
    btCls += ' connected';
    btTitle = `Connected: ${(bt.connectedNames || [bt.connectedName]).join(', ')} — click to manage`;
  } else {
    btLabel = 'BT';
    btTitle = 'Bluetooth on (no device connected) — click to manage';
  }
  if (activePop === 'bluetooth') btCls += ' active';
  els.btBtn.className = btCls;
  els.btBtn.title = btTitle;
  els.btBtn.innerHTML = `${ICONS.bluetooth}<span class="chipbtn__label">${esc(btLabel)}</span>`;

  // Battery chip
  const b = state.battery;
  let batCls = 'chipbtn chipbtn--bat';
  let batHtml = `${ICONS.battery}<span>—</span>`;
  let batTitle = state.bridgeDown || 'Waiting for battery status…';

  if (b && !b.present) {
    batCls += ' off';
    batHtml = `${ICONS.plug}<span>AC</span>`;
    batTitle = 'AC power — no battery';
  } else if (b && b.present) {
    if (!b.charging) batterySaverPendingOn = false;
    else if (b.saverOn) batterySaverPendingOn = true;
    const sub = b.charging ? 'charging' : b.minutes ? `${Math.floor(b.minutes / 60)}h ${b.minutes % 60}m left` : 'on battery';
    const saverTag = b.saverOn ? ` · Battery saver on` : '';
    batTitle = `Battery ${b.percent}% — ${sub}${saverTag}`;
    batHtml = `${b.charging ? ICONS.bolt : ICONS.battery}<span>${b.percent}%</span>${b.saverOn ? `<span class="saver-pip" title="Battery saver on">${ICONS.leaf}</span>` : ''}`;
  } else {
    batCls += ' off';
  }
  if (activePop === 'battery') batCls += ' active';
  els.batBtn.className = batCls;
  els.batBtn.title = batTitle;
  els.batBtn.innerHTML = batHtml;

  if (activePop === 'wifi') renderWifiPop();
  else if (activePop === 'bluetooth') renderBtPop();
  else if (activePop === 'battery') renderBatteryPop();
}

/* ---------- Wi-Fi popover ---------- */
async function scanWifi() {
  if (wifiLoading) return;
  wifiLoading = true;
  renderWifiPop();
  try {
    const res = await host.wifiScan();
    if (res?.ok) {
      wifiScanData = res.data;
    } else {
      wifiScanData = { supported: false, reason: res?.error || state.bridgeDown || 'Could not scan Wi-Fi networks' };
    }
  } catch (err) {
    wifiScanData = { supported: false, reason: err?.message || 'Could not scan Wi-Fi networks' };
  } finally {
    wifiLoading = false;
    renderWifiPop();
  }
}

els.wifiRefresh.addEventListener('click', () => scanWifi());
els.wifiPower.addEventListener('click', async () => {
  const t = state.toggles?.wifi;
  if (!t || !t.supported) {
    toast(t?.reason || 'Wi-Fi radio unavailable');
    return;
  }
  const target = !t.on;
  t.on = target;
  renderStatus();
  const res = await host.setToggle('wifi', target);
  if (!res.ok) {
    toast(res.error || 'Could not toggle Wi-Fi');
  } else if (target) {
    setTimeout(() => scanWifi(), 600);
  } else {
    wifiScanData = { supported: true, radioOn: false, networks: [] };
    renderWifiPop();
  }
});

function renderWifiPop() {
  const t = state.toggles?.wifi;
  const supported = t ? !!t.supported : !state.bridgeDown;
  const canToggle = t ? t.canToggle !== false : !state.bridgeDown;
  const radioOn = t ? !!t.on : true;

  els.wifiPower.setAttribute('aria-checked', radioOn ? 'true' : 'false');
  els.wifiPower.disabled = !supported || !canToggle || !!state.bridgeDown;
  els.wifiPower.title = canToggle ? 'Toggle Wi-Fi' : (t?.reason || 'Radio toggle unavailable');
  els.wifiRefresh.disabled = !supported || !radioOn || wifiLoading || !!state.bridgeDown;
  els.wifiRefresh.classList.toggle('spinning', wifiLoading);

  if (state.bridgeDown) {
    els.wifiBody.innerHTML = `<div class="note">${esc(state.bridgeDown)}</div>`;
    return;
  }
  if (!supported) {
    els.wifiBody.innerHTML = `<div class="note">${esc(t?.reason || 'Wi-Fi is not available on this device.')}</div>`;
    return;
  }
  if (!radioOn) {
    els.wifiBody.innerHTML = `<div class="note">Wi-Fi is turned off. Turn it on above to scan nearby networks.</div>`;
    return;
  }
  if (wifiLoading && !wifiScanData) {
    els.wifiBody.innerHTML = `<div class="note">Scanning for nearby networks…</div>`;
    return;
  }
  if (wifiScanData && !wifiScanData.supported) {
    els.wifiBody.innerHTML = `<div class="note">${esc(wifiScanData.reason || 'Wi-Fi scanning is unavailable.')}</div>`;
    return;
  }

  const nets = wifiScanData?.networks || [];
  if (!nets.length) {
    els.wifiBody.innerHTML = `<div class="note">${wifiLoading ? 'Scanning…' : 'No nearby Wi-Fi networks found. Click refresh to scan again.'}</div>`;
    return;
  }

  const list = document.createElement('div');
  list.className = 'net-list';

  for (const net of nets) {
    const wrap = document.createElement('div');
    wrap.className = `net-item${net.connected ? ' connected' : ''}`;

    const isConnecting = wifiConnectingSsid === net.ssid;
    const isPrompting = wifiPromptSsid === net.ssid;

    const row = document.createElement('div');
    row.className = 'net-row';
    const metaParts = [];
    if (net.connected) metaParts.push('Connected');
    else if (net.saved) metaParts.push('Saved');
    if (net.signal != null) metaParts.push(`${net.signal}%`);
    if (net.auth && net.auth !== 'Open') metaParts.push(net.auth);

    row.innerHTML = `
      <span class="net-ico">${ICONS.wifi}</span>
      <div class="net-meta">
        <div class="net-name" title="${esc(net.ssid)}">${esc(net.ssid)}${net.secured ? `<span class="net-lock" title="Secured">${ICONS.lock}</span>` : ''}</div>
        <div class="net-sub">${esc(metaParts.join(' · ') || 'Open')}</div>
      </div>
      <div class="net-actions"></div>
    `;

    const actions = row.querySelector('.net-actions');
    if (net.connected) {
      const btn = document.createElement('button');
      btn.className = 'net-btn';
      btn.textContent = 'Disconnect';
      btn.disabled = isConnecting;
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        wifiConnectingSsid = net.ssid;
        renderWifiPop();
        const res = await host.wifiDisconnect();
        wifiConnectingSsid = null;
        if (!res?.ok) toast(res?.error || 'Disconnect failed');
        await scanWifi();
      });
      actions.appendChild(btn);
    } else {
      const btn = document.createElement('button');
      btn.className = 'net-btn net-btn--primary';
      btn.textContent = isConnecting ? 'Connecting…' : 'Connect';
      btn.disabled = !!wifiConnectingSsid;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (net.enterprise && !net.saved) {
          toast('Enterprise networks must be connected in Windows Settings');
          return;
        }
        if (net.secured && !net.saved) {
          wifiPromptSsid = net.ssid;
          wifiPromptError = '';
          renderWifiPop();
          setTimeout(() => document.getElementById('wifiPassInput')?.focus(), 20);
        } else {
          connectToWifi(net, '');
        }
      });
      actions.appendChild(btn);
    }

    wrap.appendChild(row);

    if (isPrompting) {
      const form = document.createElement('div');
      form.className = 'wifi-pass';
      form.innerHTML = `
        <input type="password" id="wifiPassInput" placeholder="Enter network security key…" autocomplete="off" />
        <div class="wifi-pass__btns">
          <button type="button" class="net-btn" id="wifiPassCancel">Cancel</button>
          <button type="button" class="net-btn net-btn--primary" id="wifiPassJoin">${isConnecting ? 'Joining…' : 'Join'}</button>
        </div>
        ${wifiPromptError ? `<div class="wifi-pass__err">${esc(wifiPromptError)}</div>` : ''}
      `;
      const input = form.querySelector('#wifiPassInput');
      const joinBtn = form.querySelector('#wifiPassJoin');
      const cancelBtn = form.querySelector('#wifiPassCancel');
      const submit = () => {
        const pw = input.value;
        if (!pw) {
          wifiPromptError = 'Please enter the network password';
          renderWifiPop();
          return;
        }
        connectToWifi(net, pw);
      };
      joinBtn.disabled = !!wifiConnectingSsid;
      joinBtn.addEventListener('click', submit);
      cancelBtn.addEventListener('click', () => {
        wifiPromptSsid = null;
        wifiPromptError = '';
        renderWifiPop();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submit();
        }
      });
      wrap.appendChild(form);
    }

    list.appendChild(wrap);
  }

  els.wifiBody.innerHTML = '';
  els.wifiBody.appendChild(list);
}

async function connectToWifi(net, password) {
  wifiConnectingSsid = net.ssid;
  wifiPromptError = '';
  renderWifiPop();
  try {
    const res = await host.wifiConnect({
      ssid: net.ssid,
      password,
      auth: net.auth || '',
      encryption: net.encryption || '',
    });
    wifiConnectingSsid = null;
    if (res?.ok && res.data?.ok) {
      wifiPromptSsid = null;
      toast(`Connected to ${net.ssid}`);
      await scanWifi();
    } else {
      const data = res?.data;
      const errMsg = data?.error || res?.error || `Could not connect to ${net.ssid}`;
      if (data?.needsPassword) {
        wifiPromptSsid = net.ssid;
        wifiPromptError = errMsg;
        renderWifiPop();
        setTimeout(() => document.getElementById('wifiPassInput')?.focus(), 20);
      } else {
        toast(errMsg);
        renderWifiPop();
      }
    }
  } catch (err) {
    wifiConnectingSsid = null;
    toast(err?.message || 'Connection failed');
    renderWifiPop();
  }
}

/* ---------- Bluetooth popover ---------- */
async function openBluetoothPop() {
  await loadBluetooth(false);
  const btOn = state.toggles?.bluetooth ? !!state.toggles.bluetooth.on : !!state.bluetooth?.radioOn;
  if (btOn) {
    loadBluetooth(true);
  }
}

async function loadBluetooth(scan = false) {
  if (btLoading) return;
  btLoading = true;
  renderBtPop();
  try {
    const res = await host.btList(scan);
    if (res?.ok) {
      btListData = res.data;
    } else {
      btListData = { supported: false, reason: res?.error || state.bridgeDown || 'Could not list Bluetooth devices' };
    }
  } catch (err) {
    btListData = { supported: false, reason: err?.message || 'Could not list Bluetooth devices' };
  } finally {
    btLoading = false;
    renderBtPop();
  }
}

els.btScanBtn.addEventListener('click', () => loadBluetooth(true));
els.btPower.addEventListener('click', async () => {
  const t = state.toggles?.bluetooth;
  if (!t || !t.supported) {
    toast(t?.reason || 'Bluetooth radio unavailable');
    return;
  }
  const target = !t.on;
  t.on = target;
  renderStatus();
  const res = await host.setToggle('bluetooth', target);
  if (!res.ok) {
    toast(res.error || 'Could not toggle Bluetooth');
  } else if (target) {
    setTimeout(() => loadBluetooth(false), 600);
  } else {
    btListData = { supported: true, radioOn: false, devices: [] };
    renderBtPop();
  }
});

function renderBtPop() {
  const t = state.toggles?.bluetooth;
  const supported = t ? !!t.supported : !state.bridgeDown;
  const canToggle = t ? t.canToggle !== false : !state.bridgeDown;
  const radioOn = t ? !!t.on : !!state.bluetooth?.radioOn;

  els.btPower.setAttribute('aria-checked', radioOn ? 'true' : 'false');
  els.btPower.disabled = !supported || !canToggle || !!state.bridgeDown;
  els.btPower.title = canToggle ? 'Toggle Bluetooth' : (t?.reason || 'Radio toggle unavailable');
  els.btScanBtn.disabled = !supported || !radioOn || btLoading || !!state.bridgeDown;
  els.btScanBtn.textContent = btLoading ? 'Scanning…' : 'Scan';

  if (state.bridgeDown) {
    els.btBody.innerHTML = `<div class="note">${esc(state.bridgeDown)}</div>`;
    return;
  }
  if (!supported) {
    els.btBody.innerHTML = `<div class="note">${esc(t?.reason || 'Bluetooth is not available on this device.')}</div>`;
    return;
  }
  if (!radioOn) {
    els.btBody.innerHTML = `<div class="note">Bluetooth is turned off. Turn it on above to connect to devices.</div>`;
    return;
  }
  if (btLoading && !btListData) {
    els.btBody.innerHTML = `<div class="note">Loading Bluetooth devices…</div>`;
    return;
  }
  if (btListData && !btListData.supported) {
    els.btBody.innerHTML = `<div class="note">${esc(btListData.reason || 'Bluetooth device enumeration unavailable.')}</div>`;
    return;
  }

  const devs = btListData?.devices || [];
  if (!devs.length) {
    els.btBody.innerHTML = `<div class="note">${btLoading ? 'Scanning nearby Bluetooth devices…' : 'No paired or discoverable devices found. Click Scan to search nearby.'}</div>`;
    return;
  }

  const list = document.createElement('div');
  list.className = 'net-list';

  for (const dev of devs) {
    const key = dev.address || dev.id || dev.name;
    const busy = btBusyKey === key;
    const item = document.createElement('div');
    item.className = `net-item${dev.connected ? ' connected' : ''}`;
    const statusText = dev.connected ? 'Connected' : dev.paired ? 'Paired' : 'Available';

    item.innerHTML = `
      <div class="net-row">
        <span class="net-ico">${ICONS.bluetooth}</span>
        <div class="net-meta">
          <div class="net-name" title="${esc(dev.name)}">${esc(dev.name)}</div>
          <div class="net-sub">${statusText}</div>
        </div>
        <div class="net-actions"></div>
      </div>
    `;

    const actions = item.querySelector('.net-actions');
    const btn = document.createElement('button');
    btn.className = dev.connected ? 'net-btn' : 'net-btn net-btn--primary';
    btn.disabled = !!btBusyKey;
    btn.textContent = busy
      ? (dev.connected ? 'Disconnecting…' : 'Connecting…')
      : (dev.connected ? 'Disconnect' : dev.paired ? 'Connect' : 'Pair & Connect');

    btn.addEventListener('click', async () => {
      btBusyKey = key;
      renderBtPop();
      try {
        const res = dev.connected
          ? await host.btDisconnect(dev)
          : await host.btConnect(dev);
        btBusyKey = null;
        const data = res?.data;
        if (data?.bluetooth) btListData = data.bluetooth;
        if (!res?.ok) {
          toast(res?.error || 'Bluetooth action failed');
        } else if (data && data.ok === false) {
          toast(data.error || 'Could not update Bluetooth device');
        } else {
          toast(dev.connected ? `Disconnected ${dev.name}` : `Connected to ${dev.name}`);
        }
      } catch (err) {
        btBusyKey = null;
        toast(err?.message || 'Bluetooth action failed');
      }
      renderBtPop();
    });

    actions.appendChild(btn);
    list.appendChild(item);
  }

  els.btBody.innerHTML = '';
  els.btBody.appendChild(list);
}

/* ---------- Timer popover + live countdown ---------- */
function fmtCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTimerRemainingMs() {
  if (timerStatus === 'running') return Math.max(0, timerEndAt - Date.now());
  if (timerStatus === 'paused') return Math.max(0, timerPausedLeftMs);
  return 0;
}

function playTimerChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [880, 1174.66, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = ctx.currentTime + i * 0.16;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.48);
    });
    setTimeout(() => { try { ctx.close(); } catch {} }, 1500);
  } catch {}
}

function syncTimerDisplays() {
  const active = timerStatus === 'running' || timerStatus === 'paused';
  const leftMs = getTimerRemainingMs();
  const formatted = fmtCountdown(leftMs);

  els.pillTimer.classList.toggle('on', active);
  els.pillTimer.classList.toggle('paused', timerStatus === 'paused');
  els.pillTimer.innerHTML = active ? `${ICONS.timer}<span>${formatted}</span>` : '';

  els.timerBtn.classList.toggle('timer-running', active);
  els.timerBtn.title = active
    ? `Timer (${timerStatus === 'paused' ? 'paused' : 'running'}): ${formatted}`
    : 'Countdown timer';

  const big = document.getElementById('timerReadout');
  if (big) big.textContent = formatted;
  applyLayout(dragState ? dragOriginMode : null);
}

function tickTimer() {
  if (timerStatus !== 'running') {
    syncTimerDisplays();
    return;
  }
  const left = timerEndAt - Date.now();
  if (left <= 0) {
    const minsLabel = timerTotalMin === 1 ? '1-minute' : `${timerTotalMin}-minute`;
    stopTimerInternal();
    playTimerChime();
    toast(`Timer finished (${minsLabel})!`, 4000);
    host.timerDone(`Your ${minsLabel} timer is up!`);
    if (activePop === 'timer') renderTimerPop();
    return;
  }
  syncTimerDisplays();
}

function startTimer(minutes) {
  const clamped = Math.max(1, Math.min(MAX_TIMER_MIN, Math.round(Number(minutes) || 1)));
  timerMinutes = clamped;
  timerTotalMin = clamped;
  timerEndAt = Date.now() + clamped * 60 * 1000;
  timerPausedLeftMs = 0;
  timerStatus = 'running';
  clearInterval(timerInterval);
  timerInterval = setInterval(tickTimer, 250);
  syncTimerDisplays();
  if (activePop === 'timer') renderTimerPop();
}

function pauseOrResumeTimer() {
  if (timerStatus === 'running') {
    timerPausedLeftMs = Math.max(0, timerEndAt - Date.now());
    timerStatus = 'paused';
    clearInterval(timerInterval);
    timerInterval = null;
  } else if (timerStatus === 'paused') {
    timerEndAt = Date.now() + timerPausedLeftMs;
    timerPausedLeftMs = 0;
    timerStatus = 'running';
    clearInterval(timerInterval);
    timerInterval = setInterval(tickTimer, 250);
  }
  syncTimerDisplays();
  if (activePop === 'timer') renderTimerPop();
}

function stopTimerInternal() {
  timerStatus = 'idle';
  timerEndAt = 0;
  timerPausedLeftMs = 0;
  clearInterval(timerInterval);
  timerInterval = null;
  syncTimerDisplays();
}

function renderTimerPop() {
  if (timerStatus === 'running' || timerStatus === 'paused') {
    const leftMs = getTimerRemainingMs();
    els.timerBody.innerHTML = `
      <div class="timer-active">
        <div class="timer-readout" id="timerReadout">${fmtCountdown(leftMs)}</div>
        <div class="timer-sub">${timerStatus === 'paused' ? 'Paused' : `${timerTotalMin} min countdown`}</div>
        <div class="timer-actions">
          <button type="button" class="net-btn net-btn--primary" id="timerPauseBtn">${timerStatus === 'paused' ? 'Resume' : 'Pause'}</button>
          <button type="button" class="net-btn" id="timerPlusBtn" title="Add 5 minutes">+5m</button>
          <button type="button" class="net-btn" id="timerCancelBtn">Cancel</button>
        </div>
      </div>
    `;
    $('timerPauseBtn').addEventListener('click', pauseOrResumeTimer);
    $('timerPlusBtn').addEventListener('click', () => {
      const capMs = MAX_TIMER_MIN * 60 * 1000;
      if (timerStatus === 'running') {
        timerEndAt = Math.min(Date.now() + capMs, timerEndAt + 5 * 60 * 1000);
      } else {
        timerPausedLeftMs = Math.min(capMs, timerPausedLeftMs + 5 * 60 * 1000);
      }
      syncTimerDisplays();
    });
    $('timerCancelBtn').addEventListener('click', () => {
      stopTimerInternal();
      renderTimerPop();
    });
    return;
  }

  const presets = [5, 10, 15, 25, 45, 60, 120, 240];
  els.timerBody.innerHTML = `
    <div class="timer-presets">
      ${presets.map((m) => `<button type="button" class="timer-chip${timerMinutes === m ? ' selected' : ''}" data-min="${m}">${m >= 60 ? `${m / 60}h` : `${m}m`}</button>`).join('')}
    </div>
    <div class="timer-custom">
      <input type="range" id="timerRange" min="1" max="${MAX_TIMER_MIN}" step="1" value="${timerMinutes}" />
      <div class="timer-num-wrap">
        <input type="number" id="timerNum" min="1" max="${MAX_TIMER_MIN}" value="${timerMinutes}" />
        <span>min</span>
      </div>
    </div>
    <div class="timer-start-row">
      <button type="button" class="net-btn net-btn--primary timer-start-btn" id="timerStartBtn">Start ${timerMinutes} min timer</button>
    </div>
  `;

  const range = $('timerRange');
  const num = $('timerNum');
  const startBtn = $('timerStartBtn');
  const updateVal = (val) => {
    const v = Math.max(1, Math.min(MAX_TIMER_MIN, Math.round(Number(val) || 1)));
    timerMinutes = v;
    range.value = String(v);
    range.style.setProperty('--fill', `${((v - 1) / (MAX_TIMER_MIN - 1)) * 100}%`);
    num.value = String(v);
    startBtn.textContent = `Start ${v} min timer`;
    for (const c of els.timerBody.querySelectorAll('.timer-chip')) {
      c.classList.toggle('selected', Number(c.dataset.min) === v);
    }
  };
  range.style.setProperty('--fill', `${((timerMinutes - 1) / (MAX_TIMER_MIN - 1)) * 100}%`);
  for (const chip of els.timerBody.querySelectorAll('.timer-chip')) {
    chip.addEventListener('click', () => updateVal(Number(chip.dataset.min)));
  }
  range.addEventListener('input', () => updateVal(range.value));
  num.addEventListener('input', () => {
    if (num.value !== '') updateVal(num.value);
  });
  num.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      startTimer(num.value);
    }
  });
  startBtn.addEventListener('click', () => startTimer(timerMinutes));
}

/* ---------- Battery popover ---------- */
function renderBatteryPop() {
  const b = state.battery;
  if (state.bridgeDown) {
    els.batBody.innerHTML = `<div class="note">${esc(state.bridgeDown)}</div>`;
    return;
  }
  if (!b) {
    els.batBody.innerHTML = `<div class="note">Reading battery status…</div>`;
    return;
  }
  if (!b.present) {
    els.batBody.innerHTML = `
      <div class="bat-card">
        <div class="bat-card__main">
          <span class="bat-card__pct">AC Power</span>
          <span class="bat-card__sub">No battery detected on this device</span>
        </div>
      </div>
      <div class="note" style="margin-top:8px">Battery saver is disabled on desktop / AC-only systems.</div>
    `;
    return;
  }

  const sub = b.charging
    ? 'Charging'
    : b.minutes
      ? `${Math.floor(b.minutes / 60)}h ${b.minutes % 60}m remaining`
      : 'On battery';
  const saverAllowed = b.saverSupported !== false;
  const saverChecked = !!(b.saverOn || (batterySaverPendingOn && b.charging));
  const showChargingNote = saverChecked && !!b.charging;

  els.batBody.innerHTML = `
    <div class="bat-card">
      <div class="bat-card__main">
        <span class="bat-card__pct">${b.percent}%</span>
        <span class="bat-card__sub">${esc(sub)}</span>
      </div>
    </div>
    <div class="bat-saver-block">
      <div class="bat-saver-row">
        <div class="bat-saver-row__text">
          <div class="bat-saver-row__title">Battery saver</div>
          <div class="bat-saver-row__desc">Limit background activity &amp; dim display</div>
        </div>
        <button class="switch" id="saverSwitch" role="switch" aria-checked="${saverChecked ? 'true' : 'false'}" aria-label="Toggle battery saver" ${saverAllowed && !saverBusy ? '' : 'disabled'}></button>
      </div>
      ${showChargingNote ? '<div class="bat-saver-note">Activates automatically once unplugged</div>' : ''}
    </div>
  `;

  const sw = $('saverSwitch');
  sw?.addEventListener('click', async () => {
    if (!saverAllowed || saverBusy) return;
    const target = !saverChecked;
    saverBusy = true;
    renderBatteryPop();
    try {
      const res = await host.setBatterySaver(target);
      if (!res?.ok) {
        toast(res?.error || 'Could not change battery saver');
      } else {
        batterySaverPendingOn = target && !!res.data?.charging && !res.data?.saverOn;
      }
    } catch (err) {
      toast(err?.message || 'Could not change battery saver');
    } finally {
      saverBusy = false;
      renderBatteryPop();
    }
  });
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
  collapse();
  host.openSettings();
});
$('chatBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  collapse();
  host.openChat();
});
const snipBtn = $('snipBtn');
snipBtn.addEventListener('click', () => {
  if (state.platform !== 'win32') {
    toast('Snipping shortcut is only wired up on Windows');
    return;
  }
  collapse();
  setTimeout(() => host.screenshot(), 280);
});

/* ---------- accent color ---------- */
function applyAccent() {
  const a = state.accent;
  if (!a) return;
  const s = document.documentElement.style;
  s.setProperty('--blue', a.blue);
  s.setProperty('--blue-deep', a.deep);
  s.setProperty('--accent-rgb', a.rgb);
  s.setProperty('--accent-deep-rgb', a.deepRgb);
}

/* ---------- state sync ---------- */
const RENDERERS = {
  media: renderMedia,
  volume: () => {
    if (!volumeDragging) renderVolume();
  },
  toggles: () => {
    renderToggles();
    renderStatus();
  },
  battery: renderStatus,
  network: renderStatus,
  bluetooth: renderStatus,
  clipboard: renderClipboard,
  shelf: renderShelf,
  alerts: renderAlerts,
  accent: applyAccent,
  layout: () => applyLayout(dragState ? dragOriginMode : null),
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
  applyAccent();
  applyLayout();
  renderMedia();
  renderVolume();
  renderToggles();
  renderStatus();
  renderClipboard();
  renderShelf();
  renderAlerts();
}
init();
