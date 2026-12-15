// The now-playing bar at the bottom of every section (and the desk), plus "focus music":
// a study playlist that starts when a focus session starts and pauses on breaks.
import { getState, byId } from './store.js';
import { esc, fmtClock } from './util.js';
import { icon } from './icons.js';
import { coverHTML, hydrateCovers } from './embed.js';
import { navigate } from './router.js';
import { onTick } from './timer.js';
import * as player from './player.js';

let bar, embedSrc = '', lastCover = '';

export function initNowPlaying() {
  bar = document.createElement('div');
  bar.className = 'np glass';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Now playing');
  bar.hidden = true;
  bar.innerHTML = `<div class="np-main"></div><div class="np-embed"></div>`;
  document.body.append(bar);
  // let the page make room for the bar (taller when a Spotify / YouTube player is docked)
  new ResizeObserver(() => document.documentElement.style.setProperty('--np-h', `${bar.offsetHeight}px`)).observe(bar);
  bar.addEventListener('click', onClick);
  bar.querySelector('.np-main').addEventListener('pointerdown', onSeek);
  player.onPlayer(paint);
  paint(player.state());
  initFocusMusic();
}

function paint(s) {
  const on = !!(s.track || s.embed);
  bar.hidden = !on;
  document.body.classList.toggle('np-on', on);
  if (!on) { bar.querySelector('.np-embed').innerHTML = ''; embedSrc = ''; return; }
  const p = s.playlist;
  // docked Spotify / YouTube player: only rebuilt when the link changes, so it keeps playing
  const emb = bar.querySelector('.np-embed');
  if ((s.embed?.src || '') !== embedSrc) {
    embedSrc = s.embed?.src || '';
    // YouTube refuses to play inside a page opened as a file (the desktop file), so offer the link instead
    const noYT = s.embed?.kind === 'youtube' && location.protocol === 'file:';
    emb.innerHTML = !s.embed ? '' : noYT
      ? `<div class="np-fallback"><span>${icon('alert')} YouTube can’t play inside the desktop file.</span><a class="btn btn-sm btn-primary" href="${esc(s.embed.url || s.embed.src)}" target="_blank" rel="noopener">${icon('open')} Open in YouTube</a></div>`
      : `<iframe src="${esc(s.embed.src)}" class="${esc(s.embed.kind)}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(s.embed.title)} player"></iframe>`;
  }
  bar.classList.toggle('has-embed', !!s.embed);
  const main = bar.querySelector('.np-main');
  const coverKey = `${p?.id}|${p?.hasCover}|${p?.name}`;
  const pct = s.duration ? (s.time / s.duration) * 100 : 0;
  if (s.embed) {
    main.innerHTML = `
      <button class="np-cover" data-np="open" aria-label="Open playlist">${p ? coverHTML(p, 'xs') : `<span class="pl-cover xs">${icon('music')}</span>`}</button>
      <div class="np-text"><strong>${esc(s.embed.title)}</strong><small>${esc(s.embed.kind === 'youtube' && location.protocol === 'file:' ? 'Opens in your browser' : p?.name && p.name !== s.embed.title ? p.name : 'Press play in the player')}</small></div>
      <div class="np-ctrl">${s.track ? `<button class="icon-btn sm" data-np="prev" aria-label="Previous">${icon('prev')}</button><button class="icon-btn sm" data-np="next" aria-label="Next">${icon('next')}</button>` : ''}
        <button class="icon-btn sm" data-np="close" aria-label="Close player">${icon('x')}</button></div>`;
  } else if (main.dataset.track !== s.track.id || main.dataset.mode !== 'audio' || coverKey !== lastCover) {
    main.innerHTML = `
      <button class="np-cover" data-np="open" aria-label="Open playlist">${coverHTML(p, 'xs')}</button>
      <div class="np-text"><strong>${esc(s.track.title)}</strong><small>${esc([s.track.artist, p.name].filter(Boolean).join(' · '))}</small>
        <span class="np-progress" aria-hidden="true"><i></i></span><span class="np-time"></span></div>
      <div class="np-ctrl">
        <button class="icon-btn sm np-opt" data-np="shuffle" aria-label="Shuffle">${icon('shuffle')}</button>
        <button class="icon-btn sm" data-np="prev" aria-label="Previous">${icon('prev')}</button>
        <button class="icon-btn np-play" data-np="toggle" aria-label="Play or pause"></button>
        <button class="icon-btn sm" data-np="next" aria-label="Next">${icon('next')}</button>
        <button class="icon-btn sm np-opt np-rep" data-np="repeat" aria-label="Repeat"></button>
        <button class="icon-btn sm" data-np="close" aria-label="Stop">${icon('x')}</button>
      </div>`;
    main.dataset.track = s.track.id;
  }
  main.dataset.mode = s.embed ? 'embed' : 'audio';
  if (coverKey !== lastCover) { lastCover = coverKey; hydrateCovers(main); }
  if (!s.embed) {
    main.querySelector('.np-play').innerHTML = icon(s.playing ? 'pause' : 'play');
    main.querySelector('[data-np="shuffle"]').classList.toggle('on', s.shuffle);
    const rep = main.querySelector('.np-rep');
    rep.classList.toggle('on', s.repeat !== 'off');
    rep.innerHTML = icon('repeat') + (s.repeat === 'one' ? '<b>1</b>' : '');
    rep.title = s.repeat === 'one' ? 'Repeat this song' : s.repeat === 'all' ? 'Repeat playlist' : 'Repeat off';
    main.querySelector('.np-progress i').style.width = `${pct}%`;
    main.querySelector('.np-time').textContent = s.duration ? `${fmtClock(s.time)} / ${fmtClock(s.duration)}` : '';
  }
  bar.classList.toggle('playing', s.playing);
}

function onClick(e) {
  const a = e.target.closest('[data-np]')?.dataset.np;
  if (!a) return;
  if (a === 'toggle') player.toggle();
  if (a === 'next') player.next();
  if (a === 'prev') player.prev();
  if (a === 'shuffle') player.setShuffle(!player.state().shuffle);
  if (a === 'repeat') player.cycleRepeat();
  if (a === 'close') player.state().embed && player.state().track ? player.closeEmbed() : player.stop();
  if (a === 'open') { const p = player.state().playlist; if (p) navigate('music', p.id); }
}

function onSeek(e) {
  const prog = e.target.closest('.np-progress');
  if (!prog) return;
  const r = prog.getBoundingClientRect();
  player.seek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
}

/* ---------------- focus music ---------------- */
function initFocusMusic() {
  let was = null;
  onTick((t) => {
    const focusing = t.running && (t.mode === 'focus' || t.mode === 'sprint');
    if (was === null) { was = focusing; return; } // don't start anything on page load
    if (focusing === was) return;
    was = focusing;
    const fm = getState().settings.focusMusic || {};
    const p = byId('playlists', fm.plId);
    if (!p) return;
    const now = player.state();
    if (focusing) {
      if (now.playlist?.id === p.id && now.track && !now.embed) { if (!now.playing) player.resume(); }
      else if (!now.playing || now.startedBy === 'focus') player.playPlaylist(p.id, null, { by: 'focus' });
    } else if (fm.pauseOnBreak !== false && now.startedBy === 'focus' && now.playlist?.id === p.id) {
      player.pause();
    }
  });
}
