// v25 (SPEC v25): Corpo › Salute. Figura del corpo (dolori, esami, visite, referti per zona), Esami e visite, Sonno e cuore.
// Schede del foglio: Dolori, Esami (esami e visite, col collegamento al referto), Valori esami (analisi del sangue).
// I referti restano file nella cartella "Salute" del Drive: qui c'è solo il collegamento. Nessuna diagnosi: in giallo solo i
// valori fuori dal riferimento scritto sul referto. Le visite future sono anche Scadenze (stesso ID con davanti "VIS-").
/* global OMINO3D, $, $$, esc, n, righe, salva, elimina, nuovoId, oggiK, spostaGiorni, giorniTra, testoGiorni, dataBreve, daChiave, calcPeso, num1, toast, api, applicaLocale, persisti, script25, tessera, tesseraN, dati, oreMinuti, graficoPeso, calcScadenze, normalizza */
'use strict';

const ZONE_CORPO = { generale: 'Generale · sangue', testa: 'Testa', occhi: 'Occhi', naso: 'Naso', orecchie: 'Orecchie', denti: 'Bocca e denti', collo: 'Collo', spalla_dx: 'Spalla destra', spalla_sx: 'Spalla sinistra', petto: 'Petto e cuore', addome: 'Addome', bacino: 'Bacino e anche',
  braccio_dx: 'Braccio destro', braccio_sx: 'Braccio sinistro', avambraccio_dx: 'Avambraccio destro', avambraccio_sx: 'Avambraccio sinistro', mano_dx: 'Mano destra', mano_sx: 'Mano sinistra', coscia_dx: 'Coscia destra', coscia_sx: 'Coscia sinistra', ginocchio_dx: 'Ginocchio destro', ginocchio_sx: 'Ginocchio sinistro', gamba_dx: 'Avangamba destra', gamba_sx: 'Avangamba sinistra', piede_dx: 'Piede destro', piede_sx: 'Piede sinistro',
  dorso: 'Schiena alta', lombare: 'Zona lombare', glutei: 'Glutei',
  cervello: 'Cervello', tiroide: 'Tiroide', polmoni: 'Polmoni', cuore: 'Cuore e circolazione', fegato: 'Fegato', stomaco: 'Stomaco', milza: 'Milza', pancreas: 'Pancreas', reni: 'Reni', intestino: 'Intestino', vescica: 'Vescica e vie urinarie', genitali: 'Pene e testicoli' };
const ZONE_PRIMA = { 'gamba e piede destro': 'gamba_dx', 'gamba e piede sinistro': 'gamba_sx' };   // nomi fino alla v26: le righe vecchie restano all'avangamba
const PARTI_VISO = ['occhi', 'naso', 'orecchie', 'denti'];   // v25.3: vista Viso
/** v25.1: organi e nomi dei valori del sangue che li riguardano di solito. Serve solo a raggrupparli: nessuna diagnosi. */
const ORGANI_CORPO = {
  cervello: null, tiroide: /\b(tsh|f?t3|f?t4|tireotropina|tiroxina|tireoglobulina|anti ?-?tpo|calcitonina)\b/, polmoni: null,
  cuore: /\b(colesterolo|hdl|ldl|trigliceridi|troponina|(nt ?-?pro ?-?)?bnp|omocisteina|lipoproteina|apolipoproteina)\b/,
  fegato: /\b(alt|ast|gpt|got|sgpt|sgot|alat|asat|ggt|gamma ?-?gt|transaminas[ei]|gamma ?-?glutamil\w*|bilirubina|fosfatasi alcalina|alp|albumina|colinesterasi)\b/,
  stomaco: /\b(gastrina|pepsinogeno|helicobacter)\b/, milza: null,
  pancreas: /\b(glicemia|glucosio|insulina|hba1c|glicata|glicosilata|amilasi|lipasi|c ?-?peptide)\b/,
  reni: /\b(creatinina|azotemia|urea|egfr|gfr|filtrato|uricemia|acido urico|cistatina|microalbuminuria)\b/,
  intestino: /\b(calprotectina|transglutaminasi|sangue occulto)\b/, vescica: /\b(psa|urinocoltura)\b/, genitali: /\b(testosterone|spermiogramma)\b/ };
