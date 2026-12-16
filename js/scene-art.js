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

// Soft wisps that drift up over the steam painted on the cup: wide, blurred strokes that fade
// toward the top, bent by a slowly changing turbulence so they curl like real steam.
export const STEAM = `
<svg viewBox="0 0 60 90" class="steam" aria-hidden="true">
  <defs>
    <linearGradient id="steam-fade" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/>
      <stop offset="0.18" stop-color="#fff" stop-opacity="0.55"/>
      <stop offset="0.6" stop-color="#fff" stop-opacity="0.25"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <filter id="steam-curl" x="-60%" y="-20%" width="220%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="2" seed="4">
        <animate attributeName="baseFrequency" dur="14s" values="0.035 0.05;0.045 0.035;0.035 0.05" repeatCount="indefinite"/>
      </feTurbulence>
      <feDisplacementMap in="SourceGraphic" scale="14"/>
      <feGaussianBlur stdDeviation="2.2"/>
    </filter>
  </defs>
  <g filter="url(#steam-curl)" stroke="url(#steam-fade)" fill="none" stroke-linecap="round">
    <path class="s1" stroke-width="7" d="M30 88 C24 72 36 62 30 48 C25 36 34 26 31 10" />
    <path class="s2" stroke-width="5" d="M36 86 C32 72 42 60 37 46 C33 34 40 24 38 6" />
    <path class="s3" stroke-width="6" d="M24 88 C20 74 30 64 26 50 C22 40 28 30 25 14" />
  </g>
</svg>`;

