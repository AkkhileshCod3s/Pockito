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
        <div class="qc-bt-list"><div class="widget__loading">Press Scan to look for devices.</div></div>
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
  let brightDragging = false;

  async function loadBrightness() {
    const res = await ctx.host.getBrightness();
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
  brightBar.addEventListener('input', () => { brightDragging = true; brightVal.textContent = `${brightBar.value}%`; paintRange(brightBar); });
  brightBar.addEventListener('change', async () => {
    brightDragging = false;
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
    const iconHtml = opts.busy ? '<span class="spinner"></span>' : icon;
    const sig = `${!!on}|${!!opts.unsupported}|${!!opts.busy}|${label}|${sub}|${reason}|${iconHtml}`;
    if (tileState.get(id) === sig) return;
    tileState.set(id, sig);
    refs.btn.classList.toggle('is-on', !!on);
    refs.btn.classList.toggle('is-unsupported', !!opts.unsupported);
    refs.btn.classList.toggle('is-busy', !!opts.busy);
    if (refs.btn.title !== reason) refs.btn.title = reason;
    if (refs.icon.innerHTML !== iconHtml) refs.icon.innerHTML = iconHtml;
    if (refs.label.textContent !== label) refs.label.textContent = label;
    if (refs.sub.textContent !== sub) refs.sub.textContent = sub;
  }

  let busyTile = null;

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

    updateTile('wifi', net.ethernet && !net.ssid ? ICONS.ethernet : ICONS.wifi, 'Wi-Fi', wifiSub, wifi.on && wifi.supported, { unsupported: wifiUnavail, reason: wifi.reason || wifiErr, busy: busyTile === 'wifi' });
    updateTile('bluetooth', ICONS.bluetooth, 'Bluetooth', btSub, bluetooth.on && bluetooth.supported, { unsupported: btUnavail, reason: bluetooth.reason || btErr, busy: busyTile === 'bluetooth' });
    updateTile('airplane', ICONS.plane, 'Airplane mode', 'Opens Settings', false, { unsupported: true, reason: 'No stable Windows API — opens the Settings page instead' });
    updateTile('saver', ICONS.leaf, 'Energy saver', saverSub, !!bat.saverOn, { unsupported: saverUnavail, reason: bat.saverReason || batErr, busy: busyTile === 'saver' });
    updateTile('dnd', ICONS.bell, 'Do not disturb', dnd.supported ? (dnd.on ? 'On' : 'Off') : 'unavailable', dnd.on && dnd.supported, { unsupported: dndUnavail, reason: dnd.reason || dndErr, busy: busyTile === 'dnd' });
    updateTile('captions', ICONS.captions, 'Live captions', 'Win + Ctrl + L', false, { busy: busyTile === 'captions' });
    updateTile('access', ICONS.access, 'Accessibility', 'Opens Settings', false, {});
    updateTile('battery', bat.charging ? ICONS.bolt : ICONS.battery, 'Battery', batSub, !!bat.charging, { unsupported: !bat.present || (!!batErr && bat.present === undefined), reason: batErr });
  }

  async function onTile(id) {
    const t = ctx.state.toggles || {};
    const bat = ctx.state.battery || {};
    if (id === 'airplane') { ctx.host.openSettingsPage('ms-settings:network-airplanemode'); ctx.toast('Airplane mode has no public API — opened Settings'); return; }
    if (id === 'access') { ctx.host.openSettingsPage('ms-settings:easeofaccess'); return; }
    if (id === 'battery') { ctx.host.openSettingsPage('ms-settings:powersleep'); return; }
    if (id === 'captions') {
      busyTile = 'captions'; renderTiles();
      const res = await ctx.host.liveCaptions();
      busyTile = null; renderTiles();
      ctx.toast(res?.ok ? 'Toggled live captions' : (res?.error || 'Live captions unavailable'));
      return;
    }
    if (id === 'saver') {
      if (!bat.present || !bat.saverSupported) { ctx.toast(bat.saverReason || 'Energy saver unavailable'); return; }
      busyTile = 'saver'; renderTiles();
      const res = await ctx.host.setBatterySaver(!bat.saverOn);
      busyTile = null;
      if (!res?.ok) ctx.toast(res?.error || 'Could not toggle energy saver');
      else if (res.data?.saverNote) ctx.toast(res.data.saverNote);
      renderTiles();
      return;
    }
    if (id === 'wifi' || id === 'bluetooth' || id === 'dnd') {
      const cur = t[id] || {};
      if (!cur.supported) { ctx.toast(cur.reason || 'Unavailable on this system'); return; }
      if (cur.canToggle === false) { ctx.toast(cur.reason || 'Windows denied radio access — use Settings'); ctx.host.openSettingsPage(id === 'bluetooth' ? 'ms-settings:bluetooth' : id === 'wifi' ? 'ms-settings:network-wifi' : 'ms-settings:quiethours'); return; }
      const targetOn = !cur.on;
      const prevToggles = ctx.state.toggles;
      // Optimistically flip the tile immediately so the UI feels instant.
      ctx.state.toggles = { ...(ctx.state.toggles || {}), [id]: { ...cur, on: targetOn } };
      busyTile = id;
      renderTiles();
      const res = await ctx.host.setToggle(id, targetOn);
      busyTile = null;
      if (res?.ok && res.data) {
        ctx.state.toggles = { ...(ctx.state.toggles || {}), [id]: res.data };
      } else {
        ctx.state.toggles = prevToggles;
        ctx.toast(res?.error || 'Toggle failed');
      }
      renderTiles();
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
    if (!wifiNetworks.length) return;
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

  async function wifiScan() {
    wifiList.innerHTML = '<div class="widget__loading"><span class="spinner"></span> Scanning…</div>';
    const res = await ctx.host.wifiScan();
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
    const res = await ctx.host.wifiConnect({ ssid: n.ssid, password: password || '', auth: n.auth || '', encryption: n.encryption || '' });
    if (res?.ok) {
      ctx.toast(`Connected to ${n.ssid}`);
      await wifiScan();
    } else {
      const err = res?.error || 'Connection failed';
      ctx.toast(err);
      if (/password|key|profile/i.test(err) && !password) { passwordFor = n.ssid; renderWifi(); }
      else renderWifi();
    }
  }

  async function wifiClick(n) {
    if (n.connected || n.ssid === wifiConnected) {
      const res = await ctx.host.wifiDisconnect();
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
    const res = await ctx.host.wifiDisconnect();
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

  function renderBt() {
    if (!btDevices.length) return;
    btList.innerHTML = btDevices.map((d, i) => `
      <div class="qc-net${d.connected ? ' is-connected' : ''}" data-i="${i}">
        <button class="qc-net__main">
          <span class="qc-net__bticon">${ICONS.bluetooth}</span>
          <span class="qc-net__name">${esc(d.name)}</span>
          <span class="qc-net__tag">${d.connected ? 'Connected' : d.paired ? 'Paired' : ''}</span>
        </button>
      </div>`).join('');
    btList.querySelectorAll('.qc-net').forEach((row) => {
      const d = btDevices[Number(row.dataset.i)];
      row.querySelector('.qc-net__main').addEventListener('click', async () => {
        row.classList.add('is-busy');
        ctx.toast(`${d.connected ? 'Disconnecting' : 'Connecting'} ${d.name}…`);
        const res = d.connected ? await ctx.host.btDisconnect(d) : await ctx.host.btConnect(d);
        row.classList.remove('is-busy');
        ctx.toast(res?.ok ? (d.connected ? 'Disconnected' : `Connected to ${d.name}`) : (res?.error || 'Bluetooth action failed'));
        await btScan(false);
      });
    });
  }

  async function btScan(scan) {
    btList.innerHTML = `<div class="widget__loading"><span class="spinner"></span> ${scan ? 'Scanning (takes a few seconds)…' : 'Refreshing…'}</div>`;
    const res = await ctx.host.btList(scan);
    if (!res?.ok) { btList.innerHTML = `<div class="widget__error">${esc(res?.error || 'Bluetooth unavailable')}</div>`; return; }
    const d = res.data || {};
    btDevices = d.devices || [];
    if (!d.supported || !btDevices.length) {
      btList.innerHTML = `<div class="widget__error">${esc(d.reason || 'No devices found')}</div>`;
      return;
    }
    renderBt();
  }

  $('.qc-bt-scan').addEventListener('click', () => btScan(true));
  $('.qc-bt-head').addEventListener('click', () => {
    btBody.hidden = !btBody.hidden;
    $('.qc-bt-head').classList.toggle('is-open', !btBody.hidden);
    if (!btBody.hidden && !btDevices.length) btScan(false);
  });

  renderVolume();
  renderTiles();
  loadBrightness();

  return {
    el,
    onState(patch) {
      if ('volume' in patch || 'errors' in patch) renderVolume();
      if ('toggles' in patch || 'network' in patch || 'bluetooth' in patch || 'battery' in patch || 'errors' in patch) renderTiles();
    },
    destroy() {},
  };
}