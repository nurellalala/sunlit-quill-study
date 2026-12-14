// JSON export / import of everything: state + IndexedDB blobs (as data URLs).
import { getState, replaceState, resetAll } from './store.js';
import { allKeys, getBlob, putBlob, clearBlobs } from './db.js';
import { blobToDataURL, dataURLToBlob, download, todayStr } from './util.js';
import { toast } from './ui.js';

export async function exportBackup() {
  const blobs = {};
  const keys = await allKeys().catch(() => []);
  for (const k of keys) {
    const b = await getBlob(k);
    if (b) blobs[k] = await blobToDataURL(b);
  }
  const payload = { app: 'sunlit-quill-study', exportedAt: new Date().toISOString(), state: getState(), blobs };
  download(`sunlit-quill-backup-${todayStr()}.json`, new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  toast(`Backup saved with ${keys.length} stored file${keys.length === 1 ? '' : 's'}.`, { title: 'Exported', kind: 'success' });
}

export async function importBackup(file) {
  const text = await file.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  if (!data || data.app !== 'sunlit-quill-study' || !data.state) throw new Error('This does not look like a Sunlit Quill backup.');
  await clearBlobs();
  for (const [k, url] of Object.entries(data.blobs || {})) await putBlob(k, await dataURLToBlob(url));
  replaceState(data.state);
  toast('Your library has been restored.', { title: 'Imported', kind: 'success' });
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
