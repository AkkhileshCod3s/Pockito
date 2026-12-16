import './style.css';
import logoUrl from '../../build/icon-256.png?inline';
import { NOTCH_COLORS, notchColor } from '../shared/notchColors.js';

const host = window.settingsHost;
const root = document.getElementById('settings-root');

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  paw: svg('<circle cx="7" cy="8" r="2"/><circle cx="12" cy="5.5" r="2"/><circle cx="17" cy="8" r="2"/><path d="M12 11c-3 0-5.5 2.6-5.5 5.2 0 1.6 1.2 2.8 2.8 2.8 1 0 1.8-.5 2.7-.5s1.7.5 2.7.5c1.6 0 2.8-1.2 2.8-2.8C17.5 13.6 15 11 12 11z"/>'),
  size: svg('<path d="M4 20L20 4"/><path d="M4 14v6h6"/><path d="M20 10V4h-6"/>'),
  walk: svg('<path d="M4 17h4l2-5 3 8 2-11 2 8h5"/>'),
  power: svg('<path d="M12 3v8"/><path d="M6.3 6.5a8 8 0 1 0 11.4 0"/>'),
  spark: svg('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  notch: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M9 5v2.5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V5"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 5v6h-6"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-8 8H4l2.5-2.5A8 8 0 1 1 21 12z"/>'),
  key: svg('<circle cx="8" cy="14" r="4"/><path d="M11 11l9-9"/><path d="M17 5l3 3"/>'),
};

root.innerHTML = `
  <div class="shell">
    <header class="titlebar">
      <div class="brand">
        <img class="brand__logo" src="${logoUrl}" alt="Pockito" draggable="false" />
        Pockito <span class="brand__sub">Settings</span>
      </div>
      <button class="close-btn" id="closeBtn" title="Close">${ICONS.x}</button>
    </header>
    <div class="body">
      <section class="card">
        <div class="card__head">${ICONS.paw} Pet</div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">Companion</div>
            <div class="row__desc">Who lives on your screen</div>
          </div>
          <select id="mobSelect" aria-label="Companion"></select>
        </div>
        <div class="field">
          <div class="field__label"><span id="nameLabel">Name your pet</span><span class="count" id="nameCount">0/16</span></div>
          <div class="name-line">
            <input type="text" id="nameInput" maxlength="16" autocomplete="off" spellcheck="false" />
            <button class="btn btn--primary" id="nameSave">Save</button>
          </div>
          <div class="hint">Letters, numbers, spaces, ' and - · leave empty to use the default name</div>
        </div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">Hide pet</div>
            <div class="row__desc">Tuck your companion away — bring it back here or from the tray</div>
          </div>
          <button class="switch" id="hideToggle" role="switch" aria-label="Hide pet"></button>
        </div>
      </section>

      <section class="card">
        <div class="card__head">${ICONS.size} Appearance</div>
        <div class="field">
          <div class="field__label"><span>Pet size</span></div>
          <div class="seg" id="sizeSeg" role="radiogroup" aria-label="Pet size"></div>
        </div>
      </section>

      <section class="card">
        <div class="card__head">${ICONS.walk} Behavior</div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">Wanders around</div>
            <div class="row__desc">Strolls across the bottom of your screen</div>
          </div>
          <button class="switch" id="walkToggle" role="switch" aria-label="Wanders around"></button>
        </div>
        <div class="field">
          <div class="field__label"><span>Walk speed</span></div>
          <div class="range-line">
            <input type="range" id="speedRange" min="0.5" max="2" step="0.25" aria-label="Walk speed" />
            <span class="range-val" id="speedVal">1×</span>
          </div>
        </div>
        <div class="field">
          <div class="field__label"><span>Sleep when idle</span></div>
          <div class="seg" id="sleepSeg" role="radiogroup" aria-label="Sleep when idle"></div>
        </div>
      </section>

      <section class="card">
        <div class="card__head">${ICONS.power} Startup</div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">Open at login</div>
            <div class="row__desc">Pockito starts with Windows</div>
          </div>
          <button class="switch" id="loginToggle" role="switch" aria-label="Open at login"></button>
        </div>
      </section>

      <section class="card">
        <div class="card__head">${ICONS.spark} AI features</div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">Use AI features</div>
            <div class="row__desc">Chat with your pet, powered by Groq</div>
          </div>
          <button class="switch" id="aiToggle" role="switch" aria-label="Use AI features"></button>
        </div>
        <div class="row">
          <div class="keyline" id="keyLine"><span class="keyline__dot"></span><span id="keyText">No API key</span></div>
        </div>
        <div class="btn-row">
          <button class="btn" id="keyBtn">${ICONS.key}<span id="keyBtnText">Add API key…</span></button>
          <button class="btn btn--danger" id="removeKeyBtn">Remove key</button>
          <button class="btn btn--primary" id="chatBtn">${ICONS.chat} Chat</button>
        </div>
      </section>

      <section class="card">
        <div class="card__head">${ICONS.notch} Notch</div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">Show notch panel</div>
            <div class="row__desc">Media, volume, clipboard and more at the top of your screen</div>
          </div>
          <button class="switch" id="notchToggle" role="switch" aria-label="Show notch panel"></button>
        </div>
        <div class="field">
          <div class="field__label"><span>Notch color</span><span class="count" id="notchColorName">Blue</span></div>
          <div class="swatches" id="notchSwatches" role="radiogroup" aria-label="Notch color"></div>
          <div class="hint">Re-tints the notch accents only — the frosted glass stays the same</div>
        </div>
      </section>

      <section class="card">
        <div class="card__head">${ICONS.refresh} Updates</div>
        <div class="update-line">
          <div>
            <div class="update-ver" id="verText">Pockito</div>
            <div class="update-status" id="updateStatus"><span class="spinner"></span><span id="updateText"></span></div>
          </div>
          <button class="btn btn--primary" id="updateBtn">Check for updates</button>
        </div>
        <div class="btn-row">
          <button class="link-btn" id="releasesLink">View GitHub releases →</button>
        </div>
      </section>

      <div class="footer">
        <span id="footVer"></span>
        <span>Made with care · Pockito</span>
      </div>
    </div>
    <div class="toast" id="toast"></div>
  </div>
`;

