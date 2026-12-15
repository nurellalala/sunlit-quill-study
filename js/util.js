// Small shared helpers: DOM, dates, formatting.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const pad = (n) => String(n).padStart(2, '0');

/* ---------- dates (always local time, stored as YYYY-MM-DD) ---------- */
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => ymd(new Date());
export const parseYmd = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const dayOffset = (n) => ymd(addDays(new Date(), n));
export const daysUntil = (s) => Math.round((parseYmd(s) - parseYmd(todayStr())) / 864e5);

export const fmtDate = (s, opts = { month: 'short', day: 'numeric' }) =>
  parseYmd(s).toLocaleDateString(undefined, opts);

export const fmtTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

/** "8:00 – 10:00" (or just "8:00" when there's no end time). */
export const fmtTimeRange = (t, end) => (!t ? '' : end && end !== t ? `${fmtTime(t)} – ${fmtTime(end)}` : fmtTime(t));

export function countdown(dateStr, done = false) {
  if (done) return { text: 'Done', cls: 'done' };
  const n = daysUntil(dateStr);
  if (n === 0) return { text: 'Today', cls: 'today' };
  if (n < 0) return { text: `${-n}d overdue`, cls: 'overdue' };
  if (n === 1) return { text: 'Tomorrow', cls: 'soon' };
  if (n <= 7) return { text: `${n} days`, cls: 'soon' };
  return { text: `${n} days`, cls: 'later' };
}

/* ---------- text / numbers ---------- */
export const wordCount = (t) => (String(t || '').trim().match(/\S+/g) || []).length;
export const fmtNum = (n) => Number(n || 0).toLocaleString();
export const fmtBytes = (b) => {
  if (!b) return '—';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(b < 10 && i ? 1 : 0)} ${u[i]}`;
};
export const fmtClock = (sec) => {
  sec = Math.max(0, Math.ceil(sec));
  return `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
};

export const debounce = (fn, ms = 300) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};

export const isTyping = (e) => {
  const t = e.target;
  return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
};

/** Deterministic PRNG so the library backdrop looks the same on every redraw. */
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function download(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export const blobToDataURL = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

export const dataURLToBlob = async (url) => (await fetch(url)).blob();
