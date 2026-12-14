// Finds the spots in a desk picture that the app brings to life:
//   clock  – a blank, round clock face (the Pomodoro timer is drawn on it)
//   screen – a blank laptop screen (the laptop view is warped onto its four corners)
//   lamp   – the lamp's warm glow (clicking it changes the light)
// It works on a small copy of the picture: neighbouring pixels of nearly the same colour are joined
// into flat regions, then the regions are scored by shape. Everything is in fractions of the picture
// (x and widths of its width, y and heights of its height). Results can be fixed by hand in
// Settings → Background → Adjust spots (js/spots.js).

const WORK = 420; // width of the working copy in pixels

/** Read the picture and guess where the clock, laptop screen and lamp are. */
export async function detectSpots(blob) {
  const bmp = await createImageBitmap(blob);
  const iw = bmp.width, ih = bmp.height;
  const w = Math.min(WORK, iw), h = Math.max(1, Math.round((ih * w) / iw));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.filter = 'blur(1px)'; // smooth out brush texture and JPEG noise
  cx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const px = cx.getImageData(0, 0, w, h).data;
  const regions = flatRegions(px, w, h);
  const clock = findClock(regions, w, h);
  const screen = findScreen(regions.filter((r) => r !== clock?.region), w, h);
  const lamp = findLamp(px, w, h, [clock?.region, screen?.region]);
  return {
    iw, ih,
    found: { clock: !!clock, screen: !!screen, lamp: !!lamp },
    clock: clock?.spot || null,
    screen: screen?.spot || null,
    lamp: lamp || null,
  };
}

/* Join 4-neighbours whose colours differ by less than T (union–find), and collect each region's stats. */
export function flatRegions(px, w, h, T = 9) {
  const n = w * h;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  // Outlines stop regions from leaking into each other through soft colour gradients.
  const edge = edges(px, w, h);
  const close = (a, b) => {
    a *= 4; b *= 4;
    return Math.abs(px[a] - px[b]) < T && Math.abs(px[a + 1] - px[b + 1]) < T && Math.abs(px[a + 2] - px[b + 2]) < T;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (edge[i]) continue;
      if (x + 1 < w && !edge[i + 1] && close(i, i + 1)) { const a = find(i), b = find(i + 1); if (a !== b) parent[a] = b; }
      if (y + 1 < h && !edge[i + w] && close(i, i + w)) { const a = find(i), b = find(i + w); if (a !== b) parent[a] = b; }
    }
  }
  const map = new Map();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, root = find(i);
      let r = map.get(root);
      if (!r) {
        r = { id: root, n: 0, r: 0, g: 0, b: 0, x0: x, x1: x, y0: y, y1: y, sx: 0, sy: 0, edge: 0,
          tl: [x, y, x + y], br: [x, y, x + y], tr: [x, y, x - y], bl: [x, y, x - y] };
        map.set(root, r);
      }
      r.n++; r.sx += x; r.sy += y;
      r.r += px[i * 4]; r.g += px[i * 4 + 1]; r.b += px[i * 4 + 2];
      if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x; if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) r.edge++;
      if (x + y < r.tl[2]) r.tl = [x, y, x + y];
      if (x + y > r.br[2]) r.br = [x, y, x + y];
      if (x - y > r.tr[2]) r.tr = [x, y, x - y];
      if (x - y < r.bl[2]) r.bl = [x, y, x - y];
    }
  }
  const min = n * 0.0015;
  const out = [];
  for (const r of map.values()) {
    if (r.n < min) continue;
    r.r /= r.n; r.g /= r.n; r.b /= r.n;
    r.lum = 0.299 * r.r + 0.587 * r.g + 0.114 * r.b;
    r.bw = r.x1 - r.x0 + 1; r.bh = r.y1 - r.y0 + 1;
    r.root = r.id;
    out.push(r);
  }
  out.labels = { find };
  return out;
}

/* Pixels on an outline: a strong colour change (Sobel on each channel). */
function edges(px, w, h, E = 70) {
  const out = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let m = 0;
      for (let c = 0; c < 3; c++) {
        const p = (dx, dy) => px[((y + dy) * w + x + dx) * 4 + c];
        const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
        const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
        m = Math.max(m, Math.abs(gx) + Math.abs(gy));
      }
      if (m > E) out[y * w + x] = 1;
    }
  }
  return out;
}

