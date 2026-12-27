// Floating HUD: navigation, mini timer, timer drawer, ambience/notification/clean-desk toggles, settings & backup.
import { getState, update, subscribe, activeBook, byId } from './store.js';
import { pickAndImport } from './ics.js';
import { connect as gConnect, disconnect as gDisconnect, isConnected as gIsConnected, accountOf as gAccount, syncCalendar as gSync, backupToDrive as gBackup, restoreFromDrive as gRestore, clientId as gClientId, icsFile, setAutoBackup, backupIfDue, setAutoSync, setSkipBreaks, setExactColors, syncCalendar as gSyncNow } from './google.js';
import { currentSpots, ensureSpots } from './spots.js';
import { openSpotEditor } from './spot-editor.js';
import { $, esc, fmtNum, fmtBytes, fmtDate, download, todayStr } from './util.js';
import { icon } from './icons.js';

const BRAND_CAT = new URL('../assets/brand-cat.webp', import.meta.url).href; // the app icon's sleeping face
import { navigate, current, onRoute } from './router.js';
import * as timer from './timer.js';
import { togglePopout, canPopout, popoutOpen } from './popout.js';
import * as audio from './audio.js';
import { modal, toast, confirmBox } from './ui.js';
import { setLiveSync } from './livesync.js';
import { toggleScratchpad } from './scratchpad.js';
import { enableNotifications, disableNotifications, notifPermission, testReminder } from './reminders.js';
import { putBlob, delBlob } from './db.js';
import { swatches, buttonChoices } from './theme.js';
import { bgSource, bgURL, activeTheme, ensureTheme } from './background.js';
import { exportBackup, importBackup, wipeEverything, startFresh, storageEstimate } from './backup.js';
import { stop as stopMusic } from './player.js';
import { pillCourses } from './semesters.js';
/* the subjects to study: this semester's courses (all of them when no semester is current), plus the
   one you picked before if it belongs to another semester, so your choice never disappears */
const studyChoices = (s) => { const list = pillCourses(); const picked = s.courses.find((c) => c.id === s.settings.studyCourse); return picked && !list.includes(picked) ? [...list, picked] : list; };

const TEXT_SIZES = [[90, 'Small'], [100, 'Normal'], [112, 'Large'], [125, 'Larger'], [140, 'Largest']];

const NAV = [
  ['desk', 'Desk', 'desk'],
  ['studio', 'Book Studio', 'book'],
  ['music', 'Playlists', 'music'],
  ['courses', 'Courses', 'cap'],
  ['calendar', 'Calendar', 'calendar'],
  ['vault', 'Folders', 'folder'],
];

export function initHud(host) {
  host.innerHTML = `
    <div class="brand" title="nurel’s nook · study desk & book studio">
      <span class="brand-mark"><img src="${BRAND_CAT}" alt="" draggable="false"></span>
      <span class="brand-text"><span class="brand-name">nurel’s <em>nook</em></span><span class="brand-sub">study desk &amp; book studio</span></span>
    </div>
    <nav class="nav" aria-label="Sections">
      ${NAV.map(([v, label, ic]) => `<button class="nav-btn" data-nav="${v}">${icon(ic)}<span>${label}</span></button>`).join('')}
    </nav>
    <div class="hud-tools">
      <button class="mini-timer" data-act="timer" title="Timer settings">
        <span class="mt-dot"></span><span class="mt-mode">Focus</span><span class="mt-time">25:00</span>
      </button>
      <button class="icon-btn" data-act="toggle" title="Start / pause (Space)" aria-label="Start or pause timer">${icon('play')}</button>
      <button class="icon-btn" data-act="scratch" title="Quick note (N)" aria-label="Quick note">${icon('note')}</button>
      <button class="icon-btn" data-act="ambience" title="Library ambience" aria-label="Toggle library ambience">${icon('mute')}</button>
      <button class="icon-btn" data-act="lamp" title="Lamp: warm / focus / off (L)" aria-label="Cycle lamp">${icon('lamp')}</button>
      <button class="icon-btn mode-btn" data-act="mode" title="Light / dark" aria-label="Switch between light and dark">${icon('sun')}</button>
      <button class="icon-btn" data-act="pov" title="Clean desk: hide the menus on the desk (P)" aria-label="Clean desk">${icon('eye')}</button>
      <button class="icon-btn" data-act="settings" title="Settings & backup" aria-label="Settings and backup">${icon('gear')}</button>
    </div>`;

  host.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]')?.dataset.nav;
    if (nav) return navigate(nav);
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act) actions[act]?.();
  });

  const paintNav = ({ view }) => host.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('on', b.dataset.nav === view));
  onRoute(paintNav);
  paintNav(current());

  timer.onTick((st) => {
    $('.mt-time', host).textContent = st.text;
    const subj = st.mode === 'focus' && byId('courses', getState().settings.studyCourse);
    $('.mt-mode', host).textContent = subj ? `${st.label} · ${subj.code || subj.name}` : st.label;
    host.querySelector('.mini-timer').dataset.mode = st.mode;
    host.querySelector('.mini-timer').classList.toggle('running', st.running);
    const tg = host.querySelector('[data-act=toggle]');
    const want = st.running ? 'pause' : 'play';
    if (tg.dataset.ic !== want) { tg.dataset.ic = want; tg.innerHTML = icon(want); }
    if (drawer?.isConnected) paintDrawer(st);
  });

  const paintToggles = () => {
    const s = getState().settings;
    host.querySelector('[data-act=ambience]').innerHTML = icon(s.ambience ? 'sound' : 'mute');
    host.querySelector('[data-act=ambience]').classList.toggle('on', s.ambience);
    host.querySelector('[data-act=lamp]').classList.toggle('on', s.lamp !== 'off');
    const light = document.documentElement.dataset.mode === 'light';
    const mb = host.querySelector('[data-act=mode]');
    mb.innerHTML = icon(light ? 'moon' : 'sun');
    mb.title = light ? 'Switch to dark' : 'Switch to light';
    document.body.classList.toggle('clean', s.cleanDesk);
  };
  subscribe(paintToggles);
  paintToggles();
  initPeek(host);

  // Audio must start from a user gesture; resume ambience on first interaction if it was on.
  if (getState().settings.ambience) {
    const resume = () => { audio.setAmbience(true); removeEventListener('pointerdown', resume); };
    addEventListener('pointerdown', resume);
  }
}

