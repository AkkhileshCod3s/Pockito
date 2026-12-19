import './style.css';
import { ICONS } from './icons.js';
import { esc, fmtTime } from './util.js';
import { create as createMusic } from './tabs/music.js';
import { create as createSearch } from './tabs/search.js';
import { create as createCalendar } from './tabs/calendar.js';
import { create as createNotes } from './tabs/notes.js';
import { create as createShelf } from './tabs/shelf.js';
import { create as createWidgets } from './tabs/widgets.js';
import { create as createTools } from './tabs/tools.js';
import { create as createTaskmgr } from './tabs/taskmgr.js';
import { create as createScreentime } from './tabs/screentime.js';
import { create as createClipboard } from './tabs/clipboard.js';
import { create as createNotifications } from './tabs/notifications.js';
import { create as createQuick } from './tabs/quick.js';
import { create as createSettings } from './tabs/settings.js';

const host = window.notchHost;
const root = document.getElementById('notch-root');

const TABS = [
  { id: 'music', icon: ICONS.music, label: 'Music', make: createMusic },
  { id: 'search', icon: ICONS.search, label: 'Search', make: createSearch },
  { id: 'calendar', icon: ICONS.calendar, label: 'Calendar & reminders', make: createCalendar },
  { id: 'notes', icon: ICONS.notes, label: 'Notes', make: createNotes },
  { id: 'shelf', icon: ICONS.shelf, label: 'File shelf', make: createShelf },
  { id: 'widgets', icon: ICONS.widgets, label: 'Widgets', make: createWidgets },
  { id: 'tools', icon: ICONS.wrench, label: 'Tools', make: createTools },
  { id: 'taskmgr', icon: ICONS.activity, label: 'Task manager', make: createTaskmgr },
  { id: 'screentime', icon: ICONS.clock, label: 'Screen time', make: createScreentime },
  { id: 'clipboard', icon: ICONS.copy, label: 'Clipboard', make: createClipboard },
  { id: 'feed', icon: ICONS.bell, label: 'Notifications', make: createNotifications },
  { id: 'quick', icon: ICONS.sliders, label: 'Quick controls', make: createQuick },
  { id: 'settings', icon: ICONS.gear, label: 'Settings', make: createSettings },
];

let state = {
  caps: {}, media: null, volume: null, battery: null, network: null,
  bluetooth: null, toggles: null, clipboard: [], shelf: [], notifications: [],
  badge: 0, hotkeyOk: false,
};

/* ---------- DOM ---------- */
root.innerHTML = `
  <div class="notch">
    <div class="pill" id="pill">
      <div class="pill__bg"></div>
      <div class="pill__inner">
        <span class="pill__time"></span>
        <span class="pill__date"></span>
        <span class="pill__timer" hidden>${ICONS.timer}<b></b></span>
      </div>
      <span class="pill__badge" hidden></span>
    </div>
    <div class="panel" id="panel" hidden>
      <div class="panel__clip">
        <div class="panel__bar">
          <div class="panel__tabs" id="tabs"></div>
          <div class="panel__utils">
            <button class="tabbtn tabbtn--util" id="util-chat" title="Pockito chat">${ICONS.chat}</button>
            <button class="tabbtn tabbtn--util" id="util-collapse" title="Collapse">${ICONS.chevronUp}</button>
          </div>
        </div>
        <div class="panel__body" id="body"></div>
        <div class="panel__toast" id="toast" hidden></div>
      </div>
    </div>
  </div>`;

const pill = document.getElementById('pill');
const panel = document.getElementById('panel');
const tabsEl = document.getElementById('tabs');
const bodyEl = document.getElementById('body');
const toastEl = document.getElementById('toast');

tabsEl.innerHTML = TABS.map((t) =>
  `<button class="tabbtn" data-tab="${t.id}" title="${esc(t.label)}">${t.icon}<span class="tabbtn__dot"></span></button>`).join('');

/* ---------- toast ---------- */
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  toastEl.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-show');
    setTimeout(() => { toastEl.hidden = true; }, 220);
  }, 2400);
}

