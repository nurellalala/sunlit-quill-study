// Which picture sits behind the desk, and the automatic theme read from it.
//   'custom'  – the user's own upload (IndexedDB key bg:custom)
//   'scene'   – the bundled painted study desk (assets/bg/study-desk.webp)
// Either way the desk is part of the picture; js/spots.js says where its clock, screen and lamp are.
import { getState, update } from './store.js';
import { getBlob, blobURL } from './db.js';
import { themeFromImage, THEME_V } from './theme.js';
import { ART } from './scene-art.js';

export const bgSource = (st = getState().settings) => (st.customBg ? 'custom' : 'scene');

/** Changes whenever the picture changes (used to tell whether the stored theme is stale). */
// the bundled picture's key changes with the picture, so its colours are worked out again
export const bgKey = (st = getState().settings) => (st.customBg ? `custom:${st.customBg}` : 'scene:night');

export const bgURL = async (st = getState().settings) => (st.customBg ? blobURL('bg:custom') : ART.scene);

const bgBlob = async (st) => (st.customBg ? getBlob('bg:custom') : (await fetch(ART.scene)).blob());

/** The theme to apply right now, or null for the default walnut & brass. */
export function activeTheme(st = getState().settings) {
  return st.autoTheme && st.themeKey === bgKey(st) && st.theme?.v === THEME_V ? st.theme : null;
}

let pending = null;
/** Work out the theme for the current picture if it hasn't been yet. Safe to call often. */
export async function ensureTheme() {
  const st = getState().settings;
  const key = bgKey(st);
  const stale = st.themeKey !== key || (st.theme && st.theme.v !== THEME_V);
  if (!st.autoTheme || !stale || pending === key) return;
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
