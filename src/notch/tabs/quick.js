import { ICONS } from '../icons.js';
import { esc, h, paintRange } from '../util.js';

export function create(ctx) {
  const el = h('div', 'view view--quick');
  el.innerHTML = `
    <div class="qc-sliders">
      <div class="qc-slider">
        <button class="iconbtn qc-mute" title="Mute">${ICONS.volume}</button>
        <input class="slider qc-vol" type="range" min="0" max="100" value="0" disabled>
        <span class="qc-slider__val qc-vol-val">—</span>
      </div>
      <div class="qc-slider">
        <span class="iconbtn qc-bright-icon">${ICONS.sun}</span>
        <input class="slider qc-bright" type="range" min="0" max="100" value="50">
        <span class="qc-slider__val qc-bright-val">—</span>
      </div>
      <div class="qc-bright-note" hidden></div>
    </div>
    <div class="qc-tiles"></div>
    <div class="qc-section">
      <button class="qc-section__head qc-wifi-head">
        <span>${ICONS.wifi} Wi-Fi networks</span><span class="qc-section__chev">${ICONS.chevronDown}</span>
      </button>
      <div class="qc-section__body qc-wifi-body" hidden>
        <div class="qc-list-tools">
          <button class="btn btn--sm qc-wifi-scan">${ICONS.refresh}<span>Scan</span></button>
          <button class="btn btn--sm qc-wifi-disconnect">${ICONS.offline}<span>Disconnect</span></button>
        </div>
        <div class="qc-wifi-list"><div class="widget__loading">Press Scan to look for networks.</div></div>
      </div>
    </div>
    <div class="qc-section">
      <button class="qc-section__head qc-bt-head">
        <span>${ICONS.bluetooth} Bluetooth devices</span><span class="qc-section__chev">${ICONS.chevronDown}</span>
      </button>
      <div class="qc-section__body qc-bt-body" hidden>
        <div class="qc-list-tools">
          <button class="btn btn--sm qc-bt-scan">${ICONS.refresh}<span>Scan for devices</span></button>
        </div>
        <div class="qc-bt-list"><div class="widget__loading">Searching for devices…</div></div>
      </div>
    </div>`;

  const $ = (sel) => el.querySelector(sel);

  /* ---------- volume ---------- */
  const volBar = $('.qc-vol');
  const volVal = $('.qc-vol-val');
  const muteBtn = $('.qc-mute');
  let volDragging = false;

  function renderVolume() {
    const v = ctx.state.volume || {};
    const err = ctx.state.errors?.volume;
    const ok = Number.isFinite(v.level);
    volBar.disabled = !ok;
    muteBtn.disabled = !ok;
    if (!ok) {
      volVal.textContent = err ? 'n/a' : '—';
      muteBtn.innerHTML = ICONS.volume;
      muteBtn.classList.remove('is-muted');
      muteBtn.title = err ? `Volume unavailable: ${err}` : 'Mute';
      return;
    }
    if (!volDragging) volBar.value = v.level;
    paintRange(volBar);
    volVal.textContent = `${Math.round(v.level)}%`;
    muteBtn.innerHTML = v.muted || v.level === 0 ? ICONS.mute : ICONS.volume;
    muteBtn.classList.toggle('is-muted', !!v.muted);
    muteBtn.title = v.muted ? 'Unmute' : 'Mute';
  }
  volBar.addEventListener('input', () => { volDragging = true; volVal.textContent = `${Math.round(volBar.value)}%`; paintRange(volBar); });
  volBar.addEventListener('change', async () => {
    volDragging = false;
    const res = await ctx.host.setVolume(Number(volBar.value));
    if (!res?.ok) ctx.toast(res?.error || 'Could not set volume');
  });
  muteBtn.addEventListener('click', async () => {
    const res = await ctx.host.setMute(!(ctx.state.volume?.muted));
    if (!res?.ok) ctx.toast(res?.error || 'Could not toggle mute');
  });

  /* ---------- brightness ---------- */
  const brightBar = $('.qc-bright');
  const brightVal = $('.qc-bright-val');
  const brightNote = $('.qc-bright-note');

  async function loadBrightness() {
    const res = await ctx.host.getBrightness().catch(() => null);
    if (destroyed) return;
    if (res?.ok && res.data?.supported) {
      brightBar.disabled = false;
      brightBar.value = res.data.value;
      paintRange(brightBar);
      brightVal.textContent = `${res.data.value}%`;
      brightNote.hidden = true;
    } else {
      brightBar.disabled = true;
      brightVal.textContent = 'n/a';
      brightNote.textContent = res?.data?.reason || res?.error || 'Brightness control unavailable on this display';
      brightNote.hidden = false;
    }
  }
  brightBar.addEventListener('input', () => { brightVal.textContent = `${brightBar.value}%`; paintRange(brightBar); });
  brightBar.addEventListener('change', async () => {
    const res = await ctx.host.setBrightness(Number(brightBar.value));
    if (!res?.ok) { ctx.toast(res?.error || 'Could not set brightness'); loadBrightness(); }
  });

  /* ---------- tiles ---------- */
  const tilesEl = $('.qc-tiles');
  const tileEls = new Map();
  const tileState = new Map();
  const TILE_IDS = ['wifi', 'bluetooth', 'airplane', 'saver', 'dnd', 'captions', 'access', 'battery'];

  function ensureTileEls() {
    if (tileEls.size) return;
    for (const id of TILE_IDS) {
      const btn = document.createElement('button');
      btn.className = 'qc-tile';
      btn.dataset.tile = id;
      btn.innerHTML = '<span class="qc-tile__icon"></span><span class="qc-tile__label"></span><span class="qc-tile__sub"></span>';
      btn.addEventListener('click', () => onTile(id));
      tilesEl.appendChild(btn);
      tileEls.set(id, {
        btn,
        icon: btn.querySelector('.qc-tile__icon'),
        label: btn.querySelector('.qc-tile__label'),
        sub: btn.querySelector('.qc-tile__sub'),
      });
    }
  }

  function updateTile(id, icon, label, sub, on, opts = {}) {
    const refs = tileEls.get(id);
    if (!refs) return;
    const reason = opts.reason || '';
    const iconHtml = icon;
    if (opts.busy) sub = 'Changing…';
    const sig = `${!!on}|${!!opts.unsupported}|${!!opts.busy}|${label}|${sub}|${reason}|${iconHtml}`;
    if (tileState.get(id) === sig) return;
    tileState.set(id, sig);
    refs.btn.classList.toggle('is-on', !!on);
    refs.btn.classList.toggle('is-unsupported', !!opts.unsupported);
    refs.btn.classList.toggle('is-busy', !!opts.busy);
    refs.btn.setAttribute('aria-busy', String(!!opts.busy));
    refs.btn.setAttribute('aria-disabled', String(!!opts.busy));
    if (refs.btn.title !== reason) refs.btn.title = reason;
    if (refs.currentIcon !== iconHtml) {
      refs.icon.innerHTML = iconHtml;
      refs.currentIcon = iconHtml;
    }
    if (refs.label.textContent !== label) refs.label.textContent = label;
    if (refs.sub.textContent !== sub) refs.sub.textContent = sub;
  }

  const busy = new Set();
  let destroyed = false;
  let visible = false;

  function setVisible(next) {
    if (visible === next) return;
    visible = next;
    ctx.host.quickVisible?.(next);
  }

  function renderTiles() {
    ensureTileEls();
    const t = ctx.state.toggles || {};
    const net = ctx.state.network || {};
    const bt = ctx.state.bluetooth || {};
    const bat = ctx.state.battery || {};
    const errs = ctx.state.errors || {};
    const wifi = t.wifi || {};
    const bluetooth = t.bluetooth || {};
    const dnd = t.dnd || {};
    const pct = Number.isFinite(Number(bat.percent)) ? Math.round(Number(bat.percent)) : null;

    const wifiErr = errs.toggles || errs.network;
    const btErr = errs.toggles || errs.bluetooth;
    const batErr = errs.battery;
    const dndErr = errs.toggles;

    const wifiUnavail = (!wifi.supported || wifi.canToggle === false || (!!wifiErr && wifi.supported === undefined));
    const btUnavail = (!bluetooth.supported || bluetooth.canToggle === false || (!!btErr && bluetooth.supported === undefined));
    const saverUnavail = !bat.present || !bat.saverSupported || (!!batErr && bat.present === undefined);
    const dndUnavail = !dnd.supported || (!!dndErr && dnd.supported === undefined);

    const wifiSub = !wifi.supported ? 'unavailable' : !wifi.on ? 'Off' : (net.ssid || (net.ethernet ? 'Ethernet' : 'On'));
    const btSub = !bluetooth.supported ? 'unavailable' : !bluetooth.on ? 'Off' : (bt.connectedName || (bt.connectedNames?.length ? bt.connectedNames[0] : 'On'));
    const saverSub = batErr && !bat.present ? 'unavailable' : !bat.present ? 'No battery' : (bat.saverOn ? 'On' : (pct != null ? `${pct}%${bat.charging ? ' · charging' : ''}` : 'Off'));
    const batSub = batErr && !bat.present ? 'unavailable' : bat.present ? `${pct != null ? `${pct}%` : '—'}${bat.charging ? ' · charging' : bat.minutes ? ` · ~${Math.floor(bat.minutes / 60)}h ${bat.minutes % 60}m` : ''}` : 'AC power';

    updateTile('wifi', net.ethernet && !net.ssid ? ICONS.ethernet : ICONS.wifi, 'Wi-Fi', wifiSub, wifi.on && wifi.supported, { unsupported: wifiUnavail, reason: wifi.reason || wifiErr, busy: busy.has('wifi') });
    updateTile('bluetooth', ICONS.bluetooth, 'Bluetooth', btSub, bluetooth.on && bluetooth.supported, { unsupported: btUnavail, reason: bluetooth.reason || btErr, busy: busy.has('bluetooth') });
    updateTile('airplane', ICONS.plane, 'Airplane mode', 'Opens Settings', false, { unsupported: true, reason: 'No stable Windows API — opens the Settings page instead' });
    updateTile('saver', ICONS.leaf, 'Energy saver', saverSub, !!bat.saverOn, { unsupported: saverUnavail, reason: bat.saverReason || batErr, busy: busy.has('saver') });
    updateTile('dnd', ICONS.bell, 'Do not disturb', dnd.supported ? (dnd.on ? 'On' : 'Off') : 'unavailable', dnd.on && dnd.supported, { unsupported: dndUnavail, reason: dnd.reason || dndErr, busy: busy.has('dnd') });
    updateTile('captions', ICONS.captions, 'Live captions', 'Win + Ctrl + L', false, { busy: busy.has('captions') });
    updateTile('access', ICONS.access, 'Accessibility', 'Opens Settings', false, {});
    updateTile('battery', bat.charging ? ICONS.bolt : ICONS.battery, 'Battery', batSub, !!bat.charging, { unsupported: !bat.present || (!!batErr && bat.present === undefined), reason: batErr });
  }

  async function onTile(id) {
    if (busy.has(id) || destroyed) return;
    try {
      await changeTile(id);
    } catch {
      if (!destroyed) ctx.toast('Could not reach the system controls');
    } finally {
      if (busy.delete(id) && !destroyed) renderTiles();
    }
  }

  async function changeTile(id) {
    const t = ctx.state.toggles || {};
    const bat = ctx.state.battery || {};
    if (id === 'airplane') { ctx.host.openSettingsPage('ms-settings:network-airplanemode'); ctx.toast('Airplane mode has no public API — opened Settings'); return; }
    if (id === 'access') { ctx.host.openSettingsPage('ms-settings:easeofaccess'); return; }
    if (id === 'battery') { ctx.host.openSettingsPage('ms-settings:powersleep'); return; }
    if (id === 'captions') {
      busy.add(id); renderTiles();
      const res = await ctx.host.liveCaptions();
      ctx.toast(res?.ok ? 'Toggled live captions' : (res?.error || 'Live captions unavailable'));
      return;
    }
    if (id === 'saver') {
      if (!bat.present || !bat.saverSupported) { ctx.toast(bat.saverReason || 'Energy saver unavailable'); return; }
      busy.add(id); renderTiles();
      const res = await ctx.host.setBatterySaver(!bat.saverOn);
      if (!res?.ok) ctx.toast(res?.error || 'Could not toggle energy saver');
      else if (res.data?.saverNote) ctx.toast(res.data.saverNote);
      renderTiles();
      return;
    }
    if (id === 'wifi' || id === 'bluetooth' || id === 'dnd') {
      const cur = t[id] || {};
      if (!cur.supported) { ctx.toast(cur.reason || 'Unavailable on this system'); return; }
      if (cur.canToggle === false) {
        const msg = /denied/i.test(cur.reason || '')
          ? 'Radio access denied by Windows — opened Settings'
          : (cur.reason || 'Windows denied radio access — use Settings');
        ctx.toast(msg);
        ctx.host.openSettingsPage(id === 'bluetooth' ? 'ms-settings:bluetooth' : id === 'wifi' ? 'ms-settings:network-wifi' : 'ms-settings:quiethours');
        return;
      }
      const targetOn = !cur.on;
      busy.add(id);
      renderTiles();
      const res = await ctx.host.setToggle(id, targetOn);
      if (destroyed) return;
      if (res?.ok && res.data?.on === targetOn) {
        ctx.state.toggles = { ...ctx.state.toggles, [id]: res.data };
      } else {
        ctx.toast(res?.error || 'Windows did not confirm the change');
      }
    }
  }

  /* ---------- Wi-Fi management ---------- */
  const wifiBody = $('.qc-wifi-body');
  const wifiList = $('.qc-wifi-list');
  let wifiNetworks = [];
  let wifiConnected = null;
  let passwordFor = null;

  function signalIcon(sig) {
    const bars = sig >= 75 ? 3 : sig >= 45 ? 2 : 1;
    return `<span class="qc-signal" data-bars="${bars}">${ICONS.wifi}</span>`;
  }

  function renderWifi() {
    if (!wifiNetworks.length) {
      wifiList.innerHTML = '<div class="widget__loading">No networks found.</div>';
      return;
    }
    wifiList.innerHTML = wifiNetworks.map((n, i) => {
      const connected = n.connected || n.ssid === wifiConnected;
      const secure = n.secured ?? n.secure ?? /wpa|wep|rsna/i.test(n.auth || '');
      return `<div class="qc-net${connected ? ' is-connected' : ''}" data-i="${i}">
        <button class="qc-net__main">
          ${signalIcon(n.signal || 0)}
          <span class="qc-net__name">${esc(n.ssid)}</span>
          ${secure ? `<span class="qc-net__lock">${ICONS.lock}</span>` : ''}
          <span class="qc-net__tag">${connected ? 'Connected' : n.saved ? 'Saved' : ''}</span>
        </button>
        ${passwordFor === n.ssid ? `<div class="qc-net__pw">
          <input type="password" class="qc-net__pw-input" placeholder="Network password" spellcheck="false">
          <button class="btn btn--accent btn--sm qc-net__pw-go">Connect</button>
        </div>` : ''}
      </div>`;
    }).join('');
    wifiList.querySelectorAll('.qc-net').forEach((row) => {
      const n = wifiNetworks[Number(row.dataset.i)];
      row.querySelector('.qc-net__main').addEventListener('click', () => wifiClick(n));
      const go = row.querySelector('.qc-net__pw-go');
      if (go) {
        const input = row.querySelector('.qc-net__pw-input');
        setTimeout(() => input.focus(), 30);
        const submit = () => wifiConnect(n, input.value);
        go.addEventListener('click', submit);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
      }
    });
  }

  let wifiOn = ctx.state.toggles?.wifi?.on;
  let btOn = ctx.state.toggles?.bluetooth?.on;
  const scanning = new Set();
  async function scanOnce(id, request) {
    if (scanning.has(id) || destroyed) return;
    if (id === 'wifi' && wifiOn === false) { wifiList.textContent = 'Wi-Fi is off'; return; }
    if (id === 'bt' && btOn === false) { btList.textContent = 'Bluetooth is off'; return; }
    const button = $('.qc-' + id + '-scan');
    scanning.add(id);
    button.disabled = true;
    try {
      await request();
    } catch {
      $('.qc-' + id + '-list').textContent = 'Scan failed. Please try again.';
    } finally {
      button.disabled = false;
      scanning.delete(id);
    }
  }

  function wifiScan(quiet = false) { return scanOnce('wifi', () => readNetworks(quiet)); }
  async function readNetworks(quiet = false) {
    if (!(quiet && wifiNetworks.length)) wifiList.innerHTML = '<div class="widget__loading"><span class="spinner"></span> Scanning…</div>';
    const res = await ctx.host.wifiScan();
    if (destroyed || ctx.state.toggles?.wifi?.on === false) {
      wifiList.textContent = 'Wi-Fi is off';
      return;
    }
    if (!res?.ok && quiet && wifiNetworks.length) return;
    if (!res?.ok) { wifiList.innerHTML = `<div class="widget__error">${esc(res?.error || 'Scan failed')}</div>`; return; }
    const d = res.data || {};
    wifiConnected = d.connectedSsid || null;
    wifiNetworks = d.networks || [];
    if (!d.supported || !wifiNetworks.length) {
      wifiList.innerHTML = `<div class="widget__error">${esc(d.reason || 'No networks found')}</div>`;
      return;
    }
    renderWifi();
  }

  async function wifiConnect(n, password) {
    passwordFor = null;
    wifiList.querySelectorAll('.qc-net').forEach((r) => r.classList.add('is-busy'));
    ctx.toast(`Connecting to ${n.ssid}…`);
    const res = await ctx.host.wifiConnect({
      ssid: n.ssid, password: password || '', auth: n.auth || '', encryption: n.encryption || '',
    }).catch(() => null);
    if (destroyed || wifiOn === false) return;
    if (res?.ok) {
      ctx.toast(`Connected to ${n.ssid}`);
      await wifiScan();
    } else {
      const err = res?.error || 'Connection failed';
      ctx.toast(err);
      if ((res?.needsPassword || /password|key|profile/i.test(err)) && !password) passwordFor = n.ssid;
      renderWifi();
    }
  }

  async function wifiClick(n) {
    if (n.connected || n.ssid === wifiConnected) {
      const res = await ctx.host.wifiDisconnect().catch(() => null);
      ctx.toast(res?.ok ? 'Disconnected' : (res?.error || 'Disconnect failed'));
      await wifiScan();
      return;
    }
    const secure = n.secured ?? n.secure ?? /wpa|wep|rsna/i.test(n.auth || '');
    if (secure && !n.saved) { passwordFor = n.ssid; renderWifi(); return; }
    await wifiConnect(n, '');
  }

  $('.qc-wifi-scan').addEventListener('click', wifiScan);
  $('.qc-wifi-disconnect').addEventListener('click', async () => {
    const res = await ctx.host.wifiDisconnect().catch(() => null);
    ctx.toast(res?.ok ? 'Disconnected' : (res?.error || 'Not connected'));
    if (res?.ok) await wifiScan();
  });
  $('.qc-wifi-head').addEventListener('click', () => {
    wifiBody.hidden = !wifiBody.hidden;
    $('.qc-wifi-head').classList.toggle('is-open', !wifiBody.hidden);
    if (!wifiBody.hidden && !wifiNetworks.length) wifiScan();
  });

  /* ---------- Bluetooth management ---------- */
  const btBody = $('.qc-bt-body');
  const btList = $('.qc-bt-list');
  let btDevices = [];
  let btShowUnnamed = false;

  function btRow(d, i) {
    return `
      <div class="qc-net${d.connected ? ' is-connected' : ''}" data-i="${i}">
        <button class="qc-net__main">
          <span class="qc-net__bticon">${ICONS.bluetooth}</span>
          <span class="qc-net__name">${esc(d.name)}${d.type && !d.unnamed ? ` <small class="qc-bt-type">${esc(d.type)}</small>` : ''}</span>
          <span class="qc-net__tag">${d.connected ? 'Connected' : d.paired ? 'Saved' : 'Tap to pair'}</span>
        </button>
      </div>`;
  }

  function renderBt() {
    if (!btDevices.length) return;
    const mine = [], nearby = [], unnamed = [];
    btDevices.forEach((d, i) => (d.paired ? mine : d.unnamed ? unnamed : nearby).push([d, i]));
    const group = (title, items) => items.length
      ? `<div class="qc-bt-group">${title}</div>${items.map(([d, i]) => btRow(d, i)).join('')}` : '';
    btList.innerHTML = group('My devices', mine) + group('Nearby devices', nearby)
      + (nearby.length || unnamed.length ? '' : '<div class="qc-bt-group qc-bt-group--hint">No new devices nearby. Put your speaker, buds or pods in pairing mode and they will appear here.</div>')
      + (unnamed.length ? (btShowUnnamed
          ? group('Other nearby devices', unnamed) + '<button class="qc-bt-retry qc-bt-unnamed" type="button">Hide other devices</button>'
          : `<button class="qc-bt-retry qc-bt-unnamed" type="button">Show ${unnamed.length} other nearby device${unnamed.length > 1 ? 's' : ''} without a name</button>`) : '');
    btList.querySelector('.qc-bt-unnamed')?.addEventListener('click', () => { btShowUnnamed = !btShowUnnamed; renderBt(); });
    btList.querySelectorAll('.qc-net').forEach((row) => {
      const d = btDevices[Number(row.dataset.i)];
      row.querySelector('.qc-net__main').addEventListener('click', async () => {
        if (row.classList.contains('is-busy')) return;
        row.classList.add('is-busy');
        const verb = d.connected ? 'Disconnecting' : d.paired ? 'Connecting' : 'Pairing with';
        ctx.toast(`${verb} ${d.name}…`);
        const res = await (d.connected ? ctx.host.btDisconnect(d) : ctx.host.btConnect(d)).catch(() => null);
        if (destroyed || btOn === false) return;
        row.classList.remove('is-busy');
        ctx.toast(res?.ok ? (d.connected ? 'Disconnected' : `Connected to ${d.name}`) : (res?.error || 'Bluetooth action failed'));
        await btScan(false, true);
      });
    });
  }

  function btScan(scan, quiet = false) { return scanOnce('bt', () => readDevices(scan, quiet)); }
  // Never leave the panel on a spinner: the main process times out Bluetooth calls,
  // but this guard also covers a dropped IPC reply.
  const BT_UI_TIMEOUT = 45000;
  function btShowMessage(text, retry = true) {
    btList.innerHTML = `<div class="widget__error">${esc(text)}${retry ? ' <button class="qc-bt-retry" type="button">Retry</button>' : ''}</div>`;
    btList.querySelector('.qc-bt-retry')?.addEventListener('click', () => btScan(true));
  }
  async function readDevices(scan, quiet = false) {
    // Quiet refreshes keep the current list on screen while searching in the background.
    if (!(quiet && btDevices.length)) {
      btList.innerHTML = `<div class="widget__loading"><span class="spinner"></span> ${scan ? 'Looking for nearby devices…' : 'Refreshing…'}</div>`;
    }
    const scanLabel = $('.qc-bt-scan span');
    if (scan && scanLabel) scanLabel.textContent = 'Searching…';
    let timer;
    const res = await Promise.race([
      Promise.resolve(ctx.host.btList(scan)).catch((err) => ({ ok: false, error: err?.message || 'Bluetooth unavailable' })),
      new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false, error: 'Bluetooth took too long to respond.' }), BT_UI_TIMEOUT); }),
    ]);
    clearTimeout(timer);
    if (scanLabel) scanLabel.textContent = 'Scan for devices';
    if (destroyed) return;
    if (ctx.state.toggles?.bluetooth?.on === false) {
      btList.textContent = 'Bluetooth is off';
      return;
    }
    if (!res?.ok && quiet && btDevices.length) return; // keep what we have; try again next cycle
    if (!res?.ok) { btShowMessage(res?.error || 'Bluetooth unavailable'); return; }
    const d = res.data || {};
    btDevices = d.devices || [];
    if (!d.supported) { btShowMessage(d.reason || 'Bluetooth unavailable', false); return; }
    if (!btDevices.length) { btShowMessage(d.reason || 'No devices found'); return; }
    renderBt();
  }

  // Saved devices show instantly, then the notch searches for nearby ones by itself.
  async function btOpenScan() {
    if (!btDevices.length) await btScan(false);
    await btScan(true, true);
  }
  $('.qc-bt-scan').addEventListener('click', () => btScan(true, true));
  $('.qc-bt-head').addEventListener('click', () => {
    btBody.hidden = !btBody.hidden;
    $('.qc-bt-head').classList.toggle('is-open', !btBody.hidden);
    if (!btBody.hidden) btOpenScan();
  });

  // Keep nearby Bluetooth devices and Wi-Fi networks fresh while their section is open.
  const autoTimer = setInterval(() => {
    if (destroyed || !visible) return;
    if (!btBody.hidden && btOn !== false) btScan(true, true);
    if (!wifiBody.hidden && wifiOn !== false && !passwordFor) wifiScan(true);
  }, 20000);

  setVisible(true);
  renderVolume();
  renderTiles();
  loadBrightness();

  return {
    el,
    onState(patch) {
      const prevWifi = wifiOn, prevBt = btOn;
      wifiOn = ctx.state.toggles?.wifi?.on;
      btOn = ctx.state.toggles?.bluetooth?.on;
      if (wifiOn === false && prevWifi !== false) {
        wifiNetworks = [];
        passwordFor = wifiConnected = null;
        wifiList.textContent = 'Wi-Fi is off';
      } else if (wifiOn && prevWifi === false && !wifiBody.hidden && visible) wifiScan();
      if (btOn === false && prevBt !== false) {
        btDevices = [];
        btList.textContent = 'Bluetooth is off';
      } else if (btOn && prevBt === false && !btBody.hidden && visible) btOpenScan();
      if ('volume' in patch || 'errors' in patch) renderVolume();
      if ('toggles' in patch || 'network' in patch || 'bluetooth' in patch || 'battery' in patch || 'errors' in patch) renderTiles();
    },
    setVisible,
    destroy() { destroyed = true; clearInterval(autoTimer); setVisible(false); },
  };
}