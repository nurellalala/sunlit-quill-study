// Pixel-art phone theme: wallpapers + app icons + previews.
// Run: node pixel-theme/build.cjs   (Playwright is only used for the preview pictures)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, 'out');

// ---------- tiny PNG writer ----------
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function savePNG(c, file, scale) {
  const w = c.w * scale, h = c.h * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const s = ((y / scale | 0) * c.w + (x / scale | 0)) * 4, d = y * (w * 4 + 1) + 1 + x * 4;
      raw[d] = c.d[s]; raw[d + 1] = c.d[s + 1]; raw[d + 2] = c.d[s + 2]; raw[d + 3] = c.d[s + 3];
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

// ---------- drawing ----------
const canvas = (w, h) => ({ w, h, d: new Uint8Array(w * h * 4) });
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function px(c, x, y, col) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= c.w || y >= c.h || !col) return;
  const i = (y * c.w + x) * 4, [r, g, b] = rgb(col);
  c.d[i] = r; c.d[i + 1] = g; c.d[i + 2] = b; c.d[i + 3] = 255;
}
const get = (c, x, y) => (x < 0 || y < 0 || x >= c.w || y >= c.h ? 0 : c.d[(y * c.w + x) * 4 + 3]);
const rect = (c, x, y, w, h, col) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(c, x + i, y + j, col); };
function disc(c, cx, cy, r, col, skip) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
    if (x * x + y * y <= r * r + r * 0.8 && !(skip && skip(cx + x, cy + y))) px(c, cx + x, cy + y, col);
}
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
// Vertical gradient through palette colours with ordered dithering: the classic pixel-art sky.
function gradient(c, y0, y1, cols) {
  for (let y = y0; y < y1; y++) {
    const t = ((y - y0) / Math.max(1, y1 - y0 - 1)) * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(t)), f = t - i;
    for (let x = 0; x < c.w; x++) px(c, x, y, f * 16 > BAYER[y & 3][x & 3] + 0.5 ? cols[i + 1] : cols[i]);
  }
}
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
function ridge(c, base, amp, seed, col, top) {
  const r = rng(seed), ph = [r() * 6, r() * 6, r() * 6];
  const hs = [];
  for (let x = 0; x < c.w; x++) {
    const h = base - amp * (0.55 * Math.sin(x / 13 + ph[0]) + 0.3 * Math.sin(x / 6.3 + ph[1]) + 0.15 * Math.sin(x / 2.9 + ph[2]));
    hs.push(Math.round(h));
    for (let y = Math.round(h); y < c.h; y++) px(c, x, y, col);
    if (top) px(c, x, Math.round(h), top);
  }
  return hs;
}
function pine(c, x, y, h, col, lite) {
  for (let j = 0; j < h; j++) {
    const w = Math.floor((j % Math.ceil(h / 3)) / 1.6) + Math.floor(j / Math.ceil(h / 3));
    for (let i = -w; i <= w; i++) px(c, x + i, y - h + j, col);
    if (lite && w > 0) px(c, x - w, y - h + j, lite);
  }
  px(c, x, y, '#3a2418'); px(c, x, y + 1, '#3a2418');
}

// ---------- palette ----------
const C = {
  ink: '#0f0b1e', night: '#1d1838', indigo: '#2f2a5a', violet: '#4b3f86', lav: '#7a5aa8', pink: '#c26fa8',
  coral: '#f08a7a', orange: '#ffb36b', yellow: '#ffe08a', cream: '#fff6d6', teal: '#6fd3c4', sea: '#2f8f8a',
  deepsea: '#1f5a5c', green: '#3d7a3f', leaf: '#6cbf5a', forest: '#1e4028', brown: '#8c5a3c', bark: '#4a2e22',
  red: '#d9504a', blue: '#4a8fe0', sky: '#8fd0ff', grey: '#8a8aa8', slate: '#3a3a58', white: '#ffffff',
};

