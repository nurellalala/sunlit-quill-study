// Course & Book Folders: custom folders per course/book, file uploads (IndexedDB), links and notes.
import { nativePdf, showPdf } from './pdfview.js';
import { getState, update, subscribe, byId, folderLabel } from './store.js';
import { $, esc, uid, fmtBytes, fmtDate, ymd } from './util.js';
import { icon } from './icons.js';
import { modal, toast, confirmBox, formData, promptBox } from './ui.js';
import { putBlob, getBlob, delBlob, blobURL } from './db.js';
import { navigate, current } from './router.js';

let root;
const ui = { q: '', type: 'all' };
const TYPES = [['all', 'All'], ['pdf', 'PDFs'], ['image', 'Images'], ['doc', 'Documents'], ['note', 'Notes'], ['link', 'Links'], ['media', 'Audio/Video']];

export function typeOf(f) {
  if (f.kind === 'link') return 'link';
  if (f.kind === 'note') return 'note';
  const t = f.type || '', n = f.name.toLowerCase();
  if (t === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('audio/') || t.startsWith('video/')) return 'media';
  if (t.startsWith('text/') || /\.(docx?|odt|rtf|txt|md|pptx?|xlsx?|csv|epub)$/.test(n)) return 'doc';
  return 'other';
}
const TYPE_ICON = { pdf: 'pdf', image: 'image', doc: 'file', note: 'note', link: 'link', media: 'music', other: 'file' };

/* ---------- sorting (shared by Folders and each course's Files card) ---------- */
// by: name (A–Z, numbers in order: Week 2 before Week 10), date added, type, or size; dir: asc | desc
const SORTS = [['name', 'Name'], ['date', 'Date added'], ['type', 'Type'], ['size', 'Size']];
const FIRST_DIR = { name: 'asc', date: 'desc', type: 'asc', size: 'desc' }; // the natural way round for each
const TYPE_ORDER = ['pdf', 'doc', 'image', 'media', 'note', 'link', 'other'];
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
export const fileSort = () => ({ by: 'date', dir: 'desc', ...(getState().settings.fileSort || {}) });
export function sortFiles(list, { by, dir } = fileSort()) {
  const cmp = {
    name: byName,
    date: (a, b) => (a.addedAt || 0) - (b.addedAt || 0),
    type: (a, b) => TYPE_ORDER.indexOf(typeOf(a)) - TYPE_ORDER.indexOf(typeOf(b)) || byName(a, b),
    size: (a, b) => (a.size || 0) - (b.size || 0) || byName(a, b),
  }[by] || ((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
  const k = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => k * cmp(a, b));
}
const DIR_LABEL = { name: ['A → Z', 'Z → A'], date: ['Oldest first', 'Newest first'], type: ['A → Z', 'Z → A'], size: ['Smallest first', 'Largest first'] };
/** The sort picker: a menu for what to sort by and a button that flips the order. */
export function sortControl() {
  const { by, dir } = fileSort();
  const lbl = DIR_LABEL[by]?.[dir === 'asc' ? 0 : 1] || '';
  return `<span class="file-sort" title="Sort files"><select data-a="fileSortBy" aria-label="Sort files by">${SORTS.map(([k, l]) => `<option value="${k}" ${k === by ? 'selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="fs-dir" data-a="fileSortDir" title="${lbl} (click to reverse)" aria-label="Order: ${lbl}. Reverse">${dir === 'asc' ? icon('up') : icon('down')}</button></span>`;
}
/** Handle the sort picker's events (returns true when it was one of them). */
export function onSortEvent(e) {
  const a = e.target.closest?.('[data-a]')?.dataset.a;
  if (a === 'fileSortBy' && e.type === 'change') { const by = e.target.value; update((s) => (s.settings.fileSort = { by, dir: FIRST_DIR[by] })); return true; }
  if (a === 'fileSortDir' && e.type === 'click') { const cur = fileSort(); update((s) => (s.settings.fileSort = { ...cur, dir: cur.dir === 'asc' ? 'desc' : 'asc' })); return true; }
  return false;
}

export function mountVault(el) {
  root = el;
  el.addEventListener('click', onClick);
  el.addEventListener('input', (e) => {
    if (e.target.dataset.a === 'search') {
      ui.q = e.target.value;
      paintGrid();
    }
  });
  el.addEventListener('change', onChange);
  el.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); el.classList.add('dragging'); } });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('dragging'); });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('dragging');
    if (e.dataTransfer.files.length) uploadFiles([...e.dataTransfer.files]);
  });
  subscribe(() => current().view === 'vault' && render());
}

