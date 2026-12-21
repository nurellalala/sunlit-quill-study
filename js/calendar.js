// Calendar (month/week), Important Date Tracker with countdowns and reminder lead-times,
// and course tasks on the grid (the course pages themselves are in js/courses.js).
import { getState, update, subscribe, byId, ensureFolder, folderFor, CATEGORIES, TAGS, LEAD_PRESETS, leadLabel, forgetCourse } from './store.js';
import { pickAndImport } from './ics.js';
import { googleOn, syncCalendar, isConnected as gConnected, clientId as gClientId } from './google.js';
import { esc, uid, ymd, parseYmd, addDays, todayStr, countdown, fmtDate, fmtTime, fmtTimeRange } from './util.js';
// short time for the small month pills: 8:00a–10:00a style where the clock uses AM/PM
const tShort = (t) => fmtTime(t).replace(/\s?[AP]M/i, (m) => m.trim()[0].toLowerCase());
const tSpan = (x) => (x.time ? (x.endTime && x.endTime !== x.time ? `${tShort(x.time)}–${tShort(x.endTime)}` : tShort(x.time)) : '');
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';
import { currentSemester, BREAKS, breakOn, studyStart, semesterOn } from './semesters.js';
import { hijri, hijriRange, hijriLabel, hijriSupported, hijriOn, hijriAdjust, islamicDay } from './hijri.js';
import { navigate, current } from './router.js';
import { haidCard, haidAction, haidDay } from './haid.js';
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

/* Events over several days (an end date after the start) are drawn as one connected bar. */
const isMulti = (e) => !!e.endDate && e.endDate > e.date;
const covers = (it, d) => it.date <= d && d <= it.end;
const MAX_LANES = 3;
const dayCount = (a, z) => Math.round((parseYmd(z) - parseYmd(a)) / 864e5) + 1;
export const rangeLabel = (e, opts = { month: 'short', day: 'numeric' }) => (isMulti(e) ? `${fmtDate(e.date, opts)} – ${fmtDate(e.endDate, opts)}` : fmtDate(e.date, opts));

/* Colours: a date that belongs to a course wears the course's colour (the same as its folder);
   a Google calendar named after a course (its code or name) does too. Anything else keeps its type's colour. */
const norm = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); // 'MAT 530' = 'mat530'
function courseForCal(name) {
  const n = norm(name);
  return n ? getState().courses.find((c) => (c.code && norm(c.code) === n) || norm(c.name) === n) || null : null;
}
/* a course named in an event's title ("MAT560 Lecture", "Test 1 — Discrete Maths"): its code, or its full name */
export function courseInText(text) {
  const n = norm(text);
  if (!n) return null;
  let best = null, len = 0;
  for (const c of getState().courses) {
    for (const k of [norm(c.code), norm(c.name)]) if (k.length >= 4 && k.length > len && n.includes(k)) { best = c; len = k.length; }
  }
  return best;
}
const evCourse = (e) => (e.courseId ? byId('courses', e.courseId) : courseInText(e.title));
const evColor = (e) => evCourse(e)?.color || CATEGORIES[e.category]?.color || '#c9a25e';
const gCourse = (g) => courseForCal(g.cal) || courseInText(g.title);
const gColor = (g) => gCourse(g)?.color || g.color || '#4285f4';

/* Breaks: a course's Google events that look like classes are hidden on holidays and breaks; from the
   study break on only the final papers stay. Tests, quizzes and deadlines still show during a break. */
const FINAL = /\b(final|exam|examination|peperiksaan|paper|kertas)\b/i;
const ASSESS = /\b(final|exam|examination|peperiksaan|paper|kertas|test|quiz|kuiz|ujian|assignment|tugasan|due|deadline|submi\w*|project|projek|presentation|pembentangan|viva)\b/i;
function gShown(g, date) {
  const c = gCourse(g);
  if (!c) return true;
  const sem = semesterOn(date, getState().semesters.find((x) => x.id === c.semesterId));
  if (!sem) return true;
  const st = studyStart(sem);
  if (st && date >= st) return FINAL.test(g.title);
  return !breakOn(sem, date) || ASSESS.test(g.title);
}
/** Breaks of every semester touching from..to, as bars. */
const breakItems = (from, to) => getState().semesters.flatMap((m) => (m.breaks || []).filter((b) => b.start && b.start <= to && (b.end || b.start) >= from)
  .map((b) => ({ kind: 'brk', id: b.id, title: b.name || BREAKS[b.kind]?.label || 'Break', date: b.start, end: b.end || b.start, color: BREAKS[b.kind]?.color || '#999' })));

