// Google Calendar and Google Drive, straight from the browser (no server).
// Sign-in uses Google Identity Services with your own OAuth Client ID (Settings → Google; see README).
// Calendar and Drive are connected separately, so each can use a different Google account
// (for example a study account's calendar and a personal account's Drive).
//   Calendar: your dates are copied to that account's Google Calendar (kept up to date when you sync),
//             and its events show in the app's calendar.
//   Drive:    backups go to the app's private folder in that account's Drive (appDataFolder), so they
//             don't clutter your files; restore brings the latest one back.
// Access tokens live only in memory and last about an hour; Connect again after that.
import { getState, update, subscribe, byId, CATEGORIES } from './store.js';
import { toast } from './ui.js';
import { addDays, ymd, parseYmd } from './util.js';
import { buildBackup, restoreBackup } from './backup.js';
import { breakOn, studyStart, BREAKS } from './semesters.js';
import { endOf as haidEnd } from './haid.js';
import { gShown } from './coursematch.js';

const SCOPES = {
  calendar: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.app.created email', // .readonly: see every calendar; .app.created: make and fill the app's own “nurel’s nook” calendar
  drive: 'https://www.googleapis.com/auth/drive.appdata email',
};
const CAL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const USERINFO = 'https://www.googleapis.com/oauth2/v3/userinfo';
const BACKUP_NAME = 'nurels-nook-backup.json';

const tokens = { calendar: null, drive: null }; // { value, expires }
let gisLoading = null;

const cfg = () => getState().settings.google || {};
const setCfg = (patch, silent = false) => update((s) => { s.settings.google = { ...(s.settings.google || {}), ...patch }; }, { silent });
export const isConnected = (kind) => !!tokens[kind] && tokens[kind].expires > Date.now() + 60_000;
// nurel's nook's own Client ID, so no browser needs it pasted. Not a secret: Google only accepts it
// from the origins and test users set in its Google Cloud project. A Client ID in Settings overrides it.
export const WEB_URL = 'https://nurellalala.github.io/sunlit-quill-study/';
export const DEFAULT_CLIENT_ID = '357237151584-7nkfij1ck1ibq5e5igh4bg5u3k5m5kdv.apps.googleusercontent.com';
export const clientId = () => (cfg().clientId || '').trim() || DEFAULT_CLIENT_ID;
/** The Google account a service was last connected with (shown in Settings). */
export const accountOf = (kind) => cfg()[`${kind}Email`] || '';

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = res;
    s.onerror = () => { gisLoading = null; rej(new Error('Could not load Google sign-in. Check your internet connection.')); };
    document.head.appendChild(s);
  });
  return gisLoading;
}

/**
 * Sign in for 'calendar' or 'drive'. With chooseAccount, Google shows its account picker so a
 * different account can be used; otherwise it reuses the account this service used last time.
 */
export async function connect(kind, { chooseAccount = false } = {}) {
  if (location.protocol === 'file:') throw new Error(`Google doesn’t allow signing in from a file on your computer (it answers “Access blocked: invalid_request”). Open the web version instead: ${WEB_URL}`);
  const id = clientId();
  if (!id) throw new Error('Paste your Google OAuth Client ID first (see the steps under it).');
  await loadGis();
  const last = accountOf(kind);
  const resp = await new Promise((res, rej) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: SCOPES[kind],
      ...(last && !chooseAccount ? { login_hint: last } : {}),
      callback: (r) => (r.error ? rej(new Error(r.error_description || r.error)) : res(r)),
      error_callback: (e) => rej(new Error(e.message || e.type || 'Sign-in was closed.')),
    });
    tc.requestAccessToken({ prompt: chooseAccount || !last ? 'select_account consent' : cfg()[`${kind}Consent`] ? 'consent' : '' });
  });
  // Google's consent screen has a tick box per permission; signing in with it unticked gives a token that can't do anything
  if (!window.google.accounts.oauth2.hasGrantedAllScopes(resp, SCOPES[kind].split(' ')[0])) {
    tokens[kind] = null;
    setCfg({ [`${kind}Consent`]: true }, true);
    throw new Error(missingScope(kind));
  }
  setCfg({ [`${kind}Consent`]: false }, true);
  tokens[kind] = { value: resp.access_token, expires: Date.now() + (resp.expires_in || 3600) * 1000 };
  let email = last;
  try {
    const me = await fetch(USERINFO, { headers: { Authorization: `Bearer ${resp.access_token}` } }).then((r) => r.json());
    email = me.email || email;
  } catch { /* the account name is only for display */ }
  setCfg({ [`${kind}Email`]: email });
  return email;
}

const missingScope = (kind) => `Google didn’t give permission ${kind === 'calendar' ? 'to see and edit your calendar events' : 'to use the app’s own folder in your Drive'}. Press Connect ${kind === 'calendar' ? 'Calendar' : 'Drive'} again and, on Google’s screen, tick the box for it (or “Select all”) before Continue.`;

export function disconnect(kind) {
  const t = tokens[kind];
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.value, () => {});
  tokens[kind] = null;
  setCfg({ [`${kind}Email`]: '' });
  if (kind === 'calendar') update((s) => { s.googleEvents = []; });
}

