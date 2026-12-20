// v26 (SPEC v26, 5.15): Documenti. Un solo archivio: il file sta una volta nella cartella "Documenti" del Drive, nel foglio c'è una
// riga per documento (scheda Documenti) e ogni area mostra la sua parte: Soldi › Documenti, Vita › Documenti (Casa e garage, Personali).
// Un tocco apre il file nel Lettore (lettore.js). Cambiare area, categoria, titolo o data cambia solo la riga, il file non si sposta;
// "Togli" nasconde la riga e basta. Caricare e aprire un file chiede la rete, elenco, ricerca e modifiche no.
/* global $, $$, esc, LS, righe, salva, nuovoId, normalizza, daChiave, oggiK, toast, api, applicaLocale, persisti, script26, tessera, tablet, riquadroCaricaMovimenti, caricaMovimenti, percorso, LETTORE */
'use strict';

const DOC_AREE = {   // uguali ad AREE_DOCUMENTI in Codice.gs
  'Soldi': ['Bollette', 'Condominio spese', 'Mutuo', 'Altro'],
  'Casa e garage': ['Condominio struttura', 'Garage/box', 'Contratti', 'Assicurazioni', 'Garanzie', 'Altro'],
  'Personali': ['Carta d\'identità', 'Patente', 'Tessera sanitaria', 'Altro'],
};
const DOC_MAX_MB = 15, DOC_PIATTO = 10;   // oltre 10 documenti una categoria si divide per anno
// cerca = testo cercato; modulo = null | { id } (modifica) | { nuovi: [{ id, file, titolo, stato }], area, categoria, data };
// anni = gruppi aperti o chiusi a mano; carica = Carica movimenti aperto
const stDoc = { cerca: { soldi: '', vita: '', pdf: '' }, modulo: null, anni: {}, carica: false };

const docArea = r => { const a = normalizza(r.Area); return Object.keys(DOC_AREE).find(k => normalizza(k) === a) || 'Casa e garage'; };
const docCategoria = r => { const c = normalizza(r.Categoria); return DOC_AREE[docArea(r)].find(k => normalizza(k) === c) || 'Altro'; };
const docTolto = r => r.Tolto === true || /^(vero|true)$/.test(normalizza(r.Tolto));
const docGiorno = r => /^\d{4}-\d{2}-\d{2}/.test(String(r['Data documento'] || '')) ? String(r['Data documento']).slice(0, 10) : '';
const docAnno = r => docGiorno(r).slice(0, 4) || 'senza data';
const docData = r => docGiorno(r) ? daChiave(docGiorno(r)).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : 'senza data';
/** Documenti visibili delle aree date (nessuna = tutte), dal più recente; a pari data in ordine di titolo. */
function documenti(aree) {
  return righe('Documenti').filter(r => r.ID && !docTolto(r) && String(r.Titolo || '') && (!aree || aree.indexOf(docArea(r)) >= 0))
    .sort((a, b) => docGiorno(b).localeCompare(docGiorno(a)) || String(a.Titolo).localeCompare(String(b.Titolo), 'it', { numeric: true }));
}

function docRiga(r, sotto) {
  return `<li><button type="button" class="doc-apri" data-doc="${esc(r.ID)}"><span class="doc-tit">${esc(r.Titolo)}${sotto ? `<span class="sub">${esc(sotto)}</span>` : ''}</span><span class="sub doc-data">${docData(r)}</span></button>
    <button type="button" class="doc-mod" data-doc-mod="${esc(r.ID)}" title="Modifica" aria-label="Modifica ${esc(r.Titolo)}">✎</button></li>`;
}

