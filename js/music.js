// Playlists: its own section (#/music). A record shelf of playlist covers; tap one to open its page
// (#/music/<id>) with Play all / Shuffle, the track list (drag to reorder) and + Add track.
// Two sides: Study playlists (with "focus music" for the Pomodoro) and Book Soundtracks.
// Playing goes through js/player.js, so music keeps going in the now-playing bar everywhere.
import { getState, update, subscribe, byId } from './store.js';
import { esc, uid } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';
import { putBlob, delBlob } from './db.js';
import { current, navigate } from './router.js';
import { toEmbed, coverHTML, hydrateCovers } from './embed.js';
import * as player from './player.js';
import { spotifyClientId, setSpotifyClientId, spotifyConnected, spotifyConnect, spotifyDisconnect, fillArtists, importPlaylist, redirectUri, usePlayer, hasPlayerScopes, playerOffReason, playerError, clearPlayerError, spotifyPlayer } from './spotify.js';

export { toEmbed };
let root;
const ui = { side: 'study', book: 'all', group: 'none', adding: false, openId: null };
const MOODS = ['Calm focus', 'Deep work', 'Rainy melancholy', 'Romance', 'Tension', 'Battle', 'Wonder', 'Nasheed', 'Quran recitation'];
let lastPlayKey = '';

export function mountMusic(el) {
  root = el;
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('submit', onSubmit);
  el.addEventListener('pointerdown', onGrip);
  el.addEventListener('paste', onPaste);
  addEventListener('nook:spotify-player', () => { if (current().view === 'music') render(); });
  subscribe(() => isActive() && render());
  // repaint only when the song or play/pause changes (not on every second of progress)
  player.onPlayer((s) => {
    const key = `${s.playlist?.id}|${s.track?.id}|${s.playing}|${!!s.embed}`;
    if (key !== lastPlayKey) { lastPlayKey = key; isActive() && render(); }
  });
}
const isActive = () => current().view === 'music';

/* ---------------- helpers ---------------- */
const chapterTitle = (id) => { for (const b of getState().books) { const c = b.chapters.find((x) => x.id === id); if (c) return c.title; } return ''; };
function groupName(p, by) {
  if (by === 'none') return '';
  if (by === 'book') return byId('books', p.bookId)?.title || 'No book';
  if (by === 'character') return p.groupBy === 'character' ? byId('characters', p.groupValue)?.name || 'Unknown character' : 'Other';
  if (by === 'chapter') return p.groupBy === 'chapter' ? chapterTitle(p.groupValue) || 'Unknown chapter' : 'Other';
  return p.groupBy === 'mood' && p.groupValue ? p.groupValue : 'Any mood';
}
const tagOf = (p) => (p.groupBy === 'character' ? byId('characters', p.groupValue)?.name : p.groupBy === 'chapter' ? chapterTitle(p.groupValue) : p.groupBy === 'mood' ? p.groupValue : '');
const songs = (n) => `${n} song${n === 1 ? '' : 's'}`;
const SOURCES = { spotify: 'Spotify', youtube: 'YouTube', soundcloud: 'SoundCloud' };
const source = (p) => { const e = toEmbed(p.embedUrl); return e ? SOURCES[e.kind.split(' ')[0]] : ''; };
const eq = '<span class="eq" aria-label="Playing"><i></i><i></i><i></i></span>';

/* ---------------- page ---------------- */
export function render() {
  if (!root) return;
  const sub = current().sub;
  const open = sub && byId('playlists', sub);
  if (sub && !open) return navigate('music');
  if (open && ui.openId !== open.id) { ui.openId = open.id; ui.adding = ui.newId === open.id && !(toEmbed(open.embedUrl) && !toEmbed(open.embedUrl).kind.includes('compact')); ui.newId = null; ui.side = open.type; }
  if (!open) ui.openId = null;
  const scrollY = root.scrollTop;
  root.innerHTML = open ? detail(open) : shelf();
  fetchTitles(open);
  hydrateCovers(root);
  root.scrollTop = open && ui.keepScroll !== open.id ? 0 : scrollY;
  ui.keepScroll = open?.id || null;
}

