import { powerMonitor } from 'electron';
import { loadStore, saveStore } from './store.js';

// Screen time: polls the OS foreground window every 5s (active time) and the
// running process list every 30s (background time). Daily totals persist in
// userData; 8 days are kept.
const FG_POLL_MS = 5000;
const BG_POLL_MS = 30000;
const SAVE_MS = 60000;
const KEEP_DAYS = 8;

const SYSTEM_NAMES = new Set([
  'system', 'registry', 'smss', 'csrss', 'wininit', 'winlogon', 'services', 'lsass', 'svchost',
  'dwm', 'fontdrvhost', 'conhost', 'sihost', 'taskhostw', 'ctfmon', 'dllhost', 'wmiprvse',
  'spoolsv', 'searchindexer', 'searchprotocolhost', 'searchfilterhost', 'securityhealthservice',
  'securityhealthsystray', 'msmpeng', 'nissrv', 'audiodg', 'wudfhost', 'dashost', 'runtimebroker',
  'shellhost', 'startmenuexperiencehost', 'textinputhost', 'applicationframehost', 'systemsettingsbroker',
  'lockapp', 'logonui', 'idle', 'memory compression', 'powershell', 'powershell_ise', 'cmd',
  'windowsterminal', 'explorer', 'pockito', 'electron',
]);

const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function createScreenTime(bridge) {
  let data = loadStore('screentime', { days: {} });
  if (!data || typeof data !== 'object' || !data.days) data = { days: {} };
  let fgTimer = null;
  let bgTimer = null;
  let saveTimer = null;
  let initialForeground, initialBackground;
  let foregroundName = '';
  let dirty = false;

  const today = () => {
    const k = dayKey();
    if (!data.days[k]) data.days[k] = {};
    return data.days[k];
  };

  const prune = () => {
    const keys = Object.keys(data.days).sort();
    while (keys.length > KEEP_DAYS) delete data.days[keys.shift()];
  };

  async function pollForeground() {
    try {
      if (!bridge?.ready || bridge.stopped) return;
      if (powerMonitor.getSystemIdleTime() >= 300) { foregroundName = ''; return; }
      const res = await bridge.request('foreground:get', {}, 10000, 0);
      if (!res.ok || !res.data?.name) { foregroundName = ''; return; }
      const name = res.data.name.toLowerCase();
      foregroundName = name;
      const day = today();
      const rec = day[name] || (day[name] = { a: 0, b: 0 });
      rec.a += FG_POLL_MS / 1000;
      dirty = true;
    } catch {}
  }

  async function pollBackground() {
    try {
      if (!bridge?.ready || bridge.stopped) return;
      const res = await bridge.request('processes:names', {}, 12000, 0);
      if (!res.ok || !Array.isArray(res.data?.names)) return;
      const day = today();
      for (const raw of res.data.names) {
        const name = String(raw).toLowerCase();
        if (SYSTEM_NAMES.has(name) || name === foregroundName) continue;
        const rec = day[name] || (day[name] = { a: 0, b: 0 });
        rec.b += BG_POLL_MS / 1000;
      }
      dirty = true;
    } catch {}
  }

  function persist() {
    if (!dirty) return;
    prune();
    saveStore('screentime', data);
    dirty = false;
  }

  return {
    start() {
      if (fgTimer) return;
      fgTimer = setInterval(pollForeground, FG_POLL_MS);
      bgTimer = setInterval(pollBackground, BG_POLL_MS);
      saveTimer = setInterval(persist, SAVE_MS);
      initialForeground = setTimeout(pollForeground, 1500);
      initialBackground = setTimeout(pollBackground, 6000);
    },
    stop() {
      clearTimeout(initialForeground);
      clearTimeout(initialBackground);
      for (const t of [fgTimer, bgTimer, saveTimer]) if (t) clearInterval(t);
      fgTimer = bgTimer = saveTimer = null;
      persist();
    },
    summary() {
      persist();
      const todayK = dayKey();
      const todayApps = Object.entries(data.days[todayK] || {})
        .map(([name, v]) => ({ name, active: Math.round(v.a), background: Math.round(v.b) }))
        .filter((a) => a.active + a.background > 0)
        .sort((a, b) => (b.active - a.active) || (b.background - a.background));
      const week = {};
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const k = dayKey(d);
        days.push({ key: k, label: d.toLocaleDateString([], { weekday: 'short' }), total: 0 });
        for (const [name, v] of Object.entries(data.days[k] || {})) {
          week[name] = (week[name] || 0) + v.a;
          days[days.length - 1].total += v.a;
        }
      }
      const weekApps = Object.entries(week)
        .map(([name, active]) => ({ name, active: Math.round(active) }))
        .sort((a, b) => b.active - a.active)
        .slice(0, 10);
      return { today: todayApps.slice(0, 12), week: weekApps, days };
    },
  };
}