const folderId = () => {
  const sub = current().sub;
  return sub && byId('folders', sub) ? sub : 'all';
};

export function render() {
  if (!root) return;
  const s = getState();
  const fid = folderId();
  const folder = byId('folders', fid);
  const count = (id) => s.files.filter((f) => f.folderId === id).length;
  const group = (kind, label) => {
    const fs = s.folders.filter((f) => f.kind === kind).sort((a, b) => folderLabel(a).localeCompare(folderLabel(b)));
    return `<div class="tree-group"><h4>${label}</h4>${fs.map((f) => `<button class="tree-item ${f.id === fid ? 'on' : ''}" data-a="folder" data-id="${f.id}">
      <span class="f-swatch" style="--c:${esc(f.color)}">${icon('folder')}</span><span class="f-name">${esc(folderLabel(f))}</span><small>${count(f.id)}</small></button>`).join('') || '<p class="empty-note small">None yet</p>'}</div>`;
  };
  root.innerHTML = `
    <div class="view-head">
      <div><p class="eyebrow">Course &amp; Book Folders</p><h1>${folder ? esc(folderLabel(folder)) : 'All files'}</h1></div>
      <div class="row gap"><button class="btn" data-a="newFolder">${icon('plus')} Folder</button></div>
    </div>
    <div class="vault-layout">
      <aside class="tree card-parchment">
        <button class="tree-item ${fid === 'all' ? 'on' : ''}" data-a="folder" data-id="all"><span class="f-swatch" style="--c:#c9a25e">${icon('book')}</span><span class="f-name">All files</span><small>${s.files.length}</small></button>
        ${group('course', 'Courses')}${group('book', 'Books')}${group('custom', 'Custom')}
      </aside>
      <section class="vault-main">
        ${folder ? folderHeader(folder) : ''}
        <div class="toolbar">
          <label class="search">${icon('search')}<input class="input" data-a="search" placeholder="Search files…" value="${esc(ui.q)}"></label>
          ${sortControl()}
          <div class="chip-row tight">${TYPES.map(([k, l]) => `<button class="chip sm ${ui.type === k ? 'on' : ''}" data-a="type" data-v="${k}">${l}</button>`).join('')}</div>
        </div>
        <div class="dropzone">
          <label class="btn btn-primary">${icon('upload')} Upload files<input type="file" multiple data-a="upload" hidden></label>
          <button class="btn" data-a="addLink">${icon('link')} Add link</button>
          <button class="btn" data-a="addNote">${icon('note')} New note</button>
          <span class="muted small">…or drop files anywhere here. Stored privately in this browser.</span>
        </div>
        <div class="file-grid"></div>
      </section>
    </div>`;
  paintGrid();
}

function folderHeader(f) {
  const linked = f.kind === 'course' ? byId('courses', f.refId) : f.kind === 'book' ? byId('books', f.refId) : null;
  return `<div class="folder-head card-parchment" style="--accent:${esc(f.color)}">
    <span class="badge ${f.kind === 'course' ? 'emerald' : f.kind === 'book' ? 'brass' : 'ghost'}">${f.kind === 'course' ? 'Course folder' : f.kind === 'book' ? 'Book folder' : 'Custom folder'}</span>
    ${linked ? `<span class="small muted">Linked to ${f.kind === 'course' ? esc(linked.code || linked.name) : '“' + esc(linked.title) + '”'}</span>` : ''}
    <span class="spacer"></span>
    <label class="color-pick sm" title="Folder colour"><input type="color" data-a="folderColor" value="${esc(f.color)}"></label>
    ${f.kind === 'custom' ? `<button class="btn btn-sm btn-ghost" data-a="renameFolder">${icon('edit')} Rename</button>` : ''}
    ${linked && f.kind === 'book' ? `<button class="btn btn-sm btn-ghost" data-a="gotoBook" data-id="${linked.id}">${icon('book')} Open in Studio</button>` : ''}
    <button class="btn btn-sm btn-ghost" data-a="delFolder">${icon('trash')} Delete</button>
  </div>`;
}

function visibleFiles() {
  const s = getState();
  const fid = folderId();
  const q = ui.q.trim().toLowerCase();
  const list = s.files
    .filter((f) => fid === 'all' || f.folderId === fid)
    .filter((f) => ui.type === 'all' || typeOf(f) === ui.type || (ui.type === 'doc' && typeOf(f) === 'other'))
    .filter((f) => !q || f.name.toLowerCase().includes(q) || (f.text || '').toLowerCase().includes(q) || (f.url || '').toLowerCase().includes(q));
  return sortFiles(list);
}