/** Multi-day items (your dates + Google events) touching from..to, each given a lane (row) so bars line up. */
function spanItems(from, to) {
  const s = getState();
  const items = [
    ...s.events.filter(isMulti).filter((e) => e.date <= to && e.endDate >= from).map((e) => ({ kind: 'ev', id: e.id, title: e.title, date: e.date, end: e.endDate, time: e.time, color: evColor(e), done: e.done, important: e.important })),
    ...breakItems(from, to),
    ...(s.googleEvents || []).filter(isMulti).filter((g) => g.date <= to && g.endDate >= from && gShown(g, g.date)).map((g) => ({ kind: 'g', id: g.id, title: g.title, date: g.date, end: g.endDate, time: g.time, color: gColor(g), link: g.link, cal: g.cal })),
  ].sort((a, z) => a.date.localeCompare(z.date) || z.end.localeCompare(a.end) || a.title.localeCompare(z.title));
  const laneEnd = [];
  for (const it of items) {
    let l = laneEnd.findIndex((end) => end < it.date);
    if (l < 0) { l = laneEnd.length; laneEnd.push(''); }
    laneEnd[l] = it.end;
    it.lane = l;
  }
  return items;
}

/** One piece of a bar on one day. Rounded where the event starts/ends; joined to the next day otherwise. */
function spanPiece(it, date, { rowStart, rowEnd, cls = 'pill' }) {
  const start = date === it.date, end = date === it.end;
  const from = start || date === rowStart, to = end || date === rowEnd;
  const n = dayCount(it.date, date), total = dayCount(it.date, it.end);
  const attrs = it.kind === 'g' ? `data-a="glink" data-href="${esc(it.link)}"` : it.kind === 'brk' ? '' : `data-a="edit" data-id="${it.id}"`;
  return `<span class="${cls} span ${it.kind === 'brk' ? 'brk' : ''} ${start ? 'start' : ''} ${end ? 'end' : ''} ${from ? 'from' : 'join-l'} ${to ? 'to' : 'join-r'} ${it.done ? 'done' : ''}" style="--c:${it.color}" ${attrs}
    title="${esc(it.title)} · ${esc(rangeLabel({ date: it.date, endDate: it.end }))} (day ${n} of ${total})"><span class="sp-t">${it.important ? '◆ ' : ''}${esc(it.title)}</span><small class="sp-n">day ${n}/${total}</small></span>`;
}

function itemsOn(date) {
  const s = getState();
  const evs = s.events.filter((e) => e.date === date && !isMulti(e)).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const tasks = s.tasks.filter((t) => t.due === date);
  const gevs = googleOn(date).filter((g) => gShown(g, date));
  return { evs, tasks, gevs, iday: islamicDay(date, gevs.map((g) => g.title)) };
}

