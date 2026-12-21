// Semesters: the Courses front page (#/courses). Each semester is a row of course cards that scrolls
// sideways; drag a card to another semester (or use the course's Semester field), reorder semesters
// with the arrows. state.semesters = [{ id, name, start, end, breaks }] in your order; course.semesterId.
// breaks = [{ id, kind: 'holiday' | 'midsem' | 'study', name, start, end }]: no classes on those days,
// and from the study break on, only final papers (the exam weeks).
import { getState, update } from './store.js';
import { esc, uid, todayStr, countdown } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';
import { courseMonthMinutes, fmtStudy } from './studystats.js';

/** The semester you're in: the one you marked current, else the one whose dates include today. */
export function currentSemester() {
  const s = getState();
  const set = s.semesters.find((x) => x.id === s.settings.currentSemester);
  if (set) return set;
  const t = todayStr();
  return s.semesters.find((x) => x.start && x.end && x.start <= t && t <= x.end) || null;
}

/* ---------------- breaks: holidays, mid-semester break, study break ---------------- */
export const BREAKS = {
  holiday: { label: 'Holiday', color: '#7fae8a' },
  midsem: { label: 'Mid-semester break', color: '#8fa6c8' },
  study: { label: 'Study break', color: '#c49ab8' },
};
/** The break a date falls in (of one semester), or null. */
export const breakOn = (sem, date) => (sem?.breaks || []).find((b) => b.start && b.start <= date && date <= (b.end || b.start)) || null;
/** The first day of the study break: classes stop here, and only finals follow. '' when none is set. */
export const studyStart = (sem) => (sem?.breaks || []).filter((b) => b.kind === 'study' && b.start).map((b) => b.start).sort()[0] || '';
/** Whether a semester has no classes on a date (a break, or the study break and the exams after it). */
export function noClasses(sem, date) {
  if (!sem) return false;
  const st = studyStart(sem);
  return !!breakOn(sem, date) || (!!st && date >= st);
}
/** The semester a date falls in: the given one if its dates hold it, else any whose dates do. */
export function semesterOn(date, prefer) {
  const inside = (x) => x?.start && x?.end && x.start <= date && date <= x.end;
  if (inside(prefer)) return prefer;
  return getState().semesters.find(inside) || (prefer && !prefer.start ? prefer : null);
}

/** Courses for the pills on top: the current semester's (all of them when there's no current one). */
export function pillCourses() {
  const s = getState(), cur = currentSemester();
  return cur ? s.courses.filter((c) => c.semesterId === cur.id) : s.courses;
}

const fmtRange = (a, b) => {
  const f = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  return a && b ? `${f(a)} – ${f(b)}` : a ? `from ${f(a)}` : b ? `until ${f(b)}` : '';
};

function card(s, c) {
  const tasks = s.tasks.filter((t) => t.courseId === c.id);
  const done = tasks.filter((t) => t.done).length;
  const next = s.events.filter((e) => e.courseId === c.id && !e.done && e.date >= todayStr()).sort((a, b) => a.date.localeCompare(b.date))[0];
  const cd = next && countdown(next.date);
  const min = courseMonthMinutes(c.id);
  return `<article class="card-parchment sem-card" draggable="true" data-card="${c.id}" style="--c:${esc(c.color)}">
    <button class="sem-open" data-a="pick" data-id="${c.id}" aria-label="Open ${esc(c.name)}"></button>
    <p class="eyebrow">${esc(c.code || 'Course')}</p>
    <h3>${esc(c.name)}</h3>
    ${c.instructor ? `<p class="small muted">${esc(c.instructor)}</p>` : ''}
    <ul class="sem-facts">
      <li>${icon('check')} ${done}/${tasks.length} tasks</li>
      ${next ? `<li>${icon('calendar')} <span class="ell">${esc(next.title)}</span> <span class="countdown sm cd-${cd.cls}">${cd.text}</span></li>` : ''}
      ${min ? `<li>${icon('timer')} ${fmtStudy(min)} this month</li>` : ''}
    </ul>
  </article>`;
}

