// Lilac phone theme (built from the cottage theme): painted wallpapers, scrapbook lock screen,
// illustrated icons on lace tiles, decorative widgets, keyboard backgrounds, previews.
// Run: node lilac-theme/build.cjs   (needs Playwright)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const b64file = (p) => fs.readFileSync(p).toString('base64');
const ff = (name, file, extra = '') => `@font-face{font-family:${name};${extra}src:url(data:font/woff2;base64,${b64file(file)}) format('woff2')}`;
const FONT = [
  ff('PF', path.join(ROOT, 'assets/fonts/playfairdisplay-latin-normal-400-900.woff2'), 'font-weight:400 900;'),
  ff('PF', path.join(ROOT, 'assets/fonts/playfairdisplay-latin-italic-400-900.woff2'), 'font-style:italic;font-weight:400 900;'),
  ff('DS', path.join(__dirname, 'fonts/dancing-script.woff2')),
  ff('CV', path.join(__dirname, 'fonts/caveat.woff2')),
].join('\n') + '\n*{margin:0;padding:0;box-sizing:border-box}';

const C = {
  linen: '#f6f1fa', paper: '#ece4f3', parch: '#e2d8ee', kraft: '#d8c8e4', sage: '#a9b89a', sageDeep: '#66795a', moss: '#3f4d38',
  rose: '#cfa9de', roseDeep: '#8e6aa8', blush: '#efe1f4', butter: '#f1e4b0', lav: '#b39ddb', lavDeep: '#7e66a8',
  tea: '#cdbadf', peach: '#f1d7e6', mint: '#d6e4dc', sky: '#c9cdeb', cream: '#fdfbff', ink: '#3f3350',
  night0: '#1e1a2b', night1: '#2b2540',
};
// Materials: [light, dark] for shaded fills.
const MAT = {
  rose: ['#f0d8f4', '#a07ab8'], sage: ['#d0dcc1', '#6f8463'], butter: ['#f8efc6', '#c9ad62'], brass: ['#f7f5fb', '#9690aa'],
  wood: ['#c3a9b4', '#6b5563'], sky: ['#e0e3f5', '#8b90c4'], lav: ['#e3d8f3', '#7e66a8'], cream: ['#ffffff', '#e2d8ee'],
  leather: ['#9a86b0', '#4a3d5c'], paper: ['#fcf9fe', '#d8cbe6'], glass: ['#9a8cc8', '#3e3466'], kraft: ['#e9def3', '#a593bd'],
  roof: ['#c9b5e3', '#7d67a6'], tea: ['#c9a6d8', '#7d5b93'], dark: ['#4f4760', '#1d1a26'],
};

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
const f = (n) => (+n).toFixed(1);

const GRAIN = (op, freq = 0.85) => `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.35 0 0 0 0 0.27 0 0 0 0 0.18 0 0 0 ${op} 0'/></filter><rect width='300' height='300' filter='url(#n)'/></svg>`)}")`;

function DEFS(scale = 1) {
  const mats = Object.entries(MAT).map(([k, [a, b]]) => `<linearGradient id="m-${k}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('');
  return `<defs>${mats}
  <filter id="wc" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="${0.05 / scale}" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="${3.5 * scale}"/><feGaussianBlur stdDeviation="${0.35 * scale}"/></filter>
  <filter id="ink" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="${0.6 / scale}" numOctaves="1" seed="9"/><feDisplacementMap in="SourceGraphic" scale="${1 * scale}"/></filter>
  <filter id="ds" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="${1.6 * scale}" stdDeviation="${1.6 * scale}" flood-color="#4a3b30" flood-opacity=".32"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="${4 * scale}"/></filter>
  <radialGradient id="glow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
  <pattern id="ging" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="5" height="10" fill="#fff" opacity=".22"/><rect width="10" height="5" fill="#fff" opacity=".22"/></pattern>
  <pattern id="gingSage" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="7" height="14" fill="${C.lav}" opacity=".16"/><rect width="14" height="7" fill="${C.lav}" opacity=".16"/></pattern>
  <pattern id="tapeRose" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${C.rose}"/><rect width="3" height="6" fill="${C.blush}"/></pattern>
  <pattern id="tapeDots" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${C.lav}"/><circle cx="3.5" cy="3.5" r="1.3" fill="${C.cream}"/></pattern>
  </defs>`;
}

// ---------- shape helpers ----------
function scallop(cx, cy, r, n, ry = r) { // flower-edged circle (lace, wax seal)
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * ry;
    d += i ? ` A${f(r * Math.sin(Math.PI / n) * 1.15)} ${f(r * Math.sin(Math.PI / n) * 1.15)} 0 0 1 ${f(x)} ${f(y)}` : `M${f(x)} ${f(y)}`;
  }
  return d + 'Z';
}
function perforated(x, y, w, h, step) { // postage-stamp edge
  const r = step * 0.32; let d = `M${x} ${y}`;
  const edge = (x0, y0, x1, y1) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < n; i++) {
      const t0 = (i + 0.5) / n - (r / Math.hypot(x1 - x0, y1 - y0)), t1 = (i + 0.5) / n + (r / Math.hypot(x1 - x0, y1 - y0));
      d += ` L${f(x0 + (x1 - x0) * t0)} ${f(y0 + (y1 - y0) * t0)} A${f(r)} ${f(r)} 0 0 0 ${f(x0 + (x1 - x0) * t1)} ${f(y0 + (y1 - y0) * t1)}`;
    }
    d += ` L${x1} ${y1}`;
  };
  edge(x, y, x + w, y); edge(x + w, y, x + w, y + h); edge(x + w, y + h, x, y + h); edge(x, y + h, x, y);
  return d + 'Z';
}
function torn(x, y, w, h, seed, j = 1.8) { // torn paper outline
  const r = rng(seed), pts = [];
  const run = (x0, y0, x1, y1) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 4); for (let i = 0; i < n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t + (r() - 0.5) * j * (y0 === y1 ? 0.4 : 2), y0 + (y1 - y0) * t + (r() - 0.5) * j * (x0 === x1 ? 0.4 : 2)]); } };
  run(x, y, x + w, y); run(x + w, y, x + w, y + h); run(x + w, y + h, x, y + h); run(x, y + h, x, y);
  return 'M' + pts.map(([a, b]) => `${f(a)} ${f(b)}`).join(' L') + 'Z';
}
function gear(cx, cy, r, n) {
  let d = '';
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2, rr = (i % 4 < 2) ? r : r * 0.8;
    d += `${i ? 'L' : 'M'}${f(cx + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)} `;
  }
  return d + 'Z';
}

// ---------- botanical pieces ----------
function makeBotany(ink, opts = {}) {
  const lw = opts.lw || 0.7;
  const S = (d, w = lw) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" filter="url(#ink)"/>`;
  const F = (shape, col, op = 0.6) => `<g filter="url(#wc)" transform="translate(.7 .6)" opacity="${op}" fill="${col}">${shape}</g>`;
  const leafD = (L, W) => `M0 0 Q ${f(L * 0.45)} ${f(-W)} ${f(L)} 0 Q ${f(L * 0.45)} ${f(W)} 0 0Z`;
  const leaf = (x, y, L, ang, col) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${F(`<path d="${leafD(L, L * 0.32)}"/>`, col, 0.7)}${S(leafD(L, L * 0.32))}${S(`M0 0 L${f(L * 0.8)} 0`, lw * 0.6)}</g>`;
  const daisy = (x, y, r, petal = C.cream) => {
    let p = '', o = '';
    for (let i = 0; i < 13; i++) {
      const a = i * 360 / 13, e = `<ellipse cx="${f(r * 0.55)}" cy="0" rx="${f(r * 0.48)}" ry="${f(r * 0.17)}" transform="rotate(${f(a)})"/>`;
      p += e; o += e;
    }
    return `<g transform="translate(${f(x)} ${f(y)})"><g fill="${petal}">${p}</g><g fill="none" stroke="${ink}" stroke-width="${lw * 0.8}" filter="url(#ink)">${o}</g>${F(`<circle r="${f(r * 0.27)}"/>`, C.butter, 1)}<circle r="${f(r * 0.27)}" fill="none" stroke="${ink}" stroke-width="${lw}"/></g>`;
  };
  const five = (x, y, r, col) => {
    let p = '';
    for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180; p += `<circle cx="${f(Math.cos(a) * r * 0.5)}" cy="${f(Math.sin(a) * r * 0.5)}" r="${f(r * 0.48)}"/>`; }
    return `<g transform="translate(${f(x)} ${f(y)})">${F(p, col, 0.9)}<g fill="none" stroke="${ink}" stroke-width="${lw * 0.8}" filter="url(#ink)">${p}</g><circle r="${f(r * 0.18)}" fill="${C.butter}" stroke="${ink}" stroke-width="${lw * 0.6}"/></g>`;
  };
  const rose = (x, y, r, col = C.rose) => `<g transform="translate(${f(x)} ${f(y)})">${F(`<circle r="${f(r)}"/>`, col, 0.95)}${S(`M${f(-r * 0.2)} 0 a${f(r * 0.2)} ${f(r * 0.2)} 0 1 1 ${f(r * 0.4)} 0 a${f(r * 0.45)} ${f(r * 0.45)} 0 1 1 ${f(-r * 0.75)} ${f(r * 0.1)} a${f(r * 0.7)} ${f(r * 0.7)} 0 1 1 ${f(r * 1.2)} ${f(r * 0.3)}`)}<circle r="${f(r)}" fill="none" stroke="${ink}" stroke-width="${lw * 0.8}" filter="url(#ink)"/></g>`;
  const lavender = (x, y, h, ang, col = C.lav) => {
    let buds = '';
    for (let i = 0; i < 9; i++) { const by = -h * (0.55 + i * 0.05), side = i % 2 ? 1 : -1; buds += `<ellipse cx="${f(side * 1.6)}" cy="${f(by)}" rx="1.6" ry="2.6" transform="rotate(${side * 25} ${f(side * 1.6)} ${f(by)})"/>`; }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 Q 2 ${f(-h / 2)} 0 ${f(-h)}`)}${F(buds, col, 0.95)}<g fill="none" stroke="${ink}" stroke-width="${lw * 0.6}">${buds}</g></g>`;
  };
  const fern = (x, y, L, ang, col = C.sage) => {
    let s = '';
    for (let i = 1; i < 14; i++) { const t = i / 14, l = L * 0.22 * (1 - t * 0.85); s += leaf(0, -L * t, l, -70 + t * 20, col) + leaf(0, -L * t, l, -110 - t * 20, col); }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 L0 ${f(-L)}`)}${s}</g>`;
  };
  const sprig = (x, y, L, ang, col, r) => {
    let s = '';
    for (let i = 1; i < 7; i++) s += leaf(0, -L * i / 7, L * 0.18, i % 2 ? -45 : -135, col);
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 Q 3 ${f(-L / 2)} 0 ${f(-L)}`)}${s}${r ? five(0, -L, r, C.rose) : ''}</g>`;
  };
  const berries = (x, y, L, ang) => {
    let s = '';
    for (let i = 0; i < 5; i++) { const bx = (i - 2) * 4, by = -L + Math.abs(i - 2) * 3; s += S(`M0 ${f(-L * 0.6)} L${f(bx)} ${f(by)}`, lw * 0.6) + F(`<circle cx="${f(bx)}" cy="${f(by)}" r="2.4"/>`, C.roseDeep, 0.95) + `<circle cx="${f(bx)}" cy="${f(by)}" r="2.4" fill="none" stroke="${ink}" stroke-width="${lw * 0.6}"/>`; }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 L0 ${f(-L * 0.6)}`)}${s}</g>`;
  };
  const foxglove = (x, y, h, ang, col = C.rose) => {
    let b = '';
    for (let i = 0; i < 8; i++) {
      const t = 0.35 + i * 0.08, s = 4.2 - i * 0.4, by = -h * t;
      b += `<g transform="translate(${f(2)} ${f(by)}) rotate(20)">${F(`<path d="M0 0 q${f(s * 1.6)} ${f(-s * 0.4)} ${f(s * 2.2)} ${f(s * 0.9)} q${f(-s * 1.1)} ${f(s * 0.5)} ${f(-s * 2.2)} ${f(-s * 0.9)}z"/>`, col, 0.95)}${S(`M0 0 q${f(s * 1.6)} ${f(-s * 0.4)} ${f(s * 2.2)} ${f(s * 0.9)} q${f(-s * 1.1)} ${f(s * 0.5)} ${f(-s * 2.2)} ${f(-s * 0.9)}`, lw * 0.7)}</g>`;
    }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 Q 3 ${f(-h / 2)} 1 ${f(-h)}`)}${leaf(0, -h * 0.15, h * 0.18, -30, C.sage)}${leaf(0, -h * 0.22, h * 0.15, -150, C.sage)}${b}</g>`;
  };
  const butterfly = (x, y, s, col = C.lav, ang = -15) => {
    const w = `<ellipse cx="${f(-s * 0.55)}" cy="${f(-s * 0.35)}" rx="${f(s * 0.55)}" ry="${f(s * 0.42)}" transform="rotate(-25)"/><ellipse cx="${f(s * 0.55)}" cy="${f(-s * 0.35)}" rx="${f(s * 0.55)}" ry="${f(s * 0.42)}" transform="rotate(25)"/><ellipse cx="${f(-s * 0.4)}" cy="${f(s * 0.3)}" rx="${f(s * 0.36)}" ry="${f(s * 0.3)}"/><ellipse cx="${f(s * 0.4)}" cy="${f(s * 0.3)}" rx="${f(s * 0.36)}" ry="${f(s * 0.3)}"/>`;
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${ang})">${F(w, col, 0.95)}<g fill="none" stroke="${ink}" stroke-width="${lw * 0.7}">${w}</g>${S(`M0 ${f(-s * 0.5)} L0 ${f(s * 0.55)}M0 ${f(-s * 0.5)} q${f(-s * 0.2)} ${f(-s * 0.4)} ${f(-s * 0.4)} ${f(-s * 0.5)}M0 ${f(-s * 0.5)} q${f(s * 0.2)} ${f(-s * 0.4)} ${f(s * 0.4)} ${f(-s * 0.5)}`, lw)}</g>`;
  };
  const mushroom = (x, y, s) => `<g transform="translate(${f(x)} ${f(y)}) scale(${s})">${F('<path d="M-3 0 q-1 -7 0 -10 h6 q1 3 0 10z"/>', C.cream, 1)}${S('M-3 0 q-1 -7 0 -10 h6 q1 3 0 10z')}${F('<path d="M-11 -9 q11 -14 22 0z"/>', '#b48cc8', 1)}${S('M-11 -9 q11 -14 22 0z')}<g fill="${C.cream}"><circle cx="-4" cy="-13" r="1.4"/><circle cx="3" cy="-15" r="1.1"/><circle cx="6" cy="-11" r="1"/></g></g>`;
  const wisteria = (x, y, L, seed) => {
    const r = rng(seed); let fl = '', ol = ''; const n = Math.round(L / 1.6);
    for (let i = 0; i < n; i++) {
      const t = i / n, w = (1 - t) * L * 0.15 + 1.2, fx = x + (r() - 0.5) * 2 * w + Math.sin(t * 3) * 2, fy = y + t * L, rr = 2.7 - t * 1.3;
      const col = t < 0.35 ? '#d9c9f0' : t < 0.7 ? C.lav : t < 0.9 ? C.lavDeep : '#6a5690';
      fl += `<ellipse cx="${f(fx)}" cy="${f(fy)}" rx="${f(rr)}" ry="${f(rr * 0.8)}" fill="${col}"/>`;
      if (i % 3 === 0) ol += `<ellipse cx="${f(fx)}" cy="${f(fy)}" rx="${f(rr)}" ry="${f(rr * 0.8)}" fill="none" stroke="${ink}" stroke-width="${lw * 0.45}"/>`;
    }
    return `${S(`M${f(x)} ${f(y - 3)} Q ${f(x + 2)} ${f(y + L / 2)} ${f(x)} ${f(y + L)}`, lw * 0.5)}<g filter="url(#wc)" opacity=".95">${fl}</g><g filter="url(#ink)" opacity=".7">${ol}</g>`;
  };
  return { wisteria, leaf, daisy, five, rose, lavender, fern, sprig, berries, foxglove, butterfly, mushroom, S, F };
}

