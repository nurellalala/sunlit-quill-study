// Settings → Background → Adjust spots: drag the clock, the laptop screen's corners, the lamp,
// the cat, the notebook and the mug onto the picture. Saved per picture (see js/spots.js).
import { getState } from './store.js';
import { modal, toast } from './ui.js';
import { bgURL } from './background.js';
import { ART } from './scene-art.js';
import { SCENE_SPOTS, currentSpots, ensureSpots, saveSpots, spotsFromDetection, defaultNaps } from './spots.js';
import { detectSpots } from './detect.js';
import { getBlob } from './db.js';

const BOXES = [
  ['lamp', 'Lamp', 'Click it to change the light'],
  ['notebook', 'Notebook', 'Click it for quick notes'],
  ['mug', 'Mug', 'Steam rises from it'],
];
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export async function openSpotEditor() {
  const st = getState().settings;
  if (st.customBg && !currentSpots(st)) await ensureSpots();
  let sp = clone(currentSpots() || SCENE_SPOTS);
  const url = await bgURL();
  const custom = !!st.customBg;
  const withNaps = (s) => { if (!Array.isArray(s.naps)) s.naps = defaultNaps(s, custom); return s; };
  withNaps(sp);
  // a marker's spot: 'nap:2' is the third extra napping spot
  const get = (k) => (k.startsWith('nap:') ? sp.naps[+k.slice(4)] : sp[k]);

  modal({
    title: 'Adjust spots',
    subtitle: 'Drag each marker onto your picture. The corner dots resize. The faded cats are the other places the cat naps when you click it.',
    wide: true,
    className: 'spot-modal',
    body: `
      <div class="spot-zoom" role="group" aria-label="Zoom">
        <button type="button" class="btn btn-sm" data-z="out" aria-label="Zoom out" title="Zoom out">−</button>
        <span class="z-val" aria-live="polite">100%</span>
        <button type="button" class="btn btn-sm" data-z="in" aria-label="Zoom in" title="Zoom in">+</button>
        <button type="button" class="btn btn-sm" data-z="fit" title="See the whole picture">Fit</button>
        <small class="muted">Ctrl + scroll (or pinch) to zoom · drag an empty part of the picture to move around</small>
      </div>
      <div class="spot-view">
      <div class="spot-fig" style="aspect-ratio:${sp.iw} / ${sp.ih}">
        <img src="${url}" alt="Your desk picture" draggable="false">
        <svg class="spot-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polygon class="spot-poly"/></svg>
        <div class="spot-layer"></div>
      </div>
      </div>
      <div class="spot-legend">
        <span class="spot-key k-clock">Clock face</span>
        <span class="spot-key k-screen">Laptop screen (4 corners)</span>
        <span class="spot-key k-cat">Cat (home)</span>
        <button type="button" class="spot-key k-nap spot-add" data-spot="addNap">+ Add a nap spot</button>
        ${BOXES.map(([k, l]) => `<label class="spot-key k-${k}"><input type="checkbox" data-use="${k}"> ${l}</label>`).join('')}
      </div>`,
    onOpen: (root) => {
      const fig = root.querySelector('.spot-fig');
      const view = root.querySelector('.spot-view');

      // zoom: the picture grows inside its frame; the point under the cursor (or the middle) stays put
      let zoom = 1;
      const setZoom = (z, cx = view.clientWidth / 2, cy = view.clientHeight / 2) => {
        z = Math.round(clamp(z, 1, 5) * 100) / 100;
        if (z === zoom) return;
        const fx = (view.scrollLeft + cx) / fig.offsetWidth, fy = (view.scrollTop + cy) / fig.offsetHeight;
        zoom = z;
        fig.style.width = `${z * 100}%`;
        view.scrollLeft = fx * fig.offsetWidth - cx;
        view.scrollTop = fy * fig.offsetHeight - cy;
        root.querySelector('.z-val').textContent = `${Math.round(z * 100)}%`;
        root.querySelector('[data-z="out"]').disabled = z <= 1;
        root.querySelector('[data-z="in"]').disabled = z >= 5;
        view.classList.toggle('zoomed', z > 1);
      };
      root.querySelector('[data-z="out"]').disabled = true;
      root.querySelector('.spot-zoom').addEventListener('click', (e) => {
        const z = e.target.closest('[data-z]')?.dataset.z;
        if (z === 'in') setZoom(zoom * 1.5);
        if (z === 'out') setZoom(zoom / 1.5);
        if (z === 'fit') setZoom(1);
      });
      view.addEventListener('wheel', (e) => {
        if (!e.ctrlKey && !e.metaKey) return; // a plain scroll moves around; Ctrl + scroll (and trackpad pinch) zooms
        e.preventDefault();
        const r = view.getBoundingClientRect();
        setZoom(zoom * Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top);
      }, { passive: false });
      // two fingers on a touch screen: pinch to zoom
      const touches = new Map();
      let pinch = null;
      const layer = root.querySelector('.spot-layer');
      const poly = root.querySelector('.spot-poly');
      const ratio = () => sp.iw / sp.ih; // picture width / height

      const paint = () => {
        const c = sp.clock, cat = sp.cat;
        let html = `<div class="spot k-clock round" data-k="clock" data-h="move" style="left:${c.x * 100}%;top:${c.y * 100}%;width:${c.w * 100}%;height:${c.w * ratio() * 100}%"><span>Clock</span><i data-k="clock" data-h="size"></i></div>`;
        for (const [k, l] of BOXES) {
          const b = sp[k];
          if (!b) continue;
          html += `<div class="spot k-${k}" data-k="${k}" data-h="move" style="left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%"><span>${l}</span><i data-k="${k}" data-h="size"></i></div>`;
        }
        html += sp.naps.map((n, i) => `<div class="spot k-nap img nap" data-k="nap:${i}" data-h="move" style="left:${n.x * 100}%;top:${n.y * 100}%;width:${n.w * 100}%" title="Nap spot ${i + 1}"><img src="${ART.catSleep}" alt="" draggable="false"><em>${i + 2}</em><button type="button" class="nap-x" data-spot="delNap" data-i="${i}" aria-label="Remove nap spot ${i + 1}">×</button><i data-k="nap:${i}" data-h="size"></i></div>`).join('');
        html += `<div class="spot k-cat img" data-k="cat" data-h="move" style="left:${cat.x * 100}%;top:${cat.y * 100}%;width:${cat.w * 100}%"><img src="${ART.catSleep}" alt="" draggable="false"><i data-k="cat" data-h="size"></i></div>`;
        html += sp.screen.map(([x, y], i) => `<b class="corner" data-k="screen" data-h="${i}" style="left:${x * 100}%;top:${y * 100}%" title="Screen corner"></b>`).join('');
        layer.innerHTML = html;
        poly.setAttribute('points', sp.screen.map(([x, y]) => `${x * 1000},${y * 1000}`).join(' '));
        root.querySelectorAll('[data-use]').forEach((cb) => (cb.checked = !!sp[cb.dataset.use]));
      };
      paint();

      // dragging
      let drag = null;
      layer.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.nap-x')) return;
        if (e.pointerType === 'touch') {
          touches.set(e.pointerId, [e.clientX, e.clientY]);
          if (touches.size === 2) {
            const [a, b] = [...touches.values()];
            const r = view.getBoundingClientRect();
            pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom, cx: (a[0] + b[0]) / 2 - r.left, cy: (a[1] + b[1]) / 2 - r.top };
            drag = null;
            return;
          }
        }
        const t = e.target.closest('[data-h]');
        if (!t) {
          // an empty part of the picture: drag to move around when zoomed in
          if (zoom > 1) { drag = { pan: true, x0: e.clientX, y0: e.clientY, sl: view.scrollLeft, st: view.scrollTop }; layer.setPointerCapture(e.pointerId); }
          return;
        }
        e.preventDefault();
        const r = fig.getBoundingClientRect();
        drag = { k: t.dataset.k, h: t.dataset.h, r, x0: e.clientX, y0: e.clientY, start: clone(get(t.dataset.k)) };
        layer.setPointerCapture(e.pointerId);
      });
      layer.addEventListener('pointermove', (e) => {
        if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
        if (pinch && touches.size === 2) {
          const [a, b] = [...touches.values()];
          setZoom(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, pinch.cx, pinch.cy);
          return;
        }
        if (!drag) return;
        if (drag.pan) {
          view.scrollLeft = drag.sl - (e.clientX - drag.x0);
          view.scrollTop = drag.st - (e.clientY - drag.y0);
          return;
        }
        const dx = (e.clientX - drag.x0) / drag.r.width, dy = (e.clientY - drag.y0) / drag.r.height;
        const s0 = drag.start;
        if (drag.k === 'screen') {
          const i = +drag.h;
          sp.screen[i] = [clamp(s0[i][0] + dx), clamp(s0[i][1] + dy)];
        } else if (drag.h === 'move') {
          const b = get(drag.k);
          b.x = clamp(s0.x + dx, -0.2, 1 - 0.02);
          b.y = clamp(s0.y + dy, -0.2, 1 - 0.02);
        } else {
          const b = get(drag.k);
          b.w = clamp(s0.w + dx, 0.02, 1);
          if (b.h != null) b.h = clamp(s0.h + dy, 0.02, 1);
        }
        paint();
      });
      const end = (e) => { drag = null; touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
      layer.addEventListener('pointerup', end);
      layer.addEventListener('pointercancel', end);

      root.addEventListener('change', (e) => {
        const k = e.target.dataset.use;
        if (!k) return;
        sp[k] = e.target.checked ? clone(SCENE_SPOTS[k]) : null;
        paint();
      });
      root.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-spot]');
        const a = btn?.dataset.spot;
        if (a === 'addNap') {
          // a new spot the size of the home spot, at the emptiest place along the desk
          const w = sp.cat?.w || 0.14, y = clamp(sp.cat?.y ?? 0.7, 0, 0.95);
          const all = [sp.cat, ...sp.naps].filter(Boolean);
          let best = null, far = -1;
          for (let x = 0.02; x <= 0.98 - w; x += 0.02) {
            const d = Math.min(...all.map((o) => Math.hypot(o.x - x, (o.y - y) * 0.56)), 9);
            if (d > far) { far = d; best = x; }
          }
          sp.naps.push({ x: best ?? 0.4, y, w });
          paint();
        }
        if (a === 'delNap') { sp.naps.splice(+btn.dataset.i, 1); paint(); }
        if (a === 'reset' && !custom) { sp = withNaps(clone(SCENE_SPOTS)); paint(); }
        if (a === 'reset' && custom) {
          const blob = await getBlob('bg:custom');
          if (!blob) return;
          sp = withNaps(spotsFromDetection(await detectSpots(blob)));
          paint();
          toast('Scanned the picture again.', { kind: 'success', timeout: 2500 });
        }
      });
      // one more footer button, before Cancel (handled by the click listener above)
      root.querySelector('.modal-foot')?.insertAdjacentHTML('afterbegin', `<button class="btn btn-ghost spot-reset" data-spot="reset">${custom ? 'Find them again' : 'Reset to the painted spots'}</button>`);
    },
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      { label: 'Save spots', kind: 'primary', onClick: () => {
        sp.found = { clock: true, screen: true, lamp: !!sp.lamp };
        saveSpots(sp);
        toast('Spots saved.', { kind: 'success', timeout: 2500 });
      } },
    ],
  });
}
