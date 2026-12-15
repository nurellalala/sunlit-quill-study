// Shared bits for playlists: turning Spotify / YouTube / SoundCloud links into embeddable players,
// and playlist covers (your own picture, or a soft colour picked from the playlist's mood).
import { esc } from './util.js';
import { blobURL, putBlob } from './db.js';
import { byId, update } from './store.js';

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
const moodMatch = (p) => MOOD_COLOURS.some(([re]) => re.test(`${p.groupValue || ''} ${p.name || ''} ${p.description || ''}`));
export function coverColours(p) {
  const key = `${p.groupValue || ''} ${p.name || ''} ${p.description || ''}`;
  for (const [re, c] of MOOD_COLOURS) if (re.test(key)) return c;
  const h = hue(p.id + p.name);
  return [`hsl(${h} 45% 70%)`, `hsl(${(h + 35) % 360} 40% 32%)`];
}

/** A square album cover, best first: your own picture → the Spotify / YouTube / SoundCloud artwork
 *  (fetched once while online and kept for offline) → the book's cover → a cover drawn in the book's
 *  or mood's colours with the playlist's name, like a real record sleeve. */
export function coverHTML(p, cls = '') {
  if (!p) return `<span class="pl-cover ${cls}"></span>`;
  const book = p.type === 'soundtrack' && p.bookId ? byId('books', p.bookId) : null;
  let [a, z] = coverColours(p);
  if (book?.coverColor && !moodMatch(p)) [a, z] = [`color-mix(in srgb, ${book.coverColor} 45%, #f6e7cc)`, book.coverColor];
  const kicker = p.type === 'study' ? 'Study playlist' : book ? book.title : 'Soundtrack';
  const drawn = `<span class="pc-deco" aria-hidden="true"><i></i></span><span class="pc-kicker">${esc(kicker)}</span><span class="pc-name">${esc(p.name)}</span>`;
  const img = p.hasCover ? `<img data-plcover="${p.id}" alt="">`
    : p.artUrl ? `<img data-plart="${p.id}" data-src="${esc(p.artUrl)}" alt="">`
    : book?.hasCover ? `<img class="pc-book" data-bookcover="${book.id}" alt=""><span class="pc-scrim"></span>` : '';
  const wantArt = !p.hasCover && !p.artUrl && !p.artTried && p.embedUrl ? ` data-fetchart="${p.id}"` : '';
  return `<span class="pl-cover ${cls} ${img && !img.includes('pc-book') ? 'has-img' : ''}" style="--ca:${a};--cz:${z}"${wantArt}>${drawn}${img}</span>`;
}

/* artwork from the link's own service (no sign-in needed) */
async function findArt(url) {
  const e = toEmbed(url);
  if (!e) return '';
  const kind = e.kind.split(' ')[0];
  if (kind === 'youtube') {
    const v = /\/embed\/([\w-]{6,})/.exec(e.src)?.[1];
    return v && v !== 'videoseries' ? `https://i.ytimg.com/vi/${v}/hqdefault.jpg` : '';
  }
  const api = kind === 'spotify' ? `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}` : `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(url)}`;
  const r = await fetch(api);
  if (!r.ok) throw new Error('no art');
  return (await r.json()).thumbnail_url || '';
}
const fetching = new Set();
async function fetchArt(id) {
  const p = byId('playlists', id);
  if (!p || fetching.has(id) || !navigator.onLine) return;
  fetching.add(id);
  try {
    const art = await findArt(p.embedUrl);
    const url = p.embedUrl;
    // keep a copy so the cover shows offline too (skipped if the image host doesn't allow it)
    if (art) await fetch(art).then((r) => (r.ok ? r.blob() : null)).then((b) => b && putBlob(`plart:${id}`, b)).catch(() => {});
    update((s) => { const x = s.playlists.find((y) => y.id === id); if (x && x.embedUrl === url) { x.artUrl = art; x.artTried = true; } });
  } catch {
    update((s) => { const x = s.playlists.find((y) => y.id === id); if (x) x.artTried = true; }, { silent: true });
  } finally { fetching.delete(id); }
}

export function hydrateCovers(root) {
  const fill = (sel, key, fallback) => root.querySelectorAll(sel).forEach(async (img) => {
    img.onerror = () => img.remove();
    const u = await blobURL(key(img));
    if (u) img.src = u; else if (fallback?.(img)) img.src = fallback(img); else img.remove();
  });
  fill('img[data-plcover]', (i) => `plcover:${i.dataset.plcover}`);
  fill('img[data-plart]', (i) => `plart:${i.dataset.plart}`, (i) => (navigator.onLine ? i.dataset.src : ''));
  fill('img[data-bookcover]', (i) => `cover:${i.dataset.bookcover}`);
  root.querySelectorAll('[data-fetchart]').forEach((el) => fetchArt(el.dataset.fetchart));
}