export const actions = {
  timer: () => openTimerDrawer(),
  toggle: () => timer.toggle(),
  scratch: () => toggleScratchpad(),
  ambience: () => {
    const on = !getState().settings.ambience;
    update((s) => (s.settings.ambience = on));
    audio.setAmbience(on);
    toast(on ? 'Soft rain on tall windows, the hush of the reading room, a page turning now and then.' : 'Ambience off.', { title: on ? 'Library ambience' : '', timeout: 3500 });
  },
  lamp: () => document.getElementById('lamp')?.click(),
  mode: () => update((s) => (s.settings.mode = document.documentElement.dataset.mode === 'light' ? 'dark' : 'light')),
  pov: () => setPov(!getState().settings.cleanDesk),
  settings: () => openSettings(),
};

/** Clean desk: no buttons on the desk; the top bar appears when you reach the top edge. */
export function setPov(on) {
  update((s) => (s.settings.cleanDesk = on));
  if (on) navigate('desk');
  toast(on ? 'The menus hide on the desk. Move to the top edge (or tap it) to bring them back.' : 'The top bar stays visible on the desk.', { title: on ? 'Clean desk on' : 'Clean desk off', timeout: 3500 });
}

// Show the hidden top bar while the pointer is near the top edge (or for a few seconds after a tap there).
function initPeek(hud) {
  let t;
  const peek = (on) => { clearTimeout(t); document.body.classList.toggle('hud-peek', on); };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !document.body.classList.contains('clean')) return;
    if (e.clientY < 56) peek(true);
    else if (!hud.contains(e.target) && e.clientY > 110) { clearTimeout(t); t = setTimeout(() => peek(false), 400); }
  });
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    if (e.clientY < 48) { peek(true); t = setTimeout(() => peek(false), 5000); }
    else if (!hud.contains(e.target)) peek(false);
  });
  hud.addEventListener('focusin', () => peek(true));
  hud.addEventListener('focusout', () => setTimeout(() => !hud.contains(document.activeElement) && peek(false), 0));
}

/* ---------------- Timer drawer ---------------- */
document.addEventListener('popout-change', () => {
  const b = drawer?.querySelector('.dr-pop');
  if (b) { b.classList.toggle('on', popoutOpen()); b.querySelector('span').textContent = popoutOpen() ? 'Close pop-out' : 'Pop out'; }
});
let drawer = null;

function openTimerDrawer() {
  if (drawer?.isConnected) { closeDrawer(); return; }
  drawer = document.createElement('aside');
  drawer.className = 'drawer glass';
  drawer.setAttribute('aria-label', 'Pomodoro and writing sprint timer');
  document.body.appendChild(drawer);
  renderDrawer();
  requestAnimationFrame(() => drawer.classList.add('open'));
  drawer.addEventListener('click', onDrawerClick);
  drawer.addEventListener('change', onDrawerChange);
}

function closeDrawer() {
  if (!drawer) return;
  const d = drawer; drawer = null;
  d.classList.remove('open');
  setTimeout(() => d.remove(), 320);
}
export const drawerOpen = () => !!drawer?.isConnected;
export { closeDrawer };

