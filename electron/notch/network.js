// Wi-Fi status, scan, connect/disconnect (netsh + wlanapi via PS bridge) and Ethernet detection.
export function createNetwork(bridge) {
  const unavailable = () => ({ ok: false, error: 'System bridge unavailable' });
  return {
    async get() {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('network:get');
    },
    async scan() {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('wifi:scan', {}, 25000);
    },
    async connect(opts) {
      if (!bridge.child || bridge.stopped) return unavailable();
      const payload = typeof opts === 'string'
        ? { ssid: opts, password: '', auth: '', encryption: '' }
        : {
            ssid: String(opts?.ssid || ''),
            password: String(opts?.password || ''),
            auth: String(opts?.auth || ''),
            encryption: String(opts?.encryption || ''),
          };
      return bridge.request('wifi:connect', payload, 25000);
    },
    async disconnect() {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('wifi:disconnect', {}, 15000);
    },
  };
}
