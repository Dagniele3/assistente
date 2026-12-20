// v26 (SPEC v26, 5.16): Lettore PDF con pdf.js 4.10.38 legacy (pdfjs/, caricata solo al primo PDF). Si apre sopra la pagina: ‹ o Indietro
// tornano dove si era. I documenti arrivano dallo script a pezzi da 3 MB (azione documentoPezzo); niente copia sul dispositivo: il file
// resta in memoria finché il Lettore è aperto. Anche foto (con lo zoom) e file del dispositivo, che si leggono e non si caricano.
/* global $, $$, esc, api, righe, normalizza, toast, script26, tessera, docTrovati, docCollegaElenco, documenti, stDoc, docAvviso, docModulo, docCollegaModulo, tablet */
'use strict';

const LETTORE = (() => {
  const AREA_MAX = 6e6;   // punti disegnati al massimo per pagina (memoria del tablet)
  let L = null;           // lettore aperto: { el, corpo, box, pagine: [{ n, w, h, el, canvas, lavoro, vista }], scala, larga, doc, drive, chiuso… }
  let libreria = null, dopoZoom = 0;

  function pdfjs() {
    if (!libreria) {
      libreria = import('./pdfjs/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', document.baseURI).href; return m; })
        .catch(() => { libreria = null; throw new TypeError('libreria non scaricata'); });
    }
    return libreria;
  }

  // ── apertura e chiusura ──

  function apri(titolo, drive) {
    if (L) smonta();
    const el = document.createElement('div');
    el.className = 'lettore';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Lettore: ' + titolo);
    el.innerHTML = `<div class="let-barra"><button type="button" data-l="chiudi" title="Indietro" aria-label="Indietro">‹</button><b class="let-tit">${esc(titolo)}</b>
        <span class="let-com" hidden><label class="let-pag-n solo-pdf"><input type="text" inputmode="numeric" data-l="pagina" aria-label="Vai alla pagina" value="1"> di <span data-l="totale">…</span></label>
        <button type="button" data-l="meno" title="Rimpicciolisci" aria-label="Rimpicciolisci">－</button><button type="button" data-l="larga" title="Larghezza della pagina" aria-label="Larghezza della pagina">↔</button><button type="button" data-l="piu" title="Ingrandisci" aria-label="Ingrandisci">＋</button>
        <button type="button" class="solo-pdf" data-l="cerca" title="Cerca nel testo" aria-label="Cerca nel testo">⌕</button></span>
        ${drive ? `<a class="bottone let-drive" href="${esc(drive)}" target="_blank" rel="noopener">Apri in Drive</a>` : ''}</div>
      <form class="let-cerca" hidden><input type="search" placeholder="Cerca nel testo…" aria-label="Cerca nel testo"><span class="sub" data-l="esito" role="status"></span><button type="button" data-l="prec" title="Precedente" aria-label="Precedente">‹</button><button type="button" data-l="succ" title="Successivo" aria-label="Successivo">›</button><button type="button" data-l="fine" title="Chiudi la ricerca" aria-label="Chiudi la ricerca">✕</button></form>
      <div class="let-corpo" tabindex="0"><div class="let-pagine"></div></div>`;
    document.body.appendChild(el);
    document.body.classList.add('lettore-aperto');
    L = { el, corpo: $('.let-corpo', el), box: $('.let-pagine', el), pagine: [], scala: 1, larga: true, drive, trovati: [], qui: -1, testi: [], giroCerca: 0 };
    if (!(history.state && history.state.lettore)) history.pushState({ lettore: 1 }, '', location.href);
    const b = k => $('[data-l="' + k + '"]', el);
    b('chiudi').onclick = chiudi;
    b('meno').onclick = () => zoom(L.scala / 1.25);
    b('piu').onclick = () => zoom(L.scala * 1.25);
    b('larga').onclick = () => { L.larga = true; zoom(scalaLarga(), true); };
    b('pagina').onchange = e => vaiPagina(Number(e.target.value));
    b('pagina').onblur = paginaOra;
    b('pagina').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
    b('pagina').onfocus = e => e.target.select();
    b('cerca').onclick = () => apriCerca($('.let-cerca', el).hidden);
    b('fine').onclick = () => apriCerca(false);
    b('prec').onclick = () => vaiTrovato(-1);
    b('succ').onclick = () => { const t = $('.let-cerca input', el).value; if (L.cercato === t) vaiTrovato(1); else cerca(t); };
    $('.let-cerca', el).onsubmit = e => { e.preventDefault(); b('succ').onclick(); };
    L.corpo.addEventListener('scroll', paginaOra, { passive: true });
    gesti();
    L.corpo.focus({ preventScroll: true });
    return L;
  }

  function chiudi() { if (history.state && history.state.lettore) history.back(); else smonta(); }
  function smonta() {
    const l = L;
    if (!l) return;
    L = null;
    l.chiuso = true;
    if (l.oss) l.oss.disconnect();
    if (l.ro) l.ro.disconnect();
    if (l.url) URL.revokeObjectURL(l.url);
    l.pagine.forEach(libera);
    if (l.compito) l.compito.destroy().catch(() => {});
    l.el.remove();
    document.body.classList.remove('lettore-aperto');
  }
  window.addEventListener('popstate', () => { if (L && !(history.state && history.state.lettore)) smonta(); });
  window.addEventListener('hashchange', smonta);   // es. un tocco sul tablet che apre un'altra sezione
  window.addEventListener('keydown', e => {
    if (!L) return;
    if (e.key === 'Escape') { e.preventDefault(); if ($('.let-cerca', L.el).hidden) chiudi(); else apriCerca(false); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && L.doc) { e.preventDefault(); apriCerca(true); }
  });
  // ricaricando la pagina col Lettore aperto resta il suo passo nella cronologia, senza Lettore: si azzera
  if (history.state && history.state.lettore) history.replaceState(null, '', location.href);

  function avviso(html, bottoni) {
    $$('.let-avviso', L.el).forEach(x => x.remove());
    const d = document.createElement('div');
    d.className = 'let-avviso';
    d.innerHTML = `<div class="t">${html}${bottoni ? `<div class="riga-str" style="margin:12px 0 0;justify-content:center">${bottoni}</div>` : ''}</div>`;
    L.corpo.appendChild(d);
    return d;
  }
  function errore(testo, riprova) {
    const d = avviso(`<p style="margin:0">${testo}</p>`, (riprova ? '<button type="button" class="primario" data-riprova>Riprova</button>' : '')
      + (L.drive ? `<a class="bottone" href="${esc(L.drive)}" target="_blank" rel="noopener">Apri in Drive</a>` : ''));
    if (riprova) $('[data-riprova]', d).onclick = riprova;
  }
  const senzaRete = e => e instanceof TypeError || !navigator.onLine;
  const mega = b => (b / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

  /** Documento dell'archivio (ID della riga). */
  function apriDocumento(id) {
    const r = righe('Documenti').find(x => x.ID === id);
    if (!r) return;
    const file = String(r['ID file Drive'] || '').trim();
    if (!file) { toast('Manca il file di questo documento'); return; }
    const l = apri(String(r.Titolo), 'https://drive.google.com/file/d/' + encodeURIComponent(file) + '/view');
    if (!script26()) { errore('Per aprirlo qui serve lo script del foglio versione 26.'); return; }
    const scarica = async () => {
      const d = avviso('<p style="margin:0 0 8px">Apro il documento…</p><div class="barra-mutuo sottile"><span style="width:3%"></span></div><p class="sub" data-quanto style="margin:8px 0 0"></p>', '<button type="button" data-annulla>Annulla</button>');
      $('[data-annulla]', d).onclick = chiudi;
      let byte = null, da = 0, tipo = '';
      try {
        do {
          const p = await api('documentoPezzo', { id, da });
          if (l.chiuso) return;
          const s = atob(p.dati);
          if (!byte) { byte = new Uint8Array(p.totale); tipo = p.tipo; }
          if (!s.length || p.totale !== byte.length || p.da !== da) throw new Error('il file è cambiato durante la lettura');
          for (let i = 0; i < s.length; i++) byte[da + i] = s.charCodeAt(i);
          da += s.length;
          $('.barra-mutuo span', d).style.width = da / byte.length * 100 + '%';
          $('[data-quanto]', d).textContent = mega(da) + ' di ' + mega(byte.length) + ' MB';
        } while (da < byte.length);
      } catch (e) {
        if (!l.chiuso) errore(senzaRete(e) ? 'Senza rete il documento non si apre: sul dispositivo non ne resta una copia.' : 'Non riesco ad aprirlo: ' + esc(e.message || e) + '.', scarica);
        return;
      }
      mostra(l, byte, tipo);
    };
    scarica();
  }

  /** File del dispositivo: si legge e basta, non si carica. */
  async function apriFile(f) {
    if (!f) return;
    if (!/\.(pdf|jpe?g|png|heic|webp)$/i.test(f.name) && !/^image\/|pdf$/i.test(f.type)) { toast('Serve un PDF o una foto'); return; }
    const l = apri(f.name, '');
    avviso('<p style="margin:0">Apro il file…</p>');
    let b;
    try { b = new Uint8Array(await f.arrayBuffer()); } catch (e) { if (!l.chiuso) errore('Non riesco a leggere il file.'); return; }
    if (!l.chiuso) mostra(l, b, f.type);
  }

  // ── pagine ──

  async function mostra(l, byte, tipo) {
    const pdf = /pdf/i.test(tipo) || String.fromCharCode(...byte.slice(0, 1024)).indexOf('%PDF') >= 0;
    try { if (pdf) await mostraPdf(l, byte); else await mostraFoto(l, byte, tipo); } catch (e) {
      if (l.chiuso) return;
      console.warn('Lettore:', e);
      errore(e instanceof TypeError && /libreria/.test(e.message) ? 'Non riesco a scaricare il lettore: controlla la rete e riapri il documento.' : e && e.name === 'PasswordException' ? 'Questo PDF è protetto da una password: qui non si apre.'
        : pdf ? 'Questo file non si apre: è rovinato o troppo pesante per questo dispositivo.' : 'Questa foto non si vede nel browser (succede con le HEIC).');
      return;
    }
    if (l.chiuso) return;
    $$('.let-avviso', l.el).forEach(x => x.remove());
    $('.let-com', l.el).hidden = false;
    $$('.solo-pdf', l.el).forEach(x => { x.hidden = !l.doc; });
    $('[data-l="totale"]', l.el).textContent = l.pagine.length;
    l.rif = l.pagine[0].w;
    const larga = scalaLarga();
    l.scala = Math.min(larga, 1.6);   // sugli schermi larghi un foglio a tutta larghezza sarebbe enorme
    l.larga = l.scala === larga;
    l.pagine.forEach(p => misura(l, p));
    if (l.oss) l.pagine.forEach(p => l.oss.observe(p.el));   // da qui si disegna
    l.ro = new ResizeObserver(() => { if (l.larga && !l.chiuso && l.corpo.clientWidth) { const s = scalaLarga(); if (Math.abs(s - l.scala) > .002) zoom(s, true); } });
    l.ro.observe(l.corpo);
  }

  function nuovaPagina(l, w, h, n) {
    const el = document.createElement('div');
    el.className = 'let-foglio';
    el.dataset.n = n;
    l.box.appendChild(el);
    l.pagine.push({ n, w, h, el });
  }

  async function mostraFoto(l, byte, tipo) {
    l.url = URL.createObjectURL(new Blob([byte], { type: tipo || 'image/jpeg' }));
    const img = new Image();
    img.alt = '';
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('foto non leggibile')); img.src = l.url; });
    if (l.chiuso) return;
    nuovaPagina(l, img.naturalWidth, img.naturalHeight, 0);
    l.pagine[0].el.appendChild(img);
  }

  async function mostraPdf(l, byte) {
    const lib = await pdfjs();
    if (l.chiuso) return;
    l.compito = lib.getDocument({ data: byte, isEvalSupported: false, standardFontDataUrl: new URL('pdfjs/standard_fonts/', document.baseURI).href });
    const doc = await l.compito.promise;
    const prima = (await doc.getPage(1)).getViewport({ scale: 1 });
    if (l.chiuso) return;
    l.doc = doc;
    for (let i = 0; i < doc.numPages; i++) nuovaPagina(l, prima.width, prima.height, i);   // le misure vere arrivano quando la pagina si avvicina
    l.oss = new IntersectionObserver(v => v.forEach(x => {
      const p = l.pagine[Number(x.target.dataset.n)];
      p.vista = x.isIntersecting;
      if (p.vista) disegnaPagina(l, p); else libera(p);
    }), { root: l.corpo, rootMargin: '100% 0px' });
  }

  /** Pagina lontana: via il disegno, resta il foglio bianco della sua misura. */
  function libera(p) {
    p.giro = (p.giro || 0) + 1;
    if (p.lavoro) { p.lavoro.cancel(); p.lavoro = null; }
    if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); p.canvas = null; }
    p.fatta = 0;
  }

  async function disegnaPagina(l, p) {
    const giro = p.giro = (p.giro || 0) + 1, vale = () => !l.chiuso && p.vista && p.giro === giro;
    if (p.lavoro) { p.lavoro.cancel(); p.lavoro = null; }
    try {
      const pag = await l.doc.getPage(p.n + 1);
      if (!vale()) return;
      const v1 = pag.getViewport({ scale: 1 });
      if (Math.abs(v1.width - p.w) > .5 || Math.abs(v1.height - p.h) > .5) { p.w = v1.width; p.h = v1.height; misura(l, p); }
      const s = Math.min(scalaDi(l, p) * (window.devicePixelRatio || 1), Math.sqrt(AREA_MAX / (p.w * p.h)));
      if (p.fatta && Math.abs(p.fatta / s - 1) < .02) return;
      const v = pag.getViewport({ scale: s }), c = document.createElement('canvas');
      c.width = Math.round(v.width);
      c.height = Math.round(v.height);
      const lavoro = p.lavoro = pag.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: v });
      await lavoro.promise;
      if (!vale()) { c.width = c.height = 0; return; }
      p.lavoro = null;
      if (p.canvas) { p.canvas.width = p.canvas.height = 0; p.canvas.remove(); }
      p.canvas = c;
      p.fatta = s;
      p.el.prepend(c);
    } catch (e) {
      if (vale() && !(e && e.name === 'RenderingCancelledException')) console.warn('Pagina ' + (p.n + 1) + ':', e);
    }
  }

  // ── zoom e posizione ──

  /** Scala di una pagina: quelle più larghe della prima (es. orizzontali) si stringono alla sua larghezza, così la colonna resta pari. */
  const scalaDi = (l, p) => l.scala * Math.min(1, l.rif / p.w);
  function misura(l, p) { const s = scalaDi(l, p); p.el.style.width = Math.round(p.w * s) + 'px'; p.el.style.height = Math.round(p.h * s) + 'px'; }
  function scalaLarga() {
    return Math.max(.02, Math.min((L.corpo.clientWidth - 16) / L.rif, L.doc ? 2.5 : 1));   // rif = larghezza della prima pagina
  }
  /** Indice della pagina al punto y (dall'alto della parte visibile). */
  function paginaAl(y) {
    const t = L.corpo.scrollTop + y;
    let a = 0, b = L.pagine.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (L.pagine[m].el.offsetTop <= t) a = m; else b = m - 1; }
    return a;
  }
  /** Cambia lo zoom tenendo fermo il punto (fx, fy) della parte visibile; il disegno nitido arriva un attimo dopo. */
  function zoom(s, larga, fx, fy) {
    const l = L;
    if (!l || !l.pagine.length) return;
    const c = l.corpo;
    s = Math.max(Math.min(.25, scalaLarga()), Math.min(6, s));
    if (!larga) l.larga = false;
    if (fx == null) { fx = c.clientWidth / 2; fy = larga ? 0 : c.clientHeight / 2; }
    const p = l.pagine[paginaAl(fy)].el;
    const rx = (c.scrollLeft + fx - p.offsetLeft) / Math.max(1, p.offsetWidth), ry = (c.scrollTop + fy - p.offsetTop) / Math.max(1, p.offsetHeight);
    l.scala = s;
    l.pagine.forEach(q => misura(l, q));
    c.scrollLeft = p.offsetLeft + rx * p.offsetWidth - fx;
    c.scrollTop = p.offsetTop + ry * p.offsetHeight - fy;
    clearTimeout(dopoZoom);
    if (l.doc) dopoZoom = setTimeout(() => { if (!l.chiuso) l.pagine.forEach(q => { if (q.vista) disegnaPagina(l, q); }); }, 180);
  }
  function vaiPagina(n) {
    if (!L || !L.pagine.length || !n) return;
    n = Math.max(1, Math.min(L.pagine.length, Math.round(n)));
    L.corpo.scrollTop = L.pagine[n - 1].el.offsetTop - 8;
  }
  function paginaOra() {
    if (!L || !L.doc || !L.pagine.length) return;
    const i = $('[data-l="pagina"]', L.el);
    if (document.activeElement !== i) i.value = paginaAl(L.corpo.clientHeight / 3) + 1;
  }
  function gesti() {
    const c = L.corpo;
    let d0 = 0, s0 = 1, raf = 0;
    const punti = e => {
      const r = c.getBoundingClientRect(), a = e.touches[0], b = e.touches[1];
      return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
    };
    c.addEventListener('touchstart', e => { if (e.touches.length === 2 && L) { d0 = punti(e).d; s0 = L.scala; } }, { passive: true });
    c.addEventListener('touchmove', e => {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();
      const p = punti(e);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => zoom(s0 * p.d / d0, false, p.x, p.y));
    }, { passive: false });
    c.addEventListener('touchend', e => { if (e.touches.length < 2) d0 = 0; }, { passive: true });
    c.addEventListener('wheel', e => {
      if (!e.ctrlKey || !L) return;
      e.preventDefault();
      const r = c.getBoundingClientRect();
      zoom(L.scala * Math.exp(-e.deltaY / 300), false, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  // ── ricerca nel testo ──

  function apriCerca(si) {
    if (si && !L.doc) return;
    const f = $('.let-cerca', L.el);
    f.hidden = !si;
    if (si) { $('input', f).focus(); $('input', f).select(); return; }
    L.giroCerca++;
    L.cercato = null;
    L.trovati = [];
    evidenzia();
    esito('');
  }
  const esito = t => { $('[data-l="esito"]', L.el).textContent = t; };
  const semplice = t => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /** Testo di una pagina senza maiuscole e accenti; per ogni lettera, da quale pezzo del PDF e da quale posto viene. */
  async function testoPagina(l, i) {
    const pag = await l.doc.getPage(i + 1), c = await pag.getTextContent(), v = pag.getViewport({ scale: 1 }), da = [];
    let t = '';
    const metti = (ch, k, j) => { if (ch === ' ' && (!t || t[t.length - 1] === ' ')) return; t += ch; da.push([k, j]); };
    c.items.forEach((x, k) => {
      for (let j = 0; j < x.str.length; j++) {
        const ch = x.str[j];
        if (ch === '\u00ad') continue;   // trattino invisibile
        for (const z of /\s/.test(ch) ? ' ' : semplice(ch)) metti(z, k, j);
      }
      if (x.hasEOL) metti(' ', k, x.str.length);
    });
    return { t, da, items: c.items, v };
  }
  const penna = document.createElement('canvas').getContext('2d');
  const misuraTesto = t => { penna.font = '100px Arial, sans-serif'; return penna.measureText(t).width; };
  /** Riquadri (in percento della pagina) delle lettere da a (compresa) a b (esclusa). */
  function riquadri(T, a, b) {
    const per = {};
    for (let i = a; i < b; i++) { const d = T.da[i]; (per[d[0]] = per[d[0]] || []).push(d[1]); }
    return Object.keys(per).map(k => {
      const x = T.items[k], m = x.transform, n = x.str.length || 1, j0 = Math.min(...per[k]), j1 = Math.min(n, Math.max(...per[k]) + 1);
      const alt = Math.hypot(m[2], m[3]) || x.height || 10, lu = Math.hypot(m[0], m[1]) || 1, ux = m[0] / lu, uy = m[1] / lu;   // direzione della riga
      const quanto = j => misuraTesto(x.str.slice(0, j)) / (misuraTesto(x.str) || 1) * x.width;   // dove cade la lettera j lungo la riga
      const P = (s, h) => T.v.convertToViewportPoint(m[4] + ux * s - uy * h, m[5] + uy * s + ux * h);
      const a0 = quanto(j0), a1 = quanto(j1), q = [P(a0, -alt * .2), P(a1, -alt * .2), P(a0, alt * .95), P(a1, alt * .95)];
      const X = q.map(p => p[0]), Y = q.map(p => p[1]), x0 = Math.min(...X), y0 = Math.min(...Y);
      return { x: x0 / T.v.width * 100, y: y0 / T.v.height * 100, w: (Math.max(...X) - x0) / T.v.width * 100, h: (Math.max(...Y) - y0) / T.v.height * 100 };
    });
  }
  async function cerca(testo) {
    const l = L, giro = ++l.giroCerca, vale = () => !l.chiuso && l.giroCerca === giro, q = semplice(testo.trim()).replace(/\s+/g, ' ');
    l.cercato = testo;
    l.trovati = [];
    l.qui = -1;
    evidenzia();
    if (!q) { esito(''); return; }
    const N = l.pagine.length, partenza = paginaAl(l.corpo.clientHeight / 3);
    let lettere = 0;
    try {
      for (let i = 0; i < N; i++) {
        if (!l.testi[i]) {
          if (i % 5 === 0) esito('leggo ' + (i + 1) + ' di ' + N + '…');
          const T = await testoPagina(l, i);
          if (!vale()) return;
          l.testi[i] = T;
        }
        const T = l.testi[i];
        lettere += T.t.trim().length;
        for (let p = T.t.indexOf(q); p >= 0; p = T.t.indexOf(q, p + q.length)) l.trovati.push({ i, r: riquadri(T, p, p + q.length) });
      }
    } catch (e) {
      if (vale()) { console.warn('Ricerca:', e); l.cercato = null; l.trovati = []; esito('la ricerca non è riuscita'); }
      return;
    }
    if (!l.trovati.length) { esito(lettere ? 'non trovato' : 'questo PDF è una scansione: non c\'è testo da cercare'); return; }
    l.qui = Math.max(0, l.trovati.findIndex(x => x.i >= partenza)) - 1;
    evidenzia();
    vaiTrovato(1);
  }
  function evidenzia() {
    $$('.let-trovato', L.el).forEach(x => x.remove());
    L.trovati.forEach((x, k) => x.r.forEach(r => {
      const d = document.createElement('i');
      d.className = 'let-trovato';
      d.dataset.k = k;
      d.style.cssText = `left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%`;
      L.pagine[x.i].el.appendChild(d);
    }));
  }
  function vaiTrovato(passo) {
    const l = L, n = l.trovati.length;
    if (!n) return;
    l.qui = (l.qui + passo + n) % n;
    $$('.let-trovato', l.el).forEach(x => x.classList.toggle('qui', Number(x.dataset.k) === l.qui));
    esito((l.qui + 1) + ' di ' + n);
    const x = l.trovati[l.qui], p = l.pagine[x.i].el, r = x.r[0], c = l.corpo, y = p.offsetTop + r.y / 100 * p.offsetHeight, sx = p.offsetLeft + r.x / 100 * p.offsetWidth;
    if (y < c.scrollTop + 20 || y > c.scrollTop + c.clientHeight - 60) c.scrollTop = y - c.clientHeight / 3;
    if (sx < c.scrollLeft || sx > c.scrollLeft + c.clientWidth - 40) c.scrollLeft = sx - c.clientWidth / 3;
  }

  return { apriDocumento, apriFile, chiudi, aperto: () => !!L };
})();

/** Strumenti › Lettore PDF: un file del dispositivo, o uno qualsiasi dei documenti cercato per titolo. */
function vistaLettore(main) {
  main.innerHTML = `${docAvviso()}<div class="g">
    ${tessera('File del dispositivo', '<label class="carica-ref" id="let-scegli"><b>📄 Scegli un file</b> o trascinalo qui<br><span class="sub">PDF o foto · si legge e basta, non si carica</span><input type="file" hidden></label>', { a: 'strum' })}</div>
    ${stDoc.modulo && stDoc.modulo.id ? docModulo() : ''}
    <div class="riga-str doc-testa"><input type="search" id="doc-cerca" placeholder="Cerca tra tutti i documenti…" aria-label="Cerca tra tutti i documenti" value="${esc(stDoc.cerca.pdf)}"></div>
    <div id="doc-elenco"></div>`;
  const zona = $('#let-scegli', main), file = $('input', zona), box = $('#doc-elenco', main);
  if (!tablet) file.accept = '.pdf,image/*';   // come docScegli()
  file.onchange = () => { const f = file.files[0]; LETTORE.apriFile(f); file.value = ''; };
  zona.ondragover = e => { e.preventDefault(); zona.classList.add('sopra'); };
  zona.ondragleave = () => zona.classList.remove('sopra');
  zona.ondrop = e => { e.preventDefault(); zona.classList.remove('sopra'); LETTORE.apriFile(e.dataTransfer.files[0]); };
  const ridisegna = () => { const y = window.scrollY; vistaLettore(main); window.scrollTo(0, y); };
  const rielenca = () => {
    const t = stDoc.cerca.pdf;
    box.innerHTML = documenti().length ? docTrovati(null, t) : '<div class="t doc-vuoto sub">L\'archivio dei documenti è ancora vuoto.</div>';
    docCollegaElenco(box, ridisegna, rielenca);
  };
  rielenca();
  $('#doc-cerca', main).oninput = e => { stDoc.cerca.pdf = e.target.value; rielenca(); };
  if (stDoc.modulo && stDoc.modulo.id) docCollegaModulo(main, ridisegna);
}
