// Import dates from a calendar file: an .ics file, or the .zip that Google Calendar's
// Settings → Import & export → Export downloads (one .ics per calendar inside).
// Works offline and from the desktop file: no Google sign-in needed.
// Events from 30 days ago up to a year ahead are added; repeating events are expanded in
// that window. Importing the same file again skips dates that are already there.
import { getState, update } from './store.js';
import { uid, ymd, addDays, parseYmd } from './util.js';
import { triggerTime, logKey } from './reminders.js';

const WINDOW_BACK = 30, WINDOW_AHEAD = 365, MAX_PER_SERIES = 300;

/** Read the chosen files (.ics or .zip) and add their events. Returns { added, skipped, calendars }. */
export async function importCalendarFiles(fileList) {
  const texts = [];
  for (const f of fileList) {
    if (/\.zip$/i.test(f.name) || f.type.includes('zip')) texts.push(...(await icsFromZip(f)));
    else texts.push(await f.text());
  }
  if (!texts.length) throw new Error('No calendar (.ics) files found in that file.');
  const from = ymd(addDays(new Date(), -WINDOW_BACK)), to = ymd(addDays(new Date(), WINDOW_AHEAD));
  const have = new Set(getState().events.filter((e) => e.icsKey).map((e) => e.icsKey));
  const add = [];
  let skipped = 0;
  for (const text of texts) {
    for (const ev of parseICS(text)) {
      const span = spanDays(ev);
      for (const occ of occurrences(ev, from, to)) {
        const key = `${ev.uid}|${occ.date}`;
        if (have.has(key)) { skipped++; continue; }
        have.add(key);
        add.push({
          id: uid(), title: ev.summary || '(no title)', date: occ.date, time: occ.time, endTime: occ.endTime || '', endDate: span ? ymd(addDays(parseYmd(occ.date), span)) : '',
          category: guessCategory(ev.summary), important: guessCategory(ev.summary) === 'exam', tag: guessCategory(ev.summary) === 'exam' ? 'Exam' : '',
          courseId: '', bookId: '', notes: [ev.description, ev.location && `Where: ${ev.location}`].filter(Boolean).join('\n').slice(0, 2000),
          done: false, leads: ev.leads.length ? ev.leads : [{ v: 1, u: 'd' }], icsKey: key,
        });
      }
    }
  }
  // Past dates come in as done; reminders already overdue are marked as sent, so importing
  // doesn't set off a pile of pop-ups.
  const today = ymd(new Date()), now = Date.now();
  add.forEach((e) => { if (e.date < today) e.done = true; });
  if (add.length) update((s) => {
    s.events.push(...add);
    for (const e of add) for (const l of e.leads) if (!e.done && triggerTime(e, l) <= now) s.reminderLog[logKey(e, l)] = now;
  });
  return { added: add.length, skipped, calendars: texts.length };
}

/* ---------------- .ics parsing ---------------- */

export function parseICS(text) {
  // unfold continuation lines (a line starting with a space continues the previous one)
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out = [];
  let cur = null, inAlarm = false;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = { uid: '', summary: '', description: '', location: '', start: null, end: null, rrule: null, exdates: new Set(), leads: [], status: '' }; continue; }
    if (!cur) continue;
    if (line === 'BEGIN:VALARM') { inAlarm = true; continue; }
    if (line === 'END:VALARM') { inAlarm = false; continue; }
    if (line === 'END:VEVENT') { if (cur.start && cur.status !== 'CANCELLED' && !cur.recurrenceId) out.push(cur); cur = null; continue; }
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    const value = line.slice(i + 1);
    const prm = Object.fromEntries(params.map((p) => p.split('=')));
    if (inAlarm) {
      if (name === 'TRIGGER') { const l = leadFrom(value); if (l && cur.leads.length < 5) cur.leads.push(l); }
      continue;
    }
    switch (name) {
      case 'UID': cur.uid = value; break;
      case 'SUMMARY': cur.summary = unescape(value); break;
      case 'DESCRIPTION': cur.description = unescape(value); break;
      case 'LOCATION': cur.location = unescape(value); break;
      case 'STATUS': cur.status = value; break;
      case 'RECURRENCE-ID': cur.recurrenceId = true; break; // a moved single repeat: the series covers it
      case 'DTSTART': cur.start = parseDate(value, prm); break;
      case 'DTEND': cur.end = parseDate(value, prm); break;
      case 'RRULE': cur.rrule = Object.fromEntries(value.split(';').map((p) => p.split('='))); break;
      case 'EXDATE': value.split(',').forEach((v) => { const d = parseDate(v, prm); if (d) cur.exdates.add(ymd(d.date)); }); break;
    }
  }
  out.forEach((e) => { if (!e.uid) e.uid = `${e.summary}|${ymd(e.start.date)}`; });
  return out;
}

const unescape = (v) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

/** DTSTART value → { date: Date (local), allDay }. UTC times (…Z) are moved to your time zone. */
function parseDate(v, prm) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h || prm.VALUE === 'DATE') return { date: new Date(+y, +mo - 1, +d), allDay: true };
  const date = z ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s || 0))) : new Date(+y, +mo - 1, +d, +h, +mi, +(s || 0));
  return { date, allDay: false };
}

/** VALARM trigger like -PT30M, -PT2H, -P1D, -P1W → a reminder lead. */
function leadFrom(v) {
  const m = /^-?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(v);
  if (!m) return null;
  const mins = (+(m[1] || 0)) * 10080 + (+(m[2] || 0)) * 1440 + (+(m[3] || 0)) * 60 + (+(m[4] || 0));
  if (mins === 0) return { v: 0, u: 'd' };
  return mins >= 1440 && mins % 1440 === 0 ? { v: mins / 1440, u: 'd' } : { v: Math.max(1, Math.round(mins / 60)), u: 'h' };
}

