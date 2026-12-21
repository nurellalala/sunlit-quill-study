// Compile: the finished manuscript as one file. PDF (through the print window: "Save as PDF"),
// E-book (.epub, see js/epub.js), Word (.doc that Word, Google Docs and LibreOffice open), or plain text. A title page, a table of contents,
// chapter titles, each chapter on a new page, and the book's page style (alignment, spacing, indents).
// The choices are kept per book in b.compile; the author's name in b.author.
import { getState, update, byId } from './store.js';
import { esc, uid, download } from './util.js';
import { chapterHtml } from './editor.js';
import { modal, toast } from './ui.js';
import { compileEpub } from './epub.js';

const FONTS = {
  serif: ['Book serif', "Georgia, 'Times New Roman', serif"],
  times: ['Times New Roman', "'Times New Roman', Times, serif"],
  sans: ['Sans', "Arial, Helvetica, sans-serif"],
};
const SIZES = { s: 11, n: 12, l: 14 };
const LH = { tight: 1.3, normal: 1.6, loose: 2 };
const DEFAULTS = { fmt: 'pdf', titlePage: true, toc: true, chTitles: true, newPage: true, font: 'serif', paper: 'A4', skip: [] };

const plainTitle = (b) => b.title || 'Untitled';
const fileName = (b, ext) => `${plainTitle(b).replace(/[\\/:*?"<>|]+/g, '').trim() || 'manuscript'}.${ext}`;

/** The whole book as one HTML document, styled for paper (also what Word opens). */
export function compileHtml(b, page, o, { word = false } = {}) {
  const chs = b.chapters.filter((c) => !o.skip.includes(c.id));
  const fs = SIZES[page.size] || 12, lh = LH[page.lh] || 1.6;
  const brk = word ? '<br clear="all" style="page-break-before:always">' : '';
  const css = `
    @page { size: ${o.paper === 'Letter' ? 'letter' : 'A4'}; margin: 2.5cm 2.3cm; }
    body { font-family: ${FONTS[o.font]?.[1] || FONTS.serif[1]}; font-size: ${fs}pt; line-height: ${lh}; color: #000; margin: 0; }
    .title-page { text-align: center; padding-top: 30%; ${o.newPage ? 'page-break-after: always;' : ''} }
    .title-page h1 { font-size: ${fs * 2.4}pt; margin: 0 0 .3em; font-weight: normal; letter-spacing: .02em; }
    .title-page .tagline { font-style: italic; margin: 0 0 3em; }
    .title-page .author { font-size: ${fs * 1.3}pt; }
    .toc { page-break-after: always; }
    .toc h2, .chapter h2.ch-title { text-align: center; font-weight: normal; font-size: ${fs * 1.6}pt; margin: 0 0 1.6em; }
    .toc ol { list-style: none; padding: 0; } .toc li { margin: .35em 0; }
    .chapter { ${o.newPage ? 'page-break-before: always;' : 'margin-top: 3em;'} }
    .chapter:first-of-type { page-break-before: auto; }
    .chapter h2.ch-title { padding-top: ${o.newPage ? '18%' : '0'}; }
    p, div { margin: 0 0 ${page.para === 'indent' ? '0' : '.8em'}; text-align: ${page.align === 'justify' ? 'justify' : page.align}; }
    ${page.para === 'indent' && (page.align === 'left' || page.align === 'justify') ? `.body > p, .body > div { text-indent: 1.5em; } .body > :is(h2, h3, blockquote, hr) + :is(p, div), .body > :is(p, div):first-child { text-indent: 0; }` : ''}
    .body h2 { font-size: ${fs * 1.3}pt; font-weight: normal; } .body h3 { font-size: ${fs * 1.12}pt; }
    blockquote { margin: 0 2em .8em; font-style: italic; }
    hr { border: 0; text-align: center; margin: 1.2em 0; } hr::after { content: '* * *'; }
    .fs-s { font-size: ${fs * 0.82}pt; } .fs-l { font-size: ${fs * 1.25}pt; } .fs-xl { font-size: ${fs * 1.55}pt; } .fs-xxl { font-size: ${fs * 2}pt; }
    [dir=rtl] { text-align: right; }
    .title-page p, .toc li { text-align: center !important; text-indent: 0 !important; }`;
  const author = (b.author || '').trim();
  const title = o.titlePage ? `<section class="title-page"><h1>${esc(plainTitle(b))}</h1>${b.tagline ? `<p class="tagline">${esc(b.tagline)}</p>` : ''}${author ? `<p class="author">${esc(author)}</p>` : ''}</section>${word && o.newPage ? brk : ''}` : '';
  const toc = o.toc && chs.length > 1 ? `<section class="toc"><h2>Contents</h2><ol>${chs.map((c, i) => `<li>${esc(c.title || `Chapter ${i + 1}`)}</li>`).join('')}</ol></section>${word ? brk : ''}` : '';
  const body = chs.map((c, i) => `${word && o.newPage && i ? brk : ''}<section class="chapter">${o.chTitles ? `<h2 class="ch-title">${esc(c.title || `Chapter ${i + 1}`)}</h2>` : ''}<div class="body">${chapterHtml(c)}</div></section>`).join('\n');
  const head = word
    ? `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(plainTitle(b))}</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->`
    : `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(plainTitle(b))}</title>`;
  return `${head}<style>${css}</style></head><body>${title}${toc}${body}</body></html>`;
}