// ---------- wallpapers: 90x200 pixels, scaled 16x = 1440x3200 ----------
function night() {
  const c = canvas(90, 200), r = rng(42);
  gradient(c, 0, 150, [C.ink, C.night, C.indigo, C.violet, C.lav]);
  for (let i = 0; i < 140; i++) {
    const x = r() * 90 | 0, y = r() * 125 | 0, k = r();
    px(c, x, y, k > 0.8 ? C.yellow : k > 0.4 ? C.cream : C.lav);
    if (k > 0.96) { px(c, x - 1, y, C.lav); px(c, x + 1, y, C.lav); px(c, x, y - 1, C.lav); px(c, x, y + 1, C.lav); }
  }
  const mx = 68, my = 64;
  disc(c, mx, my, 10, C.yellow);
  disc(c, mx, my, 9, C.cream);
  [[-4, -4, 2], [3, 4, 1], [4, -5, 1], [-3, 4, 1]].forEach(([x, y, s]) => disc(c, mx + x, my + y, s, '#efe0b0'));
  ridge(c, 128, 16, 3, '#3b3272', C.lav);
  ridge(c, 146, 10, 9, C.indigo);
  const hs = ridge(c, 166, 6, 17, C.forest, C.green);
  [[6, 9], [13, 13], [19, 8], [55, 10], [62, 15], [70, 11], [78, 14], [86, 9]].forEach(([x, h]) => pine(c, x, hs[x] + 1, h, '#143020', C.forest));
  // cabin with a warm window
  const cx = 32, cy = hs[36] - 1;
  rect(c, cx, cy - 8, 13, 9, C.bark);
  for (let j = 0; j < 6; j++) rect(c, cx - 1 + j, cy - 9 - j, 15 - 2 * j, 1, C.red);
  rect(c, cx + 3, cy - 6, 3, 3, C.yellow); px(c, cx + 4, cy - 5, C.orange);
  rect(c, cx + 8, cy - 5, 3, 6, C.brown);
  rect(c, cx + 10, cy - 15, 2, 5, C.slate);
  [[11, -18], [12, -21], [13, -24], [13, -27]].forEach(([dx, dy], i) => px(c, cx + dx, cy + dy, i < 2 ? C.grey : C.lav));
  // light spilling on the grass
  for (let j = 1; j < 5; j++) for (let i = -j; i <= j + 2; i++) if ((i + j) & 1) px(c, cx + 4 + i, cy + j, C.green);
  for (let y = 172; y < 200; y++) for (let x = 0; x < 90; x++) if (((x * 7 + y * 13) % 23) === 0) px(c, x, y, '#2a5a30');
  for (let i = 0; i < 22; i++) { const x = r() * 90 | 0, y = 140 + r() * 55 | 0; px(c, x, y, C.yellow); if (r() > 0.5) px(c, x + 1, y, C.orange); }
  return c;
}

