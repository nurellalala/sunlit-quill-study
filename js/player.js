// One music player for the whole app: a queue built from a playlist, with play all, shuffle and
// repeat. Uploaded songs and .mp3 links play here; a Spotify / YouTube / SoundCloud link plays in a
// small docked player instead, which stays open while you move between sections.
// The now-playing bar (js/nowplaying.js) and the Pomodoro hook (focus music) use this module.
import { getState, update, byId } from './store.js';
import { blobURL } from './db.js';
import { toEmbed } from './embed.js';
import { toast } from './ui.js';
import { usePlayer } from './spotify.js';

const audio = new Audio();
audio.preload = 'auto';
const listeners = new Set();
export const onPlayer = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
let keep = null, lastPlayingAt = 0; // the background hum (see keepAwake)
const emit = () => { listeners.forEach((fn) => fn(state())); mediaSession(); saveNow(); keepAwake(); };

const st = { plId: null, order: [], pos: 0, playing: false, embed: null, startedBy: '' };
let ctl = null; // remote control for the docked Spotify/YouTube/SoundCloud player (js/embedctl.js)
/* Where you were in each playlist (song and second), kept across breaks, closing the bar and reopening
   the app, so focus music carries on instead of starting again from song 1. */
const SPOT_KEY = 'sunlit-quill-study:resume';
const spots = () => { try { return JSON.parse(localStorage.getItem(SPOT_KEY)) || {}; } catch { return {}; } };
function saveSpot() {
  const id = st.order[st.pos];
  if (!st.plId || !id) return; // a song of your list (uploaded, or a Spotify/YouTube song); not a whole linked playlist
  const all = spots();
  all[st.plId] = { trackId: id, time: Math.floor(st.embed ? ctl?.time?.() || 0 : audio.currentTime || 0) };
  try { localStorage.setItem(SPOT_KEY, JSON.stringify(all)); } catch {}
}
/** The song and second to carry on from in a playlist, if it still exists. */
export function resumePoint(plId) {
  const s = spots()[plId];
  const p = byId('playlists', plId);
  return s && p?.tracks.some((t) => t.id === s.trackId && isPlayable(t)) ? s : null;
}
/* What's playing right now (list, song, second), so a page refresh comes back to the same song, paused. */
const NOW_KEY = 'sunlit-quill-study:now-playing';
function saveNow() {
  if (restoring) return;
  try {
    if (!st.plId && !st.embed) { localStorage.removeItem(NOW_KEY); return; }
    const time = st.embed ? ctl?.time?.() || st.embed.startAt || 0 : audio.currentTime || seekTo || 0;
    const { autoplay, n, startAt, sdk, ...embed } = st.embed || {};
    localStorage.setItem(NOW_KEY, JSON.stringify({ plId: st.plId, order: st.order, pos: st.pos, startedBy: st.startedBy, embed: st.embed ? embed : null, time: Math.floor(time) }));
  } catch { /* storage full or blocked */ }
}
let restoring = false;
/** At start-up: put back the song that was playing before the refresh, ready to press play. */
export async function restoreNow() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(NOW_KEY)); } catch { return; }
  if (!saved || st.plId || st.embed) return;
  const p = byId('playlists', saved.plId);
  if (saved.plId && !p) return;
  restoring = true;
  try {
    if (saved.order?.length && p) {
      const ids = new Set(p.tracks.filter(isPlayable).map((t) => t.id));
      const cur = saved.order[saved.pos];
      if (!ids.has(cur)) return;
      st.plId = p.id;
      st.order = saved.order.filter((id) => ids.has(id)).concat([...ids].filter((id) => !saved.order.includes(id)));
      st.pos = Math.max(0, st.order.indexOf(cur));
      st.startedBy = saved.startedBy || 'user';
      const track = p.tracks.find((t) => t.id === cur);
      if (track.hasAudio || isAudioUrl(track.url)) {
        seekTo = 0; // reopening the app: the same song, from its first second
        await loadCurrent(false);
      } else {
        const emb = toEmbed(track.url);
        if (!emb) return;
        st.embed = { ...emb, url: track.url, title: track.title, plId: p.id, autoplay: false, startAt: 0, n: Date.now(), ...(emb.kind.startsWith('spotify') && usePlayer() ? { sdk: true } : {}) };
      }
    } else if (saved.embed) {
      Object.assign(st, { plId: saved.plId, order: [], pos: 0, embed: { ...saved.embed, autoplay: false, startAt: 0, n: Date.now() } });
    }
    st.playing = false;
  } finally {
    restoring = false;
    emit();
  }
}
setInterval(() => { if (st.playing) { saveNow(); if (st.embed) saveSpot(); } }, 5000);
window.addEventListener('pagehide', () => saveNow());