/** Plain text: titles in capitals, a blank line between paragraphs, *** between chapters. */
export function compileText(b, o) {
  const chs = b.chapters.filter((c) => !o.skip.includes(c.id));
  const parts = [];
  if (o.titlePage) parts.push([plainTitle(b).toUpperCase(), b.tagline, (b.author || '').trim() && `by ${b.author.trim()}`].filter(Boolean).join('\n\n'));
  if (o.toc && chs.length > 1) parts.push(['CONTENTS', ...chs.map((c, i) => c.title || `Chapter ${i + 1}`)].join('\n'));
  chs.forEach((c, i) => parts.push([o.chTitles && (c.title || `Chapter ${i + 1}`).toUpperCase(), (c.text || '').replace(/\u200b/g, '').replace(/\n+/g, '\n\n').trim()].filter(Boolean).join('\n\n')));
  return parts.join('\n\n\n* * *\n\n\n') + '\n';
}

/** Print the compiled book from a hidden frame (the print window offers "Save as PDF"). */
function printHtml(html) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  f.setAttribute('aria-hidden', 'true');
  document.body.appendChild(f);
  const d = f.contentDocument;
  d.open(); d.write(html); d.close();
  const go = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
  if (d.readyState === 'complete') setTimeout(go, 150); else f.onload = () => setTimeout(go, 150);
}