async function api(kind, url, opts = {}) {
  if (!isConnected(kind)) await connect(kind);
  const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${tokens[kind].value}`, ...(opts.headers || {}) } });
  if (res.status === 401) { tokens[kind] = null; throw new Error('Google sign-in expired. Press Connect again.'); }
  if (res.status === 403) {
    const body = await res.clone().json().catch(() => ({}));
    if (/insufficient.*scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(JSON.stringify(body))) {
      tokens[kind] = null;
      setCfg({ [`${kind}Consent`]: true }, true);
      throw new Error(missingScope(kind));
    }
  }
  if (!res.ok) {
    let msg = `${res.status}`;
    try { msg = (await res.json()).error?.message || msg; } catch { /* not JSON */ }
    throw new Error(`Google said: ${msg}`);
  }
  return res.status === 204 ? null : res.json();
}

/* ---------------- Calendar ---------------- */

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const leadMinutes = (l) => l.v * (l.u === 'd' ? 1440 : l.u === 'h' ? 60 : 1);

/* Colours: Google events take one of Google's 11 event colours (any colour isn't possible), so each date,
   task and class gets the one closest to its colour in the app: the course's colour, else the type's. */
const EVENT_COLORS = { 1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26', 6: '#f4511e', 7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000' };
const lab = (hex) => {
  const n = parseInt(String(hex).replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16);
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q];
};
const G_LAB = Object.entries(EVENT_COLORS).map(([id, hex]) => [id, lab(hex)]);
/** The Google event colour id closest to a colour ('' for none). */
export function googleColorId(hex) {
  if (!/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hex || '')) return '';
  const [L, A, B] = lab(hex);
  const C = Math.hypot(A, B), H = Math.atan2(B, A);
  let best = '', d = Infinity;
  for (const [id, [l, a, b]] of G_LAB) {
    let e;
    if (C < 0.03) e = (L - l) ** 2 + 4 * (Math.hypot(a, b) ** 2); // grey stays grey
    else if (id === '8') continue; // a colour never turns grey
    else { const dh = Math.abs(Math.atan2(b, a) - H); e = Math.min(dh, 2 * Math.PI - dh) ** 2 + 0.6 * (L - l) ** 2; } // closest hue, then lightness
    if (e < d) { d = e; best = id; }
  }
  return best;
}
/* Exact colours: Google Calendar's event labels (2026) take any colour. The app keeps one label per colour on
   its own calendar, named after the course or date type, and each event points to its label (eventLabelId).
   colorId (the closest of the 11) stays as the fallback when labels can't be used. _hex/_label are stripped before sending. */
const hex6 = (h) => { const x = String(h || '').trim().toLowerCase().replace('#', ''); return /^[0-9a-f]{3}$/.test(x) ? `#${x.replace(/./g, '$&$&')}` : /^[0-9a-f]{6}$/.test(x) ? `#${x}` : ''; };
const colorOf = (hex, label) => { const id = googleColorId(hex), h = hex6(hex); return id ? { colorId: id, ...(h ? { _hex: h, _label: label || 'nurel’s nook' } : {}) } : {}; };
const courseColor = (id) => byId('courses', id)?.color || '';

function toGoogle(ev) {
  const body = {
    summary: ev.title,
    description: [ev.notes, 'Added from nurel’s nook'].filter(Boolean).join('\n\n'),
    extendedProperties: { private: { nookId: ev.id } },
    reminders: { useDefault: false, overrides: (ev.leads || []).slice(0, 5).map((l) => ({ method: 'popup', minutes: Math.min(40320, leadMinutes(l)) })) },
  };
  const last = ev.endDate > ev.date ? ev.endDate : ev.date;
  if (ev.time) {
    const start = new Date(`${ev.date}T${ev.time}`);
    // the end time if one is set (on the last day), otherwise an hour
    const end = ev.endTime ? new Date(`${last}T${ev.endTime}`) : new Date(new Date(`${last}T${ev.time}`).getTime() + 60 * 60 * 1000);
    body.start = { dateTime: start.toISOString(), timeZone: tz() };
    body.end = { dateTime: end.toISOString(), timeZone: tz() };
  } else {
    body.start = { date: ev.date };
    body.end = { date: ymd(addDays(parseYmd(last), 1)) };
  }
  return body;
}

/* ---------------- Sending the app's dates to Google ----------------
 * Everything goes to the app's own calendar in your Google account, “nurel’s nook” (made on the first
 * sync), so it can be shown or hidden in Google Calendar on its own: your dates, course tasks and the
 * weekly classes of every semester with start and end dates (as repeating events). Each Google event
 * carries the app's key, so a change in the app updates it and a deletion in the app deletes it.
 */
const API = 'https://www.googleapis.com/calendar/v3';
const NOOK_NAME = 'nurel’s nook';
const NOOK_NOTE = 'Dates, course tasks and classes from nurel’s nook. Changes made here are replaced at the next sync: edit them in the app.';

/** A request that returns the Response instead of throwing (for the steps that have a fallback). */
async function raw(url, opts = {}) {
  if (!isConnected('calendar')) await connect('calendar');
  return fetch(url, { ...opts, headers: { Authorization: `Bearer ${tokens.calendar.value}`, ...(opts.headers || {}) } });
}

/** The id of the app's own Google calendar, making it if needed; 'primary' if Google won't allow that. */
async function nookCalendar() {
  const saved = cfg().nookCal;
  if (saved) {
    const r = await raw(`${API}/calendars/${encodeURIComponent(saved)}`);
    if (r.ok) return saved;
  }
  // made from another computer already? find it by name
  const list = await raw(`${API}/users/me/calendarList?minAccessRole=owner&maxResults=250`);
  if (list.ok) {
    const found = ((await list.json()).items || []).find((c) => c.summary === NOOK_NAME && (c.description || '').includes('nurel’s nook'));
    if (found) { setCfg({ nookCal: found.id }, true); return found.id; }
  }
  const r = await raw(`${API}/calendars`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: NOOK_NAME, description: NOOK_NOTE, timeZone: tz() }) });
  if (!r.ok) {
    if (!cfg().nookCalWarned) toast('Google didn’t allow making a separate “nurel’s nook” calendar, so your dates go to your main calendar. To use a separate one, press Sync Google and allow “Make secondary calendars” on Google’s screen.', { kind: 'info', timeout: 10000 });
    setCfg({ nookCalWarned: true, calendarConsent: true }, true);
    return 'primary';
  }
  const cal = await r.json();
  setCfg({ nookCal: cal.id, nookCalWarned: false }, true);
  return cal.id;
}

