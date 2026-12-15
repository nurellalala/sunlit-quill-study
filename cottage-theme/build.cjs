// Cottagecore / vintage phone theme: pressed-flower wallpapers, hand-drawn icons, previews.
// Run: node cottage-theme/build.cjs   (needs Playwright)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const b64file = (p) => fs.readFileSync(p).toString('base64');
const FONT = `
@font-face{font-family:PF;font-weight:400 900;src:url(data:font/woff2;base64,${b64file(path.join(ROOT, 'assets/fonts/playfairdisplay-latin-normal-400-900.woff2'))}) format('woff2')}
@font-face{font-family:PF;font-style:italic;font-weight:400 900;src:url(data:font/woff2;base64,${b64file(path.join(ROOT, 'assets/fonts/playfairdisplay-latin-italic-400-900.woff2'))}) format('woff2')}
*{margin:0;padding:0;box-sizing:border-box}`;

const C = {
  linen: '#f3ece0', paper: '#e9dfcc', parch: '#ddd0b4', sage: '#9caf88', sageDeep: '#5f7356', moss: '#3f4d38',
  rose: '#d4a5a5', roseDeep: '#b07a7a', blush: '#ecd0c8', butter: '#e8d49a', lav: '#b9a7c9', lavDeep: '#8a76a3',
  tea: '#c9a27e', peach: '#ecc2a6', mint: '#bcd2c0', sky: '#b8cbd6', cream: '#fffaf0', ink: '#4a3b30',
  night0: '#1f271d', night1: '#2f3a2c',
};

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
const f = (n) => n.toFixed(1);

const GRAIN = (op, freq = 0.85) => `url("data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.35 0 0 0 0 0.27 0 0 0 0 0.18 0 0 0 ${op} 0'/></filter><rect width='300' height='300' filter='url(#n)'/></svg>`)}")`;

// SVG filters: "wc" wobbles fills like watercolour, "ink" roughens lines a touch.
const DEFS = `<defs>
  <filter id="wc" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.5"/><feGaussianBlur stdDeviation=".35"/></filter>
  <filter id="ink" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="1" seed="9"/><feDisplacementMap in="SourceGraphic" scale="1"/></filter>
</defs>`;

// ---------- botanical pieces (they return SVG strings) ----------
function makeBotany(ink, opts = {}) {
  const lw = opts.lw || 0.7;
  const S = (d, w = lw) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" filter="url(#ink)"/>`;
  // fill offset a little from its outline, like an old two-colour print
  const F = (shape, col, op = 0.6) => `<g filter="url(#wc)" transform="translate(.7 .6)" opacity="${op}" fill="${col}">${shape}</g>`;
  const leafD = (L, W) => `M0 0 Q ${f(L * 0.45)} ${f(-W)} ${f(L)} 0 Q ${f(L * 0.45)} ${f(W)} 0 0Z`;
  const leaf = (x, y, L, ang, col) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${F(`<path d="${leafD(L, L * 0.32)}"/>`, col, 0.55)}${S(leafD(L, L * 0.32))}${S(`M0 0 L${f(L * 0.8)} 0`, lw * 0.6)}</g>`;
  const daisy = (x, y, r, petal = C.cream) => {
    let p = '', o = '';
    for (let i = 0; i < 13; i++) {
      const a = i * 360 / 13;
      p += `<ellipse cx="${f(r * 0.55)}" cy="0" rx="${f(r * 0.48)}" ry="${f(r * 0.17)}" transform="rotate(${f(a)})"/>`;
      o += `<ellipse cx="${f(r * 0.55)}" cy="0" rx="${f(r * 0.48)}" ry="${f(r * 0.17)}" transform="rotate(${f(a)})" fill="none" stroke="${ink}" stroke-width="${lw * 0.8}"/>`;
    }
    return `<g transform="translate(${f(x)} ${f(y)})"><g fill="${petal}" opacity=".95">${p}</g><g filter="url(#ink)">${o}</g>${F(`<circle r="${f(r * 0.27)}"/>`, C.butter, 0.95)}<circle r="${f(r * 0.27)}" fill="none" stroke="${ink}" stroke-width="${lw}"/></g>`;
  };
  const five = (x, y, r, col) => { // wild rose / forget-me-not
    let p = '';
    for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180; p += `<circle cx="${f(Math.cos(a) * r * 0.5)}" cy="${f(Math.sin(a) * r * 0.5)}" r="${f(r * 0.48)}"/>`; }
    return `<g transform="translate(${f(x)} ${f(y)})">${F(p, col, 0.75)}<g fill="none" stroke="${ink}" stroke-width="${lw * 0.8}" filter="url(#ink)">${p}</g><circle r="${f(r * 0.18)}" fill="${C.butter}" stroke="${ink}" stroke-width="${lw * 0.6}"/></g>`;
  };
  const stem = (x0, y0, x1, y1, bend) => S(`M${f(x0)} ${f(y0)} Q ${f((x0 + x1) / 2 + bend)} ${f((y0 + y1) / 2)} ${f(x1)} ${f(y1)}`);
  const lavender = (x, y, h, ang, col = C.lav) => {
    let buds = '', out = '';
    for (let i = 0; i < 9; i++) {
      const t = 0.55 + i * 0.05, by = -h * t, side = i % 2 ? 1 : -1;
      const e = `<ellipse cx="${f(side * 1.6)}" cy="${f(by)}" rx="1.6" ry="2.6" transform="rotate(${side * 25} ${f(side * 1.6)} ${f(by)})"/>`;
      buds += e; out += e;
    }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 Q 2 ${f(-h / 2)} 0 ${f(-h)}`)}${F(buds, col, 0.8)}<g fill="none" stroke="${ink}" stroke-width="${lw * 0.6}">${out}</g></g>`;
  };
  const fern = (x, y, L, ang, col = C.sage) => {
    let s = '';
    for (let i = 1; i < 14; i++) {
      const t = i / 14, l = L * 0.22 * (1 - t * 0.85);
      s += leaf(0, -L * t, l, -70 + t * 20, col) + leaf(0, -L * t, l, -110 - t * 20, col);
    }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 L0 ${f(-L)}`)}${s}</g>`;
  };
  const sprig = (x, y, L, ang, col, r) => { // stem with alternating leaves
    let s = '';
    for (let i = 1; i < 7; i++) { const t = i / 7; s += leaf(0, -L * t, L * 0.18, i % 2 ? -45 : -135, col); }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 Q 3 ${f(-L / 2)} 0 ${f(-L)}`)}${s}${r ? five(0, -L, r, C.rose) : ''}</g>`;
  };
  const berries = (x, y, L, ang) => {
    let s = '';
    for (let i = 0; i < 5; i++) { const bx = (i - 2) * 4, by = -L - Math.abs(i - 2) * -3; s += S(`M0 ${f(-L * 0.6)} L${f(bx)} ${f(by)}`, lw * 0.6) + F(`<circle cx="${f(bx)}" cy="${f(by)}" r="2.4"/>`, C.roseDeep, 0.85) + `<circle cx="${f(bx)}" cy="${f(by)}" r="2.4" fill="none" stroke="${ink}" stroke-width="${lw * 0.6}"/>`; }
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})">${S(`M0 0 L0 ${f(-L * 0.6)}`)}${s}</g>`;
  };
  return { leaf, daisy, five, stem, lavender, fern, sprig, berries, S, F };
}