let seekTo = 0;
const isAudioUrl = (u) => /\.(mp3|ogg|wav|m4a|flac|aac|opus|webm)(\?|$)/i.test(u || '');
export const isPlayable = (t) => !!(t && (t.hasAudio || t.url));

const prefs = () => getState().settings.player || { shuffle: false, repeat: 'all' };

export function state() {
  const p = byId('playlists', st.plId);
  const track = p?.tracks.find((t) => t.id === st.order[st.pos]) || null;
  const sdk = !!(st.embed && ctl?.sdk); // a Spotify song on the full player: shown like your own songs, with a progress bar
  return { playlist: p || null, track, playing: st.playing, embed: st.embed, sdk, shuffle: prefs().shuffle, repeat: prefs().repeat,
    time: sdk ? ctl.time() : audio.currentTime || 0, duration: sdk ? ctl.duration() : Number.isFinite(audio.duration) ? audio.duration : 0, startedBy: st.startedBy,
    queue: p ? st.order.map((id) => p.tracks.find((t) => t.id === id)).filter(Boolean) : [], pos: st.pos,
    controllable: !!(st.embed && ctl?.controllable),
    hasNext: st.order.length > 1 || prefs().repeat !== 'off' };
}

function buildOrder(p, firstId) {
  let ids = p.tracks.filter(isPlayable).map((t) => t.id);
  if (prefs().shuffle) {
    ids = ids.sort(() => Math.random() - 0.5);
    if (firstId) ids = [firstId, ...ids.filter((x) => x !== firstId)];
  }
  return ids;
}

/** Play a playlist from the start, or from one track. Playlists that are only a Spotify/YouTube
 *  link (no tracks) open that link in the docked player. */
export async function playPlaylist(plId, trackId = null, { by = 'user', at = 0 } = {}) {
  const p = byId('playlists', plId);
  if (!p) return;
  st.startedBy = by;
  const order = buildOrder(p, trackId);
  if (!order.length) return playLink(plId);
  st.plId = p.id;
  st.order = order;
  st.pos = trackId ? Math.max(0, order.indexOf(trackId)) : 0;
  seekTo = trackId ? at : 0;
  await loadCurrent(true);
}

/** Play the playlist's own Spotify / YouTube / SoundCloud link in the docked player. */
export function playLink(plId) {
  const p = byId('playlists', plId);
  const emb = toEmbed(p?.embedUrl);
  if (!emb) { toast('Add a song or a Spotify / YouTube link to play this playlist.', { kind: 'info' }); return; }
  stopAudio();
  ctl = null;
  Object.assign(st, { plId: p.id, order: [], pos: 0, playing: false, embed: { ...emb, url: p.embedUrl, title: p.name, plId: p.id, autoplay: true, n: Date.now() } });
  emit();
}

