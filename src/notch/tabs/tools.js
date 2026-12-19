import { ICONS } from '../icons.js';
import { esc, h } from '../util.js';

const IMAGE_TARGETS = ['png', 'jpg', 'bmp', 'gif', 'tiff'];

export function create(ctx) {
  const el = h('div', 'view view--tools');
  el.innerHTML = `
    <div class="tool-card">
      <div class="tool-card__head">${ICONS.scissors}<span>Screenshot</span></div>
      <div class="tool-card__sub">Saved to Pictures\\Pockito as PNG.</div>
      <div class="tool-card__actions">
        <button class="btn btn--accent shot-area">${ICONS.scissors}<span>Snip area</span></button>
        <button class="btn shot-full">${ICONS.camera}<span>Full screen</span></button>
      </div>
      <div class="shot-last" hidden>
        <img class="shot-last__thumb" alt="Last screenshot" draggable="false">
        <div class="shot-last__meta">
          <div class="shot-last__name"></div>
          <div class="shot-last__btns">
            <button class="btn btn--sm shot-open">${ICONS.external}<span>Open</span></button>
            <button class="btn btn--sm shot-reveal">${ICONS.folder}<span>Reveal</span></button>
          </div>
        </div>
      </div>
    </div>
    <div class="tool-card">
      <div class="tool-card__head">${ICONS.swap}<span>File converter</span></div>
      <div class="tool-card__sub">Images: PNG · JPG · BMP · GIF · TIFF &nbsp;|&nbsp; DOCX → TXT &nbsp;|&nbsp; MD/TXT → HTML. Other formats aren't supported without heavy native converters.</div>
      <div class="conv-row">
        <button class="btn conv-pick">${ICONS.file}<span>Choose file…</span></button>
        <span class="conv-name">No file chosen</span>
      </div>
      <div class="conv-row conv-target-row" hidden>
        <span class="conv-label">Convert to</span>
        <select class="conv-target"></select>
        <button class="btn btn--accent conv-run">${ICONS.swap}<span>Convert</span></button>
      </div>
      <div class="conv-result" hidden>
        <span class="conv-result__icon">${ICONS.check}</span>
        <span class="conv-result__name"></span>
        <button class="btn btn--sm conv-reveal">${ICONS.folder}<span>Reveal</span></button>
      </div>
    </div>`;

  /* ---------- screenshots ---------- */
  const lastWrap = el.querySelector('.shot-last');
  const lastThumb = el.querySelector('.shot-last__thumb');
  const lastName = el.querySelector('.shot-last__name');
  let lastPath = null;
  let shotBusy = false;

  async function shoot(mode) {
    if (shotBusy) return;
    shotBusy = true;
    el.querySelectorAll('.shot-area, .shot-full').forEach((b) => { b.disabled = true; });
    const res = await ctx.host.snip(mode);
    shotBusy = false;
    el.querySelectorAll('.shot-area, .shot-full').forEach((b) => { b.disabled = false; });
    if (!res?.ok) {
      if (res?.error && res.error !== 'Snip cancelled' && res.error !== 'cancelled') ctx.toast(res.error);
      return;
    }
    lastPath = res.data.path;
    lastThumb.src = res.data.thumb;
    lastName.textContent = lastPath.split(/[\\/]/).pop();
    lastWrap.hidden = false;
    ctx.toast('Screenshot saved');
  }

  el.querySelector('.shot-area').addEventListener('click', () => shoot('area'));
  el.querySelector('.shot-full').addEventListener('click', () => shoot('full'));
  el.querySelector('.shot-open').addEventListener('click', () => lastPath && ctx.host.openPath(lastPath));
  el.querySelector('.shot-reveal').addEventListener('click', () => lastPath && ctx.host.revealPath(lastPath));

  /* ---------- converter ---------- */
  const convName = el.querySelector('.conv-name');
  const targetRow = el.querySelector('.conv-target-row');
  const targetSel = el.querySelector('.conv-target');
  const runBtn = el.querySelector('.conv-run');
  const resultWrap = el.querySelector('.conv-result');
  const resultName = el.querySelector('.conv-result__name');
  let srcPath = null;
  let resultPath = null;

  function targetsFor(path) {
    const ext = (path.split('.').pop() || '').toLowerCase();
    if (IMAGE_TARGETS.includes(ext) || ext === 'jpeg') return IMAGE_TARGETS.filter((t) => t !== ext && !(ext === 'jpeg' && t === 'jpg'));
    if (ext === 'docx') return ['txt'];
    if (ext === 'md' || ext === 'txt') return ['html'];
    return [];
  }

  el.querySelector('.conv-pick').addEventListener('click', async () => {
    const res = await ctx.host.convertPick();
    if (!res?.ok) return;
    srcPath = res.data.path;
    convName.textContent = srcPath.split(/[\\/]/).pop();
    convName.title = srcPath;
    const targets = targetsFor(srcPath);
    resultWrap.hidden = true;
    if (!targets.length) {
      targetRow.hidden = true;
      ctx.toast('That file type can’t be converted here');
      return;
    }
    targetSel.innerHTML = targets.map((t) => `<option value="${t}">.${t}</option>`).join('');
    targetRow.hidden = false;
  });

  runBtn.addEventListener('click', async () => {
    if (!srcPath) return;
    runBtn.disabled = true;
    runBtn.innerHTML = '<span class="spinner"></span><span>Converting…</span>';
    const res = await ctx.host.convert(srcPath, targetSel.value);
    runBtn.disabled = false;
    runBtn.innerHTML = `${ICONS.swap}<span>Convert</span>`;
    if (!res?.ok) { ctx.toast(res?.error || 'Conversion failed'); return; }
    resultPath = res.data.path;
    resultName.textContent = resultPath.split(/[\\/]/).pop();
    resultName.title = resultPath;
    resultWrap.hidden = false;
    ctx.toast('Converted');
  });

  el.querySelector('.conv-reveal').addEventListener('click', () => resultPath && ctx.host.revealPath(resultPath));

  return { el, onState() {}, destroy() {} };
}