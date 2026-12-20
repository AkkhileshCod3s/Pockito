// Bluetooth device enumeration, connection state, connect/disconnect.
export function createBluetooth(bridge) {
  const unavailable = () => ({ ok: false, error: 'System bridge unavailable' });
  return {
    async getState() {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('bt:state', {}, 15000);
    },
    async list(scan = false) {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('bt:list', { scan: !!scan }, 25000);
    },
    async connect(device) {
      if (!bridge.child || bridge.stopped) return unavailable();
      const res = await bridge.request('bt:connect', {
        deviceId: device?.id || '',
        address: device?.address || '',
        paired: !!device?.paired,
      }, 25000);
      if (res.ok && res.data?.ok === false) {
        return { ok: false, error: res.data.error || 'Bluetooth connection failed', data: res.data };
      }
      return res;
    },
    async disconnect(device) {
      if (!bridge.child || bridge.stopped) return unavailable();
      const res = await bridge.request('bt:disconnect', {
        deviceId: device?.id || '',
        address: device?.address || '',
      }, 18000);
      if (res.ok && res.data?.ok === false) {
        return { ok: false, error: res.data.error || 'Bluetooth disconnect failed', data: res.data };
      }
      return res;
    },
  };
}
