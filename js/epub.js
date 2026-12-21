// EPUB 3 export for Compile: the book as an e-book for Apple Books, Google Play Books, Kindle (Send to
// Kindle takes EPUB), Kobo and Calibre. A cover (the book's cover picture), a title page, a contents
// page and one file per chapter. Built here with a small zip writer (files stored, no compression).
import { getBlob } from './db.js';
import { esc, uid } from './util.js';
import { chapterHtml } from './editor.js';

/* ---------------- zip (stored) ---------------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const size = central.reduce((a, x) => a + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/epub+zip' });
}

/* ---------------- the book ---------------- */
/** HTML from the editor as well-formed XHTML (closed tags, escaped text). */
function xhtml(html) {
  const div = document.implementation.createHTMLDocument('').createElement('div');
  div.innerHTML = html;
  div.querySelectorAll('[class]').forEach((n) => { if (!/^fs-/.test(n.className)) n.removeAttribute('class'); });
  return [...div.childNodes].map((n) => new XMLSerializer().serializeToString(n)).join('\n')
    .replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '').replace(/&nbsp;/g, '&#160;');
}
const page = (title, body, lang, cls = '') => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body${cls ? ` class="${cls}"` : ''}>
${body}
</body></html>`;
const x = esc;

async function toJpeg(blob) {
  const img = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', 0.9));
}

export async function compileEpub(b, pg, o) {
  const chs = b.chapters.filter((c) => !o.skip.includes(c.id));
  const sample = chs.map((c) => c.text || '').join(' ').slice(0, 6000);
  const arabic = (sample.match(/[\u0600-\u06ff]/g) || []).length, latin = (sample.match(/[a-z]/gi) || []).length;
  const lang = arabic > latin ? 'ar' : 'en';
  const title = b.title || 'Untitled', author = (b.author || '').trim();
  const id = b.epubId && /^[0-9a-f-]{36}$/.test(b.epubId) ? `urn:uuid:${b.epubId}` : `nook-${b.epubId || uid()}`;
  const fonts = { serif: 'Georgia, serif', times: '"Times New Roman", Times, serif', sans: 'Helvetica, Arial, sans-serif' };
  const css = `body { font-family: ${fonts[o.font] || fonts.serif}; line-height: ${{ tight: 1.35, normal: 1.55, loose: 1.9 }[pg.lh] || 1.55}; margin: 0 5%; }
