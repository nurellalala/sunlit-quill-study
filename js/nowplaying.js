// The now-playing bar at the bottom of every section (and the desk), plus "focus music":
// a study playlist that starts when a focus session starts and pauses on breaks.
import { getState, byId, update } from './store.js';
import { toast } from './ui.js';
import { esc, fmtClock } from './util.js';
import { icon } from './icons.js';
import { coverHTML, hydrateCovers } from './embed.js';
import { navigate } from './router.js';
import { onTick } from './timer.js';
import * as player from './player.js';
import { mountEmbed } from './embedctl.js';

let bar, embedKey = '', lastCover = '', ctl = null, queueOpen = false, lastQueue = '';

export function initNowPlaying() {
  bar = document.createElement('div');
  bar.className = 'np glass';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Now playing');
  bar.hidden = true;
  bar.innerHTML = `<div class="np-queue" hidden></div><div class="np-main"></div><div class="np-embed"></div>`;
  document.body.append(bar);
  // let the page make room for the bar (taller when a Spotify / YouTube player is docked)
  new ResizeObserver(() => document.documentElement.style.setProperty('--np-h', `${bar.offsetHeight}px`)).observe(bar);
  bar.addEventListener('click', onClick);
  bar.querySelector('.np-main').addEventListener('pointerdown', onSeek);
  player.onPlayer(paint);
  player.restoreNow();
  paint(player.state());
  initFocusMusic();
}

