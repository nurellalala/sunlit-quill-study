// Rich-text manuscript editor: a formatting toolbar over a contenteditable page.
// Chapters store `html` (the formatted text) and `text` (plain text, used for word counts,
// the desk laptop and search). Everything pasted or saved goes through sanitize().

const ALLOWED = new Set(['P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'H2', 'H3', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'SPAN', 'HR']);
const ALIGN = /^(left|right|center|justify|start|end)$/;
/* text sizes (relative to the page's own size, so they follow the zoom) */
export const SIZES = [['s', 'Small'], ['n', 'Normal'], ['l', 'Large'], ['xl', 'Larger'], ['xxl', 'Huge']];
const SIZE_CLASS = /^fs-(s|n|l|xl|xxl)$/;

/** Keep only harmless formatting: allowed tags, `dir`, and text-align. Scripts, links, styles and handlers are dropped. */
export function sanitize(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html || '';
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === Node.COMMENT_NODE) return n.remove();
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'META', 'LINK', 'TITLE', 'svg', 'SVG', 'MATH'].includes(n.tagName)) return n.remove();
      walk(n);
      if (!ALLOWED.has(n.tagName)) {
        // unwrap unknown tags (e.g. <font>, <a>, <h1>) but keep their text; headings become h2
        if (/^H[1-6]$/.test(n.tagName)) { const h = document.createElement('h2'); h.append(...n.childNodes); return n.replaceWith(h); }
        return n.replaceWith(...n.childNodes);
      }
      const align = n.style?.textAlign;
      const dir = n.getAttribute('dir');
      const size = n.tagName === 'SPAN' && SIZE_CLASS.test(n.className) ? n.className : '';
      [...n.attributes].forEach((a) => n.removeAttribute(a.name));
      if (size) n.className = size;
      else if (n.tagName === 'SPAN' && !n.attributes.length) return n.replaceWith(...n.childNodes); // a plain span does nothing
      if (align && ALIGN.test(align)) n.style.textAlign = align;
      if (dir === 'rtl' || dir === 'ltr') n.setAttribute('dir', dir);
    });
  };
  walk(tpl.content);
  return tpl.innerHTML;
}

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Plain text (older chapters) → paragraphs. */
export function textToHtml(text) {
  const paras = String(text || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return paras.map((p) => `<p>${escText(p).replace(/\n/g, '<br>')}</p>`).join('') || '<p><br></p>';
}
export const chapterHtml = (ch) => sanitize(ch.html || textToHtml(ch.text));

/** Plain text of the editor, with blank lines between blocks. */
export function htmlToText(el) {
  return (el.innerText || '').replace(/\u200b/g, '').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

const B = (cmd, label, svg, extra = '') => `<button type="button" class="tb-btn" data-cmd="${cmd}" title="${label}" aria-label="${label}" ${extra}>${svg}</button>`;
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const TOOLBAR = `
<div class="ms-toolbar" role="toolbar" aria-label="Formatting">
  <div class="tb-group">
    <button type="button" class="tb-page" data-a="pageStyle" aria-haspopup="dialog" title="Page style for the whole book: text size, alignment, spacing (no need to select text)">${I('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 15h7M9 18h4"/>')}<span>Page</span></button>
  </div>
  <div class="tb-group">
    <select class="tb-size" aria-label="Text size" title="Size of the selected words (for the whole book, use Page)">${SIZES.map(([k, l]) => `<option value="${k}" ${k === 'n' ? 'selected' : ''}>${l}</option>`).join('')}</select>
  </div>
  <div class="tb-group">
    ${B('bold', 'Bold (Ctrl+B)', '<b>B</b>')}
    ${B('italic', 'Italic (Ctrl+I)', '<i>I</i>')}
    ${B('underline', 'Underline (Ctrl+U)', '<u>U</u>')}
    ${B('strikeThrough', 'Strikethrough', '<s>S</s>')}
  </div>
  <div class="tb-group">
    ${B('h2', 'Heading', '<span class="tb-txt">H</span>')}
    ${B('p', 'Normal text', '<span class="tb-txt">¶</span>')}
    ${B('blockquote', 'Quote', I('<path d="M7 7h4v4H8c0 2 1 3 3 3v2c-3 0-4-2-4-5zM14 7h4v4h-3c0 2 1 3 3 3v2c-3 0-4-2-4-5z"/>'))}
    ${B('insertUnorderedList', 'Bullet list', I('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'))}
    ${B('insertOrderedList', 'Numbered list', I('<path d="M10 6h10M10 12h10M10 18h10M4 5h1v4M4 9h2M4 14.5c0-1 2-1 2 0 0 1-2 1.5-2 2.5h2"/>'))}
    ${B('sceneBreak', 'Scene break (✦ ✦ ✦)', '<span class="tb-txt">✦</span>')}
    ${B('emDash', 'Em dash — (or type two hyphens --)', '<span class="tb-txt">—</span>')}
    ${B('enDash', 'En dash – (or type a hyphen with a space on each side)', '<span class="tb-txt">–</span>')}
  </div>
  <div class="tb-group">
    ${B('justifyLeft', 'Align left', I('<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>'))}
    ${B('justifyCenter', 'Center', I('<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>'))}
    ${B('justifyRight', 'Align right', I('<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>'))}
    ${B('justifyFull', 'Justify', I('<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>'))}
  </div>
  <div class="tb-group">
    ${B('ltr', 'Left-to-right (English)', '<span class="tb-txt sm">LTR</span>')}
    ${B('rtl', 'Right-to-left (Arabic)', '<span class="tb-txt sm">RTL</span>')}
  </div>
  <div class="tb-group">
    ${B('removeFormat', 'Clear formatting', I('<path d="M6 5h12M12 5l-4 14M4 20l16-16"/>'))}
    ${B('undo', 'Undo (Ctrl+Z)', I('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'))}
    ${B('redo', 'Redo (Ctrl+Y)', I('<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'))}
  </div>
  <div class="tb-group tb-zoom" title="Page zoom: the whole page bigger or smaller to read (your text sizes stay the same)">
    <button type="button" class="tb-z" data-zoom="-1" aria-label="Zoom out"><span class="tb-txt sm">A−</span></button>
    <button type="button" class="tb-z tb-zoom-val" data-zoom="0" aria-label="Reset zoom" title="Back to 100%">100%</button>
    <button type="button" class="tb-z" data-zoom="1" aria-label="Zoom in"><span class="tb-txt">A+</span></button>
  </div>
</div>`;

const BLOCKS = 'P,DIV,H2,H3,BLOCKQUOTE,LI';
function blocksInSelection(page) {
  const sel = getSelection();
  if (!sel.rangeCount) return [];
  const range = sel.getRangeAt(0);
  const blockOf = (n) => { while (n && n !== page) { if (n.nodeType === 1 && n.matches(BLOCKS)) return n; n = n.parentNode; } return null; };
  const out = new Set();
  const a = blockOf(range.startContainer), z = blockOf(range.endContainer);
  if (a) out.add(a);
  if (z) out.add(z);
  page.querySelectorAll(BLOCKS).forEach((b) => { if (range.intersectsNode(b) && !b.querySelector(BLOCKS)) out.add(b); });
  if (!out.size && page.contains(range.startContainer)) {
    // bare text directly in the page: wrap it in a paragraph first
    document.execCommand('formatBlock', false, 'p');
    const b = blockOf(getSelection().getRangeAt(0).startContainer);
    if (b) out.add(b);
  }
  return [...out];
}

/** Make the selected text (or what you type next) one of SIZES. */
export function applySize(page, key, range) {
  page.focus();
  const sel = getSelection();
  if (range) { sel.removeAllRanges(); sel.addRange(range); }
  if (!sel.rangeCount || !page.contains(sel.anchorNode)) return false;
  const cls = `fs-${key}`;
  const tidy = (s) => {
    s.querySelectorAll('span[class^="fs-"]').forEach((x) => x.replaceWith(...x.childNodes)); // inner sizes give way
    const par = s.parentElement;
    if (par?.matches('span[class^="fs-"]') && par.childNodes.length === 1) { par.className = cls; s.replaceWith(...s.childNodes); return par; }
    return s;
  };
  if (sel.isCollapsed) {
    // nothing selected: start a sized span at the caret for the next words
    const s = document.createElement('span');
    s.className = cls;
    s.textContent = '\u200b';
    const r = sel.getRangeAt(0);
    r.insertNode(s);
    r.setStart(s.firstChild, 1);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    return true;
  }
  document.execCommand('styleWithCSS', false, false);
  document.execCommand('fontSize', false, '7'); // the browser wraps the selection in <font size=7> pieces
  const made = [...page.querySelectorAll('font[size="7"]')].map((f) => {
    const s = document.createElement('span');
    s.className = cls;
    s.append(...f.childNodes);
    f.replaceWith(s);
    return tidy(s);
  });
  if (made.length) { const r = document.createRange(); r.setStartBefore(made[0]); r.setEndAfter(made[made.length - 1]); sel.removeAllRanges(); sel.addRange(r); }
  // "Normal" outside any other size is just plain text
  if (key === 'n') made.forEach((s) => { if (!s.parentElement?.closest('span[class^="fs-"]')) s.replaceWith(...s.childNodes); });
  return true;
}

/** Run a toolbar command on the editor page. Returns true if the content changed. */
export function runCommand(page, cmd) {
  page.focus();
  document.execCommand('styleWithCSS', false, false);
  switch (cmd) {
    case 'h2': case 'p': case 'blockquote': {
      const cur = blocksInSelection(page)[0];
      const tag = cmd === 'blockquote' && cur?.tagName === 'BLOCKQUOTE' ? 'p' : cmd;
      document.execCommand('formatBlock', false, tag);
      break;
    }
    case 'emDash': document.execCommand('insertText', false, '—'); break;
    case 'enDash': document.execCommand('insertText', false, '–'); break;
    case 'sceneBreak':
      document.execCommand('insertHTML', false, '<p style="text-align:center">✦ ✦ ✦</p><p><br></p>');
      break;
    case 'ltr': case 'rtl':
      blocksInSelection(page).forEach((b) => {
        b.setAttribute('dir', cmd);
        if (!b.style.textAlign || /^(left|right)$/.test(b.style.textAlign)) b.style.textAlign = '';
      });
      break;
    case 'removeFormat':
      document.execCommand('removeFormat');
      document.execCommand('formatBlock', false, 'p');
      break;
    default:
      document.execCommand(cmd);
  }
  return true;
}

/** Light up the toolbar buttons that match the formatting at the caret. */
export function paintToolbar(bar, page) {
  if (!bar || !page) return;
  const sel = getSelection();
  if (!sel.rangeCount || !page.contains(sel.anchorNode)) return;
  const q = (c) => { try { return document.queryCommandState(c); } catch { return false; } };
  const block = blocksInSelection(page)[0];
  const dir = block?.closest('[dir]')?.getAttribute('dir') || 'ltr';
  const state = {
    bold: q('bold'), italic: q('italic'), underline: q('underline'), strikeThrough: q('strikeThrough'),
    insertUnorderedList: q('insertUnorderedList'), insertOrderedList: q('insertOrderedList'),
    justifyLeft: q('justifyLeft'), justifyCenter: q('justifyCenter'), justifyRight: q('justifyRight'), justifyFull: q('justifyFull'),
    h2: block?.tagName === 'H2', p: block?.tagName === 'P' || block?.tagName === 'DIV', blockquote: !!block?.closest('blockquote'),
    ltr: dir === 'ltr', rtl: dir === 'rtl',
  };
  bar.querySelectorAll('[data-cmd]').forEach((b) => b.classList.toggle('on', !!state[b.dataset.cmd]));
  const r0 = sel.getRangeAt(0);
  const at = r0.startContainer.nodeType === 1 ? r0.startContainer.childNodes[r0.startOffset] || r0.startContainer : r0.startContainer;
  const node = at?.nodeType === 1 ? at : at?.parentElement;
  const sized = node?.closest('span[class^="fs-"]');
  const size = bar.querySelector('.tb-size');
  if (size && document.activeElement !== size) size.value = sized && page.contains(sized) ? sized.className.slice(3) : 'n';
}

/** Paste as clean formatting (keeps bold/italic/paragraphs from Word or Docs, drops everything else). */
export function onPaste(e) {
  const html = e.clipboardData?.getData('text/html');
  const text = e.clipboardData?.getData('text/plain');
  if (!html && !text) return;
  e.preventDefault();
  let clean = html ? sanitize(html) : textToHtml(text);
  if (html) {
    // Word and Google Docs mark every paragraph "left" or "justify": drop that so the book's Page style decides
    // (centred or right-aligned lines, like a title or a scene break, keep their alignment)
    const t = document.createElement('template');
    t.innerHTML = clean;
    t.content.querySelectorAll('[style*="text-align"]').forEach((n) => { if (/^(left|start|justify)$/.test(n.style.textAlign)) { n.style.textAlign = ''; if (!n.getAttribute('style')) n.removeAttribute('style'); } });
    clean = t.innerHTML;
  }
  document.execCommand('insertHTML', false, clean);
}


/** Dashes as you type: "--" becomes an em dash (—), and " - " (a hyphen with a space on each side) becomes
 *  an en dash (–). Done through the editor's own typing, so Ctrl+Z gives the hyphens back. */
export function smartDashes(e) {
  if (e.inputType !== 'insertText' || (e.data !== '-' && e.data !== ' ')) return false;
  const sel = getSelection();
  if (!sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== 3) return false;
  const node = sel.anchorNode, at = sel.anchorOffset, before = node.data.slice(0, at);
  let from = -1, put = '';
  if (e.data === '-' && before.endsWith('--') && !before.endsWith('---')) { from = at - 2; put = '—'; }
  else if (e.data === ' ' && /(^|\S)\s-\s$/.test(before)) { from = at - 2; put = '–' + before.slice(-1); } // the editor may store that space as a no-break space
  if (from < 0) return false;
  const r = document.createRange();
  r.setStart(node, from); r.setEnd(node, at);
  sel.removeAllRanges(); sel.addRange(r);
  document.execCommand('insertText', false, put);
  return true;
}
