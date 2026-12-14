// Floating quick-note scratchpad for sudden study or story ideas.
import { getState, update, folderLabel } from './store.js';
import { $, esc, uid, debounce } from './util.js';
import { icon } from './icons.js';
import { toast } from './ui.js';

let el;

export function initScratchpad(host) {
  el = host;
  host.className = 'scratchpad';
  host.innerHTML = `
    <div class="sp-head" id="spDrag">
      <strong>${icon('note')} Quick note</strong>
      <span class="sp-saved muted">saved</span>
      <button class="icon-btn sm" data-sp="close" aria-label="Close scratchpad">${icon('x')}</button>
    </div>
    <textarea class="sp-text" placeholder="A sudden idea, a formula to check, a line of dialogue…"></textarea>
    <div class="sp-foot">
      <select class="input sm sp-folder" aria-label="Folder to file the note into"></select>
      <button class="btn btn-sm" data-sp="file">${icon('folder')} File it</button>
      <button class="btn btn-sm btn-ghost" data-sp="clear">Clear</button>
    </div>`;
  const ta = $('.sp-text', host);
  ta.value = getState().scratch;
  const saved = $('.sp-saved', host);
  const flash = debounce(() => saved.classList.remove('busy'), 600);
  ta.addEventListener('input', () => {
    update((s) => (s.scratch = ta.value), { silent: true });
    saved.classList.add('busy'); flash();
  });
  host.addEventListener('click', (e) => {
    const a = e.target.closest('[data-sp]')?.dataset.sp;
    if (a === 'close') toggleScratchpad(false);
    if (a === 'clear') { ta.value = ''; update((s) => (s.scratch = ''), { silent: true }); }
    if (a === 'file') fileNote(ta);
  });
  host.addEventListener('focusin', fillFolders);
  fillFolders();
  makeDraggable(host, $('#spDrag', host));
  host.classList.toggle('open', !!getState().settings.scratchOpen);
}

function fillFolders() {
  const sel = $('.sp-folder', el);
  const cur = sel.value;
  sel.innerHTML = getState().folders.map((f) => `<option value="${f.id}">${esc(folderLabel(f))}</option>`).join('');
  if (cur) sel.value = cur;
}

function fileNote(ta) {
  const text = ta.value.trim();
  if (!text) return toast('The scratchpad is empty.', { kind: 'info' });
  const folderId = $('.sp-folder', el).value;
  if (!folderId) return toast('Create a folder first.', { kind: 'error' });
  const name = `Quick note — ${new Date().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.txt`;
  update((s) => {
    s.files.push({ id: uid(), folderId, kind: 'note', name, type: 'text/plain', text, size: text.length, addedAt: Date.now() });
    s.scratch = '';
  });
  ta.value = '';
  toast(`Filed into “${folderLabel(getState().folders.find((f) => f.id === folderId))}”.`, { title: 'Note saved', kind: 'success' });
}

export function toggleScratchpad(force) {
  const open = force ?? !el.classList.contains('open');
  el.classList.toggle('open', open);
  update((s) => (s.settings.scratchOpen = open), { silent: true });
  if (open) setTimeout(() => $('.sp-text', el).focus(), 50);
}

function makeDraggable(box, handle) {
  let sx, sy, ox, oy;
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = box.getBoundingClientRect();
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    handle.setPointerCapture(e.pointerId);
    const move = (ev) => {
      box.style.left = `${Math.max(4, Math.min(innerWidth - r.width - 4, ox + ev.clientX - sx))}px`;
      box.style.top = `${Math.max(56, Math.min(innerHeight - 60, oy + ev.clientY - sy))}px`;
      box.style.right = 'auto'; box.style.bottom = 'auto';
    };
    const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  });
}