/** Elenco per categoria: piatto fino a 10 documenti, per anno oltre (aperto l'anno corrente o, se è vuoto, il più recente). */
function docElenco(area) {
  const tutti = documenti([area]);
  if (!tutti.length) return '<div class="t doc-vuoto sub">Ancora nessun documento qui: aggiungine uno con «+ documento».</div>';
  return DOC_AREE[area].map(cat => {
    const d = tutti.filter(r => docCategoria(r) === cat);
    if (!d.length) return '';
    let corpo;
    if (d.length <= DOC_PIATTO) corpo = `<ul class="el doc-el">${d.map(r => docRiga(r)).join('')}</ul>`;
    else {
      const anni = d.map(docAnno).filter((a, i, v) => v.indexOf(a) === i), corrente = oggiK().slice(0, 4), base = anni.indexOf(corrente) >= 0 ? corrente : anni[0];
      corpo = anni.map(a => {
        const k = area + '|' + cat + '|' + a, aperto = k in stDoc.anni ? stDoc.anni[k] : a === base, q = d.filter(r => docAnno(r) === a);
        return `<button type="button" class="doc-anno" data-anno="${esc(k)}" aria-expanded="${aperto}"><i>${aperto ? '▾' : '▸'}</i>${a} <span class="sub">· ${q.length}</span></button>${aperto ? `<ul class="el doc-el">${q.map(r => docRiga(r)).join('')}</ul>` : ''}`;
      }).join('');
    }
    return tessera(esc(cat), corpo, { dx: String(d.length), cls: 'doc-cat' });
  }).join('');
}

/** Ricerca per titolo (tutte le parole, senza maiuscole e accenti): elenco piatto con categoria e anno. */
function docTrovati(aree, testo) {
  const parole = normalizza(testo).split(/\s+/).filter(Boolean);
  const d = documenti(aree).filter(r => { const t = normalizza(r.Titolo); return parole.every(p => t.indexOf(p) >= 0); });
  return d.length ? `<div class="t"><ul class="el doc-el">${d.map(r => docRiga(r, (aree && aree.length === 1 ? '' : docArea(r) + ' · ') + docCategoria(r) + ' · ' + docAnno(r))).join('')}</ul></div>`
    : `<div class="t doc-vuoto sub">Nessun titolo con «${esc(testo.trim())}».</div>`;
}

/** C'è un caricamento in corso: il modulo non si cambia. */
function docOccupato() { return !!(stDoc.modulo && stDoc.modulo.invio); }
function docCollegaElenco(box, ridisegna, rielenca) {
  $$('[data-doc]', box).forEach(b => { b.onclick = () => LETTORE.apriDocumento(b.dataset.doc); });
  $$('[data-doc-mod]', box).forEach(b => {
    b.onclick = () => {
      if (docOccupato()) return;
      if (stDoc.modulo && stDoc.modulo.nuovi && !confirm('Lasciare i documenti da caricare?')) return;
      stDoc.modulo = { id: b.dataset.docMod };
      ridisegna();
      const f = $('#f-doc');
      if (f) f.scrollIntoView({ block: 'center' });
    };
  });
  $$('[data-anno]', box).forEach(b => { b.onclick = () => { stDoc.anni[b.dataset.anno] = b.getAttribute('aria-expanded') !== 'true'; rielenca(); }; });
}

const docAvviso = () => script26() ? '' : '<div class="t" style="margin-bottom:10px;border-color:var(--giallo-bd);background:var(--giallo-sf)">Per caricare e aprire i documenti serve lo script del foglio versione 26.</div>';