const hash = (str) => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const courseLabel = (id) => { const c = id && byId('courses', id); return c ? [c.code, c.name].filter(Boolean).join(' · ') : ''; };
const NOTE = 'Added from nurel’s nook';

/** Everything the app sends to Google, as { key: event body }. */
export function wanted() {
  const s = getState();
  const out = {};
  for (const ev of s.events) {
    const b = { ...toGoogle(ev), ...colorOf(courseColor(ev.courseId) || CATEGORIES[ev.category]?.color, courseLabel(ev.courseId) || CATEGORIES[ev.category]?.label), ...(byId('courses', ev.courseId) ? { _course: ev.courseId } : {}) };
    const course = courseLabel(ev.courseId);
    b.description = [ev.notes, course && `Course: ${course}`, NOTE].filter(Boolean).join('\n\n');
    out[`ev:${ev.id}`] = b;
  }
  for (const t of s.tasks) {
    if (!t.due) continue;
    out[`task:${t.id}`] = {
      summary: `${t.done ? '✓' : '☐'} ${t.title}`,
      description: [courseLabel(t.courseId) && `Task · ${courseLabel(t.courseId)}`, NOTE].filter(Boolean).join('\n\n'),
      start: { date: t.due }, end: { date: ymd(addDays(parseYmd(t.due), 1)) },
      transparency: 'transparent', reminders: { useDefault: false }, ...colorOf(courseColor(t.courseId) || '#8a6a30', courseLabel(t.courseId) || 'Tasks'), ...(byId('courses', t.courseId) ? { _course: t.courseId } : {}),
    };
  }
  for (const cl of s.classes) {
    const c = byId('courses', cl.courseId);
    const sem = c && s.semesters.find((x) => x.id === c.semesterId);
    if (!c || !sem?.start || !sem?.end || sem.end < sem.start) continue; // classes repeat between the semester's dates
    // classes stop at the study break (only finals after it) and skip holidays and the mid-sem break
    const last = studyStart(sem) && studyStart(sem) <= sem.end ? ymd(addDays(parseYmd(studyStart(sem)), -1)) : sem.end;
    let first = parseYmd(sem.start);
    while (first.getDay() !== cl.day || breakOn(sem, ymd(first))) first = addDays(first, 1);
    const day = ymd(first);
    if (day > last) continue;
    const offDays = [];
    for (let d = addDays(first, 7); ymd(d) <= last; d = addDays(d, 7)) if (breakOn(sem, ymd(d))) offDays.push(ymd(d));
    const label = `${c.code || c.name}${cl.kind ? ` ${cl.kind}` : ''}${cl.title ? ` · ${cl.title}` : ''}`;
    const one = (date, online, link, note, o = {}) => ({
      summary: `${label}${o.suffix || ''}${online ? ' (online)' : ''}`,
      location: online ? link || 'Online' : o.room ?? cl.room ?? '',
      description: [note, online && link && `Join: ${link}`, c.code && c.name, NOTE].filter(Boolean).join('\n\n'),
      start: { dateTime: `${date}T${o.start || cl.start}:00`, timeZone: tz() },
      end: { dateTime: `${date}T${o.end || cl.end || cl.start}:00`, timeZone: tz() },
      reminders: { useDefault: false }, ...colorOf(c.color, c.code || c.name), _course: c.id,
    });
    // days that differ from the usual (cancelled, or online/in person that day) are left out of the
    // weekly series; the online/in-person ones come back as their own event
    const changed = Object.entries(cl.changes || {}).filter(([d, ch]) => ch.status !== 'note' && d >= day && d <= last && parseYmd(d).getDay() === cl.day && !breakOn(sem, d));
    const ex = [...new Set([...changed.map(([d]) => d), ...offDays])].sort();
    out[`class:${cl.id}`] = {
      ...one(day, !!cl.online, cl.link, ''),
      recurrence: [`RRULE:FREQ=WEEKLY;UNTIL=${last.replace(/-/g, '')}T235959Z`,
        ...(ex.length ? [`EXDATE;TZID=${tz()}:${ex.map((d) => `${d.replace(/-/g, '')}T${cl.start.replace(':', '')}00`).join(',')}`] : [])],
    };
    for (const [d, ch] of changed) {
      const r = ch.status === 'cancelled' && ch.replacement;
      if (r?.date) out[`class:${cl.id}:${d}:rep`] = one(r.date, !!r.online, r.link || cl.link, [ch.note, `Replaces the class of ${d}`].filter(Boolean).join(' · '), { suffix: ' (replacement)', start: r.start, end: r.end, room: r.room || '' });
      if (ch.status === 'cancelled') continue;
      out[`class:${cl.id}:${d}`] = one(d, ch.status === 'online', ch.link || cl.link, ch.note);
    }
  }
  // period days, only when switched on (Haid & qada' → Log & details): private, free, no reminders
  // semester breaks (holiday, mid-sem break, study break) as all-day bars, in their colours, shown as free
  for (const m of s.semesters) for (const br of m.breaks || []) {
    if (!br.start) continue;
    const name = br.name || BREAKS[br.kind]?.label || 'Break';
    out[`brk:${br.id}`] = {
      summary: name, description: [m.name, br.kind === 'study' ? 'Study break: classes are over; finals follow.' : 'No classes.', NOTE].filter(Boolean).join('\n\n'),
      start: { date: br.start }, end: { date: ymd(addDays(parseYmd(br.end || br.start), 1)) },
      transparency: 'transparent', reminders: { useDefault: false }, ...colorOf(BREAKS[br.kind]?.color, BREAKS[br.kind]?.label),
    };
  }
  if (s.haid?.google) for (const p of s.haid.periods || []) {
    if (!p.start) continue;
    out[`haid:${p.id}`] = {
      summary: '🌸', description: NOTE, visibility: 'private', ...colorOf('#e67c73', '🌸'), transparency: 'transparent', reminders: { useDefault: false },
      start: { date: p.start }, end: { date: ymd(addDays(parseYmd(haidEnd(p)), 1)) },
    };
  }
  return out;
}
/** A fingerprint of everything to send, to know whether anything changed since the last sync. */
export const calendarSignature = () => hash(JSON.stringify(wanted()) + (cfg().exactColors ? 'exact' : '') + (cfg().skipBreaks ? JSON.stringify(getState().semesters.map((m) => [m.id, m.start, m.end, m.breaks])) + JSON.stringify(getState().courses.map((c) => [c.code, c.name, c.semesterId])) : '') + (cfg().skipped?.length && !cfg().skipBreaks ? 'restore' : ''));
export const calendarPending = () => !!cfg().calendarEmail && calendarSignature() !== cfg().syncSig;

