// Desk artwork. The props themselves are painted pictures in assets/desk/ (see README);
// this file holds the small SVG overlays that sit on top of them, plus the balcony cat
// used with the drawn library backdrop.
// Class names (clock-ring, clock-hand, steam …) are behaviour hooks used by scene.js; keep them.

/** Image paths, resolved relative to this module. Written out in full so Vite bundles them on build. */
export const ART = {
  wallpaper: new URL('../assets/bg/library.webp', import.meta.url).href,
  scene: new URL('../assets/bg/study-desk.webp', import.meta.url).href,
  tabletop: new URL('../assets/desk/tabletop.webp', import.meta.url).href,
  lamp: new URL('../assets/desk/lamp.webp', import.meta.url).href,
  books: new URL('../assets/desk/books.webp', import.meta.url).href,
  catSleep: new URL('../assets/desk/cat-sleep.webp', import.meta.url).href,
  catAwake: new URL('../assets/desk/cat-awake.webp', import.meta.url).href,
  paper1: new URL('../assets/desk/paper-1.webp', import.meta.url).href,
  paper2: new URL('../assets/desk/paper-2.webp', import.meta.url).href,
  notebook: new URL('../assets/desk/notebook.webp', import.meta.url).href,
  pens: new URL('../assets/desk/pens.webp', import.meta.url).href,
  clock: new URL('../assets/desk/clock.webp', import.meta.url).href,
  mug: new URL('../assets/desk/mug.webp', import.meta.url).href,
  laptop: new URL('../assets/desk/laptop.webp', import.meta.url).href,
};

// Timer face drawn over the blank clock dial. Geometry (centre 100,100; ring r=86) is used by scene.js.
export const CLOCK_FACE = `
<svg viewBox="0 0 200 200" class="clock-svg" aria-hidden="true">
  <circle cx="100" cy="100" r="86" fill="none" stroke="rgba(120,80,40,.13)" stroke-width="7"/>
  <circle class="clock-ring" cx="100" cy="100" r="86" fill="none" stroke="#7fbf9a" stroke-width="7" stroke-linecap="round"
    stroke-dasharray="540.35" stroke-dashoffset="540.35" transform="rotate(-90 100 100)"/>
  <g class="clock-ticks" stroke="rgba(120,80,40,.35)" stroke-width="2.4" stroke-linecap="round">
    ${Array.from({ length: 12 }, (_, i) => `<line x1="100" y1="${i % 3 ? 26 : 24}" x2="100" y2="${i % 3 ? 31 : 34}" transform="rotate(${i * 30} 100 100)"/>`).join('')}
  </g>
  <text class="clock-mode" x="100" y="72" text-anchor="middle">FOCUS</text>
  <text class="clock-time" x="100" y="118" text-anchor="middle">25:00</text>
  <text class="clock-state" x="100" y="146" text-anchor="middle">tap to begin</text>
  <g class="clock-hand"><circle cx="100" cy="14" r="7.5" fill="#f29bb0" stroke="#fff" stroke-width="2.5"/></g>
</svg>`;

export const STEAM = `
<svg viewBox="0 0 100 90" class="steam" aria-hidden="true">
  <path class="s1" d="M30 88 C22 72 38 62 30 46 C24 34 34 24 30 10" />
  <path class="s2" d="M50 86 C44 70 58 60 50 44 C44 32 54 22 50 8" />
  <path class="s3" d="M70 88 C64 72 78 62 70 46 C64 34 74 24 70 10" />
</svg>`;

export const BG_CAT = `
<svg viewBox="0 0 140 70" class="bgcat-svg" aria-hidden="true">
  <g class="bgcat-tail">
    <path d="M112 44 Q124 60 116 74 Q110 86 120 96" stroke="#140d0f" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M112 44 Q124 60 116 74 Q110 86 120 96" stroke="#55495a" stroke-width="5.5" fill="none" stroke-linecap="round"/>
  </g>
  <g class="bgcat-body">
    <ellipse cx="80" cy="42" rx="38" ry="16" fill="#55495a" stroke="#140d0f" stroke-width="3.5"/>
    <path d="M60 32 C72 27 92 27 104 32" stroke="#fff" stroke-width="3" fill="none" opacity=".25" stroke-linecap="round"/>
  </g>
  <g class="bgcat-head">
    <path d="M24 28 L27 6 L42 18 Z M42 16 L56 4 L58 28 Z" fill="#55495a" stroke="#140d0f" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M28 21 L29 12 L36 18 Z M47 16 L54 10 L55 21 Z" fill="#f2a7b5"/>
    <ellipse cx="41" cy="34" rx="21" ry="18" fill="#55495a" stroke="#140d0f" stroke-width="3.5"/>
    <g class="bgcat-eye"><ellipse cx="33" cy="32" rx="4.5" ry="5" fill="#ffe07a"/><ellipse cx="33" cy="33" rx="2" ry="3.2" fill="#140d0f"/><circle cx="34.5" cy="30.5" r="1.2" fill="#fff"/></g>
    <g class="bgcat-eye"><ellipse cx="49" cy="32" rx="4.5" ry="5" fill="#ffe07a"/><ellipse cx="49" cy="33" rx="2" ry="3.2" fill="#140d0f"/><circle cx="50.5" cy="30.5" r="1.2" fill="#fff"/></g>
    <ellipse cx="27" cy="40" rx="4" ry="2.4" fill="#ff8fa3" opacity=".6"/><ellipse cx="55" cy="40" rx="4" ry="2.4" fill="#ff8fa3" opacity=".6"/>
    <path d="M39 39 h4 l-2 2z" fill="#f2a7b5"/>
    <path d="M38 42 q1.5 2 3 0 q1.5 2 3 0" stroke="#140d0f" stroke-width="1.4" fill="none" stroke-linecap="round"/>
  </g>
  <ellipse cx="30" cy="52" rx="10" ry="5" fill="#f4ecf2" stroke="#140d0f" stroke-width="2.5"/>
  <ellipse cx="53" cy="53" rx="10" ry="5" fill="#f4ecf2" stroke="#140d0f" stroke-width="2.5"/>
</svg>`;

