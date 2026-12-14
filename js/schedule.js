// Weekly class timetable: classes repeat every week on a weekday, at a start and end time.
// Shown in Courses at #/courses/schedule, and today's classes appear on the laptop.
import { getState, update } from './store.js';
import { esc, uid, fmtTime } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const KINDS = ['Lecture', 'Tutorial', 'Lab', 'Seminar', 'Halaqah', 'Other'];
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // the week starts on Monday

const mins = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
const courseOf = (cl) => getState().courses.find((c) => c.id === cl.courseId);
export const classLabel = (cl) => { const c = courseOf(cl); return cl.title || c?.code || c?.name || 'Class'; };
export const classColor = (cl) => courseOf(cl)?.color || '#c9a25e';

/** Classes on a weekday (0 = Sunday), earliest first. */
export function classesOn(day) {
  return getState().classes.filter((cl) => cl.day === day).sort((a, b) => mins(a.start) - mins(b.start));
}

/** The timetable page. */
export function schedulePage() {
  const s = getState();
  const now = new Date();
  const today = now.getDay();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const used = new Set(s.classes.map((c) => c.day));
  const days = ORDER.filter((d) => d >= 1 && d <= 5 || used.has(d)); // weekends only when they have classes
  const starts = s.classes.map((c) => mins(c.start)), ends = s.classes.map((c) => mins(c.end));
  const from = Math.min(8 * 60, ...starts.map((m) => Math.floor(m / 60) * 60));
  const to = Math.max(17 * 60, ...ends.map((m) => Math.ceil(m / 60) * 60));
  const hours = [];
  for (let m = from; m < to; m += 60) hours.push(m);
  const pct = (m) => ((m - from) / (to - from)) * 100;
  const todays = classesOn(today);
  const next = todays.find((c) => mins(c.end) > nowMin);

  const block = (cl) => `<button class="tt-class ${cl.day === today && mins(cl.start) <= nowMin && mins(cl.end) > nowMin ? 'now' : ''}" style="--c:${esc(classColor(cl))};top:${pct(mins(cl.start))}%;height:${pct(mins(cl.end)) - pct(mins(cl.start))}%"
      data-a="editClass" data-id="${cl.id}" title="${esc(classLabel(cl))}, ${fmtTime(cl.start)} to ${fmtTime(cl.end)}">
      <strong>${esc(classLabel(cl))}</strong><small>${fmtTime(cl.start)}–${fmtTime(cl.end)}</small>${cl.kind || cl.room ? `<small>${esc([cl.kind, cl.room].filter(Boolean).join(' · '))}</small>` : ''}</button>`;

  return `
    <section class="course-hero card-parchment tt-hero">
      <div class="ch-title">
        <span class="ch-badge">${icon('timer')}</span>
        <div><p class="eyebrow">Class schedule</p><h2>${now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
          <p class="small muted">${next ? `${mins(next.start) <= nowMin ? 'Now' : 'Next'}: <strong>${esc(classLabel(next))}</strong> at ${fmtTime(next.start)}${next.room ? ' in ' + esc(next.room) : ''}` : todays.length ? 'Classes are done for today.' : 'No classes today.'}</p></div>
        <div class="card-tools"><button class="btn btn-primary btn-sm" data-a="addClass">${icon('plus')} Class</button></div>
      </div>
    </section>
    ${s.classes.length ? `
    <section class="card-parchment tt-card">
      <div class="tt-grid" style="--cols:${days.length}" data-from="${from}" data-to="${to}">
        <div class="tt-corner"></div>
        ${days.map((d) => `<div class="tt-day ${d === today ? 'today' : ''}">${DAYS[d]}</div>`).join('')}
        <div class="tt-hours">${hours.map((m) => `<span style="top:${pct(m)}%">${fmtTime(`${Math.floor(m / 60)}:00`)}</span>`).join('')}</div>
        ${days.map((d) => `<div class="tt-col ${d === today ? 'today' : ''}" data-a="addClass" data-day="${d}">
          ${hours.map((m) => `<i class="tt-line" style="top:${pct(m)}%"></i>`).join('')}
          ${d === today && nowMin > from && nowMin < to ? `<i class="tt-now" style="top:${pct(nowMin)}%"></i>` : ''}
          ${classesOn(d).map(block).join('')}</div>`).join('')}
      </div>
      <p class="small muted">Click a class to edit it, or an empty spot in a day to add one.</p>
    </section>` : `<div class="empty-state card-parchment">${icon('timer', 'xl')}<p>Add your weekly classes and they will show up here and on the laptop each day.</p><button class="btn btn-primary" data-a="addClass">${icon('plus')} Add a class</button></div>`}`;
}