const $ = (id) => document.getElementById(id);
const els = {
  close: $('closeBtn'),
  mob: $('mobSelect'),
  nameLabel: $('nameLabel'),
  nameInput: $('nameInput'),
  nameCount: $('nameCount'),
  nameSave: $('nameSave'),
  hide: $('hideToggle'),
  sizeSeg: $('sizeSeg'),
  walk: $('walkToggle'),
  speed: $('speedRange'),
  speedVal: $('speedVal'),
  sleepSeg: $('sleepSeg'),
  login: $('loginToggle'),
  ai: $('aiToggle'),
  keyLine: $('keyLine'),
  keyText: $('keyText'),
  keyBtn: $('keyBtn'),
  keyBtnText: $('keyBtnText'),
  removeKey: $('removeKeyBtn'),
  chat: $('chatBtn'),
  notch: $('notchToggle'),
  notchSwatches: $('notchSwatches'),
  notchColorName: $('notchColorName'),
  ver: $('verText'),
  updateStatus: $('updateStatus'),
  updateText: $('updateText'),
  updateBtn: $('updateBtn'),
  releases: $('releasesLink'),
  footVer: $('footVer'),
  toast: $('toast'),
};

let state = null;
let lastMob = null;
let mobSignature = '';
let toastTimer = null;

function toast(text, good = false) {
  els.toast.textContent = text;
  els.toast.classList.toggle('good', good);
  els.toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('on'), 1600);
}

async function set(patch, message = 'Saved') {
  const next = await host.set(patch);
  if (next) render(next);
  toast(message, true);
}

function setSwitch(el, on) {
  el.setAttribute('aria-checked', on ? 'true' : 'false');
}

