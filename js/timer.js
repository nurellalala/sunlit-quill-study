// Pomodoro + writing-sprint engine. Uses an absolute end timestamp so it survives reloads.
import { getState, update, byId, bookWords } from './store.js';
import { todayStr, fmtClock, esc, fmtNum } from './util.js';
import * as audio from './audio.js';
import { toast, modal } from './ui.js';

export const MODES = {
  focus: 'Focus',
  short: 'Short break',
  long: 'Long break',
  sprint: 'Writing sprint',
};

export const PRESETS = {
  '25/5': { focusMin: 25, breakMin: 5, longBreakMin: 15 },
  '50/10': { focusMin: 50, breakMin: 10, longBreakMin: 25 },
  '90/20': { focusMin: 90, breakMin: 20, longBreakMin: 30 },
};

const tickers = new Set();
export const onTick = (fn) => { tickers.add(fn); fn(status()); return () => tickers.delete(fn); };

function duration(mode, s = getState()) {
  const st = s.settings;
  if (mode === 'focus') return st.focusMin * 60;
  if (mode === 'short') return st.breakMin * 60;
  if (mode === 'long') return st.longBreakMin * 60;
  if (mode === 'sprint') return (s.timer.sprint?.minutes || 25) * 60;
  return 25 * 60;
}

export function status() {
  const s = getState();
  const t = s.timer;
  const total = duration(t.mode);
  const remaining = t.running ? Math.max(0, (t.endAt - Date.now()) / 1000) : t.remaining ?? total;
  return {
    mode: t.mode,
    label: MODES[t.mode],
    running: t.running,
    remaining,
    total,
    progress: total ? 1 - remaining / total : 0,
    sessions: t.sessions,
    longEvery: s.settings.longEvery,
    today: t.day === todayStr() ? t.todayCount : 0,
    goal: s.settings.sessionGoal || 0,
    sprint: t.sprint,
    text: fmtClock(remaining),
  };
}

/* study time: every focus session and writing sprint, also when it's stopped early (a minute or more) */
const studied = (t, s) => {
  if (t.mode !== 'focus' && t.mode !== 'sprint') return 0;
  const total = duration(t.mode, s);
  const left = t.running ? Math.max(0, (t.endAt - Date.now()) / 1000) : t.remaining ?? total;
  return Math.floor((total - left) / 60);
};
function logStudy(s, minutes, kind) {
  // only focus sessions count as study time (writing sprints don't), tagged with the subject picked in the timer
  if (kind === 'focus' && minutes >= 1) s.studyLog.push({ date: todayStr(), minutes: Math.round(minutes), at: Date.now(), kind, courseId: s.settings.studyCourse || '' });
}

export function start() {
  audio.click();
  update((s) => {
    const t = s.timer;
    const rem = t.remaining ?? duration(t.mode, s);
    t.endAt = Date.now() + rem * 1000;
    t.running = true;
  });
}

export function pause() {
  audio.click();
  update((s) => {
    const t = s.timer;
    t.remaining = Math.max(0, (t.endAt - Date.now()) / 1000);
    t.running = false;
    t.endAt = null;
  });
}

export const toggle = () => (getState().timer.running ? pause() : start());

export function reset() {
  update((s) => {
    logStudy(s, studied(s.timer, s), s.timer.mode);
    s.timer.running = false;
    s.timer.endAt = null;
    s.timer.remaining = null;
  });
}

export function setMode(mode) {
  update((s) => {
    if (mode !== s.timer.mode) logStudy(s, studied(s.timer, s), s.timer.mode);
    s.timer.mode = mode;
    s.timer.running = false;
    s.timer.endAt = null;
    s.timer.remaining = null;
    if (mode !== 'sprint') s.timer.sprint = null;
  });
}

export function applyPreset(name, custom) {
  update((s) => {
    s.settings.preset = name;
    Object.assign(s.settings, name === 'custom' ? custom : PRESETS[name]);
    if (!s.timer.running) s.timer.remaining = null;
  });
}

export function startSprint({ bookId, minutes, label = '' }) {
  const book = byId('books', bookId);
  update((s) => {
    s.timer.mode = 'sprint';
    s.timer.sprint = { bookId, minutes: Number(minutes) || 25, label, startWords: bookWords(book), startedAt: Date.now() };
    s.timer.remaining = null;
    s.timer.endAt = Date.now() + (Number(minutes) || 25) * 60 * 1000;
    s.timer.running = true;
  });
  toast(`Sprint started${book ? ` on “${book.title}”` : ''}. Write freely — no editing!`, { title: 'Writing sprint', kind: 'success' });
}

export function skip() { complete(true); }