function paintGrid() {
  const grid = root.querySelector('.file-grid');
  if (!grid) return;
  const files = visibleFiles();
  const fid = folderId();
  grid.innerHTML = files.map((f) => {
    const t = typeOf(f);
    const folder = byId('folders', f.folderId);
    return `<article class="file-card card-parchment" data-a="open" data-id="${f.id}" tabindex="0">
      <div class="thumb t-${t}">${t === 'image' ? `<img data-thumb="${f.id}" alt="">` : icon(TYPE_ICON[t], 'lg')}
        ${t === 'note' ? `<p class="note-peek">${esc((f.text || '').slice(0, 120))}</p>` : ''}</div>
      <div class="file-meta"><strong title="${esc(f.name)}">${esc(f.name)}</strong>
        <small>${t === 'link' ? esc(safeHost(f.url)) : fmtBytes(f.size)} · ${fmtDate(ymd(new Date(f.addedAt)))}</small>
        ${fid === 'all' ? `<span class="badge ghost" style="--c:${esc(folder?.color || '#c9a25e')}">${esc(folderLabel(folder))}</span>` : ''}</div>
      <div class="file-tools">
        ${f.kind === 'file' ? `<button class="icon-btn xs" data-a="download" data-id="${f.id}" aria-label="Download">${icon('download')}</button>` : ''}
        <button class="icon-btn xs" data-a="move" data-id="${f.id}" aria-label="Move or rename">${icon('move')}</button>
        <button class="icon-btn xs" data-a="delFile" data-id="${f.id}" aria-label="Delete">${icon('trash')}</button>
      </div>
    </article>`;
  }).join('') || `<div class="empty-state">${icon('folder', 'xl')}<p>${ui.q || ui.type !== 'all' ? 'No files match.' : 'This folder is empty. Upload syllabi, readings, research images, drafts…'}</p></div>`;
  grid.querySelectorAll('img[data-thumb]').forEach(async (img) => { const u = await blobURL(`file:${img.dataset.thumb}`); if (u) img.src = u; });
}

const safeHost = (u) => { try { return new URL(u).hostname; } catch { return u || ''; } };

async function targetFolder() {
  const fid = folderId();
  if (fid !== 'all') return fid;
  const fs = getState().folders;
  if (!fs.length) { toast('Create a folder first.', { kind: 'error' }); return null; }
  return new Promise((resolve) => {
    let done = false;
    modal({
      title: 'Which folder?',
      body: `<label class="field"><span>Folder</span><select class="input" name="f">${fs.map((f) => `<option value="${f.id}">${esc(folderLabel(f))}</option>`).join('')}</select></label>`,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Choose', kind: 'primary', onClick: (r) => { done = true; resolve(r.querySelector('select').value); } }],
      onClose: () => !done && resolve(null),
    });
  });
}

/** Store files in IndexedDB and list them in a folder (asks which folder when none is given). */
export async function uploadFiles(list, folderId, extra = {}) {
  const fid = folderId || (await targetFolder());
  if (!fid) return;
  let ok = 0;
  for (const file of list) {
    const id = uid();
    try {
      await putBlob(`file:${id}`, file);
      update((s) => s.files.push({ id, folderId: fid, kind: 'file', name: file.name, type: file.type, size: file.size, addedAt: Date.now(), ...extra }), { silent: true });
      ok++;
    } catch (e) {
      toast(`${file.name}: ${e.message || 'could not be stored'}`, { kind: 'error' });
    }
  }
  update(() => {});
  if (ok) toast(`${ok} file${ok > 1 ? 's' : ''} added to ${folderLabel(byId('folders', fid))}.`, { kind: 'success', timeout: 3000 });
}