export function render() {
  if (!root) return;
  const s = getState();
  const title = ui.mode === 'month'
    ? ui.cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : `Week of ${weekStart(ui.cursor).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const visFrom = ui.mode === 'month' ? ymd(new Date(ui.cursor.getFullYear(), ui.cursor.getMonth(), 1)) : ymd(weekStart(ui.cursor));
  const visTo = ui.mode === 'month' ? ymd(new Date(ui.cursor.getFullYear(), ui.cursor.getMonth() + 1, 0)) : ymd(addDays(weekStart(ui.cursor), 6));
  const hjSel = hijriSupported() ? `<select class="hj-select" data-a="hijri" aria-label="Hijri dates">
      <option value="off" ${hijriOn() ? '' : 'selected'}>Hijri off</option>
      ${[-2, -1, 0, 1, 2].map((v) => `<option value="${v}" ${hijriOn() && hijriAdjust() === v ? 'selected' : ''}>Hijri${v ? ` ${v > 0 ? '+' : '−'}${Math.abs(v)} day${Math.abs(v) > 1 ? 's' : ''}` : ''}</option>`).join('')}
    </select>` : '';
  const perm = notifPermission();
  const notifOn = s.settings.notifications;
  root.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow">Calendar &amp; Important Dates</p><h1>${esc(title)}</h1><p class="hj-line">${hijriOn() ? `<span>${esc(hijriRange(visFrom, visTo))}</span>` : ''}${hjSel}</p></div>
      <div class="row gap wrap">
        <div class="seg"><button class="${ui.mode === 'month' ? 'on' : ''}" data-a="mode" data-v="month">Month</button><button class="${ui.mode === 'week' ? 'on' : ''}" data-a="mode" data-v="week">Week</button></div>
        <div class="row"><button class="icon-btn" data-a="prev" aria-label="Previous">${icon('chevL')}</button>
          <button class="btn btn-sm btn-ghost" data-a="today">Today</button>
          <button class="icon-btn" data-a="next" aria-label="Next">${icon('chevR')}</button></div>
        <button class="btn ${notifOn ? 'btn-emerald' : ''}" data-a="notif" title="Browser permission: ${perm}">${icon('bell')} ${notifOn ? (perm === 'granted' ? 'Notifications on' : 'In-app reminders') : 'Enable reminders'}</button>
        <button class="btn" data-a="gsync" title="Copy your dates to Google Calendar and show your Google events here">${icon('calendar')} ${s.googleEvents?.length || gConnected('calendar') ? 'Sync Google' : 'Google Calendar'}</button>
        <button class="btn" data-a="icsIn" title="Import dates from a Google Calendar export (.ics or .zip), no sign-in needed">${icon('upload')} Import .ics</button>
        <button class="btn btn-primary" data-a="add">${icon('plus')} Add date</button>
      </div>
    </div>
    <div class="cal-layout">
      <div class="cal-main card-parchment">${ui.mode === 'month' ? month() : week()}
        ${legend(visFrom, visTo)}
      </div>
      <div class="cal-side">
        ${agenda()}
        ${haidCard()}
        ${tracker()}
      </div>
    </div>
    <p class="cal-courses-link small muted">${icon('cap')} Course tasks, exams and files are in <button class="link-btn" data-a="goCourses">Courses</button>.</p>`;
}

const ISLAMIC = '#2e8b6a';

