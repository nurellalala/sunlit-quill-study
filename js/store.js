// Central app state, persisted to localStorage. File blobs live in IndexedDB (see db.js).
import { uid, dayOffset, wordCount } from './util.js';

const KEY = 'sunlit-quill-study:v1';
const listeners = new Set();

export const CATEGORIES = {
  study: { label: 'Study session', color: '#6cb89a' },
  sprint: { label: 'Writing sprint', color: '#9be0c3' },
  class: { label: 'Class / lecture', color: '#8fa9c9' },
  exam: { label: 'Exam', color: '#d0775b' },
  submission: { label: 'Submission', color: '#c9a25e' },
  milestone: { label: 'Book milestone', color: '#b48ad6' },
  personal: { label: 'Personal', color: '#e0b7a0' },
};
export const TAGS = ['Course Deadline', 'Exam', 'Book Milestone', 'Personal'];
export const LEAD_PRESETS = [
  { v: 0, u: 'd', label: 'On the day' },
  { v: 1, u: 'd', label: '1 day before' },
  { v: 3, u: 'd', label: '3 days before' },
  { v: 7, u: 'd', label: '1 week before' },
];
export const leadLabel = (l) =>
  LEAD_PRESETS.find((p) => p.v === l.v && p.u === l.u)?.label ||
  `${l.v} ${l.u === 'h' ? (l.v === 1 ? 'hour' : 'hours') : l.v === 1 ? 'day' : 'days'} before`;

function defaults() {
  return {
    version: 1,
    settings: {
      lamp: 'warm', // off | warm | focus
      ambience: false,
      chime: true,
      currentSemester: '', // semester id marked current ('' = pick by dates)
      studyCourse: '', // course you're studying in focus sessions ('' = general), see js/studystats.js
      sessionGoal: 0, // focus sessions a day; the timer stops when it's reached (0 = no goal)
      autoBreak: true, // a break starts by itself when a focus session or sprint ends
      autoStart: false, // the next focus session starts by itself when a break ends
      notifications: false,
      cleanDesk: true, // desk shows no buttons; the top bar slides in from the top edge
      preset: '25/5',
      focusMin: 25,
      breakMin: 5,
      longBreakMin: 15,
      longEvery: 4,
      activeBookId: null,
      laptopTab: 'manuscript',
      laptopCourseId: null,
      scratchOpen: false,
      customBg: false, // timestamp when a custom background image is stored
      spots: {}, // where the clock, laptop screen, lamp… sit on the picture (js/spots.js)
      bgPos: 'center',
      buttonColor: null, // '#rrggbb' chosen in Settings for buttons and highlights, or null to follow the picture
      autoTheme: true, // recolour the app from the background picture
      google: { clientId: '', connectedOnce: false }, // Google Calendar + Drive (js/google.js)
      spotify: { clientId: '' }, // Spotify developer app, for song artists and playlist import (js/spotify.js)
      mode: 'auto', // 'light' | 'dark' | 'auto' (follow the device)
      textSize: 100, // % of normal; each device/copy keeps its own
      focusMusic: { plId: '', pauseOnBreak: true }, // playlist that starts with focus sessions (js/nowplaying.js)
      player: { shuffle: false, repeat: 'all' },
      themeStrength: 'rich', // 'soft' | 'rich' | 'vivid': how strongly the picture's colours tint the app
      theme: null, // { h, s, h2, s2 } read from the picture by js/theme.js
      themeKey: null, // which picture `theme` was read from (see js/background.js)
    },
    timer: { mode: 'focus', running: false, endAt: null, remaining: null, sessions: 0, todayCount: 0, day: null, sprint: null },
    scratch: '',
    books: [],
    characters: [],
    playlists: [],
    events: [],
    semesters: [], // [{ id, name, start, end }] in your order, see js/semesters.js
    courses: [],
    tasks: [],
    classes: [], // weekly timetable, see js/schedule.js
    googleCalendars: [], // the Google calendars those events came from: { id, name, color }
    googleEvents: [], // read-only copy of Google Calendar events (js/google.js)
    folders: [],
    files: [],
    sprints: [],
    studyLog: [],
    reminderLog: {},
    // haid (period) log and qada' fasts, see js/haid.js. Stays on this device (and in backups), never sent to Google.
    haid: { marks: true, periods: [], qada: [], adjust: {} },
  };
}