/** Add or edit a class. A new class can be added to several weekdays at once. */
export function classModal(cl, preset = {}) {
  const s = getState();
  const isNew = !cl;
  if (!s.courses.length && isNew) { toast('Add a course first.', { kind: 'error' }); return; }
  cl = cl || { id: uid(), courseId: preset.courseId || s.courses[0]?.id || '', day: preset.day ?? 1, start: preset.start || '09:00', end: preset.end || '10:00', kind: 'Lecture', room: '', title: '' };
  modal({
    title: isNew ? 'Add a class' : 'Edit class',
    body: `<div class="form-grid">
      <label class="field span2"><span>Course</span><select class="input" name="courseId">${s.courses.map((c) => `<option value="${c.id}" ${c.id === cl.courseId ? 'selected' : ''}>${esc(c.code ? c.code + ' · ' : '')}${esc(c.name)}</option>`).join('')}</select></label>
      <div class="field span2"><span>${isNew ? 'Days' : 'Day'}</span><div class="chip-row">${ORDER.map((d) => `<label class="chip check-chip ${d === cl.day ? 'on' : ''}"><input type="${isNew ? 'checkbox' : 'radio'}" name="${isNew ? 'd' + d : 'day'}" value="${d}" ${d === cl.day ? 'checked' : ''}>${DAYS[d]}</label>`).join('')}</div></div>
      <label class="field"><span>Starts</span><input class="input" type="time" name="start" value="${esc(cl.start)}"></label>
      <label class="field"><span>Ends</span><input class="input" type="time" name="end" value="${esc(cl.end)}"></label>
      <label class="field"><span>Type</span><select class="input" name="kind">${KINDS.map((k) => `<option ${k === cl.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="field"><span>Room</span><input class="input" name="room" value="${esc(cl.room)}" placeholder="e.g. Hall B2"></label>
      <label class="field span2"><span>Label (optional)</span><input class="input" name="title" value="${esc(cl.title)}" placeholder="Shown instead of the course code"></label>
    </div>`,
    onOpen: (r) => r.addEventListener('change', (e) => {
      if (e.target.type === 'radio') r.querySelectorAll('.check-chip').forEach((c) => c.classList.toggle('on', c.querySelector('input').checked));
      else if (e.target.type === 'checkbox') e.target.closest('.check-chip')?.classList.toggle('on', e.target.checked);
    }),
    actions: [
      ...(isNew ? [] : [{ label: 'Delete', kind: 'danger', onClick: async () => {
        if (!(await confirmBox('Delete this class?', { okLabel: 'Delete' }))) return false;
        update((st) => (st.classes = st.classes.filter((x) => x.id !== cl.id)));
      } }]),
      { label: 'Cancel', kind: 'ghost' },
      { label: isNew ? 'Add class' : 'Save', kind: 'primary', onClick: (r) => {
        const d = formData(r);
        if (mins(d.end) <= mins(d.start)) { toast('The class must end after it starts.', { kind: 'error' }); return false; }
        const base = { courseId: d.courseId, start: d.start, end: d.end, kind: d.kind, room: d.room.trim(), title: d.title.trim() };
        if (isNew) {
          const days = ORDER.filter((x) => d['d' + x]);
          if (!days.length) { toast('Pick at least one day.', { kind: 'error' }); return false; }
          update((st) => days.forEach((day) => st.classes.push({ id: uid(), day, ...base })));
        } else {
          const day = Number(r.querySelector('input[name=day]:checked')?.value ?? cl.day);
          update((st) => { const i = st.classes.findIndex((x) => x.id === cl.id); if (i >= 0) st.classes[i] = { ...cl, ...base, day }; });
        }
      } },
    ],
  });
}

/** Short weekly summary for one course, e.g. "Mon, Wed 9:00 AM". */
export function courseTimes(courseId) {
  const list = getState().classes.filter((c) => c.courseId === courseId).sort((a, b) => ORDER.indexOf(a.day) - ORDER.indexOf(b.day) || mins(a.start) - mins(b.start));
  return list.map((c) => `${DAYS[c.day]} ${fmtTime(c.start)}`).join(' · ');
}
