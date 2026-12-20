import { ICONS } from '../icons.js';
import { esc, h, fmtBytes } from '../util.js';

const HISTORY = 40;

function sparkline(canvas, values, color, maxOverride) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 120;
  const hgt = canvas.clientHeight || 34;
  if (canvas.width !== w * dpr) { canvas.width = w * dpr; canvas.height = hgt * dpr; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, hgt);
  if (!values.length) return;
  const max = maxOverride || Math.max(1, ...values);
  const step = w / (HISTORY - 1);
  const start = HISTORY - values.length;
  g.beginPath();
  values.forEach((v, i) => {
    const x = (start + i) * step;
    const y = hgt - 2 - (Math.max(0, v) / max) * (hgt - 6);
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.strokeStyle = color;
  g.lineWidth = 1.6;
  g.lineJoin = 'round';
  g.stroke();
  g.lineTo(w, hgt);
  g.lineTo(start * step, hgt);
  g.closePath();
  const grad = g.createLinearGradient(0, 0, 0, hgt);
  grad.addColorStop(0, color.replace(')', ', 0.28)').replace('rgb', 'rgba'));
  grad.addColorStop(1, color.replace(')', ', 0)').replace('rgb', 'rgba'));
  g.fillStyle = grad;
  g.fill();
}

export function create(ctx) {
  const el = h('div', 'view view--taskmgr');
  const accent = getComputedStyle(document.getElementById('panel') || document.documentElement).getPropertyValue('--accent-rgb').trim() || '77, 163, 255';
  const COLORS = {
    cpu: `rgb(${accent})`,
    ram: 'rgb(38, 198, 218)',
    gpu: 'rgb(255, 112, 67)',
    disk: 'rgb(102, 187, 106)',
    net: 'rgb(255, 202, 40)',
  };
  el.innerHTML = `
    <div class="tm-stats">
      ${[['cpu', 'CPU', ICONS.cpu], ['ram', 'Memory', ICONS.chip], ['gpu', 'GPU', ICONS.monitor], ['disk', 'Disk I/O', ICONS.drive], ['net', 'Network', ICONS.globe]].map(([k, label, icon]) => `
        <div class="tm-stat" data-k="${k}">
          <div class="tm-stat__head"><span class="tm-stat__icon" style="color:${COLORS[k]}">${icon}</span><span>${label}</span></div>
          <div class="tm-stat__value">—</div>
          <div class="tm-stat__sub"></div>
          <canvas class="tm-stat__spark"></canvas>
        </div>`).join('')}
    </div>
    <div class="tm-apps-head"><span>Apps</span><span class="tm-proccount"></span></div>
    <div class="tm-apps"><div class="widget__loading">Sampling system stats…</div></div>`;

  const hist = { cpu: [], ram: [], gpu: [], disk: [], net: [] };
  let latest = null;
  let sortKey = 'cpu';

  const push = (k, v) => { if (v == null) return; hist[k].push(v); if (hist[k].length > HISTORY) hist[k].shift(); };

  function statEl(k) { return el.querySelector(`.tm-stat[data-k="${k}"]`); }
  function setStat(k, value, sub) {
    const s = statEl(k);
    s.querySelector('.tm-stat__value').textContent = value;
    s.querySelector('.tm-stat__sub').textContent = sub || '';
    sparkline(s.querySelector('canvas'), hist[k], COLORS[k], k === 'cpu' || k === 'ram' || k === 'gpu' ? 100 : null);
  }

  function renderStats(d) {
    push('cpu', d.cpu);
    push('ram', d.memTotal ? (d.memUsed / d.memTotal) * 100 : null);
    push('gpu', d.gpu);
    push('disk', d.disk ? d.disk.read + d.disk.write : null);
    push('net', d.net ? d.net.rx + d.net.tx : null);
    setStat('cpu', d.cpu != null ? `${d.cpu.toFixed(1)}%` : '—', d.cores?.length ? `${d.cores.length} logical cores` : '');
    setStat('ram', d.memTotal ? `${Math.round((d.memUsed / d.memTotal) * 100)}%` : '—',
      d.memTotal ? `${fmtBytes(d.memUsed)} / ${fmtBytes(d.memTotal)}` : '');
    setStat('gpu', d.gpu != null ? `${d.gpu.toFixed(0)}%` : 'n/a', d.gpu != null ? '' : (d.gpuReason || 'Unavailable'));
    setStat('disk', d.disk ? `${(d.disk.read + d.disk.write).toFixed(0)} ops/s` : '—',
      d.disk ? `R ${d.disk.read.toFixed(0)} · W ${d.disk.write.toFixed(0)}` : '');
    setStat('net', d.net ? `${fmtBytes(d.net.rx + d.net.tx)}/s` : '—',
      d.net ? `↓ ${fmtBytes(d.net.rx)} · ↑ ${fmtBytes(d.net.tx)}` : '');
    el.querySelector('.tm-proccount').textContent = d.procCount ? `${d.procCount} processes` : '';
  }

  function renderApps() {
    const wrap = el.querySelector('.tm-apps');
    if (!latest?.apps?.length) return;
    const apps = [...latest.apps].sort((a, b) => (b[sortKey] - a[sortKey]) || (b.cpu - a.cpu));
    wrap.innerHTML = `
      <div class="tm-row tm-row--head">
        <span class="tm-row__name">Name</span>
        <button class="tm-row__num tm-sort${sortKey === 'cpu' ? ' is-active' : ''}" data-sort="cpu">CPU</button>
        <button class="tm-row__num tm-sort${sortKey === 'mem' ? ' is-active' : ''}" data-sort="mem">Memory</button>
        <span class="tm-row__kill"></span>
      </div>
      ${apps.map((a, i) => `
        <div class="tm-row" data-i="${i}">
          <span class="tm-row__name" title="${a.count} process${a.count === 1 ? '' : 'es'}">${esc(a.name)}${a.count > 1 ? ` <em>(${a.count})</em>` : ''}</span>
          <span class="tm-row__num${a.cpu > 25 ? ' is-hot' : ''}">${a.cpu.toFixed(1)}%</span>
          <span class="tm-row__num">${fmtBytes(a.mem)}</span>
          <button class="iconbtn tm-row__kill" title="End ${esc(a.name)}">${ICONS.x}</button>
        </div>`).join('')}`;
    wrap.querySelectorAll('.tm-sort').forEach((btn) => {
      btn.addEventListener('click', () => { sortKey = btn.dataset.sort; renderApps(); });
    });
    wrap.querySelectorAll('.tm-row[data-i]').forEach((row) => {
      row.querySelector('.tm-row__kill').addEventListener('click', async () => {
        const app = apps[Number(row.dataset.i)];
        if (!app) return;
        row.classList.add('is-killing');
        let okAny = false;
        let lastErr = '';
        for (const pid of app.pids) {
          const res = await ctx.host.sysmonKill(pid);
          if (res?.ok) okAny = true; else lastErr = res?.error || '';
        }
        row.classList.remove('is-killing');
        ctx.toast(okAny ? `Ended ${app.name}` : (lastErr || `Could not end ${app.name}`));
      });
    });
  }

  const unsub = ctx.host.onSysmon((d) => {
    if (d?.error) {
      el.querySelector('.tm-apps').textContent = d.error;
      return;
    }
    latest = d;
    renderStats(d);
    renderApps();
  });
  let visible = true;
  ctx.host.sysmonStart();
  function setVisible(next) {
    if (next === visible) return;
    visible = next;
    if (visible) ctx.host.sysmonStart();
    else ctx.host.sysmonStop();
  }

  return {
    el,
    onState() {},
    setVisible,
    destroy() { unsub(); setVisible(false); },
  };
}