/** Brings the app's calendar in Google in line with the app. Returns { created, updated, removed }. */
/** One label per colour on the app's calendar: { '#rrggbb': labelId }. Labels already there (yours too) are kept. */
async function ensureLabels(cal, want) {
  const url = `${API}/calendars/${encodeURIComponent(cal)}`;
  const need = new Map();
  for (const b of Object.values(want)) if (b._hex && !need.has(b._hex)) need.set(b._hex, b._label);
  if (!need.size) return {};
  const r = await raw(url);
  if (!r.ok) return null;
  const list = [...((await r.json()).labelProperties?.eventLabels || [])];
  const map = {};
  for (const l of list) { const h = hex6(l.backgroundColor); if (h && l.id && !map[h]) map[h] = l.id; }
  let changed = false;
  for (const [h, name] of need) {
    if (map[h] || list.length >= 200) continue;
    const id = crypto.randomUUID();
    list.push({ id, backgroundColor: h, name: String(name || '').slice(0, 50) });
    map[h] = id; changed = true;
  }
  if (changed) {
    const p = await raw(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ labelProperties: { eventLabels: list } }) });
    if (!p.ok) return null; // no labels here: fall back to the 11 colours
  }
  return map;
}

/* One Google calendar per course ("nook · MAT560"), in the course's exact colour: phones (Samsung Calendar…)
   show a calendar's own colour exactly, while an event's colour can only be one of 11. The course's classes,
   tasks and dates go there; breaks, period days and dates without a course stay in "nurel’s nook".
   cfg().courseCals = { courseId: calendarId }; each is found again on another device by its description. */
const COURSE_MARK = 'nook-course:';
const courseCalName = (c) => `nook · ${c.code || c.name || 'Course'}`;
async function courseCalendars(courseIds, nookCal) {
  const saved = { ...(cfg().courseCals || {}) };
  const out = {}, failed = [];
  if (nookCal === 'primary') return out; // no secondary calendars allowed: everything stays in the main calendar
  let listed = null;
  const listMine = async () => {
    if (listed) return listed;
    const r = await raw(`${API}/users/me/calendarList?minAccessRole=owner&maxResults=250`);
    listed = r.ok ? (await r.json()).items || [] : [];
    return listed;
  };
  for (const id of courseIds) {
    const c = byId('courses', id);
    if (!c) continue;
    let calId = saved[id];
    if (calId && !(await raw(`${API}/calendars/${encodeURIComponent(calId)}`)).ok) calId = '';
    if (!calId) calId = (await listMine()).find((x) => (x.description || '').includes(`${COURSE_MARK}${id}`))?.id || '';
    if (!calId) {
      const r = await raw(`${API}/calendars`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: courseCalName(c), description: `${c.name || c.code} from nurel’s nook. Edit in the app: changes made here are replaced at the next sync.\n${COURSE_MARK}${id}`, timeZone: tz() }) });
      if (!r.ok) { failed.push(courseCalName(c)); continue; } // stays in the nook calendar
      calId = (await r.json()).id;
    }
    out[id] = calId;
  }
  // name and colour, when they changed
  const looks = { ...(cfg().courseCalLooks || {}) };
  for (const [id, calId] of Object.entries(out)) {
    const c = byId('courses', id), color = hex6(c.color) || '#c9a25e', name = courseCalName(c), was = looks[id] || {};
    if (was.cal === calId && was.color === color && was.name === name) continue;
    if (was.name !== name || was.cal !== calId) await raw(`${API}/calendars/${encodeURIComponent(calId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: name }) }).catch(() => {});
    const fg = (() => { const n = parseInt(color.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150 ? '#000000' : '#ffffff'; })();
    const r = await raw(`${API}/users/me/calendarList/${encodeURIComponent(calId)}?colorRgbFormat=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ backgroundColor: color, foregroundColor: fg, selected: true }) }).catch(() => null);
    if (r?.ok) looks[id] = { cal: calId, color, name };
  }
  // calendars of courses that are gone (or have nothing left to show): remove them
  for (const [id, calId] of Object.entries(saved)) {
    if (out[id] === calId) continue;
    if (!byId('courses', id) || !courseIds.includes(id)) { await raw(`${API}/calendars/${encodeURIComponent(calId)}`, { method: 'DELETE' }).catch(() => {}); delete looks[id]; }
  }
  setCfg({ courseCals: out, courseCalLooks: looks }, true);
  if (failed.length) toast(`Google didn’t make ${failed.join(', ')}, so ${failed.length === 1 ? 'that course stays' : 'those courses stay'} in “nurel’s nook” for now. Sync again later; if it keeps happening, press Sync Google and allow “Make secondary calendars”.`, { kind: 'info', timeout: 9000 });
  return out;
}
/** Every calendar the app keeps (the nook one and the course ones), to leave out when bringing Google events in. */
const nookCalIds = () => new Set([cfg().nookCal, ...Object.values(cfg().courseCals || {})].filter(Boolean));