/** Pagina Documenti. dove: 'soldi' oppure 'vita'. */
function paginaDocumenti(main, dove) {
  const st = stDoc, vita = dove === 'vita', livello = vita ? (LS.get('docLivello', '') === 'Personali' ? 'Personali' : 'Casa e garage') : 'Soldi';
  const aree = vita ? ['Casa e garage', 'Personali'] : ['Soldi'];
  const ridisegna = () => { const y = window.scrollY; paginaDocumenti(main, dove); window.scrollTo(0, y); };
  main.innerHTML = `<div class="doc-pagina" id="doc-pagina">${docAvviso()}
    <div class="riga-str doc-testa"><input type="search" id="doc-cerca" placeholder="Cerca per titolo…" aria-label="Cerca per titolo" value="${esc(st.cerca[dove])}"><span class="sp"></span>
      ${vita ? '' : `<button type="button" class="piccolo-b" id="doc-dato" aria-expanded="${st.carica}">+ dato</button>`}<button type="button" class="piccolo-b" id="doc-nuovo">+ documento</button></div>
    ${vita ? `<div class="seg seg-pag">${aree.map(a => `<button type="button" data-livello="${a}" class="${a === livello ? 'attiva' : ''}">${a}</button>`).join('')}</div>` : ''}
    ${!vita && st.carica ? riquadroCaricaMovimenti() : ''}
    ${st.modulo ? docModulo() : ''}
    <div id="doc-elenco"></div></div>`;
  const pag = $('#doc-pagina', main), box = $('#doc-elenco', main);
  const rielenca = () => { const t = st.cerca[dove]; box.innerHTML = t.trim() ? docTrovati(aree, t) : docElenco(livello); docCollegaElenco(box, ridisegna, rielenca); };
  rielenca();
  $('#doc-cerca', main).oninput = e => { st.cerca[dove] = e.target.value; rielenca(); };
  $$('[data-livello]', main).forEach(b => { b.onclick = () => { if (docOccupato()) return; docLeggiModulo(); LS.set('docLivello', b.dataset.livello); st.cerca[dove] = ''; ridisegna(); }; });
  const dato = $('#doc-dato', main);
  if (dato) dato.onclick = () => { docLeggiModulo(); st.carica = !st.carica; ridisegna(); };
  if (!vita && st.carica) caricaMovimenti(main);
  const nuovi = file => { if (!docOccupato() && docAggiungi(file, livello)) ridisegna(); };
  $('#doc-nuovo', main).onclick = () => { if (!docOccupato()) docScegli(nuovi); };
  // file trascinato sulla pagina (il riquadro Carica movimenti ha il suo)
  const suMov = e => e.target.closest && e.target.closest('#carica'), conFile = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') >= 0;
  pag.ondragover = e => { if (!conFile(e) || suMov(e)) { pag.classList.remove('sopra'); return; } e.preventDefault(); pag.classList.add('sopra'); };
  pag.ondragleave = e => { if (!pag.contains(e.relatedTarget)) pag.classList.remove('sopra'); };
  pag.ondrop = e => { pag.classList.remove('sopra'); if (!conFile(e) || suMov(e)) return; e.preventDefault(); nuovi(e.dataTransfer.files); };
  if (st.modulo) docCollegaModulo(main, ridisegna);
}
function vistaDocumenti(main) { paginaDocumenti(main, 'soldi'); }
function vistaDocumentiVita(main) { paginaDocumenti(main, 'vita'); }
/** #/dati (indirizzo della v18): Documenti di Soldi con Carica movimenti aperto. */
function vistaDati(main) {
  stDoc.carica = true;
  history.replaceState(history.state, '', '#/documenti');
  vistaDocumenti(main);
}
// Uscendo dalla pagina il modulo si chiude (tranne durante un caricamento o se ne è rimasto uno da riprovare) e la ricerca si svuota. Questo file è caricato prima di app.js:
// qui si passa prima del ridisegno.
window.addEventListener('hashchange', () => { stDoc.cerca = { soldi: '', vita: '', pdf: '' }; stDoc.carica = false; if (!docOccupato() && !(stDoc.modulo && stDoc.modulo.riprova)) stDoc.modulo = null; });

// ───────────────────────── Aggiungere e modificare ─────────────────────────

function docScegli(fatto) {
  const i = document.createElement('input');
  i.type = 'file'; i.multiple = true;
  if (!tablet) i.accept = '.pdf,image/*';   // nella WebView del tablet più tipi insieme possono non funzionare: lì si vedono tutti i file, il controllo è dopo
  i.onchange = () => fatto(i.files);
  docScegli.input = i;   // finché la scelta è aperta il campo non va buttato via
  i.click();
}

