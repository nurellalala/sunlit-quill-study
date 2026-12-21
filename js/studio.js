// Book Creation Studio: projects, manuscript editor, character vault. (Playlists have their own section: music.js)
import { getState, update, subscribe, byId, bookWords, ensureFolder, folderFor, forgetBook } from './store.js';
import { compileModal } from './compile.js';
import { TOOLBAR, chapterHtml, sanitize, htmlToText, textToHtml, runCommand, paintToolbar, onPaste, applySize, smartDashes } from './editor.js';
import { $, esc, uid, fmtNum, wordCount, todayStr, addDays, ymd, fmtDate, meter } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData } from './ui.js';
import { putBlob, delBlob, blobURL } from './db.js';
import { navigate, current } from './router.js';

const ROLES = ['Protagonist', 'Antagonist', 'Deuteragonist', 'Mentor', 'Love interest', 'Foil', 'Supporting', 'Narrator', 'Other'];
const TABS = [['overview', 'Overview', 'book'], ['manuscript', 'Manuscript', 'quill'], ['characters', 'Characters', 'user']];

let root;

const ui = { chapterId: null, roleFilter: 'All', revealAll: false, revealed: new Set() };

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
  el.addEventListener('paste', (e) => { if (e.target.closest?.('.manuscript, .syn-edit')) onPaste(e); });
  // synopsis buttons: keep the selection in the text (mousedown), then format it
  el.addEventListener('mousedown', (e) => {
    const btn = e.target.closest?.('[data-syn-cmd]');
    if (!btn) return;
    e.preventDefault();
    const ed = root.querySelector('.syn-edit');
    if (!ed.contains(getSelection().anchorNode)) ed.focus();
    document.execCommand(btn.dataset.synCmd);
    saveSynopsis(ed);
    paintSynTools();
  });
  document.addEventListener('selectionchange', () => { if (root?.querySelector('.syn-edit')) paintSynTools(); });
  el.addEventListener('pointerdown', charDrag);
  // the peek card opens on whichever side of the spine has room
  const sideCard = (e) => {
    const sp = e.target.closest?.('.spine.art');
    if (!sp) return;
    const r = sp.getBoundingClientRect(), box = (sp.closest('.bookcase') || root).getBoundingClientRect();
    sp.classList.toggle('flip', r.right + 290 > box.right && r.left - 290 > box.left);
  };
  el.addEventListener('pointerover', sideCard);
  el.addEventListener('focusin', sideCard);
  // text size menu: remember the selection before the menu takes focus, then size it
  let sizeRange = null;
  el.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.tb-size')) return;
    const sel = getSelection();
    const page = root.querySelector('.manuscript');
    sizeRange = sel.rangeCount && page?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
  });
  el.addEventListener('change', (e) => {
    if (!e.target.matches('.tb-size')) return;
    const page = root.querySelector('.manuscript');
    if (applySize(page, e.target.value, sizeRange)) saveManuscript(page);
    sizeRange = null;
  });
  // page zoom (A− 100% A+): a reading size for the page, kept on this device
  el.addEventListener('mousedown', (e) => { if (e.target.closest('.tb-z')) e.preventDefault(); });
  el.addEventListener('click', (e) => {
    const z = e.target.closest('.tb-z');
    if (!z) return;
    const cur = getState().settings.editorZoom || 100;
    const next = +z.dataset.zoom === 0 ? 100 : Math.min(200, Math.max(70, cur + 10 * +z.dataset.zoom));
    update((s) => (s.settings.editorZoom = next), { silent: true });
    paintZoom();
  });
  document.addEventListener('selectionchange', () => {
    if (isActive()) paintToolbar(root.querySelector('.ms-toolbar'), root.querySelector('.manuscript'));
  });
  el.addEventListener('keydown', (e) => {
    if (!e.target.matches('.genre-input')) return;
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addGenre(e.target); }
    if (e.key === 'Backspace' && !e.target.value) { const b = book(); const gs = genresOf(b); if (gs.length) { gs.pop(); update(() => (b.genre = gs.join(', '))); setTimeout(() => root.querySelector('.genre-input')?.focus(), 0); } }
  });
  // repaint only when something the studio shows has changed: the timer starting, a reminder or a song
  // changing elsewhere in the app no longer repaints the page (which sent the manuscript back to its top)
  let lastSig = '';
  subscribe((st) => {
    if (!isActive()) return;
    const sig = studioSig(getState());
    if (sig === lastSig) return;
    lastSig = sig;
    render();
  });
}

