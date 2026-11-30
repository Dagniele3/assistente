// v20 (SPEC v20 §5.5, mockup 130-137): pagine Cibo (Oggi, Settimana, Piani, Alimenti, Obiettivi) e le due sezioni della Spesa.
// I calcoli stanno in cibo.js (CIBO). Caricato prima di app.js.
/* global CIBO, dati, par, righe, salva, elimina, esc, n, $, $$, valoreCampo, oggiK, spostaGiorni, dataBreve, daChiave, giornoMese, pad, num1, toast, nuovoId, salvaParametri, api, sincronizza, pianificaSync, giorniRev, giorniCambiati, cartaBilancio, calcPeso, collegaBilancio, bottonePenna, selettoreMese, collegaMese, nomeMese, vistaSpesa, LISTA_SPESA, SETTIMANA, normalizza, inSpesa */

const SCHEDE_CIBO = [['cibo', 'Oggi'], ['settimana', 'Settimana'], ['piano', 'Piani'], ['alimenti', 'Alimenti'], ['peso', 'Peso'], ['obiettivi', '⚙ Obiettivi'], ['controlli', '']];
const stCibo = { sel: null, modo: 'sostituisci', scelta: '', grammi: '', tolta: null, offD: null, altro: false, cerca: '', piano: '', giorno: -1, cella: null, al: '', off: null, offQ: '', piatto: null, copia: null };
let ciboIndice = null;
function script21() { return Number((dati && dati.versione) || 0) >= 21; }
function script20() { return Number((dati && dati.versione) || 0) >= 20; }
function schedeCibo(attiva) {
  return `<nav class="schede-fin">${SCHEDE_CIBO.filter(s => s[1]).map(s => `<a href="#/${s[0]}" class="${s[0] === attiva || (s[0] === 'settimana' && attiva === 'controlli') ? 'attiva' : ''}">${s[0] === 'obiettivi' ? '⚙<span class="solo-largo"> Obiettivi</span>' : s[1]}</a>`).join('')}</nav>`;
}
/** Dati per il motore (rifatti solo quando cambia qualcosa). */
function datiCibo() {
  if (ciboIndice && ciboIndice.rev === giorniRev && ciboIndice.dati === dati && ciboIndice.par === dati.parametri) return ciboIndice.D;
  const p = Object.assign({}, dati.parametri);
  ['Cibo dal', 'Diario dal', 'Rotazione dal', 'Gradino dal'].forEach(x => { p[x] = String(valoreCampo(p[x], 'date') || '').slice(0, 10); });
  const D = { alimenti: righe('Alimenti'), piatti: righe('Piatti'), piani: righe('Piani'), calendario: righe('Calendario piani'), giorni: righe('Cibo giorni'), storico: righe('Storico cibo'),
    uscite: righe('Uscite'), scheda: righe('Scheda'), peso: righe('Peso'), mangiato: righe('Mangiato'), par: p };
  ciboIndice = { rev: giorniRev, dati, par: dati.parametri, D };
  return D;
}
const it0 = v => Math.round(v).toLocaleString('it-IT', { useGrouping: 'always' });
const segno = v => (Math.round(v) < 0 ? '−' : '+') + Math.abs(Math.round(v));
const misura = v => Math.round(v.g) + ' g';
function scriviCibo(ops) { ops.forEach(o => { if (o.tipo === 'elimina') elimina(o.scheda, o.id); else salva(o.scheda, o.valori, o.id); }); }
function puoCibo() { if (script21()) return true; toast('Serve lo script del foglio versione 21: non salvato'); return false; }
function rifai(vista, main, query) { const y = window.scrollY; vista(main, query); window.scrollTo(0, y); }
function nonAttivo() {
  const D = datiCibo();
  if (!script21()) return '<div class="avviso-box">Le pagine del cibo si accendono con lo script del foglio versione 21 (per ora si guardano soltanto).</div>';
  if (!D.piani.length) return '<div class="avviso-box">Nessun piano ancora: <a href="#/piano">crea il Piano 1</a>.</div>';
  return CIBO.dal(D) ? '' : '<div class="avviso-box">Il piano è spento: scegli da che giorno parte in <a href="#/obiettivi">⚙ Obiettivi</a>.</div>';
}
function barraT(nome, v, rif, colore) {
  return `<div class="macro-riga"><div class="budget-testa"><span>${nome}</span><span class="num"><strong>${Math.round(v)}</strong>/${Math.round(rif)} g</span></div>
    <div class="barra-mutuo sottile"><span style="width:${Math.min(100, rif ? v / rif * 100 : 0)}%;background:${colore}"></span></div></div>`;
}
function tornaSi(main) { $$('[data-par]', main).forEach(i => { i.onchange = () => { if (puoCibo()) salvaParametri({ [i.dataset.par]: i.value }, 'Salvato').then(() => pianificaSync(300)); }; }); }

// ───────── Oggi (v21: diario del mangiato; il piano è un suggerimento) ─────────

const kcalVoce = v => Math.round(v.t.kcal);
const mancano = (v, ob, u) => { const d = Math.round(ob) - Math.round(v); return d >= 0 ? 'mancano ' + it0(d) + u : '<span class="testo-giallo">+' + it0(-d) + u + ' oltre</span>'; };
function barraD(nome, v, rif, colore) {
  return `<div class="macro-riga"><div class="budget-testa"><span>${nome} <small class="piccolo cb-manca">${mancano(v, rif, '')}</small></span><span class="num"><strong>${it0(v)}</strong>/${it0(rif)} g</span></div>
    <div class="barra-mutuo sottile"><span style="width:${Math.min(100, rif ? v / rif * 100 : 0)}%;background:${colore}"></span></div></div>`;
}
const barreD = (t, o) => barraD('Prot', t.p, o.p, '#5fd3b0') + barraD('Carb', t.c, o.c, '#6ea8ff') + barraD('Grassi', t.g, o.g, '#ffcf5a');

function vistaCibo(main, query) {
  const oggi = oggiK(), D = datiCibo(), k = (query && CIBO.data(query.get('giorno'))) || oggi;
  const d = CIBO.diario(D, k), g = d.g, i = d.info, tg = CIBO.target(D, i.obiettivo), min = spostaGiorni(oggi, -28), max = spostaGiorni(oggi, 1), s = stCibo;
  if (s.sel && s.sel.k !== k) s.sel = null;
  if (s.tolta && s.tolta.k !== k) s.tolta = null;
  const scrivibile = d.nuovo && d.attivo && k <= oggi && k >= min, pianoMod = d.attivo && k >= oggi, domani = k > oggi;
  const avviso = !d.attivo ? (CIBO.dal(D) && k < CIBO.dal(D) ? 'Giorno prima della partenza del piano: non conta.' : '') : !d.nuovo ? 'Come da piano, prima del diario: si guarda soltanto.' : domani ? 'Domani: per ora solo il suggerimento del piano.' : '';
  const pannello = m => s.sel && s.sel.m === m ? `<div class="cb-intera">${s.sel.tipo === 'piano' ? pannelloVoce(D, g) : pannelloDiario(D, d, tg)}</div>` : '';
  const righeMom = CIBO.MOMENTI.map(m => {
    const mv = d.nuovo && !domani ? d.voci.filter(v => v.m === m) : d.nuovo ? [] : g.voci.filter(v => v.m === m), pv = g.voci.map((x, j) => ({ x, j })).filter(z => z.x.m === m);
    const on = d.nuovo && mv.some(v => v.origine === 'piano'), pre = m === g.pre ? '<span class="cb-pre">PRE</span>' : m === g.post ? '<span class="cb-pre">POST</span>' : '';
    return `<div class="cb-mp"><div><div class="cb-riga"><strong>${m}</strong>${mv.length ? `<span class="num piccolo">${it0(mv.reduce((t, v) => t + v.t.kcal, 0))}</span>` : ''}${scrivibile ? `<button type="button" class="chip chip-piccolo cb-dx testo-accento" data-agg="${m}">＋<span class="solo-largo"> aggiungi</span></button>` : ''}</div>
        ${mv.map(v => `<div class="cb-riga cb-man"><button type="button" class="cb-voce ${s.sel && s.sel.id && s.sel.id === v.id ? 'on' : ''}" ${scrivibile && v.id ? `data-man="${esc(v.id)}"` : 'disabled'}><span>${esc(v.voce)} ${misura(v)}</span><span class="num">${kcalVoce(v)}</span></button>${scrivibile && v.id ? `<button type="button" class="lucchetto" data-via="${esc(v.id)}" aria-label="Togli ${esc(v.voce)}">✕</button>` : ''}</div>`).join('') || '<p class="piccolo">' + (domani ? '—' : 'niente segnato') + '</p>'}</div>
      <div><div class="cb-riga">${pre}${d.nuovo && pv.length && scrivibile ? `<button type="button" class="chip chip-piccolo ${on ? 'attivo' : ''}" data-copia-m="${m}" aria-pressed="${on}">✓<span class="solo-largo"> come da piano</span></button>` : ''}${pianoMod ? `<button type="button" class="lucchetto chiuso cb-dx testo-accento" data-piu="${m}" aria-label="Aggiungi al piano in ${m}">＋</button>` : ''}</div>
        ${pv.map(z => `<button type="button" class="cb-voce ${s.sel && s.sel.tipo === 'piano' && s.sel.j === z.j ? 'on' : ''}" ${pianoMod ? `data-voce="${z.j}"` : 'disabled'}><span>${esc(z.x.voce)} ${misura(z.x)}</span><span class="num">${kcalVoce(z.x)}</span></button>`).join('') || '<p class="piccolo">vuoto</p>'}</div>${pannello(m)}</div>`;
  }).join('');
  const et = k === oggi ? 'oggi' : dataBreve(k);
  main.innerHTML = `
    <div class="testata"><h1>Cibo</h1><span class="piccolo">${et}</span></div>${schedeCibo('cibo')}${nonAttivo()}
    <div class="cb-diario">
      <div class="carta">
        <div class="chips">${['A', 'R'].map(t => `<button type="button" class="chip ${i.tipo === t ? 'attivo' : ''}" data-tipo="${t}">${t === 'A' ? 'A allenamento' : 'R riposo'}</button>`).join('')}
          <button type="button" class="chip ${i.bonus ? 'chip-giallo' : ''}" id="cb-bonus">⛰ ${i.bonus ? '+' + i.bonus + ' kcal ✕' : '＋ bonus'}</button></div>
        ${i.tipo === 'A' ? `<div class="chips"><span class="piccolo" style="align-self:center">Mi alleno:</span>${['mattina', 'pomeriggio', 'sera'].map(f => `<button type="button" class="chip chip-piccolo ${i.fascia === f ? 'attivo' : ''}" data-fascia="${f}">${f}</button>`).join('')}</div>` : ''}
        <div class="etichetta"><span>Come sono messo</span><span class="cb-giorni">${k > min ? `<a class="bottone piccolo-b" href="#/cibo?giorno=${spostaGiorni(k, -1)}" aria-label="Giorno prima">‹</a>` : ''} ${et} ${k < max ? `<a class="bottone piccolo-b" href="#/cibo?giorno=${spostaGiorni(k, 1)}" aria-label="Giorno dopo">›</a>` : ''}</span></div>
        <div class="riga-anello">${anelloCibo(domani && d.nuovo ? 0 : d.kcal, i.obiettivo, true)}<div class="corpo-anello">${barreD(domani && d.nuovo ? { p: 0, c: 0, g: 0 } : d.tot, tg)}</div></div>
        <div class="piccolo" style="margin-top:6px">${esc(i.piano || 'nessun piano')} · gradino +${i.gradino}</div>
        ${tg.pmax && d.tot.p > tg.pmax ? `<div class="piccolo testo-giallo">proteine sopra il massimo (${tg.pmax} g): solo un avviso</div>` : ''}
        ${d.manca.length ? `<div class="piccolo testo-giallo">⚠ non sono negli Alimenti: ${esc(d.manca.join(', '))}</div>` : ''}
      </div>
      <div class="carta">${avviso ? `<p class="piccolo">${avviso}</p>` : ''}${d.attivo ? `<div class="cb-mp cb-testa"><div class="etichetta">Mangiato</div><div class="etichetta"><span>Piano<span class="solo-largo"> · suggerimento</span></span></div></div>${righeMom}` : ''}
        ${s.tolta ? `<div class="piccolo" style="margin-top:8px">Tolta: <button type="button" class="chip chip-piccolo" id="cb-rimetti">↺ ${esc(s.tolta.v.voce)} ${misura(s.tolta.v)}</button></div>` : ''}</div></div>${bottonePenna()}`;

  const Q = () => rifai(vistaCibo, main, query);
  const scelta = (cosa, v) => { if (!puoCibo()) return; salva('Cibo giorni', { 'Data': k, 'Cosa': cosa, 'Voce': v, 'Annullato': false }, CIBO.idEcc(k, cosa)); Q(); };
  $$('[data-tipo]', main).forEach(b => { b.onclick = () => scelta('tipo', b.dataset.tipo); });
  $$('[data-fascia]', main).forEach(b => { b.onclick = () => scelta('fascia', b.dataset.fascia); });
  $('#cb-bonus', main).onclick = () => scelta('bonus', i.bonus ? 'no' : 'si');
  const apriP = sel => { Object.assign(s, { sel: Object.assign({ k }, sel), modo: sel.piu ? 'aggiungi' : 'sostituisci', scelta: '', grammi: '', altro: false, cerca: '', offD: null }); Q(); const p = $('#cb-pannello'); if (p) p.scrollIntoView({ block: 'nearest' }); };
  $$('[data-agg]', main).forEach(b => { b.onclick = () => { apriP({ tipo: 'diario', m: b.dataset.agg }); const c = $('#cb-cerca'); if (c && innerWidth >= 900) c.focus(); }; });
  $$('[data-man]', main).forEach(b => { b.onclick = () => { const v = d.voci.find(z => z.id === b.dataset.man); apriP({ tipo: 'diario', m: v.m, id: v.id }); s.scelta = v.voce; s.grammi = String(v.g); Q(); }; });
  $$('[data-voce]', main).forEach(b => { b.onclick = () => apriP({ tipo: 'piano', m: g.voci[Number(b.dataset.voce)].m, j: Number(b.dataset.voce) }); });
  $$('[data-piu]', main).forEach(b => { b.onclick = () => apriP({ tipo: 'piano', m: b.dataset.piu, j: -1, piu: b.dataset.piu }); });
  $$('[data-via]', main).forEach(b => { b.onclick = () => { if (!puoCibo()) return; const v = d.voci.find(z => z.id === b.dataset.via); scriviCibo([CIBO.rigaMangiato(k, v, v.origine, true)]); s.tolta = { k, v }; s.sel = null; Q(); }; });
  const rim = $('#cb-rimetti', main);
  if (rim) rim.onclick = () => { if (!puoCibo()) return; scriviCibo([CIBO.rigaMangiato(k, s.tolta.v, s.tolta.v.origine, false)]); s.tolta = null; Q(); };
  $$('[data-copia-m]', main).forEach(b => { b.onclick = () => {
    if (!puoCibo()) return;
    const m = b.dataset.copiaM, acceso = b.getAttribute('aria-pressed') !== 'true', camb = acceso ? [] : CIBO.copiateCambiate(D, k, m);
    if (camb.length && !confirm('Hai cambiato ' + camb.map(v => v.voce).join(', ') + '. Togliere lo stesso le voci copiate dal piano?')) return;
    scriviCibo(CIBO.opsComeDaPiano(D, k, m, acceso));
    s.sel = s.tolta = null;
    Q();
  }; });
  if (s.sel && s.sel.tipo === 'piano') collegaPannello(main, D, g, Q);
  else if (s.sel) collegaDiario(main, D, d, tg, Q);
}

