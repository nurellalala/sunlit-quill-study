// Pop-out Pomodoro: a small window with the timer that stays on top of other apps (Chrome/Edge on a
// computer, using Document Picture-in-Picture). Elsewhere it opens as a small separate window.
// It's the same timer: start it in either place and both follow.
// Below the timer, "Today" shows study time by subject, today's classes, tasks due (tick them off)
// and what's coming up; fold it away with the arrow for just the timer.
import { esc, todayStr, countdown, fmtTimeRange, fmtDate, ymd, addDays, parseYmd } from './util.js';
import { icon } from './icons.js';
import { toast } from './ui.js';
import { getState, update, subscribe, byId } from './store.js';
import { classesOnDate, classLabel, classColor } from './schedule.js';
import { fmtStudy, GENERAL } from './studystats.js';
import * as timer from './timer.js';
import * as player from './player.js';

let win = null;
let offTick = null, offPlayer = null, offState = null, minuteTimer = null;
const dashOn = () => getState().settings.popDash !== false;
const SIZE = { dash: { width: 330, height: 640 }, small: { width: 280, height: 340 } };

export const popoutOpen = () => !!(win && !win.closed);
export const canPopout = () => 'documentPictureInPicture' in window || matchMedia('(pointer: fine)').matches;

export async function togglePopout() {
  if (popoutOpen()) { win.close(); return; }
  win = null;
  if ('documentPictureInPicture' in window) {
    try { win = await window.documentPictureInPicture.requestWindow(SIZE[dashOn() ? 'dash' : 'small']); } catch { win = null; }
  }
  if (!win) {
    // no always-on-top window here: a small separate window instead
    win = window.open('', 'nook-timer', dashOn() ? 'popup,width=340,height=680' : 'popup,width=300,height=380');
    if (!win) { toast('Your browser blocked the pop-out window. Allow pop-ups for this page and try again.', { kind: 'error' }); return; }
    win.document.title = 'nurel’s nook timer';
    win.document.body.innerHTML = '';
    win.document.head.innerHTML = '<meta name="viewport" content="width=device-width">';
  }
  build(win);
}

