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
      return bridge.request('bt:connect', {
        deviceId: device?.id || '',
        address: device?.address || '',
        paired: !!device?.paired,
      }, 25000);
    },
    async disconnect(device) {
      if (!bridge.child || bridge.stopped) return unavailable();
      return bridge.request('bt:disconnect', {
        deviceId: device?.id || '',
        address: device?.address || '',
      }, 18000);
    },
  };
}