function renderDrawer() {
  const s = getState();
  const st = timer.status();
  const book = activeBook();
  drawer.innerHTML = `
    <header class="drawer-head"><h2>Desk Clock</h2>
      ${canPopout() ? `<button class="btn btn-sm dr-pop ${popoutOpen() ? 'on' : ''}" data-d="popout" title="A small timer window that stays on top of your other apps">${icon('pip')}<span>${popoutOpen() ? 'Close pop-out' : 'Pop out'}</span></button>` : ''}
      <button class="icon-btn" data-d="close" aria-label="Close">${icon('x')}</button></header>
    <div class="dr-modes">${Object.entries(timer.MODES).map(([k, v]) => `<button class="chip" data-d="mode" data-mode="${k}">${v}</button>`).join('')}</div>
    <div class="dr-face"><div class="dr-time">${st.text}</div><div class="dr-label">${st.label}</div>
      <div class="dr-bar"><i></i></div></div>
    <div class="dr-ctrl">
      <button class="btn btn-primary" data-d="toggle">${icon(st.running ? 'pause' : 'play')}<span>${st.running ? 'Pause' : 'Start'}</span></button>
      <button class="btn" data-d="reset">${icon('reset')} Reset</button>
      <button class="btn btn-ghost" data-d="skip">${icon('skip')} Skip</button>
    </div>
    <div class="dr-sessions" aria-label="Session counter"></div>

    <section class="dr-sec"><h3>Studying</h3>
      <div class="chip-row subj-row">${[{ id: '', name: 'General', color: '' }, ...studyChoices(s)].map((c) => `<button class="chip subj ${(s.settings.studyCourse || '') === c.id ? 'on' : ''}" data-d="subject" data-id="${c.id}" ${c.color ? `style="--c:${esc(c.color)}"` : ''}><i></i>${esc(c.code || c.name)}</button>`).join('')}</div>
      <p class="muted small">Focus time is added to this subject. See it by day and month in Courses → Study time.</p>
    </section>

    <section class="dr-sec"><h3>Session goal</h3>
      <div class="chip-row">${[0, 2, 4, 6, 8].map((n) => `<button class="chip ${(s.settings.sessionGoal || 0) === n ? 'on' : ''}" data-d="goal" data-n="${n}">${n ? n : 'Off'}</button>`).join('')}
        <label class="field inline goal-custom"><span>or</span><input class="input sm" type="number" min="1" max="24" name="sessionGoal" value="${[0, 2, 4, 6, 8].includes(s.settings.sessionGoal || 0) ? '' : s.settings.sessionGoal}" placeholder="#" aria-label="Your own number of sessions"></label></div>
      <p class="muted small">Focus sessions a day. When you reach it the timer stops, even with auto-start on.</p>
    </section>

    <section class="dr-sec"><h3>Intervals</h3>
      <div class="chip-row">${['25/5', '50/10', '90/20', 'custom'].map((p) => `<button class="chip ${s.settings.preset === p ? 'on' : ''}" data-d="preset" data-p="${p}">${p === 'custom' ? 'Custom' : p}</button>`).join('')}</div>
      <div class="grid4 ${s.settings.preset === 'custom' ? '' : 'dim'}">
        <label class="field"><span>Focus</span><input class="input sm" type="number" min="1" max="240" name="focusMin" value="${s.settings.focusMin}"></label>
        <label class="field"><span>Break</span><input class="input sm" type="number" min="1" max="120" name="breakMin" value="${s.settings.breakMin}"></label>
        <label class="field"><span>Long</span><input class="input sm" type="number" min="1" max="120" name="longBreakMin" value="${s.settings.longBreakMin}"></label>
        <label class="field"><span>Long every</span><input class="input sm" type="number" min="2" max="12" name="longEvery" value="${s.settings.longEvery}"></label>
      </div>
      <label class="switch"><input type="checkbox" name="chime" ${s.settings.chime ? 'checked' : ''}><span></span> Brass chime when a session ends</label>
      <label class="switch"><input type="checkbox" name="autoBreak" ${s.settings.autoBreak !== false ? 'checked' : ''}><span></span> Start the break automatically when focus ends</label>
      <label class="switch"><input type="checkbox" name="autoStart" ${s.settings.autoStart ? 'checked' : ''}><span></span> Start the next focus session automatically after a break</label>
      <button class="btn btn-sm btn-ghost" data-d="testchime">${icon('bell')} Preview chime</button>
    </section>

    <section class="dr-sec"><h3>Focus music</h3>
      <label class="field"><span>Plays when focus starts${s.settings.focusMusic?.pauseOnBreak === false ? '' : ', pauses on breaks'}</span><select class="input sm" name="focusPl"><option value="">Off</option>${s.playlists.map((p) => `<option value="${p.id}" ${p.id === s.settings.focusMusic?.plId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <button class="link-btn" data-d="playlists">Manage playlists</button>
    </section>

    <section class="dr-sec"><h3>Writing sprint</h3>
      <p class="muted small">Words you type in the Manuscript editor are counted automatically; add paper words at the end.</p>
      <label class="field"><span>Book</span><select class="input sm" name="sprintBook">${s.books.map((b) => `<option value="${b.id}" ${b.id === book?.id ? 'selected' : ''}>${esc(b.title)}</option>`).join('') || '<option value="">(no books yet)</option>'}</select></label>
      <div class="chip-row">${[10, 15, 25, 45].map((m) => `<button class="chip" data-d="sprint" data-m="${m}">${m} min</button>`).join('')}
        <input class="input sm" style="width:5.5rem" type="number" min="1" placeholder="min" name="sprintCustom" aria-label="Custom sprint minutes">
        <button class="chip" data-d="sprintCustom">Go</button></div>
      ${s.sprints.length ? `<ul class="mini-list">${s.sprints.slice(0, 5).map((sp) => `<li><span>${fmtDate(sp.date)} · ${sp.minutes} min</span><strong>${fmtNum(sp.words)} words</strong></li>`).join('')}</ul>` : ''}
    </section>`;
  paintDrawer(st);
}

function paintDrawer(st) {
  if (!drawer) return;
  const t = drawer.querySelector('.dr-time');
  if (!t) return;
  t.textContent = st.text;
  drawer.querySelector('.dr-label').textContent = st.sprint ? `${st.label}${st.sprint.bookId ? ' · ' + (byId('books', st.sprint.bookId)?.title || '') : ''}` : st.label;
  drawer.querySelector('.dr-bar i').style.width = `${st.progress * 100}%`;
  drawer.querySelectorAll('[data-d=mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === st.mode));
  const tg = drawer.querySelector('[data-d=toggle]');
  const want = st.running ? 'Pause' : 'Start';
  if (tg.textContent.trim() !== want) tg.innerHTML = `${icon(st.running ? 'pause' : 'play')}<span>${want}</span>`;
  const inCycle = st.sessions % st.longEvery;
  drawer.querySelector('.dr-sessions').innerHTML =
    `${Array.from({ length: st.longEvery }, (_, i) => `<i class="${i < inCycle ? 'done' : ''}"></i>`).join('')}<span>${st.goal ? `${Math.min(st.today, st.goal)} / ${st.goal} today${st.today >= st.goal ? ' ✦' : ''}` : `${st.today} today`} · ${st.sessions} total</span>`;
}

function onDrawerClick(e) {
  const b = e.target.closest('[data-d]');
  if (!b) return;
  const d = b.dataset.d;
  if (d === 'close') return closeDrawer();
  if (d === 'popout') { togglePopout(); return; }
  if (d === 'subject') { update((s) => (s.settings.studyCourse = b.dataset.id)); renderDrawer(); return; }
  if (d === 'goal') { update((s) => (s.settings.sessionGoal = +b.dataset.n), { silent: true }); renderDrawer(); return; }
  if (d === 'toggle') timer.toggle();
  if (d === 'reset') timer.reset();
  if (d === 'skip') timer.skip();
  if (d === 'mode') timer.setMode(b.dataset.mode);
  if (d === 'testchime') audio.chime();
  if (d === 'playlists') { closeDrawer(); return navigate('music'); }
  if (d === 'preset') {
    const p = b.dataset.p;
    if (p === 'custom') timer.applyPreset('custom', readCustom());
    else timer.applyPreset(p);
    renderDrawer();
  }
  if (d === 'sprint' || d === 'sprintCustom') {
    const minutes = d === 'sprint' ? +b.dataset.m : +drawer.querySelector('[name=sprintCustom]').value;
    if (!minutes) return toast('Enter how many minutes the sprint should last.', { kind: 'error' });
    const bookId = drawer.querySelector('[name=sprintBook]').value;
    timer.startSprint({ bookId, minutes });
    renderDrawer();
  }
}

function readCustom() {
  const n = (name, min, max) => Math.max(min, Math.min(max, Number(drawer.querySelector(`[name=${name}]`).value) || min));
  return { focusMin: n('focusMin', 1, 240), breakMin: n('breakMin', 1, 120), longBreakMin: n('longBreakMin', 1, 120), longEvery: n('longEvery', 2, 12) };
}

function onDrawerChange(e) {
  const name = e.target.name;
  if (name === 'focusPl') return update((s) => (s.settings.focusMusic = { pauseOnBreak: true, ...s.settings.focusMusic, plId: e.target.value }));
  if (['focusMin', 'breakMin', 'longBreakMin', 'longEvery'].includes(name)) {
    timer.applyPreset('custom', readCustom());
    renderDrawer();
  }
  if (name === 'sessionGoal') { const n = Math.max(0, Math.min(24, Math.round(+e.target.value || 0))); update((s) => (s.settings.sessionGoal = n), { silent: true }); renderDrawer(); return; }
  if (name === 'chime' || name === 'autoStart' || name === 'autoBreak') update((s) => (s.settings[name] = e.target.checked));
}

/* ---------------- Settings & backup ---------------- */
async function openSettings() {
  const s = getState();
  const est = await storageEstimate();
  const perm = notifPermission();
  modal({
    title: 'Settings & Backup',
    subtitle: 'Everything is stored privately in this browser.',
    body: `
      <section class="set-sec">
        <h3>Reminders</h3>
        <label class="switch"><input type="checkbox" data-s="notif" ${s.settings.notifications ? 'checked' : ''}><span></span> Browser notifications for reminders</label>
        <p class="muted small">Permission: <strong>${esc(perm)}</strong>. If blocked or unsupported, reminders show as in-app banners while this tab is open.</p>
        <button class="btn btn-sm" data-s="test">${icon('bell')} Send a test reminder</button>
      </section>
      <section class="set-sec">
        <h3>Appearance</h3>
        <div class="seg" role="group" aria-label="Light or dark">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match my device']].map(([k, l]) => `<button data-s="mode" data-v="${k}" class="${(s.settings.mode || 'auto') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="muted small">The sun/moon button in the top bar switches quickly.</p>
        <h4 class="set-sub">Text size</h4>
        <div class="seg text-sizes" role="group" aria-label="Text size">${TEXT_SIZES.map(([v, l]) => `<button data-s="textSize" data-v="${v}" class="${(+s.settings.textSize || 100) === v ? 'on' : ''}" style="font-size:${0.7 + (v - 80) / 200}rem">${l}</button>`).join('')}</div>
        <p class="muted small">Makes all the writing and buttons bigger or smaller. The desk picture stays the same. Each copy (desktop file, phone, browser) keeps its own size.</p>
      </section>
      <section class="set-sec">
        <h3>Background</h3>
        <p class="muted small">Use the painted <em>Study desk</em> or upload your own desk picture. Any picture with an <strong>empty clock face</strong>, an <strong>empty laptop screen</strong> and a <strong>lamp</strong> works: they are found automatically, the timer goes on the clock and your writing goes on the screen. Landscape (16:9) works best.</p>
        <div class="bg-row">
          <div class="bg-preview"></div>
          <div class="bg-actions">
            <div class="seg" role="group" aria-label="Background picture">
              <button data-s="bgMode" data-v="scene">Study desk</button>
              <button data-s="bgMode" data-v="custom">My picture</button>
            </div>
            <div class="row gap wrap">
              <label class="btn btn-primary btn-sm">${icon('image')} Upload image<input type="file" accept="image/*" data-s="bg" hidden></label>
              <button class="btn btn-sm" data-s="spots">${icon('edit')} Adjust spots</button>
              <button class="btn btn-sm btn-ghost" data-s="bgRemove">Remove my picture</button>
            </div>
            <p class="small spot-status" aria-live="polite"></p>
            <label class="switch"><input type="checkbox" data-s="autoTheme" ${s.settings.autoTheme ? 'checked' : ''}><span></span> Match app colours to the picture</label>
            <div class="seg sm" role="group" aria-label="Colour strength">${[['soft', 'Soft'], ['rich', 'Rich'], ['vivid', 'Vivid']].map(([k, l]) => `<button data-s="strength" data-v="${k}" class="${(s.settings.themeStrength || 'rich') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
            <div class="swatches" title="Theme colours, then the colours found in your picture"></div>
            <div class="btn-colours"><span class="eyebrow-sm">Button colour</span><div class="bc-row" role="group" aria-label="Button colour"></div></div>
            <label class="field inline" title="When the screen is a different shape from the picture, part of it is cut off. This picks which part stays in view."><span>Keep in view</span><select class="input sm" data-s="bgPos">${[['top', 'Top of image'], ['center', 'Middle'], ['bottom', 'Bottom of image']].map(([k, l]) => `<option value="${k}" ${(s.settings.bgPos || 'center') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <p class="muted small">When your screen is a different shape from the picture, a strip is cut off; <em>Keep in view</em> picks which part stays.</p>
          </div>
        </div>
      </section>
      <section class="set-sec">
        <h3>Ambience</h3>
        <label class="switch"><input type="checkbox" data-s="amb" ${s.settings.ambience ? 'checked' : ''}><span></span> Library ambience (rain, room tone, page turns)</label>
        <label class="switch"><input type="checkbox" data-s="chime" ${s.settings.chime ? 'checked' : ''}><span></span> Timer chime</label>
      </section>
      <section class="set-sec">
        <h3>Backup</h3>
        <p class="muted small">Exports books, characters, playlists, calendar, courses and <em>all uploaded files</em> into one JSON file.
          ${est ? `Using ${fmtBytes(est.usage)} of ~${fmtBytes(est.quota)}.` : ''}</p>
        <div class="row gap">
          <button class="btn btn-primary" data-s="export">${icon('download')} Export backup</button>
          <label class="btn">${icon('upload')} Import backup<input type="file" accept="application/json,.json" data-s="import" hidden></label>
          <button class="btn btn-ghost" data-s="persist">Keep storage persistent</button>
        </div>
      </section>
      <section class="set-sec google-sec">
        <h3>Google Calendar &amp; Drive</h3>
        <p class="muted small">Send your dates, course tasks and weekly classes to their own <em>nurel’s nook</em> calendar in Google (with reminders), see your Google events here, and keep backups in Google Drive. Calendar and Drive connect separately, so each can use a <strong>different Google account</strong>.</p>
        ${location.protocol === 'file:' ? `<p class="g-file small">${icon('alert')}<span>You’re using the desktop file, and Google doesn’t allow sign-in from a file. To connect Calendar or Drive, open the web version: <a href="https://nurellalala.github.io/sunlit-quill-study/" target="_blank" rel="noopener">nurellalala.github.io/sunlit-quill-study</a>. Here you can still use <em>Import from Google Calendar</em> and <em>Export backup</em>.</span></p>` : ''}
        <div class="g-rows" aria-live="polite"></div>
        <label class="switch"><input type="checkbox" data-s="autoSync" ${s.settings.google?.autoSync !== false ? 'checked' : ''}><span></span> Sync the calendar automatically</label>
        <p class="muted small">Changes go to Google a few seconds after you make them, deletions too, and Google’s events are fetched every half hour. Classes are sent as weekly events between their semester’s start and end dates (set them in Courses). Google’s sign-in lasts an hour, so after that the app asks once a day with a <em>Sync now</em> button.</p>
        <label class="switch"><input type="checkbox" data-s="exactColors" ${s.settings.google?.exactColors ? 'checked' : ''}><span></span> Exact colours for dates without a course</label>
        <p class="muted small">Each course has its own <em>nook · course</em> calendar in Google in the course's exact colour, which phones (Samsung Calendar too) show exactly. This switch is only for what stays in <em>nurel’s nook</em> (breaks, period days, dates without a course). Off (best for phones): the closest of Google's 11 classic colours. On: exact colours, which only the Google Calendar website and app show.</p>
        <label class="switch"><input type="checkbox" data-s="skipBreaks" ${s.settings.google?.skipBreaks ? 'checked' : ''}><span></span> Take my Google class events off during breaks</label>
        <p class="muted small">For classes already in your own Google calendars (like a timetable you added yourself): on holidays, the mid-sem break and the study break, those sessions are cancelled in Google, so your phone's calendar (Samsung Calendar, the Google Calendar app) follows. From the study break on, only finals stay. It cancels single sessions of repeating events, never the whole series, and only in calendars you can edit. A subscribed timetable can't be changed and is only hidden here. Move or remove a break, or switch this off, and the sessions come back at the next sync. The nook's own classes skip breaks already.</p>
        <label class="switch"><input type="checkbox" data-s="liveSync" ${s.settings.google?.liveSync ? 'checked' : ''}><span></span> Live sync between my devices</label>
        <p class="muted small">Turn this on on each device (computer, tablet, phone) with the same Google account for Drive. Every change goes to the app's private folder in your Drive a few seconds after you make it, and your other devices take it in within about a minute while they're open, or as soon as you open them. Edits made on both are combined item by item. Songs and files you upload follow too. Each device keeps its own background, text size and running timer. Google's sign-in lasts an hour, so after that the app asks with a <em>Sync now</em> button.${s.settings.google?.lastLiveSync ? ` <strong>Last synced ${new Date(s.settings.google.lastLiveSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</strong>` : ''}</p>
        <label class="switch"><input type="checkbox" data-s="autoBackup" ${s.settings.google?.autoBackup !== false ? 'checked' : ''}><span></span> Back up to Drive automatically once a day</label>
        <p class="muted small">While the app is open, today’s backup goes to your connected Drive account. Google’s sign-in lasts an hour, so after that the app asks once a day with a <em>Back up now</em> button.</p>
        <details class="small muted"><summary>Client ID (already set up, nothing to paste)</summary>
          <label class="field"><span>Google OAuth Client ID</span><input class="input sm" data-s="gClient" value="${esc(gClientId())}" placeholder="1234…apps.googleusercontent.com" spellcheck="false"></label>
          <p>Only change this to use your own Google Cloud project. Empty the box to go back to the built-in one. To make one:</p>
          <ol class="g-steps">
            <li>Open <strong>console.cloud.google.com</strong> and create a project (any name).</li>
            <li>In <em>APIs &amp; Services → Library</em>, enable <strong>Google Calendar API</strong> and <strong>Google Drive API</strong>.</li>
            <li>In <em>OAuth consent screen</em>, choose <em>External</em>, fill in the app name, and add <em>every</em> Gmail you’ll connect (for Calendar and for Drive) as a <em>test user</em>.</li>
            <li>In <em>Credentials → Create credentials → OAuth client ID</em>, pick <em>Web application</em> and add this page’s address under <em>Authorized JavaScript origins</em>: <code>${esc(location.origin)}</code></li>
            <li>Paste the Client ID into the box above, then press <em>Connect</em>.</li>
          </ol></details>
        <div class="row gap"><button class="btn btn-sm btn-ghost" data-s="icsIn">${icon('calendar')} Import from Google Calendar (.ics / .zip)</button><button class="btn btn-sm btn-ghost" data-s="ics">${icon('calendar')} Download dates as .ics</button></div>
        <p class="muted small">No sign-in needed (works in the desktop file too): in Google Calendar open <em>Settings → Import &amp; export → Export</em>, then import the .zip it downloads here. The .ics download goes the other way, into Google, Apple Calendar or Outlook.</p>
      </section>
      <section class="set-sec">
        <h3>Keyboard</h3>
        <p class="small kbd-list"><kbd>Space</kbd> start/pause · <kbd>N</kbd> quick note · <kbd>P</kbd> clean desk · <kbd>L</kbd> lamp · <kbd>1–6</kbd> sections · <kbd>Esc</kbd> back to desk</p>
      </section>
      <section class="set-sec danger-zone">
        <h3>Start fresh</h3>
        <p class="muted small"><strong>Start fresh</strong> removes every book, character, playlist, song, course, class, date, folder and file, including the examples, so you can fill the app with your own. Your settings stay: background picture, colours, light/dark, text size, timer lengths and Google set-up.</p>
        <div class="row gap wrap">
          <button class="btn btn-sm" data-s="fresh">${icon('sparkle')} Start fresh</button>
          <button class="btn btn-danger btn-sm" data-s="wipe">${icon('trash')} Erase all data and settings</button>
        </div>
      </section>`,
    onOpen: (root) => {
      // Background section: preview, mode buttons and theme swatches follow the stored settings.
      const paintBg = async () => {
        const st = getState().settings;
        const src = bgSource(st);
        root.querySelectorAll('[data-s="bgMode"]').forEach((b) => {
          b.classList.toggle('on', b.dataset.v === src);
        });
        root.querySelector('[data-s="bgRemove"]').hidden = !st.customBg;
        const sp = currentSpots(st);
        const f = st.customBg && sp?.found;
        root.querySelector('.spot-status').innerHTML = !st.customBg ? '' : !sp ? 'Looking for the clock, screen and lamp…'
          : `Found: ${['clock', 'screen', 'lamp'].map((k) => `<span class="spot-chip ${f?.[k] ? 'ok' : 'miss'}">${f?.[k] ? '✓' : '?'} ${k === 'screen' ? 'laptop screen' : k}</span>`).join(' ')}${f && !(f.clock && f.screen && f.lamp) ? ' · use <em>Adjust spots</em> to place the rest.' : ''}`;
        root.querySelector('.swatches').innerHTML = swatches(activeTheme(st), st.themeStrength, st.buttonColor);
        const bc = st.buttonColor;
        const choices = buttonChoices(activeTheme(st));
        const custom = bc && !choices.some((c) => c.hex === bc);
        root.querySelector('.bc-row').innerHTML = `<button class="bc-auto ${bc ? '' : 'on'}" data-s="btnColor" data-v="" title="Follow the picture (or the app's own brass)">Auto</button>`
          + choices.map((c) => `<button class="bc ${c.pic ? 'pic' : ''} ${bc === c.hex ? 'on' : ''}" data-s="btnColor" data-v="${c.hex}" title="${c.label}" aria-label="${c.label}" aria-pressed="${bc === c.hex}" style="--c:${c.hex}"></button>`).join('')
          + `<label class="bc bc-custom ${custom ? 'on' : ''}" title="Any colour" style="--c:${custom ? bc : 'conic-gradient(#e57373,#ffd54f,#81c784,#64b5f6,#ba68c8,#e57373)'}">${custom ? '' : '+'}<input type="color" data-s="btnColorPick" value="${bc || '#c9a25e'}"></label>`
          + ('EyeDropper' in window ? `<button class="btn btn-sm btn-ghost bc-drop" data-s="btnColorDrop" title="Pick a colour from the desk picture">${icon('dropper')} Pick from screen</button>` : '');
        root.querySelectorAll('[data-s="strength"]').forEach((b) => { b.classList.toggle('on', b.dataset.v === (st.themeStrength || 'rich')); b.disabled = !st.autoTheme; });
        const prev = root.querySelector('.bg-preview');
        const url = await bgURL(st);
        prev.classList.toggle('empty', !url);
        prev.innerHTML = url ? `<img alt="Current background" src="${url}">` : '';
      };
      paintBg();
      // While the colour picker is open, clear the blur and fade this window so the picker's
      // dropper can see the desk (and the buttons behind show the colour as it changes).
      const html = document.documentElement;
      const endPick = () => html.classList.remove('colour-picking');
      root.addEventListener('click', (e) => { if (e.target.matches('[data-s="btnColorPick"]')) html.classList.add('colour-picking'); });
      root.addEventListener('focusout', (e) => { if (e.target.matches('[data-s="btnColorPick"]')) endPick(); });
      root.addEventListener('change', (e) => { if (e.target.matches('[data-s="btnColorPick"]')) setTimeout(endPick, 150); });
      if (!html.dataset.pickWired) {
        html.dataset.pickWired = '1';
        document.addEventListener('pointerdown', (e) => { if (!e.target.matches?.('[data-s="btnColorPick"]')) endPick(); }, { capture: true });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') endPick(); }, { capture: true });
      }
      const paintGoogle = () => {
        const g = getState().settings.google || {};
        const when = (t) => (t ? new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'never');
        const row = (kind, label, ic, actions, last) => {
          const on = gIsConnected(kind), who = gAccount(kind);
          return `<div class="g-row">
            <div class="g-who">${icon(ic)}<div><strong>${label}</strong><small>${on ? `Connected: ${esc(who || 'Google account')}` : who ? `Last used: ${esc(who)} (not connected in this tab)` : 'Not connected'} · ${last}</small></div></div>
            <div class="row gap wrap">${on ? `${actions}
              <button class="btn btn-sm btn-ghost" data-s="gSwitch" data-k="${kind}">Use another account</button>
              <button class="btn btn-sm btn-ghost" data-s="gOff" data-k="${kind}">Disconnect</button>`
              : `<button class="btn btn-sm btn-primary" data-s="gOn" data-k="${kind}">Connect ${label}</button>${who ? `<button class="btn btn-sm btn-ghost" data-s="gSwitch" data-k="${kind}">Use another account</button>` : ''}`}</div>
          </div>`;
        };
        root.querySelector('.g-rows').innerHTML =
          row('calendar', 'Calendar', 'calendar', `<button class="btn btn-sm btn-primary" data-s="gSync">Sync calendar</button>`, `synced ${when(g.lastSync)}`) +
          row('drive', 'Drive', 'folder', `<button class="btn btn-sm btn-primary" data-s="gBackup">${icon('upload')} Back up</button><button class="btn btn-sm" data-s="gRestore">${icon('download')} Restore</button>`, `backed up ${when(g.lastBackup)}`);
      };
      paintGoogle();
      const gRun = async (btn, fn) => {
        btn.disabled = true;
        try { await fn(); } catch (err) { toast(err.message, { title: 'Google', kind: 'error', timeout: 8000 }); }
        finally { btn.disabled = false; paintGoogle(); }
      };
      root.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-s]');
        const k = btn?.dataset.s;
        const kind = btn?.dataset.k;
        if (k === 'gOn' || k === 'gSwitch') gRun(btn, async () => {
          const who = await gConnect(kind, { chooseAccount: k === 'gSwitch' });
          toast(`${kind === 'calendar' ? 'Calendar' : 'Drive'} is connected${who ? ` to ${who}` : ''}.`, { kind: 'success' });
          if (kind === 'calendar') await gSync();
          else await backupIfDue();
        });
        if (k === 'gOff') { gDisconnect(kind); paintGoogle(); }
        if (k === 'gSync') gRun(btn, gSync);
        if (k === 'gBackup') gRun(btn, gBackup);
        if (k === 'gRestore') gRun(btn, async () => {
          if (!(await confirmBox('Restoring replaces everything in this browser with your Drive backup.', { okLabel: 'Restore', title: 'Restore from Drive?' }))) return;
          const t = await gRestore();
          toast(`Restored the backup from ${new Date(t).toLocaleString()}.`, { kind: 'success' });
        });
        if (k === 'icsIn') pickAndImport(toast);
        if (k === 'ics') download(`nurels-nook-dates-${todayStr()}.ics`, icsFile());
      });
      const unsub = subscribe(() => root.isConnected ? paintBg() : unsub?.());
      root.addEventListener('change', async (e) => {
        const k = e.target.dataset.s;
        if (k === 'notif') e.target.checked ? await enableNotifications() : disableNotifications();
        if (k === 'amb') { update((st) => (st.settings.ambience = e.target.checked)); audio.setAmbience(e.target.checked); }
        if (k === 'chime') update((st) => (st.settings.chime = e.target.checked));
        if (k === 'btnColorPick') update((st) => (st.settings.buttonColor = e.target.value));
        if (k === 'bgPos') update((st) => (st.settings.bgPos = e.target.value));
        if (k === 'autoBackup') setAutoBackup(e.target.checked);
        if (k === 'liveSync') { try { await setLiveSync(e.target.checked); } catch (err) { e.target.checked = false; await setLiveSync(false); toast(err.message, { title: 'Live sync', kind: 'error', timeout: 8000 }); } }
        if (k === 'autoSync') setAutoSync(e.target.checked);
        if (k === 'exactColors') { setExactColors(e.target.checked); if (gIsConnected('calendar')) gSyncNow({ quiet: true }).catch(() => {}); else toast('Colours change in Google at the next sync.', { timeout: 3000 }); }
        if (k === 'skipBreaks') { setSkipBreaks(e.target.checked); if (gIsConnected('calendar')) gSyncNow({ quiet: true }).catch(() => {}); else toast(e.target.checked ? 'Break days will be taken off in Google at the next sync.' : 'Your Google classes come back at the next sync.', { timeout: 3500 }); }
        if (k === 'gClient') update((st) => { st.settings.google = { ...(st.settings.google || {}), clientId: e.target.value.trim() }; });
        if (k === 'autoTheme') {
          update((st) => (st.settings.autoTheme = e.target.checked));
          await ensureTheme();
        }
        if (k === 'bg' && e.target.files[0]) {
          const file = e.target.files[0];
          if (!file.type.startsWith('image/')) return toast('Please choose an image file.', { kind: 'error' });
          await putBlob('bg:custom', file);
          update((st) => (st.settings.customBg = Date.now()));
          const [found] = await Promise.all([ensureSpots(), ensureTheme()]);
          const missed = found ? ['clock', 'screen', 'lamp'].filter((k) => !found[k]).map((k) => (k === 'screen' ? 'laptop screen' : k)) : [];
          toast(missed.length ? `I couldn’t find the ${missed.join(' and ')}. Use Adjust spots to show me where.` : 'The clock, laptop screen and lamp are live. Close settings to see it.', { title: 'Background changed', kind: missed.length ? 'info' : 'success' });
        }
        if (k === 'import' && e.target.files[0]) {
          if (!(await confirmBox('Importing replaces everything currently stored in this browser.', { okLabel: 'Replace', title: 'Import backup?' }))) return;
          try { await importBackup(e.target.files[0]); } catch (err) { toast(err.message, { title: 'Import failed', kind: 'error' }); }
        }
      });
      root.addEventListener('click', async (e) => {
        const k = e.target.closest('[data-s]')?.dataset.s;
        if (k === 'test') testReminder();
        if (k === 'bgMode') {
          const v = e.target.closest('[data-s]').dataset.v;
          if (v === 'custom') return root.querySelector('[data-s="bg"]').click(); // "My picture" is on whenever one is uploaded
          if (!getState().settings.customBg) return;
          if (getState().settings.customBg && !(await confirmBox('This removes your uploaded picture. Upload it again any time.', { okLabel: 'Remove picture', title: 'Switch background?' }))) return;
          if (getState().settings.customBg) await delBlob('bg:custom');
          update((st) => { st.settings.customBg = false; });
        }
        if (k === 'spots') return openSpotEditor();
        if (k === 'textSize') { const v = +e.target.closest('[data-s]').dataset.v; update((st) => (st.settings.textSize = v)); root.querySelectorAll('[data-s="textSize"]').forEach((b) => b.classList.toggle('on', +b.dataset.v === v)); }
        if (k === 'mode') { const v = e.target.closest('[data-s]').dataset.v; update((st) => (st.settings.mode = v)); root.querySelectorAll('[data-s="mode"]').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); }
        if (k === 'btnColorDrop') {
          // the settings window and its blur step aside while the dropper is out
          document.documentElement.classList.add('colour-picking', 'hide-modal');
          try {
            const { sRGBHex } = await new window.EyeDropper().open();
            if (sRGBHex) update((st) => (st.settings.buttonColor = sRGBHex.length === 7 ? sRGBHex : st.settings.buttonColor));
          } catch { /* cancelled */ }
          document.documentElement.classList.remove('colour-picking', 'hide-modal');
          return;
        }
        if (k === 'btnColor') update((st) => (st.settings.buttonColor = e.target.closest('[data-s]').dataset.v || null));
        if (k === 'strength') update((st) => (st.settings.themeStrength = e.target.closest('[data-s]').dataset.v));
        if (k === 'bgRemove') {
          await delBlob('bg:custom');
          update((st) => (st.settings.customBg = false));
        }
        if (k === 'export') exportBackup();
        if (k === 'persist') {
          const ok = await navigator.storage?.persist?.();
          toast(ok ? 'The browser will keep your files unless you clear site data.' : 'The browser declined (it may grant this after more use).', { title: 'Persistent storage' });
        }
        if (k === 'fresh' && (await confirmBox('This removes all books, playlists, songs, courses, classes, dates, folders and files in this copy, including your own. Your settings and background stay. Export a backup first if you might want anything back.', { okLabel: 'Start fresh', title: 'Start fresh?' }))) {
          stopMusic();
          await startFresh();
          toast('All clear. Add your first book, course or playlist.', { title: 'Fresh start', kind: 'success' });
        }
        if (k === 'wipe' && (await confirmBox('This erases every book, date, folder and file in this browser. Export a backup first if unsure.', { okLabel: 'Erase everything' }))) {
          stopMusic();
          await wipeEverything();
          toast('All data erased.', { kind: 'info' });
        }
      });
    },
  });
}
