// Haid (period) tracker and qada' fasts, on the Calendar's side column.
// state.haid = { marks, collapsed, periods: [{ id, start, end }], qada: [{ id, date }], adjust: { [hijriYear]: n } }
// A period with no end yet is ongoing (counted up to today, at most 15 days). Every period day that falls in
// Ramadan (Hijri month 9) is a fast owed; `adjust` corrects a Ramadan's count by hand (a period that ended
// before Subuh, days missed while sick or travelling). Qada' fasts done pay off the oldest Ramadan first.
// It stays on the device (and in backups). Only with h.google on are logged period days sent to the
// nook's own Google calendar, as private all-day events titled 🌸 (see wanted() in js/google.js).
import { getState, update } from './store.js';
import { esc, uid, ymd, parseYmd, addDays, todayStr, fmtDate } from './util.js';
import { modal, toast, confirmBox } from './ui.js';
import { hijriAny, hijriSupported } from './hijri.js';
import { icon } from './icons.js';

const H = () => getState().haid || { marks: true, periods: [], qada: [], adjust: {} };
const span = (a, z) => Math.round((parseYmd(z) - parseYmd(a)) / 864e5) + 1;
const MAX_LEN = 15;
const sorted = () => [...(H().periods || [])].filter((p) => p.start).sort((a, z) => a.start.localeCompare(z.start));
/** The last day counted for a period: its end, or (still going) today, capped at 15 days. */
export const endOf = (p) => {
  const cap = ymd(addDays(parseYmd(p.start), MAX_LEN - 1));
  const e = p.end || (todayStr() > p.start ? todayStr() : p.start);
  return e > cap ? cap : e;
};
const eachDay = (a, z, fn) => { for (let d = parseYmd(a); ymd(d) <= z; d = addDays(d, 1)) fn(ymd(d)); };
const short = (d) => fmtDate(d, { day: 'numeric', month: 'short' });
const long = (d) => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------------- cycle and predictions ---------------- */
let memo = { key: '', v: null };
function stats() {
  const key = JSON.stringify(H().periods) + todayStr();
  if (memo.key === key) return memo.v;
  const ps = sorted();
  const gaps = [];
  for (let i = 1; i < ps.length; i++) { const g = span(ps[i - 1].start, ps[i].start) - 1; if (g >= 15 && g <= 60) gaps.push(g); }
  const avg = (xs, dflt) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : dflt);
  const cycle = avg(gaps.slice(-6), 28);
  const len = avg(ps.filter((p) => p.end).map((p) => span(p.start, p.end)).filter((n) => n >= 1 && n <= MAX_LEN).slice(-6), 7);
  const last = ps.at(-1) || null;
  const ongoing = last && !last.end && span(last.start, todayStr()) <= MAX_LEN ? last : null;
  const expected = last ? ymd(addDays(parseYmd(last.start), cycle)) : '';
  // the next few periods, from the expected one (moved to today when it's late)
  const pred = [];
  if (last && !ongoing) {
    let st = parseYmd(expected < todayStr() ? todayStr() : expected);
    for (let i = 0; i < 14; i++, st = addDays(st, cycle)) pred.push({ start: ymd(st), end: ymd(addDays(st, len - 1)) });
  } else if (ongoing) {
    let st = addDays(parseYmd(ongoing.start), cycle);
    for (let i = 0; i < 14; i++, st = addDays(st, cycle)) pred.push({ start: ymd(st), end: ymd(addDays(st, len - 1)) });
  }
  memo = { key, v: { ps, cycle, len, last, ongoing, expected, pred, known: gaps.length > 0 } };
  return memo.v;
}

/** How a calendar day looks: 'on' (a logged period day), 'pred' (expected), or ''. */
export function haidDay(date) {
  const h = H();
  if (h.marks === false || !(h.periods || []).length) return '';
  const st = stats();
  if (st.ps.some((p) => p.start <= date && date <= endOf(p))) return 'on';
  if (date >= todayStr() && st.pred.some((p) => p.start <= date && date <= p.end)) return 'pred';
  return '';
}