let lastKind = '';
function paint(s) {
  const on = !!(s.track || s.embed);
  bar.hidden = !on;
  document.body.classList.toggle('np-on', on);
  if (!on) { ctl?.destroy(); ctl = null; embedKey = ''; queueOpen = false; paintQueue(s); return; }
  const p = s.playlist;
  // docked Spotify / YouTube player: only rebuilt when the link changes, so it keeps playing
  const emb = bar.querySelector('.np-embed');
  const key = s.embed ? `${s.embed.src}|${s.embed.n || ''}` : '';
  // the next song of your list in the same kind of player: load it into the open one instead of a new player
  const reuse = key !== embedKey && s.embed && s.track && ctl?.load && ctl.kind === s.embed.kind.split(' ')[0]
    && s.embed.kind === lastKind && s.embed.kind !== 'soundcloud' && ctl.load(s.embed, !!s.embed.autoplay);
  if (reuse) { embedKey = key; const c = ctl; queueMicrotask(() => { if (ctl === c) player.setEmbedControl(c); }); } // the player forgot it when the song changed (after this paint, not inside it)
  if (s.embed) lastKind = s.embed.kind;
  if (key !== embedKey) {
    embedKey = key;
    ctl?.destroy();
    ctl = null;
    emb.innerHTML = '';
    // YouTube refuses to play inside a page opened as a file (the desktop file), so offer the link instead
    const noYT = s.embed?.kind === 'youtube' && location.protocol === 'file:';
    if (s.embed && noYT) {
      emb.innerHTML = `<div class="np-fallback"><span>${icon('alert')} YouTube can’t play inside the desktop file.</span><a class="btn btn-sm btn-primary" href="${esc(s.embed.url || s.embed.src)}" target="_blank" rel="noopener">${icon('open')} Open in YouTube</a></div>`;
    } else if (s.embed) {
      // the service's own player script lets the bar (and focus music) press play and pause
      ctl = mountEmbed(emb, s.embed, {
        autoplay: !!s.embed.autoplay, tall: queueOpen,
        onState: player.embedState,
        onEnded: () => { if (player.state().track) player.next(true); }, // a Spotify/YouTube song in your list ended: next one
        onReady: (c) => { if (ctl === c) player.setEmbedControl(c); },
      });
    }
  }
  bar.classList.toggle('has-embed', !!s.embed && !s.sdk);
  const main = bar.querySelector('.np-main');
  const coverKey = `${p?.id}|${p?.hasCover}|${p?.artUrl}|${p?.name}`;
  const pct = s.duration ? (s.time / s.duration) * 100 : 0;
  const mode = s.embed && !s.sdk ? 'embed' : s.sdk ? 'sdk' : 'audio';
  let rebuilt = false;
  const imgKey = (i) => i.dataset.plcover || i.dataset.plart || i.dataset.bookcover;
  const prevSrc = new Map([...main.querySelectorAll('img[src]')].map((i) => [imgKey(i), i.src]));
  if (mode === 'embed') {
    rebuilt = true;
    main.innerHTML = `
      <button class="np-cover" data-np="open" aria-label="Open playlist">${p ? coverHTML(p, 'xs') : `<span class="pl-cover xs">${icon('music')}</span>`}</button>
      <div class="np-text"><strong>${esc(s.embed.title)}</strong><small>${esc(s.embed.kind === 'youtube' && location.protocol === 'file:' ? 'Opens in your browser' : p?.name && p.name !== s.embed.title ? p.name : s.controllable ? SOURCE[s.embed.kind.split(' ')[0]] || 'Playing in the player below' : 'Press play in the player')}</small></div>
      <div class="np-ctrl">${s.track ? `<button class="icon-btn sm" data-np="prev" aria-label="Previous">${icon('prev')}</button>` : ''}
        ${s.controllable ? `<button class="icon-btn np-play" data-np="toggle" aria-label="Play or pause">${icon(s.playing ? 'pause' : 'play')}</button>` : ''}
        ${s.track ? `<button class="icon-btn sm" data-np="next" aria-label="Next">${icon('next')}</button>` : ''}
        ${queueBtn(s)}
        <button class="icon-btn sm" data-np="close" aria-label="Close player">${icon('x')}</button></div>`;
  } else if (main.dataset.track !== s.track.id || main.dataset.mode !== mode || coverKey !== lastCover) {
    rebuilt = true;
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
        ${queueBtn(s)}
        <button class="icon-btn sm" data-np="close" aria-label="Stop">${icon('x')}</button>
      </div>`;
    main.dataset.track = s.track.id;
  }
  main.dataset.mode = mode;
  main.querySelector('[data-np="queue"]')?.classList.toggle('on', queueOpen);
  main.querySelector('[data-np="queue"]')?.setAttribute('aria-expanded', queueOpen);
  paintQueue(s);
  // the cover picture is put in again whenever the bar was rebuilt (a new song, play/pause), not only for a new playlist
  if (rebuilt) main.querySelectorAll('img').forEach((i) => { const u = prevSrc.get(imgKey(i)); if (u) i.src = u; });
  if (rebuilt || coverKey !== lastCover) { lastCover = coverKey; hydrateCovers(main); }
  if (mode !== 'embed') {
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

const SOURCE = { spotify: 'Spotify', youtube: 'YouTube', soundcloud: 'SoundCloud' };
const queueBtn = () => `<button class="icon-btn sm np-qbtn" data-np="queue" aria-label="Queue" title="Queue">${icon('list')}</button>`;

/* The queue: your own songs are listed here in play order (tap one to jump to it). A Spotify,
   YouTube or SoundCloud list lives inside that service's player, so "Queue" opens the player tall,
   which shows its track list. */
function paintQueue(s) {
  const box = bar.querySelector('.np-queue');
  // your own list (uploaded songs or pasted Spotify/YouTube songs) shows here; a whole Spotify list shows tall in its player
  const list = queueOpen && !!s.track && s.queue.length;
  const embOpen = queueOpen && !!s.embed && !list;
  ctl?.setTall(embOpen);
  bar.classList.toggle('q-open', queueOpen);
  box.hidden = !list && !embOpen;
  if (!list) {
    lastQueue = '';
    const src = s.embed && (SOURCE[s.embed.kind.split(' ')[0]] || 'the player');
    const single = s.embed?.kind.includes('compact');
    box.innerHTML = embOpen ? `<div class="q-head"><strong>Queue</strong><small>${single ? `A single ${src} song has no list` : s.embed.kind.startsWith('youtube') ? 'Tap the list button in the YouTube player to see and pick videos' : `The ${src} list is below: tap any song to play it`}</small></div>` : '';
    return;
  }
  const key = `${s.queue.map((t) => t.id).join()}|${s.pos}|${s.playing}|${s.repeat}`;
  if (key === lastQueue) return;
  lastQueue = key;
  const row = (t, i) => `<li class="${i === s.pos ? 'now' : ''}"><button data-np="jump" data-id="${esc(t.id)}">
      <span class="q-n">${i === s.pos ? (s.playing ? '<span class="eq"><i></i><i></i><i></i></span>' : icon('pause')) : i + 1}</span>
      <span class="q-t"><b>${esc(t.title)}</b>${t.artist ? `<small>${esc(t.artist)}</small>` : ''}</span></button></li>`;
  const after = s.queue.slice(s.pos + 1);
  const wrap = s.repeat === 'all' ? s.queue.slice(0, s.pos) : [];
  box.innerHTML = `
    <div class="q-head"><strong>Queue</strong><small>${s.queue.length} song${s.queue.length === 1 ? '' : 's'}${s.shuffle ? ' · shuffled' : ''}${s.repeat === 'one' ? ' · repeating this song' : ''}</small></div>
    <ol class="q-list">
      <li class="q-label">Now playing</li>${row(s.queue[s.pos], s.pos)}
      ${after.length ? `<li class="q-label">Up next</li>${after.map((t, j) => row(t, s.pos + 1 + j)).join('')}` : ''}
      ${wrap.length ? `<li class="q-label">${after.length ? 'Then from the top' : 'Up next · from the top'}</li>${wrap.map(row).join('')}` : ''}
      ${!after.length && !wrap.length && s.queue.length > 1 ? '<li class="q-label">Last song · repeat is off</li>' : ''}
    </ol>`;
  box.querySelector('.now')?.scrollIntoView?.({ block: 'nearest' });
}

function onClick(e) {
  const a = e.target.closest('[data-np]')?.dataset.np;
  if (!a) return;
  if (a === 'queue') { queueOpen = !queueOpen; lastQueue = ''; paint(player.state()); return; }
  if (a === 'jump') { player.jumpTo(e.target.closest('[data-id]').dataset.id); return; }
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
let pauseHinted = false;
function pauseHint() {
  if (pauseHinted) return;
  pauseHinted = true;
  toast('This player couldn’t be reached to pause it, so it keeps your place and keeps playing. Press pause inside the player if you like.', { title: 'Break time', timeout: 9000 });
}
// first focus session with no focus music chosen: say once where to choose it (if there's music to choose)
function hintOnce() {
  const s = getState();
  if (s.settings.focusMusicHinted || !s.playlists.some((p) => p.type === 'study')) return;
  update((x) => (x.settings.focusMusicHinted = true), { silent: true });
  toast('Pick a study playlist to start by itself with every focus session.', {
    title: 'Focus music is off', timeout: 9000,
    actions: [{ label: 'Choose', onClick: () => navigate('music') }],
  });
}

function initFocusMusic() {
  let was = null;
  onTick((t) => {
    const focusing = t.running && (t.mode === 'focus' || t.mode === 'sprint');
    if (was === null) { was = focusing; return; } // don't start anything on page load
    if (focusing === was) return;
    was = focusing;
    const fm = getState().settings.focusMusic || {};
    const p = byId('playlists', fm.plId);
    if (!p) { if (focusing) hintOnce(); return; }
    const now = player.state();
    if (focusing) {
      // already on this playlist (paused by a break): carry on where it stopped
      if (now.playlist?.id === p.id && (now.track || now.embed)) { if (!now.playing) player.resume(); }
      // otherwise start it where you left off last time (after closing the bar or reopening the app)
      else if (!now.playing || now.startedBy === 'focus') {
        const rp = player.resumePoint(p.id);
        player.playPlaylist(p.id, rp?.trackId || null, { by: 'focus', at: rp?.time || 0 });
      }
    } else if (fm.pauseOnBreak !== false && now.startedBy === 'focus' && now.playlist?.id === p.id) {
      if (!player.pause()) pauseHint(); // a Spotify/YouTube player we can't reach keeps playing (closing it would lose your place)
    }
  });
}
