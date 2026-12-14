// Settings → Background → Adjust spots: drag the clock, the laptop screen's corners, the lamp,
// the cat, the notebook and the mug onto the picture. Saved per picture (see js/spots.js).
import { getState } from './store.js';
import { modal, toast } from './ui.js';
import { bgURL } from './background.js';
import { ART } from './scene-art.js';
import { SCENE_SPOTS, currentSpots, ensureSpots, saveSpots, spotsFromDetection } from './spots.js';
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

  modal({
    title: 'Adjust spots',
    subtitle: 'Drag each marker onto your picture. The corner dots resize.',
    wide: true,
    className: 'spot-modal',
    body: `
      <div class="spot-fig" style="aspect-ratio:${sp.iw} / ${sp.ih}">
        <img src="${url}" alt="Your desk picture" draggable="false">
        <svg class="spot-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polygon class="spot-poly"/></svg>
        <div class="spot-layer"></div>
      </div>
      <div class="spot-legend">
        <span class="spot-key k-clock">Clock face</span>
        <span class="spot-key k-screen">Laptop screen (4 corners)</span>
        <span class="spot-key k-cat">Cat</span>
        ${BOXES.map(([k, l]) => `<label class="spot-key k-${k}"><input type="checkbox" data-use="${k}"> ${l}</label>`).join('')}
      </div>`,
    onOpen: (root) => {
      const fig = root.querySelector('.spot-fig');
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
        const t = e.target.closest('[data-h]');
        if (!t) return;
        e.preventDefault();
        const r = fig.getBoundingClientRect();
        drag = { k: t.dataset.k, h: t.dataset.h, r, x0: e.clientX, y0: e.clientY, start: clone(sp[t.dataset.k]) };
        layer.setPointerCapture(e.pointerId);
      });
      layer.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = (e.clientX - drag.x0) / drag.r.width, dy = (e.clientY - drag.y0) / drag.r.height;
        const s0 = drag.start;
        if (drag.k === 'screen') {
          const i = +drag.h;
          sp.screen[i] = [clamp(s0[i][0] + dx), clamp(s0[i][1] + dy)];
        } else if (drag.h === 'move') {
          const b = sp[drag.k];
          b.x = clamp(s0.x + dx, -0.2, 1 - 0.02);
          b.y = clamp(s0.y + dy, -0.2, 1 - 0.02);
        } else {
          const b = sp[drag.k];
          b.w = clamp(s0.w + dx, 0.02, 1);
          if (b.h != null) b.h = clamp(s0.h + dy, 0.02, 1);
        }
        paint();
      });
      const end = () => { drag = null; };
      layer.addEventListener('pointerup', end);
      layer.addEventListener('pointercancel', end);

      root.addEventListener('change', (e) => {
        const k = e.target.dataset.use;
        if (!k) return;
        sp[k] = e.target.checked ? clone(SCENE_SPOTS[k]) : null;
        paint();
      });
      root.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-spot]')?.dataset.spot;
        if (a === 'reset' && !custom) { sp = clone(SCENE_SPOTS); paint(); }
        if (a === 'reset' && custom) {
          const blob = await getBlob('bg:custom');
          if (!blob) return;
          sp = spotsFromDetection(await detectSpots(blob));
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