const isActive = () => current().view === 'studio';
/* The writing page fills the space under the toolbar down to the bottom of the window (above the
   music bar), so the page scrolls on its own and the toolbar never slides away. */
function fitPage() {
  const m = root.querySelector('.manuscript');
  // the studio panel itself is what scrolls; measure from its top as if unscrolled (the column is pinned)
  if (!m || innerWidth <= 760) { if (m) m.style.height = ''; return; }
  const ed = m.closest('.ms-editor');
  const prev = ed.style.position; ed.style.position = 'static';
  const top = m.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;
  ed.style.position = prev;
  m.style.height = `${Math.max(380, root.clientHeight - top - 64)}px`;
}
addEventListener('resize', () => { if (root && isActive()) fitPage(); });
// the Page style panel closes when you click back into the writing (or anywhere else) or press Esc
const closePagePop = () => { root?.querySelector('.page-pop')?.remove(); root?.querySelector('.tb-page')?.classList.remove('on'); };
document.addEventListener('pointerdown', (e) => { if (root?.querySelector('.page-pop') && !e.target.closest('.page-pop, .tb-page')) closePagePop(); }, true);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root?.querySelector('.page-pop')) { e.stopImmediatePropagation(); e.preventDefault(); closePagePop(); } }, true); // only closes the panel
/* the size menu's "normal" is the page size: show it by name (e.g. "Small (page)") so it never looks unset */
function paintSizeMenu() {
  const sel = root.querySelector('.tb-size');
  if (!sel) return;
  const name = PAGE_OPTS.size.find(([k]) => k === pageOf(book()).size)?.[1] || 'Normal';
  const labels = { s: 'Smaller', n: `${name} (page)`, l: 'Larger', xl: 'Much larger', xxl: 'Huge' };
  [...sel.options].forEach((o) => { if (labels[o.value]) o.textContent = labels[o.value]; });
}
function paintZoom() {
  fitPage();
  paintSizeMenu();
  const z = getState().settings.editorZoom || 100;
  root.querySelector('.manuscript')?.style.setProperty('--ms-zoom', z / 100);
  const v = root.querySelector('.tb-zoom-val');
  if (v) v.textContent = `${z}%`;
}
const studioSig = (s) => JSON.stringify([s.settings.activeBookId, s.settings.editorZoom, s.characters, s.folders.length, s.playlists.length,
  s.books.map((b) => ({ ...b, chapters: b.chapters.map((c) => [c.id, c.title, (c.text || '').length]), synopsis: 0, synopsisHtml: 0 }))]);
const book = () => byId('books', getState().settings.activeBookId) || getState().books[0] || null;
const tab = () => (TABS.some(([k]) => k === current().sub) ? current().sub : 'overview');
// Book Studio opens on the bookshelf (#/studio); a book opens when you pick its spine (#/studio/overview …)
const onShelf = () => !TABS.some(([k]) => k === current().sub);

