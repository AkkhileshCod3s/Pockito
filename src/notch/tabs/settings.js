import { bindAccentPicker } from '../accentPicker.js';
import { ICONS } from '../icons.js';
import { esc, h } from '../util.js';

const SLEEP_OPTIONS = [
  { min: 0, label: 'Never' },
  { min: 2, label: '2 min' },
  { min: 5, label: '5 min' },
  { min: 15, label: '15 min' },
];

export function create(ctx) {
  const el = h('div', 'view view--settings');
  const host = ctx.host;
  let state = null;
  let syncPicker;
  let signature = '';
  let requestId = 0;

  el.innerHTML = `<div class="set-wrap"><div class="widget__loading"><span class="spinner"></span> Loading settings…</div></div>`;
  const wrap = el.querySelector('.set-wrap');

  const switchHtml = (id, on) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span class="switch__track"></span></label>`;

  function segHtml(group, options, selected) {
    return `<div class="set-seg" data-seg="${group}">${options.map((o) =>
      `<button class="chipbtn${o.value === selected ? ' is-active' : ''}" data-val="${o.value}">${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>`;
  }

  function render() {
    if (!state) return;
    const s = state.settings;
    const ai = state.ai;
    const u = state.update || { state: 'idle' };
    const name = s.petNames?.[s.mob] || '';

    wrap.innerHTML = `
      <div class="set-card">
        <div class="set-card__head">${ICONS.sparkles}<span>Pet</span></div>
        <div class="set-row">
          <div class="set-row__label"><div class="set-row__title">Character</div><div class="set-row__desc">Which pet lives on your desktop</div></div>
          <select class="set-select" id="set-mob"></select>
        </div>
        <div class="set-field">
          <div class="set-field__label"><span>Name</span><span class="set-count" id="set-count">${name.length}/${state.maxName}</span></div>
          <div class="set-name-line">
            <input type="text" class="set-input" id="set-name" maxlength="${state.maxName}" placeholder="${esc(state.mobs[s.mob] || 'Pet')}" value="${esc(name)}" spellcheck="false">
            <button class="btn btn--accent btn--sm" id="set-name-save">Save</button>
          </div>
          <div class="set-hint">Letters, numbers, spaces, - and ' · up to ${state.maxName} characters.</div>
        </div>
        <div class="set-row">
          <div class="set-row__label"><div class="set-row__title">Hide pet</div><div class="set-row__desc">Hide the character (tray icon brings it back)</div></div>
          ${switchHtml('set-hide', s.petHidden)}
        </div>
      </div>

      <div class="set-card">
        <div class="set-card__head">${ICONS.monitor}<span>Appearance</span></div>
        <div class="set-field">
          <div class="set-field__label"><span>Size</span></div>
          ${segHtml('size', [{ value: state.sizes.small, label: 'Small' }, { value: state.sizes.medium, label: 'Medium' }, { value: state.sizes.large, label: 'Large' }], s.petSize)}
        </div>
      </div>

      <div class="set-card">
        <div class="set-card__head">${ICONS.activity}<span>Behavior</span></div>
        <div class="set-row">
          <div class="set-row__label"><div class="set-row__title">Auto walk</div><div class="set-row__desc">Wander along the bottom of the screen</div></div>
          ${switchHtml('set-walk', s.autoWalk)}
        </div>
        <div class="set-field">
          <div class="set-field__label"><span>Walk speed</span><span class="set-range-val" id="set-speed-val">${s.walkSpeed.toFixed(2)}×</span></div>
          <input type="range" class="slider" id="set-speed" min="0.5" max="2" step="0.25" value="${s.walkSpeed}">
        </div>
        <div class="set-field">
          <div class="set-field__label"><span>Fall asleep after</span></div>
          ${segHtml('sleep', SLEEP_OPTIONS.map((o) => ({ value: o.min, label: o.label })), s.idleSleepMin)}
        </div>
      </div>

      <div class="set-card">
        <div class="set-card__head">${ICONS.bolt}<span>Startup</span></div>
        <div class="set-row">
          <div class="set-row__label"><div class="set-row__title">Open at login</div><div class="set-row__desc">Start Pockito when you sign in</div></div>
          ${switchHtml('set-login', s.openAtLogin)}
        </div>
      </div>

      <div class="set-card">
        <div class="set-card__head">${ICONS.chat}<span>AI chat</span></div>
        <div class="set-row">
          <div class="set-row__label"><div class="set-row__title">Enable AI chat</div><div class="set-row__desc">Chat with your pet, powered by Groq</div></div>
          ${switchHtml('set-ai', ai.enabled)}
        </div>
        <div class="set-field">
          <div class="set-keyline${ai.hasKey ? ' ok' : ''}"><span class="set-keyline__dot"></span><span>${ai.hasKey ? 'Groq API key configured' : 'No API key configured'}</span></div>
          <div class="set-btn-row">
            <button class="btn btn--sm" id="set-key">${ai.hasKey ? 'Change key' : 'Add key'}</button>
            ${ai.hasKey ? '<button class="btn btn--sm set-danger" id="set-key-remove">Remove key</button>' : ''}
            <button class="btn btn--sm" id="set-chat">${ICONS.chat}<span>Open chat panel</span></button>
          </div>
        </div>
      </div>

      <div class="set-card">
        <div class="set-card__head">${ICONS.sliders}<span>Notch</span></div>
        <div class="set-row">
          <div class="set-row__label"><div class="set-row__title">Enable notch panel</div><div class="set-row__desc">The glass control panel at the top of your screen</div></div>
          ${switchHtml('set-notch', s.notchEnabled)}
        </div>
        <div class="set-field">
          <div class="set-field__label"><span>Button accent color</span><span class="set-range-val" id="set-accent-preview">${esc(s.notchAccent || '#4da3ff')}</span></div>
          <div class="cp" id="set-cp">
            <div class="cp-sv" id="cp-sv">
              <div class="cp-sv__white"></div>
              <div class="cp-sv__black"></div>
              <span class="cp-sv__thumb" id="cp-sv-thumb"></span>
            </div>
            <div class="cp-side">
              <div class="cp-hue" id="cp-hue">
                <span class="cp-hue__thumb" id="cp-hue-thumb"></span>
              </div>
              <div class="cp-controls">
                <span class="cp-swatch" id="cp-swatch"></span>
                <input type="text" class="set-input cp-hex" id="set-accent-hex" maxlength="7" value="${esc(s.notchAccent || '#4da3ff')}" placeholder="#4da3ff" spellcheck="false">
                <button class="btn btn--sm" id="set-accent-reset" title="Reset to default blue">Reset</button>
              </div>
            </div>
          </div>
          <div class="set-hint">Applies to control buttons and active tiles inside the notch panel only.</div>
        </div>
      </div>

      <div class="set-card">
        <div class="set-card__head">${ICONS.refresh}<span>Updates</span></div>
        <div class="set-update">
          <div>
            <div class="set-update__ver">Pockito v${esc(state.version)}</div>
            <div class="set-update__status" id="set-update-status"><span class="spinner"></span><span id="set-update-text"></span></div>
          </div>
          <button class="btn btn--sm" id="set-update-btn">Check for updates</button>
        </div>
        <div class="set-btn-row"><button class="set-link" id="set-releases">View releases</button></div>
      </div>`;

    renderMobOptions();
    bind();
    renderUpdate(u);
    paintSpeed();
  }

  function renderMobOptions() {
    const sel = wrap.querySelector('#set-mob');
    if (!sel) return;
    sel.innerHTML = Object.entries(state.mobs).map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('');
    sel.value = state.settings.mob;
  }

  function paintSpeed() {
    const range = wrap.querySelector('#set-speed');
    if (!range) return;
    const pct = ((Number(range.value) - 0.5) / 1.5) * 100;
    range.style.setProperty('--fill', `${pct}%`);
  }

  async function set(patch, msg) {
    const id = ++requestId;
    try {
      const res = await host.settingsSet(patch);
      if (id !== requestId) return;
      if (!res?.ok || !res.settings) throw new Error(res?.error || 'Could not save settings');
      applyState({ ...state, settings: res.settings });
      if (msg) ctx.toast(msg);
    } catch (err) {
      if (id !== requestId) return;
      if ('notchAccent' in patch) syncPicker(state.settings.notchAccent);
      ctx.toast(err.message);
    }
  }

  function bindSeg(group, onPick) {
    wrap.querySelectorAll(`[data-seg="${group}"] .chipbtn`).forEach((btn) => {
      btn.addEventListener('click', () => onPick(btn.dataset.val));
    });
  }

  function bind() {
    const $ = (id) => wrap.querySelector(`#${id}`);

    $('set-mob').addEventListener('change', (e) => set({ mob: e.target.value }));

    const nameInput = $('set-name');
    const count = $('set-count');
    nameInput.addEventListener('input', () => { count.textContent = `${nameInput.value.length}/${state.maxName}`; });
    const saveName = async () => {
      const res = await host.settingsSaveName(state.settings.mob, nameInput.value);
      if (res?.ok && res.settings) {
        applyState({ ...state, settings: res.settings });
        nameInput.value = state.settings.petNames?.[state.settings.mob] || '';
        count.textContent = `${nameInput.value.length}/${state.maxName}`;
        ctx.toast(nameInput.value ? 'Name saved' : 'Using default name');
      }
    };
    $('set-name-save').addEventListener('click', saveName);
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveName(); });

    $('set-hide').addEventListener('change', (e) => set({ petHidden: e.target.checked }));
    bindSeg('size', (v) => set({ petSize: Number(v) }));
    $('set-walk').addEventListener('change', (e) => set({ autoWalk: e.target.checked }));

    const speed = $('set-speed');
    const speedVal = $('set-speed-val');
    speed.addEventListener('input', () => { speedVal.textContent = `${Number(speed.value).toFixed(2)}×`; paintSpeed(); });
    speed.addEventListener('change', () => set({ walkSpeed: Number(speed.value) }));

    bindSeg('sleep', (v) => set({ idleSleepMin: Number(v) }));
    $('set-login').addEventListener('change', (e) => set({ openAtLogin: e.target.checked }));

    $('set-ai').addEventListener('change', (e) => {
      if (e.target.checked && !state.ai.hasKey) {
        e.target.checked = false;
        host.settingsOpenSetup();
        ctx.toast('Add a Groq API key to enable AI chat');
        return;
      }
      set({ aiEnabled: e.target.checked });
    });
    $('set-key').addEventListener('click', () => host.settingsOpenSetup());
    $('set-key-remove')?.addEventListener('click', async () => {
      try {
        const result = await host.settingsDeleteKey();
        ctx.toast(result?.ok ? 'API key removed' : 'Could not remove API key');
      } catch { ctx.toast('Could not remove API key'); }
    });
    $('set-chat').addEventListener('click', () => host.settingsOpenChat());

    $('set-notch').addEventListener('change', (e) => set({ notchEnabled: e.target.checked }));

    syncPicker = bindAccentPicker($, ctx, () => state.settings.notchAccent, set);

    $('set-update-btn').addEventListener('click', () => {
      const u = state.update || { state: 'idle' };
      if (u.state === 'ready') host.settingsInstallUpdate();
      else if (u.state === 'available') host.settingsOpenReleases();
      else host.settingsCheckUpdates();
    });
    $('set-releases').addEventListener('click', () => host.settingsOpenReleases());
  }

  function renderUpdate(u) {
    const status = wrap.querySelector('#set-update-status');
    const text = wrap.querySelector('#set-update-text');
    const btn = wrap.querySelector('#set-update-btn');
    if (!status || !text || !btn) return;
    status.classList.remove('busy');
    btn.disabled = false;
    btn.classList.remove('btn--accent');
    switch (u.state) {
      case 'checking':
        status.classList.add('busy'); text.textContent = 'Checking for updates…';
        btn.disabled = true; btn.textContent = 'Checking…'; break;
      case 'downloading':
        status.classList.add('busy'); text.textContent = `Downloading update… ${u.percent || 0}%`;
        btn.disabled = true; btn.textContent = 'Downloading…'; break;
      case 'ready':
        text.textContent = `Version ${u.version} is ready to install.`;
        btn.textContent = 'Restart to update'; btn.classList.add('btn--accent'); break;
      case 'available':
        text.textContent = `Version ${u.version} is available.`;
        btn.textContent = 'Download'; btn.classList.add('btn--accent'); break;
      case 'error':
        text.textContent = 'Could not check for updates.';
        btn.textContent = 'Retry'; break;
      default:
        text.textContent = "You're up to date.";
        btn.textContent = 'Check for updates';
    }
  }

  function applyState(next) {
    if (!next) return;
    const { update, settings: { notchAccent, ...settings }, ...rest } = next;
    const key = JSON.stringify([settings, rest]);
    const prev = state;
    state = next;
    if (signature !== key) {
      signature = key;
      render();
      return;
    }
    if (prev.settings.notchAccent !== notchAccent && wrap.querySelector('#set-accent-hex').value !== notchAccent) syncPicker(notchAccent);
    if (JSON.stringify(update) !== JSON.stringify(prev.update)) renderUpdate(update || {});
  }

  const unsub = host.onSettingsState((next) => applyState(next));
  host.settingsGetState().then((s) => { if (s && !state) applyState(s); }).catch(() => {
    wrap.innerHTML = `<div class="widget__error">Could not load settings.</div>`;
  });

  return {
    el,
    onState() {},
    destroy() { unsub(); },
  };
}