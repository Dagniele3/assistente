// v25 (SPEC v25): aspetto nuovo. Le 5 aree (Home, Soldi, Corpo, Vita, Strumenti), le loro voci e pillole, il tema chiaro/scuro,
// le spiegazioni dietro la ⓘ e la pagina "Impostazioni e stato". Caricato prima di app.js (usa le sue funzioni al momento della chiamata).
/* global $, $$, esc, LS, config, coda, dati, statoSync, tablet, sincronizza, disegna, percorso, toast, vistaHome, daClassificare, SCHEDE_FINANZE, SCHEDE_FINANZE_IMP, SCHEDE_INVEST, SCHEDE_ALL, NOTA, righe, apSporche, oggiK, dataBreve */
'use strict';

const ICONE_AREE = {
  home: '<path d="M3 11.5 12 4l9 7.5V20h-6v-6H9v6H3z"/>',
  soldi: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16 14.5h2"/>',
  corpo: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  vita: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4M8.5 14.5l2 2 4-4"/>',
  strum: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><circle cx="16.8" cy="16.8" r="3.3"/>',
};

/** Aree → voci → pagine [indirizzo, nome]. "reg" = regolazioni, dopo la ⚙. */
function areeWeb() {
  const corte = { 'inv-settori': 'Settori', 'inv-tesi': 'Tesi', 'inv-portafoglio': 'Portafoglio' };
  return [
    { k: 'home', nome: 'Home', voci: [{ nome: '', pag: [['', 'Home']] }] },
    { k: 'soldi', nome: 'Soldi', voci: [
      { nome: 'Finanze', pag: SCHEDE_FINANZE, reg: SCHEDE_FINANZE_IMP },
      { nome: 'Investimenti', pag: SCHEDE_INVEST.map(s => [s[0], corte[s[0]] || s[1]]) }] },
    { k: 'corpo', nome: 'Corpo', voci: [
      { nome: 'Salute', pag: [['salute', 'Corpo'], ['esami', 'Esami e visite'], ['sonno', 'Sonno e cuore']] },
      { nome: 'Allenamento', pag: SCHEDE_ALL },
      { nome: 'Cibo', pag: [['cibo', 'Oggi'], ['settimana', 'Settimana'], ['piano', 'Piani'], ['alimenti', 'Alimenti']], reg: [['obiettivi', 'Obiettivi']] },
      { nome: 'Peso', pag: [['peso', 'Pesata e andamento']] }] },   // v25.3: sezione sua, si raggiunge con un tocco
    { k: 'vita', nome: 'Vita', voci: [{ nome: '', pag: [['scadenze', 'Scadenze'], ['spesa', 'Liste'], ['appunti', 'Appunti'], ['documenti-vita', 'Documenti']] }] },   // v26: + Documenti
    { k: 'strum', nome: 'Strumenti', voci: [
      { nome: 'Meteo', pag: [['meteo', 'Previsioni'], ['vola', 'Volo'], ['fuori', 'Uscite']], reg: [['tranquillita', 'Tranquillità']] },
      { nome: 'Lettore PDF', pag: [['pdf', 'Documenti e file']] }] },   // v26
    { k: 'imp', nome: 'Impostazioni', fuoriBarra: true, voci: [{ nome: '', pag: [['impostazioni', 'Stato']] }] },   // v25.1: in fondo alla barra (telefono: ⚙ in alto)
  ];
}
/** Pagine senza pillola propria: accendono quella da cui si aprono. */
const PAGINA_DI = { controlli: 'settimana', dieta: 'cibo', uscita: 'fuori', anno: 'fuori', mutuo: 'bollette', dati: 'documenti' };
let ultimaPagina = null;   // area o area/voce → ultima pagina vista

