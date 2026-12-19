// Quick toggles. Wi-Fi/Bluetooth use the WinRT Radio API (no admin needed when
// radio access is granted); DND writes the QuietHours/toast registry keys;
// airplane mode has no stable public API and is reported as unsupported.
export function createToggles(bridge) {
  return {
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
      return bridge.request('toggles:get');
    },
    async set(kind, on) {
      if (!['wifi', 'bluetooth', 'dnd'].includes(kind)) {
        return { ok: false, error: 'This toggle is not available on Windows' };
      }
      return bridge.request('toggle:set', { kind, on: !!on }, 12000, 1, true);
    },
  };
}