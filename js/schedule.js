// Weekly class timetable: classes repeat every week on a weekday, at a start and end time.
// Shown in Courses at #/courses/schedule, and today's classes appear on the laptop.
import { getState, update } from './store.js';
import { esc, uid, fmtTime, ymd, parseYmd, addDays, todayStr, fmtDate } from './util.js';
import { currentSemester, noClasses } from './semesters.js';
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

/* ---------------- one week's changes: cancelled, or online ----------------
 * cl.online / cl.link: the class is always online (with its meeting link).
 * cl.changes['YYYY-MM-DD'] = { status: 'cancelled' | 'online' | 'inperson', link, note } for one date. */
const sem = (cl) => { const c = courseOf(cl); return c && getState().semesters.find((x) => x.id === c.semesterId); };
/** Whether a class runs in the term of a date: between its semester's dates, or (no dates) in the current semester. */
export function inTerm(cl, date) {
  const m = sem(cl);
  if (noClasses(m, date)) return false; // a holiday or break, or the study break and the exams after it
  if (m?.start && m?.end) return m.start <= date && date <= m.end;
  const cur = currentSemester();
  return !cur || !m || m.id === cur.id;
}
/** How a class runs on a date: { cancelled, online, link, note, changed }. */
export function classStatus(cl, date) {
  const ch = cl.changes?.[date];
  const online = ch ? ch.status === 'online' || (cl.online && ch.status !== 'inperson' && ch.status !== 'cancelled') : !!cl.online;
  return { cancelled: ch?.status === 'cancelled', online, link: ch?.link || cl.link || '', note: ch?.note || '', changed: !!ch };
}
/** Replacement classes held on a date (set on a cancelled class: changes[day].replacement). */
export function replacementsOn(date) {
  const out = [];
  for (const cl of getState().classes) {
    for (const [orig, ch] of Object.entries(cl.changes || {})) {
      const r = ch.status === 'cancelled' && ch.replacement;
      if (r?.date === date) out.push({ ...cl, start: r.start, end: r.end, room: r.room || '', online: !!r.online, link: r.link || cl.link || '', note: ch.note || '', cancelled: false, changed: true, replacement: true, origDate: orig, date });
    }
  }
  return out;
}
/** The classes on a date (replacement classes included), with how each runs that day, earliest first. */
export function classesOnDate(date) {
  return classesOn(parseYmd(date).getDay()).filter((cl) => inTerm(cl, date)).map((cl) => ({ ...cl, ...classStatus(cl, date), date }))
    .concat(replacementsOn(date)).sort((a, b) => mins(a.start) - mins(b.start));
}
/** A short tag for lists: "cancelled" / "online". */
export const statusTag = (c) => (c.cancelled ? '<b class="cl-tag cancel">cancelled</b>' : c.replacement ? '<b class="cl-tag">replacement</b>' : c.online ? `<b class="cl-tag online">online</b>` : '');

let weekOff = 0; // the timetable's week: 0 = this week
export const setWeek = (n) => { weekOff = n ? weekOff + n : 0; };