const eOrgano = k => k in ORGANI_CORPO, eViso = k => PARTI_VISO.includes(k);
const NOMI_VALORI = ['ALT (GPT)', 'AST (GOT)', 'GGT', 'Bilirubina totale', 'Fosfatasi alcalina', 'Albumina', 'Creatinina', 'Azotemia', 'eGFR', 'Acido urico', 'Glicemia', 'Emoglobina glicata', 'Colesterolo totale', 'HDL', 'LDL', 'Trigliceridi', 'TSH', 'FT3', 'FT4', 'Amilasi', 'Lipasi', 'Emoglobina', 'Globuli bianchi', 'Globuli rossi', 'Piastrine', 'Ferritina', 'Ferro', 'Vitamina D', 'Vitamina B12', 'Proteina C reattiva', 'VES'];
const stSalute = { vista: '', zona: '', dietro: false, modulo: '', voto: 4, filtro: 'tutto', modifica: '', valori: 0 };
const zonaDi = r => { const z = normalizza(r.Zona); return Object.keys(ZONE_CORPO).find(k => k === String(r.Zona) || k === z || normalizza(ZONE_CORPO[k]) === z) || ZONE_PRIMA[z] || 'generale'; };
const perData = (a, b) => String(b.Data).localeCompare(String(a.Data));
const eVisita = e => normalizza(e.Tipo) === 'visita';
const dolori = () => righe('Dolori').filter(r => r.Data).sort(perData);
const esamiSal = () => righe('Esami').filter(r => r.Data).sort(perData);
const avvisoScript = () => script25() ? '' : '<div class="t" style="margin-bottom:10px;border-color:var(--giallo-bd);background:var(--giallo-sf)">Quello che scrivi qui resta su questo dispositivo: parte da solo quando lo script del foglio passa alla versione 25. Fino ad allora i referti non si possono caricare.</div>';

// ───────────────────────── Figura ─────────────────────────

/** Parti da colorare: rosso = dolore nell'ultimo mese, blu = esami o visite. */
function segniCorpo() {
  const mese = spostaGiorni(oggiK(), -30), dol = {}, ha = {};
  dolori().forEach(d => { if (d.Data >= mese) dol[zonaDi(d)] = 1; });
  esamiSal().forEach(e => { ha[zonaDi(e)] = 1; });
  const giallo = {};   // organi con l'ultimo valore fuori dal riferimento del referto
  Object.keys(ORGANI_CORPO).forEach(k => valoriPerNome(k).forEach(v => { ha[k] = 1; if (fuoriRif(v[0])) giallo[k] = 1; }));
  return { dol, ha, giallo };
}