async function pushEvents() {
  const cal = await nookCalendar();
  const evUrl = (calId) => `${API}/calendars/${encodeURIComponent(calId)}/events`;
  // dates sent to the main calendar by earlier versions: take them away (they come back in the new calendar)
  const old = getState().events.filter((e) => e.gcalId);
  for (const e of old) await raw(`${API}/calendars/primary/events/${encodeURIComponent(e.gcalId)}`, { method: 'DELETE' }).catch(() => {});
  if (old.length) update((s) => s.events.forEach((e) => { delete e.gcalId; }), { silent: true });

  const want = wanted();
  const courseIds = [...new Set(Object.values(want).map((b) => b._course).filter(Boolean))];
  const ccals = await courseCalendars(courseIds, cal);

  // what's there now, in the nook calendar and every course calendar
  const have = {};
  for (const calId of new Set([cal, ...Object.values(ccals), ...Object.values(cfg().courseCals || {})])) {
    let page = '';
    do {
      const q = new URLSearchParams({ privateExtendedProperty: 'nookApp=1', maxResults: '2500', ...(page ? { pageToken: page } : {}) });
      const r = await raw(`${evUrl(calId)}?${q}`);
      if (!r.ok) break;
      const data = await r.json();
      for (const g of data.items || []) {
        const key = g.extendedProperties?.private?.nookKey;
        if (key && g.status !== 'cancelled') have[key] = { ...g, _cal: calId };
      }
      page = data.nextPageToken || '';
    } while (page);
  }

  // exact colours (labels) only in the nook calendar and only when chosen; course calendars wear the course's colour
  const labels = cfg().exactColors && cal !== 'primary' ? await ensureLabels(cal, Object.fromEntries(Object.entries(want).filter(([, b]) => !ccals[b._course]))).catch(() => null) : null;
  const unlabelAll = cfg().labelsUsed !== false; // events sent with labels before (or by an older version): take the label off
  const jobs = [];
  let created = 0, updated = 0, removed = 0;
  const send = (url, method, body, v) => api('calendar', `${url}${v ? `?eventLabelVersion=${v}` : ''}`, { method, headers: { 'Content-Type': 'application/json' }, body });
  for (const [key, wantBody] of Object.entries(want)) {
    const { _hex, _label, _course, ...body } = wantBody;
    const target = ccals[_course] || cal;
    const inCourseCal = target !== cal;
    if (inCourseCal) delete body.colorId; // the calendar's own (exact) colour
    else if (labels && _hex && labels[_hex]) { body.eventLabelId = labels[_hex]; delete body.colorId; }
    const useV1 = !!body.eventLabelId; // version 1 sends labels (and ignores colorId); version 0 sends colorId, and leaving it out clears it
    const h = hash(JSON.stringify({ ...body, target, v: 2 }));
    const full = JSON.stringify({ ...body, extendedProperties: { private: { nookApp: '1', nookKey: key, nookHash: h } } });
    let g = have[key];
    if (!g) { jobs.push(() => send(evUrl(target), 'POST', full, useV1 ? 1 : 0).then(() => created++)); continue; }
    jobs.push(async () => {
      let id = g.id, from = g._cal, changed = false;
      if (from !== target) { // moved to (or out of) a course calendar
        const r = await raw(`${evUrl(from)}/${encodeURIComponent(id)}/move?destination=${encodeURIComponent(target)}`, { method: 'POST' });
        if (r.ok) { id = (await r.json()).id || id; from = target; changed = true; }
        else { await raw(`${evUrl(from)}/${encodeURIComponent(id)}`, { method: 'DELETE' }); await send(evUrl(target), 'POST', full, useV1 ? 1 : 0); updated++; return; }
      }
      const url = `${evUrl(from)}/${encodeURIComponent(id)}`;
      const strip = !body.eventLabelId && (unlabelAll || g.eventLabelId); // a label left from before
      const oldColor = inCourseCal && g.colorId; // a classic colour left from the nook calendar would hide the course calendar's colour
      if (changed || strip || oldColor || g.extendedProperties.private.nookHash !== h) {
        if (strip) await send(url, 'PUT', full, 1); // no eventLabelId: the label comes off (colorId is ignored in this mode)
        await send(url, 'PUT', full, useV1 ? 1 : 0); // version 0: sets the classic colour, or (left out) clears it
        updated++;
      }
    });
  }
  for (const [key, g] of Object.entries(have)) {
    if (!want[key]) jobs.push(() => raw(`${evUrl(g._cal)}/${encodeURIComponent(g.id)}`, { method: 'DELETE' }).then((r) => { if (r.ok || r.status === 410 || r.status === 404) removed++; }));
  }
  // a few at a time, so Google doesn't say "too many requests"
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map((j) => j()));
  setCfg({ syncSig: calendarSignature(), labelsUsed: !!labels }, true);
  return { created, updated, removed, cal };
}