const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/** How many days after its first day an event ends (0 = a one-day event). All-day DTEND is the day after. */
function spanDays(ev) {
  if (!ev.end) return 0;
  const first = ymd(ev.start.date);
  const last = ev.end.allDay ? ymd(addDays(ev.end.date, -1)) : ymd(new Date(ev.end.date.getTime() - 1));
  return last > first ? Math.round((parseYmd(last) - parseYmd(first)) / 864e5) : 0;
}

/** The dates an event happens on between from and to (YYYY-MM-DD), repeats included. */
function occurrences(ev, from, to) {
  const start = ev.start.date;
  const time = ev.start.allDay ? '' : hm(start);
  const endTime = ev.start.allDay || !ev.end || ev.end.allDay ? '' : hm(ev.end.date);
  const one = (d) => ({ date: ymd(d), time, endTime: endTime !== time ? endTime : '' });
  const r = ev.rrule;
  if (!r) { const d = ymd(start); return d >= from && d <= to ? [one(start)] : []; }
  const interval = Math.max(1, +(r.INTERVAL || 1));
  const count = r.COUNT ? +r.COUNT : Infinity;
  const until = r.UNTIL ? ymd(parseDate(r.UNTIL, {}).date) : to;
  const byday = r.BYDAY ? r.BYDAY.split(',').map((x) => DAYS[x.slice(-2)]).filter((x) => x != null) : null;
  const out = [];
  let n = 0;
  const take = (d) => {
    const k = ymd(d);
    if (k > until || k > to) return false;
    n++;
    if (k >= from && !ev.exdates.has(k)) out.push(one(d));
    return n < count && out.length < MAX_PER_SERIES;
  };
  const base = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  for (let i = 0; i < 4000; i++) {
    if (r.FREQ === 'DAILY') { if (!take(addDays(base, i * interval))) break; }
    else if (r.FREQ === 'WEEKLY') {
      const weekStart = addDays(base, i * 7 * interval - base.getDay());
      const days = (byday || [base.getDay()]).slice().sort();
      let go = true;
      for (const wd of days) {
        const d = addDays(weekStart, wd);
        if (d < base) continue;
        if (!(go = take(d))) break;
      }
      if (!go) break;
    } else if (r.FREQ === 'MONTHLY') {
      const d = new Date(base.getFullYear(), base.getMonth() + i * interval, base.getDate());
      if (d.getDate() !== base.getDate()) continue; // e.g. no 31st this month
      if (!take(d)) break;
    } else if (r.FREQ === 'YEARLY') {
      if (!take(new Date(base.getFullYear() + i * interval, base.getMonth(), base.getDate()))) break;
    } else { if (!take(base)) break; break; }
  }
  return out;
}

function guessCategory(t = '') {
  const s = t.toLowerCase();
  if (/\b(exam|final|midterm|quiz|test|peperiksaan|ujian)\b/.test(s)) return 'exam';
  if (/\b(due|deadline|submit|submission|assignment|hantar)\b/.test(s)) return 'submission';
  if (/\b(class|lecture|tutorial|lab|seminar|kuliah|kelas)\b/.test(s)) return 'class';
  if (/\b(study|revision|revise|ulangkaji)\b/.test(s)) return 'study';
  return 'personal';
}

/* ---------------- .zip (Google's export) ---------------- */

async function icsFromZip(file) {
  const buf = new DataView(await file.arrayBuffer());
  const bytes = new Uint8Array(buf.buffer);
  // find the end-of-central-directory record
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (buf.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('That .zip file could not be read.');
  const entries = buf.getUint16(eocd + 10, true);
  let p = buf.getUint32(eocd + 16, true);
  const out = [];
  for (let k = 0; k < entries; k++) {
    if (buf.getUint32(p, true) !== 0x02014b50) break;
    const method = buf.getUint16(p + 10, true);
    const csize = buf.getUint32(p + 20, true);
    const nlen = buf.getUint16(p + 28, true), xlen = buf.getUint16(p + 30, true), clen = buf.getUint16(p + 32, true);
    const local = buf.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (!/\.ics$/i.test(name)) continue;
    const start = local + 30 + buf.getUint16(local + 26, true) + buf.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + csize);
    if (method === 0) out.push(new TextDecoder().decode(data));
    else if (method === 8) {
      if (!('DecompressionStream' in window)) throw new Error('This browser can’t open .zip files. Unzip it first and choose the .ics file inside.');
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out.push(await new Response(stream).text());
    }
  }
  return out;
}

/** Open a file picker for .ics/.zip and import; shows a toast with the result. */
export function pickAndImport(toast) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.ics,.zip,text/calendar,application/zip', multiple: true });
  input.addEventListener('change', async () => {
    if (!input.files.length) return;
    try {
      const r = await importCalendarFiles([...input.files]);
      toast(r.added
        ? `Imported ${r.added} date${r.added === 1 ? '' : 's'}${r.skipped ? ` (${r.skipped} already here)` : ''}.`
        : r.skipped ? 'Those dates are already in your calendar.' : 'No dates from the last month or the coming year were found in that file.',
        { kind: r.added ? 'success' : 'info' });
    } catch (err) { toast(err.message || 'That file could not be read.', { kind: 'error' }); }
  });
  input.click();
}