/** Disegna barra delle aree, voci e pillole per la pagina aperta. */
function disegnaTesta(p) {
  if (!ultimaPagina) ultimaPagina = LS.get('ultimaPagina', {});
  const aree = areeWeb(), nome = PAGINA_DI[p.nome] || p.nome;
  let A = aree[0], V = A.voci[0];
  aree.forEach(a => a.voci.forEach(v => { if (v.pag.concat(v.reg || []).some(x => x[0] === nome)) { A = a; V = v; } }));
  document.documentElement.dataset.area = A.k;
  if (A.k !== 'home' && A.k !== 'imp' && (ultimaPagina[A.k] !== nome || ultimaPagina[A.k + '/' + V.nome] !== nome)) {
    ultimaPagina[A.k] = ultimaPagina[A.k + '/' + V.nome] = nome;
    LS.set('ultimaPagina', ultimaPagina);
  }
  let daFare = 0;
  try { daFare = daClassificare().length; } catch (e) { /* dati vecchi */ }
  const badge = daFare ? `<span class="badge">${daFare}</span>` : '';
  const configurata = !!(config.url && config.token);

  $('#nav').innerHTML = aree.filter(a => !a.fuoriBarra).map(a => {
    const dove = a.k === 'home' ? '' : a === A ? a.voci[0].pag[0][0] : a.voci.some(v => v.pag.concat(v.reg || []).some(x => x[0] === ultimaPagina[a.k])) ? ultimaPagina[a.k] : a.voci[0].pag[0][0];   // area già aperta: torna alla prima pagina
    return `<a href="#/${dove}" class="a-${a.k} ${a === A ? 'attiva' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICONE_AREE[a.k]}</svg>${a.nome}${a.k === 'strum' ? badge : ''}</a>`;
  }).join('') + `<button type="button" class="solo-rail nota-rail" id="rail-nota"><b>✎</b>Nota</button>
    <a href="#/impostazioni" class="solo-rail a-imp ${A.k === 'imp' ? 'attiva' : ''}" title="Impostazioni e stato"><b>⚙\uFE0E</b>Impostazioni</a>`;
  $('#rail-nota').onclick = () => NOTA.apri();
  $('#testa-imp').classList.toggle('attiva', A.k === 'imp');
  $('#testa-nota').onclick = () => NOTA.apri();

  const testa = $('#testa'), conVoci = A.voci.length > 1;
  testa.hidden = !configurata;
  $('#nav').hidden = !configurata;
  testa.classList.toggle('senza-voci', !conVoci);
  testa.classList.toggle('tre-voci', A.voci.length > 2);
  $('#area-t').textContent = A.nome;
  $('#voci').innerHTML = conVoci ? A.voci.map(v => `<a href="#/${v !== V && v.pag.concat(v.reg || []).some(x => x[0] === ultimaPagina[A.k + '/' + v.nome]) ? ultimaPagina[A.k + '/' + v.nome] : v.pag[0][0]}" class="${v === V ? 'attiva' : ''}">${v.nome}</a>`).join('') : '';
  const pill = (x, reg) => `<a href="#/${x[0]}" class="${reg ? 'reg' : ''} ${x[0] === nome ? 'attiva' : ''}">${esc(x[1])}${x[0] === 'fuori' ? badge : ''}</a>`;
  $('#pillole').innerHTML = conVoci || V.pag.length + (V.reg || []).length > 1 ? V.pag.map(x => pill(x)).join('') + (V.reg ? '<span class="ingr" aria-hidden="true">⚙</span>' + V.reg.map(x => pill(x, true)).join('') : '') : '';
  const on = $('#pillole .attiva'), box = $('#pillole');
  if (on) box.scrollLeft = Math.max(0, on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2);
  misuraTesta();
}

function misuraTesta() {
  const t = document.getElementById('testa');
  document.documentElement.style.setProperty('--testa-h', (t && !t.hidden ? t.offsetHeight : 0) + 'px');
  const r = document.getElementById('nav'), basso = r && !r.hidden && getComputedStyle(r).flexDirection !== 'column' && r.offsetHeight;
  if (basso) document.documentElement.style.setProperty('--basso-h', basso + 'px'); else document.documentElement.style.removeProperty('--basso-h');
}
if (window.ResizeObserver) new ResizeObserver(misuraTesta).observe(document.getElementById('testa'));
window.addEventListener('resize', () => setTimeout(misuraTesta, 60));

// ───────────────────────── Tema ─────────────────────────