export function compileModal(bookId, page) {
  const b = byId('books', bookId);
  if (!b) return;
  const o = { ...DEFAULTS, ...(b.compile || {}) };
  o.skip = (o.skip || []).filter((id) => b.chapters.some((c) => c.id === id));
  const words = (c) => (c.text || '').trim().split(/\s+/).filter(Boolean).length;
  const opt = (name, label, hint = '') => `<label class="check-row"><input type="checkbox" name="${name}" ${o[name] ? 'checked' : ''}> ${label}${hint ? ` <small class="muted">${hint}</small>` : ''}</label>`;
  modal({
    title: 'Compile manuscript',
    subtitle: `${esc(plainTitle(b))}: every chapter as one file, ready to send or print`,
    wide: true,
    className: 'compile-modal',
    body: `<div class="cmp-grid">
      <div>
        <p class="cmp-h">Format</p>
        <div class="cmp-fmts">${[['pdf', 'PDF', 'Opens the print window: choose “Save as PDF”'], ['doc', 'Word (.doc)', 'Opens in Word, Google Docs, LibreOffice'], ['epub', 'E-book (.epub)', 'Apple Books, Google Play Books, Kindle, Kobo; your cover picture as its cover'], ['txt', 'Plain text (.txt)', 'Just the words']].map(([v, l, h]) => `<label class="cmp-fmt"><input type="radio" name="fmt" value="${v}" ${o.fmt === v ? 'checked' : ''}><span><strong>${l}</strong><small>${h}</small></span></label>`).join('')}</div>
        <p class="cmp-h">Include</p>
        ${opt('titlePage', 'Title page', 'title, tagline, author')}
        <label class="field cmp-author"><span>Author name</span><input class="input" name="author" value="${esc(b.author || '')}" placeholder="Your name or pen name"></label>
        ${opt('toc', 'Table of contents')}
        ${opt('chTitles', 'Chapter titles')}
        ${opt('newPage', 'Each chapter on a new page')}
        <div class="cmp-row"><label class="field"><span>Font</span><select class="input" name="font">${Object.entries(FONTS).map(([k, [l]]) => `<option value="${k}" ${o.font === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field"><span>Paper</span><select class="input" name="paper">${['A4', 'Letter'].map((v) => `<option ${o.paper === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <p class="muted small">Text size, alignment, line spacing and paragraph indents follow the book's <em>Page</em> style.</p>
      </div>
      <div>
        <p class="cmp-h">Chapters <button type="button" class="link-btn small" data-cmp="all">all</button> · <button type="button" class="link-btn small" data-cmp="none">none</button></p>
        <ol class="cmp-chapters">${b.chapters.map((c, i) => `<li><label class="check-row"><input type="checkbox" data-chid="${c.id}" ${o.skip.includes(c.id) ? '' : 'checked'}> <span>${esc(c.title || `Chapter ${i + 1}`)}</span> <small class="muted">${words(c).toLocaleString()}</small></label></li>`).join('')}</ol>
        <p class="cmp-total muted small"></p>
      </div></div>`,
    onOpen: (r) => {
      const total = () => {
        const on = [...r.querySelectorAll('[data-chid]')].filter((x) => x.checked).map((x) => x.dataset.chid);
        const w = b.chapters.filter((c) => on.includes(c.id)).reduce((a, c) => a + words(c), 0);
        r.querySelector('.cmp-total').textContent = `${on.length} of ${b.chapters.length} chapters · ${w.toLocaleString()} words`;
        r.querySelector('.cmp-author').classList.toggle('off', !r.querySelector('[name=titlePage]').checked);
        const fmt = r.querySelector('[name=fmt]:checked')?.value;
        r.querySelector('[name=paper]').closest('.field').classList.toggle('off', fmt === 'epub' || fmt === 'txt');
      };
      r.addEventListener('change', total);
      r.addEventListener('click', (e) => { const a = e.target.closest('[data-cmp]'); if (a) { r.querySelectorAll('[data-chid]').forEach((x) => { x.checked = a.dataset.cmp === 'all'; }); total(); } });
      total();
    },
    actions: [
      { label: 'Cancel', kind: 'ghost' },
      {
        label: 'Compile', kind: 'primary',
        onClick: async (r) => {
          const get = (n) => r.querySelector(`[name="${n}"]`);
          const next = {
            fmt: r.querySelector('[name=fmt]:checked')?.value || 'pdf',
            titlePage: get('titlePage').checked, toc: get('toc').checked, chTitles: get('chTitles').checked, newPage: get('newPage').checked,
            font: get('font').value, paper: get('paper').value,
            skip: [...r.querySelectorAll('[data-chid]')].filter((x) => !x.checked).map((x) => x.dataset.chid),
          };
          if (next.skip.length === b.chapters.length) { toast('Pick at least one chapter.', { kind: 'error' }); return false; }
          const author = get('author').value.trim();
          update((s) => { const bk = s.books.find((x) => x.id === b.id); if (bk) { bk.compile = next; bk.author = author; bk.epubId ||= crypto.randomUUID?.() || `${uid()}-${uid()}`; } }, { silent: true });
          const bk = byId('books', b.id);
          if (next.fmt === 'epub') {
            try { download(fileName(bk, 'epub'), await compileEpub(bk, page, next)); } catch (err) { toast(`The e-book couldn't be made: ${err.message}`, { kind: 'error' }); return; }
          } else if (next.fmt === 'txt') download(fileName(bk, 'txt'), new Blob([compileText(bk, next)], { type: 'text/plain;charset=utf-8' }));
          else if (next.fmt === 'doc') download(fileName(bk, 'doc'), new Blob(['\ufeff', compileHtml(bk, page, next, { word: true })], { type: 'application/msword' }));
          else printHtml(compileHtml(bk, page, next));
          if (next.fmt !== 'pdf') toast(`Saved ${fileName(bk, next.fmt)}.`, { kind: 'success', timeout: 3000 });
        },
      },
    ],
  });
}
