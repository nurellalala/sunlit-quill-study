// Automatic theme: reads the main colours of the background picture and recolours
// the menus, panels, buttons and highlights to match (a green picture → a green theme).
//
// A theme is stored as { h, s, h2, s2 } — the dominant hue/saturation and a second accent.
// applyTheme(null) restores the default walnut & brass look from css/base.css.

const VARS = [
  '--walnut-950', '--walnut-900', '--walnut-800', '--walnut-700',
  '--walnut-900-rgb', '--walnut-800-rgb', '--walnut-700-rgb',
  '--brass', '--brass-2', '--brass-deep', '--brass-shade', '--brass-glow', '--brass-ink', '--brass-rgb', '--brass-deep-rgb',
  '--emerald', '--emerald-deep', '--emerald-lite', '--verdigris', '--mint', '--emerald-rgb', '--verdigris-rgb', '--mint-rgb',
  '--parchment', '--parchment-2', '--parchment-3',
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((x) => Math.round(x * 255));
}

const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** Analyse an image Blob and return a theme, or null for a black-and-white picture. */
export async function themeFromImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const W = 96, H = 54;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0, W, H);
    const data = c.getImageData(0, 0, W, H).data;

    // Hue histogram (10° bins) weighted by colourfulness; the top 65% (visible above the desk) counts double.
    const bins = new Array(36).fill(0);
    const hx = new Array(36).fill(0), hy = new Array(36).fill(0), sat = new Array(36).fill(0);
    let total = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        if (l < 0.07 || l > 0.96 || s < 0.12) continue;
        const w = s * (1 - Math.abs(l - 0.5) * 1.3) * (y < H * 0.65 ? 2 : 1);
        if (w <= 0) continue;
        const b = Math.floor(h / 10) % 36;
        bins[b] += w;
        hx[b] += Math.cos((h * Math.PI) / 180) * w;
        hy[b] += Math.sin((h * Math.PI) / 180) * w;
        sat[b] += s * w;
        total += w;
      }
    }
    if (total < W * H * 0.02) return null; // almost no colour → keep the default theme

    const smooth = bins.map((v, i) => v + 0.6 * (bins[(i + 35) % 36] + bins[(i + 1) % 36]));
    const pick = (exclude) => {
      let best = -1;
      smooth.forEach((v, i) => {
        if (exclude != null && hueDist(i * 10 + 5, exclude) < 45) return;
        if (best < 0 || v > smooth[best]) best = i;
      });
      return best;
    };
    const mean = (b) => {
      let X = 0, Y = 0, S = 0, Wt = 0;
      for (const j of [(b + 35) % 36, b, (b + 1) % 36]) { X += hx[j]; Y += hy[j]; S += sat[j]; Wt += bins[j]; }
      return { h: Math.round(((Math.atan2(Y, X) * 180) / Math.PI + 360) % 360), s: Math.round((S / (Wt || 1)) * 100) };
    };
    const b1 = pick(null);
    const main = mean(b1);
    const b2 = pick(main.h);
    const second = b2 >= 0 && smooth[b2] > smooth[b1] * 0.18 ? mean(b2) : null;
    return { h: main.h, s: main.s, h2: second ? second.h : (main.h + 30) % 360, s2: second ? second.s : main.s };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Turn { h, s, h2, s2 } into the full set of CSS variables. */
export function themeVars(t) {
  const S = clamp(t.s, 32, 72);
  const S2 = clamp(t.s2, 30, 65);
  const dark = clamp(S * 0.45, 14, 32);
  const hsl = (h, s, l) => `hsl(${h} ${Math.round(s)}% ${l}%)`;
  const rgb = (h, s, l) => hslToRgb(h, s, l).join(', ');
  return {
    '--walnut-950': hsl(t.h, dark, 5),
    '--walnut-900': hsl(t.h, dark, 8),
    '--walnut-800': hsl(t.h, dark, 11),
    '--walnut-700': hsl(t.h, dark, 18),
    '--walnut-900-rgb': rgb(t.h, dark, 8),
    '--walnut-800-rgb': rgb(t.h, dark, 11),
    '--walnut-700-rgb': rgb(t.h, dark, 18),
    '--brass': hsl(t.h, S, 62),
    '--brass-2': hsl(t.h, S, 76),
    '--brass-deep': hsl(t.h, S * 0.8, 36),
    '--brass-shade': hsl(t.h, S, 50),
    '--brass-glow': hsl(t.h, S, 84),
    '--brass-ink': hsl(t.h, S * 0.8, 26),
    '--brass-rgb': rgb(t.h, S, 62),
    '--brass-deep-rgb': rgb(t.h, S * 0.8, 36),
    '--emerald': hsl(t.h2, S2, 34),
    '--emerald-deep': hsl(t.h2, S2, 24),
    '--emerald-lite': hsl(t.h2, S2, 44),
    '--verdigris': hsl(t.h2, S2, 56),
    '--mint': hsl(t.h2, S2, 78),
    '--emerald-rgb': rgb(t.h2, S2, 34),
    '--verdigris-rgb': rgb(t.h2, S2, 56),
    '--mint-rgb': rgb(t.h2, S2, 78),
    '--parchment': hsl(t.h, 45, 96),
    '--parchment-2': hsl(t.h, 38, 90),
    '--parchment-3': hsl(t.h, 30, 82),
  };
}

export function applyTheme(t) {
  const root = document.documentElement.style;
  if (!t) VARS.forEach((v) => root.removeProperty(v));
  else Object.entries(themeVars(t)).forEach(([k, v]) => root.setProperty(k, v));
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t ? themeVars(t)['--walnut-800'] : '#231712');
}

/** Small swatch strip for the Settings preview. */
export function swatches(t) {
  const v = t ? themeVars(t) : { '--walnut-800': '#231712', '--brass': '#c9a25e', '--emerald': '#2f7d5e', '--mint': '#9be0c3', '--parchment': '#f6f0e4' };
  return ['--walnut-800', '--brass', '--emerald', '--mint', '--parchment'].map((k) => `<i style="background:${v[k]}"></i>`).join('');
}