async function loadCurrent(autoplay) {
  const { track, playlist } = state();
  if (!track) return stop();
  if (track.hasAudio || isAudioUrl(track.url)) {
    st.embed = null;
    audio.src = track.hasAudio ? await blobURL(`track:${track.id}`) : track.url;
    if (seekTo) { const t = seekTo; seekTo = 0; audio.addEventListener('loadedmetadata', () => { if (t < audio.duration - 1) audio.currentTime = t; }, { once: true }); }
    if (autoplay) {
      try { await audio.play(); st.playing = true; } catch { st.playing = false; toast('This song could not be played.', { kind: 'error' }); }
    }
    return emit();
  }
  // a link: embed it if we can, otherwise open it in a new tab
  stopAudio();
  const emb = toEmbed(track.url);
  const startAt = seekTo; seekTo = 0;
  if (emb) { ctl = null; st.embed = { ...emb, url: track.url, title: track.title, plId: playlist.id, autoplay: true, startAt, n: Date.now(), ...(emb.kind.startsWith('spotify') && usePlayer() ? { sdk: true } : {}) }; st.playing = false; }
  else { window.open(track.url, '_blank', 'noopener'); st.playing = false; }
  emit();
}

function stopAudio() { audio.pause(); audio.removeAttribute('src'); audio.load(); }

/* the now-playing bar hands over the docked player's remote control, and reports its play/pause */
let pendingPlay = false;
export function setEmbedControl(c) { ctl = c; if (pendingPlay && c?.controllable) { pendingPlay = false; c.play(); } emit(); }
export function embedState(playing) { if (playing) lastPlayingAt = Date.now(); if (st.embed && st.playing !== playing) { st.playing = playing; emit(); } }

/* Keeping the next song coming while the app is in the background. A Spotify / YouTube song plays inside
   that service's player, so to the browser this page itself looks silent, and once the app is behind
   another one the browser slows its timers so much that the next song waits until you come back.
   While such a list plays (and for a short while after a song ends), the page plays a 20 Hz hum far
   below hearing (-40 dB), which keeps it counted as playing and its timers on time. */
function hum() {
  const rate = 8000, n = rate; // one second, a whole number of 20 Hz waves, so the loop is seamless
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 20 * i) / rate) * 330), true);
  const a = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
  a.loop = true; a.preload = 'auto';
  return a;
}
function keepAwake() {
  const want = !!(st.embed && st.order.length && (st.playing || Date.now() - lastPlayingAt < 45000));
  if (want) { keep ||= hum(); if (keep.paused) keep.play().catch(() => {}); }
  else if (keep && !keep.paused) keep.pause();
}
setInterval(keepAwake, 3000);
export const _keepAwakeOn = () => !!keep && !keep.paused; // for tests

/** Jump to a song in the queue. */
export function jumpTo(trackId) {
  const i = st.order.indexOf(trackId);
  if (i < 0) return;
  st.pos = i;
  loadCurrent(true);
}

// a song is chosen but nothing is loaded to play it (its player was closed): load it again
const unloaded = () => st.plId && !st.embed && !audio.getAttribute('src') && state().track;
export function toggle() {
  if (st.embed) { if (ctl?.controllable) ctl.toggle(); else pendingPlay = !pendingPlay; return; }
  if (!st.plId) return;
  if (unloaded()) { loadCurrent(true); return; }
  if (audio.paused) audio.play().then(() => { st.playing = true; emit(); }).catch(() => {});
  else { audio.pause(); st.playing = false; emit(); }
}
export function pause() {
  if (st.embed) { saveSpot(); if (ctl?.controllable) { ctl.pause(); return true; } return false; } // no remote control: it can only be paused inside the player
  saveSpot();
  if (!audio.paused) { audio.pause(); st.playing = false; emit(); }
  return true;
}
export function resume() {
  if (st.embed) {
    if (ctl?.controllable) ctl.play();
    else pendingPlay = true; // the player is still starting (e.g. just after a refresh): play once it's ready
    return;
  }
  if (unloaded()) { loadCurrent(true); return; }
  if (st.plId && audio.paused && audio.src) audio.play().then(() => { st.playing = true; emit(); }).catch(() => {});
}