function complete(skipped = false) {
  const s = getState();
  const t = s.timer;
  const finished = t.mode;
  if (!skipped && s.settings.chime) audio.chime();

  let next = 'focus';
  let goalHit = false;
  if (finished === 'focus') {
    update((st) => {
      const tt = st.timer;
      if (!skipped) {
        tt.sessions += 1;
        if (tt.day !== todayStr()) { tt.day = todayStr(); tt.todayCount = 0; }
        tt.todayCount += 1;
        logStudy(st, duration('focus', st) / 60, 'focus');
      } else logStudy(st, studied(t, st), 'focus'); // skipped partway: the minutes studied still count
    }, { silent: true });
    next = getState().timer.sessions % s.settings.longEvery === 0 && !skipped ? 'long' : 'short';
    // daily session goal reached: stop here, with a long rest on offer
    const goal = s.settings.sessionGoal || 0;
    if (!skipped && goal && getState().timer.todayCount === goal) {
      goalHit = true;
      next = 'long';
      toast(`${goal} of ${goal} focus sessions done today. The timer has stopped, so rest properly.`, {
        title: 'Session goal reached ✦', kind: 'success', timeout: 0,
        actions: [{ label: 'Start long break', onClick: () => start() }, { label: 'Keep going', onClick: () => { setMode('focus'); start(); } }],
      });
    } else if (!skipped) toast(`Session ${getState().timer.sessions} complete. Stretch, sip your coffee, rest your eyes.`, { title: 'Focus complete', kind: 'success', timeout: 8000 });
  } else if (finished === 'sprint') {
    next = 'short';
    if (!skipped) sprintReport({ ...t.sprint });
  } else if (!skipped) {
    toast('Break’s over — back to the desk.', { title: 'Break complete', kind: 'info', timeout: 7000 });
  }

  update((st) => {
    st.timer.mode = next;
    st.timer.sprint = next === 'sprint' ? st.timer.sprint : null;
    st.timer.remaining = null;
    st.timer.running = false;
    st.timer.endAt = null;
    const auto = next === 'focus' ? st.settings.autoStart : st.settings.autoBreak !== false || st.settings.autoStart;
    if (auto && !skipped && !goalHit) {
      st.timer.running = true;
      // count from when the session really ended (the tab may have been closed or asleep)
      const from = t.endAt && t.endAt < Date.now() ? t.endAt : Date.now();
      st.timer.endAt = from + duration(next, st) * 1000;
    }
  });
  if (!skipped && document.hidden && 'Notification' in window && Notification.permission === 'granted' && s.settings.notifications) {
    try { new Notification(`${MODES[finished]} complete`, { body: `Next up: ${MODES[next]}`, tag: 'sqs-timer' }); } catch {}
  }
}

function sprintReport(sprint) {
  const book = byId('books', sprint.bookId);
  const written = Math.max(0, bookWords(book) - (sprint.startWords || 0));
  modal({
    title: 'Sprint complete',
    subtitle: book ? `“${book.title}” · ${sprint.minutes} minutes` : `${sprint.minutes} minutes`,
    body: `
      <p class="lead-num">${fmtNum(written)} <small>words written in the Manuscript editor</small></p>
      <label class="field"><span>Words written elsewhere (paper, another app)</span>
        <input class="input" type="number" min="0" name="extra" value="0"></label>
      <label class="field"><span>Sprint note (optional)</span>
        <input class="input" name="note" placeholder="e.g. Finally cracked the library fire scene" value="${esc(sprint.label || '')}"></label>`,
    actions: [{
      label: 'Log sprint', kind: 'primary',
      onClick: (root) => {
        const extra = Math.max(0, Number(root.querySelector('[name=extra]').value) || 0);
        const note = root.querySelector('[name=note]').value;
        update((s) => {
          const b = byId('books', sprint.bookId);
          if (b) {
            b.extraWords = (Number(b.extraWords) || 0) + extra;
            b.wordLog.push({ date: todayStr(), words: written + extra });
          }
          s.sprints.unshift({ id: Date.now().toString(36), date: todayStr(), minutes: sprint.minutes, words: written + extra, bookId: sprint.bookId, note });
          s.sprints = s.sprints.slice(0, 50);
        });
        toast(`${fmtNum(written + extra)} words logged. Lovely work.`, { title: 'Sprint saved', kind: 'success' });
      },
    }],
  });
}

let lastTitle = document.title;
function loop() {
  const st = status();
  if (st.running && st.remaining <= 0) complete();
  const now = status();
  tickers.forEach((fn) => fn(now));
  if (now.running) document.title = `${now.text} · ${now.label} · nurel’s nook`;
  else if (document.title !== lastTitle) document.title = lastTitle;
}

export function initTimer() {
  lastTitle = 'nurel’s nook';
  // If the page was closed while a session ran out, finish it quietly.
  const t = getState().timer;
  if (t.running && t.endAt < Date.now()) complete();
  setInterval(loop, 250);
}
