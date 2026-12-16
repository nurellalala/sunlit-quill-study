// The desk scene. The background is a painted desk picture (the bundled study desk or the user's own),
// and a "stage" laid over it brings its spots to life: the Pomodoro timer on the blank clock face,
// the laptop view warped onto the blank screen, the lamp, the cat, the notebook and the mug.
// Where those spots are comes from js/spots.js (fixed for the study desk, detected for uploads).
import { getState, update, subscribe } from './store.js';
import { $ } from './util.js';
import * as audio from './audio.js';
import * as timer from './timer.js';
import { ART, CLOCK_FACE, STEAM } from './scene-art.js';
import { bgKey, bgURL } from './background.js';
import { currentSpots, ensureSpots } from './spots.js';
import { mountLaptop } from './laptop.js';
import { toggleScratchpad } from './scratchpad.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initScene(root) {
  const img = (src, cls = '', alt = '') => `<img src="${src}" class="${cls}" alt="${alt}" draggable="false" decoding="async">`;
  root.innerHTML = `
    <div class="custom-bg" id="customBg" aria-hidden="true"></div>
    <div class="light-shafts"><i></i><i></i><i></i></div>
    <canvas class="dust-canvas" id="dustCanvas"></canvas>
    <div class="stage" id="stage"><img class="stage-img" alt="" draggable="false"><div class="stage-glow"></div>
      <div class="prop lamp" id="lamp" role="button" tabindex="0" aria-label="Lamp: change the light"></div>
      <div class="prop clock" id="deskClock" role="button" tabindex="0" aria-label="Pomodoro desk clock — start or pause"><div class="clock-face">${CLOCK_FACE}</div></div>
      <div class="prop laptop" id="laptop"></div>
      <div class="prop coffee" id="coffee" role="button" tabindex="0" aria-label="Coffee cup">${STEAM}</div>
      <div class="prop notebook" id="notebook" role="button" tabindex="0" aria-label="Open the quick-note scratchpad"></div>
      <div class="prop desk-cat" id="deskCat" role="button" tabindex="0" aria-label="Pet the sleeping cat">
        <div class="cat-breath">${img(ART.catSleep, 'cat-sleep')}${img(ART.catAwake, 'cat-awake')}</div>
        <div class="cat-poses" aria-hidden="true">${Object.entries(ART.catPoses).map(([k, u]) => `<img class="cp cp-${k}" src="${u}" alt="" draggable="false">`).join('')}</div>
        <span class="zzz z1">z</span><span class="zzz z2">z</span>
      </div>
    </div>
    <div class="scene-vignette"></div>
    <div class="scene-hint" id="sceneHint">Click the clock to focus · the lamp to change the light · the notebook for quick notes</div>`;

  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layoutStage, 120); });

  startDust($('#dustCanvas', root));
  wireProps(root);
  mountLaptop($('#laptop', root));

  timer.onTick(updateClock);
  const applyLamp = () => (document.body.dataset.lamp = getState().settings.lamp);
  applyLamp();
  subscribe(applyLamp);
  applyBackground();
  subscribe(applyBackground);
  setTimeout(() => $('#sceneHint')?.classList.add('gone'), 9000);
}

/* ------------------------------------------------------------------ */
/*  Stage: sized to the picture, props placed on the picture's spots   */
/* ------------------------------------------------------------------ */
let shownKey = null;
let shownSpots = null;
const BG_Y = { top: 0, center: 0.35, bottom: 1 };
const pct = (v) => `${(v * 100).toFixed(3)}%`;

