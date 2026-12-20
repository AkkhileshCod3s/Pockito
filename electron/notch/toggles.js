// Quick toggles. Wi-Fi/Bluetooth use the WinRT Radio API (no admin needed when
// radio access is granted); DND writes the QuietHours/toast registry keys;
// airplane mode has no stable public API and is reported as unsupported.
import { PsBridge } from './ps-bridge.js';
import { RADIO_SCRIPT } from './ps-script.js';

export function createToggles(bridge, makeWorker = () => new PsBridge()) {
  let worker, idle;
  let visible = false;
  const pending = new Set();

  function closeWorker() {
    clearTimeout(idle);
    worker?.stop();
    worker = null;
  }

  function scheduleClose() {
    clearTimeout(idle);
    if (!visible && worker && !pending.size) idle = setTimeout(closeWorker, 5000);
  }

  function ensureWorker() {
    if (worker && !worker.stopped) return worker;
    if (!visible || !bridge.child || bridge.stopped) return bridge;
    try {
      worker = makeWorker();
      worker.start(RADIO_SCRIPT);
      return worker;
    } catch {
      closeWorker();
      return bridge;
    }
  }

  async function controlBridge() {
    const target = ensureWorker();
    // Only fall back before a command has been sent.
    if (target !== bridge && !target.ready && !await target.waitReady(2500)) return bridge;
    return target;
  }

  return {
    stop: closeWorker,
    setVisible(next) {
      visible = next;
      if (next) ensureWorker();
      scheduleClose();
    },
    async getAll() {
      if (!bridge.child || bridge.stopped) {
        return {
          ok: true,
          data: {
            wifi: { supported: false, on: false, reason: 'System bridge unavailable' },
            bluetooth: { supported: false, on: false, reason: 'System bridge unavailable' },
            dnd: { supported: false, on: false, reason: 'System bridge unavailable' },
            airplane: { supported: false, on: false, reason: 'Windows exposes no stable airplane-mode API without admin rights' },
          },
        };
      }
      const target = await controlBridge();
      return target.request('toggles:get', {}, 5000, 0);
    },
    async set(kind, on) {
      if (!['wifi', 'bluetooth', 'dnd'].includes(kind)) {
        return { ok: false, error: 'This toggle is not available on Windows' };
      }
      if (pending.has(kind)) return { ok: false, error: 'Change already in progress' };
      pending.add(kind);
      try {
        const target = await controlBridge();
        // A timed-out write may still complete. Never submit it twice.
        const result = await target.request('toggle:set', { kind, on: !!on }, 5500, 0, true);
        if (result.ok && result.data?.on !== !!on) {
          return { ok: false, error: 'Windows did not confirm the change' };
        }
        return result;
      } finally {
        pending.delete(kind);
        scheduleClose();
      }
    },
  };
}