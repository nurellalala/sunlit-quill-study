// Where the live spots sit on the desk picture, in fractions of the picture
// (x and widths of its width, y and heights of its height):
//   clock    { x, y, w }        top-left and width of the blank clock face (it is round)
//   screen   [[x, y] × 4]       laptop screen corners: top-left, top-right, bottom-right, bottom-left
//   lamp, notebook, mug  { x, y, w, h }   click areas (null = not in this picture)
//   cat      { x, y, w }        where the cat curls up (its home spot)
//   naps     [{ x, y, w }…]     the other places it walks to when clicked (missing = the defaults below)
// The study desk's spots were measured by hand. An uploaded picture is scanned by js/detect.js,
// and any picture's spots can be moved in Settings → Background → Adjust spots.
import { getState, update } from './store.js';
import { getBlob } from './db.js';
import { detectSpots } from './detect.js';

export const SCENE_SPOTS = Object.freeze({
  v: 2, // the night-time city desk; spots adjusted by hand for an older picture don't carry over
  iw: 1672, ih: 941,
  clock: { x: 0.8301, y: 0.5717, w: 0.0951 },
  screen: [[0.4013, 0.4516], [0.6172, 0.4516], [0.6172, 0.6823], [0.4013, 0.6823]],
  lamp: { x: 0.035, y: 0.31, w: 0.23, h: 0.47 },
  notebook: { x: 0.32, y: 0.81, w: 0.335, h: 0.17 },
  mug: { x: 0.685, y: 0.6, w: 0.1, h: 0.18 },
  cat: { x: 0.7, y: 0.8, w: 0.15 },
});

// the study desk's other napping spots, picked by hand: on the open notebook, on the papers by the pens,
// on the book pile, on the green book by the clock, on the laptop keyboard
export const SCENE_NAPS = Object.freeze([
  { x: 0.425, y: 0.775, w: 0.145 }, { x: 0.195, y: 0.7, w: 0.15 }, { x: 0.025, y: 0.665, w: 0.165 },
  { x: 0.835, y: 0.735, w: 0.125 }, { x: 0.448, y: 0.648, w: 0.13 },
]);
export const CAT_RATIO = 766 / 1142; // the cat picture's height / width

/** The default extra napping spots: the hand-picked ones on the study desk; on another picture,
 *  along the same edge of the desk as the home spot, away from the laptop screen. */
export function defaultNaps(sp, custom = !!getState().settings.customBg) {
  const home = sp.cat;
  if (!home) return [];
  if (!custom) return SCENE_NAPS.map((n) => ({ ...n }));
  const h = (w) => (w * CAT_RATIO * sp.iw) / sp.ih;
  const xs = sp.screen ? sp.screen.map((p) => p[0]) : [], ys = sp.screen ? sp.screen.map((p) => p[1]) : [];
  const clear = (s) => !xs.length || s.x + s.w < Math.min(...xs) || s.x > Math.max(...xs) || s.y + h(s.w) < Math.min(...ys) || s.y > Math.max(...ys);
  const out = [];
  for (const f of [0.08, 0.3, 0.52, 0.74]) {
    const s = { x: Math.min(1 - home.w, f), y: home.y, w: home.w };
    if (clear(s) && [home, ...out].every((o) => Math.abs(o.x - s.x) > home.w * 0.9)) out.push(s);
  }
  return out;
}

/** All napping spots: home first, then your own (from Adjust spots) or the defaults. */
export function napSpots(sp) {
  if (!sp?.cat) return [];
  return [sp.cat, ...(Array.isArray(sp.naps) ? sp.naps : defaultNaps(sp))];
}

/** Spots for the picture on show (null while an upload is still being scanned). */
export function currentSpots(st = getState().settings) {
  const sp = st.spots || {};
  if (st.customBg) return sp.customKey === st.customBg ? sp.custom : null;
  return (sp.scene?.v === SCENE_SPOTS.v && sp.scene) || SCENE_SPOTS;
}

/** Turn what detect.js found into a full set of spots, with sensible places for anything missed. */
export function spotsFromDetection(d) {
  const ratio = d.iw / d.ih;
  const clock = d.clock || { ...SCENE_SPOTS.clock };
  const screen = d.screen || SCENE_SPOTS.screen.map((p) => [...p]);
  const lamp = d.lamp ? { x: d.lamp.x, y: d.lamp.y, w: d.lamp.w, h: d.lamp.h } : { ...SCENE_SPOTS.lamp };
  // the cat naps on the desk at the foot of the lamp, on the side away from the screen
  const lampRight = lamp.x + lamp.w / 2 > 0.5;
  const cw = 0.16;
  const cat = { x: lampRight ? Math.max(0, lamp.x - cw * 0.3) : Math.min(1 - cw, lamp.x + lamp.w * 0.45), y: Math.min(0.92 - (cw * ratio) / 2.1, lamp.y + lamp.h * 0.82), w: cw };
  return { iw: d.iw, ih: d.ih, clock, screen, lamp, cat, notebook: null, mug: null, found: d.found };
}

let pending = null;
/** Scan the uploaded picture if its spots aren't known yet. Resolves to the `found` flags, or null. */
export async function ensureSpots(force = false) {
  const st = getState().settings;
  if (!st.customBg) return null;
  const key = st.customBg;
  if (!force && st.spots?.customKey === key) return st.spots.custom.found || null;
  if (pending === key) return null;
  pending = key;
  try {
    const blob = await getBlob('bg:custom');
    if (!blob) return null;
    const spots = spotsFromDetection(await detectSpots(blob));
    if (getState().settings.customBg === key) update((s) => { s.settings.spots = { ...(s.settings.spots || {}), custom: spots, customKey: key }; });
    return spots.found;
  } catch (e) {
    console.warn('Could not scan the background picture', e);
    return null;
  } finally {
    pending = null;
  }
}

/** Save hand-adjusted spots for the picture on show. */
export function saveSpots(spots) {
  update((s) => {
    const st = s.settings;
    st.spots = { ...(st.spots || {}) };
    if (st.customBg) { st.spots.custom = spots; st.spots.customKey = st.customBg; } else st.spots.scene = { ...spots, v: SCENE_SPOTS.v };
  });
}