export function render() {
  if (!root) return;
  if (current().sub === 'playlists') return navigate('music'); // old address of the playlists
  const s = getState();
  const b = book();
  if (onShelf() || !b) { root.innerHTML = shelfView(s); hydrateCovers(); return; }
  const scrollY = root.querySelector('.studio-main')?.scrollTop || 0;
  // where you were in the page and in the chapter, kept through a repaint
  const oldMs = root.querySelector('.manuscript'), msKey = `${b.id}|${ui.chapterId}`;
  const msTop = oldMs && root.dataset.ms === msKey ? oldMs.scrollTop : null, viewTop = root.scrollTop;
  root.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow"><button class="link-btn back-shelf" data-a="toShelf">${icon('left')} Bookshelf</button> · Book Creation Studio</p><h1>${b ? esc(b.title) : 'Your books'}</h1></div>
      <div class="view-tabs" role="tablist">${TABS.map(([k, l, ic]) => `<button class="tab ${tab() === k ? 'on' : ''}" data-a="tab" data-tab="${k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
    </div>
    <div class="studio-layout">
      <aside class="shelf">
        <div class="shelf-head"><h3>Bookshelf</h3><button class="btn btn-sm" data-a="newBook">${icon('plus')} New</button></div>
        <ul class="book-list">${s.books.map((x) => bookItem(x, x.id === b?.id)).join('') || '<li class="empty-note">No books yet — start one!</li>'}</ul>
      </aside>
      <section class="studio-main">${!b ? emptyStudio() : tab() === 'manuscript' ? manuscript(b) : tab() === 'characters' ? characters(b) : overview(b)}</section>
    </div>`;
  root.querySelector('.studio-main').scrollTop = scrollY;
  const newMs = root.querySelector('.manuscript');
  root.dataset.ms = newMs ? `${b.id}|${ui.chapterId}` : '';
  if (newMs && msTop != null && root.dataset.ms === msKey) { root.scrollTop = viewTop; requestAnimationFrame(() => { newMs.scrollTop = msTop; }); }
  paintZoom();
  hydrateCovers();
}

/* ---------------- The bookshelf: every book as a spine on wooden shelves ---------------- */
const hashN = (str) => [...String(str)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/* painted spine designs (cloth, gold bands and flowers, an empty middle for the title). ink: title colour; ar: width / height */
const SPINES = [
  ['sakura', '#8a4a52', 0.257], ['lily of the valley', '#3f6b62', 0.304], ['daisy', '#5d6a37', 0.27], ['wisteria', '#6a4a80', 0.307], ['tulip', '#86662a', 0.264],
  ['rose blush', '#7d3d3d', 0.254], ['midnight teal', '#f7e6b5', 0.302], ['sage rose', '#4f5a36', 0.27], ['lilac rose', '#5a3d6e', 0.305], ['honey', '#6e4216', 0.264],
  // the second set: their pictures at the foot reach higher, so the title keeps to the upper middle (tb: inset at the bottom)
  ['peony', '#8a4a5a', 0.263, 42], ['fern', '#4f5a36', 0.23, 42], ['moon tide', '#3f5a7a', 0.237, 42], ['sakura star', '#6a4a80', 0.25, 42],
  ['sunrise', '#86662a', 0.232, 42], ['periwinkle', '#4a4a8a', 0.237, 42], ['love letter', '#8a4040', 0.241, 42], ['cosmos', '#7a5a3a', 0.25, 42],
  ['burgundy rose', '#f6dfa8', 0.257, 42],
].map(([name, ink, ar, tb = 22], i) => ({ name, ink, ar, tb, url: new URL(`../assets/spines/spine-${i}.webp`, import.meta.url).href }));
const spineOf = (b) => SPINES[Number.isInteger(b.spine) && SPINES[b.spine] ? b.spine : hashN(b.id) % SPINES.length];
function spinePicker(b) {
  const cur = SPINES.indexOf(spineOf(b));
  return `<div class="spine-pick" role="radiogroup" aria-label="Spine design on the bookshelf"><span>Spine on the shelf</span>
    <div>${SPINES.map((sp, i) => `<button type="button" class="sp-swatch ${i === cur ? 'on' : ''}" data-a="setSpine" data-n="${i}" role="radio" aria-checked="${i === cur}" title="${sp.name}" style="background-image:url('${sp.url}')"></button>`).join('')}</div></div>`;
}
function spine(b) {
  const w = bookWords(b);
  const pct = Math.min(100, (w / (b.goal || 1)) * 100);
  const h = hashN(b.id);
  const art = spineOf(b);
  const tall = 84 + (h % 13);                                          // books are not all the same height
  const ar = (art.ar * (0.9 + Math.min(1, w / 90000) * 0.25)).toFixed(3); // more words, a slightly thicker book
  const len = [...(b.title || '')].length;
  return `<button class="spine art ${/^#[ef]/i.test(art.ink) ? 'light-ink' : ''}" data-a="selectBook" data-id="${b.id}" style="--art:url('${art.url}');--ink:${art.ink};--ar:${ar};--h:${tall}%;--tfs:${(art.tb > 30 ? 0.86 : 1) * (len > 26 ? 0.78 : len > 18 ? 0.88 : 1)}rem;--tb:${art.tb}%" aria-label="Open ${esc(b.title)}">
    <span class="sp-title">${esc(b.title)}</span>
    <span class="sp-done" style="--p:${pct}%" aria-hidden="true"></span>
    <span class="sp-card" aria-hidden="true">
      <span class="sp-cover" style="--c:${esc(b.coverColor || '#5a2e22')}">${b.hasCover ? `<img data-cover="${b.id}" alt="">` : esc(b.title[0] || '?')}</span>
      <span class="sp-info"><strong>${esc(b.title)}</strong>
        ${b.tagline ? `<em>${esc(b.tagline)}</em>` : ''}
        <small>${fmtNum(w)} words · ${esc(b.status || 'Idea')}</small>
        ${genresOf(b).length ? `<span class="genre-mini">${genresOf(b).slice(0, 3).map((g) => `<i>${esc(g)}</i>`).join('')}</span>` : ''}
        ${meter(pct, { key: `spine:${b.id}`, thin: true, focus: false })}
        <span class="sp-open">Open book →</span></span>
    </span>
  </button>`;
}
function shelfView(s) {
  const books = s.books;
  const per = innerWidth < 600 ? 5 : innerWidth < 1000 ? 8 : 12;
  const rows = [];
  for (let i = 0; i < books.length; i += per) rows.push(books.slice(i, i + per));
  if (!rows.length || rows[rows.length - 1].length >= per) rows.push([]);
  const total = books.reduce((n, b) => n + bookWords(b), 0);
  return `
    <div class="view-head">
      <div><p class="eyebrow">Book Creation Studio</p><h1>Your bookshelf</h1>
        <p class="muted small">${books.length ? `${books.length} book${books.length === 1 ? '' : 's'} · ${fmtNum(total)} words written. Pick a spine to open a book.` : 'No books yet. Start your first one.'}</p></div>
      <button class="btn btn-primary" data-a="newBook">${icon('plus')} New book</button>
    </div>
    <div class="bookcase">
      ${rows.map((r, i) => `<div class="shelf-row">${r.map(spine).join('')}${i === rows.length - 1 ? `<button class="spine add" data-a="newBook" aria-label="Start a new book">${icon('plus')}<span class="sp-title">New book</span></button>` : ''}<span class="bookend" aria-hidden="true"></span></div>`).join('')}
    </div>`;
}

function bookItem(b, on) {
  const w = bookWords(b);
  const pct = Math.min(100, (w / (b.goal || 1)) * 100);
  return `<li><button class="book-item ${on ? 'on' : ''}" data-a="selectBook" data-id="${b.id}">
    <span class="mini-cover" style="--c:${esc(b.coverColor)}">${b.hasCover ? `<img data-cover="${b.id}" alt="">` : esc(b.title[0] || '?')}</span>
    <span class="bi-text"><strong>${esc(b.title)}</strong><small>${fmtNum(w)} words · ${esc(b.status || '')}</small>${genresOf(b).length ? `<span class="genre-mini">${genresOf(b).slice(0, 3).map((g) => `<i>${esc(g)}</i>`).join('')}</span>` : ''}
      ${meter(pct, { key: `book:${b.id}`, thin: true, focus: false, tip: b.goal ? `${fmtNum(w)} of ${fmtNum(b.goal)} words · ${fmtNum(Math.max(0, b.goal - w))} to go` : 'No word goal yet: set one in Overview' })}</span></button></li>`;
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
      ${spinePicker(b)}
    </div>
    <div class="card-parchment ov-fields">
      <label class="field"><span>Title</span><input class="input title-input" data-f="title" value="${esc(b.title)}"></label>
      <label class="field"><span>Tagline</span><input class="input" data-f="tagline" value="${esc(b.tagline)}" placeholder="One line that makes someone pick it up"></label>
      <div class="field"><span>Synopsis</span>
        <div class="syn-box">
          <div class="syn-tools" role="toolbar" aria-label="Synopsis formatting">
            <button type="button" data-syn-cmd="bold" title="Bold (Ctrl+B)" aria-label="Bold"><b>B</b></button>
            <button type="button" data-syn-cmd="italic" title="Italic (Ctrl+I)" aria-label="Italic"><i>I</i></button>
            <button type="button" data-syn-cmd="underline" title="Underline (Ctrl+U)" aria-label="Underline"><u>U</u></button>
            <button type="button" data-syn-cmd="removeFormat" title="Clear formatting" aria-label="Clear formatting">${icon('x')}</button>
          </div>
          <div class="input syn-edit" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Synopsis" data-syn spellcheck="true" data-placeholder="What happens, to whom, and why it matters">${b.synopsisHtml ? sanitize(b.synopsisHtml) : b.synopsis ? textToHtml(b.synopsis) : ''}</div>
        </div></div>
      <div class="grid3">
        <div class="field"><span>Genre</span>${genreChips(b)}</div>
        <label class="field"><span>Status</span><select class="input" data-f="status">${['Idea', 'Outlining', 'Drafting', 'Revising', 'Querying', 'Published'].map((x) => `<option ${x === b.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field"><span>Word goal</span><input class="input" type="number" min="0" step="1000" data-f="goal" value="${b.goal}"></label>
      </div>
    </div>
    <div class="card-parchment wc-card">
      <h3>Word count</h3>
      <p class="lead-num" data-live="words">${fmtNum(words)} <small>of ${fmtNum(b.goal)}</small></p>
      ${meter(pct, { key: `ov:${b.id}`, tip: pct >= 100 ? 'Goal reached! Raise the word goal to keep going' : `${fmtNum(Math.max(0, b.goal - words))} words to go · next milestone ${fmtNum(Math.ceil(((Math.floor(pct / 25) + 1) * 25 / 100) * b.goal))} words (${(Math.floor(pct / 25) + 1) * 25}%)` })}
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
/* Page style: how every chapter of this book looks, set once (no selecting): text size, alignment,
   line spacing and how paragraphs are separated. Words given their own size or alignment keep it. */
const PAGE_DEFAULT = { size: 'n', align: 'left', lh: 'normal', para: 'space' };
const PAGE_OPTS = {
  size: [['s', 'Small'], ['n', 'Normal'], ['l', 'Large']],
  align: [['left', 'Left'], ['center', 'Center'], ['right', 'Right'], ['justify', 'Justified']],
  lh: [['tight', 'Tight'], ['normal', 'Normal'], ['loose', 'Loose']],
  para: [['space', 'Space between'], ['indent', 'Indent first line']],
};
const PAGE_LABEL = { size: 'Text size', align: 'Alignment', lh: 'Line spacing', para: 'Paragraphs' };
const pageOf = (b) => ({ ...PAGE_DEFAULT, ...(b?.page || {}) });
const pageClass = (b) => { const pg = pageOf(b); return `pg-${pg.size} pg-${pg.align} pg-lh-${pg.lh} pg-${pg.para}`; };
function pagePop(b) {
  const pg = pageOf(b);
  return `<div class="page-pop card-parchment" role="dialog" aria-label="Page style">
    <p class="pp-title">Page style <small>for every chapter of this book</small></p>
    ${Object.entries(PAGE_OPTS).map(([k, opts]) => `<div class="pp-row"><span>${PAGE_LABEL[k]}</span><div class="seg sm">${opts.map(([v, l]) => `<button type="button" data-a="pageSet" data-k="${k}" data-v="${v}" class="${pg[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}
    <div class="pp-foot"><button type="button" class="link-btn" data-a="pageClean" title="Remove the sizes and alignments set on words or paragraphs in this chapter, so it follows the page style">Clear word sizes in this chapter</button>
      <button type="button" class="btn btn-sm" data-a="pageStyle">Done</button></div>
  </div>`;
}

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
      <div class="toc-foot"><p class="muted small">Total: <strong data-live="words">${fmtNum(bookWords(b))}</strong> words</p>
        <button class="btn btn-sm btn-primary toc-compile" data-a="compile" title="Put every chapter together as one PDF, Word or text file">${icon('download')} Compile</button>
        ${b.chapters.length > 3 ? `<button class="btn btn-sm" data-a="addChapter" title="Add a chapter at the end">${icon('plus')} New chapter</button>` : ''}</div>
    </div>
    ${ch ? `<div class="ms-editor">
      <div class="row between"><input class="input chapter-title" data-ch="title" value="${esc(ch.title)}" aria-label="Chapter title">
        <button class="icon-btn" data-a="delChapter" data-id="${ch.id}" title="Delete chapter">${icon('trash')}</button></div>
      ${TOOLBAR}
      <div class="manuscript ${pageClass(b)}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Chapter text" data-ch="html" spellcheck="true" data-placeholder="Once, in the reading room…">${chapterHtml(ch)}</div>
      <div class="ms-status"><span data-live="chWords">${fmtNum(wordCount(ch.text))} words in chapter</span><span>Saved automatically</span></div>
    </div>` : `<div class="empty-state card-parchment"><p>No chapters yet.</p><button class="btn btn-primary" data-a="addChapter">Add a chapter</button></div>`}
  </div>`;
}

/* ---------------- Characters ---------------- */
/* rearranging characters: ← → on each card, or drag a card by its grip (mouse or finger).
   The order is kept in the characters list itself, among this book's characters. */
function setCharOrder(ids) {
  update((s) => {
    const mine = new Set(ids);
    const slots = s.characters.map((c, i) => (mine.has(c.id) ? i : -1)).filter((i) => i >= 0);
    const byIdMap = new Map(s.characters.map((c) => [c.id, c]));
    ids.forEach((id, k) => { if (slots[k] !== undefined) s.characters[slots[k]] = byIdMap.get(id); });
  });
}
function moveChar(id, d) {
  const ids = [...root.querySelectorAll('.char-card[data-char]')].map((x) => x.dataset.char);
  const i = ids.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  setCharOrder(ids);
  requestAnimationFrame(() => root.querySelector(`.char-card[data-char="${id}"] [data-a="charMove"][data-d="${d}"]`)?.focus());
}
function charDrag(e) {
  const grip = e.target.closest('[data-grip]');
  if (!grip || e.button > 0) return;
  const card = grip.closest('.char-card'), grid = card.parentElement;
  e.preventDefault();
  grip.setPointerCapture?.(e.pointerId);
  const r = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  Object.assign(ghost.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: 0, pointerEvents: 'none', zIndex: 200 });
  ghost.classList.add('char-ghost');
  document.body.append(ghost);
  card.classList.add('char-placeholder');
  const dx = e.clientX - r.left, dy = e.clientY - r.top;
  const move = (ev) => {
    ghost.style.left = `${ev.clientX - dx}px`; ghost.style.top = `${ev.clientY - dy}px`;
    const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => x.matches?.('.char-card[data-char]') && x !== card && x !== ghost);
    if (!over || over.parentElement !== grid) return;
    const o = over.getBoundingClientRect();
    const after = ev.clientY > o.bottom - o.height / 3 || (ev.clientY > o.top + o.height / 3 && ev.clientX > o.left + o.width / 2);
    const before = [...grid.children].indexOf(card) < [...grid.children].indexOf(over);
    grid.insertBefore(card, (after || before) ? over.nextSibling : over);
    // keep it near the edges of the list in view while dragging
    const sc = root; const sr = sc.getBoundingClientRect();
    if (ev.clientY < sr.top + 60) sc.scrollTop -= 14; else if (ev.clientY > sr.bottom - 60) sc.scrollTop += 14;
  };
  const end = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    ghost.remove(); card.classList.remove('char-placeholder');
    setCharOrder([...grid.querySelectorAll('.char-card[data-char]')].map((x) => x.dataset.char));
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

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
  return `<article class="char-card card-parchment" data-char="${c.id}" style="--accent:${esc(c.color || '#c9a25e')}">
    <header><button class="char-grip" data-grip="${c.id}" aria-label="Drag to move ${esc(c.name)}" title="Drag to move">${icon('grip')}</button><div class="char-avatar">${esc((c.name || '?').split(' ').map((p) => p[0]).join('').slice(0, 2))}</div>
      <div><h3>${esc(c.name)}</h3><p><span class="badge brass">${esc(c.role)}</span></p></div>
      <div class="card-tools"><button class="icon-btn sm" data-a="charMove" data-d="-1" data-id="${c.id}" aria-label="Move earlier" title="Move earlier">${icon('left')}</button>
      <button class="icon-btn sm" data-a="charMove" data-d="1" data-id="${c.id}" aria-label="Move later" title="Move later">${icon('right')}</button>
      <button class="icon-btn sm" data-a="editChar" data-id="${c.id}" aria-label="Edit">${icon('edit')}</button>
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
  c = c || { id: uid(), bookId: b.id, name: '', role: 'Protagonist', traits: [], relationships: '', quote: '', aesthetic: '', twist: '', spoiler: true, color: '#6cb89a' };
  modal({
    title: isNew ? 'New character' : `Edit ${c.name}`,
    wide: true,
    body: `<div class="form-grid">
      <label class="field"><span>Name</span><input class="input" name="name" value="${esc(c.name)}" autofocus></label>
      <label class="field"><span>Role</span><select class="input" name="role">${ROLES.map((r) => `<option ${r === c.role ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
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

/* ---------------- Events ---------------- */
async function onClick(e) {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (go) return navigate('studio', go);
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'file')) return;
  const a = el.dataset.a, id = el.dataset.id;
  const b = book();
  if (a === 'pageStyle') {
    const ed = root.querySelector('.ms-editor');
    const open = ed?.querySelector('.page-pop');
    if (open) open.remove();
    else {
      const tb = ed?.querySelector('.ms-toolbar');
      tb?.insertAdjacentHTML('afterend', pagePop(b));
      if (tb) ed.querySelector('.page-pop').style.top = `${tb.offsetTop + tb.offsetHeight + 6}px`; // floats just under the toolbar, over the page
    }
    root.querySelector('.tb-page')?.classList.toggle('on', !open);
    return;
  }
  if (a === 'pageSet') {
    const { k, v } = el.dataset;
    update(() => { b.page = { ...pageOf(b), [k]: v }; }, { silent: true });
    const page = root.querySelector('.manuscript');
    if (page) page.className = `manuscript ${pageClass(b)}`;
    paintSizeMenu();
    el.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === el));
    return;
  }
  if (a === 'pageClean') {
    const page = root.querySelector('.manuscript');
    if (!page) return;
    page.querySelectorAll('span[class^="fs-"]').forEach((x) => x.replaceWith(...x.childNodes));
    page.querySelectorAll('[style*="text-align"]').forEach((x) => { if (!/✦/.test(x.textContent)) x.style.textAlign = ''; });
    page.querySelectorAll('[style=""]').forEach((x) => x.removeAttribute('style'));
    saveManuscript(page);
    toast('This chapter now follows the page style.', { kind: 'success', timeout: 2500 });
    return;
  }
  switch (a) {
    case 'tab': return navigate('studio', el.dataset.tab);
    case 'selectBook': update((s) => (s.settings.activeBookId = id)); return onShelf() ? navigate('studio', 'overview') : undefined;
    case 'toShelf': return navigate('studio');
    case 'setSpine': return update(() => (b.spine = +el.dataset.n));
    case 'newBook': return newBook();
    case 'deleteBook': return deleteBook(b);
    case 'removeCover':
      await delBlob(`cover:${b.id}`);
      return update(() => (b.hasCover = false));
    case 'openFolder': return navigate('vault', id);
    case 'logWords': return logWords(b);
    case 'chapter': ui.chapterId = id; return render();
    case 'compile': return compileModal(b.id, pageOf(b));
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
    case 'charMove': return moveChar(id, +el.dataset.d);
    case 'newChar': return charModal(null);
    case 'editChar': return charModal(byId('characters', id));
    case 'delChar':
      if (await confirmBox(`Remove ${byId('characters', id)?.name}?`)) update((s) => (s.characters = s.characters.filter((c) => c.id !== id)));
      return;
    case 'delGenre': { const g = el.dataset.v; return update(() => (b.genre = genresOf(b).filter((x) => x !== g).join(', '))); }
  }
}

/* the synopsis keeps its bold / italic / underline (synopsisHtml), and a plain copy (synopsis) for everything else */
function paintSynTools() {
  const ed = root.querySelector('.syn-edit');
  if (!ed) return;
  const inside = ed.contains(getSelection().anchorNode);
  root.querySelectorAll('[data-syn-cmd]').forEach((x) => { const c = x.dataset.synCmd; x.classList.toggle('on', inside && c !== 'removeFormat' && document.queryCommandState(c)); });
}
function saveSynopsis(el) {
  const b = book();
  if (!b) return;
  const empty = !el.textContent.trim();
  update(() => { b.synopsisHtml = empty ? '' : sanitize(el.innerHTML); b.synopsis = empty ? '' : htmlToText(el); }, { silent: true });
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
  if (e.target.matches?.('[data-syn], .manuscript')) smartDashes(e);
  if (e.target.matches?.('[data-syn]')) return saveSynopsis(e.target);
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
  if (t.dataset.a === 'cover' && t.files[0]) {
    const b = book();
    await putBlob(`cover:${b.id}`, t.files[0]);
    update(() => (b.hasCover = true));
    return toast('Cover updated.', { kind: 'success', timeout: 2500 });
  }
  if (t.dataset.ch === 'title') update(() => {});
}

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
  if (!(await confirmBox(`Delete “${b.title}”, its chapters, characters, dates and soundtrack playlists? Files in its folder are kept as a custom folder.`))) return;
  if (b.hasCover) delBlob(`cover:${b.id}`);
  update((s) => {
    s.books = s.books.filter((x) => x.id !== b.id);
    forgetBook(s, b.id);
    s.playlists = s.playlists.filter((p) => !(p.type === 'soundtrack' && p.bookId === b.id));
    const f = s.folders.find((x) => x.kind === 'book' && x.refId === b.id);
    if (f) { f.kind = 'custom'; f.name = `${b.title} (archived)`; f.refId = null; }
    s.settings.activeBookId = s.books[0]?.id || null;
  });
  navigate('studio');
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