/* ---------------- Ramadan and qada' ---------------- */
const isRamadan = (d) => hijriAny(d)?.m === 9;
/** Fasts owed, per Ramadan: [{ year, missed, adjust, owed, done, left }] oldest first, and the totals. */
export function qadaSummary() {
  const h = H();
  const by = new Map();
  const row = (y) => { if (!by.has(y)) by.set(y, { year: y, missed: 0, adjust: +(h.adjust || {})[y] || 0 }); return by.get(y); };
  for (const p of sorted()) eachDay(p.start, endOf(p), (d) => { const x = hijriAny(d); if (x?.m === 9) row(x.year).missed++; });
  for (const y of Object.keys(h.adjust || {})) if (+h.adjust[y]) row(+y);
  const years = [...by.values()].sort((a, z) => a.year - z.year);
  let paid = (h.qada || []).length;
  for (const r of years) { r.owed = Math.max(0, r.missed + r.adjust); r.done = Math.min(r.owed, paid); paid -= r.done; r.left = r.owed - r.done; }
  const owed = years.reduce((a, r) => a + r.owed, 0), done = (h.qada || []).length;
  return { years, owed, done, left: Math.max(0, owed - done), extra: Math.max(0, done - owed) };
}
/** This Ramadan (when in it) or the next one: { year, start, end }, or null without Hijri support. */
export function nextRamadan(from = todayStr()) {
  if (!hijriSupported()) return null;
  let d = parseYmd(from);
  if (!isRamadan(from)) { let i = 0; while (!isRamadan(ymd(d)) && i++ < 400) d = addDays(d, 1); if (i >= 400) return null; }
  else while (isRamadan(ymd(addDays(d, -1)))) d = addDays(d, -1);
  const start = ymd(d);
  let e = d; while (isRamadan(ymd(addDays(e, 1)))) e = addDays(e, 1);
  return { year: hijriAny(start).year, start, end: ymd(e) };
}
/** Days of a Ramadan that logged or expected periods fall on. */
function ramadanForecast(r) {
  const st = stats(), days = new Set();
  for (const p of st.ps) eachDay(p.start > r.start ? p.start : r.start, endOf(p) < r.end ? endOf(p) : r.end, (d) => days.add(d));
  const logged = days.size;
  for (const p of st.pred) eachDay(p.start > r.start ? p.start : r.start, p.end < r.end ? p.end : r.end, (d) => { if (d >= todayStr()) days.add(d); });
  return { logged, total: days.size };
}

/* ---------------- the card ---------------- */
export function haidCard() {
  const h = H(), st = stats(), q = qadaSummary(), t = todayStr();
  if (h.collapsed) return `<section class="card-parchment haid-card folded"><button class="haid-head" data-a="haidFold" aria-expanded="false"><h3>Haid &amp; qada'</h3><span class="haid-left">${q.left ? `${plural(q.left, 'fast')} to qada'` : ''}</span>${icon('down')}</button></section>`;
  let status;
  if (st.ongoing) status = `<strong>Day ${span(st.ongoing.start, t)}</strong> of your period <small>(from ${short(st.ongoing.start)})</small>`;
  else if (!st.last) status = 'Log a period to see when the next one is due, and the fasts you owe after Ramadan.';
  else if (st.expected > t) status = `Next period around <strong>${short(st.expected)}</strong> <small>(in ${plural(span(t, st.expected) - 1, 'day')})</small>`;
  else if (st.expected === t) status = 'Next period expected <strong>today</strong>';
  else status = `Next period was expected <strong>${short(st.expected)}</strong> <small>(${plural(span(st.expected, t) - 1, 'day')} ago)</small>`;
  const r = st.last ? nextRamadan() : null;
  let ram = '';
  if (r) {
    const f = ramadanForecast(r), inIt = r.start <= t;
    ram = inIt
      ? `<p class="haid-ram">☾ Ramadan ${r.year} H: ${plural(f.logged, 'day')} missed so far${f.total > f.logged ? `, about ${f.total - f.logged} more expected` : ''}.</p>`
      : `<p class="haid-ram">☾ Ramadan ${r.year} H starts ${short(r.start)} <small>(in ${plural(span(t, r.start) - 1, 'day')})</small>. ${f.total ? `Your period may fall on about <strong>${plural(f.total, 'day')}</strong> of it${q.left ? `; finish the ${plural(q.left, "qada' fast")} before then` : ''}.` : 'No period expected during it.'}</p>`;
  }
  return `<section class="card-parchment haid-card">
    <button class="haid-head" data-a="haidFold" aria-expanded="true"><h3>Haid &amp; qada'</h3>${icon('up')}</button>
    <p class="haid-status">${status}</p>
    <div class="haid-qada">
      <div class="haid-num"><b>${q.left}</b><span>qada' fast${q.left === 1 ? '' : 's'} left</span></div>
      <small class="muted">${q.owed ? `${q.owed} owed from Ramadan · ${q.done} done` : q.done ? `${q.done} done` : 'Period days in Ramadan are counted here.'}${q.extra ? ` · ${q.extra} extra` : ''}</small>
    </div>
    ${ram}
    <div class="haid-actions">
      ${st.ongoing ? `<button class="btn btn-sm" data-a="haidEnd">Period ended today</button>` : `<button class="btn btn-sm haid-btn" data-a="haidStart">Period started today</button>`}
      <button class="btn btn-sm" data-a="qadaToday">+ Qada' done today</button>
      <button class="btn btn-sm btn-ghost" data-a="haidMore">Log &amp; details</button>
    </div>
  </section>`;
}

