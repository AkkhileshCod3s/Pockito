export const clamp01 = (n) => Math.max(0, Math.min(1, n));
export const normalizeHex = (raw) => {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toLowerCase()}`;
  return null;
};
export const hexToRgb = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
export const rgbToHsv = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h: h * 360, s: max === 0 ? 0 : d / max, v: max };
};
export const hsvToRgb = (h, s, v) => {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rp = 0, gp = 0, bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return [(rp + m) * 255, (gp + m) * 255, (bp + m) * 255];
};

// Linear sRGB relative luminance. Compare against the composited surface,
// not the transparent window behind the notch.
export function luminance(rgb) {
  const [r, g, b] = rgb.map((n) => {
    const v = n / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const mix = (rgb, end, t) => rgb.map((n) => Math.round(n + (end - n) * t));
const surface = [72, 72, 78];

export function accentTokens(value) {
  const hex = normalizeHex(value);
  if (!hex) return null;
  const rgb = hexToRgb(hex);
  const darkInk = contrast(rgb, [0, 0, 0]) >= contrast(rgb, [255, 255, 255]);
  // Move hover away from the foreground, even for a midtone at the threshold.
  let hover = mix(rgb, darkInk ? 255 : 0, 0.14);
  if (hover.every((n, i) => n === rgb[i])) hover = mix(rgb, darkInk ? 0 : 255, 0.10);
  let ink = rgb;
  for (let step = 1; step <= 32 && contrast(ink, surface) < 4.5; step++) {
    ink = mix(rgb, 255, step / 32);
  }
  let lightInk = rgb;
  for (let step = 1; step <= 32 && contrast(lightInk, [218, 218, 218]) < 4.5; step++) {
    lightInk = mix(rgb, 0, step / 32);
  }
  return {
    '--accent-light-ink': rgbToHex(...lightInk),
    '--fill-rgb': rgb.join(', '),
    '--accent-fill': hex,
    '--accent-hover': rgbToHex(...hover),
    '--on-accent': darkInk ? '#000000' : '#ffffff',
    '--accent-ink': rgbToHex(...ink),
    '--accent-rgb': ink.join(', '),
    '--accent-deep-rgb': mix(ink, 0, 0.22).join(', '),
    '--accent-edge': contrast(rgb, surface) < 3 ? rgbToHex(...ink) : 'transparent',
  };
}

export function applyAccentTo(element, hex) {
  const tokens = accentTokens(hex);
  if (!tokens) return;
  for (const [name, value] of Object.entries(tokens)) element.style.setProperty(name, value);
}
