// Remote control for the docked Spotify / YouTube / SoundCloud players, using each service's own
// player script: so focus music and the now-playing bar can press play and pause for you.
// Needs the internet (the scripts come from the services). If a script can't load, the player is
// shown as a plain embed you control with its own buttons.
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
    spotifyApi().then(done((api) => {
      api.createController(holder, { uri: `spotify:${m[1]}:${m[2]}`, width: '100%', height: height || (tall ? HEIGHTS.spotifyTall : HEIGHTS.spotifyCompact) }, (c) => {
        Object.assign(ctl, {
          controllable: true,
          play: () => c.resume ? c.resume() : c.play(),
          pause: () => c.pause(),
          toggle: () => c.togglePlay(),
          setTall: (t) => setHeight(box.querySelector('iframe'), kind, emb, t, height),
          destroy: () => { dead(); try { c.destroy(); } catch {} box.innerHTML = ''; },
        });
        c.addListener('ready', () => { if (autoplay) c.play(); onReady(ctl); });
        // a song that played to its end (Spotify only says "paused" at the end, so watch the position)
        let lastPos = 0, ended = false;
        c.addListener('playback_update', (e) => {
          const { isPaused, position = 0, duration = 0 } = e.data || {};
          onState(!isPaused);
          if (!isPaused) { lastPos = position; ended = false; }
          else if (!ended && duration > 0 && lastPos >= duration - 2500) { ended = true; lastPos = 0; onEnded(); }
        });
      });
    })).catch(plain);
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
        playerVars: { playsinline: 1, ...(list ? { listType: 'playlist', list } : {}) },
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
