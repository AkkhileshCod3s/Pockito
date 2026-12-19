import si from 'systeminformation';
import { execFile } from 'node:child_process';

// Live system stats for the Task Manager tab. Polls only while the tab is
// open; systeminformation is pure JS (WMI/PowerShell under the hood on
// Windows) so no native module ships with the installer.
const POLL_MS = 3000;

export function createSysmon(send) {
  let timer = null;
  let busy = false;
  let tick = 0;
  let gpu = null;
  let gpuReason = '';
  let lastNet = null;
  let lastDisk = null;

  async function sample() {
    if (busy) return;
    busy = true;
    try {
      tick++;
      const [load, mem, procs, net, disk] = await Promise.all([
        si.currentLoad().catch(() => null),
        si.mem().catch(() => null),
        si.processes().catch(() => null),
        si.networkStats('*').catch(() => null),
        si.disksIO().catch(() => null),
      ]);
      if (tick % 3 === 1 || gpu === null) {
        try {
          const g = await si.graphics();
          const withUtil = (g.controllers || []).find((c) => c.utilizationGpu != null);
          if (withUtil) { gpu = Math.round(withUtil.utilizationGpu); gpuReason = ''; }
          else { gpu = null; gpuReason = 'GPU utilization is not exposed by this driver without admin rights'; }
        } catch {
          gpu = null;
          gpuReason = 'GPU stats unavailable';
        }
      }
      const netArr = Array.isArray(net) ? net : net ? [net] : [];
      const rx = netArr.reduce((s, n) => s + (n.rx_sec || 0), 0);
      const tx = netArr.reduce((s, n) => s + (n.tx_sec || 0), 0);
      lastNet = { rx, tx };
      lastDisk = disk && disk.rIO_sec != null
        ? { read: disk.rIO_sec, write: disk.wIO_sec }
        : lastDisk;

      const byName = new Map();
      for (const p of procs?.list || []) {
        if (!p.name || p.pid === 0) continue;
        const key = p.name.replace(/\.exe$/i, '');
        const memBytes = p.memRss != null ? p.memRss * 1024 : (p.memVsz || 0);
        const cur = byName.get(key) || { name: key, cpu: 0, mem: 0, count: 0, pids: [] };
        cur.cpu += p.cpu || 0;
        cur.mem += memBytes;
        cur.count++;
        cur.pids.push(p.pid);
        byName.set(key, cur);
      }
      const apps = [...byName.values()]
        .sort((a, b) => (b.cpu - a.cpu) || (b.mem - a.mem))
        .slice(0, 14)
        .map((a) => ({ name: a.name, cpu: Math.round(a.cpu * 10) / 10, mem: a.mem, count: a.count, pids: a.pids.slice(0, 24) }));

      send({
        cpu: load ? Math.round(load.currentLoad * 10) / 10 : null,
        cores: load ? load.cpus.map((c) => Math.round(c.load)) : [],
        memUsed: mem ? mem.active : null,
        memTotal: mem ? mem.total : null,
        gpu, gpuReason,
        disk: lastDisk,
        net: lastNet,
        apps,
        procCount: procs?.all || 0,
        time: Date.now(),
      });
    } finally {
      busy = false;
    }
  }

  return {
    start() {
      if (timer) return;
      sample();
      timer = setInterval(sample, POLL_MS);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    kill(pid) {
      return new Promise((resolve) => {
        const n = Number(pid);
        if (!Number.isInteger(n) || n <= 4) {
          resolve({ ok: false, error: 'Refusing to end a system process' });
          return;
        }
        try {
          process.kill(n);
          resolve({ ok: true });
        } catch {
          execFile('taskkill.exe', ['/PID', String(n), '/T', '/F'], { windowsHide: true }, (err) => {
            resolve(err ? { ok: false, error: 'Access denied or process already exited' } : { ok: true });
          });
        }
      });
    },
  };
}