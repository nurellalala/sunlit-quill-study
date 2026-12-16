// Desk artwork: the bundled study-desk picture, the cat, and the small SVG overlays drawn
// on the picture (the timer face on the clock, steam over the mug).
// Class names (clock-ring, clock-hand, steam …) are behaviour hooks used by scene.js; keep them.

/** Image paths, resolved relative to this module. Written out in full so Vite bundles them on build. */
export const ART = {
  scene: new URL('../assets/bg/study-desk.webp', import.meta.url).href,
  catSleep: new URL('../assets/desk/cat-sleep.webp', import.meta.url).href,
  catAwake: new URL('../assets/desk/cat-awake.webp', import.meta.url).href,
  // the cat on the move (walk frames face right; scene.js mirrors them to walk left)
  catPoses: {
    walk1: new URL('../assets/desk/cat-walk1.webp', import.meta.url).href,
    walk2: new URL('../assets/desk/cat-walk2.webp', import.meta.url).href,
    walk3: new URL('../assets/desk/cat-walk3.webp', import.meta.url).href,
    walk4: new URL('../assets/desk/cat-walk4.webp', import.meta.url).href,
    stand: new URL('../assets/desk/cat-stand.webp', import.meta.url).href,
    stretch: new URL('../assets/desk/cat-stretch.webp', import.meta.url).href,
    sit: new URL('../assets/desk/cat-sit.webp', import.meta.url).href,
  },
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

