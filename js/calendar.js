// Calendar (month/week), Important Date Tracker with countdowns and reminder lead-times,
// and the Course & Task overview.
import { getState, update, subscribe, byId, ensureFolder, folderFor, CATEGORIES, TAGS, LEAD_PRESETS, leadLabel } from './store.js';
import { esc, uid, ymd, parseYmd, addDays, todayStr, countdown, fmtDate, fmtTime } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';
import { navigate, current } from './router.js';
import { enableNotifications, disableNotifications, notifPermission, checkReminders } from './reminders.js';

let root;
const ui = { mode: 'month', cursor: new Date(), selected: todayStr(), tag: 'All', status: 'upcoming' };

export function mountCalendar(el) {
  root = el;
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('submit', onSubmit);
  subscribe(() => current().view === 'calendar' && render());
}

const weekStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function itemsOn(date) {
  const s = getState();
  const evs = s.events.filter((e) => e.date === date).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const tasks = s.tasks.filter((t) => t.due === date);
  return { evs, tasks };
}

export function render() {
  if (!root) return;
  const s = getState();
  const title = ui.mode === 'month'
    ? ui.cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : `Week of ${weekStart(ui.cursor).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const perm = notifPermission();
  const notifOn = s.settings.notifications;
  root.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow">Calendar &amp; Important Dates</p><h1>${esc(title)}</h1></div>
      <div class="row gap wrap">
        <div class="seg"><button class="${ui.mode === 'month' ? 'on' : ''}" data-a="mode" data-v="month">Month</button><button class="${ui.mode === 'week' ? 'on' : ''}" data-a="mode" data-v="week">Week</button></div>
        <div class="row"><button class="icon-btn" data-a="prev" aria-label="Previous">${icon('chevL')}</button>
          <button class="btn btn-sm btn-ghost" data-a="today">Today</button>
          <button class="icon-btn" data-a="next" aria-label="Next">${icon('chevR')}</button></div>
        <button class="btn ${notifOn ? 'btn-emerald' : ''}" data-a="notif" title="Browser permission: ${perm}">${icon('bell')} ${notifOn ? (perm === 'granted' ? 'Notifications on' : 'In-app reminders') : 'Enable reminders'}</button>
        <button class="btn btn-primary" data-a="add">${icon('plus')} Add date</button>
      </div>
    </div>
    <div class="cal-layout">
      <div class="cal-main card-parchment">${ui.mode === 'month' ? month() : week()}
        <div class="legend">${Object.entries(CATEGORIES).map(([, c]) => `<span><i style="background:${c.color}"></i>${c.label}</span>`).join('')}<span><i class="task-dot"></i>Course task</span></div>
      </div>
      <div class="cal-side">
        ${agenda()}
        ${tracker()}
      </div>
    </div>
    ${courses()}`;
}

function cell(date, outside) {
  const { evs, tasks } = itemsOn(date);
  const all = [
    ...evs.map((e) => `<span class="pill ${e.done ? 'done' : ''}" style="--c:${CATEGORIES[e.category]?.color || '#c9a25e'}">${e.important ? '◆ ' : ''}${e.time ? `<b>${fmtTime(e.time).replace(/\s?[AP]M/i, (m) => m.trim()[0].toLowerCase())}</b> ` : ''}${esc(e.title)}</span>`),
    ...tasks.map((t) => `<span class="pill task ${t.done ? 'done' : ''}" style="--c:${byId('courses', t.courseId)?.color || '#8a6a30'}">☐ ${esc(t.title)}</span>`),
  ];
  const cls = [date === todayStr() && 'today', date === ui.selected && 'selected', outside && 'outside', all.length && 'has'].filter(Boolean).join(' ');
  return `<button class="day ${cls}" data-a="day" data-d="${date}" aria-label="${fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}, ${all.length} items">
    <span class="dnum">${parseYmd(date).getDate()}</span>
    <span class="pills">${all.slice(0, 3).join('')}${all.length > 3 ? `<span class="more">+${all.length - 3} more</span>` : ''}</span>
    <span class="dots">${evs.slice(0, 5).map((e) => `<i style="background:${CATEGORIES[e.category]?.color}"></i>`).join('')}</span>
  </button>`;
}