/** Mette i file scelti nel modulo. Torna falso se non ce n'è nessuno valido. */
function docAggiungi(file, area) {
  if (!script26()) { toast('Serve lo script del foglio versione 26'); return false; }
  const buoni = [], scarti = [];
  Array.from(file || []).forEach(f => {
    if (!/\.(pdf|jpe?g|png|heic|webp)$/i.test(f.name)) scarti.push('«' + f.name + '»: serve un PDF o una foto');
    else if (f.size > DOC_MAX_MB * 1024 * 1024) scarti.push('«' + f.name + '» è troppo grande (massimo ' + DOC_MAX_MB + ' MB)');
    else if (!f.size) scarti.push('«' + f.name + '» è vuoto');
    else buoni.push({ id: nuovoId(), file: f, titolo: f.name.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim().slice(0, 120), stato: '' });
  });
  if (scarti.length) toast(scarti[0] + (scarti.length > 1 ? ' (e altri ' + (scarti.length - 1) + ')' : ''));
  if (!buoni.length) return false;
  if (stDoc.modulo && stDoc.modulo.nuovi) { docLeggiModulo(); stDoc.modulo.nuovi = stDoc.modulo.nuovi.concat(buoni); }
  else stDoc.modulo = { nuovi: buoni, area, categoria: '', data: '' };
  return true;
}
/** Riporta nello stato quello che c'è scritto nel modulo dei documenti nuovi (prima di ridisegnarlo). */
function docLeggiModulo() {
  const f = $('#f-doc'), m = stDoc.modulo;
  if (!f || !m || !m.nuovi) return;
  m.area = f.area.value; m.categoria = f.categoria.value; m.data = f.data.value;
  $$('[data-titolo]', f).forEach(i => { const x = m.nuovi.find(q => q.id === i.dataset.titolo); if (x) x.titolo = i.value; });
}

