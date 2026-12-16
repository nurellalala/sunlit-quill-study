// Spotify Web API, signed in with the user's own Spotify developer app (PKCE: a Client ID, no secret).
// Used to fill in song artists (and missing titles) and to import a playlist's songs.
import { getState, update } from './store.js';
import { WEB_URL } from './google.js';
import { uid } from './util.js';

const TOKEN_KEY = 'nurels-nook:spotify-token';
const PENDING_KEY = 'nurels-nook:spotify-pending';
const SCOPES = 'playlist-read-private playlist-read-collaborative';

export const redirectUri = () => (location.protocol === 'file:' ? WEB_URL : location.origin + location.pathname);
export const spotifyClientId = () => (getState().settings.spotify?.clientId || '').trim();
export const setSpotifyClientId = (id) => update((s) => { s.settings.spotify = { ...(s.settings.spotify || {}), clientId: id.trim() }; });

const readToken = () => { try { return JSON.parse(localStorage.getItem(TOKEN_KEY)) || null; } catch { return null; } };
const saveToken = (j) => {
  const old = readToken();
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ access: j.access_token, refresh: j.refresh_token || old?.refresh, expires: Date.now() + (j.expires_in || 3600) * 1000 }));
};
export const spotifyConnected = () => !!readToken()?.refresh || (readToken()?.expires || 0) > Date.now();
export const spotifyDisconnect = () => localStorage.removeItem(TOKEN_KEY);

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Leaves the page for Spotify's sign-in; `after` ({do, pl}) runs when it comes back. */
export async function spotifyConnect(after) {
  if (location.protocol === 'file:') throw new Error(`Spotify sign-in needs the web version: ${WEB_URL}`);
  const id = spotifyClientId();
  if (!id) throw new Error('Add your Spotify Client ID first.');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  localStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state, hash: location.hash, after }));
  const q = new URLSearchParams({ response_type: 'code', client_id: id, scope: SCOPES, redirect_uri: redirectUri(), code_challenge_method: 'S256', code_challenge: challenge, state });
  location.assign(`https://accounts.spotify.com/authorize?${q}`);
}

/** At start-up: finishes a sign-in Spotify just sent the user back from. Returns the pending action, if any. */
export async function handleSpotifyReturn() {
  const q = new URLSearchParams(location.search);
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return null;
  let pending = null;
  try { pending = JSON.parse(localStorage.getItem(PENDING_KEY)); } catch { /* none */ }
  if (!pending || pending.state !== q.get('state')) return null;
  localStorage.removeItem(PENDING_KEY);
  history.replaceState(null, '', location.pathname + (pending.hash || ''));
  if (q.has('error')) return { ...pending.after, error: q.get('error') === 'access_denied' ? 'Spotify sign-in was cancelled.' : `Spotify said: ${q.get('error')}` };
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(), client_id: spotifyClientId(), code_verifier: pending.verifier }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ...pending.after, error: `Spotify sign-in failed: ${j.error_description || j.error || r.status}` };
  saveToken(j);
  return pending.after || null;
}

async function accessToken() {
  const t = readToken();
  if (!t) return null;
  if (t.expires > Date.now() + 60_000) return t.access;
  if (!t.refresh) return null;
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: spotifyClientId() }),
  });
  if (!r.ok) { spotifyDisconnect(); return null; }
  saveToken(await r.json());
  return readToken().access;
}

/** GET from the Web API. Throws {needsLogin} when there is no usable sign-in. */
async function api(path) {
  const tok = await accessToken();
  if (!tok) throw Object.assign(new Error('Sign in to Spotify first.'), { needsLogin: true });
  const r = await fetch(path.startsWith('http') ? path : `https://api.spotify.com/v1${path}`, { headers: { Authorization: `Bearer ${tok}` } });
  if (r.status === 401) { spotifyDisconnect(); throw Object.assign(new Error('Spotify sign-in expired.'), { needsLogin: true }); }
  if (r.status === 429) { await new Promise((ok) => setTimeout(ok, (+r.headers.get('Retry-After') || 2) * 1000)); return api(path); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message ? `Spotify: ${j.error.message}` : `Spotify answered ${r.status}`);
  return j;
}

const trackId = (url) => url?.match(/open\.spotify\.com\/track\/([A-Za-z0-9]{22})/)?.[1];
const artistsOf = (t) => (t.artists || []).map((a) => a.name).filter(Boolean).join(', ');

/** Fills in the artist (and a still-missing title) of every Spotify song in the playlist. Returns how many changed. */
export async function fillArtists(plId) {
  const p = getState().playlists.find((x) => x.id === plId);
  const ids = [...new Set((p?.tracks || []).filter((t) => trackId(t.url) && (!t.artist || t.needsTitle)).map((t) => trackId(t.url)))];
  const info = {};
  for (let i = 0; i < ids.length; i += 50) {
    const j = await api(`/tracks?ids=${ids.slice(i, i + 50).join(',')}`);
    (j.tracks || []).forEach((t) => { if (t) info[t.id] = { title: t.name, artist: artistsOf(t) }; });
  }
  let n = 0;
  update((s) => {
    s.playlists.find((x) => x.id === plId)?.tracks.forEach((t) => {
      const g = info[trackId(t.url)];
      if (!g) return;
      if (t.needsTitle || /^Song \d+$/.test(t.title)) t.title = g.title;
      if (!t.artist && g.artist) t.artist = g.artist;
      delete t.needsTitle;
      n++;
    });
  });
  return n;
}

/** Adds every song of a Spotify playlist link that isn't in the list yet. Returns how many were added. */
export async function importPlaylist(plId, url) {
  const id = url?.match(/playlist\/([A-Za-z0-9]{22})/)?.[1];
  if (!id) throw new Error('That isn’t a Spotify playlist link.');
  const found = [];
  let next = `/playlists/${id}/tracks?limit=100&fields=next,items(track(id,name,type,artists(name)))`;
  while (next) {
    const j = await api(next);
    (j.items || []).forEach(({ track: t }) => { if (t?.id && t.type === 'track') found.push(t); });
    next = j.next;
  }
  let added = 0;
  update((s) => {
    const p = s.playlists.find((x) => x.id === plId);
    if (!p) return;
    const have = new Set(p.tracks.map((t) => trackId(t.url)).filter(Boolean));
    for (const t of found) {
      if (have.has(t.id)) continue;
      have.add(t.id);
      p.tracks.push({ id: uid(), title: t.name, artist: artistsOf(t), url: `https://open.spotify.com/track/${t.id}`, hasAudio: false });
      added++;
    }
  });
  return added;
}
