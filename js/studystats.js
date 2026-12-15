// Study time: how long you studied in focus sessions (from the Pomodoro), per day, month and year,
// split by subject. Lives in Courses → Study time (#/courses/study).
// Read from state.studyLog: [{ date: 'YYYY-MM-DD', minutes, at, kind, courseId }]. Writing sprints don't count.
import { getState } from './store.js';
import { esc, parseYmd, todayStr } from './util.js';
import { icon } from './icons.js';

export const GENERAL = { id: '', name: 'General', color: '#9a8a78' };

/** 95 → "1h 35m", 40 → "40m", 0 → "0m" */
export function fmtStudy(min) {
  min = Math.round(min || 0);
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

/** Subjects in a fixed order (your course list, then General), so a colour always means the same course. */
function subjects() {
  return [...getState().courses, GENERAL];
}
const subjectOf = (id) => (id && getState().courses.find((c) => c.id === id)) || GENERAL;

/** { 'YYYY-MM-DD': { min, n, by: { courseId: min } } }, focus sessions only. */
function byDay() {
  const d = {};
  for (const e of getState().studyLog || []) {
    if (e.kind === 'sprint') continue;
    const x = (d[e.date] ||= { min: 0, n: 0, by: {} });
    const sid = subjectOf(e.courseId).id;
    x.min += e.minutes || 0; x.n++;
    x.by[sid] = (x.by[sid] || 0) + (e.minutes || 0);
  }
  return d;
}

/** Minutes studied for one course this month (used on the course page). */
export function courseMonthMinutes(courseId) {
  const mo = todayStr().slice(0, 7);
  let m = 0;
  for (const [k, v] of Object.entries(byDay())) if (k.startsWith(mo)) m += v.by[courseId] || 0;
  return m;
}

/* ---------------- the page ---------------- */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ui = { view: 'month', y: 0, m: 0, list: false, init: false };

/** Clicks and the bar tooltip, delegated on the Courses view root (bound once). */
export function bindStudy(root, rerender) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-st]');
    if (!b) return;
    const a = b.dataset.st;
    if (a === 'view') ui.view = b.dataset.v;
    if (a === 'prev' || a === 'next') {
      const k = a === 'prev' ? -1 : 1;
      if (ui.view === 'year') ui.y += k;
      else { ui.m += k; if (ui.m < 0) { ui.m = 11; ui.y--; } if (ui.m > 11) { ui.m = 0; ui.y++; } }
    }
    if (a === 'now') { const n = parseYmd(todayStr()); ui.y = n.getFullYear(); ui.m = n.getMonth(); }
    if (a === 'list') ui.list = !ui.list;
    rerender();
  });
  const tip = (e) => {
    const tt = root.querySelector('.st-tip');
    if (!tt) return;
    const bar = e.target.closest?.('.st-col');
    if (!bar) { tt.hidden = true; return; }
    tt.innerHTML = bar.dataset.tip;
    tt.hidden = false;
    const box = root.querySelector('.st-plot').getBoundingClientRect(), r = bar.getBoundingClientRect();
    tt.style.left = `${Math.min(box.width - tt.offsetWidth, Math.max(0, r.left - box.left + r.width / 2 - tt.offsetWidth / 2))}px`;
    const ib = bar.querySelector('.st-stack').getBoundingClientRect();
    tt.style.top = `${Math.max(0, ib.top - box.top - tt.offsetHeight - 8)}px`;
  };
  root.addEventListener('pointerover', tip);
  root.addEventListener('focusin', tip);
}

function niceMax(maxMin) {
  const h = maxMin / 60;
  const steps = [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 40, 60, 80, 100, 150, 200, 300, 400];
  return (steps.find((s) => s >= h) || Math.ceil(h / 100) * 100) * 60;
}

const addBy = (into, by) => { for (const [k, v] of Object.entries(by)) into[k] = (into[k] || 0) + v; return into; };
const dot = (c) => `<i class="st-dot" style="background:${esc(c)}"></i>`;

/** One bar's tooltip: the date, the total, then each subject (largest first). */
function tipHtml(head, min, by, extra = '') {
  const parts = subjects().filter((s) => by[s.id]).sort((a, b) => by[b.id] - by[a.id]);
  return `<strong>${esc(head)}</strong><span>${fmtStudy(min)}${extra}</span>${parts.length > 1 || (parts[0] && parts[0] !== GENERAL) ? parts.map((s) => `<span class="st-tip-row">${dot(s.color)}${esc(s.code || s.name)} <b>${fmtStudy(by[s.id])}</b></span>`).join('') : ''}`;
}