/** Open a file, link or note: preview in a window, with Download for files. */
export async function openFile(f) {
  const t = typeOf(f);
  if (f.kind === 'note') return noteModal(f);
  if (f.kind === 'link') {
    return modal({
      title: f.name, subtitle: f.url,
      body: `<p class="small muted">${esc(f.text || '')}</p>`,
      actions: [{ label: 'Close', kind: 'ghost' }, { label: 'Open link', kind: 'primary', onClick: () => { window.open(f.url, '_blank', 'noopener'); } }],
    });
  }
  const url = await blobURL(`file:${f.id}`);
  if (!url) return import('./livesync.js').then((m) => m.missingFile());
  let body;
  if (t === 'image') body = `<img class="preview-img" src="${url}" alt="${esc(f.name)}">`;
  else if (t === 'pdf') body = nativePdf() ? `<iframe class="preview-pdf" src="${url}" title="${esc(f.name)}"></iframe>` : `<div class="preview-pdf pdf-viewer"></div>`;
  else if (f.type?.startsWith('audio/')) body = `<audio controls src="${url}" style="width:100%"></audio>`;
  else if (f.type?.startsWith('video/')) body = `<video controls src="${url}" class="preview-img"></video>`;
  else if (f.type?.startsWith('text/') || /\.(md|txt|csv|json)$/i.test(f.name)) {
    const txt = await (await getBlob(`file:${f.id}`)).text();
    body = `<pre class="preview-text">${esc(txt.slice(0, 200000))}</pre>`;
  } else body = `<div class="empty-state">${icon('file', 'xl')}<p>No in-browser preview for this file type. Download it to open in its own app.</p></div>`;
  const canFull = /preview-/.test(body);
  modal({
    title: f.name, subtitle: `${fmtBytes(f.size)} · ${folderLabel(byId('folders', f.folderId))}`, wide: true, body,
    className: 'file-preview',
    actions: [{ label: 'Download', kind: '', onClick: () => { dl(f, url); return false; } }, { label: 'Close', kind: 'primary' }],
    onOpen: async (root) => {
      if (canFull) fullScreenButton(root);
      const pv = root.querySelector('.pdf-viewer');
      if (pv) { const b = await getBlob(`file:${f.id}`); stopPdf = await showPdf(pv, b, { id: f.id }); }
    },
    onClose: () => { stopPdf?.(); stopPdf = null; },
  });
}
let stopPdf = null;

/* Full screen for a file preview: fills the window (works everywhere, iPhone included) and, where the
   browser allows, hides the browser's own bars too. F toggles; Esc leaves full screen first. */
function fullScreenButton(root) {
  const box = root.querySelector('.modal');
  const btn = document.createElement('button');
  btn.className = 'icon-btn modal-full-btn';
  root.querySelector('.modal-x').before(btn);
  const paint = () => {
    const on = box.classList.contains('is-full');
    btn.innerHTML = icon(on ? 'shrink' : 'expand');
    btn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
    btn.title = on ? 'Exit full screen (F)' : 'Full screen (F)';
  };
  const set = (on) => {
    box.classList.toggle('is-full', on);
    if (on) box.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    paint();
  };
  btn.onclick = () => set(!box.classList.contains('is-full'));
  // the browser's own Esc / swipe leaves its full screen: follow it
  const onFs = () => { if (!document.fullscreenElement && box.classList.contains('is-full')) { box.classList.remove('is-full'); paint(); } };
  document.addEventListener('fullscreenchange', onFs);
  const onKey = (e) => {
    if (!root.isConnected) return removeEventListener('keydown', onKey, true);
    if (e.key === 'Escape' && box.classList.contains('is-full')) { e.stopImmediatePropagation(); set(false); }
    else if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); set(!box.classList.contains('is-full')); }
  };
  addEventListener('keydown', onKey, true);
  // double-click a picture or video to go full screen
  root.querySelector('.preview-img')?.addEventListener('dblclick', () => set(!box.classList.contains('is-full')));
  new MutationObserver(() => { if (!root.isConnected) { document.removeEventListener('fullscreenchange', onFs); removeEventListener('keydown', onKey, true); if (document.fullscreenElement === box) document.exitFullscreen?.(); } }).observe(root.parentNode, { childList: true });
  paint();
}

export function dl(f, url) {
  const a = document.createElement('a');
  a.href = url; a.download = f.name;
  a.click();
}

function noteModal(f) {
  const isNew = !f;
  f = f || { id: uid(), kind: 'note', name: '', type: 'text/plain', text: '', size: 0, addedAt: Date.now(), folderId: null };
  modal({
    title: isNew ? 'New note' : 'Note', wide: true,
    body: `<label class="field"><span>Title</span><input class="input" name="name" value="${esc(f.name.replace(/\.txt$/, ''))}" autofocus></label>
      <label class="field"><span>Note</span><textarea class="input note-area" rows="12" name="text">${esc(f.text)}</textarea></label>`,
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: 'Save note', kind: 'primary',
        onClick: async (r) => {
          const d = formData(r);
          const name = (d.name.trim() || 'Untitled note') + '.txt';
          const folder = f.folderId || (await targetFolder());
          if (!folder) return false;
          update((s) => {
            const next = { ...f, name, text: d.text, size: d.text.length, folderId: folder };
            const i = s.files.findIndex((x) => x.id === f.id);
            if (i >= 0) s.files[i] = next; else s.files.push(next);
          });
        },
      },
    ],
  });
}

