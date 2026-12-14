// First-person library scene: procedurally drawn reading room, animated dust motes,
// and the interactive desk (lamp, cats, clock, coffee, notebook, laptop).
import { getState, update, subscribe } from './store.js';
import { mulberry32, $ } from './util.js';
import * as audio from './audio.js';
import * as timer from './timer.js';
import { ART, BG_CAT, CLOCK_FACE, STEAM } from './scene-art.js';
import { bgSource, bgKey, bgURL } from './background.js';
import { mountLaptop } from './laptop.js';
import { toggleScratchpad } from './scratchpad.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let anchors = { bgCat: { x: 0, y: 0, s: 1 } };

export function initScene(root) {
  const img = (src, cls = '', alt = '') => `<img src="${src}" class="${cls}" alt="${alt}" draggable="false" decoding="async">`;
  root.innerHTML = `
    <canvas class="lib-canvas" id="libCanvas"></canvas>
    <div class="custom-bg" id="customBg" aria-hidden="true"></div>
    <div class="light-shafts"><i></i><i></i><i></i></div>
    <div class="bg-cat" id="bgCat" role="button" tabindex="0" aria-label="Library cat on the balcony">${BG_CAT}</div>
    <canvas class="dust-canvas" id="dustCanvas"></canvas>
    <div class="desk" id="desk">
      <div class="desk-surface" style="background-image:url('${ART.tabletop}')"></div>
      <div class="lamp-pool"></div>
      <div class="prop lamp" id="lamp" role="button" tabindex="0" aria-label="Toggle the library lamp">${img(ART.lamp, 'lamp-img')}<div class="lamp-glow"></div></div>
      <div class="prop book-stack">${img(ART.books)}</div>
      <div class="prop paper p2 flutter">${img(ART.paper2)}</div>
      <div class="prop clock" id="deskClock" role="button" tabindex="0" aria-label="Pomodoro desk clock — start or pause">${img(ART.clock)}<div class="clock-face">${CLOCK_FACE}</div></div>
      <div class="prop paper p1">${img(ART.paper1)}</div>
      <div class="prop laptop" id="laptop">${img(ART.laptop, 'lt-img')}</div>
      <div class="prop coffee" id="coffee" role="button" tabindex="0" aria-label="Coffee cup">${STEAM}${img(ART.mug)}</div>
      <div class="prop notebook" id="notebook" role="button" tabindex="0" aria-label="Open the quick-note scratchpad">${img(ART.notebook)}</div>
      <div class="prop pens">${img(ART.pens)}</div>
      <div class="prop desk-cat" id="deskCat" role="button" tabindex="0" aria-label="Pet the sleeping cat">
        <div class="cat-breath">${img(ART.catSleep, 'cat-sleep')}${img(ART.catAwake, 'cat-awake')}</div>
        <span class="zzz z1">z</span><span class="zzz z2">z</span>
      </div>
    </div>
    <div class="stage" id="stage"><img class="stage-img" src="${ART.scene}" alt="" draggable="false"><div class="stage-glow"></div></div>
    <div class="scene-vignette"></div>
    <div class="scene-hint" id="sceneHint">Click the clock to focus · the lamp to change the light · the notebook for quick notes</div>`;

  const lib = $('#libCanvas', root);
  const draw = () => { if (bgSource() === 'drawn') anchors = drawLibrary(lib); placeBgCat(); layoutStage(); };
  drawFn = draw;
  draw();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 120); });
  document.fonts?.ready.then(draw);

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
/*  Background picture: painted wallpaper, the user's upload, or the   */
/*  drawn canvas library (see js/background.js)                        */
/* ------------------------------------------------------------------ */
let drawFn = () => {};
let shownKey = null;
let shownLayout = null;
const BG_Y = { top: 0, center: 0.35, bottom: 1 };
// Where the sleeping cat lies on the balcony rail in assets/bg/library.webp (fractions of the picture).
const ART_CAT = { x: 0.752, y: 0.215, w: 0.085, iw: 1672, ih: 941 };

