// Shared bits for playlists: turning Spotify / YouTube / SoundCloud links into embeddable players,
// and playlist covers (your own picture, or a soft colour picked from the playlist's mood).
import { esc } from './util.js';
import { icon } from './icons.js';
import { blobURL } from './db.js';

export function toEmbed(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, '');
    if (h.endsWith('spotify.com')) {
      const path = u.pathname.replace(/^\/intl-[a-z-]+/i, '').replace(/^\/embed/, '');
      // Spotify draws a compact player at 152px (80px in the docked bar) and a full one at 352px
      const compact = /^\/(track|episode)\//.test(path);
      return { kind: `spotify ${compact ? 'compact' : 'full'}`, src: `https://open.spotify.com/embed${path}` };
    }
    if (h.endsWith('youtube.com') || h === 'youtu.be' || h.endsWith('youtube-nocookie.com')) {
      const list = u.searchParams.get('list');
      const v = h === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || (u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : '');
      if (v && v !== 'videoseries') return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${v}${list ? `?list=${list}` : ''}` };
      if (list) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}` };
    }
    if (h.endsWith('soundcloud.com')) return { kind: 'soundcloud', src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%23c9a25e` };
  } catch { /* not a URL */ }
  return null;
}

/* ---------- covers ---------- */
const MOOD_COLOURS = [
  [/nasheed|quran|qur|dhikr|zikir|islam|tilawah/i, ['#d8b46a', '#245a48']],
  [/calm|focus|study|deep|lofi|lo-fi|chill/i, ['#8fae8b', '#3f6b57']],
  [/rain|melanchol|sad|blue|night/i, ['#8aa1b8', '#3c4f6b']],
  [/romance|love|sweet/i, ['#e7a7a0', '#a4506a']],
  [/tension|battle|dark|villain|war|thrill/i, ['#b0584a', '#3d1f24']],
  [/wonder|magic|dream|fantasy/i, ['#b4a0d8', '#4f3d7a']],
  [/happy|joy|morning|bright/i, ['#f3c36b', '#d9774a']],
];
function hue(str) { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
export function coverColours(p) {
  const key = `${p.groupValue || ''} ${p.name || ''} ${p.description || ''}`;
  for (const [re, c] of MOOD_COLOURS) if (re.test(key)) return c;
  const h = hue(p.id + p.name);
  return [`hsl(${h} 45% 70%)`, `hsl(${(h + 35) % 360} 40% 32%)`];
}

/** A square cover: the uploaded picture if there is one (filled in by hydrateCovers), else a gradient. */
export function coverHTML(p, cls = '') {
  const [a, z] = coverColours(p);
  return `<span class="pl-cover ${cls}" style="--ca:${a};--cz:${z}">
    ${p.hasCover ? `<img data-plcover="${p.id}" alt="">` : `<span class="pc-ic">${icon(p.type === 'study' ? 'timer' : 'music')}</span><span class="pc-name">${esc(p.name)}</span>`}
  </span>`;
}
export function hydrateCovers(root) {
  root.querySelectorAll('img[data-plcover]').forEach(async (img) => {
    const u = await blobURL(`plcover:${img.dataset.plcover}`);
    if (u) img.src = u; else img.remove();
  });
}
