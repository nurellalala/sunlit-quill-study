// Which picture sits behind the desk, and the automatic theme read from it.
//   'custom'  – the user's own upload (IndexedDB key bg:custom)
//   'scene'   – the bundled painted study desk (assets/bg/study-desk.webp): the desk is part of the picture
//   'art'     – the bundled painted library wallpaper (assets/bg/library.webp) + separate desk items
//   'drawn'   – the procedural canvas library in scene.js
import { getState, update } from './store.js';
import { getBlob, blobURL } from './db.js';
import { themeFromImage } from './theme.js';
import { ART } from './scene-art.js';

export function bgSource(st = getState().settings) {
  if (st.customBg) return 'custom';
  return ['drawn', 'art'].includes(st.bgMode) ? st.bgMode : 'scene';
}

/** Changes whenever the picture changes (used to tell whether the stored theme is stale). */
export function bgKey(st = getState().settings) {
  const src = bgSource(st);
  return src === 'custom' ? `custom:${st.customBg}` : src;
}

export async function bgURL(st = getState().settings) {
  const src = bgSource(st);
  if (src === 'custom') return blobURL('bg:custom');
  if (src === 'art') return ART.wallpaper;
  if (src === 'scene') return ART.scene;
  return null;
}

async function bgBlob(st) {
  const src = bgSource(st);
  if (src === 'custom') return getBlob('bg:custom');
  if (src === 'art' || src === 'scene') return (await fetch(src === 'art' ? ART.wallpaper : ART.scene)).blob();
  return null;
}

/** The theme to apply right now, or null for the default walnut & brass. */
export function activeTheme(st = getState().settings) {
  return st.autoTheme && bgSource(st) !== 'drawn' && st.themeKey === bgKey(st) ? st.theme : null;
}

let pending = null;
/** Work out the theme for the current picture if it hasn't been yet. Safe to call often. */
export async function ensureTheme() {
  const st = getState().settings;
  const key = bgKey(st);
  if (!st.autoTheme || key === 'drawn' || st.themeKey === key || pending === key) return;
  pending = key;
  try {
    const blob = await bgBlob(st);
    const theme = blob ? await themeFromImage(blob) : null;
    if (bgKey() === key) update((s) => { s.settings.theme = theme; s.settings.themeKey = key; });
  } catch (e) {
    console.warn('Could not read colours from the background', e);
  } finally {
    pending = null;
  }
}