function sunset() {
  const c = canvas(90, 200), r = rng(7);
  gradient(c, 0, 128, [C.indigo, C.violet, C.lav, C.pink, C.coral, C.orange, C.yellow]);
  for (let i = 0; i < 30; i++) px(c, r() * 90, r() * 45, C.cream);
  // striped retro sun sitting on the horizon
  disc(c, 45, 126, 22, C.yellow, (x, y) => y > 112 && (y - 112) % 4 < 1 + (y - 112) / 6);
  disc(c, 45, 126, 18, C.cream, (x, y) => y > 112 && (y - 112) % 4 < 1 + (y - 112) / 6);
  // clouds
  const cloud = (x, y, w, col, lite) => {
    for (let i = 0; i < w; i++) { const h = Math.round(3 * Math.sin((i / w) * Math.PI)) + 1; rect(c, x + i, y - h, 1, h + 1, col); px(c, x + i, y - h, lite); }
  };
  cloud(6, 78, 26, C.pink, C.coral); cloud(16, 80, 18, C.lav, C.pink);
  cloud(54, 96, 30, C.coral, C.orange); cloud(60, 98, 16, C.pink, C.coral);
  cloud(62, 40, 20, C.lav, C.pink);
  // birds
  [[30, 58], [36, 54], [40, 60]].forEach(([x, y]) => { px(c, x - 1, y - 1, C.night); px(c, x, y, C.night); px(c, x + 1, y - 1, C.night); });
  // sea with the sun's reflection
  gradient(c, 128, 200, [C.violet, C.indigo, C.night, C.ink]);
  for (let y = 129; y < 200; y++) {
    const d = y - 128, w = Math.max(2, 20 - d / 3.5 | 0), off = Math.round(Math.sin(y * 1.7) * 2);
    if (y % 2 === 0) for (let x = 45 - w + off; x <= 45 + w + off; x++) if ((x + y) % 5) px(c, x, y, d < 14 ? C.yellow : d < 34 ? C.orange : C.coral);
  }
  for (let i = 0; i < 40; i++) { const x = r() * 90 | 0, y = 132 + r() * 65 | 0; rect(c, x, y, 2 + (r() * 3 | 0), 1, C.lav); }
  // island with a palm
  for (let x = 62; x < 90; x++) { const h = Math.round(5 * Math.sin(((x - 62) / 34) * Math.PI)); rect(c, x, 128 - h, 1, h + 1, C.ink); }
  for (let j = 0; j < 22; j++) px(c, 76 + Math.round(Math.sin(j / 7) * 2), 124 - j, C.ink);
  const fx = 78, fy = 102;
  [[-1, 0], [-2, 1], [-3, 1], [-4, 2], [-5, 3], [-6, 4], [1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 4], [7, 5], [-1, -1], [-2, -2], [-3, -2], [1, -1], [2, -2], [3, -2], [4, -2]]
    .forEach(([dx, dy]) => px(c, fx + dx, fy + dy, C.ink));
  rect(c, 0, 127, 14, 2, C.ink); rect(c, 2, 126, 6, 1, C.ink);
  return c;
}

