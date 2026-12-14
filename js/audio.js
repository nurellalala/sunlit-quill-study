// Procedural Web Audio: chime, page turns, cat sounds, and rain/room-tone ambience.
// No audio files needed — everything is synthesized.
let ctx = null;
let master = null;
let amb = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noiseBuffer(c, seconds = 3, color = 'white') {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0, b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else if (color === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    } else d[i] = w;
  }
  return buf;
}

/** Warm brass desk-clock chime. */
export function chime() {
  const c = ac(); if (!c) return;
  const strike = (t0, f0) => {
    [1, 2.76, 5.4, 8.93].forEach((m, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f0 * m;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22 / (i + 1), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6 / (i * 0.6 + 1));
      o.connect(g).connect(master);
      o.start(t0); o.stop(t0 + 3);
    });
  };
  const t = c.currentTime;
  strike(t, 659.25);
  strike(t + 0.45, 523.25);
  strike(t + 0.9, 783.99);
}

export function pageTurn(volume = 0.25) {
  const c = ac(); if (!c) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.6);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 0.8;
  const t = c.currentTime;
  bp.frequency.setValueAtTime(1400, t);
  bp.frequency.exponentialRampToValueAtTime(4200, t + 0.25);
  bp.frequency.exponentialRampToValueAtTime(1800, t + 0.5);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.08);
  g.gain.exponentialRampToValueAtTime(volume * 0.4, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  src.connect(bp).connect(g).connect(master);
  src.start(t); src.stop(t + 0.6);
}

export function purr() {
  const c = ac(); if (!c) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 2.2, 'brown');
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 180;
  const g = c.createGain();
  const lfo = c.createOscillator(), lfoG = c.createGain();
  lfo.frequency.value = 26; lfoG.gain.value = 0.35;
  lfo.connect(lfoG).connect(g.gain);
  const t = c.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.3);
  g.gain.linearRampToValueAtTime(0.0001, t + 2);
  src.connect(lp).connect(g).connect(master);
  src.start(t); lfo.start(t); src.stop(t + 2.2); lfo.stop(t + 2.2);
}

export function meow() {
  const c = ac(); if (!c) return;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 900; f1.Q.value = 4;
  const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 2200; f2.Q.value = 6;
  const g = c.createGain();
  const t = c.currentTime;
  o.frequency.setValueAtTime(480, t);
  o.frequency.linearRampToValueAtTime(820, t + 0.18);
  o.frequency.linearRampToValueAtTime(560, t + 0.55);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.12, t + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); g.connect(master);
  o.start(t); o.stop(t + 0.65);
}

export function click() {
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = 1800;
  const t = c.currentTime;
  g.gain.setValueAtTime(0.05, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.05);
}

/** Soft library ambience: distant rain + low room tone + occasional page turns. */
export function setAmbience(on) {
  const c = ac(); if (!c) return;
  if (on && !amb) {
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.linearRampToValueAtTime(1, c.currentTime + 2.5);
    out.connect(master);

    const rain = c.createBufferSource();
    rain.buffer = noiseBuffer(c, 6, 'pink'); rain.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    const rg = c.createGain(); rg.gain.value = 0.22;
    rain.connect(hp).connect(lp).connect(rg).connect(out);

    const room = c.createBufferSource();
    room.buffer = noiseBuffer(c, 6, 'brown'); room.loop = true;
    const rlp = c.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 220;
    const roomG = c.createGain(); roomG.gain.value = 0.18;
    room.connect(rlp).connect(roomG).connect(out);

    rain.start(); room.start();
    const schedule = () => {
      amb.timer = setTimeout(() => {
        if (!amb) return;
        pageTurn(0.08 + Math.random() * 0.08);
        schedule();
      }, 12000 + Math.random() * 25000);
    };
    amb = { out, nodes: [rain, room], timer: null };
    schedule();
  } else if (!on && amb) {
    const a = amb; amb = null;
    clearTimeout(a.timer);
    a.out.gain.linearRampToValueAtTime(0.0001, c.currentTime + 1.2);
    setTimeout(() => { a.nodes.forEach((n) => n.stop()); a.out.disconnect(); }, 1400);
  }
}

export const ambienceOn = () => !!amb;