function meadow(B, ox, oy, spread, seed, count, scale = 1) {
  const r = rng(seed); let back = '', front = '';
  for (let i = 0; i < count; i++) {
    const ang = -spread / 2 + spread * (i + r() * 0.6) / count, L = (60 + r() * 120) * scale, x = ox + (r() - 0.5) * 40, k = i % 8;
    const tip = (len) => { const a = (ang - 90) * Math.PI / 180; return [x + Math.cos(a) * len, oy + Math.sin(a) * len]; };
    if (k === 0) back += B.fern(x, oy, L, ang);
    else if (k === 1) back += B.lavender(x, oy, L * 0.9, ang);
    else if (k === 2) { const [tx, ty] = tip(L); front += B.S(`M${f(x)} ${f(oy)} L${f(tx)} ${f(ty)}`) + B.leaf(...tip(L * 0.4), 14 * scale, ang - 130, C.sage) + B.daisy(tx, ty, 11 * scale); }
    else if (k === 3) back += B.foxglove(x, oy, L * 1.1, ang, r() > 0.5 ? C.rose : C.lav);
    else if (k === 4) { const [tx, ty] = tip(L * 0.75); front += B.S(`M${f(x)} ${f(oy)} L${f(tx)} ${f(ty)}`) + B.leaf(...tip(L * 0.35), 12 * scale, ang - 50, C.sage) + B.rose(tx, ty, 7 * scale, r() > 0.4 ? C.rose : C.blush); }
    else if (k === 5) back += B.sprig(x, oy, L * 0.8, ang, C.sageDeep, 0);
    else if (k === 6) { const [tx, ty] = tip(L * 0.6); front += B.S(`M${f(x)} ${f(oy)} L${f(tx)} ${f(ty)}`) + B.five(tx, ty, 6 * scale, r() > 0.5 ? C.lav : C.butter); }
    else back += B.berries(x, oy, L * 0.6, ang);
  }
  return back + front;
}