/* A blank clock face: a round region with a light, even colour that doesn't touch the picture's edge. */
function findClock(regions, w, h) {
  let best = null;
  for (const r of regions) {
    if (r.edge || r.n > w * h * 0.08) continue;
    const aspect = r.bw / r.bh;
    if (aspect < 0.72 || aspect > 1.4) continue;
    const fill = r.n / (r.bw * r.bh); // a disc fills π/4 ≈ 0.785 of its box
    if (fill < 0.62 || fill > 0.9) continue;
    if (r.lum < 120) continue;
    const round = 1 - Math.abs(fill - 0.785) * 3 - Math.abs(1 - aspect) * 0.8;
    const score = round * Math.sqrt(r.n) * (0.6 + r.lum / 640);
    if (round > 0.35 && (!best || score > best.score)) best = { score, region: r };
  }
  if (!best) return null;
  const r = best.region;
  // the dial's centre and size (a bit less than the box, so the timer ring sits inside the rim)
  const d = Math.max(r.bw, r.bh);
  const cx = (r.x0 + r.x1 + 1) / 2, cy = (r.y0 + r.y1 + 1) / 2;
  const size = d * 1.06; // outlines are left out of the region, so it is a little smaller than the dial
  return { region: r, spot: { x: (cx - size / 2) / w, y: (cy - size / 2) / h, w: size / w } };
}

/* A blank screen: a large, even, four-cornered region, wider than tall. */
function findScreen(regions, w, h) {
  let best = null;
  for (const r of regions) {
    if (r.n < w * h * 0.012 || r.n > w * h * 0.4) continue;
    if (r.edge > (r.bw + r.bh) * 0.15) continue;
    const q = [r.tl, r.tr, r.br, r.bl];
    const area = Math.abs(q.reduce((s, p, i) => { const o = q[(i + 1) % 4]; return s + p[0] * o[1] - o[0] * p[1]; }, 0)) / 2;
    if (!area) continue;
    const fill = r.n / area;
    if (fill < 0.8 || fill > 1.12) continue;
    const top = Math.hypot(r.tr[0] - r.tl[0], r.tr[1] - r.tl[1]), bottom = Math.hypot(r.br[0] - r.bl[0], r.br[1] - r.bl[1]);
    const left = Math.hypot(r.bl[0] - r.tl[0], r.bl[1] - r.tl[1]), right = Math.hypot(r.br[0] - r.tr[0], r.br[1] - r.tr[1]);
    const ratio = (top + bottom) / (left + right || 1);
    if (ratio < 0.9 || ratio > 2.8) continue;
    const score = r.n * fill ** 4 * (r.lum > 150 ? 1.3 : 1) * (1 - Math.abs(ratio - 1.55) * 0.25);
    if (!best || score > best.score) best = { score, region: r };
  }
  if (!best) return null;
  const r = best.region;
  // corners sit a pixel inside the region; push them out half a pixel each way
  // the region stops a pixel or two inside the screen's edge; push each corner out from the middle
  const mx = r.sx / r.n, my = r.sy / r.n;
  const c = [r.tl, r.tr, r.br, r.bl].map(([x, y]) => {
    const dx = x + 0.5 - mx, dy = y + 0.5 - my, d = Math.hypot(dx, dy) || 1;
    return [x + 0.5 + (dx / d) * 2, y + 0.5 + (dy / d) * 2];
  });
  return { region: r, spot: c.map(([x, y]) => [clamp(x / w), clamp(y / h)]) };
}

/* The lamp: light pouring out under a shade is much brighter than what is just above it (the shade).
   Look for the strongest bright-under-dark step, favouring the sides of the picture where lamps usually
   stand, and ignoring the clock face and the screen (their top rims give the same step). */
function findLamp(px, w, h, skip) {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  const L = boxBlur(lum, w, h, 3);
  const k = Math.max(3, Math.round(h * 0.05));
  const pad = Math.round(w * 0.02);
  const masked = skip.filter(Boolean);
  let best = 0, bx = -1, by = -1;
  for (let y = Math.max(k, Math.round(h * 0.08)); y < h * 0.85; y++) {
    for (let x = 0; x < w; x++) {
      const v = L[y * w + x];
      if (v < 175) continue;
      const score = (v - L[(y - k) * w + x]) * (v - 170) * (1 + 1.2 * Math.abs(x / w - 0.5));
      if (score <= best) continue;
      if (masked.some((r) => x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - k - pad && y <= r.y1 + pad)) continue;
      best = score; bx = x; by = y;
    }
  }
  if (bx < 0 || best < 1500) return null;
  // the clickable area covers the shade, the light and the stand
  const lw = 0.2, lh = 0.5;
  const x = clamp(bx / w - lw / 2, 0, 1 - lw), y = clamp(by / h - lh * 0.3, 0, 1 - lh);
  return { x, y, w: lw, h: lh, gx: bx / w, gy: by / h };
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s / (2 * r + 1);
      s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / (2 * r + 1);
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
