// Live sync between your devices, through the app's private folder in your Google Drive (no server).
// Every change is saved to Drive a few seconds after you make it; the other devices look every minute
// while they're open (and when you come back to them) and take the changes in.
//
// Drive keeps one file, nook-sync.json: the shared part of the state (books, courses, dates, playlists,
// haid log, settings…) with a revision number. Each device remembers the copy it last synced (the "base",
// in IndexedDB). When both sides changed, they're merged item by item (by id) and field by field against
// that base: a change made on only one side always survives, and only an edit to the very same field on
// both devices before they sync is decided by this device. Deleting on one side deletes on the other.
// Uploaded files (songs, covers, files) go up as their own Drive files and come down when missing.
// What belongs to one device stays put: background picture and spots, text size, zoom, the running timer,
// Google connections, the Google events brought in, reminders already shown.
// Google's sign-in lasts an hour and only a click renews it, so after that the app asks with "Sync now".
import { getState, replaceState, onSave } from './store.js';
import { getBlob, putBlob, delBlob, allKeys, blobEvents } from './db.js';
import { driveFresh, driveApi, driveRaw, DRIVE_FILES, DRIVE_UPLOAD, connect, accountOf, clientId } from './google.js';
import { toast, confirmBox } from './ui.js';

const FILE = 'nook-sync.json';
const BLOB_PREFIX = 'nook-blob-';
const LOCAL_SETTINGS = ['google', 'textSize', 'editorZoom', 'spots', 'customBg', 'bgPos', 'theme', 'themeKey', 'scratchOpen'];
const LOCAL_TOP = ['timer', 'googleEvents', 'googleCalendars', 'reminderLog'];
const SKIP_BLOB = (k) => /^(sync|bg):/.test(String(k));

const g = () => getState().settings.google || {};
const setG = (patch) => replaceSettingsGoogle(patch);
function replaceSettingsGoogle(patch) {
  const s = getState();
  s.settings.google = { ...(s.settings.google || {}), ...patch };
  try { localStorage.setItem('sunlit-quill-study:v1', JSON.stringify(s)); } catch { /* full */ }
}
export const liveSyncOn = () => !!g().liveSync;