function seed(s) {
  const bookId = uid();
  const ch1 = uid(), ch2 = uid();
  s.books.push({
    id: bookId,
    title: 'The Lantern Archive',
    tagline: 'A night archivist catalogs forgotten memories — until she finds one of her own.',
    synopsis:
      'In a city where unwanted memories are bound into books and shelved beneath the old reading room, Isolde Vane keeps the night watch. When a volume appears bearing her handwriting and a date she cannot remember, she must decide whether some stories are meant to stay closed.',
    genre: 'Literary fantasy',
    status: 'Drafting',
    goal: 80000,
    extraWords: 0,
    coverColor: '#2f5a4a',
    hasCover: false,
    chapters: [
      {
        id: ch1,
        title: 'I. The Night Shift',
        text:
          'The lamps of the Grand Reading Room were never fully dark. Even at three in the morning, when the last scholar had gathered his papers and the brass doors had sighed shut, a green glow lingered over the long tables like a held breath.\n\nIsolde liked the hour best. The books were quieter then — not silent, never silent — but settled, the way a house settles after guests have gone. She walked the second balcony with her ledger pressed to her chest, counting spines.',
      },
      {
        id: ch2,
        title: 'II. Marginalia',
        text:
          'The volume was bound in faded green cloth, its corners soft as moth wings. Someone had written in the margins. Isolde knew the slant of those letters the way she knew her own reflection.\n\nShe closed it. Opened it again. The ink did not change its mind.',
      },
    ],
    wordLog: [],
    createdAt: Date.now(),
  });
  s.settings.activeBookId = bookId;

  const isolde = uid(), corvin = uid();
  s.characters.push(
    {
      id: isolde, bookId, name: 'Isolde Vane', role: 'Protagonist',
      traits: ['meticulous', 'quietly stubborn', 'afraid of forgetting'],
      relationships: 'Apprentice to Corvin Hale; estranged from her sister Mara.',
      quote: 'Every book remembers who opened it last.',
      aesthetic: 'Ink-stained cuffs, green cardigan, brass reading glasses on a chain, rain on tall windows.',
      twist: 'She bound her own memories into the Archive to protect Mara — and chose to forget.',
      spoiler: true, color: '#6cb89a',
    },
    {
      id: corvin, bookId, name: 'Corvin Hale', role: 'Mentor',
      traits: ['charming', 'evasive', 'collects pocket watches'],
      relationships: 'Head Archivist; knows more about Isolde’s past than he admits.',
      quote: 'A closed book is still a story. It is simply a patient one.',
      aesthetic: 'Velvet waistcoat, pipe smoke, a key ring heavier than it should be.',
      twist: 'He is the original author of the Archive’s binding spell.',
      spoiler: true, color: '#c9a25e',
    }
  );

  s.playlists.push(
    {
      id: uid(), name: 'Rain on Tall Windows', type: 'study', bookId: null, groupBy: 'mood', groupValue: 'Calm focus',
      embedUrl: '', description: 'Low, steady, wordless — for long reading sessions.',
      tracks: [
        { id: uid(), title: 'Library rain (in-app ambience)', artist: 'nurel’s nook', url: '' },
        { id: uid(), title: 'Gymnopédie No. 1', artist: 'Erik Satie', url: '' },
        { id: uid(), title: 'Clair de Lune', artist: 'Claude Debussy', url: '' },
      ],
    },
    {
      id: uid(), name: 'Isolde’s Theme', type: 'soundtrack', bookId, groupBy: 'character', groupValue: isolde,
      embedUrl: '', description: 'Melancholy strings, music-box motifs, and the sound of old paper.',
      tracks: [
        { id: uid(), title: 'Spiegel im Spiegel', artist: 'Arvo Pärt', url: '' },
        { id: uid(), title: 'On the Nature of Daylight', artist: 'Max Richter', url: '' },
      ],
    }
  );

  const lit = uid(), psy = uid(), sem = uid();
  s.semesters.push({ id: sem, name: 'This semester', start: '', end: '' });
  s.settings.currentSemester = sem;
  s.courses.push(
    { id: lit, name: 'Medieval Literature', code: 'LIT 214', instructor: 'Dr. Ashcombe', color: '#c9a25e', semesterId: sem },
    { id: psy, name: 'Cognitive Psychology', code: 'PSY 230', instructor: 'Prof. Lindqvist', color: '#6cb89a', semesterId: sem }
  );
  s.settings.laptopCourseId = lit;
  s.classes.push(
    { id: uid(), courseId: lit, day: 1, start: '09:00', end: '10:30', kind: 'Lecture', room: 'Hall B2', title: '' },
    { id: uid(), courseId: lit, day: 3, start: '09:00', end: '10:30', kind: 'Lecture', room: 'Hall B2', title: '' },
    { id: uid(), courseId: psy, day: 2, start: '11:00', end: '12:30', kind: 'Lecture', room: 'Sci 104', title: '' },
    { id: uid(), courseId: psy, day: 4, start: '14:00', end: '15:00', kind: 'Tutorial', room: 'Sci 210', title: '' }
  );

  const fLit = uid(), fPsy = uid(), fBook = uid();
  s.folders.push(
    { id: fLit, kind: 'course', refId: lit, name: 'Medieval Literature', color: '#c9a25e', createdAt: Date.now() },
    { id: fPsy, kind: 'course', refId: psy, name: 'Cognitive Psychology', color: '#6cb89a', createdAt: Date.now() },
    { id: fBook, kind: 'book', refId: bookId, name: 'The Lantern Archive', color: '#2f5a4a', createdAt: Date.now() },
    { id: uid(), kind: 'custom', refId: null, name: 'Inspiration & Moodboards', color: '#b48ad6', createdAt: Date.now() }
  );
  s.files.push(
    {
      id: uid(), folderId: fLit, kind: 'note', name: 'Chaucer — reading questions.txt', type: 'text/plain',
      text: '1. How does the frame narrative shape our trust in each pilgrim?\n2. Compare the Wife of Bath’s prologue with her tale.\n3. Find three examples of estates satire.',
      size: 180, addedAt: Date.now(),
    },
    {
      id: uid(), folderId: fBook, kind: 'note', name: 'Worldbuilding — the binding spell.txt', type: 'text/plain',
      text: 'Memories are bound with ink made from lamp soot and the reader’s own tears.\nA bound memory can be read by anyone — but only remembered by its owner.',
      size: 150, addedAt: Date.now(),
    },
    {
      id: uid(), folderId: fPsy, kind: 'link', name: 'Working memory — open textbook chapter', type: 'link',
      url: 'https://en.wikipedia.org/wiki/Working_memory', size: 0, addedAt: Date.now(),
    }
  );

  s.tasks.push(
    { id: uid(), courseId: lit, title: 'Read The Pardoner’s Tale', due: dayOffset(2), done: false },
    { id: uid(), courseId: lit, title: 'Outline essay on estates satire', due: dayOffset(4), done: false },
    { id: uid(), courseId: psy, title: 'Problem set 6 — attention', due: dayOffset(5), done: false },
    { id: uid(), courseId: psy, title: 'Flashcards: memory models', due: dayOffset(-1), done: true }
  );

  const ev = (o) => ({ id: uid(), time: '', notes: '', courseId: '', bookId: '', done: false, important: false, tag: '', leads: [], ...o });
  s.events.push(
    ev({ title: 'Deep study — Cognitive Psych', date: dayOffset(0), time: '16:00', category: 'study', courseId: psy, leads: [{ v: 1, u: 'h' }] }),
    ev({ title: 'Writing sprint: Chapter III', date: dayOffset(1), time: '20:00', category: 'sprint', bookId }),
    ev({ title: 'Library card renewal', date: dayOffset(1), category: 'personal', important: true, tag: 'Personal', leads: [{ v: 0, u: 'd' }] }),
    ev({ title: 'Estates satire essay due', date: dayOffset(6), time: '23:59', category: 'submission', courseId: lit, important: true, tag: 'Course Deadline', leads: [{ v: 1, u: 'd' }, { v: 3, u: 'd' }] }),
    ev({ title: 'PSY 230 Midterm', date: dayOffset(10), time: '09:30', category: 'exam', courseId: psy, important: true, tag: 'Exam', leads: [{ v: 1, u: 'd' }, { v: 7, u: 'd' }] }),
    ev({ title: 'Finish Act I draft', date: dayOffset(24), category: 'milestone', bookId, important: true, tag: 'Book Milestone', leads: [{ v: 7, u: 'd' }] }),
    ev({ title: 'Submit reading response', date: dayOffset(-2), category: 'submission', courseId: lit, important: true, tag: 'Course Deadline', done: true })
  );
  s.scratch = 'Idea: the Archive’s lamps dim whenever someone lies nearby…';
  return s;
}

