// Study time: how long you studied (focus sessions + writing sprints, from the Pomodoro) per day,
// week, month and year. Read from state.studyLog: [{ date: 'YYYY-MM-DD', minutes, at, kind }].
import { getState } from './store.js';
import { esc, ymd, parseYmd, addDays, todayStr } from './util.js';
import { icon } from './icons.js';
import { modal } from './ui.js';

/** 95 → "1h 35m", 40 → "40m", 0 → "0m" */
export function fmtStudy(min) {
  min = Math.round(min || 0);
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

const log = () => getState().studyLog || [];
function byDay() {
  const d = {};
  for (const e of log()) { const x = (d[e.date] ||= { min: 0, n: 0 }); x.min += e.minutes || 0; if (e.kind !== 'sprint') x.n++; }
  return d;
}
const monday = (d) => addDays(d, -((d.getDay() + 6) % 7));

/** Minutes studied today, this week (from Monday) and this month. */
export function studyTotals() {
  const days = byDay();
  const today = todayStr();
  const wk = ymd(monday(parseYmd(today)));
  const mo = today.slice(0, 7);
  let week = 0, month = 0;
  for (const [d, v] of Object.entries(days)) { if (d >= wk && d <= today) week += v.min; if (d.startsWith(mo)) month += v.min; }
  return { today: days[today]?.min || 0, week, month, streak: streak(days) };
}
function streak(days) {
  let n = 0, d = parseYmd(todayStr());
  if (!days[ymd(d)]) d = addDays(d, -1); // today not started yet doesn't break it
  while (days[ymd(d)]) { n++; d = addDays(d, -1); }
  return n;
}

/* ---------------- the window ---------------- */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ui = { view: 'month', y: 0, m: 0, list: false };

export function openStudyStats() {
  const t = parseYmd(todayStr());
  Object.assign(ui, { view: 'month', y: t.getFullYear(), m: t.getMonth(), list: false });
  modal({
    title: 'Study time', subtitle: 'Focus sessions and writing sprints from the Pomodoro', wide: true, className: 'stats-modal',
    body: '<div class="st-wrap"></div>',
    actions: [{ label: 'Close', kind: 'primary' }],
    onOpen: (root) => {
      const wrap = root.querySelector('.st-wrap');
      const draw = () => { wrap.innerHTML = page(); };
      wrap.addEventListener('click', (e) => {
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
        draw();
      });
      // hover / focus a bar: tooltip
      const tip = (e) => {
        const bar = e.target.closest?.('.st-col');
        const tt = wrap.querySelector('.st-tip');
        if (!tt) return;
        if (!bar) { tt.hidden = true; return; }
        tt.innerHTML = bar.dataset.tip;
        tt.hidden = false;
        const box = wrap.querySelector('.st-plot').getBoundingClientRect(), r = bar.getBoundingClientRect();
        tt.style.left = `${Math.min(box.width - tt.offsetWidth, Math.max(0, r.left - box.left + r.width / 2 - tt.offsetWidth / 2))}px`;
        const ib = bar.querySelector('i').getBoundingClientRect();
        tt.style.top = `${Math.max(0, ib.top - box.top - tt.offsetHeight - 8)}px`;
      };
      wrap.addEventListener('pointerover', tip);
      wrap.addEventListener('focusin', tip);
      wrap.addEventListener('pointerleave', () => { const tt = wrap.querySelector('.st-tip'); if (tt) tt.hidden = true; });
      draw();
    },
  });
}

function niceMax(maxMin) {
  const h = maxMin / 60;
  const steps = [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 40, 60, 80, 100, 150, 200, 300, 400];
  return (steps.find((s) => s >= h) || Math.ceil(h / 100) * 100) * 60;
}

function page() {
  const days = byDay();
  const today = todayStr();
  let cols, tiles, title, rows;
  if (ui.view === 'month') {
    const n = new Date(ui.y, ui.m + 1, 0).getDate();
    const key = (d) => `${ui.y}-${String(ui.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cols = Array.from({ length: n }, (_, i) => {
      const k = key(i + 1), v = days[k] || { min: 0, n: 0 };
      const dt = new Date(ui.y, ui.m, i + 1);
      return { label: i + 1, show: i === 0 || ((i + 1) % 5 === 0 && n - (i + 1) > 2) || i === n - 1, min: v.min, today: k === today, future: k > today,
        tip: `<strong>${dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</strong><span>${fmtStudy(v.min)}${v.n ? ` · ${v.n} session${v.n === 1 ? '' : 's'}` : ''}</span>` };
    });
    const studiedDays = cols.filter((c) => c.min > 0);
    const total = studiedDays.reduce((a, c) => a + c.min, 0);
    const best = studiedDays.reduce((a, c) => (c.min > (a?.min || 0) ? c : a), null);
    title = new Date(ui.y, ui.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    tiles = [
      ['This month', fmtStudy(total)],
      ['Daily average', studiedDays.length ? fmtStudy(total / studiedDays.length) : '—', 'on days you studied'],
      ['Best day', best ? fmtStudy(best.min) : '—', best ? new Date(ui.y, ui.m, best.label).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''],
      ['Study days', `${studiedDays.length}`, `of ${n}`],
    ];
    rows = studiedDays.map((c) => [new Date(ui.y, ui.m, c.label).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }), fmtStudy(c.min)]);
  } else {
    const nowKey = today.slice(0, 7);
    cols = MONTHS.map((mn, i) => {
      const pre = `${ui.y}-${String(i + 1).padStart(2, '0')}`;
      let min = 0, d = 0;
      for (const [k, v] of Object.entries(days)) if (k.startsWith(pre)) { min += v.min; d++; }
      return { label: mn, show: true, min, today: pre === nowKey, future: pre > nowKey, days: d,
        tip: `<strong>${new Date(ui.y, i, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong><span>${fmtStudy(min)}${d ? ` · ${d} study day${d === 1 ? '' : 's'}` : ''}</span>` };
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
    rows = active.map((c) => [c.tip.match(/<strong>(.*?)<\/strong>/)[1], fmtStudy(c.min)]);
  }
  const max = niceMax(Math.max(60, ...cols.map((c) => c.min)));
  const grid = [0.25, 0.5, 0.75, 1].map((f) => `<div class="st-grid" style="bottom:${f * 100}%"><span>${fmtStudy(max * f)}</span></div>`).join('');
  const empty = !cols.some((c) => c.min > 0);
  const t = studyTotals();
  return `
    <div class="st-top">
      <div class="seg sm" role="tablist">${[['month', 'Month'], ['year', 'Year']].map(([k, l]) => `<button class="${ui.view === k ? 'on' : ''}" data-st="view" data-v="${k}" role="tab" aria-selected="${ui.view === k}">${l}</button>`).join('')}</div>
      <div class="st-nav"><button class="icon-btn sm" data-st="prev" aria-label="Previous">${icon('back')}</button><strong>${esc(title)}</strong><button class="icon-btn sm st-fwd" data-st="next" aria-label="Next">${icon('back')}</button><button class="btn btn-sm btn-ghost" data-st="now">Today</button></div>
    </div>
    <div class="st-tiles">${tiles.map(([l, v, sub]) => `<div class="st-tile"><small>${l}</small><strong>${v}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`).join('')}</div>
    ${ui.list ? `
      <table class="st-table"><thead><tr><th>${ui.view === 'month' ? 'Day' : 'Month'}</th><th>Study time</th></tr></thead>
      <tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('') || `<tr><td colspan="2" class="muted">No study time yet.</td></tr>`}</tbody></table>` : `
      <div class="st-chart">
        <div class="st-plot">${grid}
          <div class="st-cols ${ui.view}">${cols.map((c) => `<button class="st-col ${c.today ? 'today' : ''} ${c.future ? 'future' : ''}" data-tip="${esc(c.tip)}" aria-label="${esc(c.tip.replace(/<[^>]+>/g, ' ').trim())}"><i style="height:${(c.min / max) * 100}%"></i></button>`).join('')}</div>
          <div class="st-tip" hidden></div>
          ${empty ? `<p class="st-empty">No study time ${ui.view === 'month' ? 'this month' : 'this year'} yet. It’s added when a focus session or sprint ends.</p>` : ''}
        </div>
        <div class="st-x ${ui.view}">${cols.map((c) => `<span class="${c.today ? 'today' : ''}">${c.show ? c.label : ''}</span>`).join('')}</div>
      </div>`}
    <div class="st-foot"><span>${icon('timer')} Today ${fmtStudy(t.today)} · this week ${fmtStudy(t.week)}${t.streak > 1 ? ` · ${t.streak}-day streak` : ''}</span>
      <button class="link-btn" data-st="list">${ui.list ? 'Show as chart' : 'Show as list'}</button></div>`;
}
