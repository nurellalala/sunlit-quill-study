// Pop-out Pomodoro: a small window with the timer that stays on top of other apps (Chrome/Edge on a
// computer, using Document Picture-in-Picture). Elsewhere it opens as a small separate window.
// It's the same timer: start it in either place and both follow.
import { esc } from './util.js';
import { icon } from './icons.js';
import { toast } from './ui.js';
import * as timer from './timer.js';
import * as player from './player.js';

let win = null;
let offTick = null, offPlayer = null;

export const popoutOpen = () => !!(win && !win.closed);
export const canPopout = () => 'documentPictureInPicture' in window || matchMedia('(pointer: fine)').matches;

export async function togglePopout() {
  if (popoutOpen()) { win.close(); return; }
  win = null;
  if ('documentPictureInPicture' in window) {
    try { win = await window.documentPictureInPicture.requestWindow({ width: 280, height: 340 }); } catch { win = null; }
  }
  if (!win) {
    // no always-on-top window here: a small separate window instead
    win = window.open('', 'nook-timer', 'popup,width=300,height=380');
    if (!win) { toast('Your browser blocked the pop-out window. Allow pop-ups for this page and try again.', { kind: 'error' }); return; }
    win.document.title = 'nurel’s nook timer';
    win.document.body.innerHTML = '';
    win.document.head.innerHTML = '<meta name="viewport" content="width=device-width">';
  }
  build(win);
}

// copy the app's styles (fonts and colours) into the little window
function copyStyles(doc) {
  for (const sheet of document.styleSheets) {
    try {
      if (sheet.href) {
        const l = doc.createElement('link');
        l.rel = 'stylesheet';
        l.href = sheet.href;
        doc.head.append(l);
      } else {
        const css = [...sheet.cssRules].map((r) => r.cssText).join('\n')
          // the new window has no address of its own, so make file links absolute
          .replace(/url\((['"]?)(?!data:|https?:|blob:)([^'")]+)\1\)/g, (m, q, u) => `url("${new URL(u, location.href).href}")`);
        const st = doc.createElement('style');
        st.textContent = css;
        doc.head.append(st);
      }
    } catch { /* a sheet we can't read */ }
  }
}

function build(w) {
  const doc = w.document;
  copyStyles(doc);
  doc.documentElement.dataset.mode = document.documentElement.dataset.mode || '';
  doc.documentElement.style.cssText = document.documentElement.style.cssText; // theme colours from the picture
  doc.body.className = 'pop-body';
  doc.body.innerHTML = `
    <main class="pop">
      <div class="pop-modes">${[['focus', 'Focus'], ['short', 'Short'], ['long', 'Long']].map(([k, l]) => `<button data-p="mode" data-mode="${k}">${l}</button>`).join('')}</div>
      <div class="pop-face">
        <svg viewBox="0 0 120 120" class="pop-ring" aria-hidden="true"><circle cx="60" cy="60" r="54" class="pr-bg"/><circle cx="60" cy="60" r="54" class="pr-fg" pathLength="100"/></svg>
        <div class="pop-time" role="timer" aria-live="off">25:00</div>
        <div class="pop-label">Focus</div>
      </div>
      <div class="pop-ctrl">
        <button class="pop-btn" data-p="reset" title="Reset" aria-label="Reset">${icon('reset')}</button>
        <button class="pop-btn pop-play" data-p="toggle" title="Start / pause (Space)" aria-label="Start or pause"></button>
        <button class="pop-btn" data-p="skip" title="Skip to the next interval" aria-label="Skip">${icon('skip')}</button>
      </div>
      <div class="pop-sessions"></div>
      <div class="pop-music" hidden><button class="pop-btn sm" data-p="music" aria-label="Play or pause music"></button><span></span></div>
    </main>`;
  doc.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    const a = b.dataset.p;
    if (a === 'toggle') timer.toggle();
    if (a === 'reset') timer.reset();
    if (a === 'skip') timer.skip();
    if (a === 'mode') timer.setMode(b.dataset.mode);
    if (a === 'music') player.toggle();
  });
  doc.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); timer.toggle(); } });

  let lastRun = null;
  const paint = (st) => {
    if (w.closed) return;
    const q = (s) => doc.querySelector(s);
    q('.pop-time').textContent = st.text;
    q('.pop-label').textContent = st.label;
    q('.pr-fg').style.strokeDasharray = `${Math.max(0, Math.min(100, st.progress * 100))} 100`;
    doc.body.dataset.mode = st.mode;
    doc.body.classList.toggle('running', st.running);
    if (lastRun !== st.running) { lastRun = st.running; q('.pop-play').innerHTML = icon(st.running ? 'pause' : 'play'); }
    doc.querySelectorAll('[data-p=mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === st.mode));
    const inCycle = st.sessions % st.longEvery;
    const dots = Array.from({ length: st.longEvery }, (_, i) => `<i class="${i < inCycle ? 'done' : ''}"></i>`).join('');
    const html = `${dots}<span>${st.goal ? `${st.today} / ${st.goal} today${st.today >= st.goal ? ' ✦' : ''}` : `${st.today} today`}</span>`;
    if (q('.pop-sessions').innerHTML !== html) q('.pop-sessions').innerHTML = html;
    doc.title = `${st.text} · ${st.label}`;
  };
  const paintMusic = (s) => {
    if (w.closed) return;
    const box = doc.querySelector('.pop-music');
    const name = s.track?.title || s.embed?.title || '';
    box.hidden = !name;
    if (!name) return;
    box.querySelector('span').textContent = name;
    const btn = box.querySelector('button');
    btn.hidden = !!s.embed && !s.controllable;
    btn.innerHTML = icon(s.playing ? 'pause' : 'play');
  };
  offTick = timer.onTick(paint);
  offPlayer = player.onPlayer(paintMusic);
  paintMusic(player.state());
  const done = () => { offTick?.(); offPlayer?.(); offTick = offPlayer = null; win = null; document.dispatchEvent(new CustomEvent('popout-change')); };
  w.addEventListener('pagehide', done, { once: true });
  w.addEventListener('unload', done, { once: true });
  document.dispatchEvent(new CustomEvent('popout-change'));
}

export const popoutLabel = () => esc(popoutOpen() ? 'Close pop-out' : 'Pop out');