// ---------- painted cottage landscape ----------
function cottage(x, y, s, night) {
  const B = makeBotany(C.ink, { lw: 0.6 });
  const win = (wx) => `${night ? `<circle cx="${wx + 6}" cy="-20" r="16" fill="url(#glow)"/>` : ''}<rect x="${wx}" y="-26" width="12" height="11" rx="1" fill="${night ? '#ffd98a' : '#d3e3ea'}" stroke="${C.ink}" stroke-width=".8"/><path d="M${wx + 6} -26v11M${wx} -20.5h12" stroke="${C.ink}" stroke-width=".6"/><rect x="${wx - 1.5}" y="-15" width="15" height="3.5" fill="url(#m-wood)" stroke="${C.ink}" stroke-width=".6"/>${[0, 3.5, 7, 10.5, 13].map((d, i) => `<circle cx="${wx - 0.5 + d}" cy="-16" r="1.5" fill="${[C.rose, C.butter, C.lav, C.rose, C.cream][i]}"/>`).join('')}`;
  let roses = '';
  const r = rng(77);
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI, rx = -9 + Math.cos(a) * 11 * (0.7 + r() * 0.5), ry = -14 - Math.sin(a) * 10; roses += `<circle cx="${f(rx)}" cy="${f(ry)}" r="${f(1 + r())}" fill="${r() > 0.45 ? C.sageDeep : C.rose}" opacity=".9"/>`; }
  for (let i = 0; i < 18; i++) roses += `<circle cx="${f(-30 + r() * 6)}" cy="${f(-30 + r() * 30)}" r="${f(1 + r())}" fill="${r() > 0.5 ? C.sageDeep : C.blush}" opacity=".9"/>`;
  const smoke = [0, 1, 2, 3].map((i) => `<circle cx="${f(-15 + i * 4 + Math.sin(i) * 3)}" cy="${-64 - i * 9}" r="${3 + i * 1.6}" fill="${night ? '#8e958a' : '#efe8dc'}" opacity="${0.5 - i * 0.1}"/>`).join('');
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${s})">
    <g filter="url(#soft)" opacity=".8">${smoke}</g>
    <rect x="-19" y="-60" width="8" height="18" fill="#b39a86" stroke="${C.ink}" stroke-width=".8"/>
    <rect x="-30" y="-34" width="60" height="34" fill="url(#m-cream)" stroke="${C.ink}" stroke-width=".9"/>
    ${[[-24, -8], [18, -6], [-4, -30], [22, -28], [-26, -22]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="3" ry="1.6" fill="none" stroke="${C.ink}" stroke-width=".4" opacity=".4"/>`).join('')}
    <path d="M-37 -31 L0 -62 L37 -31 Z" fill="url(#m-roof)" stroke="${C.ink}" stroke-width=".9"/>
    <path d="M-28 -38 L0 -55 L28 -38M-19 -45 L0 -57 L19 -45" fill="none" stroke="${C.ink}" stroke-width=".4" opacity=".5"/>
    <circle cx="0" cy="-44" r="4.5" fill="${night ? '#ffd98a' : '#d3e3ea'}" stroke="${C.ink}" stroke-width=".7"/>
    ${win(-25)}${win(13)}
    <path d="M-6 0 V-15 a6 6 0 0 1 12 0 V0Z" fill="url(#m-sage)" stroke="${C.ink}" stroke-width=".8"/><circle cx="3" cy="-7" r=".9" fill="${C.butter}"/>
    ${roses}
    ${B.five(-12, -2, 3.5, C.rose)}${B.five(12, -1, 3, C.lav)}
  </g>`;
}
function hills(night) {
  const cols = night ? ['#2e2944', '#2a2a3c', '#242334', '#251d38'] : ['#d9d1ec', '#bfc9b2', '#a4b591', '#9883c0'];
  const bases = [505, 548, 590, 640], r = rng(night ? 5 : 3);
  let s = '';
  cols.forEach((c, k) => {
    const ph = [r() * 6, r() * 6]; let d = 'M0 800 ';
    for (let x = 0; x <= 360; x += 6) d += `L${x} ${f(bases[k] - 18 * Math.sin(x / (70 + k * 15) + ph[0]) - 7 * Math.sin(x / 23 + ph[1]))} `;
    s += `<path d="${d}L360 800Z" fill="${c}" filter="url(#wc)"/><path d="${d.replace('M0 800 L', 'M')}" fill="none" stroke="${night ? '#0f1610' : '#5f7356'}" stroke-width=".6" opacity=".35" filter="url(#ink)"/>`;
    if (k === 1 || k === 2) for (let i = 0; i < 7; i++) { // little round trees
      const tx = r() * 360, ty = bases[k] - 12 * Math.sin(tx / (70 + k * 15) + ph[0]) - 6, tr = 5 + r() * 5;
      s += `<path d="M${f(tx)} ${f(ty)} v${f(tr + 3)}" stroke="#5a4532" stroke-width="1.2"/><ellipse cx="${f(tx)}" cy="${f(ty - tr * 0.4)}" rx="${f(tr * 0.8)}" ry="${f(tr)}" fill="${night ? '#1f1d2e' : ['#7d9468', '#8aa174', '#6d8459'][i % 3]}" filter="url(#wc)" stroke="${night ? '#0f1610' : C.sageDeep}" stroke-width=".5"/>`;
    }
  });
  return s;
}
function clouds(night) {
  const cloud = (cx, cy, w) => {
    const r = rng(Math.round(cx * cy)); let s = '';
    for (let i = 0; i < 6; i++) s += `<ellipse cx="${f(cx + (i - 2.5) * w * 0.16)}" cy="${f(cy - Math.sin((i / 5) * Math.PI) * w * 0.12 + r() * 3)}" rx="${f(w * 0.17 + r() * 6)}" ry="${f(w * 0.1 + r() * 4)}"/>`;
    return `<g fill="${night ? '#b9c2b2' : C.cream}" opacity="${night ? 0.07 : 0.9}" filter="url(#wc)">${s}</g><g fill="${night ? '#000' : '#b6aed6'}" opacity=".18" filter="url(#soft)"><ellipse cx="${cx}" cy="${cy + w * 0.1}" rx="${w * 0.45}" ry="${w * 0.06}"/></g>`;
  };
  return cloud(80, 150, 150) + cloud(280, 260, 130) + cloud(120, 400, 110) + cloud(300, 450, 90);
}
function wisteriaTop(B, seed) {
  const r = rng(seed); let s = B.S('M-10 12 Q 90 32 180 16 T 370 18', 1.2);
  for (let i = 0; i < 15; i++) {
    const x = 4 + i * 25 + (r() - 0.5) * 8, y = 14 + Math.sin(x / 57) * 8;
    s += B.wisteria(x, y, 30 + r() * 62, seed + i * 7);
    if (i % 2) s += B.leaf(x + 4, y + 1, 15, 25 + r() * 40, C.sage) + B.leaf(x - 4, y + 1, 13, 135 + r() * 30, C.sage);
  }
  return s;
}
function landscape(night) {
  const B = makeBotany(night ? '#d9cfb9' : C.ink, { lw: 0.7 });
  const r = rng(91); let stars = '', flies = '';
  if (night) {
    for (let i = 0; i < 90; i++) stars += `<circle cx="${f(r() * 360)}" cy="${f(r() * 460)}" r="${f(0.3 + r() * 0.8)}" fill="${C.cream}" opacity="${f(0.3 + r() * 0.6)}"/>`;
    for (let i = 0; i < 45; i++) { const x = r() * 360, y = 560 + r() * 230, s = 0.6 + r() * 1.2; flies += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 3)}" fill="#ffd98a" opacity=".13"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.7)}" fill="#ffe7a8"/>`; }
  }
  const sky = night
    ? `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141122"/><stop offset=".5" stop-color="#221c36"/><stop offset=".75" stop-color="#3a3054"/></linearGradient>`
    : `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6cff0"/><stop offset=".45" stop-color="#eee6f4"/><stop offset=".66" stop-color="#f7dcec"/></linearGradient>`;
  const sun = night
    ? `<circle cx="268" cy="330" r="70" fill="url(#glow)" opacity=".35"/><path d="M280 300 a32 32 0 1 0 14 50 a25 25 0 1 1 -14 -50z" fill="${C.cream}" filter="url(#wc)"/>`
    : `<ellipse cx="200" cy="505" rx="200" ry="40" fill="#f3dcef" opacity=".35" filter="url(#soft)"/>`;
  const path = `<path d="M178 640 Q170 690 120 740 Q90 770 80 800 L250 800 Q230 760 210 720 Q195 680 186 640Z" fill="${night ? '#38314a' : '#efe8f3'}" opacity=".95" filter="url(#wc)"/>`;
  const fence = [...Array(7)].map((_, i) => `<rect x="${92 + i * 9}" y="${618 - i * 1.2}" width="3" height="16" fill="${night ? '#8f9486' : C.cream}" stroke="${night ? '#0f1610' : C.ink}" stroke-width=".5"/>`).join('') + `<path d="M90 624 L156 617M90 630 L156 623" stroke="${night ? '#8f9486' : C.cream}" stroke-width="1.6"/>`;
  return `<defs>${sky}</defs><rect width="360" height="800" fill="url(#sky)"/>${stars}${sun}${clouds(night)}${hills(night)}
    ${fence}${cottage(184, 644, 1.25, night)}${path}
    ${meadow(B, -10, 830, 70, 61, 16, 1)}${meadow(B, 370, 830, 70, 62, 16, 1)}${meadow(B, 180, 840, 150, 63, 22, 0.8)}
    ${night ? '' : B.butterfly(70, 560, 8, C.lav) + B.butterfly(300, 600, 6, C.butter, 20)}
    ${B.mushroom(40, 790, 1.1)}${B.mushroom(56, 794, 0.8)}${flies}${wisteriaTop(B, night ? 300 : 200)}`;
}

// Mini painted scene for frames and widgets (draws into a 100x100 box).
function miniScene(night) {
  return `<rect width="100" height="100" fill="${night ? '#221c36' : '#e3dcf2'}"/>
    <rect y="40" width="100" height="40" fill="${night ? '#2e2944' : '#f5deec'}" opacity=".8"/>
    ${night ? '<path d="M74 14 a10 10 0 1 0 5 16 a8 8 0 1 1 -5 -16z" fill="#fffaf0"/>' + [...Array(14)].map((_, i) => `<circle cx="${(i * 37) % 100}" cy="${(i * 23) % 40}" r=".6" fill="#fffaf0"/>`).join('') : '<ellipse cx="25" cy="20" rx="16" ry="6" fill="#fffaf0" opacity=".9"/><ellipse cx="70" cy="30" rx="12" ry="5" fill="#fffaf0" opacity=".8"/>'}
    <path d="M0 62 Q30 50 55 58 T100 54 V100 H0Z" fill="${night ? '#2a2a3c' : '#bfc9b2'}"/>
    <path d="M0 74 Q40 64 70 72 T100 70 V100 H0Z" fill="${night ? '#251d38' : '#9883c0'}"/>
    ${cottage(50, 76, 0.42, night)}
    <path d="M48 76 Q46 88 36 100 H62 Q54 88 52 76Z" fill="${night ? '#38314a' : '#efe8f3'}"/>
    ${[...Array(18)].map((_, i) => `<circle cx="${(i * 41) % 100}" cy="${86 + (i * 7) % 14}" r="1.6" fill="${[C.rose, C.cream, C.lav, C.butter][i % 4]}"/>`).join('')}`;
}

// ---------- wallpapers ----------
function page(svg, bg, w = 360, h = 800, dark = false) {
  return `<!doctype html><html><head><style>${FONT}
    body{width:${w}px;height:${h}px;overflow:hidden;position:relative;background:${bg}}
    svg{position:absolute;inset:0}
    .grain{position:absolute;inset:0;background:${GRAIN(dark ? 0.35 : 0.24)};background-size:160px;mix-blend-mode:multiply;opacity:${dark ? 0.55 : 1}}
    .age{position:absolute;inset:0;background:radial-gradient(ellipse 75% 65% at 50% 45%, transparent 60%, ${dark ? 'rgba(0,0,0,.4)' : 'rgba(150,110,70,.2)'})}
  </style></head><body><svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${DEFS()}${svg}</svg><div class="grain"></div><div class="age"></div></body></html>`;
}
const linenBG = `radial-gradient(ellipse 90% 70% at 50% 42%, ${C.linen} 40%, ${C.paper} 80%, ${C.parch})`;