// A pressed bouquet that grows from (ox, oy) across a spread of angles.
function meadow(B, ox, oy, spread, seed, count, scale = 1) {
  const r = rng(seed); let back = '', front = '';
  for (let i = 0; i < count; i++) {
    const ang = -spread / 2 + spread * (i + r() * 0.6) / count, L = (70 + r() * 110) * scale;
    const x = ox + (r() - 0.5) * 30, k = i % 6;
    const tip = (len) => { const a = (ang - 90) * Math.PI / 180; return [x + Math.cos(a) * len, oy + Math.sin(a) * len]; };
    if (k === 0) back += B.fern(x, oy, L, ang);
    else if (k === 1) back += B.lavender(x, oy, L * 0.9, ang);
    else if (k === 2) { const [tx, ty] = tip(L); front += B.S(`M${f(x)} ${f(oy)} L${f(tx)} ${f(ty)}`) + B.leaf(...tip(L * 0.4), 14 * scale, ang - 130, C.sage) + B.daisy(tx, ty, 11 * scale); }
    else if (k === 3) back += B.sprig(x, oy, L * 0.8, ang, C.sageDeep, 0);
    else if (k === 4) { const [tx, ty] = tip(L * 0.75); front += B.S(`M${f(x)} ${f(oy)} L${f(tx)} ${f(ty)}`) + B.leaf(...tip(L * 0.35), 12 * scale, ang - 50, C.sage) + B.five(tx, ty, 7 * scale, r() > 0.5 ? C.rose : C.lav); }
    else back += B.berries(x, oy, L * 0.6, ang);
  }
  return back + front;
}

