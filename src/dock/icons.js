// Dock icon set. The Windows "Start" tile is a genuine four-pane flag (two green,
// two blue), not a generic app-grid glyph. Other glyphs are minimal line icons in
// the same 1.7px stroke style as the notch so the bar reads as one system.

export const WINDOWS_LOGO = `
<svg viewBox="0 0 48 48" aria-hidden="true">
  <g>
    <path fill="#2AA4DC" d="M6 9.5 22 7.2V22.4H6Z"/>
    <path fill="#34C77B" d="M24.2 6.9 42 4.3V22.4H24.2Z"/>
    <path fill="#2AA4DC" d="M6 24.2H22V39.4L6 37.1Z"/>
    <path fill="#34C77B" d="M24.2 24.2H42V42.7L24.2 40.1Z"/>
  </g>
</svg>`.trim();

export const ICONS = {
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.4"/><path d="m20 20-4.2-4.2"/></svg>`,
  mic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M6 11a6 6 0 0 0 12 0"/><path d="M12 17.5V21"/><path d="M9 21h6"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 4 1.4 5.4 2.2 6H3.8C4.6 14.4 6 13 6 9Z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.2l2 2.4h7.8a2 2 0 0 1 2 2v7.6a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2Z"/></svg>`,
  globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17" stroke-linecap="round"/><path d="M12 3.5c2.4 2.4 2.4 14.6 0 17M12 3.5c-2.4 2.4-2.4 14.6 0 17"/></svg>`,
};

// Battery glyph whose fill width tracks the percentage. Returns an SVG string.
export function batteryIcon(percent, charging) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const fillW = Math.round(14 * (p / 100));
  const color = charging ? '#4ade80' : p <= 20 ? '#f87171' : '#e8ecf4';
  return `<svg viewBox="0 0 28 18" fill="none" aria-hidden="true">
    <rect x="1.5" y="3.5" width="20" height="11" rx="2.6" stroke="currentColor" stroke-width="1.5" opacity="0.75"/>
    <rect x="23" y="7" width="2.4" height="4" rx="1.2" fill="currentColor" opacity="0.7"/>
    <rect x="3.5" y="5.5" width="${fillW}" height="7" rx="1.4" fill="${color}"/>
    ${charging ? '<path d="M12 4.5 8.5 10.2H11.4L10.6 13.6 14.2 7.9h-2.9z" fill="#04150a" transform="translate(0.4 0)"/>' : ''}
  </svg>`.trim();
}