export function next(auto = false) {
  if (!st.order.length) return;
  const rep = prefs().repeat;
  if (auto && rep === 'one') { if (st.embed) loadCurrent(true); else { audio.currentTime = 0; audio.play(); } return; }
  if (st.pos < st.order.length - 1) st.pos++;
  else if (rep === 'all' || !auto) st.pos = 0;
  else { st.playing = false; return emit(); }
  loadCurrent(true);
}
export function prev() {
  if (!st.order.length) return;
  if (st.embed && ctl?.sdk && ctl.time() > 4) { ctl.seek(0); return; }
  if (!st.embed && audio.currentTime > 4) { audio.currentTime = 0; return; }
  st.pos = (st.pos - 1 + st.order.length) % st.order.length;
  loadCurrent(true);
}
export function seek(frac) {
  if (st.embed) { ctl?.seek?.(frac); return emit(); }
  if (audio.duration) audio.currentTime = frac * audio.duration;
}
// the full Spotify player has no time events of its own: refresh the progress bar while it plays
setInterval(() => { if (st.playing && st.embed && ctl?.sdk) listeners.forEach((fn) => fn(state())); }, 500);

export function setShuffle(on) {
  update((s) => (s.settings.player = { ...prefs(), shuffle: on }), { silent: true });
  const p = byId('playlists', st.plId);
  if (p && st.order.length) { const cur = st.order[st.pos]; st.order = buildOrder(p, cur); st.pos = Math.max(0, st.order.indexOf(cur)); }
  emit();
}
export function cycleRepeat() {
  const order = ['all', 'one', 'off'];
  const r = order[(order.indexOf(prefs().repeat) + 1) % order.length];
  update((s) => (s.settings.player = { ...prefs(), repeat: r }), { silent: true });
  emit();
}

export function closeEmbed() {
  // the docked player was playing a song from your list: closing it stops the list (and remembers the
  // spot, so Resume carries on). A link opened on its own over an uploaded-song list just goes away.
  const t = state().track;
  if (t && !(t.hasAudio || isAudioUrl(t.url))) return stop();
  ctl = null;
  st.embed = null;
  if (!st.order.length) { st.plId = null; }
  st.playing = !audio.paused;
  emit();
}
export function stop() {
  saveSpot();
  pendingPlay = false;
  stopAudio();
  ctl = null;
  Object.assign(st, { plId: null, order: [], pos: 0, playing: false, embed: null, startedBy: '' });
  emit();
}

/** Keep the queue in step after a playlist is edited (tracks removed or reordered). */
export function playlistChanged(plId) {
  if (st.plId !== plId) return;
  const p = byId('playlists', plId);
  if (!p) return stop();
  const cur = st.order[st.pos];
  const ids = new Set(p.tracks.filter(isPlayable).map((t) => t.id));
  if (cur && !ids.has(cur)) return stop();
  st.order = prefs().shuffle ? st.order.filter((id) => ids.has(id)).concat([...ids].filter((id) => !st.order.includes(id))) : [...ids];
  st.pos = Math.max(0, st.order.indexOf(cur));
  emit();
}

audio.addEventListener('ended', () => next(true));
audio.addEventListener('pause', () => { if (st.playing && !st.embed) { st.playing = false; emit(); } });
audio.addEventListener('play', () => { if (!st.playing) { st.playing = true; emit(); } });
let lastT = 0;
let lastSave = 0;
audio.addEventListener('timeupdate', () => {
  if (Math.abs(audio.currentTime - lastT) >= 0.5) { lastT = audio.currentTime; listeners.forEach((fn) => fn(state())); }
  if (Date.now() - lastSave > 5000) { lastSave = Date.now(); saveSpot(); }
});
window.addEventListener('pagehide', () => saveSpot());

/* lock-screen / headphone controls on phones and computers */
function mediaSession() {
  if (!('mediaSession' in navigator)) return;
  const { track, playlist } = state();
  if (!track || st.embed) { navigator.mediaSession.metadata = null; return; }
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist || '', album: playlist?.name || 'nurel’s nook' });
    navigator.mediaSession.playbackState = st.playing ? 'playing' : 'paused';
    navigator.mediaSession.setActionHandler('play', resume);
    navigator.mediaSession.setActionHandler('pause', pause);
    navigator.mediaSession.setActionHandler('nexttrack', () => next());
    navigator.mediaSession.setActionHandler('previoustrack', prev);
  } catch { /* older browsers */ }
}