/** The colour key: only what's on show in this month/week, courses first. */
function legend(from, to) {
  const s = getState();
  const inRange = (a, z = a) => a <= to && (z || a) >= from;
  const courses = new Map(), types = new Map(), gcals = new Map();
  const addCourse = (c) => c && courses.set(c.id, c);
  for (const e of s.events) if (inRange(e.date, e.endDate)) { const c = evCourse(e); if (c) addCourse(c); else if (CATEGORIES[e.category]) types.set(e.category, CATEGORIES[e.category]); }
  let tasks = false;
  for (const t of s.tasks) if (t.due && inRange(t.due)) { addCourse(byId('courses', t.courseId)); tasks = true; }
  for (const g of s.googleEvents || []) if (inRange(g.date, g.endDate)) { const c = gCourse(g); if (c) addCourse(c); else gcals.set(g.cal || 'Google Calendar', g.color || '#4285f4'); }
  let iday = false;
  if (hijriOn()) for (let d = parseYmd(from); ymd(d) <= to; d = addDays(d, 1)) if (islamicDay(ymd(d))) { iday = true; break; }
  const chip = (color, label, title = '') => `<span${title ? ` title="${esc(title)}"` : ''}><i style="background:${esc(color)}"></i>${esc(label)}</span>`;
  const groups = [
    courses.size && `<span class="lg-h">Courses</span>${[...courses.values()].map((c) => chip(c.color, c.code || c.name, c.name)).join('')}${tasks ? '<span><i class="task-dot"></i>task</span>' : ''}`,
    types.size && `<span class="lg-h">Dates</span>${[...types.values()].map((c) => chip(c.color, c.label)).join('')}`,
    (gcals.size || iday) && `<span class="lg-h">Other</span>${[...gcals].map(([n, c]) => chip(c, n.includes('@') ? 'Google (main)' : n, n)).join('')}${iday ? chip(ISLAMIC, 'Islamic days') : ''}`,
  ].filter(Boolean);
  return groups.length ? `<div class="legend">${groups.map((g) => `<span class="lg-group">${g}</span>`).join('')}</div>` : '';
}
function cell(date, outside, row) {
  const { evs, tasks, gevs, iday } = itemsOn(date);
  const here = row.items.filter((it) => covers(it, date));
  const lanes = Array.from({ length: row.lanes }, (_, l) => {
    const it = here.find((x) => x.lane === l);
    return it ? spanPiece(it, date, row) : '<span class="span-gap"></span>';
  }).join('');
  const hiddenSpans = here.filter((it) => it.lane >= row.lanes).length;
  const all = [
    ...(iday ? [`<span class="pill iday" style="--c:${ISLAMIC}" title="${esc(iday.name)} · ${esc(hijriLabel(date))}">☾ ${esc(iday.name)}</span>`] : []),
    ...gevs.map((g) => `<span class="pill gev" style="--c:${gColor(g)}" title="${esc(g.cal || 'Google Calendar')}">${g.time ? `<b>${tSpan(g)}</b> ` : ''}${esc(g.title)}</span>`),
    ...evs.map((e) => `<span class="pill ${e.done ? 'done' : ''}" style="--c:${evColor(e)}">${e.important ? '◆ ' : ''}${e.time ? `<b>${tSpan(e)}</b> ` : ''}${esc(e.title)}</span>`),
    ...tasks.map((t) => `<span class="pill task ${t.done ? 'done' : ''}" style="--c:${byId('courses', t.courseId)?.color || '#8a6a30'}">☐ ${esc(t.title)}</span>`),
  ];
  const total = all.length + here.length;
  const room = Math.max(1, 3 - row.lanes);
  const extra = Math.max(0, all.length - room) + hiddenSpans;
  const hd = haidDay(date);
  const cls = [date === todayStr() && 'today', date === ui.selected && 'selected', outside && 'outside', total && 'has', hd && `haid-${hd}`].filter(Boolean).join(' ');
  return `<button class="day ${cls}" data-a="day" data-d="${date}" aria-label="${fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}, ${total} items">
    <span class="dnum">${parseYmd(date).getDate()}</span>${hjCell(date, date === row.rowStart)}
    ${row.lanes ? `<span class="spans">${lanes}</span>` : ''}
    <span class="pills">${all.slice(0, room).join('')}${extra ? `<span class="more">+${extra} more</span>` : ''}</span>
    <span class="dots">${evs.slice(0, 5).map((e) => `<i style="background:${evColor(e)}"></i>`).join('')}</span>
  </button>`;
}

/* the Hijri day in a corner of each day; its month's name on the 1st (and at the start of each row) */
function hjCell(date, rowFirst) {
  const h = hijri(date);
  if (!h) return '';
  return `<span class="hj ${h.day === 1 ? 'hj-first' : ''}" title="${esc(hijriLabel(date))}">${h.day === 1 || rowFirst ? `${h.day} ${esc(h.month)}` : h.day}</span>`;
}

function month() {
  const first = new Date(ui.cursor.getFullYear(), ui.cursor.getMonth(), 1);
  const start = weekStart(first);
  const n = ymd(addDays(start, 35)) <= ymd(new Date(first.getFullYear(), first.getMonth() + 1, 0)) ? 42 : 35;
  const items = spanItems(ymd(start), ymd(addDays(start, n - 1)));
  const days = [];
  for (let w = 0; w < n / 7; w++) {
    const rowStart = ymd(addDays(start, w * 7)), rowEnd = ymd(addDays(start, w * 7 + 6));
    const rowItems = items.filter((it) => it.date <= rowEnd && it.end >= rowStart);
    const row = { items: rowItems, rowStart, rowEnd, lanes: Math.min(MAX_LANES, rowItems.reduce((m, it) => Math.max(m, it.lane + 1), 0)) };
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, w * 7 + i);
      days.push(cell(ymd(d), d.getMonth() !== first.getMonth(), row));
    }
  }
  return `<div class="month-grid"><div class="wk-head">${WEEKDAYS.map((d) => `<span>${d}</span>`).join('')}</div><div class="days">${days.join('')}</div></div>`;
}