/** Figura piatta: solo dove la 3D (corpo3d.js) non può funzionare. */
function corpoSvg() {
  const st = stSalute, { dol, ha } = segniCorpo();
  const A = st.dietro ? 'sx' : 'dx', B = st.dietro ? 'dx' : 'sx';   // di fronte la destra della persona sta a sinistra
  const z = (k, forma) => `<g data-z="${k}" class="zona ${st.zona === k ? 'sel' : ''} ${dol[k] ? 'dol' : ha[k] ? 'ha' : ''}" role="button" aria-label="${ZONE_CORPO[k]}"><title>${ZONE_CORPO[k]}</title>${forma}</g>`;
  const r = (x, y, w, h, q) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}"/>`, e = (x, y, a, b) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}"/>`;
  return `<svg class="omino" viewBox="20 6 160 416">
    ${z('testa', e(100, 34, 21, 25))}${z('collo', r(90, 60, 20, 15, 6))}
    ${z('braccio_' + A, r(37, 100, 21, 62, 10))}${z('braccio_' + B, r(142, 100, 21, 62, 10))}${z('avambraccio_' + A, r(32, 164, 18, 56, 9))}${z('avambraccio_' + B, r(150, 164, 18, 56, 9))}${z('mano_' + A, e(39, 234, 10, 13))}${z('mano_' + B, e(161, 234, 10, 13))}
    ${z('spalla_' + A, e(55, 90, 17, 14))}${z('spalla_' + B, e(145, 90, 17, 14))}
    ${z(st.dietro ? 'dorso' : 'petto', r(70, 78, 60, 56, 14))}${z(st.dietro ? 'lombare' : 'addome', r(72, 136, 56, 48, 11))}${z(st.dietro ? 'glutei' : 'bacino', r(68, 186, 64, 32, 13))}
    ${z('coscia_' + A, r(68, 220, 29, 74, 13))}${z('coscia_' + B, r(103, 220, 29, 74, 13))}${z('ginocchio_' + A, e(82, 308, 14, 13))}${z('ginocchio_' + B, e(118, 308, 14, 13))}
    ${z('gamba_' + A, r(70, 322, 24, 64, 11))}${z('gamba_' + B, r(106, 322, 24, 64, 11))}${z('piede_' + A, e(80, 400, 15, 10))}${z('piede_' + B, e(120, 400, 15, 10))}</svg>`;
}

function vistaSalute(main) {
  const st = stSalute, ridisegna = () => { const y = window.scrollY; vistaSalute(main); window.scrollTo(0, y); };
  const peso = calcPeso(), anno = peso.misure.filter(m => m.data >= spostaGiorni(oggiK(), -365)), delta = anno.length > 1 ? anno[anno.length - 1].kg - anno[0].kg : null;
  const v = prossimeVisite(), f = dati.fisico || {}, p = f.prontezza || {};
  const ora = x => oreMinuti(x);
  const sg = segniCorpo(), organi = st.vista === 'organi', punto = z => organi || !(sg.dol[z] || sg.ha[z]) ? '' : `<i class="puntino" style="background:var(--${sg.dol[z] ? 'rosso' : 'blu'})"></i>`;   // v25.3: pallino sul bottone
  main.innerHTML = `${avvisoScript()}<div class="g gsal">
    ${tessera('Tocca una parte', `<div class="sal-viste"><div class="seg">${[['', 'Corpo'], ['viso', 'Viso'], ['organi', 'Organi']].map(x => `<button type="button" data-vista="${x[0]}" class="${st.vista === x[0] ? 'attiva' : ''}">${x[0] === 'viso' ? punto(PARTI_VISO.find(z => sg.dol[z]) || PARTI_VISO.find(z => sg.ha[z])) : ''}${x[1]}</button>`).join('')}</div></div><div id="sal-figura"></div>
      <div class="sub" id="sal-gira" style="text-align:center;margin:-2px 0 8px">↔ trascina per girarlo</div>
      <div class="chips" style="justify-content:center">${(organi ? ['generale'].concat(Object.keys(ORGANI_CORPO)) : st.vista === 'viso' ? ['testa'].concat(PARTI_VISO) : ['generale']).map(z => `<button type="button" class="chip ${st.zona === z ? 'attivo' : ''}" data-z="${z}">${punto(z)}${z === 'cuore' ? 'Cuore' : z === 'vescica' ? 'Vescica' : ZONE_CORPO[z]}</button>`).join('')}</div>
      <div class="sub" style="text-align:center;margin-top:7px"><i class="puntino" style="background:var(--rosso)"></i>dolore nell'ultimo mese &nbsp; <i class="puntino" style="background:var(--blu)"></i>esami o visite${organi ? '<br><i class="puntino" style="background:#f0b429"></i>ultimo valore fuori dal riferimento' : ''}</div>`, { a: 'corpo' })}
    ${pannelloZona()}
    <div class="col">
      ${tessera('Peso · ultimi 12 mesi', `<div class="n m">${peso.ultimo ? num1.format(peso.ultimo.kg) + ' kg' : '—'} <small>${delta == null ? '' : (delta > 0 ? '+' : delta < 0 ? '−' : '') + num1.format(Math.abs(delta)) + ' kg dal ' + salDataAnno(anno[0].data)}</small></div><div class="grafico">${graficoPeso(mediaSettimane(anno), 365)}</div><div class="sub"><a href="#/peso">Pesata e andamento ›</a></div>`, { a: 'corpo', info: 'Un punto per settimana: la media delle pesate di quei giorni.' })}
      ${tessera('Prossime visite', `<ul class="el">${v.slice(0, 5).map(x => `<li><b>${esc(x.titolo)}</b><span class="sp"></span><span class="sub">${testoGiorni(x.giorni)}</span></li>`).join('') || '<li class="sub">Nessuna visita in programma</li>'}</ul>`, { a: 'corpo', vai: '#/esami', dx: 'Esami e visite ›' })}
      ${tessera('Sonno e cuore', `<div class="kv"><span>Sonno</span><b>${p.sonno ? ora(p.sonno) : '—'}</b><span>Battito a riposo</span><b>${p.fc || '—'}</b><span>HRV</span><b>${p.hrv ? Math.round(p.hrv) + ' ms' : '—'}</b></div>`, { a: 'corpo', vai: '#/sonno', dx: 'apri ›' })}</div></div>`;
  const scegli = z => { st.zona = z; st.modulo = ''; ridisegna(); if (innerWidth < 900) $('#sal-zona', main).scrollIntoView({ block: 'start' }); };
  OMINO3D.nomi = ZONE_CORPO;
  const piatta = () => {   // senza 3D: figura piatta; gli organi si scelgono dai bottoni
    $('#sal-figura', main).innerHTML = st.vista ? '<p class="sub" style="text-align:center">Qui la figura 3D non è disponibile: scegli la parte dai bottoni.</p>'
      : `<div class="sal-viste" style="margin-top:6px"><div class="seg"><button type="button" data-lato="" class="${st.dietro ? '' : 'attiva'}">Davanti</button><button type="button" data-lato="1" class="${st.dietro ? 'attiva' : ''}">Dietro</button></div></div>` + corpoSvg();
    $$('[data-lato]', main).forEach(b => { b.onclick = () => { st.dietro = !!b.dataset.lato; ridisegna(); }; });
    $$('#sal-figura [data-z]', main).forEach(b => { b.onclick = () => scegli(b.dataset.z); });
    $('#sal-gira', main).hidden = true;
  };
  const in3d = OMINO3D.monta($('#sal-figura', main), { vista: st.vista, colori: sg, scelta: st.zona, scegli, manca: piatta });
  $$('[data-vista]', main).forEach(b => { b.onclick = () => { const o = b.dataset.vista; if (o === st.vista) return; st.vista = o; if (st.zona !== 'generale' || o === 'viso') { st.zona = ''; st.modulo = ''; } ridisegna(); }; });
  $$('[data-z]', main).forEach(b => { b.onclick = () => scegli(b.dataset.z); });
  if (!in3d) piatta();
  collegaZona(main, ridisegna);
}

function mediaSettimane(m) {
  const g = {};
  m.forEach(x => { const k = Math.floor(daChiave(x.data) / 6048e5); (g[k] = g[k] || []).push(x); });
  return Object.keys(g).sort((a, b) => a - b).map(k => ({ data: g[k][g[k].length - 1].data, kg: g[k].reduce((s, x) => s + x.kg, 0) / g[k].length }));
}

/** Visite future: quelle scritte qui e le scadenze della categoria Salute non collegate. */
function prossimeVisite() {
  const ids = {}, scad = calcScadenze(), chiuse = {};
  scad.storico.forEach(s => { chiuse[s.ID] = 1; });
  const out = esamiSal().filter(e => (e.Data > oggiK() || (e.Data === oggiK() && eVisita(e))) && !chiuse['VIS-' + e.ID]).map(e => { ids['VIS-' + e.ID] = 1; return { titolo: e.Titolo, data: e.Data, giorni: giorniTra(oggiK(), e.Data) }; });
  scad.aperte.forEach(s => { if (!ids[s.ID] && s.giorni >= 0 && normalizza(s.Categoria) === 'salute') out.push({ titolo: s.Titolo, data: s.Data, giorni: s.giorni }); });
  return out.sort((a, b) => a.giorni - b.giorni);
}

function rigaEsame(e, conZona) {
  const futura = e.Data > oggiK(), link = /^https:\/\//.test(String(e.Referto || ''));
  return `<li><span style="flex:1;min-width:0"><b>${esc(e.Titolo)}</b>${conZona ? ` <span class="tag">${esc(ZONE_CORPO[zonaDi(e)])}</span>` : ''}<br><span class="sub">${salDataAnno(e.Data)}${e.Esito ? ' · ' + esc(e.Esito) : ''}</span></span>
    ${futura ? '<span class="tag g">prossima</span>' : ''}${e['Da leggere'] === true ? '<span class="tag g">da leggere</span>' : ''}${link ? `<a class="tag" target="_blank" rel="noopener" href="${esc(e.Referto)}">📄 referto</a>` : ''}<button type="button" class="piccolo-b" data-mod="${esc(e.ID)}" title="Modifica" aria-label="Modifica ${esc(e.Titolo)}">✎</button></li>`;
}

// ───────────────────────── Pannello della zona ─────────────────────────

function pannelloZona() {
  const st = stSalute, k = st.zona;
  if (!k) return tessera('Corpo', '<p class="sub">Tocca una parte della figura per vedere e segnare dolori, esami, visite e referti.</p>', { a: 'corpo' }).replace('class="t', 'id="sal-zona" class="t');
  const D = dolori().filter(d => zonaDi(d) === k), E = esamiSal().filter(e => zonaDi(e) === k && !eVisita(e)), V = esamiSal().filter(e => zonaDi(e) === k && eVisita(e));
  let h = `<div class="riga-str" style="margin:0 0 6px"><button type="button" class="primario" data-apri="dolore">＋ Segna un dolore</button><button type="button" data-apri="esame">＋ Esame o visita</button></div>`;
  if (st.modulo === 'dolore') h += `<form class="pannello" id="f-dolore"><b>Quanto fa male?</b><div class="scala-dolore">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(x => `<button type="button" data-v="${x}" class="${x === st.voto ? 'attivo' : ''}">${x}</button>`).join('')}</div>
      <div class="riga-str"><input type="date" name="data" value="${oggiK()}" max="${oggiK()}" required><input name="nota" placeholder="nota facoltativa" style="flex:1;min-width:140px"></div><button class="primario" type="submit">Salva</button> <button type="button" data-annulla>Annulla</button></form>`;
  if (st.modulo === 'esame') h += moduloEsame(k);
  if (!D.length && !E.length && !V.length && !st.modulo && !(eOrgano(k) && valoriPerNome(k).length)) h += '<p class="sub">Niente di segnato qui.</p>';
  if (D.length) h += `<div class="gruppo">Dolori e fastidi</div><ul class="el">${D.slice(0, 12).map(d => `<li><span class="sub" style="width:62px">${salDataAnno(d.Data)}</span><span class="tag ${n(d['Intensità']) >= 4 ? 'r' : 'g'}">${n(d['Intensità'])}/10</span><span style="flex:1">${esc(d.Nota || '')}</span><button type="button" class="piccolo-b" data-togli-dolore="${esc(d.ID)}" title="Togli" aria-label="Togli">✕</button></li>`).join('')}</ul>`;
  if (E.length) h += `<div class="gruppo">Analisi ed esami</div><ul class="el">${E.map(e => rigaEsame(e)).join('')}</ul>`;
  if (k === 'generale') h += tabellaSangue(); else if (eOrgano(k)) h += tabellaSangue(k);
  if (V.length) h += `<div class="gruppo">Visite</div><ul class="el">${V.map(e => rigaEsame(e)).join('')}</ul>`;
  return tessera(ZONE_CORPO[k], h, { a: 'corpo', info: 'Il dolore si segna con un numero da 1 a 10 e resta nello storico. Le visite future finiscono anche nelle Scadenze. I referti restano file nella cartella Salute del Drive: qui c\'è solo il collegamento. In giallo i valori fuori dal riferimento scritto sul referto: nessuna diagnosi.' + (eOrgano(k) ? ' I valori del sangue arrivano qui da soli in base al nome (per esempio ALT e GGT nel fegato), oppure perché l\'analisi è stata segnata su questo organo.' : '') }).replace('class="t', 'id="sal-zona" class="t');
}

function collegaZona(main, ridisegna) {
  const st = stSalute;
  $$('[data-apri]', main).forEach(b => { b.onclick = () => { st.modulo = st.modulo === b.dataset.apri ? '' : b.dataset.apri; st.modifica = ''; st.valori = 0; ridisegna(); }; });
  $$('[data-annulla]', main).forEach(b => { b.onclick = () => { st.modulo = ''; st.modifica = ''; ridisegna(); }; });
  $$('[data-mod]', main).forEach(b => { b.onclick = () => { st.modulo = 'esame'; st.modifica = b.dataset.mod; st.valori = 0; ridisegna(); const f = $('#f-esame', main); if (f) f.scrollIntoView({ block: 'center' }); }; });
  $$('[data-togli-dolore]', main).forEach(b => { b.onclick = () => { if (confirm('Togliere questo dolore dallo storico?')) { elimina('Dolori', b.dataset.togliDolore); ridisegna(); } }; });
  const fd = $('#f-dolore', main);
  if (fd) {
    $$('[data-v]', fd).forEach(b => { b.onclick = () => { st.voto = Number(b.dataset.v); $$('[data-v]', fd).forEach(x => x.classList.toggle('attivo', x === b)); }; });
    fd.onsubmit = e => { e.preventDefault(); salva('Dolori', { 'Data': fd.data.value, 'Zona': ZONE_CORPO[st.zona], 'Intensità': st.voto, 'Nota': fd.nota.value.trim() }); st.modulo = ''; toast('Segnato'); ridisegna(); };
  }
  collegaEsame(main, ridisegna);
}

// ───────────────────────── Esami e visite ─────────────────────────

const valoriDi = id => righe('Valori esami').filter(v => v.Esame === id);
const numeroO = v => v === '' || v == null ? null : n(v);
function fuoriRif(v) { const x = numeroO(v.Risultato), a = numeroO(v.Min), b = numeroO(v.Max); return x != null && ((a != null && x < a) || (b != null && x > b)); }
const rifTesto = v => { const a = numeroO(v.Min), b = numeroO(v.Max), u = v['Unità'] ? ' ' + v['Unità'] : ''; return a != null && b != null ? `${numIt(a)}–${numIt(b)}${u}` : b != null ? `fino a ${numIt(b)}${u}` : a != null ? `da ${numIt(a)}${u}` : u.trim(); };
/** Data breve, con l'anno se non è quello in corso. */
const salDataAnno = k => dataBreve(k) + (String(k).slice(0, 4) === oggiK().slice(0, 4) ? '' : ' ' + String(k).slice(0, 4));
const numIt = x => x == null ? '—' : Number(x).toLocaleString('it-IT', { maximumFractionDigits: 3 });

/** Valori del sangue per nome, dal più recente. Con un organo: quelli che lo riguardano per nome o perché l'analisi è segnata lì. */
function valoriPerNome(organo) {
  const per = {}, suoi = {}, re = organo && ORGANI_CORPO[organo];
  if (organo) righe('Esami').forEach(e => { if (zonaDi(e) === organo) suoi[e.ID] = 1; });
  righe('Valori esami').filter(v => v.Data && v.Nome).sort(perData).forEach(v => { const x = normalizza(v.Nome); (per[x] = per[x] || []).push(v); });
  return Object.keys(per).sort().filter(x => !organo || (re && re.test(x)) || per[x].some(v => suoi[v.Esame])).map(x => per[x]);
}

/** Analisi del sangue: ultimo valore, riferimento, valore precedente. */
function tabellaSangue(organo) {
  const per = valoriPerNome(organo);
  if (!per.length) return '';
  return `<div class="gruppo">Valori del sangue</div><div class="tabella-scorre"><table><tr><th>Valore</th><th>Ultimo</th><th>Riferimento</th><th>Prima</th></tr>${per.map(x => { const a = x[0], b = x[1];
    return `<tr><td>${esc(a.Nome)}</td><td><b class="${fuoriRif(a) ? 'testo-giallo' : ''}">${numIt(numeroO(a.Risultato))}</b> <span class="sub">${salDataAnno(a.Data)}</span></td><td class="sub">${esc(rifTesto(a))}</td><td class="sub">${b ? numIt(numeroO(b.Risultato)) + ' · ' + salDataAnno(b.Data) : '—'}</td></tr>`; }).join('')}</table></div>`;
}

function moduloEsame(zona) {
  const st = stSalute, e = st.modifica ? righe('Esami').find(x => x.ID === st.modifica) : null, v = e ? valoriDi(e.ID) : [], z = e ? zonaDi(e) : zona || 'generale';
  const riga = x => `<div class="valori-esame" data-vid="${esc((x && x.ID) || '')}"><input data-k="Nome" list="sal-nomi" placeholder="es. Ferritina" aria-label="Valore" value="${esc(x ? x.Nome : '')}"><input data-k="Risultato" inputmode="decimal" placeholder="risultato" aria-label="Risultato" value="${esc(x ? x.Risultato : '')}"><input data-k="Unità" placeholder="unità" aria-label="Unità" value="${esc(x ? x['Unità'] : '')}">
    <input data-k="Min" class="facolt" inputmode="decimal" placeholder="da" aria-label="Riferimento da" value="${esc(x ? x.Min : '')}"><input data-k="Max" class="facolt" inputmode="decimal" placeholder="a" aria-label="Riferimento a" value="${esc(x ? x.Max : '')}"><button type="button" data-togli-valore title="Togli" aria-label="Togli">✕</button></div>`;
  moduloEsame.riga = riga;
  return `<form class="pannello" id="f-esame"><b>${e ? 'Modifica' : 'Esame o visita'}</b>
    <div class="riga-str" style="margin-top:8px"><label class="campo">Tipo<select name="tipo">${['Esame', 'Analisi del sangue', 'Visita'].map(t => `<option ${e && e.Tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="campo">Data<input type="date" name="data" value="${e ? esc(e.Data) : oggiK()}" required></label>
      <label class="campo">Parte<select name="zona">${[['Corpo', k => !eOrgano(k) && !eViso(k)], ['Viso', eViso], ['Organi', eOrgano]].map(g => `<optgroup label="${g[0]}">${Object.keys(ZONE_CORPO).filter(g[1]).map(k => `<option value="${k}" ${k === z ? 'selected' : ''}>${ZONE_CORPO[k]}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
    <label class="campo">Cosa<input name="titolo" required maxlength="80" value="${esc(e ? e.Titolo : '')}" placeholder="es. Ecografia, Visita oculistica"></label>
    <label class="campo" style="margin-top:8px">Esito o nota<input name="esito" value="${esc(e ? e.Esito : '')}" placeholder="facoltativo"></label>
    <div id="sal-valori" ${e && e.Tipo === 'Analisi del sangue' ? '' : 'hidden'}><div class="gruppo">Valori</div><datalist id="sal-nomi">${NOMI_VALORI.map(x => `<option value="${x}">`).join('')}</datalist><div id="sal-righe">${(v.length ? v : [null]).map(riga).join('')}</div><button type="button" class="piccolo-b" id="sal-piu">＋ un altro valore</button></div>
    <div class="riga-str" style="margin:12px 0 0"><button class="primario" type="submit">Salva</button><button type="button" data-annulla>Annulla</button>${e ? '<span class="sp"></span><button type="button" class="testo-rosso" id="sal-elimina">Elimina</button>' : ''}</div></form>`;
}

function collegaEsame(main, ridisegna) {
  const f = $('#f-esame', main), st = stSalute;
  if (!f) return;
  const box = $('#sal-righe', f), vecchi = st.modifica ? valoriDi(st.modifica).map(v => v.ID) : [];
  const collega = () => $$('[data-togli-valore]', box).forEach(b => { b.onclick = () => b.parentElement.remove(); });
  collega();
  f.tipo.onchange = () => { $('#sal-valori', f).hidden = f.tipo.value !== 'Analisi del sangue'; if (f.tipo.value === 'Analisi del sangue') { if (!eOrgano(f.zona.value)) f.zona.value = 'generale'; if (!f.titolo.value) f.titolo.value = 'Esami del sangue'; } };
  $('#sal-piu', f).onclick = () => { box.insertAdjacentHTML('beforeend', moduloEsame.riga(null)); collega(); $$('[data-k="Nome"]', box).pop().focus(); };
  f.onsubmit = e => {
    e.preventDefault();
    const righeV = f.tipo.value === 'Analisi del sangue' ? $$('.valori-esame', box).map(r => { const o = { ID: r.dataset.vid }; $$('[data-k]', r).forEach(i => { o[i.dataset.k] = i.value.trim().replace(/^(-?\d+),(\d+)$/, '$1.$2'); }); return o; }).filter(o => o.Nome && o.Risultato !== '') : [];
    const storto = righeV.find(o => ['Risultato', 'Min', 'Max'].some(k => o[k] !== '' && isNaN(Number(o[k]))));
    if (storto) { toast('«' + storto.Nome + '»: servono numeri'); return; }
    const id = salva('Esami', { 'Data': f.data.value, 'Tipo': f.tipo.value, 'Titolo': f.titolo.value.trim(), 'Zona': ZONE_CORPO[f.zona.value], 'Esito': f.esito.value.trim() }, st.modifica || undefined);
    const tenuti = {};
    righeV.forEach(o => { tenuti[o.ID] = 1; salva('Valori esami', { 'Data': f.data.value, 'Nome': o.Nome, 'Risultato': Number(o.Risultato), 'Unità': o['Unità'], 'Min': o.Min === '' ? '' : Number(o.Min), 'Max': o.Max === '' ? '' : Number(o.Max), 'Esame': id }, o.ID || undefined); });
    vecchi.forEach(v => { if (!tenuti[v]) elimina('Valori esami', v); });
    const futura = f.data.value > oggiK(), sid = 'VIS-' + id, sc = righe('Scadenze').find(s => s.ID === sid);
    if (futura || (sc && normalizza(sc.Stato) === 'aperta')) salva('Scadenze', Object.assign({ 'Data': f.data.value, 'Titolo': f.titolo.value.trim(), 'Categoria': 'Salute' }, sc ? {} : { 'Ricorrenza': 'Nessuna', 'Giorni di preavviso': 7, 'Stato': 'Aperta', 'Tipo': 'Scadenza', 'Fatta il': '', 'Si chiude da sola': true, 'Giorno fisso': false }), sid);
    st.modulo = ''; st.modifica = '';
    toast(futura ? 'Salvato, anche nelle Scadenze' : 'Salvato');
    ridisegna();
  };
  const el = $('#sal-elimina', f);
  if (el) el.onclick = () => {
    if (!confirm('Eliminare questo esame? Il referto resta nella cartella Salute del Drive.')) return;
    const id = st.modifica;
    valoriDi(id).forEach(v => elimina('Valori esami', v.ID));
    if (righe('Scadenze').some(s => s.ID === 'VIS-' + id)) elimina('Scadenze', 'VIS-' + id);
    elimina('Esami', id);
    st.modulo = ''; st.modifica = '';
    ridisegna();
  };
}

function vistaEsami(main) {
  const st = stSalute, ridisegna = () => { const y = window.scrollY; vistaEsami(main); window.scrollTo(0, y); };
  const tutti = esamiSal(), sangue = e => normalizza(e.Tipo) === 'analisi del sangue';
  const E = tutti.filter(e => !eVisita(e) && (st.filtro === 'sangue' ? sangue(e) : st.filtro === 'altri' ? !sangue(e) : st.filtro !== 'visite')), V = tutti.filter(eVisita);
  main.innerHTML = `${avvisoScript()}<div class="riga-str"><div class="chips" style="margin:0">${[['tutto', 'tutto'], ['sangue', 'sangue'], ['altri', 'altri esami'], ['visite', 'visite']].map(x => `<button type="button" class="chip ${st.filtro === x[0] ? 'attivo' : ''}" data-f="${x[0]}">${x[1]}</button>`).join('')}</div><span class="sp"></span><button type="button" class="primario" data-apri="esame">＋ Esame o visita</button></div>
    ${st.modulo === 'esame' ? moduloEsame('') : ''}
    <div class="g g2">
    ${tessera('Carica un referto', `<label class="carica-ref" id="sal-carica"><b>📄 Scegli un file</b> o trascinalo qui<br><span class="sub">PDF o foto · finisce nella cartella Salute del Drive</span><input type="file" accept=".pdf,image/*" hidden></label><div id="sal-esito" class="sub" style="margin-top:8px"></div>`,
      { a: 'corpo', info: 'Il file si salva nel tuo Drive e compare nell\'elenco come «da leggere». Per avere i valori scritti nelle tabelle puoi passare il referto a Claude ogni tanto, oppure inserirli a mano con ✎.' })}
    ${st.filtro === 'visite' ? '' : tessera('Analisi ed esami', `<ul class="el">${E.map(e => rigaEsame(e, true)).join('') || '<li class="sub">Ancora niente</li>'}</ul>`, { a: 'corpo' })}
    ${st.filtro === 'tutto' || st.filtro === 'visite' ? tessera('Visite', `<ul class="el">${V.map(e => rigaEsame(e, true)).join('') || '<li class="sub">Ancora niente</li>'}</ul>`, { a: 'corpo' }) : ''}
    ${(st.filtro === 'tutto' || st.filtro === 'sangue') && tabellaSangue() ? tessera('', tabellaSangue(), { a: 'corpo' }) : ''}</div>`;
  $$('[data-f]', main).forEach(b => { b.onclick = () => { st.filtro = b.dataset.f; ridisegna(); }; });
  collegaZona(main, ridisegna);
  const zona = $('#sal-carica', main), file = $('input', zona);
  file.onchange = () => { caricaReferto(file.files[0], main); file.value = ''; };
  zona.ondragover = e => { e.preventDefault(); zona.classList.add('sopra'); };
  zona.ondragleave = () => zona.classList.remove('sopra');
  zona.ondrop = e => { e.preventDefault(); zona.classList.remove('sopra'); caricaReferto(e.dataTransfer.files[0], main); };
}

async function caricaReferto(f, main) {
  const esito = t => { const e = $('#sal-esito', main); if (e) e.innerHTML = t; };
  if (!f) return;
  if (!script25()) { esito('<span class="testo-rosso">Serve lo script del foglio versione 25: per ora non si può caricare.</span>'); return; }
  if (!/^image\/|pdf$/i.test(f.type) && !/\.(pdf|jpe?g|png|heic|webp)$/i.test(f.name)) { esito('<span class="testo-rosso">Serve un PDF o una foto.</span>'); return; }
  if (f.size > 15 * 1024 * 1024) { esito('<span class="testo-rosso">Il file è troppo grande (massimo 15 MB).</span>'); return; }
  esito('Carico «' + esc(f.name) + '»…');
  try {
    const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('file non leggibile')); r.readAsDataURL(f); });
    const id = nuovoId(), r = await api('caricaReferto', { id, nome: f.name, tipo: f.type, dati: b64, data: oggiK() });
    applicaLocale({ scheda: 'Esami', tipo: 'salva', id, modificato: r.modificato || new Date().toISOString(), valori: r.valori });
    persisti();
    vistaEsami(main);
    esito('<span class="testo-verde">✓ Caricato.</span> Tocca ✎ per scrivere data, parte e valori.');
  } catch (e) { esito('<span class="testo-rosso">Non caricato: ' + esc(e.message || e) + '</span>'); }
}

