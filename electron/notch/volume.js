// Master volume via CoreAudio (IAudioEndpointVolume) inside the bridge.
// The bridge speaks 0..1 floats; the renderer speaks 0..100 integers. Normalize
// here so every consumer sees a stable { level: 0..100, muted } shape.
function normalize(data) {
  const raw = Number(data?.value);
  const level = Number.isFinite(raw) ? Math.round(Math.min(1, Math.max(0, raw)) * 100) : null;
  return { level, muted: !!data?.muted };
}

export function createVolume(bridge) {
  return {
    get available() { return !!bridge.ready?.caps?.volume; },
    get reason() { return bridge.ready?.reasons?.volume || 'CoreAudio unavailable'; },
    async get() {
      if (!this.available) return { ok: false, error: this.reason };
      const res = await bridge.request('volume:get');
      if (res?.ok) return { ok: true, data: normalize(res.data) };
      return res;
    },
    async set(level) {
      if (!this.available) return { ok: false, error: this.reason };
      const pct = Math.min(100, Math.max(0, Number(level) || 0));
      const res = await bridge.request('volume:set', { value: pct / 100 });
      if (res?.ok) return { ok: true, data: normalize(res.data) };
      return res;
    },
    async setMute(muted) {
      if (!this.available) return { ok: false, error: this.reason };
      const res = await bridge.request('volume:mute', { on: !!muted, muted: !!muted });
      if (res?.ok) return { ok: true, data: normalize(res.data) };
      return res;
    },
  };
}