function week() {
  const start = weekStart(ui.cursor);
  const rowStart = ymd(start), rowEnd = ymd(addDays(start, 6));
  const items = spanItems(rowStart, rowEnd);
  const lanes = items.reduce((m, it) => Math.max(m, it.lane + 1), 0);
  return `<div class="week-grid">${Array.from({ length: 7 }, (_, i) => {
    const d = ymd(addDays(start, i));
    const { evs, tasks, gevs, iday } = itemsOn(d);
    const here = items.filter((it) => covers(it, d));
    const spans = Array.from({ length: lanes }, (_, l) => { const it = here.find((x) => x.lane === l); return it ? spanPiece(it, d, { rowStart, rowEnd, cls: 'wev' }) : '<span class="wspan-gap"></span>'; }).join('');
    const hd = haidDay(d);
    return `<div class="wcol ${d === todayStr() ? 'today' : ''} ${d === ui.selected ? 'selected' : ''} ${hd ? `haid-${hd}` : ''}">
      <button class="wcol-head" data-a="day" data-d="${d}"><span>${WEEKDAYS[i]}</span><strong>${parseYmd(d).getDate()}</strong>${hijri(d) ? `<small class="hj-w">${hijri(d).day} ${esc(hijri(d).month)}</small>` : ''}</button>
      <div class="wcol-body">
        ${lanes ? `<div class="wspans">${spans}</div>` : ''}
        ${evs.map((e) => `<button class="wev ${e.done ? 'done' : ''}" style="--c:${evColor(e)}" data-a="edit" data-id="${e.id}">
          ${e.time ? `<small>${fmtTimeRange(e.time, e.endTime)}</small>` : ''}<span>${e.important ? '◆ ' : ''}${esc(e.title)}</span></button>`).join('')}
        ${iday ? `<div class="wev iday" style="--c:${ISLAMIC}"><span>☾ ${esc(iday.name)}</span></div>` : ''}
        ${gevs.map((g) => `<a class="wev gev" style="--c:${gColor(g)}" title="${esc(g.cal || 'Google Calendar')}" href="${esc(g.link)}" target="_blank" rel="noopener">${g.time ? `<small>${fmtTimeRange(g.time, g.endTime)}</small>` : ''}<span>${esc(g.title)}</span></a>`).join('')}
        ${tasks.map((t) => `<div class="wev task ${t.done ? 'done' : ''}" style="--c:${byId('courses', t.courseId)?.color || '#8a6a30'}"><span>☐ ${esc(t.title)}</span></div>`).join('')}
        <button class="wadd" data-a="add" data-d="${d}" aria-label="Add on ${fmtDate(d)}">${icon('plus')}</button>
      </div></div>`;
  }).join('')}</div>`;
}

