// Now Playing via Windows System Media Transport Controls (WinRT projection
// inside the PowerShell bridge — no native npm module needed).
export function normalizeMedia(data) {
  if (!data || !data.session) return { session: false };
  const start = Number.isFinite(Number(data.start)) ? Number(data.start) : 0;
  const end = Number.isFinite(Number(data.end)) ? Number(data.end) : 0;
  const rawDur = Number(data.duration);
  const duration = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : Math.max(0, end - start);
  const rawPos = Number(data.position);
  const position = Number.isFinite(rawPos) && rawPos >= 0 ? rawPos : 0;
  const status = String(data.status || '').toLowerCase();
  return {
    ...data,
    status,
    start,
    end,
    duration,
    position,
  };
}

export function createMedia(bridge) {
  let latest = null;
  let lastThumb = null;
  let lastThumbKey = null;
  bridge.onMedia = (data) => {
    const normalized = normalizeMedia(data);
    const key = normalized.session
      ? `${normalized.title}|${normalized.artist}|${normalized.album || ''}`
      : null;

    if (normalized.thumb) {
      lastThumb = normalized.thumb;
      lastThumbKey = key;
    } else if (key && key === lastThumbKey) {
      normalized.thumb = lastThumb;
    } else {
      lastThumb = null;
      lastThumbKey = null;
    }

    latest = normalized;
  };
  return {
    get available() {
      return !!bridge.ready?.caps?.media;
    },
    get reason() {
      return bridge.ready?.reasons?.media || 'Media session API unavailable';
    },
    getState() {
      return latest;
    },
    async action(action, ticks) {
      if (!this.available) return { ok: false, error: this.reason };
      const mapped = action === 'playpause' ? 'toggle' : action;
      const payload = ticks != null ? { action: mapped, ticks: Math.round(Number(ticks) || 0) } : { action: mapped };
      return bridge.request('media:action', payload, 10000);
    },
  };
}