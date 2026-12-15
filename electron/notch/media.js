// Now Playing via Windows System Media Transport Controls (WinRT projection
// inside the PowerShell bridge — no native npm module needed).
export function createMedia(bridge) {
  let latest = null;
  bridge.onMedia = (data) => {
    latest = data;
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
      return bridge.request('media:action', { action, ticks });
    },
  };
}