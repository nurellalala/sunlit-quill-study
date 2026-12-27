// A PDF viewer inside the app, for browsers that can't show PDFs in a page (Chrome on Android
// tablets and phones shows only an "Open" button there). Uses Mozilla's PDF.js (js/vendor/pdfjs,
// Apache 2.0), loaded only when needed. Pages are drawn as you scroll to them, sharp on any screen.
export const nativePdf = () => navigator.pdfViewerEnabled !== false && !/Android/i.test(navigator.userAgent);

let lib;
async function pdfjs() {
  if (!lib) {
    lib = import(/* @vite-ignore */ new URL('./vendor/pdfjs/pdf.min.mjs', import.meta.url).href).then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    });
  }
  return lib;
}

/** Fill `host` with the PDF's pages. Returns a function that frees it. */
export async function showPdf(host, blob) {
  host.innerHTML = '<div class="pv-bar"><button class="icon-btn sm" data-z="-" aria-label="Zoom out">−</button><span class="pv-zoom">Fit</span><button class="icon-btn sm" data-z="+" aria-label="Zoom in">+</button><span class="pv-page small muted"></span></div><div class="pv-pages" tabindex="0"><p class="pv-loading muted">Opening the PDF…</p></div>';
  const pagesEl = host.querySelector('.pv-pages');
  let doc, zoom = 1, io, closed = false;
  try {
    const m = await pdfjs();
    doc = await m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  } catch (e) {
    pagesEl.innerHTML = `<p class="pv-loading muted">This PDF couldn't be shown here (${e.message || e}). Use Download to open it in another app.</p>`;
    return () => {};
  }
  const first = await doc.getPage(1);
  const base = first.getViewport({ scale: 1 });
  const slots = [];
  const layout = () => {
    const w = Math.max(200, pagesEl.clientWidth - 16) * zoom;
    for (const s of slots) { s.el.style.width = `${w}px`; s.el.style.height = `${w * s.ratio}px`; s.drawn = 0; }
    host.querySelector('.pv-zoom').textContent = zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`;
    slots.forEach((s) => { if (s.visible) draw(s); });
  };
  async function draw(s) {
    const w = parseFloat(s.el.style.width);
    if (s.drawn === w || closed) return;
    s.drawn = w;
    const page = await doc.getPage(s.n);
    const vp1 = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vp = page.getViewport({ scale: (w / vp1.width) * dpr });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    s.task?.cancel?.();
    s.task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
    try { await s.task.promise; } catch { return; }
    if (s.drawn !== w || closed) return;
    s.el.replaceChildren(c);
  }
  pagesEl.innerHTML = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const el = document.createElement('div');
    el.className = 'pv-page-slot'; el.dataset.n = n;
    pagesEl.append(el);
    slots.push({ n, el, ratio: base.height / base.width, drawn: 0, visible: false });
  }
  // pages of other sizes get their own shape once read
  (async () => { for (const s of slots.slice(1)) { if (closed) return; const p = await doc.getPage(s.n); const v = p.getViewport({ scale: 1 }); const r = v.height / v.width; if (Math.abs(r - s.ratio) > 0.01) { s.ratio = r; s.el.style.height = `${parseFloat(s.el.style.width) * r}px`; } } })();
  const label = host.querySelector('.pv-page');
  io = new IntersectionObserver((ents) => {
    for (const e of ents) { const s = slots[+e.target.dataset.n - 1]; s.visible = e.isIntersecting; if (s.visible) draw(s); else if (Math.abs(+e.target.dataset.n - currentPage()) > 6) { s.el.replaceChildren(); s.drawn = 0; } }
    label.textContent = `Page ${currentPage()} of ${doc.numPages}`;
  }, { root: pagesEl, rootMargin: '600px 0px' });
  const currentPage = () => { const top = pagesEl.scrollTop + pagesEl.clientHeight / 3; let n = 1; for (const s of slots) { if (s.el.offsetTop - pagesEl.offsetTop <= top) n = s.n; else break; } return n; };
  pagesEl.addEventListener('scroll', () => { label.textContent = `Page ${currentPage()} of ${doc.numPages}`; }, { passive: true });
  layout();
  slots.forEach((s) => io.observe(s.el));
  host.querySelector('.pv-bar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-z]'); if (!b) return;
    const at = pagesEl.scrollTop / Math.max(1, pagesEl.scrollHeight);
    zoom = Math.min(4, Math.max(1, +(zoom + (b.dataset.z === '+' ? 0.25 : -0.25)).toFixed(2)));
    layout();
    pagesEl.scrollTop = at * pagesEl.scrollHeight;
  });
  const ro = new ResizeObserver(() => layout()); ro.observe(pagesEl);
  return () => { closed = true; io.disconnect(); ro.disconnect(); doc.destroy(); };
}