/** Calendar clicks for the card. Returns true when handled. */
export function haidAction(a) {
  const t = todayStr();
  switch (a) {
    case 'haidFold': update((s) => { s.haid.collapsed = !s.haid.collapsed; }); return true;
    case 'haidStart':
      update((s) => { s.haid.periods.push({ id: uid(), start: t, end: '' }); });
      toast('Period logged from today. Tap “Period ended today” when it stops.', { timeout: 3500 });
      return true;
    case 'haidEnd':
      update((s) => { const p = s.haid.periods.find((x) => x.id === stats().ongoing?.id); if (p) p.end = t; });
      return true;
    case 'qadaToday':
      if ((H().qada || []).some((x) => x.date === t)) { toast("Today's qada' fast is already logged.", { timeout: 2500 }); return true; }
      update((s) => { s.haid.qada.push({ id: uid(), date: t }); });
      toast(`Qada' fast logged. ${plural(qadaSummary().left, 'fast')} left.`, { kind: 'success', timeout: 3000 });
      return true;
    case 'haidMore': detailsModal(); return true;
  }
  return false;
}

/* ---------------- details: the period log, each Ramadan, qada' fasts ---------------- */
function detailsModal() {
  const box = document.createElement('div');
  box.className = 'haid-modal';
  const paint = () => {
    const h = H(), st = stats(), q = qadaSummary();
    const ram = (p) => { let n = 0; eachDay(p.start, endOf(p), (d) => { if (isRamadan(d)) n++; }); return n; };
    box.innerHTML = `
      <section><div class="row between"><h4>Periods</h4><span class="muted small">${st.known ? `Cycle about ${st.cycle} days · lasts about ${st.len}` : 'Log two to learn your cycle'}</span></div>
        <form class="haid-add" data-h="addPeriod">
          <label>From <input class="input" type="date" name="start" required value="${t()}"></label>
          <label>To <input class="input" type="date" name="end"></label>
          <button class="btn btn-sm btn-primary">Add</button></form>
        <p class="muted small">Leave <em>To</em> empty while it's still going. Change a date right in the list.</p>
        <ul class="haid-list">${[...st.ps].reverse().map((p) => `<li data-id="${p.id}">
          <input class="input" type="date" data-h="pStart" value="${p.start}" aria-label="From"><span>–</span>
          <input class="input" type="date" data-h="pEnd" value="${p.end || ''}" aria-label="To">
          <small>${p.end ? plural(span(p.start, p.end), 'day') : 'ongoing'}${ram(p) ? ` · <b>${ram(p)} in Ramadan</b>` : ''}</small>
          <button class="icon-btn" data-h="delPeriod" aria-label="Delete">${icon('trash')}</button></li>`).join('') || '<li class="muted small">Nothing logged yet.</li>'}</ul></section>
      <section><h4>Fasts to replace</h4>
        ${hijriSupported() ? '' : '<p class="muted small">This browser has no Hijri calendar, so Ramadan days can\'t be found.</p>'}
        <ul class="haid-years">${q.years.map((r) => `<li data-y="${r.year}"><strong>Ramadan ${r.year} H</strong>
          <span>${r.missed} from your log</span>
          <span class="haid-adj"><button class="icon-btn" data-h="adj" data-d="-1" aria-label="One less">−</button><b>${r.adjust > 0 ? '+' : ''}${r.adjust}</b><button class="icon-btn" data-h="adj" data-d="1" aria-label="One more">+</button></span>
          <span>= ${r.owed} · ${r.done} done · <b>${r.left} left</b></span></li>`).join('') || '<li class="muted small">No period days in Ramadan logged yet.</li>'}</ul>
        <p class="muted small">Use − if a period ended before Subuh (you fasted that day), and + for days missed for other reasons, like illness or travel.
          Add a past Ramadan: <input class="input haid-year" type="number" min="1400" max="1500" placeholder="${(hijriAny(t())?.year || 1448) - 1}" aria-label="Hijri year"> <button class="btn btn-sm" data-h="addYear">Add year</button></p>
        <div class="haid-total"><b>${q.left}</b> left of ${q.owed} owed · ${q.done} done</div></section>
      <section><div class="row between"><h4>Qada' fasts done</h4>
        <form class="haid-add" data-h="addQada"><input class="input" type="date" name="date" required value="${t()}" aria-label="Date"><button class="btn btn-sm btn-primary">Add</button></form></div>
        <ul class="haid-chips">${[...(h.qada || [])].sort((a, z) => z.date.localeCompare(a.date)).map((x) => `<li data-id="${x.id}">${long(x.date)}<button class="icon-btn" data-h="delQada" aria-label="Remove">${icon('x')}</button></li>`).join('') || '<li class="muted small">None yet.</li>'}</ul></section>
      <label class="check-row"><input type="checkbox" data-h="marks" ${h.marks === false ? '' : 'checked'}> Mark period days on the calendar (dotted for expected ones)</label>
      <label class="check-row"><input type="checkbox" data-h="google" ${h.google ? 'checked' : ''}> Send period days to Google Calendar</label>
      <p class="muted small">${h.google
        ? 'Your logged periods go to the <em>nurel’s nook</em> calendar in Google as private all-day events called 🌸 (no reminders, shown as free). Anyone you share that calendar with can see them. Expected days and qada’ stay here.'
        : 'Off: this stays on this device and in your backups, and isn’t sent to Google Calendar. Turning it on sends your logged periods to the <em>nurel’s nook</em> Google calendar as private 🌸 events.'}</p>`;
  };
  const t = todayStr;
  const set = (fn) => { update((s) => fn(s.haid)); paint(); };
  box.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target, v = (n) => f.querySelector(`[name="${n}"]`).value;
    if (f.dataset.h === 'addPeriod') {
      const start = v('start'), end = v('end');
      if (end && end < start) { toast('The last day is before the first.', { kind: 'error' }); return; }
      set((h) => { h.periods.push({ id: uid(), start, end }); });
    } else if (f.dataset.h === 'addQada') {
      if ((H().qada || []).some((x) => x.date === v('date'))) { toast('That day is already logged.', { timeout: 2500 }); return; }
      set((h) => { h.qada.push({ id: uid(), date: v('date') }); });
    }
  });
  box.addEventListener('change', (e) => {
    const el = e.target, id = el.closest('[data-id]')?.dataset.id;
    if (el.dataset.h === 'marks') set((h) => { h.marks = el.checked; });
    if (el.dataset.h === 'google') {
      set((h) => { h.google = el.checked; });
      toast(el.checked ? 'Period days will go to Google Calendar on the next sync.' : 'Period days will be removed from Google Calendar on the next sync.', { timeout: 3500 });
    }
    if (el.dataset.h === 'pStart' || el.dataset.h === 'pEnd') set((h) => {
      const p = h.periods.find((x) => x.id === id);
      if (!p) return;
      if (el.dataset.h === 'pStart' && el.value) p.start = el.value; else if (el.dataset.h === 'pEnd') p.end = el.value;
      if (p.end && p.end < p.start) [p.start, p.end] = [p.end, p.start];
    });
  });
  box.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-h]');
    if (!el || el.tagName === 'INPUT' || el.tagName === 'FORM') return;
    const id = el.closest('[data-id]')?.dataset.id;
    switch (el.dataset.h) {
      case 'delPeriod':
        if (await confirmBox('Delete this period from the log?', { okLabel: 'Delete' })) set((h) => { h.periods = h.periods.filter((x) => x.id !== id); });
        break;
      case 'delQada': set((h) => { h.qada = h.qada.filter((x) => x.id !== id); }); break;
      case 'adj': { const y = el.closest('[data-y]').dataset.y; set((h) => { h.adjust = { ...(h.adjust || {}), [y]: (+(h.adjust || {})[y] || 0) + +el.dataset.d }; }); break; }
      case 'addYear': {
        const y = +box.querySelector('.haid-year').value;
        if (!(y >= 1400 && y <= 1500)) { toast('Type a Hijri year, like 1446.', { kind: 'error' }); return; }
        set((h) => { h.adjust = { ...(h.adjust || {}), [y]: (+(h.adjust || {})[y] || 0) + 1 }; });
        break;
      }
    }
  });
  paint();
  modal({ title: "Haid & qada'", subtitle: 'Your period log, and the Ramadan fasts to replace', body: box, wide: true, actions: [{ label: 'Done', kind: 'primary' }] });
}