function shelf() {
  const s = getState();
  if (ui.book !== 'all' && !byId('books', ui.book)) ui.book = 'all';
  const study = ui.side === 'study';
  const all = ui.book === 'all';
  const bk = all ? null : byId('books', ui.book);
  const sound = s.playlists.filter((p) => p.type === 'soundtrack');
  const studyList = s.playlists.filter((p) => p.type === 'study');
  const list = study ? studyList : sound.filter((p) => all || p.bookId === ui.book);
  let by = study ? 'mood' : ui.group;
  if (by === 'book' && !all) by = 'none';
  const groups = {};
  list.forEach((p) => (groups[groupName(p, by)] ||= []).push(p));
  const names = Object.keys(groups).sort((a, z) => (a === 'Other' || a === 'No book') - (z === 'Other' || z === 'No book') || a.localeCompare(z));
  const hideTitle = by === 'none' || (names.length === 1 && names[0] === 'Any mood');
  const showBook = !study && all;
  const fm = s.settings.focusMusic || {};
  return `
    <div class="view-head">
      <div><p class="eyebrow">Music for studying &amp; writing</p><h1>Playlists</h1></div>
      <div class="row gap wrap">
        <div class="seg" role="tablist" aria-label="Playlist type">
          <button class="${study ? 'on' : ''}" data-a="side" data-v="study" role="tab" aria-selected="${study}">${icon('timer')} Study · ${studyList.length}</button>
          <button class="${study ? '' : 'on'}" data-a="side" data-v="soundtrack" role="tab" aria-selected="${!study}">${icon('music')} Book Soundtracks · ${sound.length}</button>
        </div>
        <button class="btn btn-primary" data-a="newPl">${icon('plus')} New playlist</button>
      </div>
    </div>
    ${study ? `
    <div class="focus-music card-parchment">
      <span class="fm-ic">${icon('timer')}</span>
      <div class="fm-text"><strong>Focus music</strong><small>Starts when a focus session or writing sprint starts${fm.pauseOnBreak === false ? '' : ', pauses on breaks'}.</small></div>
      <select class="input sm" data-a="focusPl" aria-label="Focus music playlist"><option value="">Off</option>${studyList.concat(sound).map((p) => `<option value="${p.id}" ${p.id === fm.plId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <label class="check-row small"><input type="checkbox" data-a="focusPause" ${fm.pauseOnBreak === false ? '' : 'checked'}> Pause on breaks</label>
    </div>` : `
    <div class="toolbar pl-tools">
      <div class="course-pills" role="tablist" aria-label="Books">
        <button class="course-pill ${all ? 'on' : ''}" data-a="book" data-id="all" role="tab" aria-selected="${all}">All books · ${sound.length}</button>
        ${s.books.map((b) => `<button class="course-pill ${b.id === ui.book ? 'on' : ''}" style="--c:${esc(b.coverColor)}" data-a="book" data-id="${b.id}" role="tab" aria-selected="${b.id === ui.book}"><i></i>${esc(b.title)} · ${sound.filter((p) => p.bookId === b.id).length}</button>`).join('')}
      </div>
      <label class="field inline"><span>Group by</span><select class="input sm" data-a="group">${[['none', 'Nothing (one shelf)'], ...(all ? [['book', 'Book']] : []), ['mood', 'Mood'], ['character', 'Character'], ['chapter', 'Chapter']].map(([k, l]) => `<option value="${k}" ${by === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>`}
    ${names.map((n) => `${hideTitle ? '' : `<h3 class="group-title">${esc(n)}</h3>`}<div class="rec-shelf">${groups[n].map((p) => record(p, showBook)).join('')}</div>`).join('')
      || `<div class="empty-state card-parchment">${icon('music', 'xl')}<p>${study ? 'No study playlists yet.' : bk ? `No soundtrack for ${esc(bk.title)} yet.` : s.books.length ? 'No book soundtracks yet.' : 'Start a book in Book Studio, then give it a soundtrack here.'} Upload songs, paste a Spotify or YouTube link, or build a track list.</p>
        <button class="btn btn-primary" data-a="newPl">${icon('plus')} New playlist</button></div>`}`;
}

function record(p, showBook = false) {
  const book = showBook && byId('books', p.bookId);
  const np = player.state();
  const isNow = np.playlist?.id === p.id && np.playing;
  const meta = [songs(p.tracks.length), source(p)].filter(Boolean).join(' · ');
  return `<div class="rec ${isNow ? 'now' : ''}">
    <div class="rec-sleeve">
      <button class="rec-art" data-a="open" data-id="${p.id}" aria-label="Open ${esc(p.name)}"><span class="vinyl"></span>${coverHTML(p)}</button>
      <button class="rec-play" data-a="playPl" data-id="${p.id}" aria-label="${isNow ? 'Pause' : 'Play'} ${esc(p.name)}">${icon(isNow ? 'pause' : 'play')}</button>
    </div>
    <button class="rec-text" data-a="open" data-id="${p.id}"><strong>${isNow ? eq : ''}${esc(p.name)}</strong><small>${esc(meta)}</small></button>
    ${book ? `<button class="rec-book" style="--c:${esc(book.coverColor)}" data-a="book" data-id="${book.id}" title="Show only ${esc(book.title)}"><i></i><span>${esc(book.title)}</span></button>` : ''}
  </div>`;
}

function detail(p) {
  const np = player.state();
  const here = np.playlist?.id === p.id;
  const bk = p.type === 'soundtrack' ? byId('books', p.bookId) : null;
  const tag = tagOf(p);
  const emb = toEmbed(p.embedUrl);
  const playable = p.tracks.filter(player.isPlayable).length;
  const playingHere = here && np.playing;
  // one list: the app's own. A Spotify/YouTube playlist with no songs yet opens with the paste box ready
  const fromService = emb && !emb.kind.includes('compact');
  const adding = ui.adding || (fromService && !p.tracks.length);
  return `
    <button class="btn btn-sm btn-ghost pl-back" data-a="back">${icon('back')} Playlists</button>
    <header class="pl-hero">
      <div class="pl-hero-art">
        <span class="vinyl ${playingHere ? 'spin' : ''}"></span>${coverHTML(p, 'lg')}
        <label class="pl-cover-btn" title="Change cover">${icon('image')}<input type="file" accept="image/*" data-a="cover" hidden></label>
      </div>
      <div class="pl-hero-text">
        <p class="eyebrow">${p.type === 'study' ? 'Study playlist' : 'Book soundtrack'}</p>
        <h1>${esc(p.name)}</h1>
        <p class="pl-badges">${bk ? `<span class="badge ghost">${icon('book')} ${esc(bk.title)}</span>` : ''}${tag ? `<span class="badge ghost">${esc(p.groupBy)}: ${esc(tag)}</span>` : ''}<span class="badge ghost">${songs(p.tracks.length)}</span>${emb ? `<span class="badge ghost">${icon('link')} ${source(p)}</span>` : ''}</p>
        ${p.description ? `<p class="muted pl-desc">${esc(p.description)}</p>` : ''}
        <div class="row gap wrap pl-actions">
          ${playable ? `<button class="btn btn-primary" data-a="${playingHere && !np.embed ? 'pauseAll' : 'playAll'}" data-id="${p.id}">${icon(playingHere && !np.embed ? 'pause' : 'play')} ${playingHere && !np.embed ? 'Pause' : 'Play all'}</button>
            <button class="btn ${np.shuffle ? 'btn-emerald' : ''}" data-a="shuffleAll" data-id="${p.id}">${icon('shuffle')} Shuffle</button>` : ''}
          ${emb ? `<button class="btn ${playable ? '' : 'btn-primary'}" data-a="playEmbed" data-id="${p.id}">${icon('play')} Play ${source(p)} ${emb.kind.includes('compact') ? 'song' : 'playlist'}</button>` : ''}
          <button class="icon-btn" data-a="editPl" data-id="${p.id}" title="Edit" aria-label="Edit playlist">${icon('edit')}</button>
          <button class="icon-btn" data-a="delPl" data-id="${p.id}" title="Delete" aria-label="Delete playlist">${icon('trash')}</button>
          ${p.hasCover ? `<button class="link-btn" data-a="rmCover" data-id="${p.id}">Remove cover</button>` : ''}
        </div>
        ${bgNote(p)}
      </div>
    </header>
    
    <section class="pl-tracks card-parchment">
      ${p.tracks.length ? `<ol class="tracklist" data-pl="${p.id}">${p.tracks.map((t, i) => {
        const cur = here && np.track?.id === t.id;
        return `<li class="tr ${cur ? 'cur' : ''}" data-id="${t.id}">
          <span class="grip" title="Drag to reorder" aria-label="Drag to reorder">${icon('grip')}</span>
          <span class="tr-n">${cur && np.playing ? eq : i + 1}</span>
          <button class="tr-main" data-a="playTrack" data-id="${t.id}" ${player.isPlayable(t) ? '' : 'disabled'}><strong>${esc(t.title)}</strong>${t.artist ? `<small>${esc(t.artist)}</small>` : ''}</button>
          ${t.hasAudio ? '<span class="badge ghost">file</span>' : t.url ? `<span class="badge ghost">${toEmbed(t.url) ? source({ embedUrl: t.url }) : 'link'}</span>` : '<span class="badge ghost">no audio</span>'}
          <button class="icon-btn xs tr-edit" data-a="editTrack" data-id="${t.id}" aria-label="Edit name of ${esc(t.title)}" title="Edit title and artist">${icon('edit')}</button>
          <button class="icon-btn xs" data-a="delTrack" data-id="${t.id}" aria-label="Remove ${esc(t.title)}">${icon('x')}</button>
        </li>`;
      }).join('')}</ol>${namesNote(p)}` : `<p class="empty-note">Let’s fill this space with melodies you love. Paste a song link or upload your own music.</p>`}
      ${adding ? `
      <form class="track-add" data-pl="${p.id}">
        <input class="input sm" name="title" placeholder="Song title" autofocus>
        <input class="input sm" name="artist" placeholder="Artist">
        <input class="input sm" name="url" placeholder="Spotify / YouTube / .mp3 link (optional)">
        <label class="btn btn-sm btn-ghost" title="Upload audio files">${icon('upload')} Upload songs<input type="file" accept="audio/*" name="audio" multiple hidden></label>
        <div class="row gap"><button class="btn btn-sm btn-primary">${icon('plus')} Add</button>${p.tracks.length || !fromService ? '<button type="button" class="btn btn-sm btn-ghost" data-a="addOff">Done</button>' : ''}</div>
        <p class="muted small">Upload one or more audio files (they’re saved in this browser and work offline), or type a song and paste its link.</p>
        <details class="paste-import" ${emb?.kind.startsWith('spotify') ? 'open' : ''}><summary>${icon('list')} Paste from Spotify (a whole playlist at once)</summary>
          <textarea class="input sm" name="paste" rows="3" placeholder="https://open.spotify.com/track/…&#10;https://open.spotify.com/track/…"></textarea>
          <p class="muted small">In the Spotify app on a computer: open the playlist, click one song, press <kbd>Ctrl</kbd>+<kbd>A</kbd> (<kbd>⌘</kbd>+<kbd>A</kbd> on Mac) to select them all, then <kbd>Ctrl</kbd>+<kbd>C</kbd> (<kbd>⌘</kbd>+<kbd>C</kbd>). Paste here and press <strong>Add songs</strong>. YouTube and SoundCloud links (one per line) work too.</p>
          <button type="button" class="btn btn-sm btn-primary" data-a="pasteAdd">${icon('plus')} Add songs</button>
          ${/spotify\.com\/(?:intl-[a-z-]+\/)?playlist\//.test(p.embedUrl || '') ? `<button type="button" class="btn btn-sm" data-a="spImport">${icon('download')} Import the whole playlist from Spotify</button>` : ''}
        </details>
      </form>` : `<button class="btn btn-sm add-track-btn" data-a="addOn">${icon('plus')} Add songs</button>`}
    </section>`;
}

/* ---------------- create / edit ---------------- */
function plModal(p) {
  const s0 = getState();
  const isNew = !p;
  const defaultBook = ui.book !== 'all' ? ui.book : s0.settings.activeBookId || s0.books[0]?.id || '';
  p = p || { id: uid(), name: '', type: ui.side, bookId: ui.side === 'study' ? null : defaultBook, groupBy: 'mood', groupValue: '', embedUrl: '', description: '', tracks: [], hasCover: false };
  const valueField = (groupBy, bookId) => {
    const s = getState();
    if (groupBy === 'character') return `<select class="input" name="groupValue">${s.characters.filter((c) => !bookId || c.bookId === bookId).map((c) => `<option value="${c.id}" ${c.id === p.groupValue ? 'selected' : ''}>${esc(c.name)}</option>`).join('') || '<option value="">(no characters)</option>'}</select>`;
    if (groupBy === 'chapter') {
      const bk = byId('books', bookId);
      return `<select class="input" name="groupValue">${(bk?.chapters || []).map((c) => `<option value="${c.id}" ${c.id === p.groupValue ? 'selected' : ''}>${esc(c.title)}</option>`).join('') || '<option value="">(pick a book with chapters)</option>'}</select>`;
    }
    if (groupBy === 'mood') return `<input class="input" name="groupValue" value="${esc(byId('characters', p.groupValue) || chapterTitle(p.groupValue) ? '' : p.groupValue)}" placeholder="Calm focus, Rainy melancholy, Nasheed…" list="moodList"><datalist id="moodList">${MOODS.map((m) => `<option>${m}</option>`).join('')}</datalist>`;
    return `<input class="input" name="groupValue" value="" disabled placeholder="—">`;
  };
  const bookRow = (type) => (type === 'study' ? '' : `<span>Book</span><select class="input" name="bookId"><option value="">— none —</option>${getState().books.map((x) => `<option value="${x.id}" ${x.id === p.bookId ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select>`);
  const groupOpts = (type) => (type === 'study' ? ['mood', 'general'] : ['mood', 'character', 'chapter', 'general']).map((g) => `<option ${g === p.groupBy ? 'selected' : ''}>${g}</option>`).join('');
  modal({
    title: isNew ? 'New playlist' : 'Edit playlist',
    wide: true,
    body: `<div class="form-grid">
      <label class="field span2"><span>Name</span><input class="input" name="name" value="${esc(p.name)}" autofocus></label>
      <label class="field"><span>Type</span><select class="input" name="type"><option value="study" ${p.type === 'study' ? 'selected' : ''}>Study Focus</option><option value="soundtrack" ${p.type === 'soundtrack' ? 'selected' : ''}>Book Soundtrack</option></select></label>
      <label class="field bk"${p.type === 'study' ? ' hidden' : ''}>${bookRow(p.type)}</label>
      <label class="field"><span>Organise by</span><select class="input" name="groupBy">${groupOpts(p.type)}</select></label>
      <label class="field gv"><span>Which one</span>${valueField(p.groupBy, p.bookId)}</label>
      <label class="field span2"><span>Spotify / YouTube / SoundCloud link (optional)</span><input class="input" name="embedUrl" value="${esc(p.embedUrl)}" placeholder="https://open.spotify.com/playlist/…"></label>
      <label class="field span2"><span>Description</span><textarea class="input" rows="2" name="description">${esc(p.description)}</textarea></label>
      ${isNew ? `<label class="field span2"><span>Cover picture (optional; otherwise it gets a colour from its mood)</span><input class="input" type="file" accept="image/*" name="coverFile"></label>` : ''}
    </div>`,
    onOpen: (m) => m.addEventListener('change', (e) => {
      const d = formData(m);
      if (e.target.name === 'type') {
        const bk = m.querySelector('.bk');
        bk.hidden = d.type === 'study';
        bk.innerHTML = bookRow(d.type);
        if (d.type === 'soundtrack' && !p.bookId) bk.querySelector('select').value = defaultBook;
        m.querySelector('[name=groupBy]').innerHTML = groupOpts(d.type);
      }
      if (['groupBy', 'bookId', 'type'].includes(e.target.name)) {
        const f = formData(m);
        m.querySelector('.gv').innerHTML = `<span>Which one</span>${valueField(f.groupBy, f.bookId)}`;
      }
    }),
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: isNew ? 'Create playlist' : 'Save', kind: 'primary',
        onClick: (m) => {
          const d = formData(m);
          if (!d.name.trim()) { toast('Name the playlist first.', { kind: 'error' }); return false; }
          if (d.embedUrl && !toEmbed(d.embedUrl)) toast('That link can’t be played here, so it will open in a new tab instead.', { kind: 'info' });
          const file = m.querySelector('[name=coverFile]')?.files[0];
          delete d.coverFile;
          const next = { ...p, ...d, name: d.name.trim(), bookId: d.type === 'study' ? null : d.bookId || null, groupValue: d.groupValue || '' };
          // a new link gets its own artwork
          if ((d.embedUrl || '') !== (p.embedUrl || '')) { next.artUrl = ''; next.artTried = false; delBlob(`plart:${p.id}`); }
          ui.side = next.type;
          if (next.type === 'soundtrack' && ui.book !== 'all' && next.bookId !== ui.book) ui.book = next.bookId || 'all';
          const save = () => update((s) => {
            const i = s.playlists.findIndex((x) => x.id === p.id);
            if (i >= 0) s.playlists[i] = next; else s.playlists.push(next);
          });
          if (file) putBlob(`plcover:${p.id}`, file).then(() => { next.hasCover = true; save(); });
          else save();
          if (isNew) { ui.newId = p.id; navigate('music', p.id); }
          // the first study playlist becomes the focus music, so it starts with the Pomodoro
          if (isNew && next.type === 'study' && !getState().settings.focusMusic?.plId) {
            update((s) => (s.settings.focusMusic = { pauseOnBreak: true, ...s.settings.focusMusic, plId: next.id }));
            toast(`“${next.name}” will play when a focus session starts. Change it under Focus music.`, { kind: 'success', timeout: 6000 });
          }
        },
      },
    ],
  });
}

/* ---------------- events ---------------- */
async function onClick(e) {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox')) return;
  const id = el.dataset.id;
  const p = byId('playlists', ui.openId);
  switch (el.dataset.a) {
    case 'side': ui.side = el.dataset.v; return render();
    case 'book': ui.book = id; if (id !== 'all' && ui.group === 'book') ui.group = 'none'; return render();
    case 'open': return navigate('music', id);
    case 'back': return navigate('music');
    case 'newPl': return plModal(null);
    case 'editPl': return plModal(byId('playlists', id));
    case 'playPl': {
      const np = player.state();
      if (np.playlist?.id === id && np.playing && !np.embed) return player.pause();
      if (np.playlist?.id === id && !np.playing && np.track && !np.embed) return player.resume();
      const rp = player.resumePoint(id); // carry on where you left off
      return player.playPlaylist(id, rp?.trackId || null, { at: rp?.time || 0 });
    }
    case 'playAll': if (player.state().shuffle) player.setShuffle(false); return player.state().playlist?.id === id && player.state().track && !player.state().playing ? player.resume() : player.playPlaylist(id);
    case 'pauseAll': return player.pause();
    case 'shuffleAll': player.setShuffle(true); return player.playPlaylist(id);
    case 'playEmbed': return player.playLink(id);
    case 'playTrack': {
      const np = player.state();
      if (np.track?.id === id && !np.embed) return player.toggle();
      return player.playPlaylist(p.id, id);
    }
    case 'delPl': {
      const pl = byId('playlists', id);
      if (!(await confirmBox(`Delete the playlist “${pl?.name}” and its uploaded songs?`))) return;
      pl.tracks.forEach((t) => t.hasAudio && delBlob(`track:${t.id}`));
      if (pl.hasCover) delBlob(`plcover:${id}`);
      delBlob(`plart:${id}`);
      update((s) => {
        s.playlists = s.playlists.filter((x) => x.id !== id);
        if (s.settings.focusMusic?.plId === id) s.settings.focusMusic.plId = '';
      });
      player.playlistChanged(id);
      return navigate('music');
    }
    case 'delTrack': {
      const t = p.tracks.find((x) => x.id === id);
      if (t?.hasAudio) delBlob(`track:${id}`);
      update(() => (p.tracks = p.tracks.filter((x) => x.id !== id)));
      return player.playlistChanged(p.id);
    }
    case 'spArtists': return runSpotify({ do: 'artists', pl: p.id });
    case 'spPlayerRetry': clearPlayerError(); render(); return runSpotify({ do: 'player', pl: p.id });
    case 'spNewId': return spotifySetup({ do: 'player', pl: p.id });
    case 'spPlayer': return runSpotify({ do: 'player', pl: p.id });
    case 'spImport': return runSpotify({ do: 'import', pl: p.id });
    case 'editTrack': return editTrack(p, id);
    case 'retryNames': titleFailedAt.clear(); return fetchTitles(p, { tell: true });
    case 'pasteAdd': return pasteSongs(el.closest('.track-add'));
    case 'addOn': ui.adding = true; render(); return root.querySelector('.track-add [name=title]')?.focus();
    case 'addOff': ui.adding = false; return render();
    case 'rmCover': delBlob(`plcover:${id}`); return update(() => (byId('playlists', id).hasCover = false));
  }
}

async function onChange(e) {
  const t = e.target;
  const a = t.dataset.a;
  if (a === 'group') { ui.group = t.value; return render(); }
  if (a === 'focusPl') return update((s) => (s.settings.focusMusic = { pauseOnBreak: true, ...s.settings.focusMusic, plId: t.value }));
  if (a === 'focusPause') return update((s) => (s.settings.focusMusic = { ...s.settings.focusMusic, pauseOnBreak: t.checked }));
  if (a === 'cover' && t.files[0]) {
    const p = byId('playlists', ui.openId);
    await putBlob(`plcover:${p.id}`, t.files[0]);
    return update(() => (p.hasCover = true));
  }
  if (t.name === 'audio' && t.files.length && t.closest('.track-add')) return addFiles(t.closest('.track-add'), [...t.files]);
}

async function addFiles(form, files) {
  const p = byId('playlists', form.dataset.pl);
  const artist = form.querySelector('[name=artist]').value.trim();
  const added = [];
  for (const f of files) {
    const t = { id: uid(), title: f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '), artist, url: '', hasAudio: true };
    await putBlob(`track:${t.id}`, f);
    added.push(t);
  }
  update(() => p.tracks.push(...added));
  player.playlistChanged(p.id);
  toast(`Added ${songs(added.length)}.`, { kind: 'success', timeout: 2500 });
}

/* ---------------- songs pasted from Spotify ---------------- */
// Spotify copies the selected songs as links (or spotify:track: codes), one per line
function pasteSongs(form) {
  const p = byId('playlists', form.dataset.pl);
  const text = form.querySelector('[name=paste]').value;
  const seen = new Set(p.tracks.map((t) => t.url));
  const urls = [];
  for (const m of text.matchAll(/(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})|(https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?[^\s]+|youtu\.be\/[^\s]+|soundcloud\.com\/[^\s]+))/g)) {
    const url = m[1] ? `https://open.spotify.com/track/${m[1]}` : m[2];
    if (!seen.has(url)) { seen.add(url); urls.push(url); }
  }
  if (!urls.length) { toast(text.trim() ? 'No Spotify song links found in that. Copy the songs in the Spotify app (Ctrl+A, then Ctrl+C) and paste again.' : 'Paste the songs first.', { kind: 'error' }); return; }
  const names = form._names || {};
  update(() => p.tracks.push(...urls.map((url, i) => {
    const n = names[url];
    return n ? { id: uid(), title: n.title, artist: n.artist || '', url, hasAudio: false, ...(n.artist ? {} : { needsTitle: true }) }
      : { id: uid(), title: `Song ${p.tracks.length + i + 1}`, artist: '', url, hasAudio: false, needsTitle: true };
  })));
  player.playlistChanged(p.id);
  form.querySelector('[name=paste]').value = '';
  form._names = null;
  toast(`Added ${songs(urls.length)}. Their names are filled in from ${urls[0].includes('spotify') ? 'Spotify' : 'the links'} while you're online.`, { kind: 'success', timeout: 4000 });
  fetchTitles(p);
}

/* Spotify songs in the small embedded player can stall in a background tab; the full player (Premium) doesn't. */
function bgNote(p) {
  if (location.protocol === 'file:' || !p.tracks.some((t) => /open\.spotify\.com\/track\//.test(t.url || ''))) return '';
  if (usePlayer()) return `<p class="muted small sp-bg">${icon('check')} Spotify songs play through the full Spotify player in this tab, and keep going in the background.</p>`;
  const err = playerError();
  if (playerOffReason()) return `<div class="sp-bg sp-err"><p><b>The full Spotify player isn’t working, so songs play in the small player.</b> ${esc(err)}</p>
    <p><button class="btn btn-sm" data-a="spPlayerRetry">Try again</button> <button class="link-btn" data-a="spNewId">Use a different Spotify Client ID</button>${p.embedUrl ? ' <span class="muted small">Meanwhile, <em>Play Spotify playlist</em> keeps going in the background.</span>' : ''}</p></div>`;
  return `<p class="muted small sp-bg">Music stops between songs when you’re in another tab? <button class="link-btn" data-a="spPlayer">Use the full Spotify player</button> (needs Spotify Premium).</p>`;
}

const isSpotifyTrack = (t) => /open\.spotify\.com\/track\//.test(t.url || '');
function namesNote(p) {
  const noName = p.tracks.some((t) => t.needsTitle && /^Song \d+$/.test(t.title));
  const noArtist = p.tracks.filter((t) => isSpotifyTrack(t) && !t.artist).length;
  if (!noName && !noArtist) return '';
  return `<p class="muted small names-note">${noName ? 'Some songs are still missing their names.' : `${songs(noArtist)} without an artist.`}
    ${noArtist ? `<button class="btn btn-sm" data-a="spArtists">${icon('music')} Get ${noName ? 'names and artists' : 'artists'} from Spotify</button>` : ''}
    ${noName ? '<button class="link-btn" data-a="retryNames">Look them up again</button>' : ''}
    <span>or tap ${icon('edit')} on a song to type it in.</span></p>`;
}

/* ---------------- Spotify sign-in (the user's own developer app) for artists and whole playlists ---------------- */
export async function runSpotify(job) {
  if (job.error) { toast(job.error, { kind: 'error', timeout: 6000 }); return; }
  const p = byId('playlists', job.pl);
  if (!p) return;
  if (!spotifyClientId()) return spotifySetup(job);
  if (job.do === 'player') {
    if (!spotifyConnected() || !hasPlayerScopes()) return spotifyConnect(job, { player: true }).catch((e) => toast(e.message, { kind: 'error', timeout: 7000 }));
    // start the player now, so a problem shows up here rather than at the next song
    const t = toast('Starting the full Spotify player…', { timeout: 16000 });
    try {
      await spotifyPlayer();
      toast('The full Spotify player is on. Press Play all: songs keep going while you’re in other tabs.', { kind: 'success', timeout: 6000 });
    } catch (e) { toast(e.message, { kind: 'error', timeout: 12000 }); }
    finally { document.querySelectorAll('.toast').forEach((x) => { if (/Starting the full Spotify player/.test(x.textContent)) x.remove(); }); }
    return render();
  }
  if (!spotifyConnected()) return spotifyConnect(job).catch((e) => toast(e.message, { kind: 'error', timeout: 7000 }));
  const t = toast(job.do === 'import' ? 'Bringing in the playlist’s songs from Spotify…' : 'Asking Spotify for the artists…', { timeout: 20000 });
  try {
    if (job.do === 'import') {
      const n = await importPlaylist(p.id, p.embedUrl);
      player.playlistChanged(p.id);
      toast(n ? `Added ${songs(n)} from Spotify, with titles and artists.` : 'Every song of that playlist is already here.', { kind: 'success', timeout: 4000 });
    } else {
      const n = await fillArtists(p.id);
      toast(n ? `Filled in ${songs(n)}.` : 'Spotify had nothing to add.', { kind: 'success', timeout: 3500 });
    }
  } catch (e) {
    if (e.needsLogin) return spotifyConnect(job).catch((er) => toast(er.message, { kind: 'error' }));
    toast(`${e.message}${/403|not registered|premium/i.test(e.message) ? ' (check that your Spotify account is added under User Management in your Spotify app)' : ''}`, { kind: 'error', timeout: 8000 });
  } finally { t?.close?.(); document.querySelectorAll('.toast').forEach((x) => { if (/Bringing in|Asking Spotify/.test(x.textContent)) x.remove(); }); }
}

function spotifySetup(job) {
  const uri = redirectUri();
  modal({
    title: 'Connect Spotify',
    subtitle: 'A one-time setup, like the Google Client ID. Spotify only gives artists to apps you sign in to.',
    body: `<ol class="sp-steps">
      <li>Open <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a> and log in with your Spotify account.</li>
      <li>Click <b>Create app</b>. Name and description can be anything (e.g. “nurel’s nook”).</li>
      <li>In <b>Redirect URIs</b> add exactly this, then click Add:<div class="sp-uri"><code>${esc(uri)}</code><button type="button" class="btn btn-sm" data-copy="${esc(uri)}">Copy</button></div></li>
      <li>Under “Which API/SDKs are you planning to use?” tick <b>Web API</b> and <b>Web Playback SDK</b>, agree to the terms and <b>Save</b>.</li>
      <li>Copy the <b>Client ID</b> from the app’s page and paste it here (you don’t need the secret).</li>
    </ol>
    <label class="field"><span>Spotify Client ID</span><input class="input" name="cid" value="${esc(spotifyClientId())}" placeholder="32 letters and numbers" autofocus></label>
    ${location.protocol === 'file:' ? '<p class="muted small">Spotify sign-in works in the web version only, not in the desktop file.</p>' : ''}`,
    onOpen: (m) => m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-copy]');
      if (b) navigator.clipboard?.writeText(b.dataset.copy).then(() => { b.textContent = 'Copied'; });
    }),
    actions: [
      { label: 'Cancel' },
      { label: 'Save and sign in', kind: 'primary', onClick: (m) => {
        const id = formData(m).cid.trim();
        if (!/^[0-9a-f]{32}$/i.test(id)) { toast('That doesn’t look like a Client ID (32 letters and numbers).', { kind: 'error' }); return false; }
        setSpotifyClientId(id);
        spotifyDisconnect();
        clearPlayerError();
        setTimeout(() => runSpotify(job), 50);
      } },
    ],
  });
}

/* The Spotify app copies songs as links, and sometimes also as named links (HTML).
   Keep those names so the songs arrive titled even when the lookup below is blocked. */
function onPaste(e) {
  const ta = e.target.closest?.('[name=paste]');
  if (!ta) return;
  const html = e.clipboardData?.getData('text/html');
  if (!html) return;
  const names = {};
  for (const a of new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a[href]')) {
    const m = a.href.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})/);
    const text = a.textContent.trim();
    if (!m || !text || /^https?:|^spotify:/.test(text)) continue;
    // "Title - Artist" or "Title · Artist" when the app adds the artist
    const [title, artist] = text.split(/\s+[·–—-]\s+/, 2);
    names[`https://open.spotify.com/track/${m[1]}`] = { title, artist: artist || '' };
  }
  if (Object.keys(names).length) ta.closest('.track-add')._names = names;
}

function editTrack(p, id) {
  const t = p.tracks.find((x) => x.id === id);
  if (!t) return;
  modal({
    title: 'Song name',
    body: `<div class="form-grid">
      <label class="field span2"><span>Title</span><input class="input" name="title" value="${esc(t.needsTitle && /^Song \d+$/.test(t.title) ? '' : t.title)}" placeholder="${esc(t.title)}" autofocus></label>
      <label class="field span2"><span>Artist</span><input class="input" name="artist" value="${esc(t.artist)}"></label>
      ${t.url ? `<p class="muted small span2"><a href="${esc(t.url)}" target="_blank" rel="noopener">Open the song</a> to check its name.</p>` : ''}
    </div>`,
    onOpen: (m) => m.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.querySelector('.modal-foot .btn-primary')?.click(); }),
    actions: [
      { label: 'Cancel' },
      { label: 'Save', kind: 'primary', onClick: (m) => {
        const d = formData(m);
        update(() => {
          if (d.title.trim()) t.title = d.title.trim();
          t.artist = d.artist.trim();
          delete t.needsTitle;
        });
      } },
    ],
  });
}

