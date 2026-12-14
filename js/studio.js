// Book Creation Studio: projects, manuscript editor, character vault, playlists.
import { getState, update, subscribe, byId, bookWords, ensureFolder, folderFor } from './store.js';
import { TOOLBAR, chapterHtml, sanitize, htmlToText, runCommand, paintToolbar, onPaste } from './editor.js';
import { $, esc, uid, fmtNum, wordCount, todayStr, addDays, ymd, fmtDate } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';
import { putBlob, delBlob, blobURL } from './db.js';
import { navigate, current } from './router.js';

const ROLES = ['Protagonist', 'Antagonist', 'Deuteragonist', 'Mentor', 'Love interest', 'Foil', 'Supporting', 'Narrator', 'Other'];
const TABS = [['overview', 'Overview', 'book'], ['manuscript', 'Manuscript', 'quill'], ['characters', 'Characters', 'user'], ['playlists', 'Playlists', 'music']];

let root;

/** Faith journeys for characters in Islamic fiction (stored in the old `archetype` field). */
const JOURNEYS = [
  'The Seeker: searching for hidayah',
  'The Returner: finding tawbah after a fall',
  'The Steadfast: holding to istiqamah',
  'The Patient: tested and keeping sabr',
  'The Grateful: living with shukr',
  'The Doubter: wrestling with questions',
  'The Mentor: a murabbi who guides',
  'The Revert: newly embracing Islam',
  'The Wanderer: drifting from the deen',
  'The Protector: guarding family and honour',
  'The Tempter: whispering towards wrong',
  'The Hypocrite: faith only on the surface',
];
const ui = { chapterId: null, roleFilter: 'All', revealAll: false, revealed: new Set(), plFilter: 'soundtrack', plGroup: 'mood', playing: null };
const player = new Audio();

export function mountStudio(el) {
  root = el;
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  // manuscript toolbar: keep the text selection when pressing a button, then apply the format
  el.addEventListener('mousedown', (e) => { if (e.target.closest('.tb-btn')) e.preventDefault(); });
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('.tb-btn');
    const page = root.querySelector('.manuscript');
    if (!btn || !page) return;
    runCommand(page, btn.dataset.cmd);
    saveManuscript(page);
    paintToolbar(root.querySelector('.ms-toolbar'), page);
  });
  el.addEventListener('paste', (e) => { if (e.target.closest?.('.manuscript')) onPaste(e); });
  document.addEventListener('selectionchange', () => {
    if (isActive()) paintToolbar(root.querySelector('.ms-toolbar'), root.querySelector('.manuscript'));
  });
  el.addEventListener('keydown', (e) => {
    if (!e.target.matches('.genre-input')) return;
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addGenre(e.target); }
    if (e.key === 'Backspace' && !e.target.value) { const b = book(); const gs = genresOf(b); if (gs.length) { gs.pop(); update(() => (b.genre = gs.join(', '))); setTimeout(() => root.querySelector('.genre-input')?.focus(), 0); } }
  });
  subscribe(() => isActive() && render());
}

const isActive = () => current().view === 'studio';
const book = () => byId('books', getState().settings.activeBookId) || getState().books[0] || null;
const tab = () => (TABS.some(([k]) => k === current().sub) ? current().sub : 'overview');