function temaScuro() { return document.documentElement.dataset.tema === 'scuro'; }
function applicaTema(t) {
  document.documentElement.dataset.tema = t;
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = t === 'scuro' ? '#121519' : '#f4f5f7';
}
function cambiaTema(t) {
  t = t || (temaScuro() ? 'chiaro' : 'scuro');
  LS.set('tema', t);
  applicaTema(t);
  $$('[data-tema-scelto]').forEach(b => b.classList.toggle('attiva', b.dataset.temaScelto === t));
}
applicaTema(temaScuro() ? 'scuro' : 'chiaro');

// ───────────────────────── Spiegazioni dietro la ⓘ ─────────────────────────

/** Spiegazione pura: testo lungo, senza numeri, collegamenti o comandi. Avvisi e stati vuoti restano sempre in vista. */
function soloSpiegazione(p) {
  if (p.id || p.querySelector('a, button, input, select, strong, [id]') || p.closest('.guidata, .pannello-fatta, .vuoto, .avviso-box, .info, form, .ap-guscio')) return false;
  const t = p.textContent.trim();
  return t.length > 60 && !/\d/.test(t) && !/^(Nessun|Non |Niente|Serv|Manca|Per |Carico|Errore)/.test(t);
}
function metteInfo(main) {
  $$('.sotto-h2, p.piccolo', main).forEach(p => {
    if (p.dataset.vista) return;
    p.dataset.vista = '1';
    const sottoTitolo = p.classList.contains('sotto-h2') && !p.querySelector('a, button, input, select, [id]');
    if (!sottoTitolo && !soloSpiegazione(p)) return;
    if (sottoTitolo && /\d/.test(p.textContent)) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'i'; b.textContent = 'i'; b.title = 'Spiegazione'; b.setAttribute('aria-label', 'Spiegazione');
    const prima = p.previousElementSibling;
    if (prima && (/^H[23]$/.test(prima.tagName) || prima.classList.contains('etichetta')) && !prima.querySelector('.i')) prima.appendChild(b);
    else { const r = document.createElement('p'); r.className = 'i-riga'; r.appendChild(b); p.before(r); }
    p.classList.add('info');
    p.hidden = true;
  });
}
/** ⓘ delle pagine nuove: titolo con spiegazione subito dopo. */
const iInfo = testo => ({ b: '<button type="button" class="i" title="Spiegazione" aria-label="Spiegazione">i</button>', d: `<div class="info" hidden>${testo}</div>` });
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button.i');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  let x = b.parentElement.nextElementSibling;
  if (!x || !x.classList.contains('info')) return;
  x.hidden = !x.hidden;
  b.classList.toggle('aperto', !x.hidden);
}, true);
new MutationObserver(() => { const m = document.getElementById('vista'); if (!document.body.classList.contains('pagina-appunti')) metteInfo(m); })
  .observe(document.getElementById('vista'), { childList: true, subtree: true });

/** Tessera delle pagine nuove. o: a = area (colore), vai = indirizzo, dx = testo a destra, info = spiegazione dietro la ⓘ. */
function tessera(titolo, corpo, o) {
  o = o || {};
  const i = o.info ? iInfo(o.info) : null, tag = o.vai ? 'a' : 'section';
  return `<${tag} class="t ${o.a ? 'a-' + o.a : ''} ${o.cls || ''}" ${o.vai ? `href="${o.vai}"` : ''}>${titolo ? `<h3>${o.a ? '<i class="pt"></i>' : ''}${titolo}${i ? i.b : ''}${o.dx ? `<span class="sp"></span><span class="dx">${o.dx}</span>` : ''}</h3>` : ''}${i ? i.d : ''}${corpo}</${tag}>`;
}
const tesseraN = (titolo, numero, sotto, o) => tessera(titolo, `<div class="n ${o && o.m ? 'm' : ''}">${numero}</div><div class="sub">${sotto || ''}</div>`, o);

// ───────────────────────── Impostazioni e stato ─────────────────────────