/** CSS matrix3d that maps a w×h box onto the quad pts (px, clockwise from top-left). */
export function quadMatrix(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join(',')})`;
}

/** The screen's bounding box and its corners inside that box (fractions). */
function screenBox(q) {
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x || 0.01, h = Math.max(...ys) - y || 0.01;
  return { x, y, w, h, quad: q.map(([px, py]) => [(px - x) / w, (py - y) / h]) };
}

let quad = [[0, 0], [1, 0], [1, 1], [0, 1]];
function fitLaptopScreen() {
  const box = document.getElementById('laptop');
  const scr = box?.querySelector('.lt-screen');
  if (!scr) return;
  const W = box.clientWidth, H = box.clientHeight;
  if (!W || !H) return;
  // lay the UI out at roughly the screen's real size, then warp it onto the corners
  const w = W * 0.95, h = H * 0.93;
  Object.assign(scr.style, { width: `${w}px`, height: `${h}px`, transform: quadMatrix(w, h, quad.map(([x, y]) => [x * W, y * H])) });
}

/** Put the props on the picture's spots. */
function placeProps(sp) {
  const put = (id, b, withH = true) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = !b;
    if (!b) return;
    Object.assign(el.style, { left: pct(b.x), top: pct(b.y), width: pct(b.w), height: withH && b.h != null ? pct(b.h) : '' });
  };
  put('lamp', sp.lamp);
  put('deskClock', sp.clock, false);
  put('notebook', sp.notebook);
  put('coffee', sp.mug);
  put('deskCat', catSpots(sp)[catIndex(sp)], false);
  const sb = sp.screen && screenBox(sp.screen);
  put('laptop', sb);
  if (sb) {
    quad = sb.quad;
    // text size follows the screen's width (0.257 is the study desk's screen)
    document.getElementById('laptop').style.fontSize = `calc(var(--sw) * ${(0.0058 * sb.w / 0.257).toFixed(5)})`;
  }
  const glow = document.querySelector('.stage-glow');
  if (glow) {
    const l = sp.lamp;
    glow.hidden = !l;
    if (l) Object.assign(glow.style, { left: pct(l.x + l.w / 2 - 0.2), top: pct(l.y - 0.01), width: '40%', height: '70%' });
  }
}

function layoutStage() {
  const stage = document.getElementById('stage');
  const sp = shownSpots;
  if (!stage || !sp) return;
  const W = innerWidth, H = innerHeight;
  // Landscape: cover the screen like a wallpaper. Portrait: keep the desk wide enough to use,
  // sit it at the bottom and let a blurred copy of the picture fill the space above.
  const portrait = W / H < 1.1;
  const sc = portrait ? Math.max(W / sp.iw, (H * 0.6) / sp.ih) : Math.max(W / sp.iw, H / sp.ih);
  const sw = sp.iw * sc, sh = sp.ih * sc;
  const ox = portrait ? Math.min(0, Math.max(W - sw, W / 2 - sw * 0.6)) : (W - sw) / 2;
  const oy = portrait ? H - sh : (H - sh) * (BG_Y[getState().settings.bgPos] ?? 0.35);
  Object.assign(stage.style, { width: `${sw}px`, height: `${sh}px`, left: `${ox}px`, top: `${oy}px` });
  stage.style.setProperty('--sw', `${sw}px`);
  fitLaptopScreen();
  document.body.classList.toggle('stage-portrait', portrait);
}

async function applyBackground() {
  const st = getState().settings;
  const el = document.getElementById('customBg');
  if (!el) return;
  el.style.setProperty('--bg-y', `${(BG_Y[st.bgPos] ?? 0.35) * 100}%`);
  document.body.dataset.bg = 'scene';
  const key = bgKey(st);
  if (key !== shownKey) {
    shownKey = key;
    const url = await bgURL(st);
    if (shownKey !== key) return;
    el.style.backgroundImage = url ? `url("${url}")` : '';
    document.querySelector('.stage-img').src = url || ART.scene;
    document.body.classList.toggle('has-custom-bg', !!url);
    ensureSpots(); // a new upload: find its clock, screen and lamp (saves, which calls back here)
  }
  const sp = currentSpots(st);
  if (sp && sp !== shownSpots) {
    shownSpots = sp;
    placeProps(sp);
  }
  layoutStage();
}

/* ------------------------------------------------------------------ */
/*  Dust motes drifting through the lamplight                          */
/* ------------------------------------------------------------------ */
function startDust(cv) {
  const c = cv.getContext('2d');
  let W, H, dpr;
  const N = reduceMotion ? 25 : 80;
  const motes = [];
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);
  for (let i = 0; i < N; i++) {
    motes.push({ x: Math.random() * W, y: Math.random() * H, r: 0.5 + Math.random() * 1.6, vx: (Math.random() - 0.5) * 0.12, vy: -0.03 - Math.random() * 0.08, ph: Math.random() * 6.28 });
  }
  const frame = (tm) => {
    c.clearRect(0, 0, W, H);
    const lamp = getState().settings.lamp;
    const boost = lamp === 'off' ? 0.25 : lamp === 'focus' ? 1.25 : 1;
    const lampEl = $('#lamp');
    let lx = W * 0.12, ly = H * 0.62;
    if (lampEl) { const r = lampEl.getBoundingClientRect(); lx = r.left + r.width / 2; ly = r.top + r.height * 0.45; }
    c.globalCompositeOperation = 'lighter';
    for (const m of motes) {
      m.x += m.vx + Math.sin(tm / 3000 + m.ph) * 0.06;
      m.y += m.vy;
      if (m.y < -5) { m.y = H + 5; m.x = Math.random() * W; }
      if (m.x < -5) m.x = W + 5; else if (m.x > W + 5) m.x = -5;
      const d = Math.hypot(m.x - lx, (m.y - ly) * 1.4);
      const inLamp = Math.max(0, 1 - d / (W * 0.28)) * boost;
      const shaft = Math.max(0, 1 - Math.abs(m.x - (W * 0.25 + (H - m.y) * 0.45)) / (W * 0.12)) * 0.35;
      const a = (0.08 + inLamp * 0.75 + shaft) * (0.6 + 0.4 * Math.sin(tm / 700 + m.ph));
      if (a < 0.03) continue;
      c.fillStyle = `rgba(255,226,170,${Math.min(0.9, a)})`;
      c.beginPath(); c.arc(m.x, m.y, m.r, 0, 6.283); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    if (!document.hidden) requestAnimationFrame(frame);
    else setTimeout(() => requestAnimationFrame(frame), 1000);
  };
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ */
/*  Interactions                                                       */
/* ------------------------------------------------------------------ */
function bubble(target, text) {
  const r = target.getBoundingClientRect();
  const b = document.createElement('span');
  b.className = 'thought-bubble';
  b.textContent = text;
  b.style.left = `${r.left + r.width / 2}px`;
  b.style.top = `${r.top}px`;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 2200);
}

function activate(el, fn) {
  el.addEventListener('click', fn);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } });
}

/* ---------- the cat: click it and it trots to another napping spot on the desk ---------- */
const CAT_RATIO = 766 / 1142; // the cat picture's height / width
const catKey = () => String(bgKey(getState().settings));

/** Napping spots on the picture: its home spot first, then a few more on the desk. */
function catSpots(sp) {
  const home = sp.cat;
  if (!home) return [];
  if (!getState().settings.customBg) {
    // the study desk, picked by hand: on the notes by the mug, on the open notebook, on the papers
    // by the pens, on the book pile, on the green book by the clock, on the laptop keyboard
    return [home, { x: 0.425, y: 0.775, w: 0.145 }, { x: 0.195, y: 0.7, w: 0.15 }, { x: 0.025, y: 0.665, w: 0.165 }, { x: 0.835, y: 0.735, w: 0.125 }, { x: 0.448, y: 0.648, w: 0.13 }];
  }
  // another picture: along the same edge of the desk, away from the laptop screen
  const h = (w) => (w * CAT_RATIO * sp.iw) / sp.ih;
  const xs = sp.screen ? sp.screen.map((p) => p[0]) : [], ys = sp.screen ? sp.screen.map((p) => p[1]) : [];
  const clear = (s) => !xs.length || s.x + s.w < Math.min(...xs) || s.x > Math.max(...xs) || s.y + h(s.w) < Math.min(...ys) || s.y > Math.max(...ys);
  const out = [home];
  for (const f of [0.08, 0.3, 0.52, 0.74]) {
    const s = { x: Math.min(1 - home.w, f), y: home.y, w: home.w };
    if (clear(s) && out.every((o) => Math.abs(o.x - s.x) > home.w * 0.9)) out.push(s);
  }
  return out;
}
function catIndex(sp) {
  const c = getState().settings.catSpot;
  return c && c.key === catKey() && c.i < catSpots(sp).length ? c.i : 0;
}

let catBusy = false;
const catLines = ['mrrp ♥', '*big yawn*', 'brb, new nap spot', '*pitter patter*', '*stretches*', 'mrow?'];
const sitLines = ['this looks comfy…', 'purrrr…', '*slow blink*', 'mine now.', '…5 more minutes'];
let catLine = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Click the cat: it wakes, yawns and stretches, stands, walks to another napping spot, sits a moment and curls up again. */
async function walkCat(cat) {
  const sp = shownSpots;
  const list = sp ? catSpots(sp) : [];
  if (catBusy || list.length < 2) return;
  catBusy = true;
  const cur = catIndex(sp);
  const others = list.map((_, i) => i).filter((i) => i !== cur);
  const next = others[Math.floor(Math.random() * others.length)];
  const from = list[cur], to = list[next];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pose = (p) => { if (p) cat.dataset.pose = p; else delete cat.dataset.pose; };
  const pctv = (v) => `${v * 100}%`;
  cat.classList.remove('settle');
  cat.classList.add('pet', 'busy');
  cat.style.setProperty('--dir', to.x >= from.x ? 1 : -1);
  bubble(cat, catLines[catLine++ % catLines.length]);
  if (!reduce) {
    await wait(380);
    pose('stretch'); await wait(950);
    pose('stand'); await wait(260);
  }
  // walk: slide across the desk while the four walk frames take turns
  cat.classList.add('walking');
  const dist = Math.hypot(to.x - from.x, (to.y - from.y) * 0.56);
  const dur = reduce ? 1 : Math.max(1400, dist * 5200);
  let f = 0;
  pose('walk1');
  const stepper = setInterval(() => pose(`walk${(++f % 4) + 1}`), 140);
  const anim = cat.animate(
    [{ left: pctv(from.x), top: pctv(from.y), width: pctv(from.w) }, { left: pctv(to.x), top: pctv(to.y), width: pctv(to.w) }],
    { duration: dur, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' });
  await anim.finished.catch(() => {});
  clearInterval(stepper);
  Object.assign(cat.style, { left: pctv(to.x), top: pctv(to.y), width: pctv(to.w) });
  anim.cancel();
  cat.classList.remove('walking');
  update((s) => (s.settings.catSpot = { key: catKey(), i: next }), { silent: true });
  // arrive: stop, sit and purr, then curl up and doze off
  if (!reduce) { pose('stand'); await wait(220); pose('sit'); }
  audio.purr();
  bubble(cat, sitLines[catLine % sitLines.length]);
  if (!reduce) await wait(1700);
  pose(null);
  cat.classList.add('settle');
  cat.classList.remove('busy');
  catBusy = false;
  await wait(2200);
  if (!catBusy) cat.classList.remove('pet', 'settle');
}

export function cycleLamp() {
  const order = ['warm', 'focus', 'off'];
  const cur = getState().settings.lamp;
  const next = order[(order.indexOf(cur) + 1) % order.length];
  update((s) => (s.settings.lamp = next));
  audio.click();
  return next;
}

function wireProps(root) {
  const lamp = $('#lamp', root);
  activate(lamp, () => {
    const next = cycleLamp();
    bubble(lamp, next === 'warm' ? 'Warm lamplight' : next === 'focus' ? 'Focus light' : 'Lamp off');
  });

  const cat = $('#deskCat', root);
  activate(cat, () => walkCat(cat));

  activate($('#deskClock', root), () => timer.toggle());
  activate($('#notebook', root), () => { audio.pageTurn(); toggleScratchpad(true); });
  const coffee = $('#coffee', root);
  activate(coffee, () => {
    coffee.classList.remove('sip'); void coffee.offsetWidth; coffee.classList.add('sip');
    bubble(coffee, ['Still warm.', 'Ahh.', 'Refill soon…'][Math.floor(Math.random() * 3)]);
  });
}

function updateClock(st) {
  const C = 540.35;
  document.querySelectorAll('.clock-svg').forEach((svg) => {
    const ring = svg.querySelector('.clock-ring');
    ring.setAttribute('stroke-dashoffset', String(C * (1 - st.progress)));
    ring.setAttribute('stroke', st.mode === 'focus' ? '#6fb58c' : st.mode === 'sprint' ? '#c77dab' : '#e0a94e');
    svg.querySelector('.clock-time').textContent = st.text;
    svg.querySelector('.clock-mode').textContent = { focus: 'FOCUS', short: 'BREAK', long: 'LONG BREAK', sprint: 'SPRINT' }[st.mode] || '';
    svg.querySelector('.clock-state').textContent = st.running ? `session ${st.sessions % st.longEvery + (st.mode === 'focus' ? 1 : 0)} of ${st.longEvery}` : st.progress > 0 ? 'paused · tap' : 'tap to begin';
    svg.querySelector('.clock-hand').setAttribute('transform', `rotate(${st.progress * 360} 100 100)`);
  });
  document.getElementById('deskClock')?.classList.toggle('running', st.running);
}