function row(s, sem, list, i, n, cur) {
  const id = sem?.id || '';
  return `<section class="sem ${sem && sem === cur ? 'is-current' : ''}" data-sem="${id}">
    <header class="sem-head">
      <div><h2>${sem ? esc(sem.name) : 'Not in a semester'}</h2>
        <p class="small muted">${list.length} course${list.length === 1 ? '' : 's'}${sem && fmtRange(sem.start, sem.end) ? ' · ' + fmtRange(sem.start, sem.end) : ''}</p></div>
      ${sem ? `<div class="sem-tools">
        ${sem === cur ? '<span class="sem-badge">Current</span>' : `<button class="btn btn-sm btn-ghost" data-a="semCurrent" data-id="${id}">Set as current</button>`}
        <button class="icon-btn sm" data-a="semUp" data-id="${id}" aria-label="Move ${esc(sem.name)} up" ${i === 0 ? 'disabled' : ''}>${icon('back')}</button>
        <button class="icon-btn sm" data-a="semDown" data-id="${id}" aria-label="Move ${esc(sem.name)} down" ${i === n - 1 ? 'disabled' : ''}>${icon('back')}</button>
        <button class="icon-btn sm" data-a="semEdit" data-id="${id}" aria-label="Edit ${esc(sem.name)}">${icon('edit')}</button>
        <button class="icon-btn sm" data-a="semDel" data-id="${id}" aria-label="Delete ${esc(sem.name)}">${icon('trash')}</button>
      </div>` : ''}
    </header>
    <div class="sem-row" data-drop="${id}">
      ${list.map((c) => card(s, c)).join('')}
      ${sem ? `<button class="sem-add" data-a="addCourse" data-sem="${id}">${icon('plus')}<span>Add a course</span></button>` : ''}
    </div>
  </section>`;
}

export function overviewPage() {
  const s = getState(), cur = currentSemester();
  const ids = new Set(s.semesters.map((x) => x.id));
  const loose = s.courses.filter((c) => !ids.has(c.semesterId));
  return `<div class="sem-page">
    <div class="sem-intro"><p class="small muted">${s.semesters.length ? 'Drag a course card to move it to another semester. Scroll a row sideways to see all its courses.' : 'Group your courses by semester: add one, then drag courses into it.'}</p>
      <button class="btn btn-sm" data-a="semAdd">${icon('plus')} Semester</button></div>
    ${s.semesters.map((sem, i) => row(s, sem, s.courses.filter((c) => c.semesterId === sem.id), i, s.semesters.length, cur)).join('')}
    ${loose.length || !s.semesters.length ? row(s, null, loose, 0, 0, cur) : ''}
  </div>`;
}

const brkRow = (b) => `<div class="brk-row" data-id="${esc(b.id)}" data-kind="${esc(b.kind)}" style="--c:${BREAKS[b.kind]?.color}">
  <i class="brk-dot"></i><input class="input" data-f="name" value="${esc(b.name || '')}" placeholder="${esc(BREAKS[b.kind]?.label || 'Break')}">
  <input class="input" type="date" data-f="start" value="${esc(b.start || '')}" aria-label="From"><span class="muted">to</span>
  <input class="input" type="date" data-f="end" value="${esc(b.end || '')}" aria-label="To">
  <button type="button" class="icon-btn" data-brk-del aria-label="Remove">${icon('x')}</button></div>`;

export function semesterModal(sem) {
  const isNew = !sem;
  sem = sem || { id: uid(), name: '', start: '', end: '' };
  modal({
    title: isNew ? 'Add a semester' : 'Edit semester',
    body: `<div class="form-grid">
      <label class="field span2"><span>Name</span><input class="input" name="name" value="${esc(sem.name)}" placeholder="Semester 1 2026/27" autofocus></label>
      <label class="field"><span>Starts (optional; sends classes to Google Calendar)</span><input class="input" type="date" name="start" value="${esc(sem.start || '')}"></label>
      <label class="field"><span>Ends (optional)</span><input class="input" type="date" name="end" value="${esc(sem.end || '')}"></label></div>
      <p class="muted small">With dates, the semester you're in is picked as current by itself.</p>
      <div class="brk-edit"><div class="row between"><strong>Breaks</strong>
        <span class="row gap-xs">${Object.entries(BREAKS).map(([k, b]) => `<button type="button" class="btn btn-sm btn-ghost" data-brk-add="${k}">+ ${esc(b.label)}</button>`).join('')}</span></div>
        <p class="muted small">No classes show on the calendar or timetable during a break. From the study break on, only final papers show.</p>
        <div class="brk-list">${(sem.breaks || []).map(brkRow).join('')}</div></div>`,
    onOpen: (r) => {
      r.addEventListener('click', (e) => {
        const add = e.target.closest('[data-brk-add]');
        if (add) { r.querySelector('.brk-list').insertAdjacentHTML('beforeend', brkRow({ id: uid(), kind: add.dataset.brkAdd, name: '', start: '', end: '' })); r.querySelector('.brk-list .brk-row:last-child input[type=date]')?.focus(); }
        const del = e.target.closest('[data-brk-del]');
        if (del) del.closest('.brk-row').remove();
      });
    },
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: isNew ? 'Add semester' : 'Save', kind: 'primary',
        onClick: (r) => {
          const d = formData(r);
          if (!d.name.trim()) { toast('Name the semester.', { kind: 'error' }); return false; }
          update((s) => {
            const breaks = [...r.querySelectorAll('.brk-row')].map((row) => {
              const v = (n) => row.querySelector(`[data-f="${n}"]`).value;
              const start = v('start'), end = v('end') || start;
              return { id: row.dataset.id, kind: row.dataset.kind, name: v('name').trim(), start: start && end < start ? end : start, end: start && end < start ? start : end };
            }).filter((b) => b.start).sort((a, z) => a.start.localeCompare(z.start));
            const next = { ...sem, name: d.name.trim(), start: d.start, end: d.end, breaks };
            const i = s.semesters.findIndex((x) => x.id === sem.id);
            if (i >= 0) s.semesters[i] = next; else s.semesters.unshift(next); // newest on top
          });
        },
      },
    ],
  });
}

