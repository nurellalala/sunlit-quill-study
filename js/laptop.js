// The open laptop on the desk: a quick-view portal into the manuscript, a course folder, or the calendar.
import { getState, update, subscribe, activeBook, bookWords, byId, folderFor } from './store.js';
import { classesOnDate, classLabel, classColor } from './schedule.js';
import { esc, fmtNum, countdown, todayStr, fmtDate, fmtTime, fmtTimeRange, wordCount } from './util.js';
import { navigate } from './router.js';
import { chapterHtml } from './editor.js';
import * as timer from './timer.js';

let el;

export function mountLaptop(host) {
  el = host;
  // The laptop picture is already in the host; the UI sits over its blank screen.
  host.insertAdjacentHTML('beforeend', `
    <div class="lt-screen">
        <div class="lt-ui">
          <div class="lt-tabs" role="tablist">
            <i class="lt-dots" aria-hidden="true"><b></b><b></b><b></b></i>
            <button data-tab="manuscript">Manuscript</button>
            <button data-tab="course">Course</button>
            <button data-tab="calendar">Calendar</button>
            <span class="lt-clock"></span>
          </div>
          <div class="lt-body"></div>
        </div>
    </div>`);
  host.addEventListener('click', onClick);
  subscribe(render);
  render();
  timer.onTick((st) => {
    const c = host.querySelector('.lt-clock');
    if (c) c.textContent = st.running ? `${st.label} ${st.text}` : '';
  });
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.tab) update((s) => (s.settings.laptopTab = t.dataset.tab));
  if (t.dataset.go) navigate(...t.dataset.go.split('/'));
  if (t.dataset.cycleCourse) {
    const cs = getState().courses;
    if (!cs.length) return;
    const i = cs.findIndex((c) => c.id === getState().settings.laptopCourseId);
    update((s) => (s.settings.laptopCourseId = cs[(i + 1) % cs.length].id));
  }
}

function render() {
  if (!el) return;
  const s = getState();
  const tab = s.settings.laptopTab;
  el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const body = el.querySelector('.lt-body');
  body.innerHTML = tab === 'course' ? courseView(s) : tab === 'calendar' ? calendarView(s) : manuscriptView();
}

/* The end of the chapter as it looks in the manuscript: its paragraphs, italics, centred lines and
   the book's Page style (size, alignment, line spacing, indent), with the caret after the last word. */
const pageCls = (b) => { const pg = { size: 'n', align: 'left', lh: 'normal', para: 'space', ...(b?.page || {}) }; return `pg-${pg.size} pg-${pg.align} pg-lh-${pg.lh} pg-${pg.para}`; };
function chapterPage(ch) {
  if (!ch) return { lead: false, html: '<p><span class="caret"></span></p>' };
  const t = document.createElement('template');
  t.innerHTML = chapterHtml(ch);
  const blocks = [...t.content.children].filter((n) => n.textContent.trim() || n.matches('hr'));
  const keep = blocks.slice(-10); // only the last few paragraphs fit on the little screen
  let last = keep[keep.length - 1];
  if (!last || last.matches('hr')) { last = document.createElement('p'); keep.push(last); }
  const caret = document.createElement('span'); caret.className = 'caret';
  (last.matches('ul, ol') ? last.lastElementChild || last : last).append(caret);
  return { lead: blocks.length > keep.length || keep.length > 3, html: keep.map((n) => n.outerHTML).join('') };
}

function manuscriptView() {
  const b = activeBook();
  if (!b) return `<div class="lt-doc lt-blank"><p class="lt-title">A blank page ✿</p><p class="lt-empty">Start a book in the Book Studio.</p></div>
    <div class="lt-foot"><span></span><button class="lt-btn" data-go="studio">Start a book →</button></div>`;
  const ch = b.chapters[b.chapters.length - 1];
  const words = bookWords(b);
  const pct = Math.min(100, (words / (b.goal || 1)) * 100);
  const tail = chapterPage(ch);
  return `
    <div class="lt-doc">
      <div class="lt-meta"><span class="lt-pill">${esc(ch?.title || 'No chapters yet')}</span><span class="lt-wc">${fmtNum(wordCount(ch?.text || ''))} words</span></div>
      <p class="lt-title">${esc(b.title)}</p>
      <div class="lt-ms ${pageCls(b)} ${tail.lead ? 'lead' : ''}"><div class="lt-ms-in">${tail.html}</div></div>
    </div>
    <div class="lt-foot">
      <div class="lt-bar"><i style="width:${Math.max(pct, 1.5)}%"></i></div>
      <span class="lt-count">${fmtNum(words)} <small>/ ${fmtNum(b.goal)}</small></span>
      <button class="lt-btn" data-go="studio/manuscript">Write ✎</button>
    </div>`;
}