function buildSeg(container, options, current, onPick) {
  container.innerHTML = '';
  for (const opt of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', opt.value === current ? 'true' : 'false');
    b.classList.toggle('selected', opt.value === current);
    b.innerHTML = opt.label + (opt.sub ? `<small>${opt.sub}</small>` : '');
    b.addEventListener('click', () => {
      if (opt.value !== current) onPick(opt.value);
    });
    container.appendChild(b);
  }
}

function renderMobOptions() {
  const { mobs, settings } = state;
  const sig = JSON.stringify([mobs, settings.petNames]);
  if (sig === mobSignature) {
    els.mob.value = settings.mob;
    return;
  }
  mobSignature = sig;
  els.mob.innerHTML = '';
  for (const [key, label] of Object.entries(mobs)) {
    const o = document.createElement('option');
    o.value = key;
    const custom = settings.petNames?.[key];
    o.textContent = custom ? `${custom} · ${label}` : label;
    els.mob.appendChild(o);
  }
  els.mob.value = settings.mob;
}

function renderName() {
  const { settings, mobs, maxName } = state;
  const label = mobs[settings.mob] ?? 'pet';
  const saved = settings.petNames?.[settings.mob] ?? '';
  els.nameLabel.textContent = saved ? `Rename ${saved}` : `Name your ${label}`;
  els.nameInput.placeholder = `Name your ${label}…`;
  els.nameInput.maxLength = maxName;
  if (document.activeElement !== els.nameInput || lastMob !== settings.mob) {
    els.nameInput.value = saved;
    els.nameCount.textContent = `${saved.length}/${maxName}`;
  }
  lastMob = settings.mob;
}

function renderUpdate() {
  const u = state.update;
  els.ver.textContent = `Pockito v${state.version}`;
  els.footVer.textContent = `v${state.version}`;
  els.updateStatus.classList.remove('busy');
  els.updateBtn.disabled = false;
  els.updateBtn.classList.add('btn--primary');
  switch (u.state) {
    case 'checking':
      els.updateStatus.classList.add('busy');
      els.updateText.textContent = 'Checking for updates…';
      els.updateBtn.textContent = 'Checking…';
      els.updateBtn.disabled = true;
      break;
    case 'downloading':
      els.updateStatus.classList.add('busy');
      els.updateText.textContent = `Downloading v${u.version}…`;
      els.updateBtn.textContent = 'Downloading…';
      els.updateBtn.disabled = true;
      break;
    case 'ready':
      els.updateText.textContent = `v${u.version} downloaded and ready`;
      els.updateBtn.textContent = 'Restart to install';
      break;
    case 'available':
      els.updateText.textContent = `v${u.version} is available`;
      els.updateBtn.textContent = `Download v${u.version}`;
      break;
    default:
      els.updateText.textContent = 'Check GitHub releases for a newer version';
      els.updateBtn.textContent = 'Check for updates';
  }
}