/* Deleting a course or book takes everything that belongs to it along (its folder is kept elsewhere). */
export function forgetCourse(s, id) {
  s.courses = s.courses.filter((x) => x.id !== id);
  s.classes = s.classes.filter((x) => x.courseId !== id);
  s.tasks = s.tasks.filter((t) => t.courseId !== id);
  s.events = s.events.filter((ev) => ev.courseId !== id);
  (s.studyLog || []).forEach((l) => { if (l.courseId === id) l.courseId = ''; }); // the hours you studied still count, as general study
  if (s.settings.studyCourse === id) s.settings.studyCourse = '';
}
export function forgetBook(s, id) {
  s.characters = s.characters.filter((c) => c.bookId !== id);
  s.events = s.events.filter((ev) => ev.bookId !== id);
}
/* Things left behind by a course or book deleted before this was done. */
function prune(s) {
  const courses = new Set(s.courses.map((c) => c.id)), books = new Set(s.books.map((b) => b.id));
  s.tasks = s.tasks.filter((t) => !t.courseId || courses.has(t.courseId));
  s.classes = s.classes.filter((c) => !c.courseId || courses.has(c.courseId));
  s.events = s.events.filter((e) => (!e.courseId || courses.has(e.courseId)) && (!e.bookId || books.has(e.bookId)));
  s.characters = s.characters.filter((c) => !c.bookId || books.has(c.bookId));
  return s;
}

