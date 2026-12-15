// Polls Electron's clipboard for new text snippets. Pure Electron — works on
// every platform. Stops completely when the notch is disabled.
const MAX_ITEMS = 8;
const MAX_CHARS = 2000;
const POLL_MS = 1000;

export function createClipboardHistory(clipboard, onChange) {
  let items = [];
  let timer = null;
  let lastSeen = '';

  const poll = () => {
    let text = '';
    try {
      text = clipboard.readText() || '';
    } catch {
      return;
    }
    text = text.trim();
    if (!text || text === lastSeen) return;
    lastSeen = text;
    if (items[0]?.text === text) return;
    items = [{ text: text.slice(0, MAX_CHARS), time: Date.now() }, ...items.filter((i) => i.text !== text)].slice(0, MAX_ITEMS);
    onChange(items, true);
  };

  return {
    start() {
      try {
        lastSeen = (clipboard.readText() || '').trim();
      } catch {}
      onChange(items, false);
      timer = setInterval(poll, POLL_MS);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      items = [];
    },
    getItems() {
      return items;
    },
    copy(index) {
      const item = items[index];
      if (!item) return false;
      clipboard.writeText(item.text);
      lastSeen = item.text;
      items = [item, ...items.filter((i) => i !== item)];
      onChange(items, false);
      return true;
    },
    clear() {
      items = [];
      onChange(items, false);
    },
  };
}