function agenda() {
  const { evs, tasks, gevs, iday } = itemsOn(ui.selected);
  const multi = spanItems(ui.selected, ui.selected);
  return `<section class="card-parchment agenda">
    <div class="row between"><h3>${fmtDate(ui.selected, { weekday: 'long', month: 'long', day: 'numeric' })}${hijriOn() ? `<small class="hj-ag">${esc(hijriLabel(ui.selected))}</small>` : ''}</h3>
      <button class="btn btn-sm" data-a="add" data-d="${ui.selected}">${icon('plus')} Add</button></div>
    <ul class="agenda-list">
      ${iday ? `<li class="iday-row"><span class="g-badge" style="background:${ISLAMIC}">☾</span><div class="ag-main"><strong>${esc(iday.name)}</strong><small>${esc(hijriLabel(ui.selected))}</small></div></li>` : ''}
      ${multi.map((it) => {
        const e = it.kind === 'ev' ? byId('events', it.id) : null;
        const when = `${rangeLabel({ date: it.date, endDate: it.end })} · day ${dayCount(it.date, ui.selected)} of ${dayCount(it.date, it.end)}`;
        if (it.kind === 'brk') return `<li class="ag-span" style="--c:${it.color}"><span class="g-badge" style="background:${it.color}">☼</span><div class="ag-main"><strong>${esc(it.title)}</strong><small>${when} · no classes</small></div></li>`;
        return e ? `<li class="${e.done ? 'done' : ''} ag-span" style="--c:${it.color}">
          <label class="check"><input type="checkbox" data-a="toggleEv" data-id="${e.id}" ${e.done ? 'checked' : ''}><span></span></label>
          <button class="ag-main" data-a="edit" data-id="${e.id}"><strong>${esc(e.title)}</strong><small>${when}${e.time ? ' · ' + fmtTimeRange(e.time, e.endTime) : ''}</small></button></li>`
          : `<li class="gev-row ag-span" style="--c:${it.color}"><span class="g-badge" style="background:${it.color}" title="${esc(it.cal || 'Google Calendar')}">G</span>
          <a class="ag-main" href="${esc(it.link)}" target="_blank" rel="noopener"><strong>${esc(it.title)}</strong><small>${when} · ${esc(it.cal || 'Google Calendar')}</small></a></li>`;
      }).join('')}
      ${evs.map((e) => `<li class="${e.done ? 'done' : ''}">
        <label class="check"><input type="checkbox" data-a="toggleEv" data-id="${e.id}" ${e.done ? 'checked' : ''}><span></span></label>
        <button class="ag-main" data-a="edit" data-id="${e.id}">
          <strong>${esc(e.title)}</strong>
          <small>${e.time ? fmtTimeRange(e.time, e.endTime) : 'All day'} · <span class="cat-dot" style="--c:${CATEGORIES[e.category]?.color}"></span>${CATEGORIES[e.category]?.label || ''}${e.courseId ? ' · ' + esc(byId('courses', e.courseId)?.code || '') : ''}</small>
        </button>
        ${e.leads?.length ? `<span class="bell" title="${e.leads.map(leadLabel).join(', ')}">${icon('bell')}${e.leads.length}</span>` : ''}
      </li>`).join('')}
      ${tasks.map((t) => `<li class="${t.done ? 'done' : ''}"><label class="check"><input type="checkbox" data-a="toggleTask" data-id="${t.id}" ${t.done ? 'checked' : ''}><span></span></label>
        <div class="ag-main"><strong>${esc(t.title)}</strong><small>Task · ${esc(byId('courses', t.courseId)?.name || '')}</small></div></li>`).join('')}
      ${gevs.map((g) => `<li class="gev-row"><span class="g-badge" style="background:${gColor(g)}" title="${esc(g.cal || 'Google Calendar')}">G</span>
        <a class="ag-main" href="${esc(g.link)}" target="_blank" rel="noopener"><strong>${esc(g.title)}</strong><small>${g.time ? fmtTimeRange(g.time, g.endTime) + ' · ' : ''}${esc(g.cal || 'Google Calendar')}</small></a></li>`).join('')}
      ${!evs.length && !tasks.length && !gevs.length && !multi.length && !iday ? '<li class="empty-note">A quiet day. Perfect for reading.</li>' : ''}
    </ul>
  </section>`;
}