/* Song names (and artists where given) from each link's oEmbed, a few at a time.
   Spotify's own lookup is sometimes closed to web pages, so a second, open one is tried.
   Spotify never gives the artist this way; that comes from the clipboard or the edit box. */
const titleBusy = new Set();
const toldNames = new Set();
const titleFailedAt = new Map(); // track id → time of the last failed try, so a failure isn't retried on every render
const lookups = (url) => {
  const u = encodeURIComponent(url);
  if (url.includes('spotify.com')) return [`https://open.spotify.com/oembed?url=${u}`, `https://noembed.com/embed?url=${u}`];
  if (url.includes('soundcloud.com')) return [`https://soundcloud.com/oembed?format=json&url=${u}`, `https://noembed.com/embed?url=${u}`];
  return [`https://www.youtube.com/oembed?format=json&url=${u}`, `https://noembed.com/embed?url=${u}`];
};
async function lookup(url) {
  for (const api of lookups(url)) {
    try {
      const r = await fetch(api);
      if (!r.ok) continue;
      const j = await r.json();
      if (j.title && !j.error) return { title: j.title, artist: j.author_name && !/^spotify$/i.test(j.author_name) ? j.author_name : '' };
    } catch { /* blocked or offline: try the next */ }
  }
  return null;
}
async function fetchTitles(p, { tell = false } = {}) {
  if (!p || !navigator.onLine) return;
  const now = Date.now();
  const todo = p.tracks.filter((t) => t.needsTitle && t.url && !titleBusy.has(t.id) && !(now - (titleFailedAt.get(t.id) || 0) < 10 * 60e3));
  if (!todo.length) return;
  todo.forEach((t) => titleBusy.add(t.id));
  const got = {};
  let failed = 0;
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async (t) => {
      const g = await lookup(t.url);
      if (g) got[t.id] = g;
      else { failed++; titleFailedAt.set(t.id, Date.now()); }
    }));
  }
  todo.forEach((t) => titleBusy.delete(t.id));
  if (failed && (tell || (!Object.keys(got).length && !toldNames.has(p.id)))) {
    toldNames.add(p.id);
    toast(`Couldn't look up the names of ${songs(failed)} right now. Tap the pencil on a song to type its title and artist, or try again later.`, { kind: 'error', timeout: 6000 });
  }
  if (!Object.keys(got).length) return;
  update((s) => {
    const pl = s.playlists.find((x) => x.id === p.id);
    pl?.tracks.forEach((t) => {
      const g = got[t.id];
      if (!g) return;
      if (t.needsTitle && /^Song \d+$/.test(t.title)) t.title = g.title;
      if (g.artist && !t.artist) t.artist = g.artist;
      delete t.needsTitle;
    });
  });
}

