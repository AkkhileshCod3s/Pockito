// System master volume / mute through CoreAudio COM in the bridge.
export function createVolume(bridge) {
  return {
    get available() {
      return !!bridge.ready?.caps?.volume;
    },
    get reason() {
      return bridge.ready?.reasons?.volume || 'Audio endpoint API unavailable';
    },
    async get() {
      if (!this.available) return { ok: false, error: this.reason };
      return bridge.request('volume:get');
    },
    async set(value) {
      if (!this.available) return { ok: false, error: this.reason };
      const v = Math.min(1, Math.max(0, Number(value) || 0));
      return bridge.request('volume:set', { value: v });
    },
    async setMute(on) {
      if (!this.available) return { ok: false, error: this.reason };
      return bridge.request('volume:mute', { on: !!on });
    },
  };
}