export function linkModal(folderId) {
  modal({
    title: 'Add a link',
    body: `<label class="field"><span>URL</span><input class="input" name="url" placeholder="https://…" autofocus></label>
      <label class="field"><span>Label</span><input class="input" name="name" placeholder="Lecture recording, journal article…"></label>
      <label class="field"><span>Note</span><input class="input" name="text"></label>`,
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: 'Add link', kind: 'primary',
        onClick: async (r) => {
          const d = formData(r);
          let url = d.url.trim();
          if (!url) return false;
          if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
          const folder = folderId || (await targetFolder());
          if (!folder) return false;
          update((s) => s.files.push({ id: uid(), folderId: folder, kind: 'link', name: d.name.trim() || safeHost(url), type: 'link', url, text: d.text, size: 0, addedAt: Date.now() }));
        },
      },
    ],
  });
}

function moveModal(f) {
  const fs = getState().folders;
  modal({
    title: 'Move or rename',
    body: `<label class="field"><span>Name</span><input class="input" name="name" value="${esc(f.name)}"></label>
      <label class="field"><span>Folder</span><select class="input" name="folderId">${fs.map((x) => `<option value="${x.id}" ${x.id === f.folderId ? 'selected' : ''}>${esc(folderLabel(x))}</option>`).join('')}</select></label>`,
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      { label: 'Save', kind: 'primary', onClick: (r) => { const d = formData(r); update((s) => { const x = s.files.find((y) => y.id === f.id); x.name = d.name.trim() || x.name; x.folderId = d.folderId; }); } },
    ],
  });
}

async function onClick(e) {
  if (onSortEvent(e)) return;
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'INPUT') return;
  const a = el.dataset.a, id = el.dataset.id;
  const f = id ? byId('files', id) : null;
  if (a !== 'open') e.stopPropagation();
  switch (a) {
    case 'folder': ui.q = ''; return navigate('vault', id === 'all' ? '' : id);
    case 'type': ui.type = el.dataset.v; return render();
    case 'open': return f && openFile(f);
    case 'download': return dl(f, await blobURL(`file:${f.id}`));
    case 'move': return moveModal(f);
    case 'delFile':
      if (await confirmBox(`Delete “${f.name}”?`)) {
        if (f.kind === 'file') { await delBlob(`file:${f.id}`); delBlob(`ann:${f.id}`).catch(() => {}); }
        update((s) => (s.files = s.files.filter((x) => x.id !== f.id)));
      }
      return;
    case 'addLink': return linkModal();
    case 'addNote': return noteModal(null);
    case 'newFolder': {
      const name = await promptBox('Folder name', { title: 'New custom folder', placeholder: 'Research, Scholarship applications…', okLabel: 'Create' });
      if (!name) return;
      const nid = uid();
      update((s) => s.folders.push({ id: nid, kind: 'custom', refId: null, name, color: '#b48ad6', createdAt: Date.now() }));
      return navigate('vault', nid);
    }
    case 'renameFolder': {
      const fo = byId('folders', folderId());
      const name = await promptBox('Folder name', { value: fo.name, title: 'Rename folder' });
      if (name) update(() => (fo.name = name));
      return;
    }
    case 'delFolder': {
      const fo = byId('folders', folderId());
      const files = getState().files.filter((x) => x.folderId === fo.id);
      if (!(await confirmBox(`Delete the folder “${folderLabel(fo)}” and its ${files.length} file${files.length === 1 ? '' : 's'}?`))) return;
      for (const x of files) if (x.kind === 'file') { await delBlob(`file:${x.id}`); delBlob(`ann:${x.id}`).catch(() => {}); }
      update((s) => {
        s.files = s.files.filter((x) => x.folderId !== fo.id);
        s.folders = s.folders.filter((x) => x.id !== fo.id);
      });
      return navigate('vault');
    }
    case 'gotoBook':
      update((s) => (s.settings.activeBookId = id));
      return navigate('studio', 'overview');
  }
}

function onChange(e) {
  if (onSortEvent(e)) return;
  const a = e.target.dataset.a;
  if (a === 'upload' && e.target.files.length) uploadFiles([...e.target.files]);
  if (a === 'folderColor') update((s) => {
    const fo = s.folders.find((x) => x.id === folderId());
    if (!fo) return;
    fo.color = e.target.value;
    // a course's folder and the course share one colour (used on the calendar, the timetable and the course page)
    if (fo.kind === 'course') { const c = s.courses.find((x) => x.id === fo.refId); if (c) c.color = e.target.value; }
  });
}

// keyboard open for focused file cards
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList?.contains('file-card')) {
    const f = byId('files', e.target.dataset.id);
    if (f) openFile(f);
  }
});
