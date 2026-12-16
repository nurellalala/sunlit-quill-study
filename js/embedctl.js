// Remote control for the docked Spotify / YouTube / SoundCloud players, using each service's own
// player script: so focus music and the now-playing bar can press play and pause for you.
// Needs the internet (the scripts come from the services). If a script can't load, the player is
// shown as a plain embed you control with its own buttons.
import { spotifyPlayer, playOnPlayer } from './spotify.js';
import { toast } from './ui.js';

const loaders = {};
function load(key, src, setup) {
  return (loaders[key] ||= new Promise((resolve, reject) => {
    let settled = false;
    setup?.((v) => { settled = true; resolve(v); });
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    const fail = () => { if (settled) return; settled = true; delete loaders[key]; reject(new Error('player script unavailable')); }; // try again next time
    s.onerror = fail;
    s.onload = () => setTimeout(fail, 5000); // loaded but never started (e.g. a Wi-Fi login page came back instead)
    document.head.append(s);
    setTimeout(fail, 9000);
  }));
}
const spotifyApi = () => load('sp', 'https://open.spotify.com/embed/iframe-api/v1', (res) => { window.onSpotifyIframeApiReady = res; });
const youtubeApi = () => load('yt', 'https://www.youtube.com/iframe_api', (res) => { window.onYouTubeIframeAPIReady = () => res(window.YT); });
const soundcloudApi = () => load('sc', 'https://w.soundcloud.com/player/api.js', (res) => { const t = setInterval(() => { if (window.SC?.Widget) { clearInterval(t); res(window.SC); } }, 100); });

export const HEIGHTS = { spotifyCompact: 80, spotifyTall: 352, youtube: 200, youtubeTall: 315, soundcloud: 120, soundcloudTall: 300 };

/** Put a player for `emb` ({ kind, src }) into `box`. Returns a controller:
 *  { play, pause, toggle, setTall(bool), destroy, controllable } and reports play/pause through onState(bool). */