// ---------- icons: 16x16 sprites, scaled 32x = 512x512 ----------
// x = glyph colour, a = accent colour, . = empty (shows the tile)
const GLYPHS = {
  phone: ['.xx.......', 'xxxx......', 'xxxx......', '.xx.......', '.xx.......', '..xx......', '..xxx..xx.', '...xxxxxxx', '....xxxxxx', '......xxx.'],
  messages: ['.xxxxxxxx.', 'xxxxxxxxxx', 'xxxxxxxxxx', 'x..x..x..x', 'xxxxxxxxxx', '.xxxxxxxx.', '.xx.......', '.x........'],
  camera: ['..xxx.....', 'xxxxxxxxxx', 'xxxx..xxxx', 'xxx.aa.xxx', 'xxx.aa.xxx', 'xxxx..xxxx', 'xxxxxxxxxx'],
  gallery: ['xxxxxxxxxx', 'x........x', 'x.....aa.x', 'x.....aa.x', 'x..x.....x', 'x.xxx..x.x', 'xxxxxxxxxx', 'xxxxxxxxxx'],
  settings: ['...xx...', '.x.xx.x.', '..xxxx..', 'xxx..xxx', 'xxx..xxx', '..xxxx..', '.x.xx.x.', '...xx...'],
  clock: ['..xxxx..', '.xxxxxx.', 'xxx.xxxx', 'xxx.xxxx', 'xxx...xx', 'xxxxxxxx', '.xxxxxx.', '..xxxx..'],
  calendar: ['.x.....x.', 'aaaaaaaaa', 'aaaaaaaaa', 'xxxxxxxxx', 'x.x.x.x.x', 'xxxxxxxxx', 'x.x.x.xxx', 'xxxxxxxxx'],
  contacts: ['...xxx...', '..xxxxx..', '..xxxxx..', '...xxx...', '.........', '.xxxxxxx.', 'xxxxxxxxx', 'xxxxxxxxx'],
  internet: ['..xxxx..', '.x.xx.x.', 'x..xx..x', 'xxxxxxxx', 'x..xx..x', '.x.xx.x.', '..xxxx..'],
  store: ['...xxx...', '..x...x..', '..x...x..', 'xxxxxxxxx', 'xxxxaxxxx', 'xxxxaaxxx', 'xxxxaaaxx', 'xxxxaaxxx', 'xxxxaxxxx', '.xxxxxxx.'],
  music: ['...xxxxxx', '...xxxxxx', '...x....x', '...x....x', '...x....x', '.xxx..xxx', 'xxxx.xxxx', 'xxx..xxx.'],
  notes: ['.......xx', '......xxx', '.....xxx.', '....xxx..', '...xxx...', '..xxx....', '.xxx.....', '.ax......', 'aa.......'],
  mail: ['xxxxxxxxxx', '.xxxxxxxx.', 'x.xxxxxx.x', 'xx.xxxx.xx', 'xxx....xxx', 'xxxxxxxxxx', 'xxxxxxxxxx'],
  maps: ['..xxxx..', '.xxxxxx.', 'xxx..xxx', 'xxx..xxx', '.xxxxxx.', '.xxxxxx.', '..xxxx..', '...xx...'],
  calculator: ['xxxxxxx', 'xaaaaax', 'xxxxxxx', 'x.x.x.x', 'xxxxxxx', 'x.x.x.x', 'xxxxxxx', 'x.x.x.x', 'xxxxxxx'],
  files: ['xxxx......', 'xxxxxxxxxx', 'aaaaaaaaaa', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx'],
  weather: ['.a..a.....', '..aaa.....', 'aaaaaa....', '..aaa.xx..', '.a..xxxxx.', '...xxxxxxx', '..xxxxxxxx', '..xxxxxxxx'],
  video: ['.xxxxxxxx.', 'xxxx.xxxxx', 'xxxx..xxxx', 'xxxx...xxx', 'xxxx..xxxx', 'xxxx.xxxxx', '.xxxxxxxx.'],
  chat: ['..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', 'xx.x.x.xx', 'xxxxxxxxx', '.xxxxxxx.', 'xxxxxx...', 'xx.......'],
  book: ['xx.....xx', 'xxxx.xxxx', 'xxxx.xxxx', 'xxxx.xxxx', 'xxxx.xxxx', 'xxxxxxxxx', '.xxx.xxx.'],
  health: ['.xx..xx.', 'xxxxxxxx', 'xxxxxxxx', 'xxxxxxxx', '.xxxxxx.', '..xxxx..', '...xx...'],
  games: ['..xxxxxxx..', '.xxxxxxxxx.', 'xx.xxxxxaxx', 'x...xxxaxax', 'xx.xxxxxaxx', 'xxxxxxxxxxx', 'xxx.....xxx'],
};
// tile colour, glyph colour, accent colour, label
const ICONS = {
  phone: [C.leaf, C.cream, C.yellow, 'Phone'],
  messages: [C.blue, C.cream, C.yellow, 'Messages'],
  camera: [C.slate, C.cream, C.teal, 'Camera'],
  gallery: [C.pink, C.cream, C.yellow, 'Gallery'],
  settings: [C.grey, C.cream, C.yellow, 'Settings'],
  clock: [C.violet, C.cream, C.yellow, 'Clock'],
  calendar: [C.cream, C.white, C.red, 'Calendar'],
  contacts: [C.orange, C.cream, C.yellow, 'Contacts'],
  internet: [C.sea, C.cream, C.yellow, 'Internet / Chrome'],
  store: [C.teal, C.cream, C.coral, 'Play Store / Galaxy Store'],
  music: [C.coral, C.cream, C.yellow, 'Music / Spotify'],
  notes: [C.yellow, C.cream, C.coral, 'Samsung Notes'],
  mail: [C.red, C.cream, C.yellow, 'Email / Gmail'],
  maps: [C.green, C.cream, C.yellow, 'Maps'],
  calculator: [C.indigo, C.cream, C.teal, 'Calculator'],
  files: [C.orange, C.cream, C.yellow, 'My Files'],
  weather: [C.sky, C.white, C.yellow, 'Weather'],
  video: [C.red, C.cream, C.yellow, 'YouTube'],
  chat: [C.leaf, C.cream, C.yellow, 'WhatsApp'],
  book: [C.brown, C.cream, C.yellow, 'Books / Quran'],
  health: [C.pink, C.cream, C.yellow, 'Samsung Health'],
  games: [C.lav, C.cream, C.yellow, 'Game Launcher'],
};

function shade(hex, k) { // k<1 darker, k>1 lighter
  const [r, g, b] = rgb(hex).map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))));
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function icon(name, mode) {
  const [base, glyph, accent] = ICONS[name];
  const c = canvas(16, 16);
  const tile = mode === 'dark' ? C.night : base;
  const lum = rgb(base).reduce((a, v, i) => a + v * [0.299, 0.587, 0.114][i], 0) / 255;
  const bright = lum < 0.5 ? shade(base, 1 + (0.5 - lum) * 1.4) : base; // dim colours lifted so they read on the dark tile
  const ink = mode === 'dark' ? bright : glyph;
  const outline = mode === 'dark' ? shade(bright, 0.6) : C.ink;
  const shadow = mode === 'dark' ? C.ink : shade(base, 0.6);
  const inside = (x, y) => !((x < 2 || x > 13) && (y < 2 || y > 13)) || ((x === 1 || x === 14) && (y === 1 || y === 14));
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const corner = (x === 0 || x === 15) && (y === 0 || y === 15) || (x === 0 || x === 15) && (y === 1 || y === 14) || (x === 1 || x === 14) && (y === 0 || y === 15);
    if (corner) continue;
    const edge = x === 0 || y === 0 || x === 15 || y === 15 || ((x === 1 || x === 14) && (y === 1 || y === 14));
    px(c, x, y, edge ? outline : tile);
  }
  for (let x = 2; x < 14; x++) { px(c, x, 1, shade(tile, mode === 'dark' ? 1.25 : 1.35)); px(c, x, 14, shade(tile, mode === 'dark' ? 0.7 : 0.78)); }
  px(c, 1, 2, shade(tile, 1.25)); px(c, 1, 3, shade(tile, 1.25));
  // centre the glyph, then give it a 1px drop shadow
  const g = GLYPHS[name], gw = Math.max(...g.map((r) => r.length)), gh = g.length;
  const ox = Math.floor((16 - gw) / 2), oy = Math.floor((16 - gh) / 2);
  const solid = (x, y) => { const r = g[y - oy]; return r && r[x - ox] && r[x - ox] !== '.'; };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (!solid(x, y) && solid(x - 1, y - 1) && inside(x, y)) px(c, x, y, shadow);
  g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') px(c, ox + i, oy + j, ch === 'a' ? accent : ink); }));
  return c;
}