async function onSubmit(e) {
  const form = e.target.closest('.track-add');
  if (!form) return;
  e.preventDefault();
  const p = byId('playlists', form.dataset.pl);
  const d = formData(form);
  const title = d.title.trim();
  if (!title) { form.querySelector('[name=title]').focus(); return; }
  update(() => p.tracks.push({ id: uid(), title, artist: d.artist.trim(), url: d.url.trim(), hasAudio: false }));
  player.playlistChanged(p.id);
  root.querySelector('.track-add [name=title]')?.focus();
}

/* drag the ⋮⋮ handle to reorder songs (mouse and touch) */
function onGrip(e) {
  const grip = e.target.closest('.grip');
  if (!grip) return;
  e.preventDefault();
  const li = grip.closest('.tr');
  const list = li.parentElement;
  li.classList.add('dragging');
  const move = (ev) => {
    const others = [...list.children].filter((x) => x !== li);
    const after = others.find((x) => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
    if (after) list.insertBefore(li, after); else list.append(li);
  };
  const up = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    li.classList.remove('dragging');
    const p = byId('playlists', list.dataset.pl);
    const order = [...list.children].map((x) => x.dataset.id);
    const changed = order.some((id, i) => p.tracks[i]?.id !== id);
    if (changed) { update(() => p.tracks.sort((a, z) => order.indexOf(a.id) - order.indexOf(z.id))); player.playlistChanged(p.id); }
  };
  // listen on the window: moving the row in the page would cancel pointer capture on the handle
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}
