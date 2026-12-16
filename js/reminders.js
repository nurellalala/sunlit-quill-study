// Reminder engine: checks every event's lead times and fires a browser notification
// (or an in-app banner fallback). Each trigger is logged so it only fires once.
import { getState, update, leadLabel, byId } from './store.js';
import { parseYmd, fmtDate, fmtTime, fmtTimeRange, esc, todayStr } from './util.js';
import { toast } from './ui.js';
import { navigate } from './router.js';

const CHECK_MS = 30 * 1000;
const GRACE_MS = 12 * 3600 * 1000; // stop reminding 12h after the event starts

export const notifSupported = () => 'Notification' in window;
export const notifPermission = () => (notifSupported() ? Notification.permission : 'unsupported');

export function eventStart(ev) {
  const d = parseYmd(ev.date);
  const [h, m] = (ev.time || '09:00').split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export function triggerTime(ev, lead) {
  const base = eventStart(ev);
  return lead.u === 'h' ? base - lead.v * 3600e3 : base - lead.v * 864e5;
}

/** Key includes date+time so editing an event re-arms its reminders. */
export const logKey = (ev, lead) => `${ev.id}|${ev.date}T${ev.time || ''}|${lead.v}${lead.u}`;

export async function enableNotifications() {
  if (!notifSupported()) {
    toast('This browser does not support notifications — reminders will appear as in-app banners instead.', { title: 'Notifications unavailable', kind: 'info', timeout: 8000 });
    update((s) => (s.settings.notifications = true));
    return 'unsupported';
  }
  let p = Notification.permission;
  if (p === 'default') p = await Notification.requestPermission();
  update((s) => (s.settings.notifications = true));
  if (p === 'granted') {
    toast('You’ll get a desktop notification for each reminder.', { title: 'Notifications on', kind: 'success' });
  } else {
    toast('Notifications are blocked for this site, so reminders will appear as in-app banners. You can allow them in your browser’s site settings.', { title: 'Using in-app banners', kind: 'info', timeout: 9000 });
  }
  return p;
}

export function disableNotifications() {
  update((s) => (s.settings.notifications = false));
}

function deliver(ev, lead) {
  const when = `${fmtDate(ev.date, { weekday: 'short', month: 'short', day: 'numeric' })}${ev.time ? ' at ' + fmtTimeRange(ev.time, ev.endTime) : ''}`;
  const course = ev.courseId ? byId('courses', ev.courseId) : null;
  const title = `Reminder: ${ev.title}`;
  const body = `${when}${course ? ' · ' + course.name : ''} (${leadLabel(lead).toLowerCase()})`;
  const s = getState();
  let shown = false;
  if (s.settings.notifications && notifPermission() === 'granted') {
    try {
      const n = new Notification(title, { body, tag: logKey(ev, lead), icon: 'icons/icon-192.png' });
      n.onclick = () => { focus(); navigate('calendar'); n.close(); };
      shown = true;
    } catch { /* some mobile browsers require a service worker; fall back to banner */ }
  }
  // Always show the in-app banner when the page is visible (it doubles as the fallback).
  if (!shown || !document.hidden) {
    toast(body, {
      title, kind: 'reminder', timeout: 0,
      actions: [
        { label: 'Mark done', onClick: () => update((st) => { const e = st.events.find((x) => x.id === ev.id); if (e) e.done = true; }) },
        { label: 'Open calendar', onClick: () => navigate('calendar') },
      ],
    });
  }
}

export function checkReminders() {
  const s = getState();
  const now = Date.now();
  const fired = [];
  for (const ev of s.events) {
    if (ev.done || !ev.leads?.length) continue;
    const start = eventStart(ev);
    if (now > start + GRACE_MS) continue;
    // All due-but-unlogged leads; deliver only the most specific one to avoid a burst.
    const due = ev.leads
      .filter((l) => now >= triggerTime(ev, l) && !s.reminderLog[logKey(ev, l)])
      .sort((a, b) => triggerTime(ev, b) - triggerTime(ev, a));
    if (!due.length) continue;
    fired.push([ev, due[0], due]);
  }
  if (!fired.length) return;
  update((st) => {
    for (const [ev, , due] of fired) for (const l of due) st.reminderLog[logKey(ev, l)] = now;
    // prune old log entries (> 60 days)
    for (const [k, t] of Object.entries(st.reminderLog)) if (now - t > 60 * 864e5) delete st.reminderLog[k];
  }, { silent: true });
  fired.forEach(([ev, lead]) => deliver(ev, lead));
}

export function testReminder() {
  deliver({ id: 'test', title: 'Test reminder', date: todayStr(), time: '', courseId: '' }, { v: 0, u: 'd' });
}

export function initReminders() {
  setTimeout(checkReminders, 2500);
  setInterval(checkReminders, CHECK_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders(); });
}

export const describeLeads = (ev) => (ev.leads || []).map((l) => esc(leadLabel(l))).join(', ');
