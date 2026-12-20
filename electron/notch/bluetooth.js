// Bluetooth device enumeration, connection state, connect/disconnect.
//
// Runs in its own PowerShell worker (see bt-script.js) so a slow or stuck
// Bluetooth call can never block media, volume, battery or Wi-Fi on the main
// system bridge. The worker starts on first use, is restarted automatically
// if a call times out, and shuts down after a period of inactivity.
import { PsBridge } from './ps-bridge.js';
import { BT_SCRIPT } from './bt-script.js';

const IDLE_CLOSE_MS = 60000;

export function createBluetooth(bridge, makeWorker = () => new PsBridge()) {
  let worker = null;
  let idle = null;
  let inFlight = 0;

  const unavailable = (error = 'System bridge unavailable') => ({ ok: false, error });

  function closeWorker() {
    clearTimeout(idle);
    idle = null;
    try { worker?.stop(); } catch {}
    worker = null;
  }

  function scheduleClose() {
    clearTimeout(idle);
    if (!worker || inFlight) return;
    idle = setTimeout(closeWorker, IDLE_CLOSE_MS);
  }

  function ensureWorker() {
    if (worker && !worker.stopped && worker.child) return worker;
    closeWorker();
    const next = makeWorker();
    next.start(BT_SCRIPT);
    worker = next;
    return next;
  }

  async function call(cmd, extra, timeoutMs) {
    if (!bridge?.child || bridge.stopped) return unavailable();
    let w;
    try {
      w = ensureWorker();
    } catch (err) {
      closeWorker();
      return unavailable(`Bluetooth helper could not start: ${err?.message || err}`);
    }
    clearTimeout(idle);
    inFlight++;
    try {
      // retries = 0: a timed-out Bluetooth call may still be running; never queue it twice.
      const res = await w.request(cmd, extra, timeoutMs, 0);
      if (!res.ok && w === worker && (w.stopped || /timed out|exited|unavailable/i.test(res.error || ''))) {
        // Worker is stuck or dead. Drop it so the next call starts a fresh one.
        closeWorker();
        if (/timed out/i.test(res.error || '')) {
          return { ok: false, error: 'Bluetooth took too long to respond. Try again.' };
        }
      }
      return res;
    } finally {
      inFlight = Math.max(0, inFlight - 1);
      scheduleClose();
    }
  }

  return {
    stop: closeWorker,
    getState() {
      return call('bt:state', {}, 10000);
    },
    list(scan = false) {
      return call('bt:list', { scan: !!scan }, scan ? 30000 : 15000);
    },
    async connect(device) {
      const res = await call('bt:connect', {
        deviceId: device?.id || '',
        address: device?.address || '',
        paired: !!device?.paired,
      }, 40000);
      if (res.ok && res.data?.ok === false) {
        return { ok: false, error: res.data.error || 'Bluetooth connection failed', data: res.data };
      }
      return res;
    },
    async disconnect(device) {
      const res = await call('bt:disconnect', {
        deviceId: device?.id || '',
        address: device?.address || '',
      }, 20000);
      if (res.ok && res.data?.ok === false) {
        return { ok: false, error: res.data.error || 'Bluetooth disconnect failed', data: res.data };
      }
      return res;
    },
  };
}
