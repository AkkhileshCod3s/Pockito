import { ICONS } from '../icons.js';
import { tabPoll, esc, fmtTime, h, paintRange } from '../util.js';

export function create(ctx) {
  const el = h('div', 'view view--music');
  el.innerHTML = `
    <div class="music">
      <div class="music__art"><div class="music__art-fallback">${ICONS.music}</div><img class="music__art-img" alt="" draggable="false" hidden></div>
      <div class="music__main">
        <div class="music__meta">
          <div class="music__title">Nothing playing</div>
          <div class="music__artist">Play something in Spotify, a browser or any media app.</div>
          <div class="music__album"></div>
        </div>
        <div class="music__seek">
          <span class="music__pos">0:00</span>
          <input class="slider music__seekbar" type="range" min="0" max="100" value="0" step="0.1">
          <span class="music__dur">0:00</span>
        </div>
        <div class="music__controls">
          <button class="mbtn" data-act="prev" title="Previous">${ICONS.prev}</button>
          <button class="mbtn mbtn--play" data-act="toggle" title="Play / pause">${ICONS.play}</button>
          <button class="mbtn" data-act="next" title="Next">${ICONS.next}</button>
        </div>
        <div class="music__vol">
          <button class="mbtn mbtn--sm music__mute" title="Mute">${ICONS.volume}</button>
          <input class="slider music__volbar" type="range" min="0" max="100" value="0" disabled>
          <span class="music__volpct">—</span>
        </div>
        <div class="music__hint">System volume — media apps follow it.</div>
      </div>
    </div>
    <div class="music__unavailable" hidden></div>`;

  const $ = (sel) => el.querySelector(sel);
  const artImg = $('.music__art-img');
  const artFallback = $('.music__art-fallback');
  const title = $('.music__title');
  const artist = $('.music__artist');
  const album = $('.music__album');
  const posEl = $('.music__pos');
  const durEl = $('.music__dur');
  const seek = $('.music__seekbar');
  const playBtn = $('[data-act="toggle"]');
  const volBar = $('.music__volbar');
  const volPct = $('.music__volpct');
  const muteBtn = $('.music__mute');
  const wrap = $('.music');
  const unavail = $('.music__unavailable');

  let media = null;
  let basePos = 0;
  let baseAt = 0;
  let seeking = false;
  let volumeDragging = false;

  const isPlaying = (m) => String(m?.status || '').toLowerCase() === 'playing';
  const getDuration = (m) => {
    if (!m) return 0;
    const d = Number(m.duration);
    if (Number.isFinite(d) && d > 0) return d;
    const s = Number(m.start);
    const e = Number(m.end);
    if (Number.isFinite(e) && Number.isFinite(s) && e > s) return e - s;
    return 0;
  };

  const currentPos = () => {
    if (!media) return 0;
    let p = basePos;
    if (isPlaying(media)) p += (Date.now() - baseAt) / 1000;
    const dur = getDuration(media);
    return dur > 0 ? Math.min(dur, Math.max(0, p)) : Math.max(0, p);
  };

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function renderMedia() {
    media = ctx.state.media;
    const caps = ctx.state.caps || {};
    if (!caps.media) {
      wrap.hidden = true;
      unavail.hidden = false;
      unavail.innerHTML = `<div class="view-empty"><div class="view-empty__icon">!</div><div class="view-empty__text">${esc(ctx.state.reasons?.media || 'Media session bridge unavailable on this system.')}</div></div>`;
      return;
    }
    wrap.hidden = false;
    unavail.hidden = true;
    const has = !!(media && media.session !== false && media.title);
    const playing = has && isPlaying(media);
    const dur = has ? getDuration(media) : 0;
    el.classList.toggle('is-empty', !has);
    setText(title, has ? media.title : 'Nothing playing');
    setText(artist, has ? (media.artist || 'Unknown artist') : 'Play something in Spotify, a browser or any media app.');
    setText(album, has && media.album ? media.album : '');
    album.hidden = !(has && media.album);
    if (has && media.thumb) {
      const src = /^data:image\//i.test(media.thumb) ? media.thumb : `data:image/jpeg;base64,${media.thumb}`;
      if (artImg.getAttribute('src') !== src) artImg.src = src;
      artImg.hidden = false;
      artFallback.hidden = true;
    } else {
      artImg.hidden = true;
      artFallback.hidden = false;
    }
    if (playBtn.dataset.playing !== String(playing)) {
      playBtn.dataset.playing = String(playing);
      playBtn.innerHTML = playing ? ICONS.pause : ICONS.play;
    }
    el.classList.toggle('is-playing', playing);
    basePos = has && Number.isFinite(Number(media.position)) ? Math.max(0, Number(media.position)) : 0;
    baseAt = Date.now();
    setText(durEl, fmtTime(dur));
    seek.disabled = !has || dur <= 0;
    el.querySelectorAll('[data-act]').forEach((b) => { b.disabled = !has; });
    tick();
  }

  function renderVolume() {
    const v = ctx.state.volume || {};
    const err = ctx.state.errors?.volume;
    const ok = Number.isFinite(v.level);
    volBar.disabled = !ok;
    muteBtn.disabled = !ok;
    if (!ok) {
      volPct.textContent = err ? 'n/a' : '—';
      muteBtn.innerHTML = ICONS.volume;
      muteBtn.classList.remove('is-muted');
      muteBtn.title = err ? `Volume unavailable: ${err}` : 'Mute';
      return;
    }
    if (!volumeDragging) volBar.value = v.level;
    paintRange(volBar);
    volPct.textContent = `${Math.round(v.level)}%`;
    muteBtn.innerHTML = v.muted || v.level === 0 ? ICONS.mute : ICONS.volume;
    muteBtn.classList.toggle('is-muted', !!v.muted);
    muteBtn.title = v.muted ? 'Unmute' : 'Mute';
  }

  function tick() {
    const dur = getDuration(media);
    if (!media || !media.title) {
      if (posEl.textContent !== '0:00') posEl.textContent = '0:00';
      if (!seeking && seek.value !== '0') { seek.value = 0; paintRange(seek); }
      return;
    }
    const p = currentPos();
    const formatted = fmtTime(p);
    if (posEl.textContent !== formatted) posEl.textContent = formatted;
    if (!seeking && dur > 0) {
      seek.value = (p / dur) * 100;
      paintRange(seek);
    }
  }

  function refreshPosition() {
    if (media && isPlaying(media)) tick();
  }

  el.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const act = btn.dataset.act;
      const res = await ctx.host.mediaCommand(act === 'toggle' ? 'toggle' : act);
      if (!res?.ok) {
        ctx.toast(res?.error || 'Media command failed');
        return;
      }
      if (act === 'toggle' && media) {
        const nextPlaying = !isPlaying(media);
        basePos = currentPos();
        baseAt = Date.now();
        media.status = nextPlaying ? 'playing' : 'paused';
        playBtn.innerHTML = nextPlaying ? ICONS.pause : ICONS.play;
        el.classList.toggle('is-playing', nextPlaying);
      }
    });
  });

  seek.addEventListener('input', () => { seeking = true; posEl.textContent = fmtTime((seek.value / 100) * getDuration(media)); paintRange(seek); });
  seek.addEventListener('change', async () => {
    seeking = false;
    const dur = getDuration(media);
    if (dur > 0) {
      const target = (seek.value / 100) * dur;
      const res = await ctx.host.mediaCommand('seek', Math.round(target * 1e7));
      if (!res?.ok) {
        ctx.toast(res?.error || 'Could not seek');
        return;
      }
      basePos = target;
      baseAt = Date.now();
    }
  });

  volBar.addEventListener('input', () => { volumeDragging = true; volPct.textContent = `${Math.round(volBar.value)}%`; paintRange(volBar); });
  volBar.addEventListener('change', async () => {
    volumeDragging = false;
    const res = await ctx.host.setVolume(Number(volBar.value));
    if (!res?.ok) ctx.toast(res?.error || 'Could not set volume');
  });
  muteBtn.addEventListener('click', async () => {
    const res = await ctx.host.setMute(!(ctx.state.volume?.muted));
    if (!res?.ok) ctx.toast(res?.error || 'Could not toggle mute');
  });

  renderMedia();
  renderVolume();

  const poll = tabPoll(refreshPosition, 500);
  return {
    el,
    onState(patch) {
      if ('media' in patch) renderMedia();
      if ('volume' in patch || 'errors' in patch) renderVolume();
      if ('caps' in patch || 'reasons' in patch) { renderVolume(); renderMedia(); }
    },
    ...poll,
  };
}