function doily(cx, cy, R, id) {
  let holes = '', petals = '';
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; holes += `<circle cx="${f(cx + Math.cos(a) * (R - 8))}" cy="${f(cy + Math.sin(a) * (R - 8))}" r="2.4" fill="#000"/>`; }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; holes += `<ellipse cx="${f(cx + Math.cos(a) * R * 0.72)}" cy="${f(cy + Math.sin(a) * R * 0.72)}" rx="5" ry="2.2" transform="rotate(${f(i * 15)} ${f(cx + Math.cos(a) * R * 0.72)} ${f(cy + Math.sin(a) * R * 0.72)})" fill="#000"/>`; }
  for (let i = 0; i < 12; i++) petals += `<ellipse cx="${f(cx)}" cy="${f(cy - R * 0.32)}" rx="${f(R * 0.09)}" ry="${f(R * 0.2)}" transform="rotate(${i * 30} ${f(cx)} ${f(cy)})"/>`;
  return `<mask id="${id}"><rect width="360" height="800" fill="#fff"/>${holes}</mask>
    <g filter="url(#ds)"><path d="${scallop(cx, cy, R, 40)}" fill="#fffdf8" mask="url(#${id})"/></g>
    <circle cx="${cx}" cy="${cy}" r="${f(R * 0.86)}" fill="none" stroke="#e8dcc8" stroke-width=".8" stroke-dasharray="1.5 2.5"/>
    <circle cx="${cx}" cy="${cy}" r="${f(R * 0.58)}" fill="none" stroke="#e8dcc8" stroke-width=".8"/>
    <g fill="none" stroke="#e3d5bd" stroke-width=".8">${petals}</g><circle cx="${cx}" cy="${cy}" r="${f(R * 0.1)}" fill="none" stroke="#e3d5bd"/>`;
}
function tape(x, y, w, ang, fill) {
  return `<g transform="translate(${x} ${y}) rotate(${ang})" opacity=".85"><path d="M${-w / 2} -7 L${w / 2} -7 l-2 2.3 2 2.3 -2 2.3 2 2.3 -2 2.3 2 2.3 L${-w / 2} 7 l2 -2.3 -2 -2.3 2 -2.3 -2 -2.3 2 -2.3 -2 -2.3Z" fill="${fill}"/></g>`;
}
function polaroid(x, y, ang, w, night, caption) {
  return `<g transform="translate(${x} ${y}) rotate(${ang})"><g filter="url(#ds)"><rect x="0" y="0" width="${w}" height="${w * 1.18}" fill="#fffdf8"/></g>
    <svg x="${w * 0.07}" y="${w * 0.07}" width="${w * 0.86}" height="${w * 0.86}" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">${miniScene(night)}</svg>
    <text x="${w / 2}" y="${w * 1.1}" font-family="CV" font-size="${w * 0.11}" text-anchor="middle" fill="${C.ink}">${caption}</text></g>`;
}
function stamp(x, y, ang, B) {
  return `<g transform="translate(${x} ${y}) rotate(${ang})" filter="url(#ds)"><path d="${perforated(-24, -30, 48, 60, 6)}" fill="#fffdf8"/>
    <rect x="-19" y="-25" width="38" height="44" fill="url(#m-sage)" opacity=".55"/>${B.rose(-2, -6, 8, C.rose)}${B.leaf(4, 2, 10, -20, C.sageDeep)}${B.leaf(-6, 2, 9, 200, C.sageDeep)}
    <text x="0" y="25" font-family="PF" font-size="6" text-anchor="middle" fill="${C.ink}" letter-spacing="1">POSTE · 7c</text></g>`;
}
function ticket(x, y, ang) {
  return `<g transform="translate(${x} ${y}) rotate(${ang})" filter="url(#ds)">
    <path d="M0 0 H130 V14 a6 6 0 0 0 0 12 V40 H0 V26 a6 6 0 0 0 0 -12Z" fill="${C.blush}"/>
    <path d="M96 4 V36" stroke="${C.roseDeep}" stroke-dasharray="2 2" stroke-width=".8"/>
    <text x="48" y="17" font-family="PF" font-size="7.6" font-weight="600" text-anchor="middle" fill="${C.roseDeep}" letter-spacing="1">FLOWER MARKET</text>
    <text x="48" y="30" font-family="PF" font-style="italic" font-size="7" text-anchor="middle" fill="${C.ink}">admit one · sunday morning</text>
    <text x="113" y="24" font-family="PF" font-size="8" text-anchor="middle" fill="${C.roseDeep}" transform="rotate(-90 113 24)">No. 0715</text></g>`;
}
function journal() { // lock screen: scrapbook page; the top stays quiet for the clock
  const B = makeBotany(C.ink, { lw: 0.65 });
  return page(`<rect width="360" height="800" fill="url(#gingSage)"/>
    <g filter="url(#ds)"><path d="${torn(26, 392, 190, 250, 3)}" fill="#ddd0ea" transform="rotate(-5 120 520)"/></g>
    ${doily(258, 470, 92, 'd1')}
    ${B.fern(330, 640, 150, -28)}${B.lavender(300, 620, 120, -8)}${B.lavender(312, 626, 110, 6)}
    ${polaroid(48, 410, -7, 150, false, 'our little cottage ♡')}
    ${tape(124, 410, 58, -4, 'url(#tapeRose)')}
    ${B.daisy(190, 590, 13)}${B.daisy(212, 612, 9)}${B.leaf(180, 604, 18, 150, C.sage)}${B.S('M190 590 Q200 640 186 690')}${B.S('M212 612 Q216 650 200 690')}
    ${stamp(282, 640, 8, B)}
    ${ticket(36, 690, 4)}
    ${tape(304, 604, 40, 30, 'url(#tapeDots)')}
    <text x="180" y="340" font-family="DS" font-size="30" text-anchor="middle" fill="${C.roseDeep}">lilac mornings</text>
    <text x="196" y="368" font-family="DS" font-size="19" text-anchor="middle" fill="${C.sageDeep}">&amp; wisteria ♡</text>
    ${B.sprig(76, 360, 46, 100, C.sage, 0)}${B.butterfly(298, 320, 9, C.butter, 18)}
    ${B.five(240, 720, 6, C.lav)}${B.five(256, 736, 4, C.rose)}${B.mushroom(196, 770, 1.1)}${B.S('M270 -4 Q 310 14 370 6', 1)}${B.wisteria(300, 10, 80, 5)}${B.wisteria(326, 9, 105, 6)}${B.wisteria(350, 7, 70, 8)}${B.leaf(312, 10, 14, 40, C.sage)}${B.leaf(340, 8, 13, 150, C.sage)}`, linenBG);
}

