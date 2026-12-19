// v25 (SPEC v25): nota flottante. Una finestra sopra qualunque pagina, con Penna (stesso motore degli Appunti) e Testo (tastiera);
// si sposta, si ridimensiona, si riduce a bollicina e si salva da sola in Appunti → Da sistemare. Sul telefono è un foglio dal basso.
// Il testo diventa una casella di testo normale dell'appunto, sotto l'ultimo tratto. Non apre mai appunti vecchi: ogni nota è nuova.
/* global $, $$, esc, LS, creaEditor, apPaginaNuova, apLeggi, apScrivi, apSalvaRiga, apTitoloAuto, apInfoPagina, apEspansa, apSalvata, AP_FISSE, AP, nuovoId, toast, apMem, apAggiornaTutto, percorso, aggiornaStato, apContaSporche */
'use strict';

const NOTA = (() => {
  let st = null;          // nota aperta: { id, ed, creato, testo, vuota, coda (scritture in fila) }
  let win = null, bolla = null;
  const telefono = () => innerWidth <= 760 || innerHeight < 500;
  const posizione = () => Object.assign({ x: innerWidth - 480, y: 90, w: 440, h: 420, bx: innerWidth - 80, by: innerHeight - 150 }, LS.get('notaPos', {}));
  let pos = null;
  const tra = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));

  function costruisci() {
    win = document.createElement('div');
    win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Nota');
    win.innerHTML = `<div class="nota-barra"><span class="grip" aria-hidden="true">⠿⠿</span><b>Nota</b>
        <span class="seg"><button type="button" data-nt="penna">✎ Penna</button><button type="button" data-nt="testo">T Testo</button></span><span class="sp"></span>
        <button type="button" data-n="alto" class="nota-alto" title="Più alta o più bassa">⇕</button>
        <button type="button" data-n="riduci" title="Riduci a bollicina">–</button><button type="button" data-n="chiudi" title="Chiudi (resta salvata)">✕</button></div>
      <div class="nota-corpo"><div class="ap-editor ap-editor-rapido"></div><textarea placeholder="Scrivi qui…" aria-label="Testo della nota"></textarea></div>
      <div class="nota-piede"><span class="nota-stato"></span><span class="sp"></span><button type="button" data-n="nuova">＋ Nuova</button></div>
      <div class="nota-angolo" title="Ridimensiona"></div>`;
    bolla = document.createElement('button');
    bolla.type = 'button'; bolla.className = 'bolla'; bolla.title = 'Tocca per riaprire, trascina per spostare'; bolla.textContent = '✎'; bolla.hidden = true;
    document.body.append(win, bolla);
    $$('[data-nt]', win).forEach(b => { b.onclick = () => modo(b.dataset.nt); });
    $('[data-n="alto"]', win).onclick = () => { win.classList.toggle('alto'); rimisura(); };
    $('[data-n="riduci"]', win).onclick = riduci;
    $('[data-n="chiudi"]', win).onclick = chiudi;
    $('[data-n="nuova"]', win).onclick = () => { chiudi(); apri(); };
    $('textarea', win).oninput = e => { st.testo = e.target.value; clearTimeout(st.t); st.t = setTimeout(salva, 900); };
    trascina($('.nota-barra', win), (o, dx, dy) => { pos.x = o.x + dx; pos.y = o.y + dy; }, e => telefono() || e.target.closest('button'));
    trascina($('.nota-angolo', win), (o, dx, dy) => { pos.w = o.w + dx; pos.h = o.h + dy; }, telefono, rimisura);
    let mossa = 0;
    trascina(bolla, (o, dx, dy) => { mossa = Math.max(mossa, Math.abs(dx) + Math.abs(dy)); pos.bx = o.bx + dx; pos.by = o.by + dy; }, () => { mossa = 0; return false; });
    bolla.onclick = () => { if (mossa < 6) mostra(); mossa = 0; };
  }
  /** Zoom della pagina sul telefono (html.tel-scala): le coordinate del dito vanno divise per lo zoom. */
  const zoom = () => Number(getComputedStyle(document.documentElement).zoom) || 1;
  function trascina(el, muovi, no, fine) {
    let d = null;
    el.addEventListener('pointerdown', e => {
      if (e.button > 0 || (no && no(e))) return;
      d = { x: e.clientX, y: e.clientY, o: Object.assign({}, pos) };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => { if (!d) return; const z = zoom(); muovi(d.o, (e.clientX - d.x) / z, (e.clientY - d.y) / z); piazza(); });
    const basta = () => { if (!d) return; d = null; LS.set('notaPos', pos); if (fine) fine(); };
    el.addEventListener('pointerup', basta); el.addEventListener('pointercancel', basta);
  }
  function piazza() {
    if (!win) return;
    const z = zoom(), W = innerWidth / z, H = innerHeight / z;
    pos.w = tra(pos.w, 300, W - 8); pos.h = tra(pos.h, 220, H - 8);
    pos.x = tra(pos.x, 0, W - pos.w); pos.y = tra(pos.y, 0, H - 60);
    pos.bx = tra(pos.bx, 4, W - 58); pos.by = tra(pos.by, 4, H - 58);
    win.classList.toggle('foglio', telefono());
    $('.nota-alto', win).hidden = !telefono();
    $('.grip', win).hidden = telefono();
    Object.assign(win.style, { left: pos.x + 'px', top: pos.y + 'px', width: pos.w + 'px', height: pos.h + 'px' });
    Object.assign(bolla.style, { left: pos.bx + 'px', top: pos.by + 'px' });
  }
  const rimisura = () => window.dispatchEvent(new Event('resize'));   // l'editor ricalcola la tela
  function stato(t) { if (win) $('.nota-stato', win).textContent = t; }
  function modo(m) {
    st.modo = m;
    LS.set('notaModo', m);
    win.className = 'nota ' + m + (telefono() ? ' foglio' : '') + (win.classList.contains('alto') ? ' alto' : '');
    $$('[data-nt]', win).forEach(b => b.classList.toggle('attiva', b.dataset.nt === m));
    if (m === 'testo') $('textarea', win).focus(); else rimisura();
  }

  function apri() {
    if (!win) costruisci();
    if (st) { mostra(); return; }
    pos = posizione();
    const id = nuovoId();
    st = { id, creato: new Date(), testo: '', vuota: true, coda: Promise.resolve(), t: 0 };
    $('textarea', win).value = '';
    win.hidden = false; bolla.hidden = true;
    piazza();
    const salvato = LS.get('notaModo', telefono() ? 'testo' : 'penna');
    win.className = 'nota penna' + (telefono() ? ' foglio' : '');   // l'editor si misura da visibile
    st.ed = creaEditor($('.ap-editor', win), apPaginaNuova(id, 'righe'), { rapido: true, salvataggio: salva });
    modo(salvato);
    stato('va in «Da sistemare»');
  }
  function mostra() { win.hidden = false; bolla.hidden = true; piazza(); rimisura(); }
  function riduci() { salvaOra(); win.hidden = true; bolla.hidden = false; piazza(); }

  /** Pagina completa: i tratti dell'editor + il testo come casella normale, sotto l'ultimo tratto. */
  function pagina(s) {
    const p = apEspansa(s.ed.esporta().salvata);
    if (s.testo.trim()) {
      let y = 24;
      p.el.forEach(e => { if (e.p) for (let i = 1; i < e.p.length; i += 2) y = Math.max(y, e.p[i] + 40); });
      p.el.push({ t: 'testo', id: 'nota-testo', x: 24, y: Math.round(y), w: 620, fs: 18, c: p.sfondo && p.sfondo.colore === 'chiaro' ? '#1a2440' : '#e8eaed', html: s.testo.split('\n').map(r => `<div>${esc(r) || '<br>'}</div>`).join('') });
    }
    p.modificato = new Date().toISOString();
    return p;
  }
  function salva() {
    const s = st;
    if (!s || !s.ed) return Promise.resolve();
    clearTimeout(s.t); s.t = 0;
    const p = pagina(s);
    if (s.vuota && !p.el.length) return s.coda;   // niente appunti vuoti
    const nuova = s.vuota;
    s.vuota = false;
    const info = apInfoPagina(p);
    s.coda = s.coda.then(() => apLeggi(s.id)).then(rec => apScrivi({ id: s.id, pagina: apSalvata(p), base: (rec && rec.base) || '', sporca: true, intera: true })).then(() => {
      apSalvaRiga(s.id, Object.assign({ 'Testo': info.testo, 'Da spuntare': info.daSpuntare }, nuova
        ? { 'Titolo': (s.testo.trim().split('\n')[0] || '').slice(0, 60) || apTitoloAuto(s.creato), 'Sezione': AP_FISSE.daSistemare, 'Sottosezione': '', 'Creato il': s.creato.toISOString() } : {}));
      apMem.mini[s.id] = null;
      apContaSporche().then(aggiornaStato);
      if (st === s) stato('Salvata in «Da sistemare» · ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }));
    }).catch(e => { if (st === s) stato('Non salvata: ' + (e.message || e)); });
    return s.coda;
  }
  function salvaOra() {
    if (!st) return Promise.resolve();
    st.ed.salvaSubito();
    return st.t ? salva() : st.coda;
  }
  /** Chiude la nota (già salvata). Ritorna quando è scritta. */
  function chiudi() {
    if (!st) return Promise.resolve();
    const s = st, fine = salvaOra();
    s.ed.distruggi();
    st = null;
    win.hidden = true; bolla.hidden = true;
    if (document.activeElement && win.contains(document.activeElement)) document.activeElement.blur();
    return fine.then(() => { if (!s.vuota) { toast('Nota in Appunti → Da sistemare'); if (percorso().nome === 'appunti' && !AP.aperto) apAggiornaTutto(); } });
  }
  window.addEventListener('resize', () => { if (st) piazza(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) salvaOra(); });
  return { apri, chiudi, salvaOra, get id() { return st && st.id; }, get aperta() { return !!st; } };
})();