/** Ultimo contatto dei dispositivi, ricavato dai dati che già arrivano (niente schede nuove nel foglio). */
function ultimiContatti() {
  const f = dati.fisico || {}, out = [];
  out.push(['Questo dispositivo', statoSync.ultimo]);
  out.push(['Orologio e telefono (Ponte)', f.aggiornato || null]);
  return out;
}
function quandoTesto(iso) {
  if (!iso) return 'mai';
  const d = new Date(iso);
  if (isNaN(d)) return esc(String(iso));
  const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? 'oggi ' + ora : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ' ' + ora;
}

function vistaStato(main) {
  const inCoda = coda.length + apSporche, st = statoSync.stato;
  const titolo = st === 'errore' ? '<span class="testo-rosso">● Errore</span>' : st === 'offline' ? '<span class="testo-giallo">● Senza rete</span>' : '<span class="testo-verde">● In linea</span>';
  const scuro = temaScuro();
  main.innerHTML = `<div class="g g2">
    ${tessera('Sincronizzazione', `<div class="n m">${titolo}</div>
      <div class="kv" style="margin:8px 0 12px"><span>Ultima sincronizzazione</span><b>${quandoTesto(statoSync.ultimo)}</b><span>Modifiche in coda</span><b>${inCoda}</b>
        <span>Ultimo errore</span><b class="${statoSync.errore ? 'testo-rosso' : ''}">${statoSync.errore ? esc(statoSync.errore) : 'nessuno'}</b><span>Script del foglio</span><b>versione ${esc(dati.versione || '—')}</b></div>
      <button type="button" class="primario" id="st-sync">↻ Sincronizza adesso</button>`, { a: 'strum' })}
    ${tessera('Collegamento al foglio', tablet ? `<p class="sub" style="margin:0 0 10px">Sul tablet indirizzo e token si gestiscono nell'app.</p><button type="button" id="st-app">Apri le impostazioni dell'app</button>`
      : `<form id="st-conf" style="display:flex;flex-direction:column;gap:9px"><label class="campo">Indirizzo dello script (finisce con /exec)<input name="url" type="url" value="${esc(config.url)}" required></label>
        <label class="campo">Token<input name="token" type="password" value="${esc(config.token)}" required autocomplete="off"></label><div><button type="submit">Salva e sincronizza</button></div></form>`,
      { a: 'strum', info: 'Il token si trova nel foglio, menu Assistente → Mostra token per le app.' })}</div>
    <div class="g g2">
    ${tessera('Dispositivi · ultimo contatto', `<ul class="el">${ultimiContatti().map(x => {
      const h = x[1] ? (Date.now() - new Date(x[1])) / 36e5 : Infinity;
      return `<li><i class="puntino" style="margin:0;background:var(--${h < 26 ? 'verde' : h === Infinity ? 'spento' : 'giallo'})"></i>${x[0]}<span class="sp"></span><span class="sub">${quandoTesto(x[1])}</span></li>`; }).join('')}</ul>`,
      { a: 'strum', info: 'Se un dispositivo non si fa vivo da più di un giorno, il pallino diventa giallo.' })}
    ${tessera('Aspetto', `<div class="riga-str" style="margin:4px 0"><span>Tema</span><span class="sp"></span><div class="seg"><button type="button" data-tema-scelto="chiaro" class="${scuro ? '' : 'attiva'}">☀ Chiaro</button><button type="button" data-tema-scelto="scuro" class="${scuro ? 'attiva' : ''}">☾ Scuro</button></div></div>`,
      { a: 'strum', info: 'La scelta vale solo su questo dispositivo.' })}</div>`;
  $('#st-sync', main).onclick = () => sincronizza().then(() => { if (percorso().nome === 'impostazioni') vistaStato(main); });
  $$('[data-tema-scelto]', main).forEach(b => { b.onclick = () => cambiaTema(b.dataset.temaScelto); });
  if (tablet) { $('#st-app', main).onclick = () => tablet.apriImpostazioni(); return; }
  $('#st-conf', main).onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    config = { url: String(fd.get('url')).trim(), token: String(fd.get('token')).trim() };
    LS.set('config', config);
    toast('Collegamento in corso…');
    await sincronizza();
    toast(statoSync.stato === 'ok' ? 'Collegato' : 'Non riesco a collegarmi: ' + statoSync.errore);
  };
}
