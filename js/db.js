// IndexedDB wrapper for binary files (uploads, book covers). Keys are strings.
const DB_NAME = 'sunlit-quill-files';
const STORE = 'blobs';
let dbPromise;
const urlCache = new Map();

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

/** 'put' and 'delete' events with the key in detail, for live sync (js/livesync.js). */
export const blobEvents = new EventTarget();
export const putBlob = (key, blob) => {
  revoke(key);
  return tx('readwrite', (s) => s.put(blob, key)).then((r) => { blobEvents.dispatchEvent(new CustomEvent('put', { detail: key })); return r; });
};
export const getBlob = (key) => tx('readonly', (s) => s.get(key));
export const delBlob = (key) => {
  revoke(key);
  return tx('readwrite', (s) => s.delete(key)).then((r) => { blobEvents.dispatchEvent(new CustomEvent('delete', { detail: key })); return r; });
};
export const allKeys = () => tx('readonly', (s) => s.getAllKeys());
export const clearBlobs = () => {
  urlCache.forEach((u) => URL.revokeObjectURL(u));
  urlCache.clear();
  return tx('readwrite', (s) => s.clear());
};

/** Cached object URL for a stored blob (or null). */
export async function blobURL(key) {
  if (urlCache.has(key)) return urlCache.get(key);
  const b = await getBlob(key).catch(() => null);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urlCache.set(key, u);
  return u;
}

function revoke(key) {
  if (urlCache.has(key)) {
    URL.revokeObjectURL(urlCache.get(key));
    urlCache.delete(key);
  }
}