/* ------------------------------------------------------------------ */
/*  Study-desk scene: the desk is part of the picture, so the clock,   */
/*  laptop, cat, lamp, notebook and mug are moved onto a "stage" that   */
/*  is laid over the picture and scaled with it.                        */
/* ------------------------------------------------------------------ */
const SCENE = { iw: 1672, ih: 941 };
const STAGE_PROPS = ['lamp', 'deskClock', 'laptop', 'coffee', 'notebook', 'deskCat'];
// Corners of the painted laptop screen as fractions of the #laptop box (set in css/scene.css):
// top-left, top-right, bottom-right, bottom-left. The screen leans back, so the view is warped to fit.
const SCREEN_QUAD = [[0.0725, 0], [1, 0.0109], [0.9351, 1], [0, 0.884]];

/** CSS matrix3d that maps a w×h box onto the quad pts (px, clockwise from top-left). */
function quadMatrix(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join(',')})`;
}

function fitLaptopScreen() {
  const box = document.querySelector('#stage > #laptop');
  const scr = box?.querySelector('.lt-screen');
  if (!scr) return;
  const W = box.clientWidth, H = box.clientHeight;
  if (!W || !H) return;
  // lay the UI out at roughly the screen's real size, then warp it onto the corners
  const w = W * 0.95, h = H * 0.93;
  Object.assign(scr.style, { width: `${w}px`, height: `${h}px`, transform: quadMatrix(w, h, SCREEN_QUAD.map(([x, y]) => [x * W, y * H])) });
}

function arrangeProps(src) {
  const stage = document.getElementById('stage');
  const desk = document.getElementById('desk');
  if (!stage || !desk) return;
  const target = src === 'scene' ? stage : desk;
  for (const id of STAGE_PROPS) {
    const el = document.getElementById(id);
    if (el && el.parentElement !== target) target.appendChild(el);
  }
  const scr = document.querySelector('#laptop .lt-screen');
  if (scr && target === desk) Object.assign(scr.style, { width: '', height: '', transform: '' });
  else fitLaptopScreen();
}

function layoutStage() {
  const stage = document.getElementById('stage');
  if (!stage || bgSource() !== 'scene') return;
  const W = innerWidth, H = innerHeight;
  // Landscape: cover the screen like a wallpaper. Portrait: keep the desk wide enough to use,
  // sit it at the bottom and let a blurred copy of the picture fill the space above.
  const portrait = W / H < 1.1;
  const sc = portrait ? Math.max(W / SCENE.iw, (H * 0.6) / SCENE.ih) : Math.max(W / SCENE.iw, H / SCENE.ih);
  const sw = SCENE.iw * sc, sh = SCENE.ih * sc;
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
  document.body.dataset.bg = bgSource(st);
  arrangeProps(bgSource(st));
  const key = bgKey(st);
  const layout = `${bgSource(st)}|${st.bgPos}`;
  if (layout !== shownLayout) { shownLayout = layout; drawFn(); }
  if (key !== shownKey) {
    shownKey = key;
    const url = await bgURL(st);
    if (shownKey !== key) return;
    el.style.backgroundImage = url ? `url("${url}")` : '';
    document.body.classList.toggle('has-custom-bg', !!url);
  }
}

/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/*  Library backdrop                                                   */
/* ------------------------------------------------------------------ */
function drawLibrary(cv) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rnd = mulberry32(1847);
  const cx = W / 2;
  const floorY = H * 0.54;
  const horizonY = floorY - H * 0.05;
  const scale = Math.max(0.7, Math.min(1.4, W / 1400));
  // Curved-balcony projection: lines above eye level lift toward the edges.
  const curve = (x, y) => {
    const u = (x - cx) / (W / 2);
    return y + (y - horizonY) * 0.42 * u * u;
  };
  const spread = (x) => 1 + 0.55 * ((x - cx) / (W / 2)) ** 2;

  // back wall
  let g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0d0806'); g.addColorStop(0.5, '#24160f'); g.addColorStop(1, '#140c09');
  c.fillStyle = g; c.fillRect(0, 0, W, H);

  const tiers = 4;
  const tierH = (floorY + H * 0.08) / tiers;
  const bandH = 11 * scale;
  const railH = tierH * 0.26;
  const rows = 3;
  const spineHues = [[8, 55], [140, 35], [28, 50], [215, 30], [40, 55], [350, 40], [160, 25], [30, 25], [45, 30]];

  const band = (yTop, yBot, fill) => {
    c.beginPath();
    for (let x = -10; x <= W + 10; x += 12) c.lineTo(x, curve(x, yTop));
    for (let x = W + 10; x >= -10; x -= 12) c.lineTo(x, curve(x, yBot));
    c.closePath(); c.fillStyle = fill; c.fill();
  };
  const line = (y, stroke, w) => {
    c.beginPath();
    for (let x = -10; x <= W + 10; x += 12) c.lineTo(x, curve(x, y));
    c.strokeStyle = stroke; c.lineWidth = w; c.stroke();
  };

  const tierInfo = [];
  for (let t = 0; t < tiers; t++) {
    const yb = floorY - t * tierH; // floor of this tier
    const shelfBottom = yb - (t > 0 ? bandH : 0);
    const shelfTop = yb - tierH + 6;
    const rowH = (shelfBottom - shelfTop) / rows;
    tierInfo.push({ yb, shelfTop });
    // shadowed alcove
    band(shelfTop, shelfBottom, '#120a07');
    for (let r = 0; r < rows; r++) {
      const rb = shelfBottom - r * rowH;
      let x = -20;
      while (x < W + 20) {
        const sp = spread(x);
        const bw = (2.2 + rnd() * 4.2) * scale * sp;
        if (rnd() < 0.015) { x += bw * 3; continue; } // a small gap
        const bh = rowH * (0.58 + rnd() * 0.34);
        const [hue, sat] = spineHues[Math.floor(rnd() * spineHues.length)];
        const light = 14 + rnd() * 20 - t * 1.5;
        const y = curve(x, rb);
        c.fillStyle = `hsl(${hue + (rnd() * 10 - 5)}, ${sat}%, ${light}%)`;
        c.fillRect(x, y - bh, bw - 0.6, bh);
        if (bw > 3 && rnd() < 0.35) {
          c.fillStyle = `rgba(201,162,94,${0.25 + rnd() * 0.35})`;
          c.fillRect(x + 0.4, y - bh * (0.75 + rnd() * 0.1), bw - 1.4, 1);
          c.fillRect(x + 0.4, y - bh * 0.25, bw - 1.4, 0.8);
        }
        x += bw;
      }
      line(rb + 1.5, '#3b261d', 3 * scale);
      line(rb - 0.2, 'rgba(201,162,94,.18)', 0.8);
    }
    // top cornice of tier
    band(shelfTop - 6, shelfTop + 2, '#2a1a12');
  }

  // warm wash over the stacks (lamplight + sun from above-left)
  c.globalCompositeOperation = 'soft-light';
  g = c.createRadialGradient(cx, floorY, 10, cx, floorY, W * 0.7);
  g.addColorStop(0, 'rgba(255,200,130,.65)'); g.addColorStop(1, 'rgba(0,0,0,.4)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';

  // balcony fronts + wrought-iron railings
  for (let t = 1; t < tiers; t++) {
    const { yb } = tierInfo[t];
    // shadow under balcony
    for (let i = 0; i < 18; i++) line(yb + i, `rgba(0,0,0,${0.32 - i * 0.017})`, 1.2);
    band(yb - bandH, yb, '#3b261d');
    line(yb - bandH, '#c9a25e', 1.4 * scale);
    line(yb - 1, '#1a100b', 1.5);
    const railTop = yb - bandH - railH;
    line(railTop, '#17110e', 2.4 * scale);
    line(railTop - 1.5, 'rgba(201,162,94,.35)', 0.8);
    line(railTop + railH * 0.18, '#17110e', 1.2);
    for (let x = 0; x < W; x += 9 * scale * spread(x)) {
      const y1 = curve(x, railTop), y2 = curve(x, yb - bandH);
      c.strokeStyle = '#17110e'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(x, y1); c.lineTo(x, y2); c.stroke();
      if (Math.round(x / (9 * scale)) % 4 === 0) {
        c.beginPath(); c.arc(x, (y1 + y2) / 2, 2.6 * scale, 0, Math.PI * 2); c.stroke();
      }
    }
    // sconces along the balcony
    for (let k = 0; k < 9; k++) {
      const x = (k + 0.5) * (W / 9);
      const y = curve(x, yb - bandH * 0.5);
      const r = 70 * scale * spread(x);
      const sg = c.createRadialGradient(x, y, 0, x, y, r);
      sg.addColorStop(0, 'rgba(255,214,150,.55)'); sg.addColorStop(0.25, 'rgba(255,170,90,.16)'); sg.addColorStop(1, 'rgba(255,170,90,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = sg; c.fillRect(x - r, y - r, r * 2, r * 2);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#ffe2a8'; c.beginPath(); c.arc(x, y, 1.8 * scale, 0, 7); c.fill();
    }
  }

  // stone columns
  [0.07, 0.27, 0.73, 0.93].forEach((fx) => {
    const x = W * fx;
    const w = 46 * scale * spread(x);
    const top = -10, bot = curve(x, floorY) + 6;
    const cg = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    cg.addColorStop(0, '#2a211b'); cg.addColorStop(0.3, '#a8977c'); cg.addColorStop(0.45, '#cdbb9a');
    cg.addColorStop(0.75, '#6e5f4d'); cg.addColorStop(1, '#231b16');
    c.fillStyle = cg; c.fillRect(x - w / 2, top, w, bot - top);
    c.strokeStyle = 'rgba(40,30,22,.35)'; c.lineWidth = 1;
    for (let k = 1; k < 6; k++) {
      const fxk = x - w / 2 + (w * k) / 6;
      c.beginPath(); c.moveTo(fxk, top); c.lineTo(fxk, bot); c.stroke();
    }
    for (let t = 1; t < tiers; t++) {
      const y = curve(x, tierInfo[t].yb - bandH);
      c.fillStyle = cg; c.fillRect(x - w * 0.68, y - 4, w * 1.36, bandH + 8);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x - w * 0.68, y + bandH + 4, w * 1.36, 3);
    }
    c.fillStyle = cg; c.fillRect(x - w * 0.7, bot - 14, w * 1.4, 14);
  });

  // reading-room floor with distant tables and green lamps
  g = c.createLinearGradient(0, floorY, 0, H);
  g.addColorStop(0, '#2a1a12'); g.addColorStop(1, '#1a100b');
  c.fillStyle = g;
  c.beginPath();
  for (let x = -10; x <= W + 10; x += 12) c.lineTo(x, curve(x, floorY));
  c.lineTo(W + 10, H); c.lineTo(-10, H); c.closePath(); c.fill();
  const rowsY = [floorY + H * 0.018, floorY + H * 0.045, floorY + H * 0.085];
  const rowsS = [0.45, 0.7, 1.05];
  rowsY.forEach((y, ri) => {
    const s = rowsS[ri] * scale;
    const step = 170 * s;
    for (let x = cx % step - step; x < W + step; x += step) {
      if (Math.abs(x - cx) < 60 * s) continue; // centre aisle
      const tw = 120 * s, th = 7 * s;
      c.fillStyle = '#120b07'; c.fillRect(x - tw / 2, y, tw, th);
      c.fillStyle = 'rgba(201,162,94,.25)'; c.fillRect(x - tw / 2, y, tw, 1);
      for (const lx of [x - tw * 0.26, x + tw * 0.26]) {
        const lg = c.createRadialGradient(lx, y, 0, lx, y, 46 * s);
        lg.addColorStop(0, 'rgba(255,220,150,.5)'); lg.addColorStop(0.4, 'rgba(155,224,195,.12)'); lg.addColorStop(1, 'rgba(155,224,195,0)');
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = lg; c.fillRect(lx - 46 * s, y - 46 * s, 92 * s, 92 * s);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = '#2f7d5e';
        c.beginPath(); c.ellipse(lx, y - 5 * s, 9 * s, 5 * s, 0, Math.PI, 0); c.fill();
        c.fillStyle = '#9be0c3'; c.fillRect(lx - 9 * s, y - 5 * s, 18 * s, 1.2 * s);
        c.fillStyle = '#8a6a30'; c.fillRect(lx - 0.6 * s, y - 5 * s, 1.2 * s, 5 * s);
      }
    }
  });

  // atmospheric haze
  g = c.createLinearGradient(0, 0, 0, floorY);
  g.addColorStop(0, 'rgba(10,6,4,.55)'); g.addColorStop(0.7, 'rgba(255,190,120,.05)'); g.addColorStop(1, 'rgba(255,200,140,.10)');
  c.fillStyle = g; c.fillRect(0, 0, W, floorY + 4);

  // anchor for the balcony cat: lounging on the first balcony rail, right of centre
  const catX = W * 0.6;
  const railTop1 = tierInfo[1].yb - bandH - railH;
  return { bgCat: { x: catX, y: curve(catX, railTop1), s: scale } };
}

function placeBgCat() {
  const el = $('#bgCat');
  if (!el) return;
  const src = bgSource();
  el.hidden = src === 'custom' || src === 'scene';
  if (src === 'art') {
    // An invisible button over the cat painted on the wallpaper (background-size: cover).
    const W = innerWidth, H = innerHeight;
    const sc = Math.max(W / ART_CAT.iw, H / ART_CAT.ih);
    const iw = ART_CAT.iw * sc, ih = ART_CAT.ih * sc;
    const ox = (W - iw) / 2, oy = (H - ih) * (BG_Y[getState().settings.bgPos] ?? 0.35);
    const w = ART_CAT.w * iw;
    el.style.width = `${w}px`; el.style.height = `${w * 0.6}px`;
    el.style.left = `${ox + ART_CAT.x * iw - w / 2}px`;
    el.style.top = `${oy + ART_CAT.y * ih - w * 0.3}px`;
    return;
  }
  el.style.height = '';
  const { x, y, s } = anchors.bgCat;
  const w = 96 * s;
  el.style.width = `${w}px`;
  el.style.left = `${x - w / 2}px`;
  el.style.top = `${y - w * 0.37}px`;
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
  const catLines = ['mrrp ♥', 'purrrr…', '*slow blink*', '…5 more minutes', '*stretches*'];
  let ci = 0;
  let petTimer;
  activate(cat, () => {
    cat.classList.remove('pet'); void cat.offsetWidth; cat.classList.add('pet');
    clearTimeout(petTimer); petTimer = setTimeout(() => cat.classList.remove('pet'), 2600);
    audio.purr();
    bubble(cat, catLines[ci++ % catLines.length]);
  });

  const bg = $('#bgCat', root);
  activate(bg, () => {
    bg.classList.remove('alert'); void bg.offsetWidth; bg.classList.add('alert');
    audio.meow();
    bubble(bg, 'mew?');
  });

  activate($('#deskClock', root), () => timer.toggle());
  activate($('#notebook', root), () => { audio.pageTurn(); toggleScratchpad(true); });
  const coffee = $('#coffee', root);
  activate(coffee, () => {
    coffee.classList.remove('sip'); void coffee.offsetWidth; coffee.classList.add('sip');
    bubble(coffee, ['Still warm.', 'Ahh.', 'Refill soon…'][Math.floor(Math.random() * 3)]);
  });
  root.querySelectorAll('.paper').forEach((p) => p.addEventListener('click', () => {
    audio.pageTurn(0.18);
    p.classList.remove('rustle'); void p.offsetWidth; p.classList.add('rustle');
  }));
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