/* Google's own event colours (an event can have one instead of its calendar's colour) */
const CAL_LIST = 'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=250';

/** Every calendar ticked in Google Calendar (your own, course ones, birthdays, holidays…).
 *  Falls back to the main calendar if the permission to see the list wasn't given. */
async function calendars() {
  if (!isConnected('calendar')) await connect('calendar');
  const r = await fetch(CAL_LIST, { headers: { Authorization: `Bearer ${tokens.calendar.value}` } });
  if (!r.ok) return { list: [{ id: 'primary', name: 'Google Calendar', color: '#4285f4' }], limited: true };
  const j = await r.json();
  const list = (j.items || []).filter((c) => c.selected !== false && !c.hidden && !c.deleted)
    .map((c) => ({ id: c.id, name: c.summaryOverride || (c.primary ? accountOf('calendar') || c.summary : c.summary) || 'Calendar', color: c.backgroundColor || '#4285f4', primary: !!c.primary, write: c.accessRole === 'owner' || c.accessRole === 'writer' }));
  return { list: list.length ? list : [{ id: 'primary', name: 'Google Calendar', color: '#4285f4' }], limited: false };
}

/** Bring in Google Calendar events from two months ago to eight months ahead (shown, not edited). */
async function pullEvents() {
  const { list: all, limited } = await calendars();
  const mine = nookCalIds();
  const list = all.filter((c) => !mine.has(c.id) && !/^nook · /.test(c.name)); // the app's own calendars are already in the app
  const events = [];
  const skipOn = !!cfg().skipBreaks, toSkip = [];
  for (const cal of list) {
    let page = '', labels = null; // the calendar's custom event colours (labels), read when an event uses one
    const labelColor = async (id) => {
      if (!labels) { labels = {}; try { const r = await raw(`${API}/calendars/${encodeURIComponent(cal.id)}`); if (r.ok) for (const l of (await r.json()).labelProperties?.eventLabels || []) labels[l.id] = l.backgroundColor; } catch { /* keep the calendar's colour */ } }
      return labels[id] || '';
    };
    do {
      const params = new URLSearchParams({
        timeMin: addDays(new Date(), -62).toISOString(),
        timeMax: addDays(new Date(), 245).toISOString(),
        singleEvents: 'true', orderBy: 'startTime', maxResults: '2500', ...(page ? { pageToken: page } : {}),
      });
      let data;
      try { data = await api('calendar', `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events?${params}`); }
      catch (e) { if (cal.id === 'primary' || cal.primary) throw e; break; } // one calendar that can't be read doesn't stop the rest
      page = data.nextPageToken || '';
      for (const g of data.items || []) {
        if (g.status === 'cancelled' || g.extendedProperties?.private?.nookId || g.extendedProperties?.private?.nookApp) continue; // skip the app's own dates
        const dt = g.start?.dateTime ? new Date(g.start.dateTime) : null;
        const date = dt ? ymd(dt) : g.start?.date;
        if (!date) continue;
        // a class session of a repeating event in a calendar you can edit, on a break day: take it off in Google
        if (skipOn && cal.write && g.recurringEventId && date >= ymd(new Date()) && !gShown({ cal: cal.name, title: g.summary || '' }, date)) {
          toSkip.push({ cal: cal.id, calName: cal.name, id: g.id, date, title: g.summary || '' });
          continue;
        }
        // last day it covers (Google's all-day end date is the day after; a timed end at midnight belongs to the day before)
        const last = g.end?.dateTime ? ymd(new Date(new Date(g.end.dateTime).getTime() - 1)) : g.end?.date ? ymd(addDays(parseYmd(g.end.date), -1)) : '';
        events.push({
          id: `${cal.id}|${g.id}`, title: g.summary || '(no title)', link: g.htmlLink || '',
          date, time: dt ? hhmm(dt) : '',
          endTime: dt && g.end?.dateTime ? hhmm(new Date(g.end.dateTime)) : '',
          endDate: last > date ? last : '',
          color: (g.eventLabelId && await labelColor(g.eventLabelId)) || EVENT_COLORS[g.colorId] || cal.color, cal: cal.name,
        });
      }
    } while (page);
  }
  const skipped = await applyBreakSkips(toSkip);
  update((s) => {
    s.googleEvents = events;
    s.settings.google = { ...(s.settings.google || {}), skipped };
    s.googleCalendars = list.map(({ id, name, color }) => ({ id, name, color })).filter((c) => events.some((e) => e.cal === c.name));
    s.settings.google = { ...(s.settings.google || {}), lastSync: Date.now() };
  });
  if (limited) {
    setCfg({ calendarConsent: true }, true);
    tokens.calendar = null; // the next Sync asks Google again, for the missing permission
    toast('Only your main Google calendar came in. To bring in the others too (courses, birthdays, holidays…), press Sync Google again and allow “See all your calendars” on Google’s screen.', { kind: 'info', timeout: 9000 });
  }
  return events.length;
}