export function studyPage() {
  if (!ui.init) { const t = parseYmd(todayStr()); Object.assign(ui, { y: t.getFullYear(), m: t.getMonth(), init: true }); }
  const days = byDay();
  const today = todayStr();
  let cols, tiles, title;
  if (ui.view === 'month') {
    const n = new Date(ui.y, ui.m + 1, 0).getDate();
    cols = Array.from({ length: n }, (_, i) => {
      const k = `${ui.y}-${String(ui.m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
      const v = days[k] || { min: 0, n: 0, by: {} };
      const head = new Date(ui.y, ui.m, i + 1).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
      return { label: i + 1, head, show: i === 0 || ((i + 1) % 5 === 0 && n - (i + 1) > 2) || i === n - 1, min: v.min, by: v.by, today: k === today, future: k > today,
        tip: tipHtml(head, v.min, v.by, v.n ? ` · ${v.n} session${v.n === 1 ? '' : 's'}` : '') };
    });
    const studied = cols.filter((c) => c.min > 0);
    const total = studied.reduce((a, c) => a + c.min, 0);
    const best = studied.reduce((a, c) => (c.min > (a?.min || 0) ? c : a), null);
    title = new Date(ui.y, ui.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    tiles = [
      ['This month', fmtStudy(total)],
      ['Daily average', studied.length ? fmtStudy(total / studied.length) : '—', 'on days you studied'],
      ['Best day', best ? fmtStudy(best.min) : '—', best ? new Date(ui.y, ui.m, best.label).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''],
      ['Study days', `${studied.length}`, `of ${n}`],
    ];
  } else {
    const nowKey = today.slice(0, 7);
    cols = MONTHS.map((mn, i) => {
      const pre = `${ui.y}-${String(i + 1).padStart(2, '0')}`;
      let min = 0, d = 0; const by = {};
      for (const [k, v] of Object.entries(days)) if (k.startsWith(pre)) { min += v.min; d++; addBy(by, v.by); }
      const head = new Date(ui.y, i, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      return { label: mn, head, show: true, min, by, today: pre === nowKey, future: pre > nowKey, days: d,
        tip: tipHtml(head, min, by, d ? ` · ${d} study day${d === 1 ? '' : 's'}` : '') };
    });
    const total = cols.reduce((a, c) => a + c.min, 0);
    const active = cols.filter((c) => c.min > 0);
    const best = active.reduce((a, c) => (c.min > (a?.min || 0) ? c : a), null);
    title = String(ui.y);
    tiles = [
      ['This year', fmtStudy(total)],
      ['Monthly average', active.length ? fmtStudy(total / active.length) : '—', 'in months you studied'],
      ['Best month', best ? fmtStudy(best.min) : '—', best ? best.label : ''],
      ['Study days', `${cols.reduce((a, c) => a + c.days, 0)}`, `in ${ui.y}`],
    ];
  }
  // subjects studied in this period, in the fixed course order
  const periodBy = cols.reduce((a, c) => addBy(a, c.by), {});
  const shown = subjects().filter((s) => periodBy[s.id]);
  const max = niceMax(Math.max(60, ...cols.map((c) => c.min)));
  const grid = [0.25, 0.5, 0.75, 1].map((f) => `<div class="st-grid" style="bottom:${f * 100}%"><span>${fmtStudy(max * f)}</span></div>`).join('');
  const bar = (c) => `<span class="st-stack" style="height:${(c.min / max) * 100}%">${shown.filter((s) => c.by[s.id]).map((s) => `<b style="flex:${c.by[s.id]};background:${esc(s.color)}"></b>`).join('')}</span>`;
  const rows = cols.filter((c) => c.min > 0);
  const empty = !rows.length;
  return `
  <section class="card-parchment study-page">
    <div class="st-top">
      <div class="seg sm" role="tablist">${[['month', 'Month'], ['year', 'Year']].map(([k, l]) => `<button class="${ui.view === k ? 'on' : ''}" data-st="view" data-v="${k}" role="tab" aria-selected="${ui.view === k}">${l}</button>`).join('')}</div>
      <div class="st-nav"><button class="icon-btn sm" data-st="prev" aria-label="Previous">${icon('back')}</button><strong>${esc(title)}</strong><button class="icon-btn sm st-fwd" data-st="next" aria-label="Next">${icon('back')}</button><button class="btn btn-sm btn-ghost" data-st="now">Today</button></div>
    </div>
    <div class="st-tiles">${tiles.map(([l, v, sub]) => `<div class="st-tile"><small>${l}</small><strong>${v}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`).join('')}</div>
    ${shown.length ? `<ul class="st-legend" aria-label="Subjects">${shown.map((s) => `<li>${dot(s.color)}<span>${esc(s.code || s.name)}</span><b>${fmtStudy(periodBy[s.id])}</b></li>`).join('')}</ul>` : ''}
    ${ui.list ? `
      <div class="st-table-wrap"><table class="st-table"><thead><tr><th>${ui.view === 'month' ? 'Day' : 'Month'}</th><th>Total</th>${shown.map((s) => `<th>${esc(s.code || s.name)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((c) => `<tr><td>${esc(c.head)}</td><td><strong>${fmtStudy(c.min)}</strong></td>${shown.map((s) => `<td>${c.by[s.id] ? fmtStudy(c.by[s.id]) : '—'}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="2" class="muted">No study time yet.</td></tr>`}</tbody></table></div>` : `
      <div class="st-chart">
        <div class="st-plot">${grid}
          <div class="st-cols ${ui.view}">${cols.map((c) => `<button class="st-col ${c.today ? 'today' : ''} ${c.future ? 'future' : ''}" data-tip="${esc(c.tip)}" aria-label="${esc(c.tip.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())}">${bar(c)}</button>`).join('')}</div>
          <div class="st-tip" hidden></div>
          ${empty ? `<p class="st-empty">No study time ${ui.view === 'month' ? 'this month' : 'this year'} yet. Pick a subject under <em>Studying</em> in the timer, then run a focus session.</p>` : ''}
        </div>
        <div class="st-x ${ui.view}">${cols.map((c) => `<span class="${c.today ? 'today' : ''}">${c.show ? c.label : ''}</span>`).join('')}</div>
      </div>`}
    <div class="st-foot"><span>${icon('timer')} Focus sessions from the Pomodoro, split by the subject you picked under <em>Studying</em> in the timer.</span>
      <button class="link-btn" data-st="list">${ui.list ? 'Show as chart' : 'Show as list'}</button></div>
  </section>`;
}