function merge(base, saved) {
  const out = { ...base, ...saved };
  out.settings = { ...base.settings, ...(saved.settings || {}) };
  delete out.settings.bgMode; delete out.settings.sceneV; // old library backgrounds are gone: everyone gets a desk picture
  out.timer = { ...base.timer, ...(saved.timer || {}) };
  out.haid = { ...base.haid, ...(saved.haid || {}) };
  for (const k of Object.keys(base)) if (Array.isArray(base[k]) && !Array.isArray(out[k])) out[k] = [];
  return prune(out);
}

const saveListeners = new Set(); // see onSave()
let state;
try {
  const raw = localStorage.getItem(KEY);
  state = raw ? merge(defaults(), JSON.parse(raw)) : seed(defaults());
} catch (e) {
  console.warn('Could not read saved state, starting fresh', e);
  state = seed(defaults());
}
persist();

/** Called after every save, typing included (js/livesync.js sends changes to the other devices). */
export const onSave = (fn) => { saveListeners.add(fn); return () => saveListeners.delete(fn); };
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Saving failed (storage full?)', e);
  }
  for (const fn of saveListeners) { try { fn(); } catch (e) { console.error(e); } }
}

export const getState = () => state;

/** Mutate state inside fn. `silent` saves without re-rendering subscribers (used while typing). */
export function update(fn, { silent = false } = {}) {
  fn(state);
  persist();
  if (!silent) emit();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Redraw without a change (files arrived from another device). */
export const emitChange = () => emit();
function emit() {
  for (const fn of listeners) {
    try { fn(state); } catch (e) { console.error(e); }
  }
}

export function replaceState(next) {
  state = merge(defaults(), next || {});
  persist();
  emit();
}

/** Start fresh: remove every book, playlist, course, date, folder and note (the examples too),
 *  but keep the settings: background, colours, light/dark, text size, timer lengths, Google. */
export function clearContent() {
  const d = defaults();
  const settings = { ...state.settings, activeBookId: null, laptopCourseId: null, focusMusic: { ...state.settings.focusMusic, plId: '' } };
  const timer = { ...d.timer, mode: 'focus' };
  state = { ...d, settings, timer };
  persist();
  emit();
}

export function resetAll() {
  state = defaults();
  persist();
  emit();
}

/* ---------- domain helpers ---------- */
export const byId = (coll, id) => state[coll].find((x) => x.id === id);

export const bookWords = (b) =>
  b ? b.chapters.reduce((n, c) => n + wordCount(c.text), 0) + (Number(b.extraWords) || 0) : 0;

export const activeBook = () => byId('books', state.settings.activeBookId) || state.books[0] || null;

export function folderLabel(f) {
  if (!f) return 'Unfiled';
  if (f.kind === 'course') return byId('courses', f.refId)?.name || f.name;
  if (f.kind === 'book') return byId('books', f.refId)?.title || f.name;
  return f.name;
}

export const folderFor = (kind, refId) => state.folders.find((f) => f.kind === kind && f.refId === refId);

/** Creates the per-course / per-book folder if missing (call inside update()). */
export function ensureFolder(s, kind, refId, name, color) {
  let f = s.folders.find((x) => x.kind === kind && x.refId === refId);
  if (!f) {
    f = { id: uid(), kind, refId, name, color: color || '#c9a25e', createdAt: Date.now() };
    s.folders.push(f);
  }
  return f;
}
