// JSON export / import of everything: state + IndexedDB blobs (as data URLs).
import { getState, replaceState, resetAll, clearContent } from './store.js';
import { allKeys, getBlob, putBlob, clearBlobs, delBlob } from './db.js';
import { blobToDataURL, dataURLToBlob, download, todayStr } from './util.js';
import { toast } from './ui.js';

/** Everything in one object: the saved state plus every stored file as a data URL. */
export async function buildBackup() {
  const blobs = {};
  const keys = await allKeys().catch(() => []);
  for (const k of keys) {
    if (String(k).startsWith('sync:')) continue; // live sync's own bookkeeping
    const b = await getBlob(k);
    if (b) blobs[k] = await blobToDataURL(b);
  }
  // The app id stays 'sunlit-quill-study' (the project's original name) so older backups still import.
  return { app: 'sunlit-quill-study', exportedAt: new Date().toISOString(), state: getState(), blobs };
}

export async function exportBackup() {
  const payload = await buildBackup();
  const n = Object.keys(payload.blobs).length;
  download(`nurels-nook-backup-${todayStr()}.json`, new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  toast(`Backup saved with ${n} stored file${n === 1 ? '' : 's'}.`, { title: 'Exported', kind: 'success' });
}

export async function importBackup(file) {
  const text = await file.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  await restoreBackup(data);
}

/** Replace everything with a backup object (from a file or Google Drive). */
export async function restoreBackup(data) {
  if (!data || data.app !== 'sunlit-quill-study' || !data.state) throw new Error('This does not look like a nurel’s nook backup.');
  // keep this browser's Google connection settings
  const g = getState().settings.google;
  if (g) data.state.settings = { ...(data.state.settings || {}), google: g };
  await clearBlobs();
  for (const [k, url] of Object.entries(data.blobs || {})) await putBlob(k, await dataURLToBlob(url));
  replaceState(data.state);
  toast('Your library has been restored.', { title: 'Imported', kind: 'success' });
}

/** Remove all content and uploaded files, keeping settings and the uploaded background picture. */
export async function startFresh() {
  const keys = await allKeys().catch(() => []);
  for (const k of keys) if (k !== 'bg:custom') await delBlob(k);
  clearContent();
}

export async function wipeEverything() {
  await clearBlobs();
  resetAll();
}

export async function storageEstimate() {
  if (!navigator.storage?.estimate) return null;
  const { usage, quota } = await navigator.storage.estimate();
  return { usage, quota };
}