export function render() {
  if (!root) return;
  const s = getState();
  const b = book();
  const scrollY = root.querySelector('.studio-main')?.scrollTop || 0;
  root.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow">Book Creation Studio</p><h1>${b ? esc(b.title) : 'Your books'}</h1></div>
      <div class="view-tabs" role="tablist">${TABS.map(([k, l, ic]) => `<button class="tab ${tab() === k ? 'on' : ''}" data-a="tab" data-tab="${k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
    </div>
    <div class="studio-layout">
      <aside class="shelf">
        <div class="shelf-head"><h3>Bookshelf</h3><button class="btn btn-sm" data-a="newBook">${icon('plus')} New</button></div>
        <ul class="book-list">${s.books.map((x) => bookItem(x, x.id === b?.id)).join('') || '<li class="empty-note">No books yet — start one!</li>'}</ul>
      </aside>
      <section class="studio-main">${!b ? emptyStudio() : tab() === 'manuscript' ? manuscript(b) : tab() === 'characters' ? characters(b) : tab() === 'playlists' ? playlists(b) : overview(b)}</section>
    </div>`;
  root.querySelector('.studio-main').scrollTop = scrollY;
  hydrateCovers();
}

function bookItem(b, on) {
  const w = bookWords(b);
  const pct = Math.min(100, (w / (b.goal || 1)) * 100);
  return `<li><button class="book-item ${on ? 'on' : ''}" data-a="selectBook" data-id="${b.id}">
    <span class="mini-cover" style="--c:${esc(b.coverColor)}">${b.hasCover ? `<img data-cover="${b.id}" alt="">` : esc(b.title[0] || '?')}</span>
    <span class="bi-text"><strong>${esc(b.title)}</strong><small>${fmtNum(w)} words · ${esc(b.status || '')}</small>${genresOf(b).length ? `<span class="genre-mini">${genresOf(b).slice(0, 3).map((g) => `<i>${esc(g)}</i>`).join('')}</span>` : ''}
      <span class="progress thin"><i style="width:${pct}%"></i></span></span></button></li>`;
}

const emptyStudio = () => `<div class="empty-state card-parchment">${icon('quill', 'xl')}<h2>Every library begins with one book.</h2>
  <p>Create a project to track its synopsis, word count, characters and soundtrack.</p><button class="btn btn-primary" data-a="newBook">${icon('plus')} Start a book</button></div>`;

/* ---------------- Genre bubbles ---------------- */
// Stored as a comma-separated string (b.genre) so older saves keep working; shown and edited as bubbles.
const GENRES = ['Islamic Romance', 'Romance', 'Action', 'Drama', 'Slice of Life', 'Spiritual', 'Family', 'Mystery', 'Thriller', 'Fantasy', 'Historical', 'Comedy', 'Young Adult', 'Coming of Age', 'Tragedy', 'Adventure'];
export const genresOf = (b) => String(b?.genre || '').split(',').map((g) => g.trim()).filter(Boolean);
function genreChips(b) {
  const gs = genresOf(b);
  return `<div class="genre-box">
    ${gs.map((g) => `<span class="genre-chip">${esc(g)}<button type="button" data-a="delGenre" data-v="${esc(g)}" aria-label="Remove ${esc(g)}">${icon('x')}</button></span>`).join('')}
    <input class="genre-input" list="genre-list" placeholder="${gs.length ? 'Add…' : 'Add a genre…'}" aria-label="Add a genre">
    <datalist id="genre-list">${GENRES.filter((g) => !gs.includes(g)).map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
  </div>`;
}
function addGenre(input) {
  const b = book();
  const add = input.value.split(',').map((g) => g.trim()).filter(Boolean);
  input.value = '';
  if (!b || !add.length) return;
  const gs = genresOf(b);
  add.forEach((g) => { if (!gs.some((x) => x.toLowerCase() === g.toLowerCase())) gs.push(g); });
  update(() => (b.genre = gs.join(', ')));
  setTimeout(() => root.querySelector('.genre-input')?.focus(), 0);
}

/* ---------------- Overview ---------------- */
function overview(b) {
  const words = bookWords(b);
  const pct = Math.min(100, (words / (b.goal || 1)) * 100);
  const days = Array.from({ length: 14 }, (_, i) => ymd(addDays(new Date(), i - 13)));
  const per = days.map((d) => b.wordLog.filter((l) => l.date === d).reduce((n, l) => n + l.words, 0));
  const max = Math.max(1, ...per);
  const chars = getState().characters.filter((c) => c.bookId === b.id).length;
  const folder = folderFor('book', b.id);
  return `
  <div class="overview-grid">
    <div class="cover-col">
      <label class="cover ${b.hasCover ? 'has' : ''}" style="--c:${esc(b.coverColor)}" title="Upload a cover image">
        ${b.hasCover ? `<img data-cover="${b.id}" alt="Cover of ${esc(b.title)}">` : `<span class="cover-title">${esc(b.title)}</span><span class="cover-hint">${icon('upload')} Upload cover</span>`}
        <input type="file" accept="image/*" data-a="cover" hidden>
      </label>
      <div class="row gap center">
        <label class="color-pick" title="Cover colour"><input type="color" data-f="coverColor" value="${esc(b.coverColor)}"></label>
        ${b.hasCover ? `<button class="btn btn-sm btn-ghost" data-a="removeCover">Remove image</button>` : ''}
      </div>
    </div>
    <div class="card-parchment ov-fields">
      <label class="field"><span>Title</span><input class="input title-input" data-f="title" value="${esc(b.title)}"></label>
      <label class="field"><span>Tagline</span><input class="input" data-f="tagline" value="${esc(b.tagline)}" placeholder="One line that makes someone pick it up"></label>
      <label class="field"><span>Synopsis</span><textarea class="input" rows="5" data-f="synopsis" placeholder="What happens, to whom, and why it matters">${esc(b.synopsis)}</textarea></label>
      <div class="grid3">
        <div class="field"><span>Genre</span>${genreChips(b)}</div>
        <label class="field"><span>Status</span><select class="input" data-f="status">${['Idea', 'Outlining', 'Drafting', 'Revising', 'Querying', 'Published'].map((x) => `<option ${x === b.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field"><span>Word goal</span><input class="input" type="number" min="0" step="1000" data-f="goal" value="${b.goal}"></label>
      </div>
    </div>
    <div class="card-parchment wc-card">
      <h3>Word count</h3>
      <p class="lead-num" data-live="words">${fmtNum(words)} <small>of ${fmtNum(b.goal)}</small></p>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <p class="muted small">${pct.toFixed(1)}% · ${fmtNum(Math.max(0, b.goal - words))} to go · ${b.chapters.length} chapters · ${chars} characters</p>
      <label class="field"><span>Words written outside the editor</span><input class="input sm" type="number" min="0" data-f="extraWords" value="${Number(b.extraWords) || 0}"></label>
      <h4>Last 14 days</h4>
      <div class="sparkbars" role="img" aria-label="Words logged per day over the last 14 days">${per.map((n, i) => `<i style="height:${(n / max) * 100}%" title="${fmtDate(days[i])}: ${fmtNum(n)} words"></i>`).join('')}</div>
      <p class="muted small">Logged from writing sprints. Start one from the desk clock.</p>
    </div>
    <div class="card-parchment ov-actions">
      <h3>Quick actions</h3>
      <button class="btn" data-a="logWords">${icon('plus')} Log today’s words</button>
      <button class="btn" data-a="openFolder" data-id="${folder?.id || ''}">${icon('folder')} Open book folder</button>
      <button class="btn" data-go="manuscript">${icon('quill')} Continue writing</button>
      <p class="muted small">${getState().settings.activeBookId === b.id ? 'This book is open on your desk laptop.' : ''}</p>
      <button class="btn btn-danger btn-sm" data-a="deleteBook">${icon('trash')} Delete book</button>
    </div>
  </div>`;
}

/* ---------------- Manuscript ---------------- */
function manuscript(b) {
  if (!b.chapters.find((c) => c.id === ui.chapterId)) ui.chapterId = b.chapters[b.chapters.length - 1]?.id || null;
  const ch = b.chapters.find((c) => c.id === ui.chapterId);
  return `
  <div class="ms-layout">
    <div class="ms-toc card-parchment">
      <div class="row between"><h3>Chapters</h3><button class="btn btn-sm" data-a="addChapter">${icon('plus')}</button></div>
      <ol>${b.chapters.map((c, i) => `<li class="${c.id === ui.chapterId ? 'on' : ''}">
        <button class="toc-item" data-a="chapter" data-id="${c.id}"><span>${esc(c.title || 'Untitled')}</span><small>${fmtNum(wordCount(c.text))}</small></button>
        <span class="toc-tools"><button class="icon-btn xs" data-a="chUp" data-id="${c.id}" ${i ? '' : 'disabled'} aria-label="Move up">${icon('up')}</button>
        <button class="icon-btn xs" data-a="chDown" data-id="${c.id}" ${i < b.chapters.length - 1 ? '' : 'disabled'} aria-label="Move down">${icon('down')}</button></span></li>`).join('')}</ol>
      <p class="muted small">Total: <strong data-live="words">${fmtNum(bookWords(b))}</strong> words</p>
    </div>
    ${ch ? `<div class="ms-editor">
      <div class="row between"><input class="input chapter-title" data-ch="title" value="${esc(ch.title)}" aria-label="Chapter title">
        <button class="icon-btn" data-a="delChapter" data-id="${ch.id}" title="Delete chapter">${icon('trash')}</button></div>
      ${TOOLBAR}
      <div class="manuscript" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Chapter text" data-ch="html" spellcheck="true" data-placeholder="Once, in the reading room…">${chapterHtml(ch)}</div>
      <div class="ms-status"><span data-live="chWords">${fmtNum(wordCount(ch.text))} words in chapter</span><span>Saved automatically</span></div>
    </div>` : `<div class="empty-state card-parchment"><p>No chapters yet.</p><button class="btn btn-primary" data-a="addChapter">Add a chapter</button></div>`}
  </div>`;
}

/* ---------------- Characters ---------------- */
function characters(b) {
  const all = getState().characters.filter((c) => c.bookId === b.id);
  const roles = ['All', ...new Set(all.map((c) => c.role))];
  const list = ui.roleFilter === 'All' ? all : all.filter((c) => c.role === ui.roleFilter);
  return `
  <div class="toolbar">
    <div class="chip-row">${roles.map((r) => `<button class="chip ${r === ui.roleFilter ? 'on' : ''}" data-a="role" data-role="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <div class="row gap">
      <label class="switch"><input type="checkbox" data-a="revealAll" ${ui.revealAll ? 'checked' : ''}><span></span> Reveal spoilers</label>
      <button class="btn btn-primary" data-a="newChar">${icon('plus')} Character</button>
    </div>
  </div>
  <div class="char-grid">${list.map(charCard).join('') || `<div class="empty-state card-parchment">${icon('user', 'xl')}<p>No characters yet. Who lives in this story?</p></div>`}</div>`;
}

function charCard(c) {
  const hidden = c.spoiler && !ui.revealAll && !ui.revealed.has(c.id);
  return `<article class="char-card card-parchment" style="--accent:${esc(c.color || '#c9a25e')}">
    <header><div class="char-avatar">${esc((c.name || '?').split(' ').map((p) => p[0]).join('').slice(0, 2))}</div>
      <div><h3>${esc(c.name)}</h3><p><span class="badge brass">${esc(c.role)}</span>${c.archetype ? ` <span class="muted small">${esc(c.archetype)}</span>` : ''}</p></div>
      <div class="card-tools"><button class="icon-btn sm" data-a="editChar" data-id="${c.id}" aria-label="Edit">${icon('edit')}</button>
      <button class="icon-btn sm" data-a="delChar" data-id="${c.id}" aria-label="Delete">${icon('trash')}</button></div></header>
    ${c.traits?.length ? `<div class="chip-row tight">${c.traits.map((t) => `<span class="badge emerald">${esc(t)}</span>`).join('')}</div>` : ''}
    ${c.quote ? `<blockquote>“${esc(c.quote)}”</blockquote>` : ''}
    ${c.relationships ? `<p class="small"><strong>Relationships.</strong> ${esc(c.relationships)}</p>` : ''}
    ${c.aesthetic ? `<p class="small aesthetic"><strong>Aesthetic.</strong> ${esc(c.aesthetic)}</p>` : ''}
    ${c.twist ? `<div class="twist ${hidden ? 'blurred' : ''}" ${hidden ? `data-a="reveal" data-id="${c.id}" role="button" tabindex="0" title="Click to reveal spoiler"` : ''}>
      <span class="twist-label">${icon(hidden ? 'eyeOff' : 'sparkle')} Plot twist</span><p>${esc(c.twist)}</p>
      ${c.spoiler && !hidden && !ui.revealAll ? `<button class="link-btn" data-a="hide" data-id="${c.id}">hide again</button>` : ''}</div>` : ''}
  </article>`;
}

function charModal(c) {
  const b = book();
  const isNew = !c;
  c = c || { id: uid(), bookId: b.id, name: '', role: 'Protagonist', archetype: '', traits: [], relationships: '', quote: '', aesthetic: '', twist: '', spoiler: true, color: '#6cb89a' };
  modal({
    title: isNew ? 'New character' : `Edit ${c.name}`,
    wide: true,
    body: `<div class="form-grid">
      <label class="field"><span>Name</span><input class="input" name="name" value="${esc(c.name)}" autofocus></label>
      <label class="field"><span>Role</span><select class="input" name="role">${ROLES.map((r) => `<option ${r === c.role ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      <label class="field"><span>Faith journey</span><input class="input" name="archetype" list="journey-list" value="${esc(c.archetype)}" placeholder="Pick one or write your own…">
        <datalist id="journey-list">${JOURNEYS.map((j) => `<option value="${esc(j)}">`).join('')}</datalist>
        <small class="muted">Where they stand with their faith, or the change they go through.</small></label>
      <label class="field"><span>Accent colour</span><input class="input" type="color" name="color" value="${esc(c.color)}"></label>
      <label class="field span2"><span>Traits (comma-separated)</span><input class="input" name="traits" value="${esc(c.traits.join(', '))}"></label>
      <label class="field span2"><span>Relationships</span><textarea class="input" rows="2" name="relationships">${esc(c.relationships)}</textarea></label>
      <label class="field span2"><span>Signature quote</span><input class="input" name="quote" value="${esc(c.quote)}"></label>
      <label class="field span2"><span>Aesthetic notes</span><textarea class="input" rows="2" name="aesthetic" placeholder="Colours, textures, objects, songs…">${esc(c.aesthetic)}</textarea></label>
      <label class="field span2"><span>Secret / plot twist</span><textarea class="input" rows="2" name="twist">${esc(c.twist)}</textarea></label>
      <label class="switch span2"><input type="checkbox" name="spoiler" ${c.spoiler ? 'checked' : ''}><span></span> Blur the twist as a spoiler</label>
    </div>`,
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: isNew ? 'Add character' : 'Save', kind: 'primary',
        onClick: (m) => {
          const d = formData(m);
          if (!d.name.trim()) { toast('Give your character a name.', { kind: 'error' }); return false; }
          const next = { ...c, ...d, name: d.name.trim(), traits: d.traits.split(',').map((t) => t.trim()).filter(Boolean) };
          update((s) => {
            const i = s.characters.findIndex((x) => x.id === c.id);
            if (i >= 0) s.characters[i] = next; else s.characters.push(next);
          });
        },
      },
    ],
  });
}

/* ---------------- Playlists ---------------- */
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

function groupName(p) {
  if (p.groupBy !== ui.plGroup && ui.plGroup !== 'mood') return 'Other';
  if (p.groupBy === 'character') return byId('characters', p.groupValue)?.name || 'Unknown character';
  if (p.groupBy === 'chapter') {
    for (const b of getState().books) { const c = b.chapters.find((x) => x.id === p.groupValue); if (c) return c.title; }
    return 'Unknown chapter';
  }
  if (p.groupBy === 'mood') return p.groupValue || 'Any mood';
  return ui.plGroup === 'mood' ? 'Any mood' : 'Other';
}

/** Playlists are split in two: Study (for focus sessions, shared by every book) and this book's Soundtrack. */
function playlists(b) {
  const s = getState();
  const study = ui.plFilter === 'study';
  const list = s.playlists.filter((p) => (study ? p.type === 'study' : p.type === 'soundtrack' && p.bookId === b.id));
  const nStudy = s.playlists.filter((p) => p.type === 'study').length;
  const nSound = s.playlists.filter((p) => p.type === 'soundtrack' && p.bookId === b.id).length;
  const groupBy = study ? 'mood' : ui.plGroup;
  const groups = {};
  const saved = ui.plGroup; ui.plGroup = groupBy;
  list.forEach((p) => (groups[groupName(p)] ||= []).push(p));
  ui.plGroup = saved;
  const names = Object.keys(groups).sort((a, z) => (a === 'Other') - (z === 'Other') || a.localeCompare(z));
  const one = names.length === 1;
  return `
  <div class="pl-split" role="tablist" aria-label="Playlist type">
    <button class="pl-side ${study ? 'on' : ''}" data-a="plFilter" data-v="study" role="tab" aria-selected="${study}">
      <span class="pl-side-ic">${icon('timer')}</span><span><strong>Study</strong><small>Focus music for any session · ${nStudy}</small></span></button>
    <button class="pl-side ${study ? '' : 'on'}" data-a="plFilter" data-v="soundtrack" role="tab" aria-selected="${!study}">
      <span class="pl-side-ic">${icon('music')}</span><span><strong>Book Soundtrack</strong><small>${esc(b.title)} · ${nSound}</small></span></button>
  </div>
  <div class="toolbar">
    <p class="muted small pl-blurb">${study ? 'Playlists for studying and writing sprints. They belong to you, not to one book.' : `Music for <em>${esc(b.title)}</em>, grouped by mood, character or chapter.`}</p>
    <div class="row gap">
      ${study ? '' : `<label class="field inline"><span>Group by</span><select class="input sm" data-a="plGroup">${[['mood', 'Mood'], ['character', 'Character'], ['chapter', 'Chapter']].map(([k, l]) => `<option value="${k}" ${ui.plGroup === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`}
      <button class="btn btn-primary" data-a="newPl" data-type="${study ? 'study' : 'soundtrack'}">${icon('plus')} ${study ? 'Study playlist' : 'Soundtrack playlist'}</button>
    </div>
  </div>
  ${names.map((n) => `${one && n === 'Any mood' ? '' : `<h3 class="group-title">${esc(n)}</h3>`}<div class="pl-grid">${groups[n].map(plCard).join('')}</div>`).join('') || `<div class="empty-state card-parchment">${icon('music', 'xl')}<p>${study ? 'No study playlists yet.' : `No soundtrack for ${esc(b.title)} yet.`} Paste a Spotify or YouTube link, or build a track list.</p></div>`}`;
}

function plCard(p) {
  const emb = toEmbed(p.embedUrl);
  const tag = p.groupBy === 'character' ? byId('characters', p.groupValue)?.name : p.groupBy === 'chapter' ? groupNameChapter(p.groupValue) : p.groupBy === 'mood' ? p.groupValue : '';
  return `<article class="pl-card card-parchment">
    <header><div><h3>${esc(p.name)}</h3>
      <p><span class="badge ${p.type === 'study' ? 'emerald' : 'brass'}">${p.type === 'study' ? 'Study Focus' : 'Book Soundtrack'}</span>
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
      <input class="input sm" name="title" placeholder="Track title" required>
      <input class="input sm" name="artist" placeholder="Artist">
      <input class="input sm" name="url" placeholder="Link or .mp3 URL (optional)">
      <label class="icon-btn sm" title="Attach an audio file">${icon('upload')}<input type="file" accept="audio/*" name="audio" hidden></label>
      <button class="btn btn-sm">${icon('plus')}</button>
    </form>
  </article>`;
}
function groupNameChapter(id) {
  for (const b of getState().books) { const c = b.chapters.find((x) => x.id === id); if (c) return c.title; }
  return '';
}

function plModal(p, preset = {}) {
  const b = book();
  const isNew = !p;
  const type = preset.type || 'soundtrack';
  p = p || { id: uid(), name: '', type, bookId: type === 'study' ? null : b?.id || null, groupBy: 'mood', groupValue: '', embedUrl: '', description: '', tracks: [] };
  const valueField = (groupBy, bookId) => {
    const s = getState();
    if (groupBy === 'character') return `<select class="input" name="groupValue">${s.characters.filter((c) => !bookId || c.bookId === bookId).map((c) => `<option value="${c.id}" ${c.id === p.groupValue ? 'selected' : ''}>${esc(c.name)}</option>`).join('') || '<option value="">(no characters)</option>'}</select>`;
    if (groupBy === 'chapter') {
      const bk = byId('books', bookId) || b;
      return `<select class="input" name="groupValue">${(bk?.chapters || []).map((c) => `<option value="${c.id}" ${c.id === p.groupValue ? 'selected' : ''}>${esc(c.title)}</option>`).join('') || '<option value="">(no chapters)</option>'}</select>`;
    }
    if (groupBy === 'mood') return `<input class="input" name="groupValue" value="${esc(byId('characters', p.groupValue) ? '' : p.groupValue)}" placeholder="Calm focus, Rainy melancholy, Battle…" list="moodList"><datalist id="moodList">${['Calm focus', 'Deep work', 'Rainy melancholy', 'Romance', 'Tension', 'Battle', 'Wonder'].map((m) => `<option>${m}</option>`).join('')}</datalist>`;
    return `<input class="input" name="groupValue" value="" disabled placeholder="—">`;
  };
  modal({
    title: isNew ? 'New playlist' : 'Edit playlist',
    wide: true,
    body: `<div class="form-grid">
      <label class="field span2"><span>Name</span><input class="input" name="name" value="${esc(p.name)}" autofocus></label>
      <label class="field"><span>Type</span><select class="input" name="type"><option value="study" ${p.type === 'study' ? 'selected' : ''}>Study Focus</option><option value="soundtrack" ${p.type === 'soundtrack' ? 'selected' : ''}>Book Soundtrack</option></select></label>
      <label class="field"><span>Book</span><select class="input" name="bookId"><option value="">— none —</option>${getState().books.map((x) => `<option value="${x.id}" ${x.id === p.bookId ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></label>
      <label class="field"><span>Organise by</span><select class="input" name="groupBy">${['mood', 'character', 'chapter', 'general'].map((g) => `<option ${g === p.groupBy ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="field gv"><span>Which one</span>${valueField(p.groupBy, p.bookId)}</label>
      <label class="field span2"><span>Spotify / YouTube / SoundCloud link (optional — embeds a player)</span><input class="input" name="embedUrl" value="${esc(p.embedUrl)}" placeholder="https://open.spotify.com/playlist/…"></label>
      <label class="field span2"><span>Description</span><textarea class="input" rows="2" name="description">${esc(p.description)}</textarea></label>
    </div>`,
    onOpen: (m) => m.addEventListener('change', (e) => {
      if (e.target.name === 'groupBy' || e.target.name === 'bookId') {
        const d = formData(m);
        m.querySelector('.gv').innerHTML = `<span>Which one</span>${valueField(d.groupBy, d.bookId)}`;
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
          if (next.type !== ui.plFilter) ui.plFilter = next.type; // show the side it was saved to
          update((s) => {
            const i = s.playlists.findIndex((x) => x.id === p.id);
            if (i >= 0) s.playlists[i] = next; else s.playlists.push(next);
          });
        },
      },
    ],
  });
}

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
  if (emb) {
    modal({ title: t.title, subtitle: t.artist, body: `<div class="embed ${emb.kind} big"><iframe src="${esc(emb.src)}" allow="autoplay; encrypted-media; fullscreen" title="${esc(t.title)}"></iframe></div>` });
  } else window.open(t.url, '_blank', 'noopener');
}

/* ---------------- Events ---------------- */
async function onClick(e) {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (go) return navigate('studio', go);
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'file')) return;
  const a = el.dataset.a, id = el.dataset.id;
  const b = book();
  switch (a) {
    case 'tab': return navigate('studio', el.dataset.tab);
    case 'selectBook': return update((s) => (s.settings.activeBookId = id));
    case 'newBook': return newBook();
    case 'deleteBook': return deleteBook(b);
    case 'removeCover':
      await delBlob(`cover:${b.id}`);
      return update(() => (b.hasCover = false));
    case 'openFolder': return navigate('vault', id);
    case 'logWords': return logWords(b);
    case 'chapter': ui.chapterId = id; return render();
    case 'addChapter': {
      const nid = uid();
      update(() => b.chapters.push({ id: nid, title: `Chapter ${b.chapters.length + 1}`, text: '', html: '' }));
      ui.chapterId = nid; render();
      return setTimeout(() => root.querySelector('.manuscript')?.focus(), 30);
    }
    case 'delChapter':
      if (await confirmBox('Delete this chapter and its text?')) update(() => (b.chapters = b.chapters.filter((c) => c.id !== id)));
      return;
    case 'chUp': case 'chDown': {
      const i = b.chapters.findIndex((c) => c.id === id);
      const j = a === 'chUp' ? i - 1 : i + 1;
      if (j < 0 || j >= b.chapters.length) return;
      return update(() => ([b.chapters[i], b.chapters[j]] = [b.chapters[j], b.chapters[i]]));
    }
    case 'role': ui.roleFilter = el.dataset.role; return render();
    case 'revealAll': ui.revealAll = el.checked; return render();
    case 'reveal': ui.revealed.add(id); return render();
    case 'hide': ui.revealed.delete(id); return render();
    case 'newChar': return charModal(null);
    case 'editChar': return charModal(byId('characters', id));
    case 'delChar':
      if (await confirmBox(`Remove ${byId('characters', id)?.name}?`)) update((s) => (s.characters = s.characters.filter((c) => c.id !== id)));
      return;
    case 'plFilter': ui.plFilter = el.dataset.v; return render();
    case 'delGenre': { const g = el.dataset.v; return update(() => (b.genre = genresOf(b).filter((x) => x !== g).join(', '))); }
    case 'newPl': return plModal(null, { type: el.dataset.type });
    case 'editPl': return plModal(byId('playlists', id));
    case 'delPl':
      if (await confirmBox(`Delete the playlist “${byId('playlists', id)?.name}”?`)) update((s) => (s.playlists = s.playlists.filter((p) => p.id !== id)));
      return;
    case 'playTrack': return playTrack(el.dataset.pl, id);
    case 'delTrack': {
      const p = byId('playlists', el.dataset.pl);
      const t = p.tracks.find((x) => x.id === id);
      if (t?.hasAudio) delBlob(`track:${id}`);
      return update(() => (p.tracks = p.tracks.filter((x) => x.id !== id)));
    }
  }
}

function onInput(e) {
  const b = book();
  if (!b) return;
  const f = e.target.dataset.f;
  if (f) {
    const v = e.target.type === 'number' ? Number(e.target.value) || 0 : e.target.value;
    update(() => (b[f] = v), { silent: true });
    if (f === 'extraWords') paintWords(b);
    if (f === 'coverColor') root.querySelectorAll('.cover, .book-item.on .mini-cover').forEach((x) => x.style.setProperty('--c', v));
    return;
  }
  if (e.target.dataset.ch === 'html') return saveManuscript(e.target);
  const ch = b.chapters.find((c) => c.id === ui.chapterId);
  if (ch && e.target.dataset.ch) {
    update(() => (ch[e.target.dataset.ch] = e.target.value), { silent: true });
    paintWords(b, ch);
  }
}

/** Save the editor page into the open chapter: formatted html plus plain text for word counts. */
function saveManuscript(page) {
  const b = book();
  const ch = b?.chapters.find((c) => c.id === ui.chapterId);
  if (!ch) return;
  update(() => { ch.html = sanitize(page.innerHTML); ch.text = htmlToText(page); }, { silent: true });
  paintWords(b, ch);
}

function paintWords(b, ch) {
  root.querySelectorAll('[data-live=words]').forEach((el) => {
    el.innerHTML = el.querySelector('small') ? `${fmtNum(bookWords(b))} <small>of ${fmtNum(b.goal)}</small>` : fmtNum(bookWords(b));
  });
  if (ch) {
    const n = root.querySelector('[data-live=chWords]');
    if (n) n.textContent = `${fmtNum(wordCount(ch.text))} words in chapter`;
    const li = root.querySelector(`.toc-item[data-id="${ch.id}"]`);
    if (li) li.innerHTML = `<span>${esc(ch.title || 'Untitled')}</span><small>${fmtNum(wordCount(ch.text))}</small>`;
  }
}

async function onChange(e) {
  const t = e.target;
  if (t.dataset.f) return update(() => {}); // commit + full refresh (sidebar etc.)
  if (t.matches('.genre-input')) return addGenre(t); // picked from the suggestions or left the box
  if (t.dataset.a === 'plGroup') { ui.plGroup = t.value; return render(); }
  if (t.dataset.a === 'cover' && t.files[0]) {
    const b = book();
    await putBlob(`cover:${b.id}`, t.files[0]);
    update(() => (b.hasCover = true));
    return toast('Cover updated.', { kind: 'success', timeout: 2500 });
  }
  if (t.dataset.ch === 'title') update(() => {});
}

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('.track-add');
  if (!form) return;
  e.preventDefault();
  const p = byId('playlists', form.dataset.pl);
  const d = formData(form);
  const file = form.querySelector('[name=audio]').files[0];
  const title = d.title.trim() || file?.name.replace(/\.[^.]+$/, '');
  if (!title) return;
  const t = { id: uid(), title, artist: d.artist.trim(), url: d.url.trim(), hasAudio: false };
  if (file) { await putBlob(`track:${t.id}`, file); t.hasAudio = true; }
  update(() => p.tracks.push(t));
});

function hydrateCovers() {
  root.querySelectorAll('img[data-cover]').forEach(async (img) => {
    const u = await blobURL(`cover:${img.dataset.cover}`);
    if (u) img.src = u;
  });
}

function newBook() {
  modal({
    title: 'A new book',
    body: `<label class="field"><span>Working title</span><input class="input" name="title" autofocus placeholder="The Untitled Manuscript"></label>
      <label class="field"><span>Word goal</span><input class="input" type="number" name="goal" value="70000" step="1000"></label>`,
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: 'Create', kind: 'primary',
        onClick: (m) => {
          const d = formData(m);
          const id = uid();
          const title = d.title.trim() || 'Untitled Manuscript';
          const colors = ['#2f5a4a', '#5a2e22', '#3b3f6b', '#6b4b2a', '#4a2d4f'];
          update((s) => {
            s.books.push({ id, title, tagline: '', synopsis: '', genre: '', status: 'Idea', goal: Number(d.goal) || 70000, extraWords: 0, coverColor: colors[s.books.length % colors.length], hasCover: false, chapters: [{ id: uid(), title: 'Chapter 1', text: '', html: '' }], wordLog: [], createdAt: Date.now() });
            ensureFolder(s, 'book', id, title, colors[s.books.length % colors.length]);
            s.settings.activeBookId = id;
          });
          navigate('studio', 'overview');
          toast(`“${title}” is on your shelf, with its own folder.`, { title: 'Book created', kind: 'success' });
        },
      },
    ],
  });
}

async function deleteBook(b) {
  if (!(await confirmBox(`Delete “${b.title}”, its chapters, characters and soundtrack playlists? Files in its folder are kept as a custom folder.`))) return;
  if (b.hasCover) delBlob(`cover:${b.id}`);
  update((s) => {
    s.books = s.books.filter((x) => x.id !== b.id);
    s.characters = s.characters.filter((c) => c.bookId !== b.id);
    s.playlists = s.playlists.filter((p) => !(p.type === 'soundtrack' && p.bookId === b.id));
    const f = s.folders.find((x) => x.kind === 'book' && x.refId === b.id);
    if (f) { f.kind = 'custom'; f.name = `${b.title} (archived)`; f.refId = null; }
    s.settings.activeBookId = s.books[0]?.id || null;
  });
}

function logWords(b) {
  modal({
    title: 'Log today’s words',
    subtitle: 'For words written away from the editor — notebooks, other apps.',
    body: `<label class="field"><span>Words</span><input class="input" type="number" min="1" name="n" autofocus></label>`,
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: 'Log', kind: 'primary',
        onClick: (m) => {
          const n = Number(m.querySelector('[name=n]').value) || 0;
          if (n <= 0) return false;
          update(() => {
            b.extraWords = (Number(b.extraWords) || 0) + n;
            b.wordLog.push({ date: todayStr(), words: n });
          });
        },
      },
    ],
  });
}