/** Clicks on the front page. Returns true when handled. */
export async function semesterAction(a, id) {
  const s = getState();
  const i = s.semesters.findIndex((x) => x.id === id);
  switch (a) {
    case 'semAdd': semesterModal(); return true;
    case 'semEdit': semesterModal(s.semesters[i]); return true;
    case 'semCurrent': update((st) => (st.settings.currentSemester = id)); return true;
    case 'semUp': case 'semDown': {
      const j = i + (a === 'semUp' ? -1 : 1);
      if (i < 0 || j < 0 || j >= s.semesters.length) return true;
      update((st) => { const [x] = st.semesters.splice(i, 1); st.semesters.splice(j, 0, x); });
      return true;
    }
    case 'semDel': {
      const sem = s.semesters[i];
      if (!sem || !(await confirmBox(`Delete the semester “${sem.name}”? Its courses are kept, under “Not in a semester”.`, { okLabel: 'Delete' }))) return true;
      update((st) => {
        st.semesters = st.semesters.filter((x) => x.id !== id);
        st.courses.forEach((c) => { if (c.semesterId === id) c.semesterId = ''; });
        if (st.settings.currentSemester === id) st.settings.currentSemester = '';
      });
      return true;
    }
  }
  return false;
}

/** Drag course cards between (and within) semester rows. */
export function bindSemesterDrag(root) {
  let dragId = null;
  const mark = root.querySelector.bind(root);
  root.addEventListener('dragstart', (e) => {
    const c = e.target.closest?.('[data-card]');
    if (!c) return;
    dragId = c.dataset.card;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    requestAnimationFrame(() => c.classList.add('lifting'));
  });
  root.addEventListener('dragend', () => { dragId = null; root.querySelectorAll('.lifting,.drop-on').forEach((x) => x.classList.remove('lifting', 'drop-on')); mark('.sem-caret')?.remove(); });
  const target = (e) => {
    const rowEl = e.target.closest?.('.sem')?.querySelector('.sem-row');
    if (!rowEl) return null;
    const cards = [...rowEl.querySelectorAll('[data-card]')].filter((c) => c.dataset.card !== dragId);
    const before = cards.find((c) => { const r = c.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
    return { rowEl, before };
  };
  root.addEventListener('dragover', (e) => {
    if (!dragId) return;
    const t = target(e);
    if (!t) return;
    e.preventDefault();
    root.querySelectorAll('.drop-on').forEach((x) => x !== t.rowEl && x.classList.remove('drop-on'));
    t.rowEl.classList.add('drop-on');
    let caret = mark('.sem-caret');
    if (!caret) { caret = document.createElement('i'); caret.className = 'sem-caret'; }
    const ref = t.before || t.rowEl.querySelector('.sem-add');
    if (caret.nextSibling !== ref || caret.parentNode !== t.rowEl) t.rowEl.insertBefore(caret, ref);
  });
  root.addEventListener('drop', (e) => {
    if (!dragId) return;
    const t = target(e);
    if (!t) return;
    e.preventDefault();
    const semId = t.rowEl.dataset.drop, beforeId = t.before?.dataset.card, id = dragId;
    update((st) => {
      const i = st.courses.findIndex((c) => c.id === id);
      if (i < 0) return;
      const [c] = st.courses.splice(i, 1);
      c.semesterId = semId;
      let j = beforeId ? st.courses.findIndex((x) => x.id === beforeId) : -1;
      if (j < 0) { // end of that semester's row
        const last = st.courses.map((x, k) => (x.semesterId === semId ? k : -1)).filter((k) => k >= 0).pop();
        j = last == null ? st.courses.length : last + 1;
      }
      st.courses.splice(j, 0, c);
    });
  });
}
