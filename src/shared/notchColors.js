// Single source of truth for the notch accent presets, shared by the Settings
// picker, the notch renderer and the main process. Only accent/tint values live
// here; the glass material (blur, transparency, rims) is deliberately untouched.
export const NOTCH_COLORS = {
  blue: { label: 'Blue', blue: '#4da3ff', deep: '#2d82db', rgb: '77, 163, 255', deepRgb: '45, 130, 219' },
  violet: { label: 'Violet', blue: '#8b7bff', deep: '#6a5ae0', rgb: '139, 123, 255', deepRgb: '106, 90, 224' },
  green: { label: 'Green', blue: '#34d399', deep: '#1fa876', rgb: '52, 211, 153', deepRgb: '31, 168, 118' },
  amber: { label: 'Amber', blue: '#fbbf24', deep: '#d99a06', rgb: '251, 191, 36', deepRgb: '217, 154, 6' },
  pink: { label: 'Pink', blue: '#f472b6', deep: '#db2777', rgb: '244, 114, 182', deepRgb: '219, 39, 119' },
  cyan: { label: 'Cyan', blue: '#22d3ee', deep: '#0891b2', rgb: '34, 211, 238', deepRgb: '8, 145, 178' },
};

export const DEFAULT_NOTCH_COLOR = 'blue';

export function notchColor(key) {
  return NOTCH_COLORS[key] || NOTCH_COLORS[DEFAULT_NOTCH_COLOR];
}