/** The timetable page. */
export function schedulePage() {
  const s = getState();
  const now = new Date();
  const todayYmd = todayStr();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const monday = addDays(now, -((now.getDay() + 6) % 7) + weekOff * 7);
  const dateFor = (d) => ymd(addDays(monday, ORDER.indexOf(d)));
  const used = new Set(s.classes.map((c) => c.day));
  const reps = ORDER.flatMap((d) => replacementsOn(dateFor(d)));
  reps.forEach((r) => used.add(parseYmd(r.date).getDay()));
  const days = ORDER.filter((d) => d >= 1 && d <= 5 || used.has(d)); // weekends only when they have classes
  const starts = [...s.classes, ...reps].map((c) => mins(c.start)), ends = [...s.classes, ...reps].map((c) => mins(c.end));
  const from = Math.min(8 * 60, ...starts.map((m) => Math.floor(m / 60) * 60));
  const to = Math.max(17 * 60, ...ends.map((m) => Math.ceil(m / 60) * 60));
  const hours = [];
  for (let m = from; m < to; m += 60) hours.push(m);
  const pct = (m) => ((m - from) / (to - from)) * 100;
  const todays = classesOnDate(todayYmd).filter((c) => !c.cancelled);
  const next = todays.find((c) => mins(c.end) > nowMin);
  const weekLabel = weekOff === 0 ? 'This week' : weekOff === 1 ? 'Next week' : weekOff === -1 ? 'Last week' : `Week of ${fmtDate(ymd(monday), { day: 'numeric', month: 'short' })}`;

  const block = (cl) => `<button class="tt-class ${cl.date === todayYmd && !cl.cancelled && mins(cl.start) <= nowMin && mins(cl.end) > nowMin ? 'now' : ''} ${cl.cancelled ? 'cancelled' : ''} ${cl.online ? 'online' : ''} ${cl.replacement ? 'replacement' : ''}" style="--c:${esc(classColor(cl))};top:${pct(mins(cl.start))}%;height:${pct(mins(cl.end)) - pct(mins(cl.start))}%"
      data-a="editClass" data-id="${cl.id}" data-date="${cl.origDate || cl.date}" title="${esc(classLabel(cl))}, ${fmtTime(cl.start)} to ${fmtTime(cl.end)}${cl.cancelled ? ' (cancelled)' : cl.online ? ' (online)' : ''}${cl.note ? ` · ${esc(cl.note)}` : ''}">
      <strong>${esc(classLabel(cl))}</strong><small>${fmtTime(cl.start)}–${fmtTime(cl.end)}</small>${cl.cancelled ? `<small class="tt-st">Cancelled${cl.changes?.[cl.date]?.replacement ? ` → ${esc(fmtDate(cl.changes[cl.date].replacement.date, { weekday: 'short', day: 'numeric', month: 'short' }))}` : ''}</small>` : cl.replacement ? `<small class="tt-st">Replacement${cl.online ? ' · online' : cl.room ? ` · ${esc(cl.room)}` : ''}</small>` : cl.online ? '<small class="tt-st">Online</small>' : cl.kind || cl.room ? `<small>${esc([cl.kind, cl.room].filter(Boolean).join(' · '))}</small>` : ''}</button>`;

  return `
    <section class="course-hero card-parchment tt-hero">
      <div class="ch-title">
        <span class="ch-badge">${icon('timer')}</span>
        <div><p class="eyebrow">Class schedule</p><h2>${now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
          <p class="small muted">${next ? `${mins(next.start) <= nowMin ? 'Now' : 'Next'}: <strong>${esc(classLabel(next))}</strong> at ${fmtTime(next.start)}${next.online ? ' (online)' : next.room ? ' in ' + esc(next.room) : ''}` : todays.length ? 'Classes are done for today.' : 'No classes today.'}</p></div>
        <div class="card-tools"><button class="btn btn-primary btn-sm" data-a="addClass">${icon('plus')} Class</button></div>
      </div>
    </section>
    ${s.classes.length ? `
    <section class="card-parchment tt-card">
      <div class="tt-week"><button class="icon-btn sm" data-a="ttWeek" data-n="-1" aria-label="Previous week">${icon('prev')}</button>
        <button class="btn btn-sm btn-ghost" data-a="ttWeek" data-n="0">${weekLabel}</button>
        <button class="icon-btn sm" data-a="ttWeek" data-n="1" aria-label="Next week">${icon('next')}</button>
        <span class="small muted">${fmtDate(ymd(monday), { day: 'numeric', month: 'short' })} – ${fmtDate(dateFor(days[days.length - 1] ?? 0), { day: 'numeric', month: 'short' })}</span></div>
      <div class="tt-grid" style="--cols:${days.length}" data-from="${from}" data-to="${to}">
        <div class="tt-corner"></div>
        ${days.map((d) => `<div class="tt-day ${dateFor(d) === todayYmd ? 'today' : ''}">${DAYS[d]} <small>${parseYmd(dateFor(d)).getDate()}</small></div>`).join('')}
        <div class="tt-hours">${hours.map((m) => `<span style="top:${pct(m)}%">${fmtTime(`${Math.floor(m / 60)}:00`)}</span>`).join('')}</div>
        ${days.map((d) => `<div class="tt-col ${dateFor(d) === todayYmd ? 'today' : ''}" data-a="addClass" data-day="${d}">
          ${hours.map((m) => `<i class="tt-line" style="top:${pct(m)}%"></i>`).join('')}
          ${dateFor(d) === todayYmd && nowMin > from && nowMin < to ? `<i class="tt-now" style="top:${pct(nowMin)}%"></i>` : ''}
          ${classesOnDate(dateFor(d)).map(block).join('')}</div>`).join('')}
      </div>
      <p class="small muted">Click a class to mark it cancelled or online that day, or to edit it. Click an empty spot in a day to add one.</p>
    </section>` : `<div class="empty-state card-parchment">${icon('timer', 'xl')}<p>Add your weekly classes and they will show up here and on the laptop each day.</p><button class="btn btn-primary" data-a="addClass">${icon('plus')} Add a class</button></div>`}`;
}