function month() {
  const first = new Date(ui.cursor.getFullYear(), ui.cursor.getMonth(), 1);
  const start = weekStart(first);
  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i >= 35 && d.getMonth() !== first.getMonth()) break;
    days.push(cell(ymd(d), d.getMonth() !== first.getMonth()));
  }
  return `<div class="month-grid"><div class="wk-head">${WEEKDAYS.map((d) => `<span>${d}</span>`).join('')}</div><div class="days">${days.join('')}</div></div>`;
}

function week() {
  const start = weekStart(ui.cursor);
  return `<div class="week-grid">${Array.from({ length: 7 }, (_, i) => {
    const d = ymd(addDays(start, i));
    const { evs, tasks } = itemsOn(d);
    return `<div class="wcol ${d === todayStr() ? 'today' : ''} ${d === ui.selected ? 'selected' : ''}">
      <button class="wcol-head" data-a="day" data-d="${d}"><span>${WEEKDAYS[i]}</span><strong>${parseYmd(d).getDate()}</strong></button>
      <div class="wcol-body">
        ${evs.map((e) => `<button class="wev ${e.done ? 'done' : ''}" style="--c:${CATEGORIES[e.category]?.color}" data-a="edit" data-id="${e.id}">
          ${e.time ? `<small>${fmtTime(e.time)}</small>` : ''}<span>${e.important ? '◆ ' : ''}${esc(e.title)}</span></button>`).join('')}
        ${tasks.map((t) => `<div class="wev task ${t.done ? 'done' : ''}" style="--c:${byId('courses', t.courseId)?.color || '#8a6a30'}"><span>☐ ${esc(t.title)}</span></div>`).join('')}
        <button class="wadd" data-a="add" data-d="${d}" aria-label="Add on ${fmtDate(d)}">${icon('plus')}</button>
      </div></div>`;
  }).join('')}</div>`;
}

function agenda() {
  const { evs, tasks } = itemsOn(ui.selected);
  return `<section class="card-parchment agenda">
    <div class="row between"><h3>${fmtDate(ui.selected, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
      <button class="btn btn-sm" data-a="add" data-d="${ui.selected}">${icon('plus')} Add</button></div>
    <ul class="agenda-list">
      ${evs.map((e) => `<li class="${e.done ? 'done' : ''}">
        <label class="check"><input type="checkbox" data-a="toggleEv" data-id="${e.id}" ${e.done ? 'checked' : ''}><span></span></label>
        <button class="ag-main" data-a="edit" data-id="${e.id}">
          <strong>${esc(e.title)}</strong>
          <small>${e.time ? fmtTime(e.time) + ' · ' : ''}<span class="cat-dot" style="--c:${CATEGORIES[e.category]?.color}"></span>${CATEGORIES[e.category]?.label || ''}${e.courseId ? ' · ' + esc(byId('courses', e.courseId)?.code || '') : ''}</small>
        </button>
        ${e.leads?.length ? `<span class="bell" title="${e.leads.map(leadLabel).join(', ')}">${icon('bell')}${e.leads.length}</span>` : ''}
      </li>`).join('')}
      ${tasks.map((t) => `<li class="${t.done ? 'done' : ''}"><label class="check"><input type="checkbox" data-a="toggleTask" data-id="${t.id}" ${t.done ? 'checked' : ''}><span></span></label>
        <div class="ag-main"><strong>${esc(t.title)}</strong><small>Task · ${esc(byId('courses', t.courseId)?.name || '')}</small></div></li>`).join('')}
      ${!evs.length && !tasks.length ? '<li class="empty-note">A quiet day. Perfect for reading.</li>' : ''}
    </ul>
  </section>`;
}

