// The app's own PDF viewer, where you can write, highlight and make room to write.
// Uses Mozilla's PDF.js (js/vendor/pdfjs, Apache 2.0), loaded only when a PDF is opened.
// Pages are drawn as you scroll to them, sharp on any screen.
//
// Writing: pen, highlighter (see-through, so the text stays readable), eraser (or the S Pen's side
// button), typed text, undo/redo. With a drawing tool on a touch screen, the pen draws and your finger
// scrolls (switchable). Room to write: more space below a page, a margin on the right of every page,
// or blank pages in between. All of it is kept per file in the stored files as ann:<file id> (so it
// goes in backups and live sync); coordinates are in page widths, so they fit any screen and zoom.
import { icon } from './icons.js';
import { esc, uid } from './util.js';
import { getBlob, putBlob, delBlob } from './db.js';
import { getState, update } from './store.js';

/** The browser's own viewer only for the desktop file (opened from disk, where PDF.js can't load). */
export const nativePdf = () => location.protocol === 'file:';

let lib;
async function pdfjs() {
  if (!lib) {
    lib = import(/* @vite-ignore */ new URL('./vendor/pdfjs/pdf.min.mjs', import.meta.url).href).then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    });
  }
  return lib;
}

const PEN = ['#1d1d1f', '#1f4fd1', '#d12f2f', '#178a3e', '#7a3fc2'];
const HL = ['#ffe14d', '#8ef08a', '#ff8fc7', '#8fd3ff', '#ffb35c'];
const SIZES = { pen: [0.0022, 0.0038, 0.0065], hl: [0.016, 0.024, 0.036], text: [0.02, 0.028, 0.04] };
const TOOLS = [['hand', 'hand', 'Read and scroll'], ['pen', 'pen', 'Pen'], ['hl', 'marker', 'Highlighter'], ['eraser', 'eraser', 'Eraser'], ['text', 'type', 'Type text']];
const PREFS = 'sunlit-quill-study:pdf-tools';
function loadPrefs() {
  const d = { tool: 'hand', color: { pen: PEN[0], hl: HL[0], text: PEN[1] }, size: { pen: 1, hl: 1, text: 1 }, finger: false };
  try { const p = JSON.parse(localStorage.getItem(PREFS) || '{}'); return { ...d, ...p, color: { ...d.color, ...p.color }, size: { ...d.size, ...p.size } }; } catch { return d; }
}
/* Your own colours: kept in the settings (so live sync brings them to your other devices).
 * Pen and typed text share one list ("ink"); the highlighter has its own. */
const listOf = (t) => (t === 'hl' ? 'hl' : 'ink');
const customColors = (t) => getState().settings.pdfColors?.[listOf(t)] || [];
function setCustomColors(t, list) {
  update((s) => { s.settings.pdfColors = { ink: [], hl: [], ...(s.settings.pdfColors || {}), [listOf(t)]: list }; }, { silent: true });
}
/* colours: '#f60', 'FF6600', '#ff6600' → '#ff6600' (or null) */
export function parseHex(t) {
  let x = String(t || '').trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(x)) x = x.split('').map((c) => c + c).join('');
  return /^[0-9a-f]{6}$/.test(x) ? `#${x}` : null;
}
function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
}
function hsvToHex(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
}
const coarse = () => matchMedia('(any-pointer: coarse)').matches;

