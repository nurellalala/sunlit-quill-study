// Courses: one page per course with its tasks, upcoming dates (exams, deadlines) and files.
// Route: #/courses/<courseId>. Files live in the course's folder (see js/vault.js); click one to open it.
import { getState, update, subscribe, byId, folderFor, ensureFolder, forgetCourse } from './store.js';
import { esc, uid, todayStr, countdown, fmtDate, fmtTime, fmtTimeRange, fmtBytes, ymd, meter } from './util.js';
import { icon } from './icons.js';
import { toast, confirmBox, formData } from './ui.js';
import { navigate, current } from './router.js';
import { eventModal, courseModal } from './calendar.js';
import { typeOf, openFile, uploadFiles, linkModal, dl, sortFiles, sortControl, onSortEvent } from './vault.js';
import { blobURL, delBlob } from './db.js';
import { schedulePage, classModal, courseTimes, setWeek } from './schedule.js';
import { overviewPage, semesterAction, bindSemesterDrag, pillCourses } from './semesters.js';
import { studyPage, bindStudy, courseMonthMinutes, fmtStudy } from './studystats.js';

let root;
const TYPE_ICON = { pdf: 'pdf', image: 'image', doc: 'file', note: 'note', link: 'link', media: 'music', other: 'file' };

export function mountCourses(el) {
  root = el;
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('submit', onSubmit);
  el.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.cf-row')) { e.preventDefault(); e.target.click(); }
  });
  // drag files onto the Files card to add them to this course
  el.addEventListener('dragover', (e) => {
    const zone = e.target.closest?.('.cf-files');
    if (zone && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); zone.classList.add('dragging'); }
  });
  el.addEventListener('dragleave', (e) => { const z = e.target.closest?.('.cf-files'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('dragging'); });
  el.addEventListener('drop', (e) => {
    const zone = e.target.closest?.('.cf-files');
    if (!zone) return;
    e.preventDefault();
    zone.classList.remove('dragging');
    if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]);
  });
  bindStudy(el, () => render());
  bindSemesterDrag(el);
  subscribe(() => current().view === 'courses' && render());
}

const onSchedule = () => current().sub === 'schedule';
const onStudy = () => current().sub === 'study';

function selected() {
  const s = getState();
  if (onSchedule() || onStudy()) return null;
  return byId('courses', current().sub) || null;
}

/** The course's folder, created if it is missing (e.g. after an import). */
function courseFolderId(c) {
  let f = folderFor('course', c.id);
  if (!f) update((s) => { f = ensureFolder(s, 'course', c.id, c.name, c.color); });
  return f.id;
}

async function addFiles(list) {
  const c = selected();
  if (c) await uploadFiles(list, courseFolderId(c), shelfTab !== 'all' ? { shelf: shelfTab } : {});
}

/* ---------------- shelves: textbooks, past year papers, notes & other ----------------
 * Each course file sits on a shelf. Until you move it, the shelf is guessed from its name:
 * a month and year (FEB22, Jul 2025, 2024) or "past year / exam / final" → past paper;
 * "edition / textbook / introduction to…", or a big PDF/EPUB with authors in brackets → textbook. */