function courseView(s) {
  const c = byId('courses', s.settings.laptopCourseId) || s.courses[0];
  if (!c) return `<p class="lt-empty">No courses yet.</p><button class="lt-btn" data-go="courses">Add a course →</button>`;
  const folder = folderFor('course', c.id);
  const files = folder ? s.files.filter((f) => f.folderId === folder.id) : [];
  const tasks = s.tasks.filter((t) => t.courseId === c.id && !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 3);
  return `
    <div class="lt-course">
      <div class="lt-meta"><span class="lt-pill" style="--pill:${esc(c.color)}">${esc(c.code || 'Course')}</span>
        <button class="lt-mini" data-cycle-course="1" title="Next course">⟳</button></div>
      <p class="lt-title">${esc(c.name)}</p>
      <ul class="lt-list">${tasks.map((t) => {
        const cd = countdown(t.due || todayStr());
        return `<li><span><i class="lt-check"></i>${esc(t.title)}</span><em class="cd-${cd.cls}">${t.due ? cd.text : ''}</em></li>`;
      }).join('') || '<li class="lt-empty">No open tasks ✿</li>'}</ul>
      <div class="lt-files">${files.slice(0, 4).map((f) => `<span class="lt-file">${f.kind === 'link' ? '🔗' : f.type?.includes('pdf') ? '📕' : f.type?.startsWith('image') ? '🖼' : '📄'} ${esc(f.name)}</span>`).join('') || '<span class="lt-empty">Folder is empty</span>'}</div>
    </div>
    <div class="lt-foot"><span class="lt-count">${files.length} <small>file${files.length === 1 ? '' : 's'}</small></span>
      <button class="lt-btn" data-go="courses/${c.id}">Open course →</button></div>`;
}

function calendarView(s) {
  const today = todayStr();
  const todays = s.events.filter((e) => e.date === today).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const classes = classesOnDate(today);
  const upcoming = s.events.filter((e) => e.important && !e.done && e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  return `
    <div class="lt-cal">
      <div class="lt-meta"><span class="lt-pill">Today</span></div>
      <p class="lt-title">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <ul class="lt-list">${classes.map((c) => `<li class="${c.cancelled ? 'lt-cancel' : ''}"><span><i class="lt-dot" style="--pill:${esc(classColor(c))}"></i>${fmtTime(c.start)} · ${esc(classLabel(c))}${c.cancelled ? ' <small>cancelled</small>' : c.replacement ? ` <small>replacement${c.online ? ' · online' : c.room ? ` · ${esc(c.room)}` : ''}</small>` : c.online ? ' <small>online</small>' : c.room ? ` <small>${esc(c.room)}</small>` : ''}</span></li>`).join('')}${todays.map((e) => `<li><span>${e.time ? fmtTimeRange(e.time, e.endTime) + ' · ' : ''}${esc(e.title)}</span></li>`).join('') || (classes.length ? '' : '<li class="lt-empty">Nothing scheduled today</li>')}</ul>
      <div class="lt-sub">Important dates</div>
      <ul class="lt-list">${upcoming.map((e) => {
        const cd = countdown(e.date);
        return `<li><span>${esc(e.title)} <small>${fmtDate(e.date)}</small></span><em class="cd-${cd.cls}">${cd.text}</em></li>`;
      }).join('') || '<li class="lt-empty">All clear</li>'}</ul>
    </div>
    <div class="lt-foot"><button class="lt-btn" data-go="courses/schedule">Timetable</button><button class="lt-btn" data-go="calendar">Open calendar →</button></div>`;
}