/* ---------------- the shared part, and merging ---------------- */
/** The part of the state that is the same on every device. */
export function sharedOf(st) {
  const out = {};
  for (const [k, v] of Object.entries(st)) if (!LOCAL_TOP.includes(k)) out[k] = v;
  out.settings = Object.fromEntries(Object.entries(st.settings || {}).filter(([k]) => !LOCAL_SETTINGS.includes(k)));
  return JSON.parse(JSON.stringify(out));
}
/** This device's own parts, put back around a shared copy. */
function withLocal(shared, st) {
  const out = { ...shared };
  for (const k of LOCAL_TOP) if (k in st) out[k] = st[k];
  out.settings = { ...(shared.settings || {}) };
  for (const k of LOCAL_SETTINGS) if (k in (st.settings || {})) out.settings[k] = st.settings[k];
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const objList = (x) => Array.isArray(x) && x.every(isObj);
const keyOf = (i) => (i.id != null ? `id:${i.id}` : `j:${JSON.stringify(i)}`); // logs without ids (study time) by their content
/** Three-way merge: what changed on one side survives; the same field changed on both sides keeps `mine`. */
export function merge3(base, mine, theirs) {
  if (same(mine, theirs)) return mine;
  if (same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  const lists = [base, mine, theirs].filter((x) => x !== undefined);
  if (lists.every(objList) && lists.some((x) => x.length)) {
    const B = new Map((base || []).map((i) => [keyOf(i), i])), M = new Map((mine || []).map((i) => [keyOf(i), i])), T = new Map((theirs || []).map((i) => [keyOf(i), i]));
    const keep = new Map();
    for (const k of new Set([...M.keys(), ...T.keys()])) {
      const b = B.get(k), m = M.get(k), t = T.get(k);
      if (m && t) keep.set(k, merge3(b, m, t));
      else if (m) { if (!b || !same(m, b)) keep.set(k, m); } // deleted there: gone, unless changed here
      else if (t) { if (!b || !same(t, b)) keep.set(k, t); } // deleted here: gone, unless changed there
    }
    // order: theirs when only they reordered, otherwise mine; anything left goes at the end
    const order = (Array.isArray(base) && same((mine || []).map(keyOf), base.map(keyOf)) ? theirs : mine) || [];
    const out = [];
    for (const i of order) { const k = keyOf(i); if (keep.has(k)) { out.push(keep.get(k)); keep.delete(k); } }
    for (const i of [...(mine || []), ...(theirs || [])]) { const k = keyOf(i); if (keep.has(k)) { out.push(keep.get(k)); keep.delete(k); } }
    return out;
  }
  if (isObj(mine) && isObj(theirs)) {
    const out = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const v = merge3(isObj(base) ? base[k] : undefined, mine[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return mine;
}

/* ---------------- Drive ---------------- */
const textBlob = (x) => new Blob([JSON.stringify(x)], { type: 'application/json' });
async function remoteMeta() {
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${FILE}'`, fields: 'files(id,appProperties,modifiedTime)', orderBy: 'modifiedTime desc' });
  const f = (await driveApi(`${DRIVE_FILES}?${q}`)).files?.[0];
  return f ? { id: f.id, rev: +(f.appProperties?.rev || 0), by: f.appProperties?.device || '' } : null;
}
async function upload(meta, shared, rev) {
  const form = new FormData();
  form.append('metadata', textBlob({ ...(meta ? {} : { name: FILE, parents: ['appDataFolder'] }), appProperties: { rev: String(rev), device: deviceId() } }));
  form.append('file', textBlob(shared));
  const r = await driveApi(meta ? `${DRIVE_UPLOAD}/${meta.id}?uploadType=multipart&fields=id` : `${DRIVE_UPLOAD}?uploadType=multipart&fields=id`, { method: meta ? 'PATCH' : 'POST', body: form });
  return r.id;
}
const download = (meta) => driveApi(`${DRIVE_FILES}/${meta.id}?alt=media`);
function deviceId() {
  let id = localStorage.getItem('sunlit-quill-study:device');
  if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem('sunlit-quill-study:device', id); }
  return id;
}
async function loadBase() { const b = await getBlob('sync:base').catch(() => null); return b ? JSON.parse(await b.text()) : null; }
const saveBase = (shared) => putBlob('sync:base', textBlob(shared));

/* ---------------- one sync ---------------- */
let busy = false, again = false, lastInput = 0;
const editing = () => { const a = document.activeElement; return a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && Date.now() - lastInput < 4000; };

/** Send this device's changes and take the other devices'. Returns what happened. */
export async function syncNow({ first = false } = {}) {
  if (busy) { again = true; return 'busy'; }
  busy = true;
  try {
    const meta = await remoteMeta();
    const mine = sharedOf(getState());
    let base = await loadBase();
    if (!meta) { // the first device: Drive gets this one
      const id = await upload(null, mine, 1);
      await saveBase(mine); setG({ syncRev: 1, syncFile: id, lastLiveSync: Date.now() });
      return 'sent';
    }
    if (meta.rev === g().syncRev && base) { // nothing new there
      if (same(mine, base)) { setG({ lastLiveSync: Date.now() }); return 'same'; }
      await upload(meta, mine, meta.rev + 1);
      await saveBase(mine); setG({ syncRev: meta.rev + 1, lastLiveSync: Date.now() });
      return 'sent';
    }
    // newer on Drive (or this device's first sync)
    const theirs = await download(meta);
    if (!base) {
      const replace = first ? await confirmBox('Your Google Drive already has your nook from another device. Use it on this device? This replaces the books, courses, dates and playlists here with the ones from Drive. Choose Cancel to combine both instead.', { title: 'Live sync', okLabel: 'Use Drive’s copy', cancelLabel: 'Combine both', danger: false }) : true;
      base = replace ? mine : {};
      if (replace) { applyShared(theirs); await saveBase(theirs); setG({ syncRev: meta.rev, lastLiveSync: Date.now() }); return 'got'; }
    }
    if (editing()) { again = true; return 'later'; } // don't redraw under your fingers: next round
    const merged = merge3(base, mine, theirs);
    if (!same(merged, mine)) applyShared(merged);
    let rev = meta.rev;
    if (!same(merged, theirs)) { rev = meta.rev + 1; await upload(meta, merged, rev); }
    await saveBase(merged); setG({ syncRev: rev, lastLiveSync: Date.now() });
    return same(merged, mine) ? 'sent' : 'got';
  } finally {
    busy = false;
    if (again) { again = false; setTimeout(() => tick(), 5000); }
  }
}
let applying = false;
function applyShared(shared) {
  applying = true;
  try { replaceState(withLocal(shared, getState())); } finally { applying = false; }
}

/* ---------------- files (songs, covers, uploads) ----------------
 * Each stored file goes up as its own file in the app's Drive folder (name nook-blob-…, appProperties.key).
 * A file is only ever removed on this device when Drive says another device deleted it
 * (appProperties.gone = '1'); a file missing from Drive is uploaded, never deleted here.
 * A file that changed here (a new cover, say) is marked "dirty" and sent again.
 * A file whose data is missing everywhere is looked for in the daily Drive backup. */
let filesAt = 0;
const listKey = (n) => `sunlit-quill-study:sync-${n}`;
const getList = (n) => JSON.parse(localStorage.getItem(listKey(n)) || '[]');
const setList = (n, x) => localStorage.setItem(listKey(n), JSON.stringify([...new Set(x)]));
const delq = () => getList('del'), setDelq = (x) => setList('del', x);
const dirtyq = () => getList('dirty'), setDirtyq = (x) => setList('dirty', x);
/** Every synced file in the app's Drive folder, by key: { id, gone, extra: [older copies] }. */
async function remoteFiles() {
  const out = new Map();
  let page = '';
  do {
    // no name search (Drive's "contains" matches words, not the "nook-blob-" prefix): list the app folder and pick here
    const q = new URLSearchParams({ spaces: 'appDataFolder', fields: 'nextPageToken,files(id,name,appProperties,modifiedTime)', orderBy: 'modifiedTime desc', pageSize: '1000', ...(page ? { pageToken: page } : {}) });
    const r = await driveApi(`${DRIVE_FILES}?${q}`);
    for (const f of r.files || []) {
      const key = f.appProperties?.key;
      if (!key || !String(f.name || '').startsWith(BLOB_PREFIX)) continue;
      const have = out.get(key);
      if (have) have.extra.push(f.id); // newest first, so this is an older copy
      else out.set(key, { id: f.id, gone: f.appProperties.gone === '1', extra: [] });
    }
    page = r.nextPageToken || '';
  } while (page);
  return out;
}
async function uploadFile(key, blob) {
  // resumable: works for big songs and textbooks as well as small covers
  const start = await driveRaw(`${DRIVE_UPLOAD}?uploadType=resumable`, {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'application/octet-stream' },
    body: JSON.stringify({ name: `${BLOB_PREFIX}${encodeURIComponent(key)}`, parents: ['appDataFolder'], mimeType: blob.type || 'application/octet-stream', appProperties: { key, type: blob.type || '' } }),
  });
  const at = start.ok && start.headers.get('Location');
  if (!at) return null;
  const r = await driveRaw(at, { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: await blob.arrayBuffer() });
  return r.ok ? ((await r.json().catch(() => ({}))).id || 'sent') : null;
}
const markGone = (id) => driveRaw(`${DRIVE_FILES}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appProperties: { gone: '1' } }) });
const dropRemote = (id) => driveRaw(`${DRIVE_FILES}/${id}`, { method: 'DELETE' });
const fetching = new Set(); // keys being written by sync itself (not "changed here")
async function putFromSync(k, blob) { fetching.add(k); try { await putBlob(k, blob); } finally { fetching.delete(k); } }

/** The keys of files the app expects to have data for (uploads and songs). */
function expectedKeys() {
  const s = getState(), out = [];
  for (const f of s.files || []) if (f.kind === 'file') out.push(`file:${f.id}`);
  for (const p of s.playlists || []) for (const t of p.tracks || []) if (t.hasAudio) out.push(`track:${t.id}`);
  return out;
}
let backupTried = false;
/** Data missing here and on Drive: take it from the latest Drive backup, once per visit. */
async function fromBackup(missing) {
  if (backupTried || !missing.length) return 0;
  backupTried = true;
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='nurels-nook-backup.json'`, fields: 'files(id)', orderBy: 'modifiedTime desc' });
  const f = (await driveApi(`${DRIVE_FILES}?${q}`)).files?.[0];
  if (!f) return 0;
  const data = await driveApi(`${DRIVE_FILES}/${f.id}?alt=media`);
  let n = 0;
  for (const k of missing) {
    const url = data?.blobs?.[k];
    if (url) { await putFromSync(k, await (await fetch(url)).blob()); n++; }
  }
  return n;
}

async function syncFiles({ force = false } = {}) {
  if (!force && Date.now() - filesAt < 5 * 60_000) return;
  filesAt = Date.now();
  const remote = await remoteFiles();
  const local = new Set((await allKeys().catch(() => [])).filter((k) => !SKIP_BLOB(k)));
  // deleted here: mark it on Drive so the other devices delete it too
  for (const k of delq()) { const r = remote.get(k); if (r && !r.gone && !local.has(k)) { await markGone(r.id); r.gone = true; } }
  setDelq([]);
  // changed here: send the new version (the old copy is removed)
  const dirty = new Set(dirtyq().filter((k) => local.has(k)));
  // deleted on another device
  for (const k of [...local]) { const r = remote.get(k); if (r?.gone && !dirty.has(k)) { await delBlobQuiet(k); local.delete(k); } }
  let up = 0, down = 0;
  // which Drive copy each local file came from: a newer copy (changed on another device) replaces it
  const seen = JSON.parse(localStorage.getItem(listKey('seen')) || '{}');
  for (const k of local) {
    const r = remote.get(k);
    if (r && !r.gone && !dirty.has(k)) {
      if (!seen[k]) seen[k] = r.id; // already the same file
      else if (seen[k] !== r.id) { const res = await driveRaw(`${DRIVE_FILES}/${r.id}?alt=media`); if (res.ok) { await putFromSync(k, await res.blob()); seen[k] = r.id; down++; } }
      continue;
    }
    const b = await getBlob(k);
    if (!b) continue;
    const id = await uploadFile(k, b);
    if (id) { up++; if (r) { await dropRemote(r.id); r.extra.forEach(dropRemote); } remote.set(k, { id, gone: false, extra: [] }); seen[k] = id; dirty.delete(k); }
  }
  setDirtyq([...dirty]);
  for (const [k, r] of remote) {
    if (r.gone || local.has(k)) continue;
    const res = await driveRaw(`${DRIVE_FILES}/${r.id}?alt=media`);
    if (res.ok) { await putFromSync(k, await res.blob()); local.add(k); seen[k] = r.id; down++; }
  }
  for (const k of Object.keys(seen)) if (!local.has(k)) delete seen[k];
  localStorage.setItem(listKey('seen'), JSON.stringify(seen));
  // older duplicate copies on Drive
  for (const r of remote.values()) if (r.extra.length) { r.extra.forEach(dropRemote); r.extra = []; }
  const missing = expectedKeys().filter((k) => !local.has(k));
  const restored = await fromBackup(missing).catch((e) => { console.warn('Backup lookup failed', e); return 0; });
  if (restored) { filesAt = 0; toast(`Brought back ${restored} file${restored === 1 ? '' : 's'} from your Drive backup.`, { title: 'Live sync', kind: 'success', timeout: 5000 }); }
  if (down || restored) { const { emitChange } = await import('./store.js'); emitChange?.(); }
  return { up, down, restored };
}
let quietDel = false;
async function delBlobQuiet(k) { quietDel = true; try { await delBlob(k); } finally { quietDel = false; } }

/* ---------------- when it runs ---------------- */
let timer = 0, asked = 0;
async function tick({ files = false } = {}) {
  if (!liveSyncOn() || !navigator.onLine || location.protocol === 'file:') return;
  if (!driveFresh()) return askToResume();
  try {
    const r = await syncNow();
    await syncFiles({ force: files });
    return r;
  } catch (e) { console.warn('Live sync will try again', e); }
}
/** Google's sign-in has run out: one "Sync now" button, at most every half hour. */
function askToResume() {
  if (Date.now() - asked < 30 * 60_000 || document.visibilityState !== 'visible') return;
  asked = Date.now();
  toast(`Live sync is paused: Google's sign-in lasts an hour. Tap to carry on syncing with your other devices.`, {
    title: 'Live sync', kind: 'info', timeout: 0,
    actions: [{ label: 'Sync now', onClick: async () => { try { await connect('drive'); await tick({ files: true }); } catch (e) { toast(e.message, { kind: 'error', timeout: 6000 }); } } }],
  });
}
/** Turn live sync on (from a click, so Google may ask to sign in) or off. */
export async function setLiveSync(on) {
  setG({ liveSync: !!on });
  if (!on) return;
  if (!clientId()) throw new Error('Google isn’t set up in this copy.');
  if (!driveFresh()) await connect('drive');
  const r = await syncNow({ first: true });
  toast(r === 'sent' ? `Live sync is on. Your other devices will get this one's changes through the Drive of ${accountOf('drive') || 'your account'}.` : 'Live sync is on, and this device now has the latest from your other devices.', { title: 'Live sync', kind: 'success', timeout: 5000 });
  syncFiles({ force: true }).catch((e) => console.warn(e));
}

export function initLiveSync() {
  // a change here: send it a few seconds later (typing included)
  onSave(() => {
    if (applying || !liveSyncOn()) return;
    clearTimeout(timer);
    timer = setTimeout(() => tick(), 4000);
  });
  document.addEventListener('input', () => { lastInput = Date.now(); }, true);
  blobEvents.addEventListener('put', (e) => { if (fetching.has(e.detail) || SKIP_BLOB(e.detail) || !liveSyncOn()) return; setDirtyq([...dirtyq(), e.detail]); filesAt = 0; clearTimeout(timer); timer = setTimeout(() => tick({ files: true }), 4000); });
  blobEvents.addEventListener('delete', (e) => { if (!quietDel && liveSyncOn() && !SKIP_BLOB(e.detail)) setDelq([...delq(), e.detail]); });
  // look for the other devices' changes: every minute while open, and when you come back
  setInterval(() => document.visibilityState === 'visible' && tick(), 60_000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && setTimeout(() => tick({ files: true }), 1500));
  window.addEventListener('online', () => tick());
  setTimeout(() => tick({ files: true }), 6000);
}
/** Sync now, files too (the Settings button and tests). */
export const liveSyncNow = () => tick({ files: true });

/** A file was opened whose data isn't on this device: explain, and fetch it now. */
export function missingFile() {
  if (!liveSyncOn()) return toast('This file’s data isn’t on this device. It may have been cleared by the browser, or added on another device: restore a backup, or turn on Live sync in Settings → Google.', { kind: 'error', timeout: 8000 });
  toast('This file hasn’t arrived on this device yet. Sync now to fetch it from your Drive (big textbooks take a little while).', {
    title: 'Live sync', kind: 'info', timeout: 0,
    actions: [{ label: 'Sync now', onClick: async () => {
      try {
        if (!driveFresh()) await connect('drive');
        await syncNow();
        filesAt = 0; backupTried = false;
        const r = await syncFiles({ force: true });
        toast(r && (r.down || r.restored) ? `Fetched ${r.down + r.restored} file${r.down + r.restored === 1 ? '' : 's'}. Open it again.` : 'Nothing new on Drive yet. Open the nook on the device that has the file, so it can send it.', { title: 'Live sync', kind: r && (r.down || r.restored) ? 'success' : 'info', timeout: 6000 });
      } catch (e) { toast(e.message, { kind: 'error', timeout: 6000 }); }
    } }],
  });
}
