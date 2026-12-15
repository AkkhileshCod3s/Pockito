// Wi-Fi SSID + signal (netsh) and Ethernet / offline detection.
export function createNetwork(bridge) {
  return {
    async get() {
      if (!bridge.child || bridge.stopped) return { ok: false, error: 'System bridge unavailable' };
      return bridge.request('network:get');
    },
  };
}