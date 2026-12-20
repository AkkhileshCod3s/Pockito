import { clamp01, normalizeHex, hexToRgb, rgbToHex, rgbToHsv, hsvToRgb } from './colors.js';

export function bindAccentPicker($, ctx, getAccent, set) {
  const svEl = $('cp-sv');
  const svThumb = $('cp-sv-thumb');
  const hueEl = $('cp-hue');
  const hueThumb = $('cp-hue-thumb');
  const swatchEl = $('cp-swatch');
  const accentHex = $('set-accent-hex');
  const accentPreview = $('set-accent-preview');

  const initialHex = normalizeHex(getAccent()) || '#4da3ff';
  let hsv = rgbToHsv(...hexToRgb(initialHex));

  const paintPicker = (applyLive) => {
    const [r, g, b] = hsvToRgb(hsv.h, hsv.s, hsv.v);
    const hex = rgbToHex(r, g, b);
    svEl.style.backgroundColor = `hsl(${hsv.h}, 100%, 50%)`;
    svThumb.style.left = `${hsv.s * 100}%`;
    svThumb.style.top = `${(1 - hsv.v) * 100}%`;
    svThumb.style.backgroundColor = hex;
    hueThumb.style.left = `${(hsv.h / 360) * 100}%`;
    hueThumb.style.backgroundColor = `hsl(${hsv.h}, 100%, 50%)`;
    swatchEl.style.backgroundColor = hex;
    accentHex.value = hex;
    accentPreview.textContent = hex;
    if (applyLive) ctx.setAccent?.(hex);
    return hex;
  };
  function sync(hex) {
    hsv = rgbToHsv(...hexToRgb(normalizeHex(hex) || '#4da3ff'));
    paintPicker(true);
  }
  paintPicker(false);

  const commit = (hex) => {
    if (hex !== getAccent()) set({ notchAccent: hex });
  };

  const bindDrag = (target, onMove) => {
    let dragging = false;
    let rect;
    const handle = (e) => {
      if (!rect.width || !rect.height) return;
      onMove(clamp01((e.clientX - rect.left) / rect.width), clamp01((e.clientY - rect.top) / rect.height));
    };
    target.addEventListener('pointerdown', (e) => {
      rect = target.getBoundingClientRect();
      dragging = true;
      target.setPointerCapture?.(e.pointerId);
      handle(e);
    });
    target.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      handle(e);
    });
    const finish = (e) => {
      if (!dragging) return;
      dragging = false;
      handle(e);
      commit(accentHex.value);
    };
    target.addEventListener('pointerup', finish);
    target.addEventListener('pointercancel', () => {
      dragging = false;
      sync(getAccent());
    });
  };

  bindDrag(
    svEl,
    (x, y) => { hsv.s = x; hsv.v = 1 - y; paintPicker(true); },
  );
  bindDrag(
    hueEl,
    (x) => { hsv.h = x * 360; paintPicker(true); },
  );

  accentHex.addEventListener('input', () => {
    const hex = normalizeHex(accentHex.value);
    if (hex) {
      hsv = rgbToHsv(...hexToRgb(hex));
      paintPicker(true);
    }
  });
  const commitHex = () => {
    const hex = normalizeHex(accentHex.value);
    if (!hex) {
      const fallback = normalizeHex(getAccent()) || '#4da3ff';
      hsv = rgbToHsv(...hexToRgb(fallback));
      paintPicker(true);
      ctx.toast('Enter a 6-digit hex color like #4da3ff');
      return;
    }
    hsv = rgbToHsv(...hexToRgb(hex));
    paintPicker(true);
    commit(hex);
  };
  accentHex.addEventListener('change', commitHex);
  accentHex.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commitHex(); } });
  $('set-accent-reset').addEventListener('click', () => {
    hsv = rgbToHsv(...hexToRgb('#4da3ff'));
    paintPicker(true);
    set({ notchAccent: '#4da3ff' }, 'Accent color reset');
  });

  return sync;
}