function tracker() {
  const s = getState();
  const today = todayStr();
  let list = s.events.filter((e) => e.important);
  if (ui.tag !== 'All') list = list.filter((e) => e.tag === ui.tag);
  if (ui.status === 'upcoming') list = list.filter((e) => !e.done && e.date >= today);
  if (ui.status === 'overdue') list = list.filter((e) => !e.done && e.date < today);
  if (ui.status === 'done') list = list.filter((e) => e.done);
  list.sort((a, b) => (ui.status === 'done' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  const overdueN = s.events.filter((e) => e.important && !e.done && e.date < today).length;
  return `<section class="card-parchment tracker">
    <div class="row between"><h3>Important Date Tracker</h3>${overdueN ? `<span class="badge danger">${overdueN} overdue</span>` : ''}</div>
    <div class="chip-row tight">${['All', ...TAGS].map((t) => `<button class="chip sm ${ui.tag === t ? 'on' : ''}" data-a="tag" data-v="${t}">${t}</button>`).join('')}</div>
    <div class="seg sm">${[['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['done', 'Completed'], ['all', 'All']].map(([k, l]) => `<button class="${ui.status === k ? 'on' : ''}" data-a="status" data-v="${k}">${l}</button>`).join('')}</div>
    <ol class="timeline">${list.map((e) => {
      const cd = countdown(e.date, e.done);
      return `<li class="${e.done ? 'done' : ''}">
        <label class="check"><input type="checkbox" data-a="toggleEv" data-id="${e.id}" ${e.done ? 'checked' : ''}><span></span></label>
        <button class="tl-main" data-a="edit" data-id="${e.id}">
          <strong>${esc(e.title)}</strong>
          <small>${fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}${e.time ? ' · ' + fmtTime(e.time) : ''}</small>
          <span class="row gap-xs">${e.tag ? `<span class="badge tag-${e.tag.split(' ')[0].toLowerCase()}">${esc(e.tag)}</span>` : ''}
          ${e.leads?.length ? `<span class="badge ghost" title="${e.leads.map(leadLabel).join(', ')}">${icon('bell')} ${e.leads.length}</span>` : ''}</span>
        </button>
        <span class="countdown cd-${cd.cls}">${cd.text}</span>
      </li>`;
    }).join('') || '<li class="empty-note">Nothing here.</li>'}</ol>
  </section>`;
}

function courses() {
  const s = getState();
  const today = todayStr();
  return `<section class="courses-sec">
    <div class="row between"><h2 class="sec-title">Courses &amp; Tasks</h2><button class="btn" data-a="addCourse">${icon('plus')} Course</button></div>
    <div class="course-grid">${s.courses.map((c) => {
      const tasks = s.tasks.filter((t) => t.courseId === c.id).sort((a, b) => a.done - b.done || (a.due || '9').localeCompare(b.due || '9'));
      const done = tasks.filter((t) => t.done).length;
      const next = s.events.filter((e) => e.courseId === c.id && !e.done && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
      const folder = folderFor('course', c.id);
      const nFiles = folder ? s.files.filter((f) => f.folderId === folder.id).length : 0;
      return `<article class="course-card card-parchment" style="--accent:${esc(c.color)}">
        <header><div><p class="eyebrow">${esc(c.code || 'Course')}</p><h3>${esc(c.name)}</h3>${c.instructor ? `<p class="small muted">${esc(c.instructor)}</p>` : ''}</div>
          <div class="card-tools"><button class="icon-btn sm" data-a="editCourse" data-id="${c.id}" aria-label="Edit course">${icon('edit')}</button>
          <button class="icon-btn sm" data-a="delCourse" data-id="${c.id}" aria-label="Delete course">${icon('trash')}</button></div></header>
        <div class="progress"><i style="width:${tasks.length ? (done / tasks.length) * 100 : 0}%"></i></div>
        <p class="small muted">${done}/${tasks.length} tasks done${next ? ` · next: <strong>${esc(next.title)}</strong> <span class="countdown cd-${countdown(next.date).cls}">${countdown(next.date).text}</span>` : ''}</p>
        <ul class="task-list">${tasks.map((t) => {
          const cd = t.due ? countdown(t.due, t.done) : null;
          return `<li class="${t.done ? 'done' : ''}"><label class="check"><input type="checkbox" data-a="toggleTask" data-id="${t.id}" ${t.done ? 'checked' : ''}><span></span></label>
            <span class="t-title">${esc(t.title)}</span>${cd ? `<span class="countdown sm cd-${cd.cls}">${cd.text}</span>` : ''}
            <button class="icon-btn xs" data-a="delTask" data-id="${t.id}" aria-label="Delete task">${icon('x')}</button></li>`;
        }).join('')}</ul>
        <form class="task-add" data-course="${c.id}"><input class="input sm" name="title" placeholder="New task…" required><input class="input sm" type="date" name="due"><button class="btn btn-sm" aria-label="Add task">${icon('plus')}</button></form>
        <footer><button class="btn btn-sm btn-ghost" data-a="folder" data-id="${folder?.id || ''}">${icon('folder')} Folder · ${nFiles}</button>
          <button class="btn btn-sm btn-ghost" data-a="add" data-course="${c.id}">${icon('calendar')} Add date</button></footer>
      </article>`;
    }).join('') || `<div class="empty-state card-parchment">${icon('book', 'xl')}<p>Add your courses to track tasks, deadlines and a folder for each.</p></div>`}</div>
  </section>`;
}

/* ---------------- Event editor ---------------- */
export function eventModal(ev, preset = {}) {
  const s = getState();
  const isNew = !ev;
  ev = ev || { id: uid(), title: '', date: preset.date || ui.selected || todayStr(), time: '', category: preset.courseId ? 'submission' : 'study', important: false, tag: '', courseId: preset.courseId || '', bookId: '', notes: '', done: false, leads: [{ v: 1, u: 'd' }] };
  let leads = ev.leads.map((l) => ({ ...l }));
  const leadsHtml = () => `
    <div class="chip-row">${LEAD_PRESETS.map((p) => `<label class="chip check-chip ${leads.some((l) => l.v === p.v && l.u === p.u) ? 'on' : ''}"><input type="checkbox" data-lead="${p.v}${p.u}" ${leads.some((l) => l.v === p.v && l.u === p.u) ? 'checked' : ''}>${p.label}</label>`).join('')}</div>
    <div class="chip-row">${leads.filter((l) => !LEAD_PRESETS.some((p) => p.v === l.v && p.u === l.u)).map((l) => `<span class="chip on">${leadLabel(l)} <button type="button" class="chip-x" data-rmlead="${l.v}${l.u}" aria-label="Remove">×</button></span>`).join('')}</div>
    <div class="row gap"><span class="small">Custom:</span><input class="input sm" type="number" min="1" style="width:5rem" data-custom-v placeholder="2"><select class="input sm" data-custom-u><option value="h">hours before</option><option value="d">days before</option></select>
      <button type="button" class="btn btn-sm" data-addlead>Add</button></div>`;
  const m = modal({
    title: isNew ? 'Add a date' : 'Edit date',
    wide: true,
    body: `<div class="form-grid">
      <label class="field span2"><span>Title</span><input class="input" name="title" value="${esc(ev.title)}" placeholder="e.g. Organic Chemistry final" autofocus></label>
      <label class="field"><span>Date</span><input class="input" type="date" name="date" value="${esc(ev.date)}"></label>
      <label class="field"><span>Time (optional)</span><input class="input" type="time" name="time" value="${esc(ev.time)}"></label>
      <label class="field"><span>Type</span><select class="input" name="category">${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}" ${k === ev.category ? 'selected' : ''}>${c.label}</option>`).join('')}</select></label>
      <label class="field"><span>Course</span><select class="input" name="courseId"><option value="">—</option>${s.courses.map((c) => `<option value="${c.id}" ${c.id === ev.courseId ? 'selected' : ''}>${esc(c.code ? c.code + ' · ' : '')}${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Book</span><select class="input" name="bookId"><option value="">—</option>${s.books.map((b) => `<option value="${b.id}" ${b.id === ev.bookId ? 'selected' : ''}>${esc(b.title)}</option>`).join('')}</select></label>
      <div class="field"><span>Important date</span>
        <div class="row gap"><label class="switch"><input type="checkbox" name="important" ${ev.important ? 'checked' : ''}><span></span> Track</label>
        <select class="input sm" name="tag"><option value="">Tag…</option>${TAGS.map((t) => `<option ${t === ev.tag ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <div class="field span2"><span>${icon('bell')} Reminders</span><div class="leads">${leadsHtml()}</div>
        <p class="muted small">Without a time, reminders are based on 9:00 AM that day.</p></div>
      <label class="field span2"><span>Notes</span><textarea class="input" rows="2" name="notes">${esc(ev.notes)}</textarea></label>
    </div>`,
    onOpen: (r) => {
      const box = r.querySelector('.leads');
      const repaint = () => (box.innerHTML = leadsHtml());
      box.addEventListener('change', (e) => {
        const k = e.target.dataset.lead;
        if (!k) return;
        const v = parseInt(k), u = k.slice(-1);
        leads = e.target.checked ? [...leads, { v, u }] : leads.filter((l) => !(l.v === v && l.u === u));
        repaint();
      });
      box.addEventListener('click', (e) => {
        if (e.target.dataset.rmlead) {
          const k = e.target.dataset.rmlead;
          leads = leads.filter((l) => `${l.v}${l.u}` !== k);
          repaint();
        }
        if (e.target.closest('[data-addlead]')) {
          const v = Number(box.querySelector('[data-custom-v]').value);
          const u = box.querySelector('[data-custom-u]').value;
          if (v > 0 && !leads.some((l) => l.v === v && l.u === u)) { leads.push({ v, u }); repaint(); }
        }
      });
      // Picking a tag implies "important"; suggest tag from category.
      r.querySelector('[name=tag]').addEventListener('change', (e) => { if (e.target.value) r.querySelector('[name=important]').checked = true; });
      r.querySelector('[name=category]').addEventListener('change', (e) => {
        const map = { exam: 'Exam', submission: 'Course Deadline', milestone: 'Book Milestone', personal: 'Personal' };
        const tagSel = r.querySelector('[name=tag]');
        if (!tagSel.value && map[e.target.value]) tagSel.value = map[e.target.value];
      });
    },
    actions: [
      ...(isNew ? [] : [{ label: 'Delete', kind: 'danger', onClick: async () => { if (await confirmBox(`Delete “${ev.title}”?`)) update((st) => (st.events = st.events.filter((x) => x.id !== ev.id))); } }]),
      { label: 'Cancel', kind: 'ghost' },
      {
        label: isNew ? 'Add date' : 'Save', kind: 'primary',
        onClick: (r) => {
          const d = formData(r.querySelector('.form-grid'));
          delete d.undefined;
          if (!d.title.trim() || !d.date) { toast('A title and date are needed.', { kind: 'error' }); return false; }
          const next = { ...ev, title: d.title.trim(), date: d.date, time: d.time, category: d.category, courseId: d.courseId, bookId: d.bookId, important: d.important || !!d.tag, tag: d.tag, notes: d.notes, leads };
          update((st) => {
            const i = st.events.findIndex((x) => x.id === ev.id);
            if (i >= 0) st.events[i] = next; else st.events.push(next);
          });
          ui.selected = next.date;
          if (leads.length && !getState().settings.notifications) {
            toast('Turn on reminders to be notified before this date.', { title: 'Reminder set', actions: [{ label: 'Enable', onClick: enableNotifications }] });
          }
          setTimeout(checkReminders, 200);
        },
      },
    ],
  });
  return m;
}

function courseModal(c) {
  const isNew = !c;
  c = c || { id: uid(), name: '', code: '', instructor: '', color: '#6cb89a' };
  modal({
    title: isNew ? 'Add a course' : 'Edit course',
    body: `<div class="form-grid">
      <label class="field span2"><span>Course name</span><input class="input" name="name" value="${esc(c.name)}" autofocus></label>
      <label class="field"><span>Code</span><input class="input" name="code" value="${esc(c.code)}" placeholder="HIST 101"></label>
      <label class="field"><span>Colour</span><input class="input" type="color" name="color" value="${esc(c.color)}"></label>
      <label class="field span2"><span>Instructor</span><input class="input" name="instructor" value="${esc(c.instructor)}"></label></div>
      ${isNew ? '<p class="muted small">A folder for this course will be created automatically.</p>' : ''}`,
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: isNew ? 'Add course' : 'Save', kind: 'primary',
        onClick: (r) => {
          const d = formData(r);
          if (!d.name.trim()) { toast('Name the course.', { kind: 'error' }); return false; }
          update((s) => {
            const next = { ...c, ...d, name: d.name.trim() };
            const i = s.courses.findIndex((x) => x.id === c.id);
            if (i >= 0) s.courses[i] = next; else s.courses.push(next);
            const f = ensureFolder(s, 'course', c.id, next.name, next.color);
            f.color = next.color;
          });
        },
      },
    ],
  });
}

/* ---------------- Events ---------------- */
async function onClick(e) {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const a = el.dataset.a, id = el.dataset.id;
  if (el.tagName === 'INPUT') return; // checkboxes handled in change
  switch (a) {
    case 'mode': ui.mode = el.dataset.v; return render();
    case 'prev': case 'next': {
      const dir = a === 'prev' ? -1 : 1;
      ui.cursor = ui.mode === 'month' ? new Date(ui.cursor.getFullYear(), ui.cursor.getMonth() + dir, 1) : addDays(ui.cursor, 7 * dir);
      return render();
    }
    case 'today': ui.cursor = new Date(); ui.selected = todayStr(); return render();
    case 'day':
      if (ui.selected === el.dataset.d && e.detail === 2) return eventModal(null, { date: el.dataset.d });
      ui.selected = el.dataset.d; return render();
    case 'add': return eventModal(null, { date: el.dataset.d || ui.selected, courseId: el.dataset.course });
    case 'edit': return eventModal(byId('events', id));
    case 'tag': ui.tag = el.dataset.v; return render();
    case 'status': ui.status = el.dataset.v; return render();
    case 'notif': return getState().settings.notifications ? (disableNotifications(), toast('Reminders paused.', { timeout: 2500 })) : enableNotifications();
    case 'addCourse': return courseModal(null);
    case 'editCourse': return courseModal(byId('courses', id));
    case 'delCourse': {
      const c = byId('courses', id);
      if (!(await confirmBox(`Delete ${c.name} and its tasks? Its folder and files are kept as a custom folder.`))) return;
      update((s) => {
        s.courses = s.courses.filter((x) => x.id !== id);
        s.tasks = s.tasks.filter((t) => t.courseId !== id);
        s.events.forEach((ev) => { if (ev.courseId === id) ev.courseId = ''; });
        const f = s.folders.find((x) => x.kind === 'course' && x.refId === id);
        if (f) { f.kind = 'custom'; f.refId = null; f.name = c.name; }
      });
      return;
    }
    case 'delTask': return update((s) => (s.tasks = s.tasks.filter((t) => t.id !== id)));
    case 'folder': return navigate('vault', id);
  }
}

function onChange(e) {
  const a = e.target.dataset.a, id = e.target.dataset.id;
  if (a === 'toggleEv') update((s) => { const ev = s.events.find((x) => x.id === id); if (ev) ev.done = e.target.checked; });
  if (a === 'toggleTask') update((s) => { const t = s.tasks.find((x) => x.id === id); if (t) t.done = e.target.checked; });
}

function onSubmit(e) {
  const f = e.target.closest('.task-add');
  if (!f) return;
  e.preventDefault();
  const d = formData(f);
  if (!d.title.trim()) return;
  update((s) => s.tasks.push({ id: uid(), courseId: f.dataset.course, title: d.title.trim(), due: d.due, done: false }));
}
