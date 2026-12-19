// Battery percentage, charging state, estimated runtime, and Battery Saver toggle.
export function createBattery(bridge) {
  const unavailable = () => ({ ok: false, error: 'System bridge unavailable' });
  return {
    async get() {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('battery:get');
    },
    async setSaver(on) {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('battery:saver-set', { on: !!on }, 15000);
    },
  };
}