// copy the app's styles (fonts and colours) into the little window. The rules are copied as text
// rather than linked, so they apply at once (linked sheets don't always load in a new window).
function copyStyles(doc) {
  for (const sheet of document.styleSheets) {
    let rules = null;
    try { rules = sheet.cssRules; } catch { /* another site's sheet: link it instead */ }
    if (rules) {
      const base = sheet.href || location.href;
      const css = [...rules].map((r) => r.cssText).join('\n')
        // the new window has no address of its own, so make file links absolute
        .replace(/url\((['"]?)(?!data:|https?:|blob:|file:)([^'")]+)\1\)/g, (m, q, u) => `url("${new URL(u, base).href}")`);
      const st = doc.createElement('style');
      st.textContent = css;
      doc.head.append(st);
    } else if (sheet.href) {
      const l = doc.createElement('link');
      l.rel = 'stylesheet';
      l.href = sheet.href;
      doc.head.append(l);
    }
  }
}

function build(w) {
  const doc = w.document;
  copyStyles(doc);
  doc.documentElement.dataset.mode = document.documentElement.dataset.mode || '';
  doc.documentElement.style.cssText = document.documentElement.style.cssText; // theme colours from the picture
  doc.body.className = `pop-body ${dashOn() ? 'has-dash' : ''}`;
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
      <button class="pop-fold" data-p="fold" aria-expanded="${dashOn()}">${icon('back')}<span>Today</span></button>
      <section class="pop-dash" aria-label="Today"></section>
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
    if (a === 'fold') {
      const on = !dashOn();
      update((s) => (s.settings.popDash = on), { silent: true });
      doc.body.classList.toggle('has-dash', on);
      b.setAttribute('aria-expanded', on);
      const sz = SIZE[on ? 'dash' : 'small'];
      try { w.resizeTo(sz.width, sz.height + (w.outerHeight - w.innerHeight || 0)); } catch { /* you can drag the window's edge instead */ }
      paintDash();
    }
  });
  doc.body.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.task) update((s) => { const k = s.tasks.find((x) => x.id === t.dataset.task); if (k) k.done = t.checked; });
    if (t.name === 'subject') update((s) => (s.settings.studyCourse = t.value));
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
  const paintDash = () => {
    if (w.closed) return;
    const box = doc.querySelector('.pop-dash');
    if (!dashOn()) { box.innerHTML = ''; return; }
    const html = dashHtml();
    if (box.innerHTML !== html) box.innerHTML = html;
  };
  offTick = timer.onTick(paint);
  offState = subscribe(paintDash);
  minuteTimer = setInterval(paintDash, 30_000); // "now" / "in 20 min" move on
  paintDash();
  offPlayer = player.onPlayer(paintMusic);
  paintMusic(player.state());
  const done = () => { offTick?.(); offPlayer?.(); offState?.(); clearInterval(minuteTimer); offTick = offPlayer = offState = null; win = null; document.dispatchEvent(new CustomEvent('popout-change')); };
  w.addEventListener('pagehide', done, { once: true });
  w.addEventListener('unload', done, { once: true });
  document.dispatchEvent(new CustomEvent('popout-change'));
}

/* ---------------- the "Today" panel ---------------- */
const mins = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
const inMin = (m) => (m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);

function dashHtml() {
  const s = getState();
  const today = todayStr();
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  // study time today, split by subject
  const by = {};
  let total = 0;
  for (const e of s.studyLog || []) {
    if (e.date !== today || e.kind === 'sprint') continue;
    const c = byId('courses', e.courseId) || GENERAL;
    by[c.id] = (by[c.id] || 0) + e.minutes; total += e.minutes;
  }
  const subs = [...s.courses, GENERAL].filter((c) => by[c.id]);
  const study = `<div class="pd-sec"><div class="pd-head"><h3>Studied today</h3><strong>${fmtStudy(total)}</strong></div>
    ${total ? `<div class="pd-bar">${subs.map((c) => `<i style="flex:${by[c.id]};background:${esc(c.color)}" title="${esc(c.code || c.name)} ${fmtStudy(by[c.id])}"></i>`).join('')}</div>
      <div class="pd-legend">${subs.map((c) => `<span><i style="background:${esc(c.color)}"></i>${esc(c.code || c.name)} ${fmtStudy(by[c.id])}</span>`).join('')}</div>` : ''}
    <label class="pd-subject"><span>Studying</span><select name="subject"><option value="">General</option>${s.courses.map((c) => `<option value="${c.id}" ${s.settings.studyCourse === c.id ? 'selected' : ''}>${esc(c.code || c.name)}</option>`).join('')}</select></label></div>`;
  // classes today
  const cls = classesOnDate(today);
  const classes = `<div class="pd-sec"><h3>Classes today</h3>${cls.length ? `<ul class="pd-list">${cls.map((cl) => {
    const st = mins(cl.start), en = mins(cl.end);
    const state = cl.cancelled ? 'past cancelled' : nowMin >= en ? 'past' : nowMin >= st ? 'now' : 'later';
    const tag = cl.cancelled ? '<b class="pd-tag">cancelled</b>' : state === 'now' ? '<b class="pd-tag now">now</b>' : state === 'later' && st - nowMin <= 180 ? `<b class="pd-tag">${inMin(st - nowMin)}</b>` : '';
    return `<li class="${state}"><i class="pd-dot" style="background:${esc(classColor(cl))}"></i><span class="pd-main"><strong>${esc(classLabel(cl))}</strong><small>${fmtTimeRange(cl.start, cl.end)}${cl.replacement ? ' · replacement' : cl.kind ? ` · ${esc(cl.kind)}` : ''}${cl.online ? ` · ${cl.link ? `<a href="${esc(cl.link)}" target="_blank" rel="noopener">online</a>` : 'online'}` : cl.room ? ` · ${esc(cl.room)}` : ''}</small></span>${tag}</li>`;
  }).join('')}</ul>` : '<p class="pd-empty">No classes today.</p>'}</div>`;
  // tasks due soon (and overdue): tick them off right here
  const soon = ymd(addDays(parseYmd(today), 3));
  const tasks = s.tasks.filter((t) => !t.done && t.due && t.due <= soon).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  const taskHtml = `<div class="pd-sec"><h3>Tasks due</h3>${tasks.length ? `<ul class="pd-list">${tasks.map((t) => {
    const cd = countdown(t.due); const c = byId('courses', t.courseId);
    return `<li><label class="pd-check"><input type="checkbox" data-task="${t.id}"><span></span></label><span class="pd-main"><strong>${esc(t.title)}</strong>${c ? `<small>${esc(c.code || c.name)}</small>` : ''}</span><b class="pd-tag cd-${cd.cls}">${cd.text}</b></li>`;
  }).join('')}</ul>` : '<p class="pd-empty">Nothing due in the next 3 days.</p>'}</div>`;
  // what's coming up on the calendar
  const evs = s.events.filter((e) => !e.done && (e.endDate || e.date) >= today && e.category !== 'study' && e.category !== 'sprint')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')).slice(0, 4);
  const evHtml = `<div class="pd-sec"><h3>Coming up</h3>${evs.length ? `<ul class="pd-list">${evs.map((e) => {
    const cd = countdown(e.date); const c = byId('courses', e.courseId);
    return `<li><i class="pd-dot" style="background:${esc(c?.color || '#c9a25e')}"></i><span class="pd-main"><strong>${esc(e.title)}</strong><small>${fmtDate(e.date)}${e.time ? ` · ${fmtTimeRange(e.time, e.endTime)}` : ''}${c ? ` · ${esc(c.code || c.name)}` : ''}</small></span><b class="pd-tag cd-${cd.cls}">${cd.text}</b></li>`;
  }).join('')}</ul>` : '<p class="pd-empty">Nothing on the calendar.</p>'}</div>`;
  return study + classes + taskHtml + evHtml;
}

export const popoutLabel = () => esc(popoutOpen() ? 'Close pop-out' : 'Pop out');
