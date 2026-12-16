// Hijri (Islamic) dates beside the ordinary ones, from the browser's own Umm al-Qura calendar,
// with Malay month names (Rejab, Syaaban, Ramadan…). Moon sighting in Malaysia can put a month a day
// earlier or later, so the calendar lets you shift it by a day or two (settings.hijriAdjust).
import { getState } from './store.js';
import { parseYmd } from './util.js';

let fmt = null;
try {
  fmt = new Intl.DateTimeFormat('ms-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
  if (!/islamic/.test(fmt.resolvedOptions().calendar)) fmt = null;
} catch { fmt = null; }

export const hijriSupported = () => !!fmt;
export const hijriOn = () => !!fmt && getState().settings.hijri !== false;
export const hijriAdjust = () => +getState().settings.hijriAdjust || 0;

const cache = new Map();
/** { day, month, year } for a 'YYYY-MM-DD' date, or null when Hijri dates are off. */
export function hijri(date) {
  if (!hijriOn()) return null;
  const adj = hijriAdjust();
  const key = `${date}|${adj}`;
  if (!cache.has(key)) {
    const d = parseYmd(date);
    d.setDate(d.getDate() + adj);
    const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
    cache.set(key, { day: +p.day, month: p.month, year: +p.year });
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
