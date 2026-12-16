// Automatic theme: reads the main colours of the background picture and recolours
// the menus, panels, buttons and highlights to match (a green picture → a green theme).
//
// A theme is stored as { v: 2, h, s, h2, s2, h3, s3, palette } — the main hue, two more accents and
// up to five colours picked from the picture. The colour strength (soft / rich / vivid, in Settings)
// decides how strongly the app is tinted. applyTheme(null) restores the default walnut & brass look.

const VARS = [
  '--walnut-950', '--walnut-900', '--walnut-800', '--walnut-700',
  '--walnut-900-rgb', '--walnut-800-rgb', '--walnut-700-rgb',
  '--brass', '--brass-2', '--brass-deep', '--brass-shade', '--brass-glow', '--brass-ink', '--brass-rgb', '--brass-deep-rgb',
  '--emerald', '--emerald-deep', '--emerald-lite', '--verdigris', '--mint', '--emerald-rgb', '--verdigris-rgb', '--mint-rgb',
  '--parchment', '--parchment-2', '--parchment-3', '--ink', '--ink-soft', '--mahogany', '--on-brass', '--accent-text',
];
export const THEME_V = 2;
const STRENGTH = { soft: 0.85, rich: 1.2, vivid: 1.55 };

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
    const hx = new Array(36).fill(0), hy = new Array(36).fill(0), sat = new Array(36).fill(0), lig = new Array(36).fill(0);
    let total = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        if (l < 0.07 || l > 0.96 || s < 0.1) continue;
        const w = s * (1 - Math.abs(l - 0.5) * 1.3) * (y < H * 0.65 ? 2 : 1);
        if (w <= 0) continue;
        const b = Math.floor(h / 10) % 36;
        bins[b] += w;
        hx[b] += Math.cos((h * Math.PI) / 180) * w;
        hy[b] += Math.sin((h * Math.PI) / 180) * w;
        sat[b] += s * w;
        lig[b] += l * w;
        total += w;
      }
    }
    if (total < W * H * 0.02) return null; // almost no colour → keep the default theme

    const smooth = bins.map((v, i) => v + 0.6 * (bins[(i + 35) % 36] + bins[(i + 1) % 36]));
    const mean = (b) => {
      let X = 0, Y = 0, S = 0, L = 0, Wt = 0;
      for (const j of [(b + 35) % 36, b, (b + 1) % 36]) { X += hx[j]; Y += hy[j]; S += sat[j]; L += lig[j]; Wt += bins[j]; }
      return { h: Math.round(((Math.atan2(Y, X) * 180) / Math.PI + 360) % 360), s: Math.round((S / (Wt || 1)) * 100), l: Math.round((L / (Wt || 1)) * 100), w: smooth[b] };
    };
    // the strongest hues, each at least 40° from the ones already picked
    const palette = [];
    const order = smooth.map((v, i) => i).sort((a, b) => smooth[b] - smooth[a]);
    for (const b of order) {
      if (palette.length >= 5 || smooth[b] < smooth[order[0]] * 0.035) break;
      const c = mean(b);
      if (palette.some((p) => hueDist(p.h, c.h) < 35)) continue;
      palette.push(c);
    }
    const [main, second, third] = palette;
    const near = (d) => ({ h: (main.h + d) % 360, s: main.s });
    const a2 = second || near(30), a3 = third || near(330);
    return { v: THEME_V, h: main.h, s: main.s, h2: a2.h, s2: a2.s, h3: a3.h, s3: a3.s, palette: palette.map(({ h, s, l }) => ({ h, s, l })) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Turn a theme into the full set of CSS variables. */
export function themeVars(t, strength = 'rich', mode = 'dark') {
  const k = STRENGTH[strength] || STRENGTH.rich;
  const S = clamp(t.s * k, 38, 92);
  const S2 = clamp(t.s2 * k, 36, 88);
  const S3 = clamp((t.s3 ?? t.s) * k, 34, 80);
  const h3 = t.h3 ?? (t.h + 330) % 360;
  const dark = clamp(S * 0.5 * k, 16, 48); // how strongly the dark glass panels take the colour
  const paper = clamp(30 + S * 0.35 * k, 35, 75); // and the light cards
  const hsl = (h, s, l) => `hsl(${h} ${Math.round(s)}% ${l}%)`;
  const rgb = (h, s, l) => hslToRgb(h, s, l).join(', ');
  return {
    '--walnut-950': hsl(t.h, dark, 5),
    '--walnut-900': hsl(t.h, dark, 8),
    '--walnut-800': hsl(t.h, dark, 12),
    '--walnut-700': hsl(t.h, dark, 20),
    '--walnut-900-rgb': rgb(t.h, dark, 8),
    '--walnut-800-rgb': rgb(t.h, dark, 12),
    '--walnut-700-rgb': rgb(t.h, dark, 20),
    '--brass': hsl(t.h, S, 62),
    '--brass-2': hsl(t.h, S, 76),
    '--brass-deep': hsl(t.h, S * 0.85, 36),
    '--brass-shade': hsl(t.h, S, 50),
    '--brass-glow': hsl(t.h, S, 84),
    '--brass-ink': hsl(t.h, S * 0.85, 26),
    '--brass-rgb': rgb(t.h, S, 62),
    '--brass-deep-rgb': rgb(t.h, S * 0.85, 36),
    '--emerald': hsl(t.h2, S2, 36),
    '--emerald-deep': hsl(t.h2, S2, 24),
    '--emerald-lite': hsl(t.h2, S2, 46),
    '--verdigris': hsl(t.h2, S2, 58),
    '--mint': hsl(t.h2, S2, 78),
    '--emerald-rgb': rgb(t.h2, S2, 36),
    '--verdigris-rgb': rgb(t.h2, S2, 58),
    '--mint-rgb': rgb(t.h2, S2, 78),
    '--mahogany': hsl(h3, S3, 34),
    '--parchment': hsl(t.h, paper, 96),
    '--parchment-2': hsl(t.h, paper * 0.9, 90),
    '--parchment-3': hsl(t.h, paper * 0.8, 82),
    '--ink': hsl(t.h, clamp(dark, 20, 40), 14),
    '--ink-soft': hsl(t.h, clamp(dark * 0.8, 14, 30), 34),
    ...(mode === 'light' ? {
      // light paper panels tinted with the picture's colour, ink text
      '--walnut-950': hsl(t.h, paper * 0.7, 90),
      '--walnut-900': hsl(t.h, paper * 0.7, 94),
      '--walnut-800': hsl(t.h, paper * 0.75, 96),
      '--walnut-700': hsl(t.h, paper * 0.8, 89),
      '--walnut-900-rgb': rgb(t.h, paper * 0.7, 94),
      '--walnut-800-rgb': rgb(t.h, paper * 0.75, 96),
      '--walnut-700-rgb': rgb(t.h, paper * 0.8, 89),
    } : {}),
  };
}

/** '#rrggbb' → { h, s, l } (0–360, 0–100, 0–100). */
export function hexToHsl(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const [h, s, l] = rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}
export function hslToHex(h, s, l) {
  return '#' + hslToRgb(h, s, l).map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** The button & highlight colours (the "brass" family) from one chosen colour, kept as light
 *  or dark as it was picked; text on the buttons turns white when the colour is dark. */
export function buttonVars(hex, mode = 'dark') {
  const { h, s, l } = hexToHsl(hex);
  const S = s < 8 ? s : clamp(s, 25, 95); // greys stay grey
  const L = clamp(l, 18, 82);
  const hsl = (x, k = 1) => `hsl(${h} ${Math.round(S * k)}% ${Math.round(clamp(x, 6, 96))}%)`;
  const rgb = (x, k = 1) => hslToRgb(h, S * k, clamp(x, 6, 96)).join(', ');
  return {
    '--brass': hsl(L), '--brass-2': hsl(L + 12), '--brass-shade': hsl(L - 10), '--brass-deep': hsl(L - 22, 0.85),
    '--brass-glow': hsl(Math.max(L + 24, 80)), '--brass-ink': hsl(Math.min(L - 8, 30), 0.85),
    '--brass-rgb': rgb(L), '--brass-deep-rgb': rgb(L - 22, 0.85),
    '--on-brass': L < 55 ? '#fff' : '#2b1d16',
    // headings and selected tabs: dark ink on light paper, a light tint on dark glass
    '--accent-text': mode === 'light' ? hsl(Math.min(L - 4, 32), 0.9) : hsl(Math.max(L + 18, 70)),
  };
}

export function applyTheme(t, strength, mode = 'dark', button = null) {
  const root = document.documentElement.style;
  VARS.forEach((v) => root.removeProperty(v));
  if (t) Object.entries(themeVars(t, strength, mode)).forEach(([k, v]) => root.setProperty(k, v));
  if (button) Object.entries(buttonVars(button, mode)).forEach(([k, v]) => root.setProperty(k, v));
  const bar = t ? themeVars(t, strength, mode)['--walnut-800'] : mode === 'light' ? '#fbf6ee' : '#231712';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bar);
}

/** Colours to offer for the buttons: the picture's own, then a few soft presets. */
export function buttonChoices(t) {
  const pic = (t?.palette || []).map((c) => ({ hex: hslToHex(c.h, clamp(c.s, 35, 85), 55), label: 'From your picture', pic: true }));
  const presets = [['#c9a25e', 'Brass'], ['#d98a9a', 'Rose'], ['#9b86c9', 'Lavender'], ['#5b8fd1', 'Evening blue'], ['#4fa3a0', 'Teal'], ['#7fa86b', 'Sage'], ['#d9825b', 'Terracotta']];
  return [...pic, ...presets.map(([hex, label]) => ({ hex, label }))];
}

/** Swatches for Settings: the app's colours, then the colours picked from the picture. */
export function swatches(t, strength, button = null) {
  const v = t ? themeVars(t, strength, document.documentElement.dataset.mode) : { '--walnut-800': '#231712', '--brass': '#c9a25e', '--brass-2': '#e3c587', '--emerald': '#2f7d5e', '--verdigris': '#6cb89a', '--mint': '#9be0c3', '--mahogany': '#5a2e22', '--parchment': '#f6f0e4' };
  const app = ['--walnut-800', '--brass', '--brass-2', '--emerald', '--verdigris', '--mint', '--mahogany', '--parchment'].map((k) => `<i style="background:${v[k]}"></i>`).join('');
  if (button) Object.assign(v, buttonVars(button, document.documentElement.dataset.mode));
  const pic = (t?.palette || []).map((c) => `<i class="pic" title="From your picture" style="background:hsl(${c.h} ${c.s}% ${clamp(c.l, 25, 75)}%)"></i>`).join('');
  return app + (pic ? `<span class="sw-sep" title="Colours found in the picture"></span>${pic}` : '');
}