// ───────────────────────── Sonno e cuore ─────────────────────────

/** Linea di 30 giorni; un buco interrompe la linea. */
function lineaGiorni(v, colore, fmt) {
  const val = v.map(x => x.v).filter(x => x != null);
  if (val.length < 2) return '<p class="sub">Servono almeno due giorni di dati.</p>';
  const W = 600, H = 170, a = Math.min(...val), b = Math.max(...val), m = (b - a) * .15 || 1, X = i => 44 + i * (W - 60) / Math.max(1, v.length - 1), Y = x => 140 - (x - a + m) / (b - a + 2 * m) * 125;
  const tr = [];
  v.forEach((x, i) => { if (x.v == null) return; if (i && v[i - 1].v != null) tr[tr.length - 1].push([i, x.v]); else tr.push([[i, x.v]]); });
  return `<svg class="graf" viewBox="0 0 ${W} ${H}" role="img">${[a, (a + b) / 2, b].map(q => `<line x1="44" x2="${W - 16}" y1="${Y(q)}" y2="${Y(q)}" stroke="var(--linea)"/><text x="38" y="${Y(q) + 4}" text-anchor="end" font-size="11" fill="var(--testo-2)">${fmt(q)}</text>`).join('')}
    ${tr.map(t => t.length > 1 ? `<polyline points="${t.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${colore}" stroke-width="2.5" stroke-linejoin="round"/>` : `<circle cx="${X(t[0][0])}" cy="${Y(t[0][1])}" r="3" fill="${colore}"/>`).join('')}
    ${v.map((x, i) => i % 5 === 0 ? `<text x="${X(i)}" y="162" text-anchor="middle" font-size="11" fill="var(--testo-2)">${x.k.slice(8)}/${x.k.slice(5, 7)}</text>` : '').join('')}</svg>`;
}