function renderNotchColor() {
  const current = state.settings.notchColor;
  els.notchColorName.textContent = NOTCH_COLORS[current]?.label || 'Blue';
  els.notchSwatches.innerHTML = '';
  for (const [key, c] of Object.entries(NOTCH_COLORS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c.blue;
    b.title = c.label;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', key === current ? 'true' : 'false');
    b.setAttribute('aria-label', c.label);
    b.classList.toggle('selected', key === current);
    b.addEventListener('click', () => {
      if (key !== current) set({ notchColor: key }, `Notch color: ${c.label}`);
    });
    els.notchSwatches.appendChild(b);
  }
}

function applyAccent(key) {
  const a = notchColor(key);
  const s = document.documentElement.style;
  s.setProperty('--blue', a.blue);
  s.setProperty('--blue-deep', a.deep);
  s.setProperty('--accent-rgb', a.rgb);
  s.setProperty('--accent-deep-rgb', a.deepRgb);
}

function render(next) {
  state = next;
  const s = state.settings;
  applyAccent(s.notchColor);

  renderMobOptions();
  renderName();

  buildSeg(
    els.sizeSeg,
    Object.entries(state.sizes).map(([name, px]) => ({ value: px, label: name[0].toUpperCase() + name.slice(1), sub: `${px}px` })),
    s.petSize,
    (px) => set({ petSize: px }),
  );

  setSwitch(els.walk, !!s.autoWalk);
  const speed = Number(s.walkSpeed) || 1;
  els.speed.value = String(speed);
  els.speed.style.setProperty('--fill', `${((speed - 0.5) / 1.5) * 100}%`);
  els.speedVal.textContent = `${speed}×`;

  buildSeg(
    els.sleepSeg,
    [
      { value: 0, label: 'Never' },
      { value: 2, label: '2 min' },
      { value: 5, label: '5 min' },
      { value: 15, label: '15 min' },
    ],
    s.idleSleepMin,
    (min) => set({ idleSleepMin: min }),
  );

  setSwitch(els.login, !!s.openAtLogin);
  setSwitch(els.hide, !!s.petHidden);
  setSwitch(els.ai, !!state.ai.enabled);
  setSwitch(els.notch, !!s.notchEnabled);
  renderNotchColor();

  els.keyLine.classList.toggle('ok', state.ai.hasKey);
  els.keyText.textContent = state.ai.hasKey ? 'Groq API key saved' : 'No API key yet';
  els.keyBtnText.textContent = state.ai.hasKey ? 'Change key…' : 'Add API key…';
  els.removeKey.style.display = state.ai.hasKey ? '' : 'none';
  els.chat.style.display = state.ai.enabled && state.ai.hasKey ? '' : 'none';

  renderUpdate();
}

/* ---------- Events ---------- */
els.close.addEventListener('click', () => host.close());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') host.close();
});

els.mob.addEventListener('change', () => set({ mob: els.mob.value }, 'Companion changed'));

async function saveName() {
  const next = await host.saveName(state.settings.mob, els.nameInput.value);
  if (next) render(next);
  const saved = next?.settings.petNames?.[next.settings.mob] ?? '';
  els.nameInput.value = saved;
  els.nameCount.textContent = `${saved.length}/${state.maxName}`;
  toast(saved ? `Named ${saved}` : 'Name cleared', true);
  els.nameInput.blur();
}
els.nameSave.addEventListener('click', saveName);
els.nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') saveName();
});
els.nameInput.addEventListener('input', () => {
  els.nameCount.textContent = `${els.nameInput.value.length}/${state.maxName}`;
});

els.walk.addEventListener('click', () => set({ autoWalk: !state.settings.autoWalk }));
els.hide.addEventListener('click', () => set({ petHidden: !state.settings.petHidden }, state.settings.petHidden ? 'Pet shown' : 'Pet hidden'));
els.login.addEventListener('click', () => set({ openAtLogin: !state.settings.openAtLogin }));
els.notch.addEventListener('click', () => set({ notchEnabled: !state.settings.notchEnabled }));

els.speed.addEventListener('input', () => {
  const v = Number(els.speed.value);
  els.speed.style.setProperty('--fill', `${((v - 0.5) / 1.5) * 100}%`);
  els.speedVal.textContent = `${v}×`;
});
els.speed.addEventListener('change', () => set({ walkSpeed: Number(els.speed.value) }));

els.ai.addEventListener('click', () => {
  if (!state.ai.enabled && !state.ai.hasKey) {
    host.openSetup();
    toast('Add an API key to enable AI features');
    return;
  }
  set({ aiEnabled: !state.ai.enabled });
});
els.keyBtn.addEventListener('click', () => host.openSetup());
els.removeKey.addEventListener('click', async () => {
  const next = await host.deleteKey();
  if (next) render(next);
  toast('API key removed', true);
});
els.chat.addEventListener('click', () => host.openChat());

els.updateBtn.addEventListener('click', () => {
  const u = state.update;
  if (u.state === 'ready') host.installUpdate();
  else if (u.state === 'available') host.openReleases();
  else if (u.state === 'idle') {
    host.checkUpdates();
    els.updateStatus.classList.add('busy');
    els.updateText.textContent = 'Checking for updates…';
    els.updateBtn.textContent = 'Checking…';
    els.updateBtn.disabled = true;
  }
});
els.releases.addEventListener('click', () => host.openReleases());

host.onState(render);
host.getState().then(render);