function tracker() {
  const s = getState();
  const today = todayStr();
  let list = s.events.filter((e) => e.important);
  if (ui.tag !== 'All') list = list.filter((e) => e.tag === ui.tag);
  const lastDay = (e) => (isMulti(e) ? e.endDate : e.date);
  if (ui.status === 'upcoming') list = list.filter((e) => !e.done && lastDay(e) >= today);
  if (ui.status === 'overdue') list = list.filter((e) => !e.done && lastDay(e) < today);
  if (ui.status === 'done') list = list.filter((e) => e.done);
  list.sort((a, b) => (ui.status === 'done' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  const overdueN = s.events.filter((e) => e.important && !e.done && lastDay(e) < today).length;
  return `<section class="card-parchment tracker">
    <div class="row between"><h3>Important Date Tracker</h3>${overdueN ? `<span class="badge danger">${overdueN} overdue</span>` : ''}</div>
    <div class="chip-row tight">${['All', ...TAGS].map((t) => `<button class="chip sm ${ui.tag === t ? 'on' : ''}" data-a="tag" data-v="${t}">${t}</button>`).join('')}</div>
    <div class="seg sm">${[['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['done', 'Completed'], ['all', 'All']].map(([k, l]) => `<button class="${ui.status === k ? 'on' : ''}" data-a="status" data-v="${k}">${l}</button>`).join('')}</div>
    <ol class="timeline">${list.map((e) => {
      const cd = !e.done && isMulti(e) && e.date <= today && today <= e.endDate ? { text: `Day ${dayCount(e.date, today)} of ${dayCount(e.date, e.endDate)}`, cls: 'today' } : countdown(e.date, e.done);
      return `<li class="${e.done ? 'done' : ''}">
        <label class="check"><input type="checkbox" data-a="toggleEv" data-id="${e.id}" ${e.done ? 'checked' : ''}><span></span></label>
        <button class="tl-main" data-a="edit" data-id="${e.id}">
          <strong>${esc(e.title)}</strong>
          <small>${isMulti(e) ? rangeLabel(e, { weekday: 'short', month: 'short', day: 'numeric' }) : fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}${e.time ? ' · ' + fmtTimeRange(e.time, e.endTime) : ''}</small>
          <span class="row gap-xs">${e.tag ? `<span class="badge tag-${e.tag.split(' ')[0].toLowerCase()}">${esc(e.tag)}</span>` : ''}
          ${e.leads?.length ? `<span class="badge ghost" title="${e.leads.map(leadLabel).join(', ')}">${icon('bell')} ${e.leads.length}</span>` : ''}</span>
        </button>
        <span class="countdown cd-${cd.cls}">${cd.text}</span>
      </li>`;
    }).join('') || '<li class="empty-note">Nothing here.</li>'}</ol>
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
      <label class="field"><span>Last day (optional, for events over several days)</span><input class="input" type="date" name="endDate" value="${esc(ev.endDate || '')}" min="${esc(ev.date)}"></label>
      <div class="field time-field ${!isNew && !ev.time ? 'all-day' : ''}"><span class="tf-label">Time <label class="check-row allday"><input type="checkbox" name="allDay" ${!isNew && !ev.time ? 'checked' : ''}> All day</label></span>
        <div class="time-range">
        <input class="input" type="time" name="time" value="${esc(ev.time)}" aria-label="Start time">
        <span>to</span>
        <input class="input" type="time" name="endTime" value="${esc(ev.endTime || '')}" aria-label="End time (optional)" title="End time (optional)">
      </div><p class="allday-note muted small">No set time, all day long.</p></div>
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
      // the last day can't be before the first
      // a new start time: an end time that is now earlier than it is cleared
      // "All day" hides the times; unticking brings them back (and puts the cursor in the start time)
      r.querySelector('[name=allDay]').addEventListener('change', (e) => {
        r.querySelector('.time-field').classList.toggle('all-day', e.target.checked);
        if (!e.target.checked) r.querySelector('[name=time]').focus();
      });
      r.querySelector('[name=time]').addEventListener('change', (e) => {
        const end = r.querySelector('[name=endTime]');
        if (end.value && e.target.value && end.value <= e.target.value) end.value = '';
      });
      r.querySelector('[name=date]').addEventListener('change', (e) => { const end = r.querySelector('[name=endDate]'); end.min = e.target.value; if (end.value && end.value < e.target.value) end.value = ''; });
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
          if (d.endDate && d.endDate < d.date) { toast('The last day can’t be before the first day.', { kind: 'error' }); return false; }
          if (d.allDay) { d.time = ''; d.endTime = ''; }
          if (d.endTime && !d.time) { toast('Add a start time too (or clear the end time).', { kind: 'error' }); return false; }
          if (d.time && d.endTime && d.endTime <= d.time && !(d.endDate > d.date)) { toast('The end time should be after the start time.', { kind: 'error' }); return false; }
          const next = { ...ev, title: d.title.trim(), date: d.date, endDate: d.endDate > d.date ? d.endDate : '', time: d.time, endTime: d.time ? d.endTime || '' : '', category: d.category, courseId: d.courseId, bookId: d.bookId, important: d.important || !!d.tag, tag: d.tag, notes: d.notes, leads };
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

export function courseModal(c, onSaved, preset = {}) {
  const isNew = !c;
  const sems = getState().semesters;
  const semId = preset.semesterId ?? (c ? c.semesterId || '' : currentSemester()?.id || '');
  c = c || { id: uid(), name: '', code: '', instructor: '', color: '#6cb89a' };
  modal({
    title: isNew ? 'Add a course' : 'Edit course',
    body: `<div class="form-grid">
      <label class="field span2"><span>Course name</span><input class="input" name="name" value="${esc(c.name)}" autofocus></label>
      <label class="field"><span>Code</span><input class="input" name="code" value="${esc(c.code)}" placeholder="HIST 101"></label>
      <label class="field"><span>Colour</span><input class="input" type="color" name="color" value="${esc(c.color)}"></label>
      <label class="field"><span>Instructor</span><input class="input" name="instructor" value="${esc(c.instructor)}"></label>
      <label class="field"><span>Semester</span><select class="input" name="semesterId"><option value="">Not in a semester</option>${sems.map((x) => `<option value="${x.id}" ${x.id === semId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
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
          onSaved?.(byId('courses', c.id));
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
  if (haidAction(a)) return;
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
    case 'glink': if (el.dataset.href) window.open(el.dataset.href, '_blank', 'noopener'); return;
    case 'tag': ui.tag = el.dataset.v; return render();
    case 'status': ui.status = el.dataset.v; return render();
    case 'notif': return getState().settings.notifications ? (disableNotifications(), toast('Reminders paused.', { timeout: 2500 })) : enableNotifications();
    case 'addCourse': return courseModal(null);
    case 'editCourse': return courseModal(byId('courses', id));
    case 'delCourse': {
      const c = byId('courses', id);
      if (!(await confirmBox(`Delete ${c.name} with its classes, tasks and dates? Its folder and files are kept as a custom folder.`))) return;
      update((s) => {
        forgetCourse(s, id);
        const f = s.folders.find((x) => x.kind === 'course' && x.refId === id);
        if (f) { f.kind = 'custom'; f.refId = null; f.name = c.name; }
      });
      return;
    }
    case 'delTask': return update((s) => (s.tasks = s.tasks.filter((t) => t.id !== id)));
    case 'folder': return navigate('vault', id);
    case 'goCourses': return navigate('courses');
    case 'icsIn': return pickAndImport(toast);
    case 'gsync': {
      if (!gClientId() || location.protocol === 'file:') {
        toast(location.protocol === 'file:' ? 'Google sign-in doesn’t work in the desktop file. In Google Calendar use Settings → Import & export → Export, then import the .zip here.' : 'Connect your Google account once in Settings → Google Calendar & Drive, or import a Google Calendar export file.', { title: 'Google Calendar', timeout: 9000, actions: [{ label: 'Import file', onClick: () => pickAndImport(toast) }, ...(location.protocol === 'file:' ? [] : [{ label: 'Open settings', onClick: () => document.querySelector('[data-act="settings"]')?.click() }])] });
        return;
      }
      el.disabled = true;
      try { await syncCalendar(); } catch (err) { toast(err.message, { title: 'Google', kind: 'error', timeout: 8000 }); }
      el.disabled = false;
      return;
    }
  }
}

function onChange(e) {
  const a = e.target.dataset.a, id = e.target.dataset.id;
  if (a === 'toggleEv') update((s) => { const ev = s.events.find((x) => x.id === id); if (ev) ev.done = e.target.checked; });
  if (a === 'hijri') update((s) => { const v = e.target.value; s.settings.hijri = v !== 'off'; if (v !== 'off') s.settings.hijriAdjust = +v; });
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