// ---------- previews ----------
async function previews() {
  const { chromium } = require('playwright');
  const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, f)).toString('base64');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 880 }, deviceScaleFactor: 2 });
  const grid = ['calendar', 'clock', 'weather', 'notes', 'gallery', 'music', 'video', 'games', 'maps', 'mail', 'files', 'settings'];
  const dock = ['phone', 'messages', 'internet', 'camera'];
  const app = (mode, n) => `<div class="app"><img src="${b64(`icons/${mode}/${n}.png`)}"><span>${ICONS[n][3].split(' / ')[0].replace('Samsung ', '')}</span></div>`;
  const css = `*{margin:0;box-sizing:border-box} img{image-rendering:pixelated}
    body{width:900px;height:880px;display:flex;gap:60px;align-items:center;justify-content:center;background:#0f0b1e;font-family:'DejaVu Sans Mono',monospace;color:#fff6d6}
    .ph{width:360px;height:800px;border-radius:44px;position:relative;overflow:hidden;background-size:cover;image-rendering:pixelated;box-shadow:0 0 0 10px #111,0 0 0 11px #444}
    .cam{position:absolute;top:12px;left:174px;width:12px;height:12px;border-radius:50%;background:#000}
    .sb{position:absolute;top:13px;left:26px;right:26px;display:flex;justify-content:space-between;font-size:12px}
    .clk{position:absolute;left:0;right:0;text-align:center;font-weight:bold;letter-spacing:2px;text-shadow:3px 3px 0 #1d1838}
    .grid{position:absolute;top:300px;left:14px;right:14px;display:grid;grid-template-columns:repeat(4,1fr);row-gap:18px}
    .dock{position:absolute;bottom:36px;left:14px;right:14px;display:grid;grid-template-columns:repeat(4,1fr)}
    .app{display:flex;flex-direction:column;align-items:center;gap:6px} .app img{width:58px;height:58px}
    .app span{font-size:10px;text-shadow:1px 1px 0 #0f0b1e} .dock span{display:none}`;
  for (const [mode, lock, home] of [['dark', 'sunset', 'night'], ['light', 'night', 'sunset']]) {
    await page.setContent(`<!doctype html><style>${css}</style>
      <div class="ph" style="background-image:url(${b64(`wallpapers/${lock}.png`)})"><div class="cam"></div><div class="sb"><span></span><span>▮▮▮ 86%</span></div>
        <div class="clk" style="top:110px;font-size:84px">9:41</div><div class="clk" style="top:205px;font-size:16px">TUE 15 DEC</div></div>
      <div class="ph" style="background-image:url(${b64(`wallpapers/${home}.png`)})"><div class="cam"></div><div class="sb"><span>9:41</span><span>▮▮▮ 86%</span></div>
        <div class="clk" style="top:90px;font-size:56px">9:41</div><div class="clk" style="top:160px;font-size:14px">TUE 15 DEC</div>
        <div class="grid">${grid.map((n) => app(mode, n)).join('')}</div><div class="dock">${dock.map((n) => app(mode, n)).join('')}</div></div>`);
    await page.screenshot({ path: path.join(OUT, `previews/preview-${mode}-icons.png`) });
  }
  const names = Object.keys(ICONS);
  const sheet = await browser.newPage({ viewport: { width: 1100, height: 600 }, deviceScaleFactor: 1 });
  await sheet.setContent(`<!doctype html><style>*{margin:0} body{padding:36px;background:#1d1838;color:#fff6d6;font-family:'DejaVu Sans Mono',monospace}
    h1{font-size:30px;margin-bottom:6px;text-shadow:3px 3px 0 #0f0b1e} h2{font-size:16px;margin:26px 0 12px;color:#ffe08a}
    .g{display:grid;grid-template-columns:repeat(11,1fr);gap:16px 8px} figure{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
    img{width:72px;height:72px;image-rendering:pixelated} figcaption{font-size:10px;opacity:.85}</style>
    <h1>PIXEL THEME</h1><div>22 icons · 512×512 PNG · light and dark</div>
    <h2>LIGHT ICONS</h2><div class="g">${names.map((n) => `<figure><img src="${b64(`icons/light/${n}.png`)}"><figcaption>${ICONS[n][3]}</figcaption></figure>`).join('')}</div>
    <h2>DARK ICONS</h2><div class="g">${names.map((n) => `<figure><img src="${b64(`icons/dark/${n}.png`)}"><figcaption>${ICONS[n][3]}</figcaption></figure>`).join('')}</div>`);
  await sheet.screenshot({ path: path.join(OUT, 'previews/icon-sheet.png'), fullPage: true });
  await browser.close();
}

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const d of ['wallpapers', 'icons/light', 'icons/dark', 'previews']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
  savePNG(night(), path.join(OUT, 'wallpapers/night.png'), 16);
  savePNG(sunset(), path.join(OUT, 'wallpapers/sunset.png'), 16);
  for (const mode of ['light', 'dark']) for (const n of Object.keys(ICONS)) savePNG(icon(n, mode), path.join(OUT, `icons/${mode}/${n}.png`), 32);
  await previews();
  console.log('built', OUT);
})();