function vistaSonno(main) {
  const per = {}, g = [];
  righe('Salute').forEach(r => { if (r.Data) per[r.Data] = r; });
  for (let i = 29; i >= 0; i--) g.push(spostaGiorni(oggiK(), -i));
  const serie = c => g.map(k => ({ k, v: per[k] && n(per[k][c]) > 0 ? n(per[k][c]) : null }));
  const S = { sonno: serie('Sonno (min)'), prof: serie('Sonno profondo (min)'), hrv: serie('HRV'), fc: serie('FC riposo'), notte: serie('Battito notturno') };
  const ult = s => { const q = s.filter(x => x.v != null).pop(); return q || null; }, media = s => { const q = s.slice(-15, -1).map(x => x.v).filter(x => x != null); return q.length ? q.reduce((a, b) => a + b, 0) / q.length : null; };
  const num = (t, s, fmt, extra) => { const u = ult(s), m = media(s); return tesseraN(t, u ? fmt(u.v) : '—', (u ? (u.k === oggiK() ? '' : dataBreve(u.k) + ' · ') : '') + (extra || '') + (m ? 'media 14 gg ' + fmt(m) : ''), { a: 'corpo' }); };
  const ore = x => oreMinuti(x), int = x => String(Math.round(x)), pf = ult(S.prof);
  main.innerHTML = `<div class="g g4">${num('Sonno', S.sonno, ore, pf ? 'profondo ' + ore(pf.v) + ' · ' : '')}${num('HRV', S.hrv, x => int(x) + ' ms')}${num('Battito a riposo', S.fc, int)}${num('Battito notturno', S.notte, int)}</div>
    <div class="g g2">${tessera('Sonno · 30 notti', lineaGiorni(S.sonno, 'var(--viola)', ore), { a: 'corpo' })}${tessera('Battito a riposo · 30 giorni', lineaGiorni(S.fc, 'var(--rosso)', int), { a: 'corpo' })}
    ${tessera('HRV · 30 giorni', lineaGiorni(S.hrv, 'var(--verde)', int), { a: 'corpo', dx: 'ms' })}${tessera('Battito notturno · 30 notti', lineaGiorni(S.notte, 'var(--blu)', int), { a: 'corpo' })}</div>
    <p class="sub">Dati dall'orologio, tramite il telefono.</p>`;
}
