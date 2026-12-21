// Hijri (Islamic) dates beside the ordinary ones, from the browser's own Umm al-Qura calendar,
// with Malay month names (Rejab, Syaaban, Ramadan…). Moon sighting in Malaysia can put a month a day
// earlier or later, so the calendar lets you shift it by a day or two (settings.hijriAdjust).
import { getState } from './store.js';
import { parseYmd } from './util.js';

let fmt = null, fmtNum = null;
try {
  fmt = new Intl.DateTimeFormat('ms-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
  if (!/islamic/.test(fmt.resolvedOptions().calendar)) fmt = null;
  fmtNum = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { month: 'numeric' });
} catch { fmt = null; }

export const hijriSupported = () => !!fmt;
export const hijriOn = () => !!fmt && getState().settings.hijri !== false;
export const hijriAdjust = () => +getState().settings.hijriAdjust || 0;

const cache = new Map();
/** { day, month, year } for a 'YYYY-MM-DD' date, or null when Hijri dates are off. */
export function hijri(date) {
  return hijriOn() ? hijriAny(date) : null;
}
/** The same, even with Hijri dates hidden on the calendar (for Ramadan in the haid tracker). */
export function hijriAny(date) {
  if (!fmt) return null;
  const adj = hijriAdjust();
  const key = `${date}|${adj}`;
  if (!cache.has(key)) {
    const d = parseYmd(date);
    d.setDate(d.getDate() + adj);
    const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
    cache.set(key, { day: +p.day, month: p.month, m: +fmtNum.format(d), year: +p.year });
  }
  return cache.get(key);
}

/** "11 Rejab 1448 H" */
export const hijriLabel = (date) => { const h = hijri(date); return h ? `${h.day} ${h.month} ${h.year} H` : ''; };

/** "Jamadilakhir – Rejab 1448 H" for a range of dates. */
export function hijriRange(from, to) {
  const a = hijri(from), z = hijri(to);
  if (!a || !z) return '';
  if (a.month === z.month && a.year === z.year) return `${a.month} ${a.year} H`;
  return a.year === z.year ? `${a.month} – ${z.month} ${z.year} H` : `${a.month} ${a.year} – ${z.month} ${z.year} H`;
}

/* The main Islamic days, by Hijri month and day. `match` spots the same day already brought in from a
   Google holidays calendar, so it isn't shown twice. */
const DAYS = [
  { m: 1, d: 1, name: 'Awal Muharram (Maal Hijrah)', match: /muharram|maal hijrah|hijri new year|islamic new year/i },
  { m: 1, d: 10, name: 'Hari Asyura', match: /asyura|ashura/i },
  { m: 3, d: 12, name: 'Maulidur Rasul', match: /maulid|prophet muhammad|mawlid/i },
  { m: 7, d: 27, name: 'Israk dan Mikraj', match: /isra|israk|mi.?raj/i },
  { m: 8, d: 15, name: 'Nisfu Syaaban', match: /nisfu|sha.?ban/i },
  { m: 9, d: 1, name: 'Awal Ramadan', match: /awal ramadan|ramadan begins|first day of ramadan/i },
  { m: 9, d: 17, name: 'Nuzul Al-Quran', match: /nuzul/i },
  { m: 10, d: 1, name: 'Hari Raya Aidilfitri', match: /aidilfitri|raya puasa|eid al.?fitr|hari raya (?!haji)/i },
  { m: 12, d: 9, name: 'Hari Arafah', match: /arafah|arafat/i },
  { m: 12, d: 10, name: 'Hari Raya Aidiladha', match: /aidiladha|raya haji|eid al.?adha/i },
];
/** The Islamic day on a date, if any: { name }. */
export function islamicDay(date, googleTitles = []) {
  const h = hijri(date);
  if (!h) return null;
  const day = DAYS.find((x) => x.m === h.m && x.d === h.day);
  if (!day || googleTitles.some((t) => day.match.test(t))) return null;
  return { name: day.name };
}