// ── aggiungere o cambiare una voce del diario ──

function anteprima(D, d, tg) {
  const s = stCibo, gr = n(s.grammi);
  if (!s.scelta || !(gr > 0)) return '';
  const t = CIBO.nutri(D, { voce: s.scelta, tipo: CIBO.tipoVoce(D, { Voce: s.scelta }), g: gr }).t, era = s.sel.id ? d.voci.find(v => v.id === s.sel.id) : null;
  const ob = { kcal: d.info.obiettivo, p: tg.p, c: tg.c, g: tg.g }, q = ['kcal', 'p', 'c', 'g'];
  const resta = z => { const r = Math.round(ob[z] - d.tot[z] + (era ? era.t[z] : 0) - t[z]); return r >= 0 ? it0(r) : `<span class="testo-giallo">+${it0(-r)} oltre</span>`; };
  const piano = d.g.voci.filter(v => v.m === s.sel.m), par = piano.length ? CIBO.pareggia(D, s.scelta, piano) : [];
  return `${par.length ? `<div class="chips">${par.map(o => `<button type="button" class="chip chip-piccolo chip-giallo" data-pari="${o.gr}">per fare come ${esc(o.voce)} ${Math.round(o.qui)} g: ${o.gr} g</button>`).join('')}</div>` : ''}
    <table class="cb-ante"><tr><th></th><th class="n">kcal</th><th class="n">P</th><th class="n">C</th><th class="n">G</th></tr>
    <tr><td>${esc(s.scelta)} ${it0(gr)} g</td>${q.map(z => `<td class="n"><b>${it0(t[z])}</b></td>`).join('')}</tr>
    <tr class="testo-accento"><td>peso sul giorno</td>${q.map(z => `<td class="n">${ob[z] > 0 ? Math.round(t[z] / ob[z] * 100) + '%' : '—'}</td>`).join('')}</tr>
    <tr class="testo-verde"><td>poi restano</td>${q.map(z => `<td class="n">${resta(z)}</td>`).join('')}</tr></table>`;
}
function trovatiDiario(D) {
  const s = stCibo, o = s.offD, rec = !s.cerca.trim() ? CIBO.recenti(D, 12).map(r => ({ voce: r.voce, g: Math.round(r.g), piatto: r.tipo === 'piatto' })) : [], l = rec.length ? rec : cercaVoci(D, s.cerca.trim());
  return `${rec.length ? '<div class="piccolo">usati di recente</div>' : ''}<div class="chips">${l.map(x => `<button type="button" class="chip chip-piccolo ${s.scelta === x.voce ? 'attivo' : ''}" data-scegli="${esc(x.voce)}" data-g="${x.g}">${x.piatto ? '🥣 ' : ''}${esc(x.voce)}${rec.length ? ' ' + x.g + ' g' : ''}</button>`).join('') || '<span class="piccolo">niente nei tuoi alimenti e piatti</span>'}</div>
    ${s.cerca.trim().length > 1 ? '<button type="button" class="piccolo-b" id="cb-off">cerca su Open Food Facts</button>' : ''}
    ${!o ? '' : o.attesa ? '<p class="piccolo">cerco…</p>' : o.errore ? `<p class="piccolo testo-giallo">${esc(o.errore)}</p>` : o.l.map((x, j) => `<button type="button" class="cb-voce" data-off="${j}"><span>${esc(x.nome)} <small>${esc(x.conf || '')}</small></span><span class="num">${Math.round(x.kcal)} <small>/100 g</small></span></button>`).join('') || '<p class="piccolo">Nessun risultato.</p>'}`;
}
function pannelloDiario(D, d, tg) {
  const s = stCibo;
  return `<div class="carta cb-foglio" id="cb-pannello"><div class="etichetta"><span>${esc(s.sel.m)} · ${s.sel.id ? 'cambia i grammi' : 'aggiungi al diario'}</span><button type="button" class="lucchetto chiuso" id="cb-chiudi" aria-label="Chiudi">✕</button></div>
    ${s.sel.id ? '' : `<div class="riga-aggiungi"><input id="cb-cerca" placeholder="cerca un alimento o un piatto…" autocomplete="off" value="${esc(s.cerca)}"></div><div id="cb-trovati">${trovatiDiario(D)}</div>`}
    ${s.scelta ? `<label class="campo-riga">${esc(s.scelta)} (g)<input id="cb-g" inputmode="decimal" class="corto-g" value="${esc(s.grammi)}"></label>` : ''}
    <div id="cb-ante">${anteprima(D, d, tg)}</div>${s.scelta ? `<button type="button" class="primario largo-tutto" id="cb-ok">${s.sel.id ? 'Salva i grammi' : 'Salva nel diario'}</button>` : ''}</div>`;
}
function collegaDiario(main, D, d, tg, Q) {
  const s = stCibo, p = $('#cb-pannello', main);
  if (!p) return;
  $('#cb-chiudi', p).onclick = () => { s.sel = null; Q(); };
  const c = $('#cb-cerca', p), gi = $('#cb-g', p), ok = $('#cb-ok', p);
  const pari = () => $$('[data-pari]', p).forEach(b => { b.onclick = () => { s.grammi = b.dataset.pari; if (gi) gi.value = s.grammi; ante(); }; });
  const ante = () => { $('#cb-ante', p).innerHTML = anteprima(D, d, tg); pari(); };
  const trovati = () => {
    $$('[data-scegli]', p).forEach(b => { b.onclick = () => { s.scelta = b.dataset.scegli; s.grammi = b.dataset.g; Q(); }; });
    const o = $('#cb-off', p);
    if (o) o.onclick = async () => {
      const t = s.cerca.trim(), sel = s.sel;
      s.offD = { attesa: true }; Q();
      let esito;
      try { esito = { l: await cercaOFF(t) }; } catch (e) { esito = { errore: 'Ricerca non riuscita: serve la rete (' + (e.message || e) + ')' }; }
      if (s.sel !== sel) return;
      s.offD = esito;
      if (location.hash.indexOf('#/cibo') === 0) Q();
    };
    $$('[data-off]', p).forEach(b => { b.onclick = () => {
      if (!puoCibo()) return;
      const o2 = s.offD.l[Number(b.dataset.off)], x = CIBO.ind(D), gia = x.al[CIBO.norm(o2.nome)];
      if (!gia || !CIBO.vero(gia['Corretto a mano'])) salvaOFF(x, o2, () => {});
      Object.assign(s, { scelta: gia ? String(gia.Nome) : o2.nome, grammi: String((gia && n(gia['Porzione (g)'])) || 100), offD: null, al: '' });
      Q();
    }; });
  };
  trovati(); pari();
  if (c) c.oninput = () => { s.cerca = c.value; s.offD = null; $('#cb-trovati', p).innerHTML = trovatiDiario(D); trovati(); };
  if (gi) gi.oninput = () => { s.grammi = gi.value; ante(); };
  if (ok) ok.onclick = () => {
    const gr = n(s.grammi), era = s.sel.id ? d.voci.find(v => v.id === s.sel.id) : null;
    if (!puoCibo()) return;
    if (!(gr > 0 && gr < 5000)) { toast('Grammi non validi'); return; }
    if (!era && s.sel.id) { s.sel = null; Q(); return; }
    const v = era ? Object.assign({}, era, { g: gr }) : { id: nuovoId(), m: s.sel.m, voce: s.scelta, tipo: CIBO.tipoVoce(D, { Voce: s.scelta }), g: gr };
    scriviCibo([CIBO.rigaMangiato(d.k, v, era ? era.origine : 'mio', false)]);
    s.sel = s.tolta = null;
    Q();
  };
}
function anelloCibo(v, ob, conMancano) {
  const r = 42, c = 2 * Math.PI * r, f = ob > 0 ? Math.min(1, v / ob) : 0, d = Math.round(ob) - Math.round(v), y = conMancano ? 46 : 52;
  return `<svg class="anello" viewBox="0 0 100 100" role="img" aria-label="${it0(v)} di ${it0(ob)} kcal"><circle cx="50" cy="50" r="${r}" fill="none" stroke="rgba(90,200,255,.15)" stroke-width="9"/>
    <circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--accento)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 50 50)"/>
    <text x="50" y="${y}" text-anchor="middle" font-size="18" font-weight="700" fill="var(--testo)">${it0(v)}</text><text x="50" y="${y + 13}" text-anchor="middle" font-size="8.5" fill="var(--testo-2)">di ${it0(ob)} kcal</text>
    ${conMancano ? `<text x="50" y="72" text-anchor="middle" font-size="8.5" fill="${d < 0 ? 'var(--giallo)' : 'var(--testo-2)'}">${d < 0 ? '+' + it0(-d) + ' oltre' : 'mancano ' + it0(d)}</text>` : ''}</svg>`;
}
/** Nomi di alimenti e piatti che contengono il testo cercato. */
function cercaVoci(D, testo) {
  const x = CIBO.ind(D), q = CIBO.norm(testo), tutti = Object.keys(x.piatti).map(p => ({ voce: String(x.piatti[p][0].Piatto), piatto: true })).concat(Object.keys(x.al).map(a => ({ voce: String(x.al[a].Nome), a: x.al[a] })));
  return tutti.filter(v => !q || CIBO.norm(v.voce).indexOf(q) >= 0).sort((a, b) => a.voce.localeCompare(b.voce)).slice(0, 12)
    .map(v => Object.assign(v, { g: v.piatto ? Math.round(CIBO.pesoPiatto(D, v.voce)) : n(v.a['Porzione (g)']) || 100 }));
}
function pannelloVoce(D, d) {
  const s = stCibo, v = s.sel.piu ? null : d.voci[s.sel.j];
  if (!s.sel.piu && !v) return '';
  const m = s.sel.piu || v.m, eq = v && v.tipo !== 'piatto' ? CIBO.equivalenti(D, v.voce, v.g) : [], a = v && CIBO.ind(D).al[CIBO.norm(v.voce)];
  const guida = a && CIBO.GUIDA[CIBO.norm(a.Gruppo)], nomi = { c: 'carboidrati', p: 'proteine', g: 'grassi' };
  const chips = v ? [['sostituisci', '⇄ Sostituisci'], ['aggiungi', '＋ Aggiungi'], ['togli', '− Togli'], ['grammi', 'grammi']] : [];
  let corpo = '';
  if (s.modo === 'aggiungi' || (s.modo === 'sostituisci' && (!eq.length || s.cerca))) {
    corpo = `<div class="riga-aggiungi"><input id="cb-cerca" placeholder="cerca un alimento o un piatto…" autocomplete="off" value="${esc(s.cerca)}"></div><div id="cb-trovati">${trovatiHtml(D)}</div>
      ${s.scelta ? `<label class="campo-riga">${esc(s.scelta)} (g)<input id="cb-g" inputmode="decimal" class="corto-g" value="${esc(s.grammi)}"></label>` : ''}`;
  } else if (s.modo === 'sostituisci') {
    corpo = `<div class="piccolo">${guida ? `stessi ${nomi[guida]} (${Math.round(v.t[guida])} g), grammi già calcolati` : 'stessi grammi'}</div><div class="tabella-scorre"><table class="cb-eq"><tr><th></th><th class="n">g</th><th class="n">kcal</th><th class="n">P</th><th class="n">C</th><th class="n">G</th></tr>
      ${eq.slice(0, 10).map(e => `<tr data-eq="${esc(e.voce)}" data-g="${e.gr}" class="${s.scelta === e.voce ? 'on' : ''}"><td>${s.scelta === e.voce ? '◉' : '○'} ${esc(e.voce)}</td><td class="n"><b>${e.gr}</b></td>${['kcal', 'p', 'c', 'g'].map(z => `<td class="n">${segno(e['d' + z])}</td>`).join('')}</tr>`).join('')}</table></div>
      <button type="button" class="piccolo-b" id="cb-altro-al">altro alimento…</button>`;
  } else if (s.modo === 'grammi') corpo = `<label class="campo-riga">${esc(v.voce)} (g)<input id="cb-g" inputmode="decimal" class="corto-g" value="${esc(s.grammi || Math.round(v.g))}"></label>`;
  else corpo = `<p>Togliere <b>${esc(v.voce)}</b> da ${m.toLowerCase()}?</p>`;
  const altri = CIBO.rotazione(D).length > 1;
  return `<div class="carta cb-foglio" id="cb-pannello"><div class="etichetta"><span>✎ Piano · ${esc(m)}${v ? ' · ' + esc(v.voce) + ' ' + misura(v) : ''}</span><button type="button" class="lucchetto chiuso" id="cb-chiudi" aria-label="Chiudi">✕</button></div>
    ${chips.length ? `<div class="chips">${chips.map(c => `<button type="button" class="chip ${s.modo === c[0] ? 'attivo' : ''}" data-modo="${c[0]}">${c[1]}</button>`).join('')}</div>` : ''}${corpo}
    <p class="piccolo">Cambia il suggerimento da ora, ogni ${CIBO.SETT[CIBO.ds(s.sel.k)].toLowerCase()} (e la spesa). Il diario già scritto non cambia.</p>
    ${altri ? `<label class="campo-riga"><span><input type="checkbox" id="cb-altro" ${s.altro ? 'checked' : ''}> anche nell'altro piano</span></label>` : ''}
    <button type="button" class="primario largo-tutto" id="cb-ok">Cambia il piano</button></div>`;
}
function trovatiHtml(D) {
  const l = cercaVoci(D, stCibo.cerca);
  return l.length ? `<div class="chips">${l.map(x => `<button type="button" class="chip chip-piccolo ${stCibo.scelta === x.voce ? 'attivo' : ''}" data-scegli="${esc(x.voce)}" data-g="${x.g}">${x.piatto ? '🥣 ' : ''}${esc(x.voce)}</button>`).join('')}</div>`
    : '<p class="piccolo">Nessuno: aggiungilo in <a href="#/alimenti">Alimenti</a>.</p>';
}
function collegaPannello(main, D, d, R) {
  const s = stCibo, p = $('#cb-pannello', main);
  if (!p) return;
  const v = s.sel.piu ? null : d.voci[s.sel.j], k = s.sel.k, m = s.sel.piu || v.m;
  $('#cb-chiudi', p).onclick = () => { s.sel = null; R(); };
  $$('[data-modo]', p).forEach(b => { b.onclick = () => { s.modo = b.dataset.modo; s.scelta = s.grammi = s.cerca = ''; R(); }; });
  $$('[data-eq]', p).forEach(b => { b.onclick = () => { s.scelta = b.dataset.eq; s.grammi = b.dataset.g; R(); }; });
  const aa = $('#cb-altro-al', p), c = $('#cb-cerca', p), al = $('#cb-altro', p);
  function leggiG() { const g = $('#cb-g', p); if (g) s.grammi = g.value; }
  if (aa) aa.onclick = () => { s.cerca = ' '; R(); };
  const scegli = () => $$('[data-scegli]', p).forEach(b => { b.onclick = () => { s.scelta = b.dataset.scegli; s.grammi = b.dataset.g; R(); }; });
  scegli();
  if (c) c.oninput = () => { s.cerca = c.value || ' '; $('#cb-trovati', p).innerHTML = trovatiHtml(D); scegli(); };
  if (al) al.onchange = () => { s.altro = al.checked; };
  $('#cb-ok', p).onclick = () => {
    leggiG();
    const g = n(s.grammi), cosa = s.modo;
    if (!puoCibo()) return;
    if ((cosa === 'sostituisci' || cosa === 'aggiungi') && !s.scelta) { toast('Scegli un alimento'); return; }
    if (cosa !== 'togli' && !(g > 0 && g < 5000)) { toast('Grammi non validi'); return; }
    const mod = { cosa, m, voce: v ? v.voce : '', nuova: s.scelta, g, ecc: v && cosa !== 'aggiungi' ? v.ecc : '', era: v && cosa !== 'aggiungi' ? v.era : '', eid: v ? v.eid : '' };
    modificaPiano(D, k, d.info.piano, mod, s.altro);
    s.sel = null;
    R();
  };
}
/** "Da ora nel piano" (con "anche nell'altro piano"): righe di Piani, e via l'eccezione di oggi sulla stessa voce. */
function modificaPiano(D, k, piano, mod, altro) {
  const senza = [], piani = [piano].concat(altro ? CIBO.rotazione(D).filter(p => CIBO.norm(p) !== CIBO.norm(piano)) : []);
  let ops = [];
  piani.forEach(p => { const r = CIBO.opsPiano(D, k, p, mod, nuovoId); if (!r.trovata) senza.push(p); ops = ops.concat(r.ops); });
  if (mod.ecc) ops = ops.concat(CIBO.opsGiorno(k, Object.assign({}, mod, { cosa: mod.ecc === 'aggiungi' ? 'togli' : 'annulla' })));
  scriviCibo(ops);
  toast(senza.length ? (senza.indexOf(piano) >= 0 ? 'Voce non trovata nel piano' : 'Salvato. In ' + senza.join(', ') + ' quella voce non c\'è') : 'Salvato nel piano');
}

// ───────── Settimana ─────────

function vistaSettimanaCibo(main, query) {
  const D = datiCibo(), oggi = oggiK(), k = (query && CIBO.data(query.get('giorno'))) || oggi, s = CIBO.settimana(D, k, oggi), tg = CIBO.target(D, s.n ? s.obiettivo / s.n : 0);
  const max = Math.max(1, ...s.giorni.map(g => Math.max(g.kcal, g.kcalPiano, g.obiettivo))), vd = (dati.cibo || {}).verdetto;
  const barre = `<div class="carta"><div class="etichetta"><span>${giornoMese(s.lun)} – ${giornoMese(spostaGiorni(s.lun, 6))} · ${esc(s.piano || '—')}</span><span class="cb-giorni"><a class="bottone piccolo-b" href="#/settimana?giorno=${spostaGiorni(s.lun, -7)}" aria-label="Settimana prima">◀</a> <a class="bottone piccolo-b" href="#/settimana?giorno=${spostaGiorni(s.lun, 7)}" aria-label="Settimana dopo">▶</a></span></div>
    ${s.nuova ? `<div class="riga-anello">${anelloCibo(s.kcal, s.obiettivo, true)}<div class="corpo-anello">${barreD(s.tot, s.obM)}</div></div><div class="piccolo">mangiato fino a ${oggi < s.lun ? 'ora' : oggi > spostaGiorni(s.lun, 6) ? 'domenica' : 'oggi'} / obiettivo della settimana</div>` : ''}
    <div class="cb-barre">${s.giorni.map(g => `<a href="#/cibo?giorno=${g.k}"><span>${!g.attivo || g.futuro ? '—' : g.vuoto ? '<span class="testo-giallo">vuoto</span>' : it0(g.kcal)}</span>${g.bonus ? `<span class="testo-giallo">+${g.bonus}⛰</span>` : ''}<span class="cb-coppia"><u style="bottom:${Math.round(g.obiettivo / max * 90)}px"></u>${s.nuova && g.attivo ? `<i class="piano" style="height:${Math.round(g.kcalPiano / max * 90)}px"></i>` : ''}<i class="${g.k === oggi ? 'oggi' : g.k < oggi ? 'passato' : ''}" style="height:${g.attivo && !g.vuoto && !g.futuro ? Math.round(g.kcal / max * 90) : 2}px"></i></span><span><b class="${g.tipo === 'A' ? 'testo-accento' : ''}">${g.tipo}</b> ${CIBO.SETT[CIBO.ds(g.k)].slice(0, 3)}</span></a>`).join('')}</div>
    ${s.nuova ? '<div class="piccolo"><span class="quadratino" style="background:#5b6470"></span>piano <span class="quadratino" style="background:var(--accento)"></span>mangiato · <span class="testo-giallo">┅</span> obiettivo</div>' : ''}
    <div class="cb-riga" style="margin-top:10px">${s.nuova ? `<span class="piccolo">${s.chiusi ? s.chiusi + (s.chiusi === 1 ? ' giorno chiuso' : ' giorni chiusi') + ' e segnati' : 'nessun giorno chiuso e segnato'}${s.vuoti ? ' · ' + s.vuoti + (s.vuoti === 1 ? ' vuoto, non contato' : ' vuoti, non contati') : ''}</span>` : `<strong class="num">${it0(s.kcal)}</strong><span class="piccolo">/ ${it0(s.obiettivo)} kcal${s.n && s.n < 7 ? ' · ' + s.n + ' giorni' : ''}</span>`}<span class="cb-dx ${s.stato === 'ok' ? 'testo-verde' : 'testo-giallo'}">${s.chiusi ? (s.stato === 'ok' ? '✓ ' : s.stato === 'sopra' ? '▲ ' : '▼ ') + segno(s.scarto) + '%' : ''}</span></div>
    ${s.nuova ? '' : barraT('Proteine al giorno', s.media.p, tg.p, '#5fd3b0') + barraT('Carboidrati', s.media.c, tg.c, '#6ea8ff') + barraT('Grassi', s.media.g, tg.g, '#ffcf5a')}</div>`;
  main.innerHTML = `<div class="testata"><h1>Settimana</h1><span class="chips" style="margin:0"><a class="chip attivo" href="#/settimana">Settimana</a><a class="chip" href="#/controlli">Mese</a></span></div>${schedeCibo('settimana')}${nonAttivo()}
    <div class="cb-due"><div>${barre}${CIBO.dal(D) ? verdettoHtml(D, vd) : ''}</div><div class="carta"><div class="etichetta"><span>Micro · media della settimana</span><span>LARN</span></div>${s.micro.filter(m => !m.tetto).map(microHtml).join('')}
      <div class="piccolo" style="margin-top:8px">Tetti (non superare)</div>${s.micro.filter(m => m.tetto).map(microHtml).join('')}
      ${s.inc.length || s.manca.length ? `<div class="testo-giallo piccolo" style="margin-top:6px">⚠ dati incompleti: ${esc(s.inc.concat(s.manca).join(', '))}</div>` : ''}</div></div>`;
  const a = $('#cb-su-annulla', main);
  if (a) a.onclick = async () => {
    try { const r = await api('widget', { tipo: 'gradinoAnnulla' }); toast(r.esito === 'annullato' ? 'Gradino annullato' : 'Non si può più annullare'); sincronizza(); } catch (e) { toast('Non riuscito (serve la rete): ' + (e.message || e)); }
  };
}
function microHtml(m) {
  const c = m.stato === 'ok' ? 'verde' : m.stato === 'basso' ? 'giallo' : m.stato === 'sopra' ? 'rosso' : '', dec = m.rif && m.rif < 20 ? 1 : 0, f = v => v.toLocaleString('it-IT', { maximumFractionDigits: dec, useGrouping: 'always' });
  return `<div class="cb-micro"><b class="testo-${c}">${{ ok: '✓', basso: '▲', sopra: '✕' }[m.stato] || '·'}</b><span class="cb-mn">${m.nome}</span><span class="cb-mb"><i style="width:${m.rif ? Math.min(100, m.v / m.rif * 100) : 0}%;background:var(--${c || 'bordo'})"></i></span><span class="piccolo num">${f(m.v)} / ${m.rif ? f(m.rif) : '—'} ${m.unita}</span></div>`;
}
const righeGradinoTesto = l => l.map(r => `${r.voce} +${r.g} g${r.momento && r.modo !== 'aumenta' ? ' (' + r.momento.toLowerCase() + ')' : ''}`).join(' · ');
function verdettoHtml(D, vd) {
  const prev = CIBO.verdetto(D, spostaGiorni(CIBO.lunedi(oggiK()), 7)), su = vd && vd.su, dl = prev.delta == null ? '' : `media 7 gg ${num1.format(prev.prima)} → ${num1.format(prev.media)} kg: <b>${prev.delta < 0 ? '−' : '+'}${Math.abs(prev.delta).toFixed(2).replace('.', ',')} kg/sett</b>${prev.bassa ? ' (soglia +' + String(prev.bassa).replace('.', ',') + ')' : ''}`;
  if (su) return `<div class="carta bordo-verde"><div class="etichetta"><span>Regola dei gradini</span><span>applicato ${giornoMese(su.dal)}</span></div><div class="cb-riga"><span class="grande testo-verde">▲ Gradino +${su.dopo}</span><button type="button" class="piccolo-b cb-dx" id="cb-su-annulla">Annulla</button></div>
    <div class="riga2">${esc(righeGradinoTesto(vd.righe || []))}${vd.kcal ? ' = ' + segno(vd.kcal) + ' kcal al giorno' : ''}</div><div class="piccolo">si annulla fino a domenica ${giornoMese(spostaGiorni(su.lun, 6))}</div></div>`;
  const g = prev.gradino + 1, piano = CIBO.pianoDi(D, oggiK()), righeG = CIBO.righeGradino(D, piano, g);
  return `<div class="carta ${prev.esito === 'su' ? 'bordo-verde' : ''}"><div class="etichetta"><span>Regola dei gradini</span><span>${prev.pesate} pesate su 7</span></div>
    <div class="grande ${prev.esito === 'su' ? 'testo-verde' : prev.esito === 'fermo' ? 'testo-giallo' : ''}" style="font-size:22px">${prev.esito === 'su' ? '▲ ' : prev.esito === 'fermo' ? '✋ ' : ''}${esc(prev.testo)}</div>
    <div class="riga2">${dl}</div><div class="piccolo">previsione: il verdetto è lunedì ${giornoMese(prev.lun)}${prev.esito === 'su' ? ', si applica da solo' : ''}</div>
    ${prev.esito === 'su' && righeG.length ? `<div class="piccolo">${esc(righeGradinoTesto(righeG))} = ${segno(CIBO.kcalGradino(D, piano, g))} kcal</div>` : ''}
    ${vd && vd.ultimo ? `<div class="piccolo">ultimo verdetto (${giornoMese(vd.ultimo.lun)}): ${esc(vd.ultimo.testo)}</div>` : ''}</div>`;
}

// ───────── Mese (al posto di Controlli) ─────────

function vistaControlli(main, query) {
  const D = datiCibo(), oggi = oggiK(), mese = (query && query.get('mese')) || oggi.slice(0, 7), d0 = daChiave(mese + '-01'), gm = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
  const gg = [];
  for (let d = 1; d <= gm; d++) { const x = CIBO.diario(D, mese + '-' + pad(d)); gg.push({ d, k: x.k, kcal: x.kcal, p: x.tot.p, ob: x.info.obiettivo, ok: x.attivo && x.k <= oggi && !x.vuoto, vuoto: x.attivo && x.k < oggi && x.vuoto }); }
  const pas = gg.filter(g => g.ok), tot = pas.reduce((s, g) => s + g.kcal, 0), prev = pas.reduce((s, g) => s + g.ob, 0), tp = CIBO.target(D, 0).p, nel = pas.filter(g => Math.abs(g.kcal - g.ob) <= g.ob * 0.1).length;
  const pesi = calcPeso().misure.filter(m => m.data >= mese + '-01' && m.data <= mese + '-31');
  main.innerHTML = `<div class="testata"><h1>Mese</h1><span class="chips" style="margin:0"><a class="chip" href="#/settimana">Settimana</a><a class="chip attivo" href="#/controlli">Mese</a></span></div>${schedeCibo('controlli')}${nonAttivo()}
    <div style="margin:0 0 10px">${selettoreMese('controlli', mese)}</div>
    <div class="carta"><div class="griglia-3"><div><div class="piccolo">kcal</div><div class="grande num">${it0(tot)}</div><div class="piccolo">di ${it0(prev)} previste</div></div>
      <div><div class="piccolo">giorni nel range</div><div class="grande num testo-verde">${nel}/${pas.length}</div><div class="piccolo">±10%</div></div>
      <div><div class="piccolo">proteine medie</div><div class="grande num">${pas.length ? Math.round(pas.reduce((s, g) => s + g.p, 0) / pas.length) : '—'} g</div><div class="piccolo">obiettivo ${tp}</div></div></div>
      <div class="calendario">${'<span></span>'.repeat((d0.getDay() + 6) % 7)}${gg.map(g => `<a href="#/cibo?giorno=${g.k}" class="cal ${!g.ok ? '' : Math.abs(g.kcal - g.ob) <= g.ob * 0.1 ? 'nel' : g.kcal > g.ob ? 'sopra' : 'sotto'} ${g.k === oggi ? 'oggi' : ''}">${g.d}${g.vuoto ? '·' : ''}</a>`).join('')}</div>
      <p class="piccolo"><span class="quadratino" style="background:var(--verde)"></span>nell'obiettivo <span class="quadratino" style="background:var(--giallo)"></span>sopra <span class="quadratino" style="background:var(--accento)"></span>sotto · il punto = giorno vuoto, non contato</p>
      <div class="budget-testa"><span>Peso</span><strong class="num">${pesi.length > 1 ? num1.format(pesi[0].kg) + ' → ' + num1.format(pesi[pesi.length - 1].kg) + ' kg' : '—'}</strong></div></div>${cartaBilancio()}`;
  collegaMese(main);
}

// ───────── Piani ─────────

function vistaPiano(main, query) {
  const D = datiCibo(), nomi = CIBO.nomiPiani(D), oggi = oggiK();
  if (!nomi.some(p => p === stCibo.piano)) stCibo.piano = CIBO.pianoDi(D, oggi) || nomi[0] || '';
  if (stCibo.giorno < 0) stCibo.giorno = CIBO.ds(oggi);
  const P = stCibo.piano, lun = CIBO.lunedi(oggi), stretto = innerWidth < 900;
  // il piano com'è, senza eccezioni e senza storico: così si vede ciò che si sta modificando
  const E = Object.assign({}, D, { giorni: [], storico: [], uscite: [], calendario: [{ 'Lunedì': lun, Piano: P }], par: Object.assign({}, D.par, { 'Cibo dal': '2000-01-01', 'Gradino dal': '' }) });
  const gg = CIBO.SETT.map((_, j) => CIBO.giornata(E, spostaGiorni(lun, j)));
  const cella = (d, j, m) => { const v = d.voci.filter(x => x.m === m); return `${m === d.pre ? '<span class="cb-pre">PRE</span> ' : m === d.post ? '<span class="cb-pre">POST</span> ' : ''}${v.map(x => esc(x.voce) + ' ' + misura(x)).join(stretto ? ' · ' : ', ') || '<span class="testo-accento">＋</span>'}`; };
  const tot = d => `<b>${it0(d.tot.kcal)}</b> /${it0(d.info.obiettivo)}`;
  const griglia = !P ? '' : stretto
    ? `<div class="carta"><div class="etichetta"><span>${esc(P)} · ${CIBO.SETT[stCibo.giorno]}</span></div><div class="cb-sette">${gg.map((d, j) => `<button type="button" class="${j === stCibo.giorno ? 'on' : ''}" data-g="${j}">${CIBO.SETT[j].slice(0, 3)}<b class="${d.info.tipo === 'A' ? 'testo-accento' : ''}">${d.info.tipo}</b>${it0(d.tot.kcal)}</button>`).join('')}</div>
      ${CIBO.MOMENTI.map(m => `<button type="button" class="cb-cella-tel" data-cella="${stCibo.giorno}|${m}"><strong>${m}</strong><span class="piccolo">${cella(gg[stCibo.giorno], stCibo.giorno, m)}</span></button>`).join('')}</div>`
    : `<div class="carta tabella-scorre"><div class="etichetta"><span>${esc(P)} · settimana</span><span>tocca una casella per cambiarla</span></div><table class="cb-gr"><tr><th></th>${gg.map((d, j) => `<th>${CIBO.SETT[j].slice(0, 3)} <b class="${d.info.tipo === 'A' ? 'testo-accento' : ''}">${d.info.tipo}</b> <small>${d.info.tipo === 'A' ? d.info.fascia : ''}</small></th>`).join('')}</tr>
      ${CIBO.MOMENTI.map(m => `<tr><td>${m}</td>${gg.map((d, j) => `<td class="toccabile" data-cella="${j}|${m}">${cella(d, j, m)}</td>`).join('')}</tr>`).join('')}
      <tr><td>Totale</td>${gg.map(d => `<td>${tot(d)}<br>P${Math.round(d.tot.p)} C${Math.round(d.tot.c)} G${Math.round(d.tot.g)}</td>`).join('')}</tr></table></div>`;
  let cal = '';
  for (let j = 0, l = lun; j < 8; j++, l = spostaGiorni(l, 7)) { const q = CIBO.pianoDi(D, l), mano = CIBO.ind(D).cal[l]; cal += `<div class="cb-riga cb-linea"><span>${giornoMese(l)} – ${giornoMese(spostaGiorni(l, 6))}</span><span class="cb-dx">${nomi.map(p => `<button type="button" class="chip chip-piccolo ${p === q ? 'attivo' : ''}" data-cal="${l}" data-p="${esc(p)}">${esc(p)}</button>`).join(' ')}${mano ? ` <button type="button" class="lucchetto chiuso" data-cal="${l}" data-p="" title="Torna alla rotazione">↺</button>` : ''}</span></div>`; }
  const max = CIBO.gradinoMax(D, P);
  let grad = '';
  for (let g = 1; g <= max + 1; g++) {
    const l = righe('Piani').filter(r => CIBO.norm(r.Piano) === CIBO.norm(P) && n(r.Gradino) === g);
    grad += `<div class="cb-linea"><div class="cb-riga"><b class="testo-accento">+${g}</b>${l.length ? `<span class="cb-dx num">${segno(CIBO.kcalGradino(D, P, g))} kcal</span>` : '<span class="piccolo">vuoto</span>'}<button type="button" class="lucchetto chiuso testo-accento ${l.length ? '' : 'cb-dx'}" data-gr="${g}">＋</button></div>
      ${l.map(r => `<div class="cb-riga piccolo">${esc(r.Voce)} +${n(r.Grammi)} g · ${CIBO.norm(r.Modo) === 'aumenta' ? 'dove c\'è' : 'aggiunto'}${r.Momento ? ' · ' + esc(String(r.Momento).toLowerCase()) : ''}${r.Giorno ? ' · ' + esc(r.Giorno) : ''}${r.Quando ? ' · ' + esc(r.Quando) : ''}<button type="button" class="lucchetto cb-dx" data-togli-riga="${esc(r.ID)}" aria-label="Togli">✕</button></div>`).join('')}</div>`;
  }
  main.innerHTML = `<div class="testata"><h1>Piani</h1><span class="piccolo">nel foglio</span></div>${schedeCibo('piano')}${script21() ? '' : nonAttivo()}
    <div class="chips">${nomi.map(p => `<button type="button" class="chip ${p === P ? 'attivo' : ''}" data-piano="${esc(p)}">${esc(p)}</button>`).join('')}<button type="button" class="chip" id="cb-nuovo">＋ Nuovo</button>${P ? '<button type="button" class="chip" id="cb-duplica">⧉ Duplica</button>' : ''}</div>
    ${stCibo.cella ? cellaHtml(D, P) : ''}${griglia}${P ? `<div class="cb-due"><div class="carta"><div class="etichetta"><span>Calendario piani</span><span>rotazione ${esc(CIBO.rotazione(D).join(' ⇄ '))}</span></div>${cal}${copiaHtml(D)}</div>
      <div class="carta"><div class="etichetta"><span>Gradini di ${esc(P)}</span><span>ora: +${CIBO.gradino(D, oggi)}</span></div>${grad}</div></div>` : ''}`;
  const R = () => rifai(vistaPiano, main, query);
  $$('[data-piano]', main).forEach(b => { b.onclick = () => { stCibo.piano = b.dataset.piano; stCibo.cella = null; R(); }; });
  $$('[data-g]', main).forEach(b => { if (b.parentNode.className === 'cb-sette') b.onclick = () => { stCibo.giorno = Number(b.dataset.g); stCibo.cella = null; R(); }; });
  $$('[data-cella]', main).forEach(b => { b.onclick = () => { const x = b.dataset.cella.split('|'); stCibo.cella = { g: Number(x[0]), m: x[1], gr: 0 }; R(); const e = $('#cb-cella'); if (e) e.scrollIntoView({ block: 'nearest' }); }; });
  $$('[data-gr]', main).forEach(b => { b.onclick = () => { stCibo.cella = { g: -1, m: 'Colazione', gr: Number(b.dataset.gr) }; R(); const e = $('#cb-cella'); if (e) e.scrollIntoView({ block: 'nearest' }); }; });
  $$('[data-togli-riga]', main).forEach(b => { b.onclick = () => { if (puoCibo() && confirm('Togliere questa riga dal piano?')) { elimina('Piani', b.dataset.togliRiga); R(); } }; });
  $$('[data-cal]', main).forEach(b => { b.onclick = () => { if (!puoCibo()) return; if (b.dataset.p) salva('Calendario piani', { 'Lunedì': b.dataset.cal, 'Piano': b.dataset.p }, CIBO.idCal(b.dataset.cal)); else elimina('Calendario piani', CIBO.idCal(b.dataset.cal)); R(); }; });
  const nome = (t, d) => { const x = (prompt(t, d) || '').trim(); if (!x) return ''; if (/[,|=]/.test(x) || /^[+\-@]/.test(x) || nomi.some(p => CIBO.norm(p) === CIBO.norm(x))) { toast('Nome già usato o non valido'); return ''; } return x; };
  $('#cb-nuovo', main).onclick = () => { if (!puoCibo()) return; const x = nome('Nome del piano nuovo', 'Piano ' + (nomi.length + 1)); if (x) { salva('Piani', { 'Piano': x, 'Giorno': '', 'Momento': 'Colazione', 'Tipo voce': 'alimento', 'Voce': primoAlimento(D), 'Grammi': 100, 'Quando': '', 'Gradino': 0, 'Modo': 'aggiungi' }); stCibo.piano = x; R(); } };
  const du = $('#cb-duplica', main);
  if (du) du.onclick = () => { if (!puoCibo()) return; const x = nome('Nome della copia di ' + P, P + ' bis'); if (x) { scriviCibo(CIBO.opsDuplica(D, P, x, nuovoId)); stCibo.piano = x; toast('Piano copiato: ora si modifica'); R(); } };
  if (stCibo.cella) collegaCella(main, D, P, R);
  collegaCopia(main, D, R);
}
function primoAlimento(D) { const x = CIBO.ind(D).al, k = Object.keys(x)[0]; return k ? String(x[k].Nome) : 'Latte'; }
const QUANDO = [['', 'sempre'], ['A', 'solo giorni A'], ['R', 'solo giorni R'], ['A sera', 'A di sera o pomeriggio'], ['A mattina', 'A di mattina'], ['non A sera', 'tutti tranne A di sera']];
/** Righe del piano di una casella (o di un gradino): si vedono tutte, con i giorni in cui valgono. */
function cellaHtml(D, P) {
  const c = stCibo.cella, g = c.g >= 0 ? CIBO.SETT[c.g] : '', l = righe('Piani').filter(r => CIBO.norm(r.Piano) === CIBO.norm(P) && n(r.Gradino) === c.gr && (c.gr ? true : CIBO.norm(r.Momento) === CIBO.norm(c.m) && (!r.Giorno || CIBO.norm(r.Giorno) === CIBO.norm(g))));
  const sel = (nome, v, op) => `<select data-k="${nome}">${op.map(o => `<option value="${esc(o[0])}" ${String(v || '') === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  const riga = r => `<div class="cb-mod" data-riga="${esc(r ? r.ID : '')}"><input list="cb-voci" data-k="Voce" value="${esc(r ? r.Voce : '')}" placeholder="alimento o piatto"><input data-k="Grammi" inputmode="decimal" class="corto-g" value="${r && n(r.Grammi) ? n(r.Grammi) : ''}" placeholder="g">
    ${sel('Giorno', r ? r.Giorno : c.gr ? '' : g, [['', 'tutti i giorni']].concat(CIBO.SETT.map(x => [x, x])))}${sel('Quando', r ? r.Quando : '', QUANDO)}
    ${c.gr ? sel('Momento', r ? r.Momento : '', [['', 'ogni momento']].concat(CIBO.MOMENTI.map(x => [x, x]))) : ''}${sel('Modo', r ? r.Modo : c.gr ? 'aumenta' : 'aggiungi', c.gr ? [['aumenta', 'aumenta dove c\'è'], ['aggiungi', 'aggiungi']] : [['aggiungi', 'si somma'], ['sostituisci momento', 'al posto del resto']])}
    ${r ? `<button type="button" class="piccolo-b" data-via="${esc(r.ID)}" aria-label="Togli">✕</button>` : '<button type="button" class="piccolo-b primario" id="cb-agg">Aggiungi</button>'}</div>`;
  return `<div class="carta cb-foglio" id="cb-cella"><div class="etichetta"><span>${esc(P)} · ${c.gr ? 'gradino +' + c.gr : g + ' · ' + c.m}</span><button type="button" class="lucchetto chiuso" id="cb-cella-x" aria-label="Chiudi">✕</button></div>
    ${l.map(riga).join('')}${riga(null)}<datalist id="cb-voci">${Object.values(CIBO.ind(D).piatti).map(p => `<option value="${esc(p[0].Piatto)}">piatto</option>`).join('')}${Object.values(CIBO.ind(D).al).map(a => `<option value="${esc(a.Nome)}">`).join('')}</datalist>
    <p class="piccolo">"tutti i giorni": cambiandola cambia in tutta la settimana. Un piatto senza grammi vale intero.</p></div>`;
}
function collegaCella(main, D, P, R) {
  const c = stCibo.cella, e = $('#cb-cella', main);
  $('#cb-cella-x', e).onclick = () => { stCibo.cella = null; R(); };
  const leggi = b => { const v = {}; $$('[data-k]', b).forEach(i => { v[i.dataset.k] = i.value.trim ? i.value.trim() : i.value; }); v.Grammi = n(v.Grammi) || ''; return v; };
  const valida = v => {
    const x = CIBO.ind(D), q = CIBO.norm(v.Voce), piatto = !x.al[q] && !!x.piatti[q];
    if (!x.al[q] && !piatto) { toast('"' + v.Voce + '" non è negli Alimenti né nei Piatti'); return null; }
    if (!piatto && !(n(v.Grammi) > 0 && n(v.Grammi) < 5000)) { toast('Scrivi i grammi'); return null; }
    if (c.gr && CIBO.norm(v.Modo) === 'aggiungi' && !v.Momento) { toast('Scegli il momento'); return null; }
    return Object.assign({ 'Piano': P, 'Momento': c.gr ? v.Momento : c.m, 'Gradino': c.gr, 'Tipo voce': piatto ? 'piatto' : 'alimento' }, v);
  };
  $$('[data-riga]', e).forEach(b => { if (b.dataset.riga) $$('[data-k]', b).forEach(i => { i.onchange = () => { const v = puoCibo() && valida(leggi(b)); if (v) salva('Piani', v, b.dataset.riga); R(); }; }); });
  $$('[data-via]', e).forEach(b => { b.onclick = () => { if (puoCibo()) { elimina('Piani', b.dataset.via); R(); } }; });
  $('#cb-agg', e).onclick = () => { const v = puoCibo() && valida(leggi($('[data-riga=""]', e))); if (v) { salva('Piani', v); R(); } };
}
function copiaHtml(D) {
  const c = stCibo.copia;
  if (!c) return '<div class="azioni"><button type="button" class="piccolo-b" id="cb-copia">⧉ Copia periodo…</button></div>';
  const l = c.da && c.a && c.verso && c.fino && c.da <= c.a && c.verso <= c.fino ? CIBO.copiaPeriodo(D, c.da, c.a, c.verso, c.fino) : [], camb = l.filter(x => x.piano !== x.prima || !x.mano);
  return `<div class="cb-copia"><b>⧉ Copia periodo</b><div class="griglia-2">${[['da', 'dal'], ['a', 'al'], ['verso', 'copia dal'], ['fino', 'al']].map(x => `<label class="campo">${x[1]}<input type="date" data-copia="${x[0]}" value="${esc(c[x[0]] || '')}"></label>`).join('')}</div>
    ${l.length ? `<div class="piccolo">${l.map(x => `${giornoMese(x.lun)} <b>${esc(x.piano)}</b>${x.mano && x.piano !== x.prima ? ` <span class="testo-giallo">(era ${esc(x.prima)}, a mano)</span>` : ''}`).join(' · ')}</div>` : '<div class="piccolo">scegli le quattro date per vedere l\'anteprima</div>'}
    <div class="azioni"><button type="button" class="primario piccolo-b" id="cb-copia-ok" ${camb.length ? '' : 'disabled'}>Copia ${l.length} settimane</button><button type="button" class="piccolo-b" id="cb-copia-no">Annulla</button></div></div>`;
}
function collegaCopia(main, D, R) {
  const a = $('#cb-copia', main);
  if (a) a.onclick = () => { stCibo.copia = {}; R(); };
  $$('[data-copia]', main).forEach(i => { i.onchange = () => { stCibo.copia[i.dataset.copia] = i.value; R(); }; });
  const no = $('#cb-copia-no', main), ok = $('#cb-copia-ok', main);
  if (no) no.onclick = () => { stCibo.copia = null; R(); };
  if (ok) ok.onclick = () => { if (!puoCibo()) return; const c = stCibo.copia, l = CIBO.copiaPeriodo(D, c.da, c.a, c.verso, c.fino); l.forEach(x => salva('Calendario piani', { 'Lunedì': x.lun, 'Piano': x.piano }, CIBO.idCal(x.lun))); stCibo.copia = null; toast(l.length + ' settimane copiate'); R(); };
}

// ───────── Alimenti e piatti ─────────

/** Lista base: si scarica solo quando serve (è nella cache dell'app). */
function listaBase() {
  if (window.ALIMENTI_BASE) return Promise.resolve(window.ALIMENTI_BASE);
  return new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'alimenti-base.js'; s.onload = () => ok(window.ALIMENTI_BASE); s.onerror = () => ko(new Error('lista non scaricata')); document.head.appendChild(s); });
}
const CAMPI_AL = [['Kcal', 'kcal'], ['Proteine (g)', 'prot'], ['Carboidrati (g)', 'carb'], ['Grassi (g)', 'grassi']];
function vistaAlimenti(main, query) {
  const D = datiCibo(), x = CIBO.ind(D), q = CIBO.norm(stCibo.cerca), tutti = Object.values(x.al).sort((a, b) => String(a.Nome).localeCompare(String(b.Nome))), l = tutti.filter(a => !q || CIBO.norm(a.Nome).indexOf(q) >= 0);
  const a = stCibo.al ? righe('Alimenti').find(z => z.ID === stCibo.al) : null;
  const campo = (k, t, v) => `<label class="campo">${t}<input data-al="${esc(k)}" inputmode="decimal" value="${v === '' || v == null ? '' : esc(String(v).replace('.', ','))}"></label>`;
  const scheda = !a ? '' : `<div class="carta cb-foglio" id="cb-al"><div class="etichetta"><span>${esc(a.Nome)}</span><button type="button" class="lucchetto chiuso" id="cb-al-x" aria-label="Chiudi">✕</button></div>
    <div class="piccolo">fonte: ${esc(a.Fonte || 'mio')}${a['Corretto a mano'] === true ? ' → <span class="testo-giallo">corretto a mano (vince sempre)</span>' : ''} · per 100 g</div>
    <div class="griglia-4">${CAMPI_AL.map(c => campo(c[0], c[1], a[c[0]])).join('')}</div>
    <div class="griglia-2"><label class="campo">Gruppo<select data-al="Gruppo">${CIBO.GRUPPI.map(g => `<option ${CIBO.norm(a.Gruppo) === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>${campo('Porzione (g)', 'Porzione tipica (g)', a['Porzione (g)'])}${campo('Confezione (g)', 'Confezione (g)', a['Confezione (g)'])}<label class="campo">Confezione (nome)<input data-al="Confezione (nome)" value="${esc(a['Confezione (nome)'] || '')}" placeholder="es. bottiglia da 1 L"></label></div>
    <label class="campo-riga"><span><input type="checkbox" data-al="Dispensa" ${CIBO.vero(a.Dispensa) ? 'checked' : ''}> di dispensa (non in spesa ogni giorno)</span></label>
    <details><summary class="piccolo">Micro per 100 g ▾</summary><div class="griglia-3">${CIBO.MICRO.map(m => campo(m[1], m[1], a[m[1]])).join('')}</div></details>
    <div class="azioni"><button type="button" class="primario piccolo-b" id="cb-al-ok">Salva</button>${a['Corretto a mano'] === true && a['Codice fonte'] ? '<button type="button" class="piccolo-b" id="cb-al-fonte">↺ valori della fonte</button>' : ''}<button type="button" class="piccolo-b testo-rosso" id="cb-al-via">Elimina</button></div></div>`;
  const p = stCibo.piatto, piatti = Object.values(x.piatti);
  const formP = !p ? '' : `<div class="cb-foglio carta"><label class="campo">Nome del piatto<input id="cb-p-nome" value="${esc(p.nome)}" ${p.vecchio ? 'disabled' : ''}></label>${p.righe.map((r, j) => `<div class="cb-mod"><input list="cb-al-l" data-pr="${j}" data-c="a" value="${esc(r.a)}" placeholder="alimento"><input class="corto-g" inputmode="decimal" data-pr="${j}" data-c="g" value="${esc(r.g)}" placeholder="g"><button type="button" class="piccolo-b" data-pr-via="${j}">✕</button></div>`).join('')}<datalist id="cb-al-l">${tutti.map(z => `<option value="${esc(z.Nome)}">`).join('')}</datalist>
    <div class="azioni"><button type="button" class="piccolo-b" id="cb-p-piu">＋ ingrediente</button><button type="button" class="primario piccolo-b" id="cb-p-ok">Salva</button><button type="button" class="piccolo-b" id="cb-p-no">Annulla</button>${p.vecchio ? '<button type="button" class="piccolo-b testo-rosso" id="cb-p-via">Elimina</button>' : ''}</div></div>`;
  const off = stCibo.off;
  main.innerHTML = `<div class="testata"><h1>Alimenti</h1><span class="piccolo">${tutti.length} · valori per 100 g</span></div>${schedeCibo('alimenti')}${script21() ? '' : nonAttivo()}
    <div class="cb-due"><div><div class="carta"><div class="etichetta">Cerca</div><form class="riga-aggiungi" id="cb-f"><input id="cb-q" value="${esc(stCibo.cerca)}" placeholder="cerca…" autocomplete="off"><button class="primario" type="submit">Open Food Facts</button></form>
      ${off ? (off.errore ? `<p class="piccolo testo-giallo">${esc(off.errore)}</p>` : off.attesa ? '<p class="piccolo">cerco…</p>' : `<div class="piccolo">Open Food Facts · "${esc(stCibo.offQ)}"</div>${off.l.map((o, j) => `<div class="cb-riga cb-linea"><span>${esc(o.nome)}<div class="piccolo">${esc(o.conf || '')}${o.micro < CIBO.MICRO.length ? ' <span class="testo-giallo">micro incompleti</span>' : ''}</div></span><span class="cb-dx num">${Math.round(o.kcal)} kcal</span><button type="button" class="piccolo-b" data-off="${j}">Salva</button></div>`).join('') || '<p class="piccolo">Nessun risultato.</p>'}`) : '<p class="piccolo">La lista sotto si filtra mentre scrivi; il pulsante cerca i prodotti confezionati in rete. Senza rete: solo i tuoi alimenti.</p>'}
      <div class="azioni"><button type="button" class="piccolo-b" id="cb-al-nuovo">＋ Alimento a mano</button>${tutti.length < 190 ? '<button type="button" class="piccolo-b" id="cb-base">⬇ Carica la lista base</button>' : ''}</div><p class="piccolo">Valori della lista base: USDA FoodData Central (pubblico dominio); carboidrati senza fibra, come le etichette italiane.</p></div>
      <div class="carta"><div class="etichetta"><span>Piatti</span><button type="button" class="lucchetto chiuso testo-accento" id="cb-p-nuovo">＋ nuovo</button></div>${formP}${piatti.map(z => { const v = CIBO.voceDa(D, 'Pranzo', z[0].Piatto, ''); return `<button type="button" class="cb-voce" data-piatto="${esc(z[0].Piatto)}"><span><b>${esc(z[0].Piatto)}</b> <small>${z.map(r => esc(r.Alimento) + ' ' + n(r.Grammi)).join(', ')}</small></span><span class="num">${it0(CIBO.nutri(D, v).t.kcal)}</span></button>`; }).join('') || (p ? '' : '<p class="piccolo">Un piatto = più ingredienti con un tocco solo.</p>')}</div></div>
      <div>${scheda}<div class="carta"><div class="etichetta"><span>I tuoi alimenti</span><span>${l.length}</span></div><div id="cb-lista">${listaAl(l)}</div></div></div></div>`;
  const R = () => rifai(vistaAlimenti, main, query);
  const apri = () => $$('[data-apri]', main).forEach(b => { b.onclick = () => { stCibo.al = b.dataset.apri; R(); const e = $('#cb-al'); if (e) e.scrollIntoView({ block: 'nearest' }); }; });
  apri();
  $('#cb-q', main).oninput = e => { stCibo.cerca = e.target.value; const f = CIBO.norm(stCibo.cerca); $('#cb-lista', main).innerHTML = listaAl(tutti.filter(z => CIBO.norm(z.Nome).indexOf(f) >= 0)); apri(); };
  $('#cb-f', main).onsubmit = async e => {
    e.preventDefault();
    const t = $('#cb-q', main).value.trim();
    if (t.length < 2) { toast('Scrivi almeno 2 lettere'); return; }
    stCibo.offQ = t; stCibo.off = { attesa: true }; R();
    try { stCibo.off = { l: await cercaOFF(t) }; } catch (err) { stCibo.off = { errore: 'Ricerca non riuscita: serve la rete (' + (err.message || err) + ')' }; }
    if (location.hash.indexOf('#/alimenti') === 0) R();
  };
  $$('[data-off]', main).forEach(b => { b.onclick = () => { if (puoCibo()) salvaOFF(x, stCibo.off.l[Number(b.dataset.off)], R); }; });
  const ba = $('#cb-base', main);
  if (ba) ba.onclick = async () => {
    if (!puoCibo()) return;
    ba.disabled = true; ba.textContent = 'Carico…';
    try { const r = await api('alimentiBase', { righe: await listaBase() }); toast(r.aggiunti + ' alimenti aggiunti'); await sincronizza(); } catch (e) { toast('Non riuscito (serve la rete): ' + (e.message || e)); }
    if (location.hash.indexOf('#/alimenti') === 0) R();
  };
  $('#cb-al-nuovo', main).onclick = () => {
    if (!puoCibo()) return;
    const nome = (prompt('Nome dell\'alimento', stCibo.cerca) || '').trim();
    if (!nome) return;
    if (x.al[CIBO.norm(nome)] || /^[=+\-@]/.test(nome)) { toast('C\'è già, o nome non valido'); return; }
    stCibo.al = salva('Alimenti', { 'Nome': nome, 'Per 100 g': true, 'Gruppo': 'altro', 'Fonte': 'mio', 'Usi': 0 }); R();
  };
  if (a) {
    $('#cb-al-x', main).onclick = () => { stCibo.al = ''; R(); };
    $('#cb-al-ok', main).onclick = () => {
      if (!puoCibo()) return;
      const v = {}; let valori = false;
      const nutr = CAMPI_AL.map(c => c[0]).concat(CIBO.MICRO.map(m => m[1]));
      $$('[data-al]', main).forEach(i => {
        const k = i.dataset.al, t = i.type === 'checkbox' ? i.checked : i.tagName === 'SELECT' || k === 'Confezione (nome)' ? i.value.trim() : i.value.trim() === '' ? '' : n(i.value);
        if (String(t) !== String(a[k] == null ? '' : a[k])) { v[k] = t; if (nutr.indexOf(k) >= 0) valori = true; }
      });
      if (valori && a.Fonte && a.Fonte !== 'mio') v['Corretto a mano'] = true;
      if (Object.keys(v).length) salva('Alimenti', v, a.ID);
      stCibo.al = ''; toast('Salvato'); R();
    };
    $('#cb-al-via', main).onclick = () => {
      const usi = righe('Piani').filter(r => CIBO.norm(r.Voce) === CIBO.norm(a.Nome)).length + righe('Piatti').filter(r => CIBO.norm(r.Alimento) === CIBO.norm(a.Nome)).length;
      if (puoCibo() && confirm(`Eliminare ${a.Nome}?` + (usi ? ` È usato in ${usi} righe di piani e piatti: lì non conterebbe più.` : ''))) { elimina('Alimenti', a.ID); stCibo.al = ''; R(); }
    };
    const f = $('#cb-al-fonte', main);
    if (f) f.onclick = async () => {
      if (String(a.Fonte) !== 'OFF') { const b = (await listaBase().catch(() => [])).find(z => String(z['Codice fonte']) === String(a['Codice fonte'])); if (!b) { toast('Valori della tabella non disponibili'); return; } const v = {}; CAMPI_AL.map(c => c[0]).concat(CIBO.MICRO.map(m => m[1])).forEach(k => { v[k] = b[k] == null ? '' : b[k]; }); salva('Alimenti', Object.assign(v, { 'Corretto a mano': false }), a.ID); R(); return; }
      try { const r = await fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(a['Codice fonte']) + '.json?fields=' + CAMPI_OFF), j = await r.json(); salva('Alimenti', Object.assign(valoriOFF(j.product), { 'Corretto a mano': false }), a.ID); R(); } catch (err) { toast('Serve la rete'); }
    };
  }
  const nuovoP = () => ({ nome: '', vecchio: '', righe: [{ a: '', g: '' }, { a: '', g: '' }] });
  $('#cb-p-nuovo', main).onclick = () => { stCibo.piatto = nuovoP(); R(); };
  $$('[data-piatto]', main).forEach(b => { b.onclick = () => { const z = x.piatti[CIBO.norm(b.dataset.piatto)]; stCibo.piatto = { nome: z[0].Piatto, vecchio: z[0].Piatto, righe: z.map(r => ({ a: r.Alimento, g: n(r.Grammi), id: r.ID })) }; R(); }; });
  if (p) {
    const leggi = () => { p.nome = p.vecchio || $('#cb-p-nome', main).value.trim(); $$('[data-pr]', main).forEach(i => { p.righe[Number(i.dataset.pr)][i.dataset.c] = i.value.trim(); }); };
    $('#cb-p-piu', main).onclick = () => { leggi(); p.righe.push({ a: '', g: '' }); R(); };
    $$('[data-pr-via]', main).forEach(b => { b.onclick = () => { leggi(); p.righe.splice(Number(b.dataset.prVia), 1); R(); }; });
    $('#cb-p-no', main).onclick = () => { stCibo.piatto = null; R(); };
    $('#cb-p-ok', main).onclick = () => {
      leggi();
      const r = p.righe.filter(z => z.a);
      if (!puoCibo()) return;
      if (!p.nome || /^[=+\-@]/.test(p.nome) || !r.length || r.some(z => !x.al[CIBO.norm(z.a)] || !(n(z.g) > 0)) || (!p.vecchio && (x.piatti[CIBO.norm(p.nome)] || x.al[CIBO.norm(p.nome)]))) { toast('Controlla nome (nuovo), alimenti (della lista) e grammi'); return; }
      const tenuti = r.map(z => z.id).filter(Boolean);
      (x.piatti[CIBO.norm(p.nome)] || []).forEach(z => { if (tenuti.indexOf(z.ID) < 0) elimina('Piatti', z.ID); });
      r.forEach(z => salva('Piatti', { 'Piatto': p.nome, 'Alimento': z.a, 'Grammi': n(z.g) }, z.id));
      stCibo.piatto = null; R();
    };
    const via = $('#cb-p-via', main);
    if (via) via.onclick = () => { if (puoCibo() && confirm('Eliminare il piatto ' + p.nome + '?')) { (x.piatti[CIBO.norm(p.nome)] || []).slice().forEach(z => elimina('Piatti', z.ID)); stCibo.piatto = null; R(); } };
  }
}
function listaAl(l) {
  return l.slice(0, 60).map(a => `<button type="button" class="cb-voce" data-apri="${esc(a.ID)}"><span>${esc(a.Nome)} <small>${esc(a.Gruppo || '')} · ${a['Corretto a mano'] === true || a.Fonte === 'mio' ? '<span class="testo-giallo">mio</span>' : esc(a.Fonte || 'mio')}${CIBO.vero(a.Dispensa) ? ' · dispensa' : ''}${CIBO.MICRO.some(m => a[m[1]] === '' || a[m[1]] == null) ? ' · <span class="testo-giallo">incompleti</span>' : ''}</small></span><span class="num">${Math.round(n(a.Kcal))} <small>P${Math.round(n(a['Proteine (g)']))} C${Math.round(n(a['Carboidrati (g)']))} G${Math.round(n(a['Grassi (g)']))}</small></span></button>`).join('') || '<p class="vuoto">Nessun alimento.</p>';
}
// Open Food Facts: gratis, senza chiave. I micro arrivano in grammi per 100 g.
const CAMPI_OFF = 'code,product_name,product_name_it,brands,quantity,product_quantity,nutriments';
const MAPPA_OFF = { 'Fibra (g)': ['fiber', 1], 'Calcio (mg)': ['calcium', 1e3], 'Ferro (mg)': ['iron', 1e3], 'Magnesio (mg)': ['magnesium', 1e3], 'Potassio (mg)': ['potassium', 1e3], 'Zinco (mg)': ['zinc', 1e3], 'Folati (µg)': ['vitamin-b9', 1e6], 'B12 (µg)': ['vitamin-b12', 1e6],
  'Vitamina C (mg)': ['vitamin-c', 1e3], 'Vitamina D (µg)': ['vitamin-d', 1e6], 'Omega-3 (g)': ['omega-3-fat', 1], 'Sodio (mg)': ['sodium', 1e3], 'Zuccheri (g)': ['sugars', 1], 'Saturi (g)': ['saturated-fat', 1] };
function valoriOFF(p) {
  const u = p.nutriments || {}, v = { 'Kcal': Math.round(n(u['energy-kcal_100g']) || n(u['energy_100g']) / 4.184), 'Proteine (g)': n(u.proteins_100g), 'Carboidrati (g)': n(u.carbohydrates_100g), 'Grassi (g)': n(u.fat_100g) };
  Object.keys(MAPPA_OFF).forEach(k => { const z = u[MAPPA_OFF[k][0] + '_100g']; v[k] = z === undefined || z === '' ? '' : Math.round(n(z) * MAPPA_OFF[k][1] * 100) / 100; });
  return v;
}
async function cercaOFF(t) {
  // la ricerca classica è spesso ferma (503): si cercano i codici col motore nuovo, poi i valori prodotto per prodotto
  const r = await fetch('https://search.openfoodfacts.org/search?langs=it&page_size=8&fields=code&q=' + encodeURIComponent(t));
  if (!r.ok) throw new Error('risposta ' + r.status);
  const h = (await r.json()).hits || [];
  const l = await Promise.all(h.map(x => fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(x.code) + '.json?fields=' + CAMPI_OFF).then(y => y.ok ? y.json() : null).catch(() => null)));
  const j = { products: l.filter(x => x && x.product).map(x => Object.assign({ code: x.code }, x.product)) };
  return (j.products || []).filter(p => (p.product_name_it || p.product_name) && p.nutriments && (p.nutriments['energy-kcal_100g'] || p.nutriments.energy_100g)).slice(0, 10).map(p => {
    const v = valoriOFF(p);
    return { nome: ((p.product_name_it || p.product_name) + (p.brands ? ' · ' + String(p.brands).split(',')[0] : '')).replace(/^[=+\-@]+/, '').slice(0, 80), conf: String(p.quantity || '').slice(0, 30), q: n(p.product_quantity), codice: String(p.code || ''), kcal: v.Kcal, valori: v, micro: CIBO.MICRO.filter(m => v[m[1]] !== '').length };
  });
}
function salvaOFF(x, o, R) {
  const gia = x.al[CIBO.norm(o.nome)];
  if (gia && CIBO.vero(gia['Corretto a mano'])) { toast('Già in lista e corretto a mano: non lo tocco'); return; }
  const v = Object.assign({ 'Nome': o.nome, 'Per 100 g': true, 'Gruppo': (gia && gia.Gruppo) || 'altro', 'Fonte': 'OFF', 'Codice fonte': o.codice, 'Usi': 0 }, o.valori);
  if (o.q > 0) { v['Confezione (g)'] = o.q; v['Confezione (nome)'] = 'da ' + (o.conf || o.q + ' g'); }
  stCibo.al = salva('Alimenti', v, gia ? gia.ID : undefined);
  toast('Salvato: controlla gruppo e porzione');
  R();
}

// ───────── Obiettivi ─────────

function vistaObiettivi(main) {
  const D = datiCibo(), nn = CIBO.SETT.filter(g => CIBO.ind(D).all[CIBO.norm(g)]).length, kA = CIBO.par(D, 'Kcal giorno allenamento', 2400), kR = CIBO.par(D, 'Kcal giorno riposo', 2200);
  const f = (p, t, u, def) => `<label class="campo-riga">${t}<span class="cb-riga"><input data-par="${esc(p)}" inputmode="decimal" class="corto-g" value="${esc(String(par(p) == null ? (def == null ? '' : def) : par(p)).replace('.', ','))}" placeholder="—"><span class="piccolo">${u}</span></span></label>`;
  main.innerHTML = `<div class="testata"><h1>Obiettivi</h1><span class="piccolo">nei Parametri del foglio</span></div>${schedeCibo('obiettivi')}${script21() ? '' : nonAttivo()}
    <div class="cb-due"><div><div class="carta"><div class="etichetta">Partenza</div><label class="campo-riga">Come da piano dal<input type="date" data-par="Cibo dal" value="${esc(CIBO.dal(D))}"></label><label class="campo-riga">Piani alternati<input data-par="Rotazione piani" value="${esc(par('Rotazione piani') || '')}" placeholder="${esc(CIBO.rotazione(D).join(', '))}"></label><label class="campo-riga">Rotazione dal lunedì<input type="date" data-par="Rotazione dal" value="${esc(String(valoreCampo(par('Rotazione dal'), 'date') || '').slice(0, 10))}"></label><p class="piccolo">I giorni prima restano vuoti.</p></div>
      <div class="carta"><div class="etichetta">Target</div>${f('Kcal giorno allenamento', '<span><b class="testo-accento">A</b> giorno di allenamento</span>', 'kcal')}${f('Kcal giorno riposo', '<span><b>R</b> riposo</span>', 'kcal')}
        <div class="campo-riga"><b>Settimana (${nn} A + ${7 - nn} R)</b><b class="num">${it0(kA * nn + kR * (7 - nn))} kcal</b></div>${f('Proteine min (g)', 'Proteine da', 'g')}${f('Proteine max (g)', 'a', 'g')}${f('Grassi min (g)', 'Grassi da', 'g')}${f('Grassi max (g)', 'a', 'g')}${f('Tolleranza settimana (%)', 'Tolleranza settimana', '%', 5)}</div>
      <div class="carta"><div class="etichetta">Bonus montagna</div>${f('Bonus montagna dislivello (m)', 'Dislivello da', 'm', 500)}${f('Bonus montagna (kcal)', 'Kcal in più', 'kcal', 400)}<p class="piccolo">Da solo quando l'uscita compare in Uscite (dopo averla fatta); prima, a mano dal giorno.</p></div></div>
      <div><div class="carta"><div class="etichetta">Gradini</div><label class="campo-riga">Gradino attuale<input id="cb-gradino" inputmode="numeric" class="corto-g" value="${CIBO.par(D, 'Gradino attuale', 0)}"></label>${f('Gradini: soglia bassa (kg)', '▲ su, se sotto (2 settimane)', 'kg/sett', 0.25)}${f('Gradini: soglia alta (kg)', '✋ fermo, se sopra (2 settimane)', 'kg/sett', 0.5)}${f('Gradini: soglia subito (kg)', '✋ fermo subito, se sopra', 'kg/sett', 0.8)}${f('Gradini: pesate minime', 'Pesate minime in 7 giorni', '', 3)}<p class="piccolo">Con meno pesate il gradino resta invariato.</p></div>
      <div class="carta"><div class="etichetta">Spesa di domani</div><div class="campo-riga">Giorni di spesa<span class="chips" style="margin:0">${[1, 3, 7].map(g => `<button type="button" class="chip ${CIBO.giorniSpesa(D) === g ? 'attivo' : ''}" data-gs="${g}">${g}</button>`).join('')}</span></div></div>
      <div class="carta"><div class="etichetta"><span>Fascia per giorno</span><span>nella Scheda</span></div>${CIBO.SETT.filter(g => CIBO.ind(D).all[CIBO.norm(g)]).map(g => `<label class="campo-riga">${g}<select data-fs="${g}">${['mattina', 'pomeriggio', 'sera'].map(z => `<option ${(CIBO.ind(D).fascia[CIBO.norm(g)] || 'sera') === z ? 'selected' : ''}>${z}</option>`).join('')}</select></label>`).join('') || '<p class="piccolo">Nessun giorno di allenamento nella Scheda.</p>'}</div>
      <div class="carta"><div class="etichetta">Riferimenti dei micro (LARN)</div><textarea data-par="Riferimenti micro" rows="4">${esc(par('Riferimenti micro') || '')}</textarea><p class="piccolo">al giorno; con % = percentuale delle kcal</p></div></div></div>${cartaBilancio(true)}`;
  tornaSi(main);
  const R = () => rifai(vistaObiettivi, main);
  $$('[data-gs]', main).forEach(b => { b.onclick = () => { if (puoCibo()) { salvaParametri({ 'Giorni di spesa': Number(b.dataset.gs) }, 'Salvato').then(() => pianificaSync(300)); R(); } }; });
  $('#cb-gradino', main).onchange = e => { const g = Math.round(n(e.target.value)); if (!puoCibo() || g < 0 || g > 20) { R(); return; } salvaParametri({ 'Gradino prima': CIBO.par(D, 'Gradino attuale', 0), 'Gradino attuale': g, 'Gradino dal': oggiK() }, 'Gradino +' + g + ' da oggi').then(() => pianificaSync(300)); };
  $$('[data-fs]', main).forEach(i => { i.onchange = () => { if (!puoCibo()) return; righe('Scheda').filter(e => e.Esercizio && CIBO.norm(e.Giorno) === CIBO.norm(i.dataset.fs)).forEach(e => salva('Scheda', { 'Fascia': i.value }, e.ID)); R(); }; });
}

// ───────── Spesa: due sezioni ─────────

const delPiano = x => String(x.ID || '').indexOf('PIA-') === 0;
/** Riquadro giallo "Per domani": voci scritte dallo script, modificabili; la dispensa è un gruppo chiuso in fondo. */
function perDomaniHtml() {
  const c = dati.cibo && dati.cibo.spesa, v = righe('Spesa').filter(x => x.Articolo && delPiano(x));
  if (!c && !v.length) return '';
  const da = c ? c.da : '', t = !c ? '' : c.giorni > 1 ? `Per ${c.giorni} giorni, da ${dataBreve(da)}` : `Per domani, ${dataBreve(da)}`;
  const x = CIBO.ind(datiCibo()).al, mia = {};
  righe('Spesa').forEach(s => { if (!delPiano(s) && inSpesa(s) && s.Preso !== true) mia[CIBO.norm(s.Articolo)] = 1; });
  return `<div class="carta cb-domani"><div class="cb-riga"><b class="testo-giallo">🍽 ${t || 'Per domani'}</b><span class="cb-dx piccolo">giorni <a href="#/obiettivi">${c ? c.giorni : 1}</a></span></div><div class="piccolo">dal piano, si rifà da solo · tocca una voce per cambiarla</div>
    <ul class="elenco">${v.sort((a, b) => (a.Preso === true) - (b.Preso === true)).map(s => `<li class="${s.Preso === true ? 'fatto' : ''}"><input type="checkbox" data-spunta="${esc(s.ID)}" ${s.Preso === true ? 'checked' : ''} aria-label="Preso"><button type="button" class="corpo cb-testo" data-cambia="${esc(s.ID)}"><div>${esc(s.Articolo)}</div><div class="sotto">${esc(s['Quantità'] || '')}</div></button><button type="button" class="chip chip-piccolo" data-elimina="${esc(s.ID)}">✕ ce l'ho</button></li>`).join('') || '<li class="vuoto">Niente da comprare.</li>'}</ul>
    ${c && c.dispensa.length ? `<details class="cb-disp"><summary>Di dispensa <span class="piccolo">· ${c.dispensa.length}, di solito li hai</span></summary>${c.dispensa.map(d => `<div class="cb-riga cb-linea"><span class="piccolo">${esc(d)}</span><button type="button" class="chip chip-piccolo cb-dx" data-serve="${esc(d)}" ${mia[CIBO.norm(d)] ? 'disabled' : ''}>${mia[CIBO.norm(d)] ? '✓ in La mia spesa' : '＋ mi serve'}</button></div>`).join('')}</details>` : ''}</div>`;
}
function collegaPerDomani(main, ridisegna) {
  $$('[data-cambia]', main).forEach(b => { b.onclick = () => {
    const s = righe('Spesa').find(x => x.ID === b.dataset.cambia), a = prompt('Articolo', s.Articolo);
    if (a === null || !a.trim()) return;
    const q = prompt('Quantità', s['Quantità'] || '');
    if (q === null) return;
    if ([a, q].some(t => /^[=+\-@]/.test(t.trim()))) { toast('Testo non valido'); return; }
    salva('Spesa', { 'Articolo': a.trim(), 'Quantità': q.trim() }, s.ID); ridisegna();
  }; });
  $$('[data-serve]', main).forEach(b => { b.onclick = () => {
    const c = righe('Spesa').find(x => !delPiano(x) && inSpesa(x) && CIBO.norm(x.Articolo) === CIBO.norm(b.dataset.serve));
    salva('Spesa', c ? { 'Preso': false, 'Aggiunto il': oggiK() } : { 'Articolo': b.dataset.serve, 'Quantità': '', 'Preso': false, 'Aggiunto il': oggiK() }, c ? c.ID : undefined);
    toast(b.dataset.serve + ': in La mia spesa'); ridisegna();
  }; });
}