p, div { margin: 0 0 ${pg.para === 'indent' ? '0' : '0.8em'}; ${pg.align !== 'left' ? `text-align: ${pg.align};` : ''} ${pg.para === 'indent' ? 'text-indent: 1.5em;' : ''} }
h1.ch-title { text-align: center; font-weight: normal; font-size: 1.5em; margin: 2.5em 0 1.6em; page-break-before: always; }
h2 { font-size: 1.25em; font-weight: normal; } h3 { font-size: 1.1em; }
h1 + p, h1 + div, h2 + p, h3 + p, blockquote + p, hr + p { text-indent: 0; }
blockquote { margin: 0 1.5em 0.8em; font-style: italic; }
hr { border: 0; text-align: center; margin: 1.2em 0; } hr:after { content: "* * *"; }
.fs-s { font-size: 0.82em; } .fs-l { font-size: 1.25em; } .fs-xl { font-size: 1.55em; } .fs-xxl { font-size: 2em; }
[dir="rtl"] { text-align: right; }
.title-page { text-align: center; margin-top: 30%; } .title-page h1 { font-weight: normal; font-size: 2em; margin: 0 0 0.4em; }
.title-page p { text-align: center; text-indent: 0; } .title-page .tagline { font-style: italic; margin-bottom: 2.5em; } .title-page .author { font-size: 1.2em; }
nav ol { list-style: none; padding: 0; } nav li { margin: 0.4em 0; }
body.cover { margin: 0; text-align: center; } .cover img { max-width: 100%; max-height: 100vh; }`;

  let cover = null;
  try {
    let blob = b.hasCover ? await getBlob(`cover:${b.id}`) : null;
    if (blob && !/^image\/(jpeg|png)$/.test(blob.type)) blob = await toJpeg(blob); // the formats every reader shows
    if (blob) cover = { name: blob.type === 'image/png' ? 'cover.png' : 'cover.jpg', type: blob.type, data: new Uint8Array(await blob.arrayBuffer()) };
  } catch { /* no cover */ }

  const items = [], spine = [], files = [];
  const add = (name, data, type, props = '', inSpine = true) => {
    const iid = name.replace(/\W/g, '_');
    files.push({ name: `OEBPS/${name}`, data });
    items.push(`<item id="${iid}" href="${name}" media-type="${type}"${props ? ` properties="${props}"` : ''}/>`);
    if (inSpine) spine.push(`<itemref idref="${iid}"/>`);
    return iid;
  };
  const XH = 'application/xhtml+xml';
  add('style.css', css, 'text/css', '', false);
  if (cover) {
    add(cover.name, cover.data, cover.type, 'cover-image', false);
    add('cover.xhtml', page(title, `<div class="cover"><img src="${cover.name}" alt="${x(title)}"/></div>`, lang, 'cover'), XH);
  }
  if (o.titlePage) add('title.xhtml', page(title, `<div class="title-page"><h1>${x(title)}</h1>${b.tagline ? `<p class="tagline">${x(b.tagline)}</p>` : ''}${author ? `<p class="author">${x(author)}</p>` : ''}</div>`, lang), XH);
  const chName = (i) => `chapter-${String(i + 1).padStart(3, '0')}.xhtml`;
  const chTitle = (c, i) => c.title || `Chapter ${i + 1}`;
  const navList = chs.map((c, i) => `<li><a href="${chName(i)}">${x(chTitle(c, i))}</a></li>`).join('\n');
  add('nav.xhtml', page('Contents', `<nav epub:type="toc" id="toc"><h1 class="ch-title">Contents</h1><ol>\n${navList}\n</ol></nav>`, lang), XH, 'nav', o.toc && chs.length > 1);
  chs.forEach((c, i) => add(chName(i), page(chTitle(c, i), `${o.chTitles ? `<h1 class="ch-title">${x(chTitle(c, i))}</h1>` : ''}\n${xhtml(chapterHtml(c))}`, lang), XH));
  // old readers (EPUB 2) use toc.ncx
  const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head>
<docTitle><text>${x(title)}</text></docTitle><navMap>
${chs.map((c, i) => `<navPoint id="np${i + 1}" playOrder="${i + 1}"><navLabel><text>${x(chTitle(c, i))}</text></navLabel><content src="${chName(i)}"/></navPoint>`).join('\n')}
</navMap></ncx>`;
  add('toc.ncx', ncx, 'application/x-dtbncx+xml', '', false);
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${id}</dc:identifier>
<dc:title>${x(title)}</dc:title>
<dc:language>${lang}</dc:language>
${author ? `<dc:creator>${x(author)}</dc:creator>` : ''}
${b.synopsis ? `<dc:description>${x(b.synopsis)}</dc:description>` : ''}
${b.genre ? `<dc:subject>${x(b.genre)}</dc:subject>` : ''}
<meta property="dcterms:modified">${modified}</meta>
${cover ? `<meta name="cover" content="${cover.name.replace(/\W/g, '_')}"/>` : ''}
</metadata>
<manifest>
${items.join('\n')}
</manifest>
<spine toc="toc_ncx"${lang === 'ar' ? ' page-progression-direction="rtl"' : ''}>
${spine.join('\n')}
</spine>
</package>`;
  return zip([
    { name: 'mimetype', data: 'application/epub+zip' },
    { name: 'META-INF/container.xml', data: `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>` },
    { name: 'OEBPS/content.opf', data: opf },
    ...files,
  ]);
}
