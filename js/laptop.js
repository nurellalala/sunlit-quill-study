// The open laptop on the desk: a quick-view portal into the manuscript, a course folder, or the calendar.
import { getState, update, subscribe, activeBook, bookWords, byId, folderFor } from './store.js';
import { esc, fmtNum, countdown, todayStr, fmtDate, fmtTime } from './util.js';
import { navigate } from './router.js';
import * as timer from './timer.js';

let el;

export function mountLaptop(host) {
  el = host;
  // The laptop picture is already in the host; the UI sits over its blank screen.
  host.insertAdjacentHTML('beforeend', `
    <div class="lt-screen">
        <div class="lt-ui">
          <div class="lt-tabs" role="tablist">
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

function manuscriptView() {
  const b = activeBook();
  if (!b) return `<p class="lt-empty">No book yet.</p><button class="lt-btn" data-go="studio">Start a book →</button>`;
  const ch = b.chapters[b.chapters.length - 1];
  const words = bookWords(b);
  const pct = Math.min(100, (words / (b.goal || 1)) * 100);
  const tail = ch ? ch.text.slice(-340) : '';
  return `
    <div class="lt-doc">
      <div class="lt-doc-head"><strong>${esc(b.title)}</strong><span>${esc(ch?.title || 'No chapters')}</span></div>
      <p class="lt-text">${tail.length === ch?.text.length ? '' : '…'}${esc(tail)}<span class="caret"></span></p>
    </div>
    <div class="lt-foot">
      <div class="lt-bar"><i style="width:${pct}%"></i></div>
      <span>${fmtNum(words)} / ${fmtNum(b.goal)} words</span>
      <button class="lt-btn" data-go="studio/manuscript">Write →</button>
    </div>`;
}

function courseView(s) {
  const c = byId('courses', s.settings.laptopCourseId) || s.courses[0];
  if (!c) return `<p class="lt-empty">No courses yet.</p><button class="lt-btn" data-go="calendar">Add a course →</button>`;
  const folder = folderFor('course', c.id);
  const files = folder ? s.files.filter((f) => f.folderId === folder.id) : [];
  const tasks = s.tasks.filter((t) => t.courseId === c.id && !t.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 3);
  return `
    <div class="lt-course">
      <div class="lt-doc-head"><strong style="color:${esc(c.color)}">${esc(c.code || '')} ${esc(c.name)}</strong>
        <button class="lt-mini" data-cycle-course="1" title="Next course">⟳</button></div>
      <ul class="lt-list">${tasks.map((t) => {
        const cd = countdown(t.due || todayStr());
        return `<li><span>☐ ${esc(t.title)}</span><em class="cd-${cd.cls}">${t.due ? cd.text : ''}</em></li>`;
      }).join('') || '<li class="lt-empty">No open tasks 🎉</li>'}</ul>
      <div class="lt-files">${files.slice(0, 4).map((f) => `<span class="lt-file">${f.kind === 'link' ? '🔗' : f.type?.includes('pdf') ? '📕' : f.type?.startsWith('image') ? '🖼' : '📄'} ${esc(f.name)}</span>`).join('') || '<span class="lt-empty">Folder is empty</span>'}</div>
    </div>
    <div class="lt-foot"><span>${files.length} file${files.length === 1 ? '' : 's'}</span>
      <button class="lt-btn" data-go="vault/${folder?.id || ''}">Open folder →</button></div>`;
}

function calendarView(s) {
  const today = todayStr();
  const todays = s.events.filter((e) => e.date === today).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const upcoming = s.events.filter((e) => e.important && !e.done && e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  return `
    <div class="lt-cal">
      <div class="lt-doc-head"><strong>${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</strong></div>
      <ul class="lt-list">${todays.map((e) => `<li><span>${e.time ? fmtTime(e.time) + ' · ' : ''}${esc(e.title)}</span></li>`).join('') || '<li class="lt-empty">Nothing scheduled today</li>'}</ul>
      <div class="lt-sub">Important dates</div>
      <ul class="lt-list">${upcoming.map((e) => {
        const cd = countdown(e.date);
        return `<li><span>${esc(e.title)} <small>${fmtDate(e.date)}</small></span><em class="cd-${cd.cls}">${cd.text}</em></li>`;
      }).join('') || '<li class="lt-empty">All clear</li>'}</ul>
    </div>
    <div class="lt-foot"><span></span><button class="lt-btn" data-go="calendar">Open calendar →</button></div>`;
}