function paperBG(dark) {
  return dark
    ? `radial-gradient(ellipse 80% 60% at 50% 40%, ${C.night1}, ${C.night0})`
    : `radial-gradient(ellipse 90% 70% at 50% 42%, ${C.linen} 40%, ${C.paper} 80%, ${C.parch})`;
}
function fibres(seed, col, n = 120) {
  const r = rng(seed); let s = '';
  for (let i = 0; i < n; i++) { const x = r() * 360, y = r() * 800, a = r() * Math.PI, l = 3 + r() * 9; s += `<path d="M${f(x)} ${f(y)} l${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}" stroke="${col}" stroke-width=".35" opacity="${f(0.15 + r() * 0.25)}"/>`; }
  return s;
}
function page(svg, dark) {
  return `<!doctype html><html><head><style>${FONT}
    body{width:360px;height:800px;overflow:hidden;position:relative;background:${paperBG(dark)}}
    svg{position:absolute;inset:0}
    .grain{position:absolute;inset:0;background:${GRAIN(dark ? 0.35 : 0.22)};background-size:160px;mix-blend-mode:multiply;opacity:${dark ? 0.6 : 1}}
    .age{position:absolute;inset:0;background:radial-gradient(ellipse 75% 65% at 50% 45%, transparent 60%, ${dark ? 'rgba(0,0,0,.45)' : 'rgba(150,110,70,.22)'})}
  </style></head><body><svg viewBox="0 0 360 800" width="360" height="800">${DEFS}${svg}</svg><div class="grain"></div><div class="age"></div></body></html>`;
}