// ---------- widgets (use with Samsung's Photo widget or any photo widget) ----------
function widget(kind) {
  const B = makeBotany(C.ink, { lw: 0.6 });
  const sizes = { quote: [340, 160], photo: [160, 160], todo: [160, 160], night: [160, 160] };
  const [w, h] = sizes[kind];
  let body = '';
  if (kind === 'quote') {
    body = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="22" fill="url(#m-paper)"/><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="22" fill="url(#gingSage)"/>
      <rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="16" fill="none" stroke="#fffdf8" stroke-width="4" stroke-dasharray="0 9" stroke-linecap="round"/>
      <g filter="url(#ds)"><path d="${torn(96, 26, 222, 108, 9, 1.4)}" fill="#fffdf8"/></g>
      ${B.fern(60, 152, 110, -12)}${B.lavender(40, 150, 90, -18)}${B.rose(70, 52, 9)}${B.rose(52, 70, 6, C.blush)}${B.daisy(84, 96, 8)}
      ${tape(206, 28, 50, -3, 'url(#tapeRose)')}
      <text x="207" y="76" font-family="DS" font-size="25" text-anchor="middle" fill="${C.roseDeep}">bloom where</text>
      <text x="207" y="104" font-family="DS" font-size="25" text-anchor="middle" fill="${C.roseDeep}">you are planted</text>
      <text x="207" y="124" font-family="CV" font-size="13" text-anchor="middle" fill="${C.sageDeep}">~ a gentle reminder ~</text>`;
  } else if (kind === 'todo') {
    const lines = [...Array(6)].map((_, i) => `<path d="M18 ${52 + i * 17} H${w - 14}" stroke="#c9d6dc" stroke-width=".8"/>`).join('');
    const items = [['morning tea', 1], ['read 20 pages', 1], ['wander outside', 0], ['water the plants', 0], ['write a letter', 0]];
    body = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="22" fill="url(#m-cream)"/>${lines}<path d="M32 10 V${h - 10}" stroke="${C.rose}" stroke-width=".8" opacity=".7"/>
      <text x="40" y="38" font-family="DS" font-size="22" fill="${C.roseDeep}">today</text>
      ${items.map(([t, d], i) => `<rect x="40" y="${56 + i * 17}" width="8" height="8" rx="1.5" fill="none" stroke="${C.ink}" stroke-width=".9"/>${d ? `<path d="M41 ${60 + i * 17} l3 3 5 -7" stroke="${C.sageDeep}" stroke-width="1.6" fill="none"/>` : ''}<text x="54" y="${64 + i * 17}" font-family="CV" font-size="14" fill="${C.ink}" ${d ? 'opacity=".55"' : ''}>${t}</text>`).join('')}
      <g transform="translate(122 4) rotate(12)"><path d="M0 0 v30 a5 5 0 0 0 10 0 v-26 a3.5 3.5 0 0 0 -7 0 v22" fill="none" stroke="#9a9488" stroke-width="2"/></g>
      ${B.sprig(146, 160, 46, -30, C.sage, 5)}`;
  } else {
    const night = kind === 'night';
    body = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="22" fill="${night ? C.night1 : C.blush}"/><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="22" fill="url(#ging)"/>
      ${polaroid(28, 14, -5, 104, night, night ? 'goodnight ☾' : 'home ♡')}${tape(80, 16, 40, 4, night ? 'url(#tapeDots)' : 'url(#tapeRose)')}
      ${night ? '' : B.daisy(134, 132, 9) + B.leaf(126, 144, 14, 200, C.sage)}`;
  }
  return { html: `<!doctype html><html><head><style>${FONT}body{width:${w}px;height:${h}px;background:transparent}svg{display:block}</style></head><body><svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${DEFS()}<clipPath id="wclip"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="22"/></clipPath><g clip-path="url(#wclip)">${body}</g></svg></body></html>`, w, h };
}

// ---------- illustrated icons (100x100) ----------
const O = `stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
const HL = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55"/>`;
function smallFlower(x, y, r, col) { let p = ''; for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180; p += `<circle cx="${f(x + Math.cos(a) * r * 0.55)}" cy="${f(y + Math.sin(a) * r * 0.55)}" r="${f(r * 0.5)}"/>`; } return `<g fill="${col}" stroke="${C.ink}" stroke-width=".8">${p}</g><circle cx="${x}" cy="${y}" r="${f(r * 0.28)}" fill="${C.butter}" stroke="${C.ink}" stroke-width=".6"/>`; }
function leafI(x, y, L, ang) { return `<path d="M0 0 Q${L * 0.45} ${-L * 0.33} ${L} 0 Q${L * 0.45} ${L * 0.33} 0 0Z" transform="translate(${x} ${y}) rotate(${ang})" fill="url(#m-sage)" ${O} stroke-width="1"/>`; }

const ICON = {
  phone: () => `<g ${O}><rect x="22" y="70" width="56" height="8" rx="4" fill="url(#m-rose)"/><path d="M25 72 Q23 52 37 47 H63 Q77 52 75 72 Z" fill="url(#m-rose)"/>
    <path d="M15 40 Q15 26 29 28 L35 35 Q50 31 65 35 L71 28 Q85 26 85 40 Q85 47 75 45 L68 41 Q50 37 32 41 L25 45 Q15 47 15 40Z" fill="url(#m-rose)"/>
    <circle cx="50" cy="60" r="12.5" fill="url(#m-cream)"/>${[...Array(9)].map((_, i) => { const a = (-60 + i * 33) * Math.PI / 180; return `<circle cx="${f(50 + Math.cos(a) * 8.3)}" cy="${f(60 + Math.sin(a) * 8.3)}" r="2.2" fill="#eadbc2" stroke-width=".8"/>`; }).join('')}
    <circle cx="50" cy="60" r="3.6" fill="url(#m-brass)"/><path d="M76 66 q9 2 7 10 q-2 7 5 9" fill="none"/></g>${HL('M31 51 Q40 48 50 48')}${HL('M22 34 Q24 31 28 31')}`,
  messages: () => `<g ${O}><g transform="rotate(-8 34 40)">${[0, 1, 2].map((i) => `<path d="M${30 + i * 5} 40 q2 -14 ${-2 + i * 3} -24" fill="none" stroke-width="1"/><g fill="url(#m-lav)">${[0, 1, 2, 3].map((k) => `<ellipse cx="${f(29 + i * 5 + (k % 2 ? 1.5 : -1.5) + i * 0.6)}" cy="${18 + k * 4}" rx="1.8" ry="2.8" stroke-width=".7"/>`).join('')}</g>`).join('')}</g>
    <rect x="16" y="32" width="68" height="44" rx="4" fill="url(#m-cream)"/><path d="M16 36 L50 59 L84 36" fill="none"/><path d="M17 74 L42 55M83 74 L58 55" fill="none" opacity=".45"/>
    <path d="${scallop(50, 60, 10, 12)}" fill="url(#m-rose)"/><path d="M50 65 c-5 -3 -6 -6 -4.5 -8 a2.6 2.6 0 0 1 4.5 .5 a2.6 2.6 0 0 1 4.5 -.5 c1.5 2 .5 5 -4.5 8z" fill="#f7dcd6" stroke-width=".9"/></g>`,
  camera: () => `<g ${O}><rect x="26" y="27" width="16" height="12" rx="2" fill="url(#m-cream)"/><rect x="64" y="30" width="10" height="8" rx="2" fill="url(#m-brass)"/>
    <rect x="17" y="36" width="66" height="42" rx="7" fill="url(#m-leather)"/><path d="M17 49 H83" /><path d="M17 43 a7 7 0 0 1 7 -7 h52 a7 7 0 0 1 7 7 v6 h-66z" fill="url(#m-cream)"/>
    ${[...Array(10)].map((_, i) => `<path d="M${22 + i * 6.3} 58 v14" stroke="#6b5563" stroke-width=".8" opacity=".6"/>`).join('')}
    <circle cx="50" cy="60" r="17" fill="url(#m-brass)"/><circle cx="50" cy="60" r="12" fill="url(#m-glass)"/><circle cx="50" cy="60" r="6" fill="#1f2d3a" stroke-width="1"/></g>
    <circle cx="45.5" cy="55.5" r="3.4" fill="#fff" opacity=".75"/>${HL('M24 40 H40')}`,
  gallery: () => `<g ${O}><rect x="15" y="17" width="70" height="66" rx="3" fill="url(#m-brass)"/><rect x="20" y="22" width="60" height="56" rx="2" fill="none" stroke-width="1" opacity=".6"/>
    <svg x="24" y="26" width="52" height="48" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">${miniScene(false)}</svg><rect x="24" y="26" width="52" height="48" fill="none"/>
    ${[[17, 19], [83, 19], [17, 81], [83, 81]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="url(#m-butter)"/>`).join('')}</g>${HL('M20 21 H44')}`,
  settings: () => `<g ${O}><path d="${gear(42, 44, 24, 10)}" fill="url(#m-brass)"/><circle cx="42" cy="44" r="10" fill="url(#m-cream)"/><circle cx="42" cy="44" r="3.5" fill="${C.ink}"/>
    <path d="${gear(69, 69, 15, 8)}" fill="url(#m-rose)"/><circle cx="69" cy="69" r="6" fill="url(#m-cream)"/><circle cx="69" cy="69" r="2.2" fill="${C.ink}"/></g>
    ${smallFlower(42, 44, 6, C.rose)}`,
  clock: () => `<g ${O}><path d="M50 24 C 30 10 12 20 16 42" fill="none" stroke="#8f89a3" stroke-width="2.6" stroke-dasharray="3.5 2.2"/>
    <circle cx="50" cy="19" r="4.2" fill="none" stroke-width="2"/><rect x="45" y="22" width="10" height="8" rx="2" fill="url(#m-brass)"/>
    <circle cx="50" cy="57" r="28" fill="url(#m-brass)"/><circle cx="50" cy="57" r="22" fill="url(#m-cream)"/>
    ${[...Array(12)].map((_, i) => { const a = i * 30 * Math.PI / 180; return `<path d="M${f(50 + Math.sin(a) * 18.5)} ${f(57 - Math.cos(a) * 18.5)} L${f(50 + Math.sin(a) * 20.5)} ${f(57 - Math.cos(a) * 20.5)}" stroke-width="${i % 3 ? 1 : 2}"/>`; }).join('')}
    <path d="M50 57 L50 42M50 57 L61 62" stroke-width="2"/><circle cx="50" cy="57" r="2" fill="${C.ink}"/></g>${smallFlower(50, 69, 5, C.rose)}${HL('M30 44 Q34 37 40 34')}`,
  calendar: () => `<g ${O}><rect x="21" y="25" width="58" height="56" rx="5" fill="url(#m-cream)"/><path d="M21 30 a5 5 0 0 1 5 -5 h48 a5 5 0 0 1 5 5 v12 h-58z" fill="url(#m-rose)"/>
    <rect x="32" y="18" width="6" height="12" rx="3" fill="url(#m-brass)"/><rect x="62" y="18" width="6" height="12" rx="3" fill="url(#m-brass)"/></g>
    <text x="50" y="39" font-family="PF" font-size="9" font-weight="600" text-anchor="middle" fill="#fff8ef" letter-spacing="2">DEC</text>
    <text x="48" y="72" font-family="PF" font-size="30" text-anchor="middle" fill="${C.ink}">15</text>${leafI(68, 76, 12, -60)}${leafI(68, 76, 10, -120)}${smallFlower(70, 66, 5, C.lav)}`,
  contacts: () => `<g ${O}><circle cx="50" cy="19" r="3.6" fill="none" stroke-width="1.8"/><path d="M43 22 q7 -6 14 0 l-7 5z" fill="url(#m-rose)" stroke-width="1"/>
    <ellipse cx="50" cy="54" rx="26" ry="31" fill="url(#m-brass)"/>${[...Array(22)].map((_, i) => { const a = i / 22 * Math.PI * 2; return `<circle cx="${f(50 + Math.cos(a) * 22.5)}" cy="${f(54 + Math.sin(a) * 27.5)}" r="1.4" fill="#fff4d6" stroke="none"/>`; }).join('')}
    <ellipse cx="50" cy="54" rx="18.5" ry="23.5" fill="url(#m-rose)"/></g>
    <path d="M44 74 Q42 66 46 62 Q41 60 42 56 L40 54 Q42 52 41 50 Q40 41 48 37 Q57 34 60 42 Q63 48 59 54 Q61 60 57 64 Q59 70 57 76 Z" fill="#fbf1e4"/><circle cx="57" cy="40" r="4.6" fill="#fbf1e4"/>`,
  internet: () => `<g ${O}><path d="M24 43 A26 26 0 0 0 70 66" fill="none" stroke="#8f89a3" stroke-width="3.2"/><circle cx="47" cy="44" r="21" fill="url(#m-sky)"/>
    <path d="M34 33 q6 -7 13 -3 q4 5 -2 9 q-7 2 -5 9 q-7 0 -7 -7z" fill="url(#m-sage)" stroke-width="1"/><path d="M51 46 q9 -2 11 4 q0 9 -8 11 q-5 -6 -3 -15z" fill="url(#m-sage)" stroke-width="1"/>
    <ellipse cx="47" cy="44" rx="9" ry="21" fill="none" stroke-width=".8" opacity=".5"/><path d="M26 44 H68" stroke-width=".8" opacity=".5"/>
    <rect x="45" y="68" width="5" height="8" fill="url(#m-brass)"/><ellipse cx="48" cy="79" rx="16" ry="4.5" fill="url(#m-wood)"/></g>${HL('M35 30 Q40 26 46 25')}`,
  store: () => `<g ${O}>${leafI(28, 46, 14, -140)}${leafI(72, 44, 14, -40)}
    ${[[34, 37], [60, 31]].map(([x, y]) => { let p = ''; for (let i = 0; i < 10; i++) p += `<ellipse cx="${x + 4.2}" cy="${y}" rx="4" ry="1.6" transform="rotate(${i * 36} ${x} ${y})" fill="#fffdf6" stroke-width=".7"/>`; return p + `<circle cx="${x}" cy="${y}" r="2.6" fill="url(#m-butter)" stroke-width=".8"/>`; }).join('')}
    <circle cx="48" cy="38" r="7" fill="url(#m-rose)"/><path d="M46 38 a2 2 0 1 1 4 0 a4 4 0 1 1 -7 1" fill="none" stroke-width=".9"/><circle cx="68" cy="44" r="5.5" fill="url(#m-lav)"/>
    <path d="M23 52 Q50 12 77 52" fill="none" stroke="#6b5563" stroke-width="6"/><path d="M23 52 Q50 12 77 52" fill="none" stroke="#b49aa6" stroke-width="3.4"/>
    <path d="M20 54 H80 L72 81 H28 Z" fill="url(#m-wood)"/>${[60, 66, 72, 78].map((y) => `<path d="M${21 + (y - 54) * 0.3} ${y} H${79 - (y - 54) * 0.3}" stroke-width=".9" opacity=".6"/>`).join('')}${[30, 38, 46, 54, 62, 70].map((x) => `<path d="M${x} 56 v24" stroke-width=".9" opacity=".35"/>`).join('')}
    <rect x="17" y="50" width="66" height="7" rx="3.5" fill="url(#m-wood)"/><path d="M22 62 q-6 4 -2 10 M22 62 q-8 -1 -9 6" fill="none" stroke="${C.roseDeep}" stroke-width="2.2"/></g>`,
  music: () => `<g ${O}><rect x="18" y="62" width="48" height="18" rx="2" fill="url(#m-wood)"/><rect x="24" y="67" width="36" height="9" rx="1" fill="none" stroke-width="1" opacity=".6"/>
    <ellipse cx="42" cy="61" rx="20" ry="4.5" fill="url(#m-dark)"/><ellipse cx="42" cy="61" rx="5" ry="1.4" fill="url(#m-rose)" stroke-width=".8"/>
    <path d="M42 59 L42 50 Q44 44 52 44" fill="none" stroke="#8f89a3" stroke-width="2.8"/>
    <path d="M50 47 L64 29 L71 37 L54 51Z" fill="url(#m-brass)"/><ellipse cx="72" cy="28" rx="13" ry="16" transform="rotate(42 72 28)" fill="url(#m-brass)"/><ellipse cx="73" cy="27" rx="8" ry="10.5" transform="rotate(42 73 27)" fill="#9690aa"/></g>
    <g fill="${C.ink}"><circle cx="24" cy="44" r="3"/><path d="M26.6 44 V30 l8 -3" fill="none" stroke="${C.ink}" stroke-width="1.6"/></g>${HL('M66 20 Q70 16 76 16')}`,
  notes: () => `<g ${O}><path d="M30 60 H62 L66 80 H26 Z" fill="url(#m-glass)"/><rect x="38" y="52" width="16" height="9" rx="2" fill="url(#m-glass)"/><rect x="36" y="66" width="20" height="9" rx="1" fill="url(#m-cream)" stroke-width="1"/>
    <path d="M46 56 Q52 30 82 13 Q76 38 50 56 Z" fill="url(#m-cream)"/><path d="M46 58 L80 15" fill="none" stroke-width="1.2"/>
    ${[0, 1, 2, 3, 4].map((i) => `<path d="M${54 + i * 5} ${46 - i * 6} l${5 - i * 0.5} -2" fill="none" stroke-width=".8" opacity=".6"/>`).join('')}</g>
    <text x="46" y="73" font-family="CV" font-size="7" text-anchor="middle" fill="${C.ink}">ink</text>${HL('M33 63 L31 75')}`,
  mail: () => `<g ${O}><rect x="13" y="28" width="74" height="48" rx="3" fill="url(#m-paper)"/>
    <path d="${perforated(60, 33, 20, 24, 4)}" fill="#fffdf8" stroke-width=".8"/><rect x="63" y="36" width="14" height="18" fill="url(#m-rose)" stroke-width=".8"/>
    <circle cx="53" cy="44" r="8.5" fill="none" stroke-width="1" opacity=".55"/><path d="M42 40 q4 -2 8 0 t8 0M42 48 q4 -2 8 0 t8 0" fill="none" stroke-width=".9" opacity=".55"/>
    ${[60, 66, 72].map((y, i) => `<path d="M24 ${y} H${58 - i * 8}" stroke-width="1.3" opacity=".55"/>`).join('')}</g>
    ${smallFlower(70, 45, 5, C.cream)}<text x="23" y="52" font-family="CV" font-size="11" fill="${C.roseDeep}">to: you</text>`,
  maps: () => `<g ${O}><path d="M24 25 H76 V79 H24 Z" fill="url(#m-paper)"/><rect x="15" y="22" width="12" height="60" rx="6" fill="url(#m-kraft)"/><rect x="73" y="22" width="12" height="60" rx="6" fill="url(#m-kraft)"/>
    <path d="M32 70 Q38 52 50 58 T64 34" fill="none" stroke="${C.roseDeep}" stroke-width="2" stroke-dasharray="3 3"/><path d="M60 30 l8 8 M68 30 l-8 8" stroke="${C.roseDeep}" stroke-width="2.4"/>
    <path d="M30 40 l4 -7 4 7z M36 44 l4 -7 4 7z" fill="url(#m-sage)" stroke-width=".8"/><path d="M52 72 q6 -6 12 0" fill="none" stroke="#7c9db2" stroke-width="1.6"/></g>
    <g transform="translate(62 64)"><path d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2Z" fill="url(#m-butter)" stroke="${C.ink}" stroke-width=".8"/></g>`,
  calculator: () => `<g ${O}><rect x="16" y="22" width="68" height="58" rx="5" fill="none" stroke="#6b5563" stroke-width="7"/><rect x="16" y="22" width="68" height="58" rx="5" fill="none" stroke="#b49aa6" stroke-width="4"/>
    ${[34, 45, 56, 67].map((y) => `<path d="M20 ${y} H80" stroke="#8f89a3" stroke-width="1.4"/>`).join('')}
    ${[[34, [26, 33, 40, 62]], [45, [26, 50, 57, 64]], [56, [26, 33, 58, 72]], [67, [40, 47, 54, 72]]].map(([y, xs], r) => xs.map((x) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="4.4" fill="url(#m-${['rose', 'sage', 'butter', 'sky'][r]})" stroke-width="1"/>`).join('')).join('')}</g>`,
  files: () => `<g ${O}><rect x="27" y="22" width="40" height="32" rx="1" fill="url(#m-cream)" transform="rotate(-7 47 38)"/><rect x="33" y="20" width="40" height="32" rx="1" fill="url(#m-paper)" transform="rotate(6 53 36)"/>
    <path d="M17 34 H39 L45 40 H83 V79 H17Z" fill="url(#m-kraft)"/><path d="M17 46 H83 V79 H17Z" fill="url(#m-kraft)"/>
    <rect x="46" y="46" width="8" height="33" fill="url(#m-rose)" stroke-width="1"/><path d="M50 52 q-12 -10 -12 0 q0 6 12 0 q12 -10 12 0 q0 6 -12 0z" fill="url(#m-rose)" stroke-width="1"/></g>`,
  weather: () => `<g ${O}><g fill="none" stroke-width="4.5"><path d="M18 74 A32 32 0 0 1 82 74" stroke="${C.rose}"/><path d="M24 74 A26 26 0 0 1 76 74" stroke="${C.butter}"/><path d="M30 74 A20 20 0 0 1 70 74" stroke="${C.sage}"/></g>
    <circle cx="33" cy="36" r="11" fill="url(#m-butter)"/>${[...Array(8)].map((_, i) => { const a = i * 45 * Math.PI / 180; return `<path d="M${f(33 + Math.cos(a) * 14)} ${f(36 + Math.sin(a) * 14)} L${f(33 + Math.cos(a) * 18)} ${f(36 + Math.sin(a) * 18)}" stroke-width="1.6"/>`; }).join('')}
    <path d="M42 76 a10 10 0 0 1 3 -19 a14 14 0 0 1 27 -4 a10 10 0 0 1 9 23 z" fill="url(#m-cream)"/></g>${HL('M50 57 Q54 52 60 51')}`,
  video: () => `<g ${O}><path d="M50 28 L36 13 M50 28 L64 13" fill="none" stroke-width="1.6"/><circle cx="36" cy="13" r="2.5" fill="url(#m-brass)"/><circle cx="64" cy="13" r="2.5" fill="url(#m-brass)"/>
    <rect x="16" y="27" width="68" height="50" rx="9" fill="url(#m-wood)"/><rect x="22" y="33" width="42" height="38" rx="9" fill="url(#m-sage)"/>
    <circle cx="73" cy="43" r="4.5" fill="url(#m-brass)"/><circle cx="73" cy="55" r="4.5" fill="url(#m-brass)"/>${[64, 67, 70].map((y) => `<path d="M68 ${y} H78" stroke-width="1"/>`).join('')}
    <path d="M24 77 l-3 5 M76 77 l3 5" stroke-width="2"/><path d="M38 44 v16 l13 -8z" fill="#fffaf0"/></g>${HL('M27 37 Q30 35 36 35')}`,
  chat: () => `<g ${O}><path d="M43 30 q-6 -8 0 -15 M55 30 q6 -8 0 -15" fill="none" stroke-width="1.2" opacity=".55"/><path d="M50 18 c-4 -2.5 -5 -5 -3.6 -6.6 a2 2 0 0 1 3.6 .4 a2 2 0 0 1 3.6 -.4 c1.4 1.6 .4 4.1 -3.6 6.6z" fill="url(#m-rose)" stroke-width=".8"/>
    <ellipse cx="50" cy="75" rx="31" ry="7" fill="url(#m-cream)"/><path d="M73 48 q13 0 11 11 q-2 9 -13 7" fill="none" stroke-width="5.5"/><path d="M73 48 q13 0 11 11 q-2 9 -13 7" fill="none" stroke="#fffaf0" stroke-width="2.6"/>
    <path d="M25 41 h50 q-2 29 -25 31 q-23 -2 -25 -31z" fill="url(#m-cream)"/><ellipse cx="50" cy="41" rx="25" ry="4.5" fill="url(#m-tea)"/>
    <path d="M27 49 H73" stroke="${C.rose}" stroke-width="3"/></g>${smallFlower(40, 58, 5.5, C.rose)}${smallFlower(58, 60, 4.5, C.lav)}${leafI(46, 63, 8, 20)}`,
  book: () => `<g ${O}><rect x="18" y="63" width="64" height="15" rx="2" fill="url(#m-sage)"/><path d="M26 63 v15M74 63 v15" stroke="#f4f2f8" stroke-width="1.6"/>
    <g transform="rotate(-4 50 55)"><rect x="23" y="48" width="56" height="15" rx="2" fill="url(#m-rose)"/><path d="M31 48 v15M71 48 v15" stroke="#f4f2f8" stroke-width="1.6"/></g>
    <g transform="rotate(3 50 40)"><rect x="20" y="33" width="58" height="15" rx="2" fill="url(#m-butter)"/><path d="M28 33 v15M70 33 v15" stroke="#8f89a3" stroke-width="1.6"/><path d="M78 36 v14 l-3 -3 -3 3 v-14" fill="url(#m-rose)" stroke-width=".8"/></g></g>
    <path d="M56 30 Q58 22 64 18" fill="none" stroke="${C.ink}" stroke-width="1"/>${leafI(58, 27, 8, -60)}${smallFlower(64, 18, 6, C.cream)}`,
  health: () => `<g ${O}><path d="M30 14 Q50 34 70 14" fill="none" stroke="#8f89a3" stroke-width="2.2" stroke-dasharray="2.5 2"/><circle cx="50" cy="29" r="3.5" fill="none" stroke-width="1.8"/>
    <path d="M50 84 C 20 64 16 44 30 37 C 40 32 47 38 50 43 C 53 38 60 32 70 37 C 84 44 80 64 50 84Z" fill="url(#m-brass)"/>
    <path d="M50 76 C 28 62 25 48 35 43 C 42 40 47 44 50 48 C 53 44 58 40 65 43 C 75 48 72 62 50 76Z" fill="url(#m-rose)"/></g>${smallFlower(50, 58, 6, C.cream)}${HL('M30 44 Q32 40 37 39')}`,
  games: () => `<g ${O}>${[-18, 0, 18].map((a, i) => `<g transform="rotate(${a} 50 78)"><rect x="35" y="24" width="30" height="44" rx="3" fill="url(#m-cream)"/>${i === 2 ? '' : `<path d="M41 30 h4" stroke-width="1"/>`}</g>`).join('')}</g>
    <g transform="rotate(18 50 78)"><text x="40" y="35" font-family="PF" font-size="9" fill="${C.roseDeep}">A</text><path d="M50 56 c-7 -4.5 -9 -9 -6.5 -11.5 a3.6 3.6 0 0 1 6.5 1 a3.6 3.6 0 0 1 6.5 -1 c2.5 2.5 .5 7 -6.5 11.5z" fill="url(#m-rose)" stroke="${C.ink}" stroke-width="1"/></g>`,
};
const LABEL = {
  phone: 'Phone', messages: 'Messages', camera: 'Camera', gallery: 'Gallery', settings: 'Settings', clock: 'Clock', calendar: 'Calendar',
  contacts: 'Contacts', internet: 'Internet / Chrome', store: 'Play Store / Galaxy Store', music: 'Music / Spotify', notes: 'Samsung Notes',
  mail: 'Email / Gmail', maps: 'Maps', calculator: 'Calculator', files: 'My Files', weather: 'Weather', video: 'YouTube', chat: 'WhatsApp',
  book: 'Books / Quran', health: 'Samsung Health', games: 'Game Launcher',
};
const TILE = { phone: C.lav, messages: C.blush, camera: C.sky, gallery: C.peach, settings: C.parch, clock: C.sky, calendar: C.blush, contacts: C.peach, internet: C.lav, store: C.parch, music: C.lav, notes: C.peach, mail: C.sky, maps: C.blush, calculator: C.parch, files: C.lav, weather: C.sky, video: C.peach, chat: C.lav, book: C.blush, health: C.peach, games: C.sky };

function iconPage(name, set) {
  const bg = set === 'linen' ? `<rect x="2" y="2" width="96" height="96" rx="24" fill="url(#m-paper)"/>`
    : set === 'garden' ? `<rect x="2" y="2" width="96" height="96" rx="24" fill="${TILE[name]}"/><rect x="2" y="2" width="96" height="96" rx="24" fill="url(#ging)"/>`
      : `<rect x="2" y="2" width="96" height="96" rx="24" fill="${C.night1}"/><rect x="2" y="2" width="96" height="96" rx="24" fill="url(#m-dark)" opacity=".25"/>`;
  const lace = set === 'night'
    ? `<rect x="7" y="7" width="86" height="86" rx="20" fill="none" stroke="#c3bcd6" stroke-width="1" opacity=".7"/><rect x="10" y="10" width="80" height="80" rx="17" fill="none" stroke="#c3bcd6" stroke-width=".5" stroke-dasharray="1 2" opacity=".6"/>`
    : `<rect x="6.5" y="6.5" width="87" height="87" rx="20.5" fill="none" stroke="#fffdf8" stroke-width="3" stroke-dasharray="0 5.4" stroke-linecap="round"/><rect x="10.5" y="10.5" width="79" height="79" rx="17" fill="none" stroke="${set === 'linen' ? C.sage : '#fffdf8'}" stroke-width=".7" stroke-dasharray="2 1.6" opacity=".9"/>`;
  return `<!doctype html><html><head><style>${FONT}body{width:512px;height:512px;background:transparent}svg{display:block}
    .g{position:absolute;inset:0;border-radius:24%;background:${GRAIN(0.3)};background-size:180px;mix-blend-mode:multiply;opacity:.8;clip-path:inset(1% round 24%)}</style></head><body>
    <svg viewBox="0 0 100 100" width="512" height="512">${DEFS(0.28)}${bg}${lace}<g transform="translate(5 6) scale(.9)" filter="url(#ds)">${ICON[name]()}</g></svg><div class="g"></div></body></html>`;
}

// ---------- keyboard backgrounds (360x250 drawn, 1440x1000 saved) ----------
function keyboard(kind) {
  const dark = kind === 'twilight';
  const B = makeBotany(dark ? '#d9cfb9' : C.ink, { lw: 0.6 });
  let deco = '';
  if (kind === 'garden') deco = `<rect width="360" height="250" fill="url(#gingSage)"/>` + B.fern(-6, 262, 130, 38) + B.foxglove(18, 262, 110, 18) + B.lavender(36, 262, 90, 10) + B.fern(366, 262, 120, -38) + B.rose(334, 130, 10) + B.rose(318, 150, 7, C.blush) + B.sprig(350, 262, 110, -25, C.sage, 0) + B.butterfly(300, 40, 8, C.lav) + B.wisteria(250, 0, 60, 11) + B.wisteria(272, 0, 80, 12);
  if (kind === 'linen') deco = doily(180, 125, 110, 'kd').replace(/height="800"/, 'height="250"') + B.rose(70, 40, 8) + B.daisy(300, 210, 10) + B.lavender(330, 250, 80, -12) + B.sprig(30, 250, 90, 20, C.sage, 5);
  if (kind === 'twilight') { const r = rng(17); for (let i = 0; i < 50; i++) deco += `<circle cx="${f(r() * 360)}" cy="${f(r() * 250)}" r="${f(0.3 + r() * 0.8)}" fill="${C.cream}" opacity="${f(0.3 + r() * 0.5)}"/>`; deco += `<path d="M300 40 a18 18 0 1 0 8 28 a14 14 0 1 1 -8 -28z" fill="${C.cream}" opacity=".9"/>` + B.fern(0, 262, 120, 35) + B.foxglove(22, 262, 100, 15, C.lav) + B.sprig(360, 262, 100, -35, C.sageDeep, 5); for (let i = 0; i < 18; i++) { const x = r() * 360, y = r() * 250; deco += `<circle cx="${f(x)}" cy="${f(y)}" r="3" fill="#ffd98a" opacity=".15"/><circle cx="${f(x)}" cy="${f(y)}" r=".8" fill="#ffe7a8"/>`; } }
  return page(deco, dark ? `radial-gradient(ellipse 80% 60% at 50% 40%, ${C.night1}, ${C.night0})` : linenBG, 360, 250, dark);
}

// ---------- previews ----------
const dataURL = (p) => 'data:image/png;base64,' + b64file(p);
const P = (f2) => dataURL(path.join(OUT, f2));
function frame(inner, bg) { return `<div class="ph" style="background-image:url(${bg})"><div class="cam"></div>${inner}</div>`; }
const PREVIEW_CSS = `body{display:flex;gap:56px;align-items:center;justify-content:center;font-family:PF,serif}
  .ph{width:360px;height:800px;border-radius:44px;position:relative;overflow:hidden;background-size:cover;box-shadow:0 0 0 10px #2b2420,0 0 0 11px #555,0 40px 70px -25px rgba(60,40,20,.6)}
  .cam{position:absolute;top:12px;left:174px;width:12px;height:12px;border-radius:50%;background:#000;z-index:3}
  .sb{position:absolute;top:13px;left:28px;right:28px;display:flex;justify-content:space-between;font-size:13px}
  .app{display:flex;flex-direction:column;align-items:center;gap:4px} .app img{width:60px;height:60px} .app span{font-size:11.5px;text-shadow:0 1px 2px rgba(255,250,240,.6)}
  .dark .app span{text-shadow:0 1px 2px rgba(0,0,0,.6)}
  .abs{position:absolute} .w img{display:block;width:100%}`;
function homeScreen(set, wall, dark) {
  const ink = dark ? C.paper : C.ink;
  const app = (n) => `<div class="app"><img src="${P(`icons/${set}/${n}.png`)}"><span style="color:${ink}">${LABEL[n].split(' / ')[0].replace('Samsung ', '')}</span></div>`;
  const row = (ns, top) => `<div class="abs" style="top:${top}px;left:12px;right:12px;display:grid;grid-template-columns:repeat(4,1fr)">${ns.map(app).join('')}</div>`;
  return frame(`<div class="sb" style="color:${ink}"><span>9:41</span><span>86%</span></div>
    <div class="abs w" style="top:52px;left:14px;width:332px"><img src="${P('widgets/quote.png')}"></div>
    ${row(['calendar', 'clock', 'weather', 'notes'], 222)}
    <div class="abs w" style="top:318px;left:14px;width:160px"><img src="${P(`widgets/${dark ? 'night' : 'photo'}.png`)}"></div>
    <div class="abs" style="top:318px;left:184px;right:12px;display:grid;grid-template-columns:repeat(2,1fr);row-gap:10px">${['music', 'book', 'gallery', 'store'].map(app).join('')}</div>
    ${row(['mail', 'maps', 'files', 'settings'], 490)}
    <div class="abs" style="bottom:34px;left:12px;right:12px;display:grid;grid-template-columns:repeat(4,1fr)">${['phone', 'chat', 'internet', 'camera'].map((n) => `<div class="app"><img src="${P(`icons/${set}/${n}.png`)}"></div>`).join('')}</div>`, P(`wallpapers/${wall}.png`));
}
function lockScreen(wall, dark) {
  const ink = dark ? C.paper : C.ink;
  return frame(`<div class="sb" style="color:${ink}"><span></span><span>86%</span></div>
    <div class="abs" style="top:100px;left:0;right:0;text-align:center;color:${ink}"><div style="font-size:15px;font-style:italic">Tuesday, 15 December</div><div style="font-size:96px;line-height:1">9:41</div></div>`, P(`wallpapers/${wall}.png`));
}
function previewPage(phones, bg, cls = '') {
  return `<!doctype html><html><head><style>${FONT}${PREVIEW_CSS} body{width:${phones.length * 416 + 80}px;height:880px;background:${bg}}</style></head><body class="${cls}">${phones.join('')}</body></html>`;
}
const UI = { // plain line symbols, like the real quick panel and Settings
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  plane: '<path d="M10.5 3.5a1.5 1.5 0 0 1 3 0V9l7 4v2l-7-2v5l2 1.5V21l-3.5-1-3.5 1v-1.5l2-1.5v-5l-7 2v-2l7-4z"/>',
  bt: '<path d="M7 7l10 10-5 4V3l5 4L7 17"/>',
  torch: '<path d="M8 3h8v4l-2 3v11h-4V10L8 7z"/>',
  rotate: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 2 0 4 0a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.6A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10v4"/><rect x="5.5" y="9.5" width="8" height="5" rx="1" fill="currentColor"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const ui = (n, col, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="${col}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="color:${col}">${UI[n]}</svg>`;
function system(dark) {
  const T = dark ? SYS.dark : SYS.light;
  const tile = (n, label, sub, on) => `<div class="qt" style="background:${on ? T.on : T.off};color:${on ? T.onText : T.text}">${ui(n, on ? T.onText : T.text)}<div><b>${label}</b><small style="color:${on ? T.onText : T.sub}">${sub}</small></div></div>`;
  const round = (n, on) => `<span style="background:${on ? T.on : T.off}">${ui(n, on ? T.onText : T.text, 20)}</span>`;
  const row = (n, title, sub, tint) => `<div class="row"><i style="background:${tint}">${ui(n, T.iconInk, 20)}</i><div><b>${title}</b><small>${sub}</small></div></div>`;
  const keys = (s) => `<div class="kr">${[...s].map((k) => `<span>${k}</span>`).join('')}</div>`;
  const appIcon = (n) => `<img src="${P(`icons/${dark ? 'night' : 'linen'}/${n}.png`)}" style="width:34px;height:34px">`;
  return `<!doctype html><html><head><style>${FONT}${PREVIEW_CSS}
    body{width:1330px;height:880px;background:${T.page};color:${T.text}} .ph{background:${T.bg}}
    .wall{position:absolute;inset:0;background-size:cover;filter:blur(14px) brightness(${dark ? 0.55 : 1.04});transform:scale(1.1)}
    .qp{position:absolute;top:40px;left:12px;right:12px;padding:16px 14px;border-radius:30px;background:${T.panel}}
    .top{display:flex;justify-content:space-between;align-items:baseline;padding:0 6px 12px} .top b{font-size:30px;font-weight:400} .top small{font-size:13px;color:${T.sub}}
    .rd{display:flex;justify-content:space-between;padding:0 4px 12px} .rd span{width:50px;height:50px;border-radius:50%;display:grid;place-items:center}
    .qg{display:grid;grid-template-columns:1fr 1fr;gap:9px} .qt{border-radius:20px;padding:12px;display:flex;gap:10px;align-items:center}
    .qt b{display:block;font-size:14px;font-weight:500} .qt small{font-size:11.5px}
    .bar{height:36px;border-radius:18px;background:${T.off};margin-top:12px;position:relative;overflow:hidden;display:flex;align-items:center;padding-left:12px}
    .bar::before{content:'';position:absolute;left:0;top:0;bottom:0;width:62%;background:${T.on};border-radius:18px}
    .bar svg{position:relative}
    .note{margin-top:10px;border-radius:22px;background:${T.card};padding:12px 14px;font-size:13px;display:flex;gap:12px;align-items:center} .note b{display:block;font-size:14px}
    .hd{padding:64px 24px 16px;font-size:34px} .hd small{display:block;font-size:13px;font-style:italic;color:${T.sub}}
    .card{margin:0 14px 12px;border-radius:24px;background:${T.card};padding:4px 0}
    .row{display:flex;gap:14px;align-items:center;padding:11px 14px;border-bottom:1px solid ${T.line}} .row:last-child{border:0}
    .row i{width:36px;height:36px;border-radius:12px;display:grid;place-items:center}
    .row b{display:block;font-weight:500;font-size:15px} .row small{font-size:12px;color:${T.sub}}
    .chat{padding:60px 18px 0;display:flex;flex-direction:column;gap:10px;font-size:14px}
    .bub{max-width:72%;padding:10px 14px;border-radius:20px;background:${T.card}} .me{align-self:flex-end;background:${T.on};color:${T.onText}}
    .kb{position:absolute;left:0;right:0;bottom:0;height:300px;background-size:cover;padding:14px 6px 30px}
    .kr{display:flex;justify-content:center;gap:5px;margin-bottom:9px} .kr span{width:30px;height:44px;border-radius:9px;background:${T.key};display:grid;place-items:center;font-size:17px;box-shadow:0 1px 0 rgba(0,0,0,.12)}
    .sp{display:flex;gap:5px;justify-content:center} .sp span{height:44px;border-radius:9px;background:${T.key};display:grid;place-items:center;font-size:13px}
    .input{position:absolute;left:12px;right:12px;bottom:312px;border-radius:22px;background:${T.card};padding:12px 16px;font-size:14px;color:${T.sub}}
  </style></head><body>
    <div class="ph"><div class="wall" style="background-image:url(${P(`wallpapers/${T.wall}.png`)})"></div>
      <div class="qp"><div class="top"><b>9:41</b><small>Tue 15 Dec · 86%</small></div>
        <div class="rd">${round('bt', true)}${round('plane', false)}${round('torch', false)}${round('rotate', true)}${round('lock', false)}</div>
        <div class="qg">${tile('wifi', 'Wi-Fi', 'Home', true)}${tile('bell', 'Sound', 'On', true)}${tile('moon', 'Dark mode', dark ? 'On' : 'Off', dark)}${tile('sun', 'Eye comfort', 'Off', false)}</div>
        <div class="bar">${ui('sun', T.onText, 20)}</div>
        <div class="note">${appIcon('calendar')}<div><b>Calendar · now</b>Literature exam in 3 days. Brew some tea.</div></div>
        <div class="note">${appIcon('chat')}<div><b>Amira</b>see you at the flower market 🌸</div></div>
      </div></div>
    <div class="ph"><div class="hd">Settings<small>a quiet little corner</small></div>
      <div class="card">${row('wifi', 'Connections', 'Wi-Fi · Bluetooth', T.tints[0])}${row('bell', 'Sounds and vibration', 'Ringtone · Volume', T.tints[1])}${row('palette', 'Wallpaper and style', 'Colour palette', T.tints[2])}</div>
      <div class="card">${row('sun', 'Display', 'Dark mode · Font', T.tints[3])}${row('heart', 'Digital wellbeing', 'Screen time', T.tints[4])}${row('battery', 'Battery', '86%', T.tints[5])}</div></div>
    <div class="ph"><div class="chat"><div class="bub">are we still going to the flower market?</div><div class="bub me">yes!! 10am, I’ll bring the basket</div><div class="bub">perfect, tea after 🌸</div></div>
      <div class="input">Message</div>
      <div class="kb" style="background-image:url(${P(`keyboard/${T.kb}.png`)})">${keys('qwertyuiop')}${keys('asdfghjkl')}${keys('⇧zxcvbnm⌫')}
        <div class="sp"><span style="width:60px">123</span><span style="width:30px">,</span><span style="width:150px">space</span><span style="width:30px">.</span><span style="width:60px">↵</span></div></div></div>
  </body></html>`;
}
const SYS = {
  light: { page: '#f0eaf5', bg: C.linen, panel: 'rgba(253,251,255,.86)', card: C.cream, on: C.lavDeep, onText: C.cream, off: C.paper, text: C.ink, sub: '#857597', line: C.paper, iconInk: C.ink, tints: [C.sky, C.lav, C.mint, C.butter, C.blush, C.peach], wall: 'cottage', kb: 'garden', key: 'rgba(253,251,255,.82)' },
  dark: { page: '#16131f', bg: C.night0, panel: 'rgba(30,26,43,.9)', card: '#2b2540', on: C.lavDeep, onText: C.night0, off: '#3a3352', text: C.paper, sub: '#b5aac8', line: '#3a3352', iconInk: C.night0, tints: [C.sky, C.lav, C.mint, C.butter, C.blush, C.peach], wall: 'cottage-night', kb: 'twilight', key: 'rgba(236,230,245,.13)' },
};
function sheet() {
  const names = Object.keys(ICON);
  const row = (set) => names.map((n) => `<figure><img src="${P(`icons/${set}/${n}.png`)}"><figcaption>${LABEL[n]}</figcaption></figure>`).join('');
  return `<!doctype html><html><head><style>${FONT}
    body{width:1180px;padding:44px;background:${C.linen};color:${C.ink};font-family:PF,serif}
    h1{font-family:DS;font-weight:500;font-size:52px;color:${C.roseDeep}} h2{font-weight:500;font-size:22px;margin:24px 0 12px;font-style:italic} p{opacity:.75}
    .g{display:grid;grid-template-columns:repeat(11,1fr);gap:14px 8px;padding:20px;border-radius:22px}
    .n{background:${C.night0};color:${C.paper}} .l{background:${C.paper}}
    figure{display:flex;flex-direction:column;align-items:center;gap:5px;text-align:center} img{width:82px;height:82px} figcaption{font-size:11px}
    .w{display:flex;gap:16px;align-items:flex-start} .w img{height:150px;width:auto}
  </style></head><body>
    <h1>lilac</h1><p>a dreamy lilac phone theme · 22 illustrated icons in three sets · widgets · wallpapers · keyboard</p>
    <h2>Garden icons</h2><div class="g l">${row('garden')}</div>
    <h2>Linen icons</h2><div class="g l">${row('linen')}</div>
    <h2>Night icons</h2><div class="g n">${row('night')}</div>
    <h2>Widgets</h2><div class="w"><img src="${P('widgets/quote.png')}"><img src="${P('widgets/photo.png')}"><img src="${P('widgets/todo.png')}"><img src="${P('widgets/night.png')}"></div>
  </body></html>`;
}

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const d of ['wallpapers', 'icons/garden', 'icons/linen', 'icons/night', 'widgets', 'keyboard', 'previews']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
  const browser = await chromium.launch();
  const shot = async (html, file, w, h, dsf, opts = {}) => {
    const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
    await p.setContent(html, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(OUT, file), ...opts });
    await p.close();
  };
  await shot(page(landscape(false), '#eee6f4'), 'wallpapers/cottage.png', 360, 800, 4);
  await shot(page(landscape(true), '#221c36', 360, 800, true), 'wallpapers/cottage-night.png', 360, 800, 4);
  await shot(journal(), 'wallpapers/journal.png', 360, 800, 4);
  for (const k of ['quote', 'photo', 'todo', 'night']) { const wd = widget(k); await shot(wd.html, `widgets/${k}.png`, wd.w, wd.h, 4, { omitBackground: true }); }
  for (const k of ['garden', 'linen', 'twilight']) await shot(keyboard(k), `keyboard/${k}.png`, 360, 250, 4);
  for (const set of ['garden', 'linen', 'night']) for (const n of Object.keys(ICON)) await shot(iconPage(n, set), `icons/${set}/${n}.png`, 512, 512, 1, { omitBackground: true });
  await shot(previewPage([lockScreen('journal'), homeScreen('garden', 'cottage'), homeScreen('linen', 'cottage')], '#f0eaf5'), 'previews/preview-day.png', 1328, 880, 2);
  await shot(previewPage([lockScreen('cottage-night', true), homeScreen('night', 'cottage-night', true)], '#16131f', 'dark'), 'previews/preview-night.png', 912, 880, 2);
  await shot(system(false), 'previews/system-day.png', 1330, 880, 2);
  await shot(system(true), 'previews/system-night.png', 1330, 880, 2);
  await shot(sheet(), 'previews/icon-sheet.png', 1180, 800, 1, { fullPage: true });
  await browser.close();
  console.log('built', OUT);
})();