/** Fill `host` with the PDF's pages and the writing tools. Returns a function that saves and frees it. */
export async function showPdf(host, blob, { id = '' } = {}) {
  const P = loadPrefs();
  const savePrefs = () => localStorage.setItem(PREFS, JSON.stringify(P));
  host.innerHTML = `<div class="pv-bar"><div class="pv-tools"></div><span class="pv-grow"></span>
      <button class="pv-btn" data-undo title="Undo (Ctrl+Z)" aria-label="Undo" disabled>${icon('undo')}</button>
      <button class="pv-btn" data-redo title="Redo (Ctrl+Y)" aria-label="Redo" disabled>${icon('redo')}</button>
      <span class="pv-sep"></span>
      <button class="pv-btn pv-roombtn" data-roommenu title="Make room to write" aria-haspopup="true">${icon('room')}<span class="pv-lbl">Room</span></button>
      <span class="pv-sep"></span>
      <button class="pv-btn" data-z="-" aria-label="Zoom out">−</button><span class="pv-zoom">Fit</span><button class="pv-btn" data-z="+" aria-label="Zoom in">+</button>
      <span class="pv-page small"></span></div>
    <div class="pv-opts"></div>
    <div class="pv-menu" hidden></div>
    <div class="pv-picker" hidden></div>
    <div class="pv-pages" tabindex="0"><p class="pv-loading muted">Opening the PDF…</p></div>`;
  const picker = host.querySelector('.pv-picker');
  const bar = host.querySelector('.pv-bar'), opts = host.querySelector('.pv-opts'), menu = host.querySelector('.pv-menu'), pagesEl = host.querySelector('.pv-pages');
  let doc;
  try {
    const m = await pdfjs();
    doc = await m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  } catch (e) {
    pagesEl.innerHTML = `<p class="pv-loading muted">This PDF couldn't be shown here (${esc(e.message || String(e))}). Use Download to open it in another app.</p>`;
    return () => {};
  }

  /* ---------- notes: load, save ---------- */
  const KEY = `ann:${id}`;
  let ann = { v: 1, order: null, right: 0, pages: {} }, had = false;
  try { const b = id && (await getBlob(KEY)); if (b) { ann = { ...ann, ...JSON.parse(await b.text()) }; had = true; } } catch { /* start fresh */ }
  const EMPTY = Object.freeze({ s: [], t: [], b: 0 });
  const peek = (k) => ann.pages[k] || EMPTY;
  const pg = (k) => (ann.pages[k] ||= { s: [], t: [], b: 0 });
  const isEmpty = () => !ann.order && !ann.right && !ann.left && Object.values(ann.pages).every((p) => !p.s?.length && !p.t?.length && !p.b);
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 800); };
  async function flush() {
    clearTimeout(saveT); saveT = 0;
    if (!id) return;
    try {
      if (isEmpty()) { if (had) { await delBlob(KEY); had = false; } }
      else { await putBlob(KEY, new Blob([JSON.stringify(ann)], { type: 'application/json' })); had = true; }
    } catch (e) { console.warn('Saving notes failed', e); }
  }

  /* ---------- undo / redo ---------- */
  const undos = [], redos = [];
  const snap = (k) => JSON.stringify(k === '*' ? ann : ann.pages[k] || null);
  function record(k, before) {
    const after = snap(k);
    if (after === before) return;
    undos.push({ k, before, after }); if (undos.length > 300) undos.shift();
    redos.length = 0; paintUndo(); save();
  }
  function restore(k, json) {
    const v = JSON.parse(json);
    if (k === '*') { ann = v; build(currentIndex()); }
    else { if (v) ann.pages[k] = v; else delete ann.pages[k]; layout(); }
    save();
  }
  const undo = () => { const u = undos.pop(); if (!u) return; redos.push(u); restore(u.k, u.before); paintUndo(); };
  const redo = () => { const u = redos.pop(); if (!u) return; undos.push(u); restore(u.k, u.after); paintUndo(); };
  const paintUndo = () => { bar.querySelector('[data-undo]').disabled = !undos.length; bar.querySelector('[data-redo]').disabled = !redos.length; };

  /* ---------- pages ---------- */
  const ratios = [];
  const v1 = (await doc.getPage(1)).getViewport({ scale: 1 });
  for (let n = 1; n <= doc.numPages; n++) ratios[n] = v1.height / v1.width;
  const items = () => ann.order || Array.from({ length: doc.numPages }, (_, i) => `p${i + 1}`);
  const ratioOf = (k) => (k[0] === 'p' ? ratios[+k.slice(1)] : peek(k).ratio || ratios[1]);
  let slots = [], zoom = 1, pageW = 600, padL = 0, closed = false, io;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 3);

  function build(goTo = 0) {
    io?.disconnect();
    pagesEl.innerHTML = '';
    slots = items().map((k, i) => {
      const el = document.createElement('div');
      el.className = `pv-page-slot${k[0] === 'b' ? ' pv-blank' : ''}`;
      el.dataset.i = i;
      el.innerHTML = '<div class="pv-pdf"></div><div class="pv-room-l"></div><div class="pv-room-r"></div><div class="pv-room-b"></div><canvas class="pv-hl"></canvas><canvas class="pv-ink"></canvas><div class="pv-texts"></div>';
      pagesEl.append(el);
      return { k, el, pdf: el.querySelector('.pv-pdf'), hl: el.querySelector('.pv-hl'), ink: el.querySelector('.pv-ink'), texts: el.querySelector('.pv-texts'), visible: false, pdfW: 0 };
    });
    layout();
    slots.forEach((s) => io.observe(s.el));
    if (goTo && slots[goTo]) pagesEl.scrollTop = slots[goTo].el.offsetTop - 8;
    paintPage();
  }
  function layout() {
    const W = Math.max(200, pagesEl.clientWidth - 16) * zoom;
    pageW = W / (1 + (ann.left || 0) + (ann.right || 0));
    padL = (ann.left || 0) * pageW; // writing is kept relative to the page's own left edge, so it stays put when margins change
    for (const s of slots) {
      const r = ratioOf(s.k), b = peek(s.k).b || 0;
      s.w = W; s.ph = pageW * r; s.h = s.ph * (1 + b);
      Object.assign(s.el.style, { width: `${s.w}px`, height: `${s.h}px` });
      Object.assign(s.pdf.style, { left: `${padL}px`, width: `${pageW}px`, height: `${s.ph}px` });
      const rl = s.el.querySelector('.pv-room-l'), rr = s.el.querySelector('.pv-room-r'), rb = s.el.querySelector('.pv-room-b');
      rl.hidden = !ann.left; Object.assign(rl.style, { width: `${padL}px`, height: `${s.ph}px` });
      rr.hidden = !ann.right; Object.assign(rr.style, { left: `${padL + pageW}px`, height: `${s.ph}px` });
      rb.hidden = !b; Object.assign(rb.style, { top: `${s.ph}px`, left: `${padL}px`, width: `${pageW}px` });
      if (s.visible) draw(s);
    }
    bar.querySelector('.pv-zoom').textContent = zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`;
  }
  async function draw(s) {
    paintInk(s);
    if (s.k[0] !== 'p' || s.pdfW === pageW || closed) return;
    const w = (s.pdfW = pageW);
    const page = await doc.getPage(+s.k.slice(1));
    const v = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: (w / v.width) * dpr() });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    s.task?.cancel?.();
    s.task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
    try { await s.task.promise; } catch { return; }
    if (s.pdfW !== w || closed) return;
    s.pdf.replaceChildren(c);
  }
  function freeSlot(s) { s.pdf.replaceChildren(); s.pdfW = 0; for (const c of [s.hl, s.ink]) { c.width = 0; c.height = 0; } s.texts.innerHTML = ''; }

  /* ---------- ink ---------- */
  function strokePath(ctx, st, sc) {
    const p = st.p;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = st.c; ctx.lineWidth = st.w * sc;
    ctx.beginPath(); ctx.moveTo(p[0] * sc, p[1] * sc);
    if (p.length <= 2) ctx.lineTo(p[0] * sc + 0.1, p[1] * sc + 0.1);
    for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i] * sc, p[i + 1] * sc, ((p[i] + p[i + 2]) / 2) * sc, ((p[i + 1] + p[i + 3]) / 2) * sc);
    if (p.length >= 4) ctx.lineTo(p[p.length - 2] * sc, p[p.length - 1] * sc);
    ctx.stroke();
  }
  function sizeCanvas(c, s) {
    const W = Math.round(s.w * dpr()), H = Math.round(s.h * dpr());
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.setTransform(1, 0, 0, 1, padL * dpr(), 0); return ctx;
  }
  function paintInk(s) {
    const page = peek(s.k), sc = pageW * dpr();
    const h = sizeCanvas(s.hl, s), k = sizeCanvas(s.ink, s);
    for (const st of page.s) strokePath(st.t === 'hl' ? h : k, st, sc);
    s.texts.innerHTML = (page.t || []).map((t, i) => `<div class="pv-text" data-ti="${i}" style="left:${padL + t.x * pageW}px;top:${t.y * pageW}px;font-size:${t.z * pageW}px;color:${esc(t.c)};max-width:${Math.max(40, s.w - padL - t.x * pageW)}px">${esc(t.text)}</div>`).join('');
  }

  /* ---------- toolbar ---------- */
  function paintTools() {
    const t = P.tool, cols = t === 'pen' || t === 'text' ? PEN : t === 'hl' ? HL : null;
    bar.querySelector('.pv-tools').innerHTML = TOOLS.map(([k, ic, label]) => `<button class="pv-btn pv-tool ${t === k ? 'on' : ''}" data-tool="${k}" title="${label}" aria-label="${label}" aria-pressed="${t === k}">${icon(ic)}</button>`).join('');
    // the second row never changes height, so the pages don't jump when you switch tools
    const mine = cols ? customColors(t) : [], cur = P.color[t];
    const isMine = mine.includes(cur) && !cols?.includes(cur);
    opts.innerHTML = (cols ? `${[...cols, ...mine.filter((c) => !cols.includes(c))].map((c) => `<button class="pv-color ${cur === c ? 'on' : ''}" data-color="${c}" style="--c:${c}" aria-label="Colour ${c}"></button>`).join('')}
        <button class="pv-color pv-add" data-addcolor title="Add your own colour (hex code or pick)" aria-label="Add your own colour">${icon('plus')}</button>
        ${isMine ? `<button class="pv-btn pv-rmcolor" data-rmcolor title="Remove this colour from the list" aria-label="Remove this colour">${icon('trash')}</button>` : ''}
        <span class="pv-sep"></span>${SIZES[t].map((_, i) => `<button class="pv-size ${P.size[t] === i ? 'on' : ''}" data-size="${i}" aria-label="Size ${i + 1}" title="${['Small', 'Medium', 'Large'][i]}"><i style="--d:${[4, 7, 11][i]}px"></i></button>`).join('')}`
      : `<span class="pv-hint">${t === 'hand' ? 'Pick the pen ✎ or the highlighter to write on the page. Room adds space to write.' : 'Rub over a line or a note to take it away. The S Pen’s side button erases too.'}</span>`)
      + (t !== 'hand' && coarse() ? `<span class="pv-grow"></span><button class="pv-btn pv-finger ${P.finger ? 'on' : ''}" data-finger title="${P.finger ? 'Your finger draws too. Tap so your finger scrolls and only the pen draws.' : 'Your finger scrolls and the pen draws. Tap to draw with your finger too.'}">${icon('hand')}<span class="pv-lbl">${P.finger ? 'Finger draws' : 'Finger scrolls'}</span></button>` : '');
    pagesEl.classList.toggle('pv-drawing', t !== 'hand');
    pagesEl.dataset.tool = t;
  }
  const sides = () => (ann.left && ann.right ? 'both' : ann.left ? 'left' : ann.right ? 'right' : 'none');
  const marginW = () => ann.left || ann.right || 0.5;
  function paintMenu() {
    const i = currentIndex(), s = slots[i], blank = s?.k[0] === 'b', b = s ? peek(s.k).b || 0 : 0;
    menu.innerHTML = `<p class="pv-menu-h">Page ${i + 1}${blank ? ' (blank page)' : ''}</p>
      <button data-room="below">${icon('plus')} More room below this page${b ? ` <small>(${b * 2} added)</small>` : ''}</button>
      <button data-room="blank">${icon('plus')} A blank page after this one</button>
      ${blank ? `<button data-room="delblank">${icon('trash')} Remove this blank page</button>` : b ? `<button data-room="trim">${icon('x')} Take away the room below this page</button>` : ''}
      <p class="pv-menu-h">Margins beside every page</p>
      <div class="pv-seg">${[['none', 'None'], ['left', 'Left'], ['right', 'Right'], ['both', 'Both']].map(([v, l]) => `<button data-sides="${v}" class="${sides() === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${sides() !== 'none' ? `<div class="pv-seg">${[[0.5, 'Narrow'], [1, 'Wide']].map(([v, l]) => `<button data-mwidth="${v}" class="${marginW() === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}`;
  }
  const onBar = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) { P.tool = b.dataset.tool; savePrefs(); paintTools(); }
    else if (b.dataset.color) { P.color[P.tool] = b.dataset.color; savePrefs(); paintTools(); }
    else if (b.dataset.size) { P.size[P.tool] = +b.dataset.size; savePrefs(); paintTools(); }
    else if (b.hasAttribute('data-addcolor')) { if (picker.hidden) openPicker(); else picker.hidden = true; }
    else if (b.hasAttribute('data-rmcolor')) {
      const t = P.tool; setCustomColors(t, customColors(t).filter((c) => c !== P.color[t]));
      P.color[t] = (t === 'hl' ? HL : PEN)[t === 'text' ? 1 : 0]; savePrefs(); paintTools();
    }
    else if (b.hasAttribute('data-finger')) { P.finger = !P.finger; savePrefs(); paintTools(); }
    else if (b.hasAttribute('data-undo')) undo();
    else if (b.hasAttribute('data-redo')) redo();
    else if (b.hasAttribute('data-roommenu')) { picker.hidden = true; menu.hidden = !menu.hidden; if (!menu.hidden) paintMenu(); }
    else if (b.dataset.z) {
      const at = pagesEl.scrollTop / Math.max(1, pagesEl.scrollHeight);
      zoom = Math.min(4, Math.max(1, +(zoom + (b.dataset.z === '+' ? 0.25 : -0.25)).toFixed(2)));
      layout(); pagesEl.scrollTop = at * pagesEl.scrollHeight;
    }
  };
  bar.addEventListener('click', onBar); opts.addEventListener('click', onBar);
  // a colour added with + joins the list (newest last, up to 10) and becomes the one in use
  function useColor(c) {
    const t = P.tool, preset = (t === 'hl' ? HL : PEN).includes(c);
    if (!preset) setCustomColors(t, [...customColors(t).filter((x) => x !== c), c].slice(-10));
    P.color[t] = c; savePrefs(); paintTools();
  }
  /* The colour picker: type a hex code, or pick on the colour square and the hue bar. */
  function openPicker() {
    menu.hidden = true;
    let [h, sv, v] = hexToHsv(P.color[P.tool] || '#ff6600');
    picker.innerHTML = `<p class="pv-menu-h">Your own colour</p>
      <div class="pp-sv"><i class="pp-knob"></i></div>
      <div class="pp-hue"><i class="pp-knob"></i></div>
      <div class="pp-row"><span class="pp-swatch"></span>
        <label class="pp-hex"><span>Hex</span><input type="text" value="" maxlength="7" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="#ff6600" aria-label="Hex colour code"></label></div>
      <p class="pp-err small" hidden>Type 6 characters, 0–9 and A–F, like #FF6600 (or 3, like #F60).</p>
      <div class="pp-actions"><button class="btn btn-sm btn-ghost" data-pp="cancel">Cancel</button><button class="btn btn-sm btn-primary" data-pp="add">Add colour</button></div>`;
    picker.hidden = false;
    const svEl = picker.querySelector('.pp-sv'), hueEl = picker.querySelector('.pp-hue'), hexIn = picker.querySelector('.pp-hex input'), err = picker.querySelector('.pp-err');
    const paint = (fromHex) => {
      const hex = hsvToHex(h, sv, v);
      svEl.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h}, 100%, 50%))`;
      Object.assign(svEl.querySelector('.pp-knob').style, { left: `${sv * 100}%`, top: `${(1 - v) * 100}%`, background: hex });
      Object.assign(hueEl.querySelector('.pp-knob').style, { left: `${(h / 360) * 100}%`, background: `hsl(${h}, 100%, 50%)` });
      picker.querySelector('.pp-swatch').style.background = hex;
      if (!fromHex) { hexIn.value = hex.toUpperCase(); err.hidden = true; }
    };
    const drag = (el, fn) => el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      const at = (ev) => { const r = el.getBoundingClientRect(); fn(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height))); paint(); };
      at(e);
      const mv = (ev) => at(ev), up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    drag(svEl, (x, y) => { sv = x; v = 1 - y; });
    drag(hueEl, (x) => { h = Math.min(359.9, x * 360); });
    hexIn.addEventListener('input', () => {
      const c = parseHex(hexIn.value);
      if (c) { [h, sv, v] = hexToHsv(c); paint(true); err.hidden = true; }
    });
    const add = () => {
      const c = parseHex(hexIn.value);
      if (!c) { err.hidden = false; hexIn.focus(); return; }
      picker.hidden = true; useColor(c);
    };
    hexIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); add(); }
      if (e.key === 'Escape') { e.stopPropagation(); picker.hidden = true; }
    });
    picker.onclick = (e) => { const b = e.target.closest('[data-pp]'); if (!b) return; if (b.dataset.pp === 'add') add(); else picker.hidden = true; };
    paint();
  }
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const i = currentIndex(), s = slots[i];
    if (b.dataset.sides || b.dataset.mwidth) {
      const before = snap('*'), sd = b.dataset.sides || sides(), w = b.dataset.mwidth ? +b.dataset.mwidth : marginW();
      ann.left = sd === 'left' || sd === 'both' ? w : 0;
      ann.right = sd === 'right' || sd === 'both' ? w : 0;
      record('*', before); layout();
    }
    else if (b.dataset.room === 'below') { const before = snap(s.k); pg(s.k).b = Math.min(4, (peek(s.k).b || 0) + 0.5); record(s.k, before); layout(); }
    else if (b.dataset.room === 'trim') { const before = snap(s.k); pg(s.k).b = 0; record(s.k, before); layout(); }
    else if (b.dataset.room === 'blank') {
      const before = snap('*'), k = `b${uid()}`;
      ann.order = [...items()]; ann.order.splice(i + 1, 0, k);
      ann.pages[k] = { s: [], t: [], b: 0, ratio: ratioOf(s.k) };
      record('*', before); build(i + 1);
    } else if (b.dataset.room === 'delblank') {
      const before = snap('*');
      ann.order = items().filter((k) => k !== s.k); delete ann.pages[s.k];
      if (ann.order.every((k, j) => k === `p${j + 1}`) && ann.order.length === doc.numPages) ann.order = null;
      record('*', before); build(Math.max(0, i - 1));
    }
    paintMenu();
  });

  /* ---------- pen, highlighter, eraser, text ---------- */
  let gesture = null, pan = null, penDown = false;
  const posIn = (e, s) => { const r = s.el.getBoundingClientRect(), L = ann.left || 0; return [Math.min(Math.max(-L, (e.clientX - r.left - padL) / pageW), s.w / pageW - L), Math.min(Math.max(0, (e.clientY - r.top) / pageW), s.h / pageW)]; };
  const penErases = (e) => e.pointerType === 'pen' && (e.button === 5 || e.button === 2 || (e.buttons & 32) || (e.buttons & 2));
  const round = (v) => Math.round(v * 1e4) / 1e4;
  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  function hits(st, x, y, r) {
    const p = st.p, rr = r + st.w / 2;
    if (p.length <= 2) return Math.hypot(p[0] - x, p[1] - y) <= rr;
    for (let i = 0; i < p.length - 2; i += 2) if (distSeg(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= rr) return true;
    return false;
  }
  function eraseAt(e) {
    const s = gesture.s, page = ann.pages[s.k]; if (!page) return;
    const [x, y] = posIn(e, s), r = 10 / pageW;
    const n = page.s.length; page.s = page.s.filter((st) => !hits(st, x, y, r));
    const tn = page.t.length;
    if (tn) { const gone = new Set([...s.texts.children].filter((d) => { const b = d.getBoundingClientRect(); return e.clientX >= b.left - 6 && e.clientX <= b.right + 6 && e.clientY >= b.top - 6 && e.clientY <= b.bottom + 6; }).map((d) => +d.dataset.ti)); if (gone.size) page.t = page.t.filter((_, i) => !gone.has(i)); }
    if (page.s.length !== n || page.t.length !== tn) paintInk(s);
  }
  function addPoint(e) {
    if (gesture.erase) return eraseAt(e);
    const [x, y] = posIn(e, gesture.s), st = gesture.stroke, p = st.p;
    const rx = round(x), ry = round(y);
    if (p.length && Math.hypot(rx - p[p.length - 2], ry - p[p.length - 1]) * pageW < 0.6) return;
    p.push(rx, ry);
    const ctx = (st.t === 'hl' ? gesture.s.hl : gesture.s.ink).getContext('2d'), sc = pageW * dpr();
    ctx.setTransform(1, 0, 0, 1, padL * dpr(), 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = st.c; ctx.lineWidth = st.w * sc;
    ctx.beginPath();
    const n = p.length;
    if (n >= 4) ctx.moveTo(p[n - 4] * sc, p[n - 3] * sc); else ctx.moveTo(rx * sc, ry * sc);
    ctx.lineTo(rx * sc + (n < 4 ? 0.1 : 0), ry * sc);
    ctx.stroke();
  }
  function editText(s, ti, x, y) {
    const page = peek(s.k), t = ti != null ? page.t[ti] : null;
    const z = t ? t.z : SIZES.text[P.size.text], c = t ? t.c : P.color.text;
    const ta = document.createElement('textarea');
    ta.className = 'pv-text-edit';
    ta.value = t ? t.text : '';
    Object.assign(ta.style, { left: `${padL + (t ? t.x : x) * pageW}px`, top: `${(t ? t.y : y) * pageW}px`, fontSize: `${z * pageW}px`, color: c, maxWidth: `${Math.max(80, s.w - padL - (t ? t.x : x) * pageW)}px` });
    if (ti != null) s.texts.querySelector(`[data-ti="${ti}"]`)?.classList.add('editing');
    s.el.append(ta);
    const grow = () => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight}px`; ta.style.width = 'auto'; ta.style.width = `${Math.min(ta.scrollWidth + 4, s.w - parseFloat(ta.style.left))}px`; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ta.blur(); } });
    ta.addEventListener('pointerdown', (e) => e.stopPropagation());
    ta.addEventListener('blur', () => {
      const v = ta.value.replace(/\s+$/, ''), before = snap(s.k);
      if (t) { if (v) pg(s.k).t[ti] = { ...t, text: v }; else pg(s.k).t.splice(ti, 1); }
      else if (v) pg(s.k).t.push({ x: round(x), y: round(y), text: v, c, z });
      ta.remove(); record(s.k, before); paintInk(s);
    }, { once: true });
    ta.focus(); grow();
  }
  pagesEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.pv-text-edit')) return;
    if (!menu.hidden) menu.hidden = true;
    if (!picker.hidden) picker.hidden = true;
    const tool = P.tool, erase = penErases(e);
    if (tool === 'hand' && !erase) return;
    if (e.pointerType === 'touch') {
      if (penDown) { e.preventDefault(); return; } // the hand resting while the pen writes
      if (!P.finger) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: 0, vy: 0, t: performance.now() }; pagesEl.setPointerCapture(e.pointerId); return; }
    }
    const slotEl = e.target.closest('.pv-page-slot'); if (!slotEl) return;
    e.preventDefault();
    if (e.pointerType === 'pen') penDown = true;
    const s = slots[+slotEl.dataset.i];
    if (tool === 'text' && !erase) {
      const td = e.target.closest('.pv-text');
      const [x, y] = posIn(e, s);
      return editText(s, td ? +td.dataset.ti : null, x, y);
    }
    pagesEl.setPointerCapture(e.pointerId);
    const isErase = erase || tool === 'eraser';
    gesture = { id: e.pointerId, s, erase: isErase, before: snap(s.k), stroke: isErase ? null : { t: tool, c: P.color[tool], w: SIZES[tool][P.size[tool]], p: [] } };
    addPoint(e);
  });
  pagesEl.addEventListener('pointermove', (e) => {
    if (pan && e.pointerId === pan.id) {
      const dx = e.clientX - pan.x, dy = e.clientY - pan.y, now = performance.now(), dt = Math.max(1, now - pan.t);
      pagesEl.scrollLeft -= dx; pagesEl.scrollTop -= dy;
      pan.vx = dx / dt; pan.vy = dy / dt; pan.x = e.clientX; pan.y = e.clientY; pan.t = now;
      return;
    }
    if (!gesture || e.pointerId !== gesture.id) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) addPoint(ev);
  });
  const end = (e) => {
    if (pan && e.pointerId === pan.id) { // a little glide after a flick, like normal scrolling
      let { vx, vy } = pan; const last = pan.t; pan = null;
      const glide = () => { if (Math.abs(vx) + Math.abs(vy) < 0.02 || closed) return; pagesEl.scrollLeft -= vx * 16; pagesEl.scrollTop -= vy * 16; vx *= 0.94; vy *= 0.94; requestAnimationFrame(glide); };
      if (performance.now() - last < 80) requestAnimationFrame(glide);
      return;
    }
    if (e.pointerType === 'pen') penDown = false;
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = gesture; gesture = null;
    if (g.stroke && g.stroke.p.length) pg(g.s.k).s.push(g.stroke);
    record(g.s.k, g.before);
    paintInk(g.s);
  };
  pagesEl.addEventListener('pointerup', end);
  pagesEl.addEventListener('pointercancel', end);
  pagesEl.addEventListener('contextmenu', (e) => { if (P.tool !== 'hand' || e.pointerType === 'pen') e.preventDefault(); });

  /* ---------- page number, keys, resizing ---------- */
  const label = bar.querySelector('.pv-page');
  function currentIndex() {
    const top = pagesEl.scrollTop + pagesEl.clientHeight / 3; let n = 0;
    for (let i = 0; i < slots.length; i++) { if (slots[i].el.offsetTop <= top) n = i; else break; }
    return n;
  }
  const paintPage = () => { label.textContent = `Page ${currentIndex() + 1} of ${slots.length}`; };
  io = new IntersectionObserver((ents) => {
    const cur = currentIndex();
    for (const e of ents) {
      const s = slots[+e.target.dataset.i]; if (!s) continue;
      s.visible = e.isIntersecting;
      if (s.visible) draw(s); else if (Math.abs(+e.target.dataset.i - cur) > 6) freeSlot(s);
    }
    paintPage();
  }, { root: pagesEl, rootMargin: '600px 0px' });
  pagesEl.addEventListener('scroll', paintPage, { passive: true });
  const onKey = (e) => {
    if (!host.isConnected || /TEXTAREA|INPUT/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  };
  addEventListener('keydown', onKey);
  let lastW = 0;
  const ro = new ResizeObserver(() => { const w = pagesEl.clientWidth; if (w && w !== lastW) { const i = currentIndex(); lastW = w; layout(); if (i) pagesEl.scrollTop = slots[i].el.offsetTop - 8; } });

  paintTools(); paintUndo();
  build();
  ro.observe(pagesEl);
  // pages of other sizes get their own shape once read
  (async () => {
    let changed = false;
    for (let n = 2; n <= doc.numPages && !closed; n++) { const v = (await doc.getPage(n)).getViewport({ scale: 1 }); const r = v.height / v.width; if (Math.abs(r - ratios[n]) > 0.01) { ratios[n] = r; changed = true; } }
    if (changed && !closed) layout();
  })();
  return () => {
    closed = true; io.disconnect(); ro.disconnect(); removeEventListener('keydown', onKey);
    document.activeElement?.classList?.contains('pv-text-edit') && document.activeElement.blur();
    flush(); doc.destroy();
  };
}