const SHELVES = [
  { id: 'book', label: 'Textbooks', icon: 'book' },
  { id: 'past', label: 'Past year papers', icon: 'note' },
  { id: 'other', label: 'Notes & other', icon: 'file' },
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = /(?:^|[^a-z])(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s._'-]*(\d{4}|\d{2})(?!\d)/i;
/** The exam sitting in a past paper's name, like {y: 2022, m: 2} for "ISP565 FEB22", or null. */
export function paperDate(name) {
  const n = String(name || '').replace(/\.[a-z0-9]+$/i, '');
  const m = n.match(MONTH_RE);
  if (m) { let y = +m[2]; if (y < 100) y += 2000; return { y, m: MONTHS.indexOf(m[1].toLowerCase()) + 1 }; }
  const y = n.match(/(?:^|[^\d])((?:19|20)\d{2})(?!\d)/);
  return y ? { y: +y[1], m: 0 } : null;
}
export function guessShelf(f) {
  const n = String(f.name || '');
  if (/past\s*(year|paper)|pyq|exam|final|question|quiz|test\b|mid[\s-]?sem/i.test(n) || (MONTH_RE.test(n) && !/edition/i.test(n))) return 'past';
  const bookish = f.kind === 'file' && (/pdf|epub/i.test(f.type || '') || /\.(pdf|epub)$/i.test(n));
  if (/edition|textbook|handbook|introduction to|principles of|fundamentals of|\bguide\b/i.test(n) || (bookish && f.size > 3e6 && /\(.+\)/.test(n))) return 'book';
  return 'other';
}
export const shelfOf = (f) => f.shelf || guessShelf(f);
const MON = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Data Mining … (Ian H. Witten, Eibe Frank).pdf" → title and authors. */
function bookParts(name) {
  const n = name.replace(/\.[a-z0-9]+$/i, '');
  const m = n.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  return m ? { title: m[1], by: m[2] } : { title: n, by: '' };
}
let shelfTab = 'all';

export function render() {
  if (!root) return;
  const s = getState();
  const c = selected();
  const overview = !onSchedule() && !onStudy() && !c;
  const pills = pillCourses();
  if (c && !pills.includes(c)) pills.push(c);
  root.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow">Courses</p><h1>${onSchedule() ? 'Class schedule' : onStudy() ? 'Study time' : c ? esc(c.name) : 'All courses'}</h1></div>
      <div class="row gap wrap">
        <div class="course-pills" role="tablist" aria-label="Courses">
          <button class="course-pill sched ${overview ? 'on' : ''}" data-a="pick" data-id="" role="tab" aria-selected="${overview}">${icon('cap')} All courses</button>
          <button class="course-pill sched ${onSchedule() ? 'on' : ''}" data-a="pick" data-id="schedule" role="tab" aria-selected="${onSchedule()}">${icon('timer')} Schedule</button>
          <button class="course-pill sched ${onStudy() ? 'on' : ''}" data-a="pick" data-id="study" role="tab" aria-selected="${onStudy()}">${icon('chart')} Study time</button>
          ${pills.map((x) => `<button class="course-pill ${x.id === c?.id ? 'on' : ''}" style="--c:${esc(x.color)}" data-a="pick" data-id="${x.id}" role="tab" aria-selected="${x.id === c?.id}"><i></i>${esc(x.code || x.name)}</button>`).join('')}
        </div>
        <button class="btn btn-primary" data-a="addCourse">${icon('plus')} Course</button>
      </div>
    </div>
    ${onSchedule() ? schedulePage() : onStudy() ? studyPage() : c ? coursePage(s, c) : s.courses.length || s.semesters.length ? overviewPage() : `<div class="empty-state card-parchment">${icon('cap', 'xl')}<p>Add your courses to keep their tasks, exam dates and files together.</p><button class="btn btn-primary" data-a="addCourse">${icon('plus')} Add a course</button></div>`}`;
  root.querySelectorAll('img[data-thumb]').forEach(async (img) => { const u = await blobURL(`file:${img.dataset.thumb}`); if (u) img.src = u; });
}

function coursePage(s, c) {
  const today = todayStr();
  const tasks = s.tasks.filter((t) => t.courseId === c.id).sort((a, b) => a.done - b.done || (a.due || '9').localeCompare(b.due || '9'));
  const done = tasks.filter((t) => t.done).length;
  const dates = s.events.filter((e) => e.courseId === c.id).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  const upcoming = dates.filter((e) => !e.done && e.date >= today);
  const past = dates.filter((e) => e.done || e.date < today).reverse().slice(0, 3);
  const next = upcoming[0];
  const folder = folderFor('course', c.id);
  const files = folder ? sortFiles(s.files.filter((f) => f.folderId === folder.id)) : [];
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const ncd = next && countdown(next.date);

  const dateRow = (e) => {
    const cd = countdown(e.date, e.done);
    return `<li class="${e.done ? 'done' : ''}">
      <label class="check"><input type="checkbox" data-a="toggleEv" data-id="${e.id}" ${e.done ? 'checked' : ''}><span></span></label>
      <button class="cd-main" data-a="editEv" data-id="${e.id}"><strong>${esc(e.title)}</strong>
        <small>${fmtDate(e.date)}${e.time ? ' · ' + fmtTimeRange(e.time, e.endTime) : ''}${e.tag ? ' · ' + esc(e.tag) : ''}</small></button>
      <span class="countdown sm cd-${cd.cls}">${cd.text}</span></li>`;
  };

  return `
    <section class="course-hero card-parchment" style="--accent:${esc(c.color)}">
      <div class="ch-title">
        <span class="ch-badge">${icon('cap')}</span>
        <div><p class="eyebrow">${esc(c.code || 'Course')}${s.semesters.find((x) => x.id === c.semesterId) ? ' · ' + esc(s.semesters.find((x) => x.id === c.semesterId).name) : ''}</p><h2>${esc(c.name)}</h2>${c.instructor ? `<p class="small muted">${esc(c.instructor)}</p>` : ''}
          <p class="small ch-times">${icon('timer')} ${courseTimes(c.id) ? esc(courseTimes(c.id)) : 'No classes yet'} <button class="link-btn" data-a="addClass">+ class</button></p></div>
        <div class="card-tools"><button class="icon-btn sm" data-a="editCourse" data-id="${c.id}" aria-label="Edit course">${icon('edit')}</button>
          <button class="icon-btn sm" data-a="delCourse" data-id="${c.id}" aria-label="Delete course">${icon('trash')}</button></div>
      </div>
      <div class="ch-stats">
        <div><span class="ch-num">${done}<small>/${tasks.length}</small></span><span class="ch-lbl">tasks done</span>${meter(pct, { key: `course:${c.id}`, tip: tasks.length ? `${done} of ${tasks.length} tasks done${tasks.length - done ? ` · ${tasks.length - done} left` : ' · all done!'}` : 'No tasks yet', cls: 'm-accent' })}</div>
        <div><span class="ch-num ch-next">${next ? esc(next.title) : '—'}</span><span class="ch-lbl">${next ? `next date · <span class="countdown sm cd-${ncd.cls}">${ncd.text}</span>` : 'no upcoming dates'}</span></div>
        <div><span class="ch-num">${fmtStudy(courseMonthMinutes(c.id))}</span><span class="ch-lbl">studied this month · <button class="link-btn" data-a="pick" data-id="study">see more</button></span></div>
        <div><span class="ch-num">${files.length}</span><span class="ch-lbl">file${files.length === 1 ? '' : 's'}</span></div>
      </div>
    </section>

    <div class="course-layout">
      <div class="course-col">
        <section class="card-parchment cf-card">
          <div class="row between"><h3 class="sec-title sm">${icon('check')} Tasks</h3></div>
          <ul class="task-list">${tasks.map((t) => {
            const cd = t.due ? countdown(t.due, t.done) : null;
            return `<li class="${t.done ? 'done' : ''}"><label class="check"><input type="checkbox" data-a="toggleTask" data-id="${t.id}" ${t.done ? 'checked' : ''}><span></span></label>
              <span class="t-title">${esc(t.title)}</span>${cd ? `<span class="countdown sm cd-${cd.cls}">${cd.text}</span>` : ''}
              <button class="icon-btn xs" data-a="delTask" data-id="${t.id}" aria-label="Delete task">${icon('x')}</button></li>`;
          }).join('') || '<li class="empty-note">No tasks yet.</li>'}</ul>
          <form class="task-add" data-course="${c.id}"><input class="input sm" name="title" placeholder="New task…" required><input class="input sm" type="date" name="due"><button class="btn btn-sm" aria-label="Add task">${icon('plus')}</button></form>
        </section>

        <section class="card-parchment cf-card">
          <div class="row between"><h3 class="sec-title sm">${icon('calendar')} Exams &amp; deadlines</h3>
            <button class="btn btn-sm" data-a="addEv">${icon('plus')} Add date</button></div>
          <ul class="course-dates">${upcoming.map(dateRow).join('') || '<li class="empty-note">Nothing coming up. Add an exam or a deadline to get reminders.</li>'}</ul>
          ${past.length ? `<p class="cf-sub">Earlier</p><ul class="course-dates past">${past.map(dateRow).join('')}</ul>` : ''}
        </section>
      </div>

      <section class="card-parchment cf-card cf-files">
        <div class="row between wrap cf-head"><h3 class="sec-title sm">${icon('folder')} Files</h3>
          <div class="row gap cf-actions">${files.length > 1 ? sortControl() : ''}
            <label class="btn btn-sm btn-primary">${icon('upload')} Upload<input type="file" multiple data-a="upload" hidden></label>
            <button class="btn btn-sm" data-a="addLink">${icon('link')} Link</button>
            <button class="btn btn-sm btn-ghost" data-a="folder" data-id="${folder?.id || ''}" title="Open in Folders">${icon('open')}</button>
          </div></div>
        ${shelvesHtml(files)}
      </section>
    </div>`;
}

function shelvesHtml(files) {
  const on = SHELVES.find((x) => x.id === shelfTab) ? shelfTab : 'all';
  const count = (id) => files.filter((f) => shelfOf(f) === id).length;
  const tabs = `<div class="cf-shelves" role="tablist" aria-label="Shelves">
    <button class="cf-shelf ${on === 'all' ? 'on' : ''}" data-a="shelf" data-id="all" role="tab" aria-selected="${on === 'all'}">All <small>${files.length}</small></button>
    ${SHELVES.map((x) => `<button class="cf-shelf ${on === x.id ? 'on' : ''}" data-a="shelf" data-id="${x.id}" role="tab" aria-selected="${on === x.id}">${icon(x.icon)} ${x.label} <small>${count(x.id)}</small></button>`).join('')}
  </div>`;
  const shown = on === 'all' ? SHELVES : SHELVES.filter((x) => x.id === on);
  const groups = shown.map((x) => {
    let list = files.filter((f) => shelfOf(f) === x.id);
    if (!list.length) return on === 'all' ? '' : `<ul class="cf-list"><li class="cf-empty">${icon('upload', 'lg')}<p>${x.id === 'book' ? 'No textbooks yet. Upload the course textbooks and reference books here.' : x.id === 'past' ? 'No past year papers yet. Upload them here: a month and year in the name (like FEB22) puts them in order.' : 'Nothing here yet. Syllabus, slides, notes and links go here.'}</p></li></ul>`;
    let body;
    if (x.id === 'past') {
      // newest sitting first, grouped by year
      list = list.map((f) => ({ f, d: paperDate(f.name) })).sort((a, b) => (b.d ? b.d.y * 13 + b.d.m : -1) - (a.d ? a.d.y * 13 + a.d.m : -1) || a.f.name.localeCompare(b.f.name));
      const years = [];
      for (const it of list) { const y = it.d ? String(it.d.y) : 'Other'; let g = years.find((z) => z.y === y); if (!g) years.push(g = { y, items: [] }); g.items.push(it); }
      body = `<div class="cf-years">${years.map((g) => `<div class="cf-year"><p class="cf-year-h">${g.y}</p><ul class="cf-list cf-papers">${g.items.map(({ f, d }) => fileRow(f, d && d.m ? `${MON[d.m]} ${d.y}` : '')).join('')}</ul></div>`).join('')}</div>`;
    } else body = `<ul class="cf-list">${list.map((f) => fileRow(f)).join('')}</ul>`;
    return `<div class="cf-group">${on === 'all' ? `<p class="cf-sub cf-group-h">${icon(x.icon)} ${x.label} <small>${list.length}</small></p>` : ''}${body}</div>`;
  }).join('');
  const hint = `<p class="small muted cf-hint">Click a file to open it. Drop files here to add them${on !== 'all' ? ` to ${SHELVES.find((x) => x.id === on).label}` : ''}. Use ${icon('move')} on a file to move it to another shelf.</p>`;
  return tabs + hint + (files.length ? groups : `<ul class="cf-list"><li class="cf-empty">${icon('upload', 'lg')}<p>No files yet. Upload textbooks, past year papers, the syllabus, slides or notes, or drop them here.</p></li></ul>`);
}

/** "ISP565 FEB22.pdf" → "ISP565"; "ISP565 Final FEB22 answers.pdf" → "ISP565 Final answers". The sitting is on the badge. */
function paperTitle(name) {
  const t = name.replace(/\.[a-z0-9]+$/i, '').replace(MONTH_RE, (m) => (/^[^a-z]/i.test(m) ? m[0] : '')).replace(/[\s._-]+/g, ' ').trim();
  return t || 'Exam paper';
}

function fileRow(f, sitting = '') {
  const t = typeOf(f);
  const sh = shelfOf(f);
  const bp = sh === 'book' ? bookParts(f.name) : null;
  const meta = sitting ? `${t === 'link' ? esc(safeHost(f.url)) : fmtBytes(f.size)}` : `${t === 'link' ? esc(safeHost(f.url)) : t === 'note' ? 'Note' : fmtBytes(f.size)} · ${fmtDate(ymd(new Date(f.addedAt)))}`;
  return `<li class="cf-row ${sitting ? 'cf-paper' : ''} ${bp ? 'cf-book' : ''}" data-a="open" data-id="${f.id}" tabindex="0" title="Open ${esc(f.name)}">
    ${sitting ? `<span class="cf-sitting">${esc(sitting.split(' ')[0])}<small>${esc(sitting.split(' ')[1])}</small></span>` : `<span class="cf-icon t-${t}">${t === 'image' ? `<img data-thumb="${f.id}" alt="">` : icon(bp ? 'book' : TYPE_ICON[t])}</span>`}
    <span class="cf-name"><strong>${esc(bp ? bp.title : sitting ? paperTitle(f.name) : f.name)}</strong><small>${bp && bp.by ? `${esc(bp.by)} · ` : ''}${meta}</small></span>
    <span class="cf-tools">
      <span class="icon-btn xs cf-move-wrap" title="Move to another shelf">${icon('move')}<select class="cf-move" data-a="moveShelf" data-id="${f.id}" aria-label="Move ${esc(f.name)} to another shelf">${SHELVES.map((x) => `<option value="${x.id}" ${x.id === sh ? 'selected' : ''}>${x.label}</option>`).join('')}</select></span>
      ${f.kind === 'file' ? `<button class="icon-btn xs" data-a="download" data-id="${f.id}" aria-label="Download ${esc(f.name)}">${icon('download')}</button>` : ''}
      <button class="icon-btn xs" data-a="delFile" data-id="${f.id}" aria-label="Delete ${esc(f.name)}">${icon('trash')}</button>
    </span></li>`;
}

const safeHost = (u) => { try { return new URL(u).hostname; } catch { return u || ''; } };

async function onClick(e) {
  if (onSortEvent(e)) return;
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'INPUT') return;
  const a = el.dataset.a, id = el.dataset.id;
  const c = selected();
  if (a.startsWith('sem') && (await semesterAction(a, id))) return;
  switch (a) {
    case 'pick': return id ? navigate('courses', id) : navigate('courses');
    case 'addClass': {
      if (e.target.closest('.tt-class')) return;
      const preset = { courseId: c?.id };
      if (el.dataset.day != null) {
        // clicked an empty spot in the timetable: start at that half hour
        preset.day = Number(el.dataset.day);
        const g = el.closest('.tt-grid'), r = el.getBoundingClientRect();
        const from = +g.dataset.from, to = +g.dataset.to;
        const m = Math.round((from + ((e.clientY - r.top) / r.height) * (to - from)) / 30) * 30;
        const hm = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
        preset.start = hm(Math.min(m, 22 * 60)); preset.end = hm(Math.min(m, 22 * 60) + 60);
      }
      return classModal(null, preset);
    }
    case 'editClass': e.stopPropagation(); return classModal(getState().classes.find((x) => x.id === id), {}, el.dataset.date || '');
    case 'ttWeek': setWeek(+el.dataset.n); return render();
    case 'addCourse': return courseModal(null, (nc) => navigate('courses', nc.id), el.dataset.sem != null ? { semesterId: el.dataset.sem } : {});
    case 'editCourse': return courseModal(c);
    case 'delCourse': {
      if (!(await confirmBox(`Delete ${c.name} with its classes, tasks and dates? Its folder and files are kept as a custom folder.`))) return;
      update((s) => {
        forgetCourse(s, c.id);
        const f = s.folders.find((x) => x.kind === 'course' && x.refId === c.id);
        if (f) { f.kind = 'custom'; f.refId = null; f.name = c.name; }
      });
      return navigate('courses');
    }
    case 'delTask': return update((s) => (s.tasks = s.tasks.filter((t) => t.id !== id)));
    case 'addEv': return eventModal(null, { courseId: c.id, date: todayStr() });
    case 'editEv': return eventModal(byId('events', id));
    case 'shelf': shelfTab = id; return render();
    case 'open': if (e.target.closest('.cf-move')) return; return openFile(byId('files', id));
    case 'download': {
      e.stopPropagation();
      const f = byId('files', id);
      const url = await blobURL(`file:${id}`);
      return url ? dl(f, url) : import('./livesync.js').then((m) => m.missingFile());
    }
    case 'delFile': {
      e.stopPropagation();
      const f = byId('files', id);
      if (!(await confirmBox(`Delete “${f.name}”?`, { okLabel: 'Delete' }))) return;
      if (f.kind === 'file') { await delBlob(`file:${id}`); delBlob(`ann:${id}`).catch(() => {}); }
      return update((s) => (s.files = s.files.filter((x) => x.id !== id)));
    }
    case 'addLink': return linkModal(courseFolderId(c));
    case 'folder': return navigate('vault', id);
  }
}

function onChange(e) {
  if (onSortEvent(e)) return;
  const a = e.target.dataset.a, id = e.target.dataset.id;
  if (a === 'toggleTask') update((s) => { const t = s.tasks.find((x) => x.id === id); if (t) t.done = e.target.checked; });
  if (a === 'toggleEv') update((s) => { const ev = s.events.find((x) => x.id === id); if (ev) ev.done = e.target.checked; });
  if (a === 'moveShelf') { const v = e.target.value; update((s) => { const f = s.files.find((x) => x.id === id); if (f) f.shelf = v; }); return; }
  if (a === 'upload' && e.target.files.length) { addFiles([...e.target.files]); e.target.value = ''; }
}

function onSubmit(e) {
  const f = e.target.closest('.task-add');
  if (!f) return;
  e.preventDefault();
  const d = formData(f);
  if (!d.title.trim()) return;
  update((s) => s.tasks.push({ id: uid(), courseId: f.dataset.course, title: d.title.trim(), due: d.due, done: false }));
}
