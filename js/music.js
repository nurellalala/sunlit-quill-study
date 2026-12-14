// Playlists: its own section (#/music). Study playlists for focus sessions, and a soundtrack
// for each book (pick a book or see them all, grouped by book, mood, character or chapter).
// Music started here keeps playing while you move around the app.
import { getState, update, subscribe, byId } from './store.js';
import { esc, uid } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';
import { putBlob, delBlob, blobURL } from './db.js';
import { current } from './router.js';

let root;
const ui = { side: 'study', book: 'all', group: 'book', playing: null };
const player = new Audio();
const MOODS = ['Calm focus', 'Deep work', 'Rainy melancholy', 'Romance', 'Tension', 'Battle', 'Wonder', 'Nasheed', 'Quran recitation'];

export function mountMusic(el) {
  root = el;
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('submit', onSubmit);
  subscribe(() => isActive() && render());
}
const isActive = () => current().view === 'music';

/* ---------------- Embeds ---------------- */
export function toEmbed(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, '');
    if (h.endsWith('spotify.com')) {
      const path = u.pathname.replace(/^\/intl-[a-z-]+/i, '').replace(/^\/embed/, '');
      // Spotify draws a compact player at 152px and a full one (with track list) at 352px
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
const isAudioUrl = (u) => /\.(mp3|ogg|wav|m4a|flac|aac)(\?|$)/i.test(u || '');

/* ---------------- Page ---------------- */
const chapterTitle = (id) => { for (const b of getState().books) { const c = b.chapters.find((x) => x.id === id); if (c) return c.title; } return ''; };

function groupName(p, by) {
  if (by === 'book') return byId('books', p.bookId)?.title || 'No book';
  if (by === 'character') return p.groupBy === 'character' ? byId('characters', p.groupValue)?.name || 'Unknown character' : 'Other';
  if (by === 'chapter') return p.groupBy === 'chapter' ? chapterTitle(p.groupValue) || 'Unknown chapter' : 'Other';
  return p.groupBy === 'mood' && p.groupValue ? p.groupValue : 'Any mood';
}

export function render() {
  if (!root) return;
  const s = getState();
  if (ui.book !== 'all' && !byId('books', ui.book)) ui.book = 'all';
  const study = ui.side === 'study';
  const all = ui.book === 'all';
  const bk = all ? null : byId('books', ui.book);
  const sound = s.playlists.filter((p) => p.type === 'soundtrack');
  const list = study ? s.playlists.filter((p) => p.type === 'study') : sound.filter((p) => all || p.bookId === ui.book);
  let by = study ? 'mood' : ui.group;
  if (by === 'book' && !all) by = 'mood';
  const groups = {};
  list.forEach((p) => (groups[groupName(p, by)] ||= []).push(p));
  const names = Object.keys(groups).sort((a, z) => (a === 'Other' || a === 'No book') - (z === 'Other' || z === 'No book') || a.localeCompare(z));
  const hideTitle = names.length === 1 && names[0] === 'Any mood';
  const scrollY = root.scrollTop;
  root.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow">Music for studying &amp; writing</p><h1>Playlists</h1></div>
      <button class="btn btn-primary" data-a="newPl">${icon('plus')} New playlist</button>
    </div>
    <div class="pl-split" role="tablist" aria-label="Playlist type">
      <button class="pl-side ${study ? 'on' : ''}" data-a="side" data-v="study" role="tab" aria-selected="${study}">
        <span class="pl-side-ic">${icon('timer')}</span><span><strong>Study</strong><small>Focus music for any session · ${s.playlists.length - sound.length}</small></span></button>
      <button class="pl-side ${study ? '' : 'on'}" data-a="side" data-v="soundtrack" role="tab" aria-selected="${!study}">
        <span class="pl-side-ic">${icon('music')}</span><span><strong>Book Soundtracks</strong><small>Music for your stories · ${sound.length}</small></span></button>
    </div>
    ${study ? `<p class="muted small pl-blurb">Playlists for studying, writing sprints and quiet time. Start one and it keeps playing while you use the rest of the app.</p>` : `
    <div class="toolbar pl-tools">
      <div class="course-pills" role="tablist" aria-label="Books">
        <button class="course-pill ${all ? 'on' : ''}" data-a="book" data-id="all" role="tab" aria-selected="${all}">All books · ${sound.length}</button>
        ${s.books.map((b) => `<button class="course-pill ${b.id === ui.book ? 'on' : ''}" style="--c:${esc(b.coverColor)}" data-a="book" data-id="${b.id}" role="tab" aria-selected="${b.id === ui.book}"><i></i>${esc(b.title)} · ${sound.filter((p) => p.bookId === b.id).length}</button>`).join('')}
      </div>
      <label class="field inline"><span>Group by</span><select class="input sm" data-a="group">${[...(all ? [['book', 'Book']] : []), ['mood', 'Mood'], ['character', 'Character'], ['chapter', 'Chapter']].map(([k, l]) => `<option value="${k}" ${by === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>`}
    ${names.map((n) => `${hideTitle ? '' : `<h3 class="group-title">${esc(n)}</h3>`}<div class="pl-grid">${groups[n].map((p) => plCard(p, !study && by !== 'book')).join('')}</div>`).join('')
      || `<div class="empty-state card-parchment">${icon('music', 'xl')}<p>${study ? 'No study playlists yet.' : bk ? `No soundtrack for ${esc(bk.title)} yet.` : s.books.length ? 'No book soundtracks yet.' : 'Start a book in Book Studio, then give it a soundtrack here.'} Paste a Spotify or YouTube link, or build a track list.</p>
        <button class="btn btn-primary" data-a="newPl">${icon('plus')} New playlist</button></div>`}`;
  root.scrollTop = scrollY;
}

function plCard(p, showBook) {
  const emb = toEmbed(p.embedUrl);
  const tag = p.groupBy === 'character' ? byId('characters', p.groupValue)?.name : p.groupBy === 'chapter' ? chapterTitle(p.groupValue) : p.groupBy === 'mood' ? p.groupValue : '';
  const bk = p.type === 'soundtrack' && showBook ? byId('books', p.bookId) : null;
  return `<article class="pl-card card-parchment">
    <header><div><h3>${esc(p.name)}</h3>
      <p><span class="badge ${p.type === 'study' ? 'emerald' : 'brass'}">${p.type === 'study' ? 'Study Focus' : 'Book Soundtrack'}</span>
      ${bk ? `<span class="badge ghost">${icon('book')} ${esc(bk.title)}</span>` : ''}
      ${tag ? `<span class="badge ghost">${esc(p.groupBy)}: ${esc(tag)}</span>` : ''}</p></div>
      <div class="card-tools"><button class="icon-btn sm" data-a="editPl" data-id="${p.id}" aria-label="Edit">${icon('edit')}</button>
      <button class="icon-btn sm" data-a="delPl" data-id="${p.id}" aria-label="Delete">${icon('trash')}</button></div></header>
    ${p.description ? `<p class="small muted">${esc(p.description)}</p>` : ''}
    ${emb ? `<div class="embed ${emb.kind}"><iframe src="${esc(emb.src)}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(p.name)} player"></iframe></div>`
      : p.embedUrl ? `<a class="btn btn-sm" href="${esc(p.embedUrl)}" target="_blank" rel="noopener">${icon('open')} Open playlist link</a>` : ''}
    <ol class="tracks">${p.tracks.map((t) => `<li class="${ui.playing === t.id ? 'playing' : ''}">
      <button class="icon-btn xs" data-a="playTrack" data-pl="${p.id}" data-id="${t.id}" aria-label="Play ${esc(t.title)}" ${t.url || t.hasAudio ? '' : 'disabled'}>${icon(ui.playing === t.id ? 'pause' : 'play')}</button>
      <span><strong>${esc(t.title)}</strong>${t.artist ? ` <small>— ${esc(t.artist)}</small>` : ''}${t.hasAudio ? ' <span class="badge ghost">file</span>' : ''}</span>
      <button class="icon-btn xs" data-a="delTrack" data-pl="${p.id}" data-id="${t.id}" aria-label="Remove track">${icon('x')}</button></li>`).join('')}</ol>
    <form class="track-add" data-pl="${p.id}">
      <input class="input sm" name="title" placeholder="Track title">
      <input class="input sm" name="artist" placeholder="Artist">
      <input class="input sm" name="url" placeholder="Link or .mp3 URL (optional)">
      <label class="icon-btn sm" title="Attach an audio file">${icon('upload')}<input type="file" accept="audio/*" name="audio" hidden></label>
      <button class="btn btn-sm" aria-label="Add track">${icon('plus')}</button>
    </form>
  </article>`;
}

/* ---------------- Create / edit ---------------- */
function plModal(p) {
  const s0 = getState();
  const isNew = !p;
  const defaultBook = ui.book !== 'all' ? ui.book : s0.settings.activeBookId || s0.books[0]?.id || '';
  p = p || { id: uid(), name: '', type: ui.side, bookId: ui.side === 'study' ? null : defaultBook, groupBy: 'mood', groupValue: '', embedUrl: '', description: '', tracks: [] };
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
  const bookRow = (type) => type === 'study' ? '' : `<span>Book</span><select class="input" name="bookId"><option value="">— none —</option>${getState().books.map((x) => `<option value="${x.id}" ${x.id === p.bookId ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select>`;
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
      <label class="field span2"><span>Spotify / YouTube / SoundCloud link (optional — embeds a player)</span><input class="input" name="embedUrl" value="${esc(p.embedUrl)}" placeholder="https://open.spotify.com/playlist/…"></label>
      <label class="field span2"><span>Description</span><textarea class="input" rows="2" name="description">${esc(p.description)}</textarea></label>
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
          if (d.embedUrl && !toEmbed(d.embedUrl)) toast('That link can’t be embedded, so it will open in a new tab instead.', { kind: 'info' });
          const next = { ...p, ...d, name: d.name.trim(), bookId: d.type === 'study' ? null : d.bookId || null, groupValue: d.groupValue || '' };
          ui.side = next.type; // show the side it was saved to
          if (next.type === 'soundtrack' && ui.book !== 'all' && next.bookId !== ui.book) ui.book = next.bookId || 'all';
          update((s) => {
            const i = s.playlists.findIndex((x) => x.id === p.id);
            if (i >= 0) s.playlists[i] = next; else s.playlists.push(next);
          });
        },
      },
    ],
  });
}

/* ---------------- Playing ---------------- */
async function playTrack(plId, trackId) {
  const p = byId('playlists', plId);
  const t = p?.tracks.find((x) => x.id === trackId);
  if (!t) return;
  if (ui.playing === trackId) { player.pause(); ui.playing = null; return render(); }
  if (t.hasAudio || isAudioUrl(t.url)) {
    player.src = t.hasAudio ? await blobURL(`track:${t.id}`) : t.url;
    player.play().catch(() => toast('This audio could not be played.', { kind: 'error' }));
    ui.playing = trackId;
    player.onended = () => { ui.playing = null; isActive() && render(); };
    return render();
  }
  const emb = toEmbed(t.url);
  if (emb) modal({ title: t.title, subtitle: t.artist, body: `<div class="embed ${emb.kind} big"><iframe src="${esc(emb.src)}" allow="autoplay; encrypted-media; fullscreen" title="${esc(t.title)}"></iframe></div>` });
  else window.open(t.url, '_blank', 'noopener');
}

/* ---------------- Events ---------------- */
async function onClick(e) {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT') return;
  const id = el.dataset.id;
  switch (el.dataset.a) {
    case 'side': ui.side = el.dataset.v; return render();
    case 'book': ui.book = id; if (id !== 'all' && ui.group === 'book') ui.group = 'mood'; if (id === 'all') ui.group = 'book'; return render();
    case 'newPl': return plModal(null);
    case 'editPl': return plModal(byId('playlists', id));
    case 'delPl': {
      const p = byId('playlists', id);
      if (!(await confirmBox(`Delete the playlist “${p?.name}”?`))) return;
      p?.tracks.forEach((t) => t.hasAudio && delBlob(`track:${t.id}`));
      return update((s) => (s.playlists = s.playlists.filter((x) => x.id !== id)));
    }
    case 'playTrack': return playTrack(el.dataset.pl, id);
    case 'delTrack': {
      const p = byId('playlists', el.dataset.pl);
      const t = p.tracks.find((x) => x.id === id);
      if (t?.hasAudio) delBlob(`track:${id}`);
      if (ui.playing === id) { player.pause(); ui.playing = null; }
      return update(() => (p.tracks = p.tracks.filter((x) => x.id !== id)));
    }
  }
}

function onChange(e) {
  if (e.target.dataset.a === 'group') { ui.group = e.target.value; render(); }
}

async function onSubmit(e) {
  const form = e.target.closest('.track-add');
  if (!form) return;
  e.preventDefault();
  const p = byId('playlists', form.dataset.pl);
  const d = formData(form);
  const file = form.querySelector('[name=audio]').files[0];
  const title = d.title.trim() || file?.name.replace(/\.[^.]+$/, '');
  if (!title) { form.querySelector('[name=title]').focus(); return; }
  const t = { id: uid(), title, artist: d.artist.trim(), url: d.url.trim(), hasAudio: false };
  if (file) { await putBlob(`track:${t.id}`, file); t.hasAudio = true; }
  update(() => p.tracks.push(t));
}
