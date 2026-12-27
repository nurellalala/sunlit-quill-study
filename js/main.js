// App entry: mounts the scene, HUD, views, timer and reminders; handles routing & shortcuts.
import { $ } from './util.js';
import { getState, update, subscribe } from './store.js';
import { applyTheme } from './theme.js';
import { activeTheme, ensureTheme } from './background.js';
import { initScene } from './scene.js';
import { initHud, actions, setPov, drawerOpen, closeDrawer } from './hud.js';
import { initScratchpad, toggleScratchpad } from './scratchpad.js';
import { initTimer, toggle as toggleTimer } from './timer.js';
import { initReminders } from './reminders.js';
import { initAutoBackup, initAutoSync } from './google.js';
import { initLiveSync } from './livesync.js';
import { mountStudio, render as renderStudio } from './studio.js';
import { mountMusic, render as renderMusic, runSpotify } from './music.js';
import { handleSpotifyReturn } from './spotify.js';
import { initNowPlaying } from './nowplaying.js';
import { mountCalendar, render as renderCalendar } from './calendar.js';
import { mountCourses, render as renderCourses } from './courses.js';
import { mountVault, render as renderVault } from './vault.js';
import { current, onRoute, navigate, VIEWS } from './router.js';
import { hasOpenModal, closeTopModal, toast } from './ui.js';
import { state as playerState } from './player.js';
import { isTyping } from './util.js';

// Automatic theme from the background picture (applied first to avoid a colour flash).
let lastTheme;
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
darkQuery.addEventListener?.('change', () => syncTheme());
function syncTheme() {
  const st = getState().settings;
  const mode = st.mode === 'light' || st.mode === 'dark' ? st.mode : darkQuery.matches ? 'dark' : 'light';
  document.documentElement.dataset.mode = mode;
  const size = Math.min(150, Math.max(80, +st.textSize || 100));
  document.documentElement.style.fontSize = size === 100 ? '' : `${size}%`;
  document.documentElement.style.setProperty('--text-scale', size / 100);
  const t = activeTheme();
  const key = JSON.stringify(t) + st.themeStrength + mode + (st.buttonColor || '');
  if (key !== lastTheme) { lastTheme = key; applyTheme(t, st.themeStrength, mode, st.buttonColor || null); }
  ensureTheme();
}
syncTheme();
subscribe(syncTheme);

initScratchpad($('#scratchpad'));
initScene($('#scene'));
initHud($('#hud'));
mountStudio($('#view-studio'));
mountMusic($('#view-music'));
mountCalendar($('#view-calendar'));
mountCourses($('#view-courses'));
mountVault($('#view-vault'));
initTimer();
initNowPlaying();
initReminders();
initAutoBackup();
initLiveSync();
initAutoSync();
handleSpotifyReturn().then((job) => job && runSpotify(job)).catch((e) => console.warn('Spotify sign-in', e));

const renderers = { studio: renderStudio, music: renderMusic, courses: renderCourses, calendar: renderCalendar, vault: renderVault };

function show({ view }) {
  document.body.dataset.view = view;
  document.querySelectorAll('.view').forEach((v) => {
    const on = v.dataset.view === view;
    v.classList.toggle('active', on);
    v.setAttribute('aria-hidden', String(!on));
    v.inert = !on;
  });
  renderers[view]?.();
  if (view !== 'desk') $(`#view-${view}`).scrollTop = 0;
}
onRoute(show);
show(current());

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (hasOpenModal()) return closeTopModal();
    if (drawerOpen()) return closeDrawer();
    if (current().view !== 'desk') return navigate('desk');
    return;
  }
  if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || hasOpenModal()) return;
  const k = e.key.toLowerCase();
  if (k === ' ' && current().view === 'desk') { e.preventDefault(); toggleTimer(); }
  else if (k === 'n') { e.preventDefault(); toggleScratchpad(); }
  else if (k === 'p') setPov(!getState().settings.cleanDesk);
  else if (k === 'l') actions.lamp();
  else if (k === 't') actions.timer();
  else if (/^[1-6]$/.test(k)) navigate(VIEWS[+k - 1]);
});

// Clicking the dimmed scene behind an open view returns to the desk.
$('#views').addEventListener('click', (e) => { if (e.target.id === 'views') navigate('desk'); });

// Ask the browser to keep IndexedDB files (best-effort, silent).
navigator.storage?.persisted?.().then((p) => { if (!p) navigator.storage.persist?.(); });

// Offline support once the app is built and served from a web address (not from a saved file).
const servable = location.protocol === 'https:' || (location.hostname === 'localhost' && import.meta.env?.PROD);
if ('serviceWorker' in navigator && servable) {
  // A new version takes over as soon as it's published: check on opening, when you come back to the
  // app, and every 30 minutes; when it takes over, reload once into it.
  const hadWorker = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker || reloading) return;
    const go = () => { if (reloading) return; reloading = true; location.reload(); };
    // wait while you're typing or music is playing (a reload would stop it); the timer carries on by itself
    const busy = () => document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]') || playerState().playing;
    if (!busy()) return go();
    toast('A new version of the app is ready. It opens when the music stops, or now:', { title: 'Update ready', timeout: 20000, actions: [{ label: 'Update now', onClick: go }] });
    const t = setInterval(() => { if (!busy()) { clearInterval(t); go(); } }, 2000);
  });
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(() => {}));
}
