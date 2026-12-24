// Which course a Google event belongs to (a calendar named after the course, or the course's code or
// name in the title), and whether a course's event shows on a date given the semester's breaks.
// Used by the calendar (to hide classes) and by Google sync (to take your own Google classes off during breaks).
import { getState } from './store.js';
import { breakOn, studyStart, semesterOn } from './semesters.js';

const norm = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); // 'MAT 530' = 'mat530'
export function courseForCal(name) {
  const n = norm(name);
  return n ? getState().courses.find((c) => (c.code && norm(c.code) === n) || norm(c.name) === n) || null : null;
}
/** A course named in an event's title ("MAT560 Lecture", "Test 1 — Discrete Maths"): its code, or its full name. */
export function courseInText(text) {
  const n = norm(text);
  if (!n) return null;
  let best = null, len = 0;
  for (const c of getState().courses) {
    for (const k of [norm(c.code), norm(c.name)]) if (k.length >= 4 && k.length > len && n.includes(k)) { best = c; len = k.length; }
  }
  return best;
}
/** The course of a Google event { cal, title }. */
export const gCourse = (g) => courseForCal(g.cal) || courseInText(g.title);

/* On holidays and breaks a course's classes are off (tests, quizzes and deadlines still show);
   from the study break on only the final papers stay. */
const FINAL = /\b(final|exam|examination|peperiksaan|paper|kertas)\b/i;
const ASSESS = /\b(final|exam|examination|peperiksaan|paper|kertas|test|quiz|kuiz|ujian|assignment|tugasan|due|deadline|submi\w*|project|projek|presentation|pembentangan|viva)\b/i;
/** Whether a Google event { cal, title } shows on a date. */
export function gShown(g, date) {
  const c = gCourse(g);
  if (!c) return true;
  const sem = semesterOn(date, getState().semesters.find((x) => x.id === c.semesterId));
  if (!sem) return true;
  const st = studyStart(sem);
  if (st && date >= st) return FINAL.test(g.title);
  return !breakOn(sem, date) || ASSESS.test(g.title);
}
