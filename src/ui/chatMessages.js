import { renderMarkdown } from './markdown.js';

// Messages are immutable. Retain existing code blocks, selection and scroll state
// while appending replies, and let discarded history be garbage collected.
const rows = new WeakMap();

export function syncMessages(list, messages, prefix, thinking) {
  const wanted = new Set();
  for (const msg of messages) {
    let row = rows.get(msg);
    if (!row) {
      row = document.createElement('div');
      row.className = `${prefix} ${prefix}--${msg.role}${msg.isError ? ' ' + prefix + '--error' : ''}`;
      const bubble = document.createElement('div');
      bubble.className = prefix + '__bubble';
      if (msg.role !== 'user' && !msg.isError) bubble.innerHTML = renderMarkdown(msg.text);
      else bubble.textContent = msg.text;
      row.appendChild(bubble);
      rows.set(msg, row);
    }
    wanted.add(row);
  }
  for (const child of Array.from(list.children)) {
    if (child !== thinking && !wanted.has(child)) child.remove();
  }
  if (thinking.parentNode !== list) list.appendChild(thinking);
  for (const row of wanted) {
    if (row.parentNode !== list) list.insertBefore(row, thinking);
  }
}
