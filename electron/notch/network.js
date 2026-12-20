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
      const res = await bridge.request('wifi:connect', payload, 25000);
      if (res.ok && res.data?.ok === false) {
        return {
          ok: false,
          error: res.data.error || 'Connection failed',
          needsPassword: !!res.data.needsPassword,
          data: res.data,
        };
      }
      return res;
    },
    async disconnect() {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('wifi:disconnect', {}, 15000);
    },
  };
}