export function mountEmbed(box, emb, { autoplay = false, tall = false, height = 0, onState = () => {}, onReady = () => {}, onEnded = () => {} } = {}) {
  const kind = emb.kind.split(' ')[0];
  const ctl = { controllable: false, kind, play() {}, pause() {}, toggle() {}, setTall() {}, destroy() { box.innerHTML = ''; } };
  const plain = () => {
    if (ctl.dead) return;
    box.innerHTML = `<iframe src="${emb.src}" class="${emb.kind}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="Player"></iframe>`;
    ctl.setTall = (t) => setHeight(box.querySelector('iframe'), kind, emb, t, height);
    ctl.setTall(tall);
    onReady(ctl);
  };
  const holder = document.createElement('div');
  box.innerHTML = '';
  box.append(holder);
  const dead = () => { ctl.dead = true; };
  const done = (fn) => (...a) => { if (!ctl.dead) fn(...a); };

  if (kind === 'spotify') {
    const m = /\/embed\/(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/.exec(emb.src);
    if (!m) { plain(); return ctl; }
    const iframeWay = () => spotifyApi().then(done((api) => {
      api.createController(holder, { uri: `spotify:${m[1]}:${m[2]}`, width: '100%', height: height || (tall ? HEIGHTS.spotifyTall : HEIGHTS.spotifyCompact) }, (c) => {
        let playNext = autoplay;           // play as soon as the (next) song is ready
        let seekOnPlay = +emb.startAt || 0; // carry on from this second after a page refresh
        let lastPos = 0, lastAt = 0, dur = 0, ended = false, pos = seekOnPlay * 1000, endTimer = 0;
        let want = `spotify:${m[1]}:${m[2]}`, wantAt = Date.now(), tries = []; // the song we asked for: updates about the old one are ignored
        // Spotify can drop the first "play" while a new song is still loading, so ask again until it really plays
        const keepTrying = () => { tries.forEach(clearTimeout); tries = [1200, 2600, 4500, 7000].map((t) => setTimeout(() => { if (playNext && !ctl.dead) c.play(); }, t)); };
        const finish = () => { clearTimeout(endTimer); if (ended) return; ended = true; lastPos = 0; lastAt = 0; onEnded(); };
        Object.assign(ctl, {
          controllable: true,
          play: () => c.resume ? c.resume() : c.play(),
          pause: () => { playNext = false; tries.forEach(clearTimeout); c.pause(); },
          toggle: () => c.togglePlay(),
          time: () => pos / 1000,
          // the next song in the same player: a hidden tab keeps the permission to play, a new player wouldn't
          load: (next, play = true) => {
            const n = /\/embed\/(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/.exec(next.src);
            if (!n) return false;
            clearTimeout(endTimer); lastPos = 0; lastAt = 0; dur = 0; ended = false; pos = 0; seekOnPlay = 0;
            playNext = play;
            want = `spotify:${n[1]}:${n[2]}`; wantAt = Date.now();
            c.loadUri(want);
            if (play) keepTrying(); else tries.forEach(clearTimeout);
            return true;
          },
          setTall: (t) => setHeight(box.querySelector('iframe'), kind, emb, t, height),
          destroy: () => { dead(); clearTimeout(endTimer); tries.forEach(clearTimeout); try { c.destroy(); } catch {} box.innerHTML = ''; },
        });
        c.addListener('ready', () => { if (playNext) { c.play(); keepTrying(); } onReady(ctl); });
        // A song that played to its end. Spotify only says "paused" at the end, and a hidden tab gets
        // fewer updates, so the position is projected forward from the last update's time.
        c.addListener('playback_update', (e) => {
          const { isPaused, position = 0, duration = 0, playingURI } = e.data || {};
          if (playingURI && want.startsWith('spotify:track:') && playingURI !== want && Date.now() - wantAt < 5000) return; // still the previous song: not news about this one
          if (playNext && !isPaused && (!position || position > Date.now() - wantAt + 3000)) return; // just starting, or the old song's last word
          if (duration) dur = duration;
          pos = position || pos;
          onState(!isPaused);
          if (!isPaused) {
            playNext = false; tries.forEach(clearTimeout);
            if (seekOnPlay) { const t = seekOnPlay; seekOnPlay = 0; if (t * 1000 < dur - 3000) c.seek(t); }
            lastPos = position; lastAt = Date.now(); ended = false;
            // In a hidden tab Spotify may not report the end until the tab is shown again, so the app keeps
            // its own clock: when the song should be over, the next one starts (a pause cancels it).
            clearTimeout(endTimer);
            if (dur > position) endTimer = setTimeout(finish, dur - position + 1200);
            return;
          }
          clearTimeout(endTimer);
          const projected = lastAt ? lastPos + (Date.now() - lastAt) : 0;
          if (!ended && dur > 0 && lastAt && (projected >= dur - 3000 || (position === 0 && lastPos >= dur - 15000))) {
            finish();
          }
        });
      });
    })).catch(plain);
    if (emb.sdk && m[1] === 'track') {
      mountSdk(box, ctl, m[2], emb, { autoplay, onState, onReady, onEnded }).catch((e) => {
        if (ctl.dead) return;
        if (e.message) toast(e.message, { kind: 'info', timeout: 7000 });
        dispatchEvent(new Event('nook:spotify-player'));
        iframeWay();
      });
    } else iframeWay();
    return ctl;
  }

  if (kind === 'youtube') {
    const u = new URL(emb.src);
    const vid = u.pathname.split('/')[2];
    const list = u.searchParams.get('list');
    youtubeApi().then(done((YT) => {
      const p = new YT.Player(holder, {
        width: '100%', height: height || (tall ? HEIGHTS.youtubeTall : HEIGHTS.youtube), host: 'https://www.youtube-nocookie.com',
        ...(vid && vid !== 'videoseries' ? { videoId: vid } : {}),
        playerVars: { playsinline: 1, ...(emb.startAt ? { start: Math.floor(emb.startAt) } : {}), ...(list ? { listType: 'playlist', list } : {}) },
        events: {
          onReady: () => { if (autoplay) p.playVideo(); onReady(ctl); },
          onStateChange: (e) => { onState(e.data === 1); if (e.data === 0) onEnded(); },
        },
      });
      Object.assign(ctl, {
        controllable: true,
        play: () => p.playVideo?.(),
        pause: () => p.pauseVideo?.(),
        toggle: () => (p.getPlayerState?.() === 1 ? p.pauseVideo() : p.playVideo()),
        time: () => p.getCurrentTime?.() || 0,
        load: (next, play = true) => {
          const v = new URL(next.src).pathname.split('/')[2];
          if (!v || v === 'videoseries' || !p.loadVideoById) return false;
          if (play) p.loadVideoById(v); else p.cueVideoById(v);
          return true;
        },
        setTall: (t) => setHeight(box.querySelector('iframe'), kind, emb, t, height),
        destroy: () => { dead(); try { p.destroy(); } catch {} box.innerHTML = ''; },
      });
    })).catch(plain);
    return ctl;
  }

  if (kind === 'soundcloud') {
    box.innerHTML = `<iframe src="${emb.src}" class="${emb.kind}" allow="autoplay" title="Player"></iframe>`;
    const frame = box.querySelector('iframe');
    setHeight(frame, kind, emb, tall, height);
    soundcloudApi().then(done((SC) => {
      const w = SC.Widget(frame);
      w.bind(SC.Widget.Events.READY, () => { if (autoplay) w.play(); onReady(ctl); });
      w.bind(SC.Widget.Events.PLAY, () => onState(true));
      w.bind(SC.Widget.Events.PAUSE, () => onState(false));
      w.bind(SC.Widget.Events.FINISH, () => { onState(false); onEnded(); });
      Object.assign(ctl, { controllable: true, play: () => w.play(), pause: () => w.pause(), toggle: () => w.toggle(), setTall: (t) => setHeight(frame, kind, emb, t, height), destroy: () => { dead(); box.innerHTML = ''; } });
    })).catch(() => onReady(ctl));
    ctl.setTall = (t) => setHeight(frame, kind, emb, t, height);
    return ctl;
  }
  plain();
  return ctl;
}

/* Spotify songs through the app's own Spotify player (Premium): the sound comes from this page itself,
   so the browser keeps it going in a background tab and the next song starts on time. */
async function mountSdk(box, ctl, trackId, emb, { autoplay, onState, onReady, onEnded }) {
  const { player, deviceId } = await spotifyPlayer();
  if (ctl.dead) return;
  let cur = trackId, started = false, ended = false, pos = (+emb.startAt || 0) * 1000, dur = 0, lastPos = 0, endTimer = 0, at = 0, playing = false;
  const finish = () => { clearTimeout(endTimer); if (ended || ctl.dead) return; ended = true; onEnded(); };
  const start = async (id, ms) => { if (id !== cur) dur = 0; cur = id; ended = false; started = true; lastPos = 0; playAt = 0; pos = ms; at = Date.now(); await playOnPlayer(deviceId, id, ms); };
  let playAt = 0; // when the last "playing" report came: Spotify reports changes only, not progress
  const onChange = (st) => {
    if (!st || ctl.dead) return;
    const id = st.track_window?.current_track?.id;
    if (id && id !== cur && !st.track_window?.current_track?.linked_from?.id) return; // another song (e.g. Spotify's autoplay after ours ended): our clock handles it
    pos = st.position; dur = st.duration || dur; at = Date.now(); playing = !st.paused;
    onState(!st.paused);
    if (!st.paused) {
      lastPos = pos; playAt = Date.now();
      clearTimeout(endTimer);
      if (dur > pos) endTimer = setTimeout(finish, dur - pos + 1500); // the song should be over by then
      return;
    }
    // paused: at the end of the song (Spotify jumps back to 0), or you pressed pause
    const projected = playAt ? lastPos + (Date.now() - playAt) : 0;
    if (started && dur && (pos >= dur - 1500 || (pos === 0 && projected >= dur - 5000))) { finish(); return; }
    clearTimeout(endTimer);
  };
  player.addListener('player_state_changed', onChange);
  Object.assign(ctl, {
    controllable: true,
    sdk: true,
    play: () => (started ? player.resume() : start(cur, pos).catch((e) => toast(e.message, { kind: 'error' }))),
    pause: () => player.pause(),
    toggle: () => (started ? player.togglePlay() : ctl.play()),
    time: () => Math.min(dur || Infinity, pos + (playing ? Date.now() - at : 0)) / 1000,
    duration: () => dur / 1000,
    seek: (frac) => {
      if (!dur) return;
      const ms = Math.floor(frac * dur);
      if (!started) { pos = ms; return start(cur, ms).catch((e) => toast(e.message, { kind: 'error' })); }
      pos = ms; at = Date.now(); lastPos = ms;
      player.seek(ms);
    },
    load: (next, play = true) => {
      const n = /\/embed\/track\/([A-Za-z0-9]+)/.exec(next.src);
      if (!n) return false;
      clearTimeout(endTimer);
      if (play) start(n[1], 0).catch((e) => toast(e.message, { kind: 'error' }));
      else { cur = n[1]; started = false; pos = 0; dur = 0; player.pause(); }
      return true;
    },
    setTall() {},
    destroy: () => { ctl.dead = true; clearTimeout(endTimer); player.removeListener('player_state_changed', onChange); player.pause().catch(() => {}); box.innerHTML = ''; },
  });
  if (autoplay) await start(cur, pos); // pos: where focus music or a refresh left off
  onReady(ctl);
}

function setHeight(frame, kind, emb, tall, fixed = 0) {
  if (!frame) return;
  if (fixed) { frame.style.height = `${fixed}px`; frame.setAttribute('height', fixed); return; }
  const compactOnly = emb.kind.includes('compact'); // a single Spotify song has no list to show
  const h = kind === 'spotify' ? (tall && !compactOnly ? HEIGHTS.spotifyTall : HEIGHTS.spotifyCompact)
    : kind === 'youtube' ? (tall ? HEIGHTS.youtubeTall : HEIGHTS.youtube)
    : tall ? HEIGHTS.soundcloudTall : HEIGHTS.soundcloud;
  frame.style.height = `${h}px`;
  frame.setAttribute('height', h);
}