/* ---------- timer engine ---------- */
const timer = (() => {
  let endsAt = 0;
  let pausedLeft = 0;
  let paused = false;
  let totalMin = 0;
  const status = () => {
    const running = endsAt > 0 || paused;
    const remainingSec = paused ? pausedLeft / 1000 : Math.max(0, (endsAt - Date.now()) / 1000);
    return { running, paused, remainingSec, totalMin };
  };
  return {
    status,
    start(min) { totalMin = min; paused = false; pausedLeft = 0; endsAt = Date.now() + min * 60000; renderPillTimer(); },
    toggle() {
      if (!status().running) return;
      if (paused) { endsAt = Date.now() + pausedLeft; paused = false; pausedLeft = 0; }
      else { pausedLeft = Math.max(0, endsAt - Date.now()); paused = true; endsAt = 0; }
      renderPillTimer();
    },
    add(min) {
      if (!status().running) return;
      totalMin += min;
      if (paused) pausedLeft += min * 60000; else endsAt += min * 60000;
      renderPillTimer();
    },
    cancel() { endsAt = 0; paused = false; pausedLeft = 0; totalMin = 0; renderPillTimer(); },
    tick() {
      if (!paused && endsAt > 0 && Date.now() >= endsAt) {
        const label = totalMin >= 60 ? `${Math.floor(totalMin / 60)}h ${totalMin % 60 || ''}`.trim() : `${totalMin} min`;
        endsAt = 0; totalMin = 0;
        host.timerDone(`${label} timer`);
        toast('Timer finished');
      }
      renderPillTimer();
    },
  };
})();

/* ---------- context for tabs ---------- */
const ctx = {
  host,
  get state() { return state; },
  toast,
  timer,
  openTab: (id) => openTab(id),
  collapse: () => collapse(),
};

/* ---------- tab switching ---------- */
let activeTab = null;
let activeId = null;
let swapSeq = 0;

function openTab(id) {
  const def = TABS.find((t) => t.id === id);
  if (!def || id === activeId) {
    if (id === activeId && activeTab?.focusSearch) activeTab.focusSearch();
    return;
  }
  const seq = ++swapSeq;
  tabsEl.querySelectorAll('.tabbtn').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === id));
  const prev = activeTab;
  const prevEl = prev?.el;
  let next;
  try { next = def.make(ctx); } catch (err) {
    console.error('[Notch] tab failed', id, err);
    toast('That view failed to load');
    return;
  }
  activeTab = next;
  activeId = id;
  next.el.classList.add('view-enter');
  bodyEl.appendChild(next.el);
  setTimeout(() => next.el.classList.remove('view-enter'), 30);
  if (prevEl) {
    prevEl.classList.add('view-exit');
    setTimeout(() => {
      if (seq === swapSeq || prevEl.isConnected) {
        prevEl.remove();
        try { prev.destroy(); } catch {}
      }
    }, 160);
  }
}

tabsEl.querySelectorAll('.tabbtn').forEach((btn) => {
  btn.addEventListener('click', () => openTab(btn.dataset.tab));
});
document.getElementById('util-chat').addEventListener('click', () => host.openChat());
document.getElementById('util-collapse').addEventListener('click', () => collapse());

/* ---------- expand / collapse ---------- */
let expanded = false;
let pinned = false;
let leaveTimer = null;
let collapseHideTimer = null;

function expand(pin) {
  clearTimeout(leaveTimer);
  leaveTimer = null;
  clearTimeout(collapseHideTimer);
  collapseHideTimer = null;
  if (pin) pinned = true;
  if (!expanded) {
    expanded = true;
    const wasHidden = panel.hidden;
    panel.hidden = false;
    setOver(true);
    host.setExpanded(true, !!pin);
    pill.classList.add('is-hidden');
    if (wasHidden) {
      panel.classList.remove('is-open');
      // Double rAF guarantees Chromium paints the collapsed starting frame so
      // the 0.4s spring transition plays smoothly every time.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (expanded) panel.classList.add('is-open');
        });
      });
    } else {
      panel.classList.add('is-open');
    }
    if (!activeId) openTab('music');
  } else if (pin) {
    host.setExpanded(true, true);
  }
}

function collapse() {
  clearTimeout(leaveTimer);
  leaveTimer = null;
  clearTimeout(collapseHideTimer);
  collapseHideTimer = null;
  if (!expanded) return;
  expanded = false;
  pinned = false;
  panel.classList.remove('is-open');
  pill.classList.remove('is-hidden');
  host.setExpanded(false);
  collapseHideTimer = setTimeout(() => {
    collapseHideTimer = null;
    if (!expanded) panel.hidden = true;
  }, 420);
  setOver(false);
}

function pinIfNeeded() {
  if (expanded && !pinned) {
    pinned = true;
    host.setExpanded(true, true);
  }
}

