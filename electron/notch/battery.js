// Battery percentage / charging state / estimated runtime via WMI.
export function createBattery(bridge) {
  return {
    async get() {
      if (!bridge.child || bridge.stopped) return { ok: false, error: 'System bridge unavailable' };
      return bridge.request('battery:get');
    },
  };
}