const docOpzioni = (area, scelta) => (scelta ? '' : '<option value="">scegli…</option>') + DOC_AREE[area].map(c => `<option ${c === scelta ? 'selected' : ''}>${esc(c)}</option>`).join('');
function docModulo() {
  const m = stDoc.modulo, r = m.id ? righe('Documenti').find(x => x.ID === m.id) : null;
  if (m.id && !r) return '';
  const area = r ? docArea(r) : m.area, cat = r ? docCategoria(r) : m.categoria, off = m.invio ? 'disabled' : '';
  return `<form class="pannello" id="f-doc"><b>${r ? 'Modifica documento' : m.nuovi.length > 1 ? m.nuovi.length + ' documenti nuovi' : 'Documento nuovo'}</b>
    ${r ? `<label class="campo" style="margin-top:8px">Titolo<input name="titolo" required maxlength="120" value="${esc(r.Titolo)}"></label>`
      : m.nuovi.map(x => `<div class="doc-file"><label class="campo">Titolo<input data-titolo="${esc(x.id)}" required maxlength="120" value="${esc(x.titolo)}" ${off}></label>
        <button type="button" data-togli-file="${esc(x.id)}" title="Non caricare questo file" aria-label="Non caricare ${esc(x.file.name)}" ${off}>✕</button>
        <div class="sub">${esc(x.file.name)} · ${(x.file.size / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB <span data-stato="${esc(x.id)}">${x.stato}</span></div></div>`).join('')}
    <div class="riga-str" style="margin-top:8px"><label class="campo">Area<select name="area" ${off}>${Object.keys(DOC_AREE).map(a => `<option ${a === area ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <label class="campo">Categoria<select name="categoria" required ${off}>${docOpzioni(area, cat)}</select></label>
      <label class="campo">Data del documento<input type="date" name="data" required value="${esc(r ? docGiorno(r) : m.data)}" ${off}></label></div>
    <div class="riga-str" style="margin:12px 0 0"><button class="primario" type="submit" ${off}>${r ? 'Salva' : m.invio ? 'Carico…' : m.riprova ? 'Riprova' : 'Carica'}</button><button type="button" data-annulla ${off}>Annulla</button>${r ? '<span class="sp"></span><button type="button" class="testo-rosso" id="doc-togli">Togli</button>' : ''}</div></form>`;
}

function docCollegaModulo(main, ridisegna) {
  const f = $('#f-doc', main), m = stDoc.modulo;
  if (!f) { stDoc.modulo = null; return; }
  f.area.onchange = () => { const c = f.categoria.value; f.categoria.innerHTML = docOpzioni(f.area.value, DOC_AREE[f.area.value].indexOf(c) >= 0 ? c : ''); };
  $('[data-annulla]', f).onclick = () => { stDoc.modulo = null; ridisegna(); };
  $$('[data-togli-file]', f).forEach(b => { b.onclick = () => { docLeggiModulo(); m.nuovi = m.nuovi.filter(x => x.id !== b.dataset.togliFile); if (!m.nuovi.length) stDoc.modulo = null; ridisegna(); }; });
  const togli = $('#doc-togli', f);
  if (togli) togli.onclick = () => {
    if (!confirm('Togliere questo documento dall\'elenco? Il file resta nella cartella Documenti del Drive.')) return;
    salva('Documenti', { 'Tolto': true }, m.id);
    stDoc.modulo = null;
    toast('Tolto dall\'elenco');
    ridisegna();
  };
  f.onsubmit = e => {
    e.preventDefault();
    if (!m.id) { docCarica(); return; }
    const t = f.titolo.value.trim();
    if (!t) { toast('Serve un titolo'); return; }
    salva('Documenti', { 'Area': f.area.value, 'Categoria': f.categoria.value, 'Titolo': t, 'Data documento': f.data.value }, m.id);
    stDoc.modulo = null;
    toast('Salvato');
    ridisegna();
  };
}

const docBase64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('file non leggibile')); r.readAsDataURL(f); });

/** Carica i file del modulo uno alla volta. Quelli riusciti escono; gli altri restano, e "Riprova" usa lo stesso ID. */
async function docCarica() {
  docLeggiModulo();
  const m = stDoc.modulo;
  if (!m || m.invio) return;
  if (m.nuovi.some(x => !x.titolo.trim())) { toast('Serve un titolo'); return; }
  const pagina = () => {
    const nome = percorso().nome;
    if (!/^documenti(-vita)?$/.test(nome) || !$('#doc-pagina')) return;
    const y = window.scrollY;
    paginaDocumenti($('#vista'), nome === 'documenti' ? 'soldi' : 'vita');
    window.scrollTo(0, y);
  };
  m.invio = true;
  m.nuovi.forEach(x => { x.stato = ''; });
  pagina();
  let fatti = 0;
  for (const x of m.nuovi.slice()) {
    const stato = t => { x.stato = t; const e = $('[data-stato="' + x.id + '"]'); if (e) e.innerHTML = t; };
    stato('· carico…');
    try {
      const r = await api('caricaDocumento', { id: x.id, area: m.area, categoria: m.categoria, titolo: x.titolo.trim(), data: m.data, nome: x.file.name, tipo: x.file.type, dati: await docBase64(x.file) });
      applicaLocale({ scheda: 'Documenti', tipo: 'salva', id: x.id, modificato: r.modificato || new Date().toISOString(), valori: r.valori });
      persisti();
      m.nuovi = m.nuovi.filter(q => q !== x);
      fatti++;
    } catch (e) {
      stato('<b class="testo-rosso">· non caricato: ' + esc(e instanceof TypeError || !navigator.onLine ? 'manca la rete' : e.message || e) + '</b>');
      m.riprova = true;
    }
  }
  m.invio = false;
  if (!m.nuovi.length && stDoc.modulo === m) stDoc.modulo = null;
  if (fatti) toast(fatti === 1 ? 'Documento caricato' : fatti + ' documenti caricati');
  if (fatti && m.area !== 'Soldi') LS.set('docLivello', m.area);
  if (!$('#doc-pagina') && m.nuovi.length) toast('Alcuni documenti non sono stati caricati: sono ancora nella pagina Documenti');
  pagina();
}