/* Breaks in your own Google calendars (Settings → Google, off unless you turn it on): class sessions of
   repeating events in calendars you can edit are cancelled in Google on break days (and after the study break,
   except finals), so phones that show Google Calendar (Samsung Calendar, Google Calendar app) follow too.
   Only single sessions are cancelled, never the whole series, and each is remembered in settings.google.skipped
   so it comes back when the break is moved or removed, or the switch is turned off. */
async function applyBreakSkips(toSkip) {
  const before = cfg().skipped || [];
  const key = (x) => `${x.cal}|${x.id}`;
  const want = new Map(toSkip.map((x) => [key(x), x]));
  const url = (x) => `${API}/calendars/${encodeURIComponent(x.cal)}/events/${encodeURIComponent(x.id)}`;
  const kept = [];
  // newly on a break: cancel just that session
  for (const x of toSkip) {
    if (before.some((b) => key(b) === key(x))) { kept.push(x); continue; }
    const r = await raw(url(x), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'cancelled' }) }).catch(() => null);
    if (r?.ok) kept.push(x); // if Google refused, it stays there (the nook still hides it)
  }
  // no longer on a break (or the switch is off): bring the session back
  for (const b of before) {
    if (want.has(key(b))) continue;
    // a cancelled session isn't listed by Google any more: keep it off while its day is still a break
    if (cfg().skipBreaks && b.date >= ymd(new Date()) && !gShown({ cal: b.calName || '', title: b.title }, b.date)) { kept.push(b); continue; }
    if (b.date < ymd(new Date())) continue; // past sessions are left as they are
    const r = await raw(url(b), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'confirmed' }) }).catch(() => null);
    if (!r?.ok && r?.status !== 404 && r?.status !== 410) kept.push(b); // try again next sync
  }
  return kept;
}
/** Turn the break switch on or off; the next sync applies it (and turning it off restores the sessions). */
/** Exact colours through Google's labels (Google Calendar app and website), or the 11 classic colours (every phone). */
export const setExactColors = (on) => setCfg({ exactColors: !!on });
export const skipBreaksOn = () => !!cfg().skipBreaks;
export const setSkipBreaks = (on) => setCfg({ skipBreaks: !!on });

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

let syncing = false;
export async function syncCalendar({ quiet = false } = {}) {
  if (syncing) return;
  syncing = true;
  try {
    const sent = await pushEvents();
    const got = await pullEvents();
    if (!quiet) {
      const parts = [sent.created && `${sent.created} added`, sent.updated && `${sent.updated} updated`, sent.removed && `${sent.removed} removed`].filter(Boolean);
      toast(`${parts.length ? `In the “${sent.cal === 'primary' ? 'main' : NOOK_NAME}” calendar: ${parts.join(', ')}.` : 'Google already had all your dates.'} Brought in ${got} Google event${got === 1 ? '' : 's'}.`, { title: 'Calendar synced', kind: 'success' });
    }
  } finally { syncing = false; }
}

/* ---------------- Automatic calendar sync ----------------
 * While Google's sign-in is fresh (an hour after connecting or syncing), changes go to Google a few
 * seconds after you make them, and Google's events are fetched every half hour. When the sign-in has
 * run out, the app asks at most once a day with a one-click "Sync now" (Google needs that click).
 */
export const autoSyncOn = () => cfg().autoSync !== false;
export const setAutoSync = (on) => setCfg({ autoSync: !!on });
let syncTimer = 0, syncAsking = false;
async function autoSync({ pull = false } = {}) {
  if (!autoSyncOn() || !cfg().calendarEmail || location.protocol === 'file:' || !navigator.onLine || syncing) return;
  const pending = calendarPending();
  const stale = Date.now() - (cfg().lastSync || 0) > 30 * 60_000;
  if (!pending && !(pull && stale)) return;
  if (isConnected('calendar')) {
    try { await syncCalendar({ quiet: true }); } catch (e) { console.warn('Calendar sync failed, will try again later', e); }
    return;
  }
  if (syncAsking || cfg().syncAsked === dayKey()) return;
  syncAsking = true;
  setCfg({ syncAsked: dayKey() }, true);
  toast(pending ? 'You have calendar changes that aren’t in Google Calendar yet.' : 'Bring in your latest Google Calendar events?', {
    title: 'Google Calendar', kind: 'info', timeout: 0,
    actions: [
      { label: 'Sync now', onClick: async () => { syncAsking = false; try { await connect('calendar'); await syncCalendar(); } catch (e) { toast(e.message, { title: 'Google', kind: 'error', timeout: 8000 }); } } },
      { label: 'Later', onClick: () => { syncAsking = false; } },
    ],
  });
}
export function initAutoSync() {
  subscribe(() => { clearTimeout(syncTimer); syncTimer = setTimeout(() => autoSync(), 5000); });
  setTimeout(() => autoSync({ pull: true }), 20_000);
  setInterval(() => autoSync({ pull: true }), 30 * 60_000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && setTimeout(() => autoSync({ pull: true }), 4000));
}

/** Google events on a day (one-day ones; events over several days are drawn as bars, see spansOn). */
export const googleOn = (date) => (getState().googleEvents || []).filter((g) => g.date === date && !(g.endDate > g.date)).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));