// ---------- wallpapers (360x800 drawn, 1440x3200 saved) ----------
function wpMeadow() { // home screen: wildflowers along the bottom, a taped sprig at the top
  const B = makeBotany(C.ink);
  const tape = `<g transform="translate(250 92) rotate(-14)"><rect x="-26" y="-8" width="52" height="16" fill="${C.rose}" opacity=".45"/><path d="M-26 -8 l3 4 -3 4 3 4 -3 4M26 -8 l-3 4 3 4 -3 4 3 4" stroke="${C.linen}" stroke-width="1.2" fill="none"/></g>`;
  return page(`${fibres(5, C.tea)}
    ${B.sprig(262, 80, 120, 170, C.sage, 6)}${B.lavender(244, 86, 90, 196)}${tape}
    ${meadow(B, 180, 830, 120, 21, 26, 1)}
    ${B.five(40, 300, 4, C.lav)}${B.five(318, 520, 3, C.rose)}${B.leaf(30, 330, 10, -30, C.sage)}`, false);
}
function wpLetter() { // lock screen: wreath with handwritten words; top left empty for the clock
  const B = makeBotany(C.ink);
  const cx = 180, cy = 545, R = 92; let w = '';
  const r = rng(13);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 360, rad = a * Math.PI / 180, x = cx + Math.cos(rad) * R, y = cy + Math.sin(rad) * R;
    w += B.leaf(x, y, 16 + r() * 6, a + 100, i % 3 ? C.sage : C.sageDeep);
    if (i % 4 === 1) w += B.five(x, y, 7, i % 8 === 1 ? C.rose : C.blush);
    if (i % 4 === 3) w += B.lavender(x, y, 26, a + 90);
  }
  w += B.daisy(cx - 62, cy + 70, 13) + B.daisy(cx + 70, cy - 62, 10) + B.berries(cx + 80, cy + 60, 30, 135);
  const stamp = `<g transform="translate(286 700) rotate(6)"><rect x="-22" y="-27" width="44" height="54" fill="${C.cream}" stroke="${C.roseDeep}" stroke-width="1" stroke-dasharray="2 2"/><rect x="-17" y="-22" width="34" height="44" fill="${C.blush}" opacity=".6"/>${B.five(0, -3, 9, C.rose)}${B.leaf(0, 8, 10, 120, C.sage)}<text x="0" y="18" font-family="PF" font-size="6" text-anchor="middle" fill="${C.roseDeep}">no. 7</text></g>`;
  const post = `<g opacity=".55" stroke="${C.ink}" fill="none" stroke-width=".7"><circle cx="252" cy="682" r="17"/><circle cx="252" cy="682" r="13"/><path d="M228 716 q8 -4 16 0 t16 0 t16 0M228 722 q8 -4 16 0 t16 0 t16 0"/></g>`;
  return page(`${fibres(8, C.tea)}${w}
    <text x="${cx}" y="${cy - 6}" font-family="PF" font-style="italic" font-size="22" text-anchor="middle" fill="${C.ink}">slow mornings</text>
    <text x="${cx}" y="${cy + 20}" font-family="PF" font-style="italic" font-size="13" text-anchor="middle" fill="${C.roseDeep}">&amp; wildflowers</text>
    ${post}${stamp}`, false);
}
function wpTwilight() { // dark mode: moonlit garden, cream line work
  const B = makeBotany(C.paper, { lw: 0.7 });
  const r = rng(31); let flies = '';
  for (let i = 0; i < 40; i++) { const x = r() * 360, y = 380 + r() * 380, s = 0.6 + r() * 1.2; flies += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 2.6)}" fill="${C.butter}" opacity=".12"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.7)}" fill="${C.butter}" opacity=".9"/>`; }
  let stars = '';
  for (let i = 0; i < 60; i++) stars += `<circle cx="${f(r() * 360)}" cy="${f(r() * 330)}" r="${f(0.3 + r() * 0.7)}" fill="${C.cream}" opacity="${f(0.3 + r() * 0.6)}"/>`;
  return page(`${stars}
    <radialGradient id="mglow"><stop offset="0" stop-color="${C.butter}" stop-opacity=".16"/><stop offset="1" stop-color="${C.butter}" stop-opacity="0"/></radialGradient>
    <circle cx="270" cy="250" r="80" fill="url(#mglow)"/>
    <path d="M282 216 a36 36 0 1 0 14 56 a28 28 0 1 1 -14 -56z" fill="${C.cream}" opacity=".9" filter="url(#wc)"/>
    ${meadow(B, 180, 830, 130, 44, 28, 1)}${flies}`, true);
}

// ---------- keyboard backgrounds (360x250 drawn, 1440x1000 saved) ----------
function keyboard(kind) {
  const dark = kind === 'twilight';
  const B = makeBotany(dark ? C.paper : C.ink, { lw: 0.6 });
  const r = rng(kind.length * 7); let deco = '';
  if (kind === 'garden') deco = B.fern(-6, 260, 120, 38) + B.lavender(20, 262, 90, 20) + B.sprig(360, 262, 110, -35, C.sage, 6) + B.daisy(330, 150, 10) + B.five(40, 120, 5, C.rose);
  if (kind === 'linen') for (let i = 0; i < 9; i++) deco += B.five(20 + r() * 320, 20 + r() * 210, 2.5 + r() * 2, [C.rose, C.lav, C.butter][i % 3]) + B.leaf(20 + r() * 320, 20 + r() * 210, 7, r() * 360, C.sage);
  if (kind === 'twilight') { for (let i = 0; i < 40; i++) deco += `<circle cx="${f(r() * 360)}" cy="${f(r() * 250)}" r="${f(0.3 + r() * 0.8)}" fill="${C.cream}" opacity="${f(0.3 + r() * 0.5)}"/>`; deco += B.fern(0, 260, 110, 35) + B.sprig(360, 262, 100, -35, C.sageDeep, 5); }
  return `<!doctype html><html><head><style>${FONT}
    body{width:360px;height:250px;overflow:hidden;position:relative;background:${paperBG(dark)}}
    svg{position:absolute;inset:0} .grain{position:absolute;inset:0;background:${GRAIN(dark ? 0.35 : 0.22)};background-size:160px;mix-blend-mode:multiply;opacity:${dark ? 0.6 : 1}}
  </style></head><body><svg viewBox="0 0 360 250" width="360" height="250">${DEFS}${deco}</svg><div class="grain"></div></body></html>`;
}

// Mock-up of the quick panel, a Settings screen and the keyboard in the theme's colours.
function system(dark) {
  const T = dark
    ? { bg: C.night0, card: '#2a3427', on: C.sage, onText: C.night0, off: '#3a4636', text: C.paper, sub: '#b9b09c', line: '#3a4636', wall: 'twilight', kb: 'twilight', key: 'rgba(233,223,204,.12)' }
    : { bg: C.linen, card: C.cream, on: C.sage, onText: C.cream, off: C.paper, text: C.ink, sub: '#8a7a68', line: C.paper, wall: 'meadow', kb: 'garden', key: 'rgba(255,250,240,.72)' };
  const ic = (n, col) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${G[n].s}</svg>`;
  const tile = (n, label, on) => `<div class="qt" style="background:${on ? T.on : T.off}">${ic(n, on ? T.onText : T.text)}<span style="color:${on ? T.onText : T.text}">${label}</span></div>`;
  const row = (n, title, sub, iconBg) => `<div class="row"><i style="background:${iconBg}">${ic(n, C.ink)}</i><div><b>${title}</b><small>${sub}</small></div></div>`;
  const keys = (s) => `<div class="kr">${[...s].map((k) => `<span>${k}</span>`).join('')}</div>`;
  return `<!doctype html><html><head><style>${FONT}
    body{width:1320px;height:880px;display:flex;gap:60px;align-items:center;justify-content:center;background:${dark ? '#151a13' : '#efe6d6'};font-family:PF,serif;color:${T.text}}
    .ph{width:360px;height:800px;border-radius:44px;position:relative;overflow:hidden;background:${T.bg};box-shadow:0 0 0 10px #2b2420,0 0 0 11px #555,0 40px 70px -25px rgba(0,0,0,.5)}
    .wall{position:absolute;inset:0;background-size:cover;filter:blur(14px) brightness(${dark ? 0.6 : 1.05});transform:scale(1.1)}
    .qp{position:absolute;top:44px;left:14px;right:14px;padding:16px;border-radius:28px;background:${dark ? 'rgba(31,39,29,.82)' : 'rgba(255,250,240,.78)'}}
    .clock{font-size:34px;padding:2px 4px 10px} .clock small{font-size:13px;font-style:italic;color:${T.sub};margin-left:8px}
    .qg{display:grid;grid-template-columns:1fr 1fr;gap:10px} .qt{border-radius:22px;padding:14px;display:flex;gap:10px;align-items:center;font-size:14px}
    .bar{height:34px;border-radius:17px;background:${T.off};margin-top:12px;position:relative;overflow:hidden}
    .bar::after{content:'';position:absolute;left:0;top:0;bottom:0;width:62%;background:${T.on};border-radius:17px}
    .mini{display:flex;justify-content:space-around;margin-top:14px}
    .mini span{width:46px;height:46px;border-radius:50%;background:${T.off};display:grid;place-items:center}
    .note{margin-top:14px;border-radius:22px;background:${T.card};padding:14px;font-size:13px} .note b{display:block;font-size:14px}
    .hd{padding:70px 24px 18px;font-size:34px} .hd small{display:block;font-size:13px;font-style:italic;color:${T.sub}}
    .card{margin:0 14px 12px;border-radius:24px;background:${T.card};padding:4px 0}
    .row{display:flex;gap:14px;align-items:center;padding:12px 16px;border-bottom:1px solid ${T.line}} .row:last-child{border:0}
    .row i{width:38px;height:38px;border-radius:13px;display:grid;place-items:center} .row b{display:block;font-weight:500;font-size:15px} .row small{font-size:12px;color:${T.sub}}
    .chat{padding:60px 18px 0;display:flex;flex-direction:column;gap:10px;font-size:14px}
    .bub{max-width:72%;padding:10px 14px;border-radius:20px;background:${T.card}} .me{align-self:flex-end;background:${T.on};color:${T.onText}}
    .kb{position:absolute;left:0;right:0;bottom:0;height:300px;background-size:cover;padding:14px 6px 30px}
    .kr{display:flex;justify-content:center;gap:5px;margin-bottom:9px} .kr span{width:30px;height:44px;border-radius:9px;background:${T.key};display:grid;place-items:center;font-size:17px;box-shadow:0 1px 0 rgba(74,59,48,.15)}
    .sp{display:flex;gap:5px;justify-content:center} .sp span{height:44px;border-radius:9px;background:${T.key};display:grid;place-items:center;font-size:13px}
    .input{position:absolute;left:12px;right:12px;bottom:312px;border-radius:22px;background:${T.card};padding:12px 16px;font-size:14px;color:${T.sub}}
  </style></head><body>
    <div class="ph"><div class="wall" style="background-image:url(${dataURL(path.join(OUT, `wallpapers/${T.wall}.png`))})"></div>
      <div class="qp"><div class="clock">9:41<small>Tue 15 Dec</small></div>
        <div class="qg">${tile('internet', 'Wi-Fi', true)}${tile('phone', 'Calls', false)}${tile('music', 'Sound', true)}${tile('weather', 'Dark mode', dark)}</div>
        <div class="bar"></div>
        <div class="mini"><span>${ic('camera', T.text)}</span><span>${ic('clock', T.text)}</span><span>${ic('settings', T.text)}</span><span>${ic('maps', T.text)}</span></div>
        <div class="note"><b>Calendar · now</b>Literature exam in 3 days. Brew some tea.</div>
      </div></div>
    <div class="ph"><div class="hd">Settings<small>a quiet little corner</small></div>
      <div class="card">${row('internet', 'Connections', 'Wi-Fi · Bluetooth', C.sky)}${row('music', 'Sounds', 'Ringtone · Vibration', C.lav)}${row('gallery', 'Wallpaper and style', 'Cottage theme', C.mint)}</div>
      <div class="card">${row('settings', 'Display', 'Dark mode · Font', C.butter)}${row('health', 'Digital wellbeing', 'Screen time', C.blush)}${row('files', 'Battery', '86%', C.peach)}</div></div>
    <div class="ph"><div class="chat"><div class="bub">are we still going to the flower market?</div><div class="bub me">yes!! 10am, I’ll bring the basket</div><div class="bub">perfect, tea after 🌼</div></div>
      <div class="input">Message</div>
      <div class="kb" style="background-image:url(${dataURL(path.join(OUT, `keyboard/${T.kb}.png`))})">${keys('qwertyuiop')}${keys('asdfghjkl')}${keys('⇧zxcvbnm⌫')}
        <div class="sp"><span style="width:60px">123</span><span style="width:30px">,</span><span style="width:150px">space</span><span style="width:30px">.</span><span style="width:60px">↵</span></div></div></div>
  </body></html>`;
}