panel.addEventListener('mousedown', pinIfNeeded);

/* ---------- pointer routing ---------- */
let pointerOver = false;
function setOver(over) {
  if (over === pointerOver) return;
  pointerOver = over;
  host.setPointerOver(over);
}

function pointInEl(el, x, y) {
  if (!el || typeof x !== 'number' || typeof y !== 'number') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function hitInteractive(target, clientX, clientY) {
  const overPill = (target instanceof Node && pill.contains(target)) || pointInEl(pill, clientX, clientY);
  if (overPill) return { over: true, onPill: true };
  const overPanel = !panel.hidden && ((target instanceof Node && panel.contains(target)) || pointInEl(panel, clientX, clientY));
  if (overPanel) return { over: true, onPill: false };
  return { over: false, onPill: false };
}

function scheduleLeave() {
  if (!expanded || pinned || leaveTimer) return;
  leaveTimer = setTimeout(() => {
    leaveTimer = null;
    if (expanded && !pinned) collapse();
  }, 260);
}

pill.addEventListener('mouseenter', () => {
  clearTimeout(leaveTimer);
  leaveTimer = null;
  setOver(true);
  if (!expanded) expand(false);
});

pill.addEventListener('click', () => {
  setOver(true);
  expand(true);
});

panel.addEventListener('mouseenter', () => {
  clearTimeout(leaveTimer);
  leaveTimer = null;
  setOver(true);
});

document.addEventListener('mousemove', (e) => {
  const hit = hitInteractive(e.target, e.clientX, e.clientY);
  if (hit.over) {
    setOver(true);
    clearTimeout(leaveTimer);
    leaveTimer = null;
    if (!expanded && hit.onPill) expand(false);
    return;
  }
  setOver(false);
  scheduleLeave();
});

document.addEventListener('mouseleave', () => {
  setOver(false);
  scheduleLeave();
});

host.onCollapse(() => collapse());

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && expanded) { e.preventDefault(); collapse(); }
});

/* ---------- pill rendering ---------- */
const pillTime = pill.querySelector('.pill__time');
const pillDate = pill.querySelector('.pill__date');
const pillTimerEl = pill.querySelector('.pill__timer');
const pillTimerVal = pill.querySelector('.pill__timer b');
const pillBadge = pill.querySelector('.pill__badge');

function renderClock() {
  const now = new Date();
  let hrs = now.getHours();
  const ampm = hrs >= 12 ? 'PM' : 'AM';
  hrs = hrs % 12 || 12;
  pillTime.innerHTML = `${hrs}:${String(now.getMinutes()).padStart(2, '0')}<small>${ampm}</small>`;
  pillDate.textContent = now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

function renderPillTimer() {
  const t = timer.status();
  pillTimerEl.hidden = !t.running;
  pillDate.hidden = t.running;
  if (t.running) {
    pillTimerVal.textContent = fmtTime(t.remainingSec);
    pillTimerEl.classList.toggle('is-paused', t.paused);
  }
}

function renderPillStatus() {
  pillBadge.hidden = !(state.badge > 0);
}

/* ---------- state sync ---------- */
host.onUpdate((patch) => {
  Object.assign(state, patch);
  renderPillStatus();
  if (activeTab) {
    try { activeTab.onState(patch); } catch (err) { console.error('[Notch] tab state error', err); }
  }
});

host.onFocusSearch(() => {
  expand(true);
  openTab('search');
  setTimeout(() => activeTab?.focusSearch?.(), 80);
});

host.onFocusSettings(() => {
  expand(true);
  openTab('settings');
});

/* ---------- file drops anywhere feed the shelf ---------- */
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) {
    e.preventDefault();
    if (!expanded) expand(false);
  }
});
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  const paths = [...e.dataTransfer.files].map((f) => {
    try { return host.getPathForFile(f); } catch { return ''; }
  }).filter(Boolean);
  if (!paths.length) return;
  host.addShelfFiles(paths);
  expand(false);
  openTab('shelf');
  toast(`${paths.length} file${paths.length === 1 ? '' : 's'} added to shelf`);
});

/* ---------- boot ---------- */
(async () => {
  try {
    const s = await host.getState();
    if (s) state = s;
  } catch {}
  renderClock();
  renderPillStatus();
  renderPillTimer();
  setInterval(renderClock, 1000);
  setInterval(() => timer.tick(), 250);
  setInterval(renderPillStatus, 5000);
})();