/** Add or edit a class. A new class can be added to several weekdays at once. */
export function classModal(cl, preset = {}, date = '') {
  const s = getState();
  const isNew = !cl;
  if (!s.courses.length && isNew) { toast('Add a course first.', { kind: 'error' }); return; }
  cl = cl || { id: uid(), courseId: preset.courseId || s.courses[0]?.id || '', day: preset.day ?? 1, start: preset.start || '09:00', end: preset.end || '10:00', kind: 'Lecture', room: '', title: '' };
  // the date this class was clicked on (else its next one), for "this day only" changes
  if (!isNew && !date) { let d = new Date(); while (d.getDay() !== cl.day) d = addDays(d, 1); date = ymd(d); }
  const ch = (!isNew && cl.changes?.[date]) || {};
  const occ = ch.status || 'usual';
  const rep = ch.replacement || null;
  const upcoming = Object.entries(cl.changes || {}).filter(([d]) => d >= todayStr() && d !== date).sort(([a], [b]) => a.localeCompare(b));
  const occLabel = { cancelled: 'Cancelled', online: 'Online', inperson: 'In person' };
  const dayBox = isNew ? '' : `
    <fieldset class="occ span2"><legend>On ${esc(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }))} only</legend>
      <div class="seg occ-seg">${[['usual', 'As usual'], ['cancelled', 'Cancelled'], [cl.online ? 'inperson' : 'online', cl.online ? 'In person' : 'Online']].map(([v, l]) => `<label class="${occ === v ? 'on' : ''}"><input type="radio" name="occ" value="${v}" ${occ === v ? 'checked' : ''}>${l}</label>`).join('')}</div>
      <div class="occ-rep" ${occ === 'cancelled' ? '' : 'hidden'}>
        <label class="switch"><input type="checkbox" name="rep" ${rep ? 'checked' : ''}><span></span> Replacement class</label>
        <div class="form-grid occ-rep-f" ${rep ? '' : 'hidden'}>
          <label class="field span2"><span>Date</span><input class="input" type="date" name="repDate" value="${esc(rep?.date || '')}"></label>
          <label class="field"><span>Starts</span><input class="input" type="time" name="repStart" value="${esc(rep?.start || cl.start)}"></label>
          <label class="field"><span>Ends</span><input class="input" type="time" name="repEnd" value="${esc(rep?.end || cl.end)}"></label>
          <label class="field"><span>Room</span><input class="input" name="repRoom" value="${esc(rep?.room ?? cl.room ?? '')}"></label>
          <label class="switch"><input type="checkbox" name="repOnline" ${rep?.online ? 'checked' : ''}><span></span> Online</label>
          <label class="field span2 rep-link" ${rep?.online ? '' : 'hidden'}><span>Meeting link</span><input class="input" name="repLink" value="${esc(rep?.link || '')}" placeholder="${esc(cl.link || 'https://meet.google.com/…')}"></label>
        </div>
      </div>
      <label class="field occ-link" ${occ === 'online' ? '' : 'hidden'}><span>Meeting link for that day</span><input class="input" name="occLink" value="${esc(ch.link || '')}" placeholder="${esc(cl.link || 'https://meet.google.com/…')}"></label>
      <label class="field"><span>Note (optional)</span><input class="input" name="occNote" value="${esc(ch.note || '')}" placeholder="e.g. lecturer away, replacement on Friday"></label>
      ${upcoming.length ? `<p class="small muted occ-list">Other changes: ${upcoming.map(([d, c]) => `<span class="chip">${esc(fmtDate(d, { day: 'numeric', month: 'short' }))} · ${occLabel[c.status] || c.status}${c.replacement ? ` → ${esc(fmtDate(c.replacement.date, { day: 'numeric', month: 'short' }))}` : ''} <button type="button" class="occ-rm" data-rm="${d}" aria-label="Undo">×</button></span>`).join(' ')}</p>` : ''}
    </fieldset>`;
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
      <label class="switch span2"><input type="checkbox" name="online" ${cl.online ? 'checked' : ''}><span></span> Always online</label>
      <label class="field span2 cl-link" ${cl.online ? '' : 'hidden'}><span>Meeting link</span><input class="input" name="link" value="${esc(cl.link || '')}" placeholder="https://meet.google.com/… or Zoom / Teams link"></label>
      ${dayBox}
    </div>`,
    onOpen: (r) => {
      const removed = new Set();
      r._removed = removed;
      r.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { removed.add(b.dataset.rm); b.closest('.chip').remove(); } });
      r.addEventListener('change', (e) => {
        if (e.target.name === 'occ') {
          r.querySelectorAll('.occ-seg label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
          r.querySelector('.occ-link').hidden = e.target.value !== 'online';
          r.querySelector('.occ-rep').hidden = e.target.value !== 'cancelled';
        } else if (e.target.name === 'rep') r.querySelector('.occ-rep-f').hidden = !e.target.checked;
        else if (e.target.name === 'repOnline') r.querySelector('.rep-link').hidden = !e.target.checked; else if (e.target.name === 'online') r.querySelector('.cl-link').hidden = !e.target.checked;
        else if (e.target.type === 'radio') r.querySelectorAll('.check-chip').forEach((c) => c.classList.toggle('on', c.querySelector('input').checked));
        else if (e.target.type === 'checkbox') e.target.closest('.check-chip')?.classList.toggle('on', e.target.checked);
      });
    },
    actions: [
      ...(isNew ? [] : [{ label: 'Delete', kind: 'danger', onClick: async () => {
        if (!(await confirmBox('Delete this class?', { okLabel: 'Delete' }))) return false;
        update((st) => (st.classes = st.classes.filter((x) => x.id !== cl.id)));
      } }]),
      { label: 'Cancel', kind: 'ghost' },
      { label: isNew ? 'Add class' : 'Save', kind: 'primary', onClick: (r) => {
        const d = formData(r);
        if (mins(d.end) <= mins(d.start)) { toast('The class must end after it starts.', { kind: 'error' }); return false; }
        const base = { courseId: d.courseId, start: d.start, end: d.end, kind: d.kind, room: d.room.trim(), title: d.title.trim(), online: !!d.online, link: d.online ? (d.link || '').trim() : '' };
        if (isNew) {
          const days = ORDER.filter((x) => d['d' + x]);
          if (!days.length) { toast('Pick at least one day.', { kind: 'error' }); return false; }
          update((st) => days.forEach((day) => st.classes.push({ id: uid(), day, ...base })));
        } else {
          const day = Number(r.querySelector('input[name=day]:checked')?.value ?? cl.day);
          const changes = { ...(cl.changes || {}) };
          r._removed.forEach((x) => delete changes[x]);
          const v = r.querySelector('input[name=occ]:checked')?.value || 'usual';
          if (v === 'usual' && !d.occNote.trim()) delete changes[date];
          else {
            let replacement = null;
            if (v === 'cancelled' && d.rep) {
              if (!d.repDate) { toast('Pick the replacement class’s date.', { kind: 'error' }); return false; }
              if (mins(d.repEnd) <= mins(d.repStart)) { toast('The replacement class must end after it starts.', { kind: 'error' }); return false; }
              replacement = { date: d.repDate, start: d.repStart, end: d.repEnd, room: d.repRoom.trim(), online: !!d.repOnline, link: d.repOnline ? d.repLink.trim() : '' };
            }
            changes[date] = { status: v === 'usual' ? 'note' : v, ...(v === 'online' && d.occLink.trim() ? { link: d.occLink.trim() } : {}), ...(d.occNote.trim() ? { note: d.occNote.trim() } : {}), ...(replacement ? { replacement } : {}) };
          }
          if (day !== cl.day) for (const k of Object.keys(changes)) delete changes[k]; // a different weekday: the old dates no longer apply
          update((st) => { const i = st.classes.findIndex((x) => x.id === cl.id); if (i >= 0) st.classes[i] = { ...cl, ...base, day, changes }; });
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