/* For live sync (js/livesync.js): Drive requests only while the sign-in is fresh (never a pop-up by itself). */
export const driveFresh = () => isConnected('drive');
export const driveApi = (url, opts) => api('drive', url, opts);
export const driveRaw = (url, opts = {}) => fetch(url, { ...opts, headers: { Authorization: `Bearer ${tokens.drive?.value}`, ...(opts.headers || {}) } });
export const DRIVE_FILES = DRIVE, DRIVE_UPLOAD = UPLOAD;

/* ---------------- Drive backup ---------------- */

async function findBackup() {
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${BACKUP_NAME}'`, fields: 'files(id,modifiedTime,size)', orderBy: 'modifiedTime desc' });
  return (await api('drive', `${DRIVE}?${q}`)).files?.[0] || null;
}

export async function backupToDrive({ quiet = false } = {}) {
  const payload = JSON.stringify(await buildBackup());
  const existing = await findBackup();
  const meta = existing ? {} : { name: BACKUP_NAME, parents: ['appDataFolder'] };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  form.append('file', new Blob([payload], { type: 'application/json' }));
  const url = existing ? `${UPLOAD}/${existing.id}?uploadType=multipart` : `${UPLOAD}?uploadType=multipart`;
  await api('drive', url, { method: existing ? 'PATCH' : 'POST', body: form });
  setCfg({ lastBackup: Date.now() });
  if (quiet) { toast(`Today’s backup is saved in the Google Drive of ${accountOf('drive') || 'your account'}.`, { title: 'Daily Drive backup', kind: 'success', timeout: 4000 }); return; }
  toast(`Backed up to the Google Drive of ${accountOf('drive') || 'your account'} (${(payload.length / 1048576).toFixed(1)} MB).`, { title: 'Drive backup', kind: 'success' });
}

export async function restoreFromDrive() {
  const f = await findBackup();
  if (!f) throw new Error('No backup found in your Google Drive yet.');
  const data = await api('drive', `${DRIVE}/${f.id}?alt=media`);
  await restoreBackup(data);
  return f.modifiedTime;
}

/* ---------------- .ics file (works without Google) ---------------- */

/** All dates as an .ics file, which Google Calendar, Apple Calendar and Outlook can import. */
export function icsFile() {
  const esc = (t) => String(t || '').replace(/[\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nurels Nook//Study desk//EN', 'CALSCALE:GREGORIAN'];
  for (const ev of getState().events) {
    const d = ev.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${ev.id}@nurels-nook`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(ev.title)}`);
    const last = ev.endDate > ev.date ? ev.endDate : ev.date;
    if (ev.time) {
      const t = ev.time.replace(':', '') + '00';
      const end = ev.endTime ? new Date(`${last}T${ev.endTime}`) : new Date(new Date(`${last}T${ev.time}`).getTime() + 3600000);
      lines.push(`DTSTART:${d}T${t}`, `DTEND:${ymd(end).replace(/-/g, '')}T${String(end.getHours()).padStart(2, '0')}${String(end.getMinutes()).padStart(2, '0')}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${ymd(addDays(parseYmd(last), 1)).replace(/-/g, '')}`);
    }
    if (ev.notes) lines.push(`DESCRIPTION:${esc(ev.notes)}`);
    for (const l of (ev.leads || []).slice(0, 5)) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.title)}`, `TRIGGER:-PT${leadMinutes(l)}M`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Blob([lines.join('\r\n')], { type: 'text/calendar' });
}


/* ---------------- Daily automatic backup ----------------
 * Once a day, while the app is open, the backup is saved to the Drive account you connected.
 * Google's sign-in lasts an hour and can only be renewed by a click, so when it has run out the app
 * asks once with a "Back up now" button (one click, usually no account picker) instead.
 */
const dayKey = (t = Date.now()) => ymd(new Date(t));
export const autoBackupOn = () => cfg().autoBackup !== false;
export const setAutoBackup = (on) => setCfg({ autoBackup: !!on });

/** Due when Drive has been set up, it's switched on, and nothing was saved today. */
export function backupDue() {
  const g = cfg();
  return location.protocol !== 'file:' && autoBackupOn() && !!clientId() && !!g.driveEmail && dayKey(g.lastBackup || 0) !== dayKey();
}

let asking = false, running = false;
async function autoBackup() {
  if (running || !backupDue() || !navigator.onLine) return;
  if (isConnected('drive')) {
    running = true;
    try { await backupToDrive({ quiet: true }); } catch (e) { console.warn('Daily backup failed, will try again later', e); }
    finally { running = false; }
    return;
  }
  if (asking || cfg().backupAsked === dayKey()) return; // ask at most once a day
  asking = true;
  setCfg({ backupAsked: dayKey() }, true);
  toast(`Save today’s backup to the Google Drive of ${accountOf('drive')}?`, {
    title: 'Daily Drive backup', kind: 'info', timeout: 0,
    actions: [
      { label: 'Back up now', onClick: async () => {
        asking = false;
        try { await connect('drive'); await backupToDrive({ quiet: true }); }
        catch (e) { toast(e.message, { title: 'Drive backup', kind: 'error', timeout: 8000 }); }
      } },
      { label: 'Not today', onClick: () => { asking = false; } },
    ],
  });
}

/** Start checking: soon after opening, every 30 minutes, and when you come back to the tab. */
export function initAutoBackup() {
  setTimeout(autoBackup, 15_000);
  setInterval(autoBackup, 30 * 60_000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && setTimeout(autoBackup, 3000));
}
/** Right after connecting Drive: back up now if today's backup is still missing. */
export const backupIfDue = () => autoBackup();