// ---------- icons: hand-drawn line art on a 24 grid; "f" is the soft colour fill under the line ----------
const G = {
  phone: { f: '<path d="M5 4h3l2 5-2 1.2a11 11 0 0 0 5.8 5.8L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>', s: '<path d="M5 4h3l2 5-2 1.2a11 11 0 0 0 5.8 5.8L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>' },
  messages: { f: '<path d="M4 5h16v11H10l-6 4z"/>', s: '<path d="M4 5h16v11H10l-6 4z"/><path d="M12 13.2c-2-1.3-3-2.3-3-3.4a1.5 1.5 0 0 1 3-.4 1.5 1.5 0 0 1 3 .4c0 1.1-1 2.1-3 3.4z"/>' },
  camera: { f: '<circle cx="12" cy="13" r="3.8"/>', s: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.8"/><path d="M17.6 10.6h.01"/>' },
  gallery: { f: '<path d="M5 18l4.5-5 3.5 3.5 2.5-2.5 3.5 4z"/>', s: '<rect x="3" y="4" width="18" height="16" rx="1"/><rect x="5" y="6" width="14" height="12"/><path d="M5 18l4.5-5 3.5 3.5 2.5-2.5 3.5 4"/><circle cx="15.5" cy="9.5" r="1.3"/>' },
  settings: { f: '<circle cx="12" cy="12" r="6.4"/>', s: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/><circle cx="12" cy="12" r="6.4"/>' },
  clock: { f: '<circle cx="12" cy="13.5" r="7.5"/>', s: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.6 1.6M10.5 3h3M12 3v3"/>' },
  calendar: { f: '<path d="M3.5 5h17v5h-17z"/>', s: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>' },
  contacts: { f: '<ellipse cx="12" cy="12" rx="6.5" ry="8"/>', s: '<ellipse cx="12" cy="12" rx="8" ry="9.5"/><circle cx="12" cy="10.3" r="2.3"/><path d="M8.5 17.5c.4-2.6 1.6-3.8 3.5-3.8s3.1 1.2 3.5 3.8"/>' },
  internet: { f: '<circle cx="12" cy="12" r="8.5"/>', s: '<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.8" ry="8.5"/><path d="M3.5 12h17"/>' },
  store: { f: '<path d="M4 10h16l-1.8 9H5.8z"/>', s: '<path d="M4 10h16l-1.8 9H5.8z"/><path d="M8 10a4 4 0 0 1 8 0"/><path d="M9 13v3M12 13v3M15 13v3"/>' },
  music: { f: '<circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="16" r="2.2"/>', s: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="16" r="2.2"/><path d="M9 9l10-2"/>' },
  notes: { f: '<path d="M20 4C13 4 8.5 9 7 16l-.5 1.5C14 16 19 11.5 20 4z"/>', s: '<path d="M20 4C13 4 8.5 9 7 16l-2 4 4-2c7-1.5 11-6.5 11-14z"/><path d="M7 16l6.5-6.5"/>' },
  mail: { f: '<circle cx="12" cy="13" r="2.3"/>', s: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M3.5 7l8.5 6 8.5-6"/><circle cx="12" cy="13" r="2.3"/>' },
  maps: { f: '<path d="M9 4l6 2v14l-6-2z"/>', s: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>' },
  calculator: { f: '<rect x="8.5" y="5.5" width="7" height="3.5" rx=".6"/>', s: '<rect x="6" y="3" width="12" height="18" rx="2"/><rect x="8.5" y="5.5" width="7" height="3.5" rx=".6"/><path d="M9 12.5h.01M12 12.5h.01M15 12.5h.01M9 15.5h.01M12 15.5h.01M15 15.5h.01M9 18.5h.01M12 18.5h.01M15 18.5h.01"/>' },
  files: { f: '<path d="M3 9h18v10H3z"/>', s: '<path d="M3 6.5h6l2 2h10V19H3z"/><path d="M3 9.5h18"/>' },
  weather: { f: '<circle cx="8" cy="9" r="3"/>', s: '<path d="M8 4v1.2M3.8 8.8H5M4.9 5.6l.9.9M11.1 5.6l-.9.9"/><path d="M5.5 11.5a3 3 0 1 1 5.6-1.6"/><path d="M8.5 19h8.5a3.5 3.5 0 0 0 0-7 4.5 4.5 0 0 0-8.3 1.5A2.8 2.8 0 0 0 8.5 19z"/>' },
  video: { f: '<path d="M10.5 9.5v5l4.3-2.5z"/>', s: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M10.5 9.5v5l4.3-2.5z"/>' },
  chat: { f: '<path d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5z"/>', s: '<path d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>' },
  book: { f: '<path d="M12 6.5C10 5 7 4.5 3.5 4.5v14c3.5 0 6.5.5 8.5 2z"/>', s: '<path d="M12 6.5C10 5 7 4.5 3.5 4.5v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14C17 4.5 14 5 12 6.5z"/><path d="M12 6.5V20.5"/><path d="M15.5 4.8v5l1.3-1 1.3 1v-5.4"/>' },
  health: { f: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.6A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>', s: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.6A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/><path d="M6.5 12h3l1.5-2.5 2 4.5 1.5-2h3"/>' },
  games: { f: '<rect x="4" y="4" width="16" height="16" rx="3"/>', s: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>' },
};
// [tile colour for the "garden" set, accent colour for the "linen" set, label]
const ICONS = {
  phone: [C.sage, C.sage, 'Phone'], messages: [C.blush, C.rose, 'Messages'], camera: [C.tea, C.tea, 'Camera'],
  gallery: [C.mint, C.sage, 'Gallery'], settings: [C.parch, C.tea, 'Settings'], clock: [C.butter, C.butter, 'Clock'],
  calendar: [C.rose, C.rose, 'Calendar'], contacts: [C.peach, C.peach, 'Contacts'], internet: [C.sky, C.sky, 'Internet / Chrome'],
  store: [C.butter, C.tea, 'Play Store / Galaxy Store'], music: [C.lav, C.lav, 'Music / Spotify'], notes: [C.paper, C.rose, 'Samsung Notes'],
  mail: [C.peach, C.roseDeep, 'Email / Gmail'], maps: [C.mint, C.sage, 'Maps'], calculator: [C.parch, C.sky, 'Calculator'],
  files: [C.tea, C.butter, 'My Files'], weather: [C.sky, C.butter, 'Weather'], video: [C.rose, C.rose, 'YouTube'],
  chat: [C.sage, C.mint, 'WhatsApp'], book: [C.blush, C.rose, 'Books / Quran'], health: [C.blush, C.rose, 'Samsung Health'],
  games: [C.lav, C.lav, 'Game Launcher'],
};

function icon(name, set) {
  const [tileCol, accent] = ICONS[name];
  const tile = set === 'garden' ? tileCol : set === 'linen' ? C.linen : C.night1;
  const fill = set === 'garden' ? C.cream : accent;
  const ink = set === 'night' ? C.paper : C.ink;
  const stitch = set === 'garden' ? 'rgba(255,250,240,.75)' : set === 'linen' ? C.sage : 'rgba(233,223,204,.45)';
  return `<!doctype html><html><head><style>${FONT}
    body{width:512px;height:512px;background:transparent}
    .t{position:absolute;inset:6px;border-radius:28%;overflow:hidden;background:
      radial-gradient(circle at 30% 20%, rgba(255,255,255,${set === 'night' ? '.08' : '.45'}), transparent 60%), ${tile};
      box-shadow:0 4px 0 rgba(74,59,48,.12) inset}
    .t::before{content:'';position:absolute;inset:26px;border-radius:24%;border:4px dashed ${stitch}}
    .t::after{content:'';position:absolute;inset:0;background:${GRAIN(set === 'night' ? 0.4 : 0.3)};background-size:200px;mix-blend-mode:multiply}
    svg{position:absolute;left:24%;top:24%;width:52%;height:52%}
  </style></head><body><div class="t"></div>
  <svg viewBox="0 0 24 24">${DEFS.replace('scale="3.5"', 'scale=".6"').replace('scale="1"', 'scale=".25"')}
    <g fill="${fill}" opacity="${set === 'garden' ? 0.85 : 0.75}" transform="translate(.45 .45)" filter="url(#wc)">${G[name].f}</g>
    <g fill="none" stroke="${ink}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" filter="url(#ink)">${G[name].s}</g>
  </svg></body></html>`;
}

// ---------- previews ----------
const dataURL = (p) => 'data:image/png;base64,' + b64file(p);
function preview(sets) {
  const grid = ['calendar', 'clock', 'weather', 'notes', 'gallery', 'music', 'book', 'mail', 'maps', 'store', 'files', 'settings'];
  const dock = ['phone', 'messages', 'internet', 'camera'];
  const phone = ({ wall, lock, set, dark }) => {
    const ink = dark ? C.paper : C.ink;
    const app = (n) => `<div class="app"><img src="${dataURL(path.join(OUT, `icons/${set}/${n}.png`))}"><span style="color:${ink}">${ICONS[n][2].split(' / ')[0].replace('Samsung ', '')}</span></div>`;
    return `<div class="ph" style="background-image:url(${dataURL(path.join(OUT, `wallpapers/${wall}.png`))})"><div class="cam"></div>
      <div class="sb" style="color:${ink}"><span>${lock ? '' : '9:41'}</span><span>86%</span></div>
      ${lock
        ? `<div class="lk" style="color:${ink}"><b>9:41</b><i>Tuesday, 15 December</i></div>`
        : `<div class="wid" style="color:${ink}"><b>9:41</b><i>tue 15 dec · tea & study</i></div><div class="grid">${grid.map(app).join('')}</div><div class="dock">${dock.map(app).join('')}</div>`}
    </div>`;
  };
  return `<!doctype html><html><head><style>${FONT}
    body{width:${sets.length * 420 + 60}px;height:880px;display:flex;gap:60px;align-items:center;justify-content:center;background:#efe6d6;font-family:PF,serif}
    .ph{width:360px;height:800px;border-radius:44px;position:relative;overflow:hidden;background-size:cover;box-shadow:0 0 0 10px #2b2420,0 0 0 11px #555,0 40px 70px -25px rgba(60,40,20,.6)}
    .cam{position:absolute;top:12px;left:174px;width:12px;height:12px;border-radius:50%;background:#000}
    .sb{position:absolute;top:13px;left:28px;right:28px;display:flex;justify-content:space-between;font-size:13px}
    .lk{position:absolute;top:110px;left:30px} .lk b{display:block;font-weight:400;font-size:92px;line-height:1} .lk i{font-size:17px}
    .wid{position:absolute;top:80px;left:26px} .wid b{display:block;font-weight:400;font-size:54px;line-height:1} .wid i{font-size:15px}
    .grid{position:absolute;top:300px;left:14px;right:14px;display:grid;grid-template-columns:repeat(4,1fr);row-gap:18px}
    .dock{position:absolute;bottom:36px;left:14px;right:14px;display:grid;grid-template-columns:repeat(4,1fr)}
    .app{display:flex;flex-direction:column;align-items:center;gap:5px} .app img{width:58px;height:58px}
    .app span{font-size:11.5px} .dock span{display:none}
  </style></head><body>${sets.map(phone).join('')}</body></html>`;
}
function sheet() {
  const names = Object.keys(G);
  const row = (set) => names.map((n) => `<figure><img src="${dataURL(path.join(OUT, `icons/${set}/${n}.png`))}"><figcaption>${ICONS[n][2]}</figcaption></figure>`).join('');
  const sw = (hex, name) => `<div class="sw"><i style="background:${hex}"></i><b>${name}</b><code>${hex}</code></div>`;
  return `<!doctype html><html><head><style>${FONT}
    body{width:1160px;padding:44px;background:${C.linen};color:${C.ink};font-family:PF,serif}
    h1{font-weight:500;font-size:42px;font-style:italic} h2{font-weight:500;font-size:22px;margin:26px 0 12px} p{opacity:.75}
    .g{display:grid;grid-template-columns:repeat(11,1fr);gap:14px 8px;padding:20px;border-radius:22px}
    .n{background:${C.night0};color:${C.paper}} .l{background:${C.paper}}
    figure{display:flex;flex-direction:column;align-items:center;gap:5px;text-align:center} img{width:76px;height:76px} figcaption{font-size:11px}
    .pal{display:grid;grid-template-columns:repeat(8,1fr);gap:12px} .sw{display:flex;flex-direction:column;gap:3px}
    .sw i{height:56px;border-radius:14px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)} .sw b{font-size:13px;font-weight:500} .sw code{font-size:11px;opacity:.7}
  </style></head><body>
    <h1>cottage · a vintage phone theme</h1><p>Pressed flowers, linen paper, sage and dusty rose. 22 icons in three sets, 512×512.</p>
    <h2>Palette</h2><div class="pal">${sw(C.linen, 'Linen')}${sw(C.paper, 'Paper')}${sw(C.sage, 'Sage')}${sw(C.sageDeep, 'Deep sage')}${sw(C.rose, 'Dusty rose')}${sw(C.butter, 'Butter')}${sw(C.lav, 'Lavender')}${sw(C.ink, 'Ink')}</div>
    <h2>Garden icons</h2><div class="g l">${row('garden')}</div>
    <h2>Linen icons</h2><div class="g l">${row('linen')}</div>
    <h2>Night icons</h2><div class="g n">${row('night')}</div>
  </body></html>`;
}

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const d of ['keyboard', 'wallpapers', 'icons/garden', 'icons/linen', 'icons/night', 'previews']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
  const browser = await chromium.launch();
  const shot = async (html, file, w, h, dsf, opts = {}) => {
    const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
    await p.setContent(html, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(OUT, file), ...opts });
    await p.close();
  };
  await shot(wpMeadow(), 'wallpapers/meadow.png', 360, 800, 4);
  await shot(wpLetter(), 'wallpapers/letter.png', 360, 800, 4);
  await shot(wpTwilight(), 'wallpapers/twilight.png', 360, 800, 4);
  for (const k of ['garden', 'linen', 'twilight']) await shot(keyboard(k), `keyboard/${k}.png`, 360, 250, 4);
  for (const set of ['garden', 'linen', 'night']) for (const n of Object.keys(G)) await shot(icon(n, set), `icons/${set}/${n}.png`, 512, 512, 1, { omitBackground: true });
  await shot(preview([{ wall: 'letter', lock: true, set: 'garden' }, { wall: 'meadow', set: 'garden' }, { wall: 'meadow', set: 'linen' }]), 'previews/preview-day.png', 1320, 880, 2);
  await shot(preview([{ wall: 'twilight', lock: true, set: 'night', dark: true }, { wall: 'twilight', set: 'night', dark: true }]), 'previews/preview-night.png', 900, 880, 2);
  await shot(system(false), 'previews/system-day.png', 1320, 880, 2);
  await shot(system(true), 'previews/system-night.png', 1320, 880, 2);
  await shot(sheet(), 'previews/icon-sheet.png', 1160, 800, 1, { fullPage: true });
  await browser.close();
  console.log('built', OUT);
})();
