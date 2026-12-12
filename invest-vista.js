// v24 (SPEC v24 §5.14): voce INVESTIMENTI della web app. Le 8 viste (a pillola, come Finanze): Mercato, Settori e temi, Ricerca, Scheda titolo, Tesi e diario,
// Portafoglio e rischio, Simulatore, Contesto. I calcoli stanno in invest.js (INVEST, uguale a quello dello script); qui solo le pagine.
// Strumento di metodo: nessun "compra/vendi", nessuna analisi automatica. Caricato prima di app.js (usa le sue funzioni al momento della chiamata).
/* global dati, righe, par, esc, euro0, num1, n, oggiK, salva, toast, api, sincronizza, nuovoId, giornoMese, $, $$, INVEST, disegna, persisti, statoSync */

var SCHEDE_INVEST = [['investimenti', 'Mercato'], ['inv-settori', 'Settori e temi'], ['inv-ricerca', 'Ricerca'], ['inv-titolo', 'Scheda titolo'], ['inv-tesi', 'Tesi e diario'],
  ['inv-portafoglio', 'Portafoglio e rischio'], ['inv-simulatore', 'Simulatore'], ['inv-contesto', 'Contesto']];
var INV_DEFAULT = {
  indici: 'S&P 500|INDEXSP:.INX|indice;MSCI World (ETF)|LON:SWDA|indice;FTSE MIB|INDEXFTSE:FTSEMIB|indice;Stoxx 600|INDEXSTOXX:SXXP|indice;Oro (ETF GLD)|NYSEARCA:GLD|materia',
  settori: '', rendimenti: '3; 6; 8' };
var invStatoVista = { titolo: '', arco: 3, ord: 'ticker', desc: false, filtri: { crescita: '', pe: '', debito: '', andamento: '', settore: '', paese: '' }, tema: '' };

function script24() { return Number((dati && dati.versione) || 0) >= 24; }
function invElenco(txt) { return String(txt || '').split(';').map(x => x.split('|').map(y => y.trim())).filter(f => f[0] && f[1]).map(f => ({ nome: f[0], ticker: f[1], tipo: f[2] || '' })); }
function invDati() {
  const p = dati.parametri || {}, ind = invElenco(p['Indici'] || INV_DEFAULT.indici);
  return { posizioni: righe('Posizioni'), osservati: righe('Osservati'), universo: righe('Universo'), prezzi: righe('Prezzi'), bilanci: righe('Bilanci'), tesi: righe('Tesi'), diario: righe('Diario investimenti'),
    macro: righe('Macro'), eventi: righe('Eventi'), notizie: righe('Notizie'), par: p, indici: ind.filter(i => i.tipo !== 'materia'), materie: ind.filter(i => i.tipo === 'materia'),
    settori: invElenco(p['ETF settori e temi']), oggi: oggiK() };
}
const invF = (v, d) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('it-IT', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
const invP = (v, d) => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : '') + Number(v).toLocaleString('it-IT', { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }) + ' %';
const invC = v => v > 0 ? 'testo-verde' : v < 0 ? 'testo-rosso' : '';
const invGrande = v => v == null ? '—' : Math.abs(v) >= 1000 ? Number(v).toLocaleString('it-IT', { maximumFractionDigits: 0 }) : invF(v, 2);
function invSem(l) { return (l || []).map(c => `<span class="inv-sem ${c}" title="${{ v: 'verde', g: 'giallo', r: 'rosso', n: 'dati mancanti' }[c] || ''}"></span>`).join(''); }
function invData(k) { return k ? String(k).slice(8, 10) + '/' + String(k).slice(5, 7) : ''; }
function invManuale(r) { return r && String(r.Fonte || '').toLowerCase() === 'manuale' ? ` <span class="inv-badge">manuale ${invData(String(r.Data || '').slice(0, 10))}</span>` : ''; }

function invNav(att) {
  return `<nav class="schede-fin inv-nav"><span class="gr">${SCHEDE_INVEST.map(s => `<a href="#/${s[0]}" class="${s[0] === att ? 'attiva' : ''}">${s[1]}</a>`).join('')}</span></nav>`;
}
function invTesta(titolo, att) {
  const st = dati.invStato, quando = st && st.quando ? (typeof dataOraBreve === 'function' ? dataOraBreve(st.quando) : st.quando) : '';
  return `<div class="testata"><h1>Investimenti</h1><div class="inv-agg"><span class="piccolo">${quando ? 'Aggiornato ' + esc(quando) : 'Dati dal foglio'}</span>
    <button type="button" class="inv-btn" id="inv-aggiorna">↻ Aggiorna</button></div></div>${invNav(att)}`;
}
function invCollega(main) {
  const b = $('#inv-aggiorna', main);
  if (!b) return;
  b.onclick = async () => {
    if (!script24()) { toast('Serve lo script del foglio versione 24'); return; }
    b.disabled = true; b.textContent = 'Aggiorno…';
    try { const r = await api('aggiornaInvestimenti'); const a = r.aggiornamento || {}; dati.invStato = a; await sincronizza(); toast(a.ok === false && a.errore ? a.errore : 'Aggiornamento fatto'); }
    catch (e) { toast('Non riesco ad aggiornare: ' + (e.message || e)); }
    disegna();
  };
}
function invSenzaDati(main, att) {
  if (!righe('Prezzi').length && !righe('Osservati').length && !righe('Posizioni').length) {
    main.innerHTML = invTesta('', att) + `<div class="carta inv-vuoto"><p>${script24() ? 'Nessun dato ancora. Aggiungi i primi titoli o premi ↻ Aggiorna.' : 'Serve lo script del foglio versione 24.'}</p></div>`;
    invCollega(main);
    return true;
  }
  return false;
}

// ── grafici (SVG fatti a mano: WebView 114 del tablet) ──
function invLinee(serie, w, h, opz) {
  opz = opz || {};
  const tutti = serie.reduce((a, s) => a.concat(s.dati.map(p => p[1]).filter(v => v != null)), []);
  if (!tutti.length) return '<div class="piccolo">nessun dato</div>';
  let mn = Math.min.apply(null, tutti), mx = Math.max.apply(null, tutti);
  if (mx === mn) { mx += 1; mn -= 1; }
  const N = Math.max.apply(null, serie.map(s => s.dati.length)), X = i => 36 + i * (w - 46) / Math.max(1, N - 1), Y = v => h - 20 - (v - mn) * (h - 34) / (mx - mn);
  let o = `<svg viewBox="0 0 ${w} ${h}" width="100%" class="inv-svg" role="img">`;
  for (let k = 0; k < 4; k++) { const v = mn + (mx - mn) * k / 3, y = Y(v); o += `<line x1="36" x2="${w - 8}" y1="${y}" y2="${y}" class="inv-gr"/><text x="0" y="${y + 4}">${invGrande(v)}</text>`; }
  serie.forEach(s => {
    const pt = s.dati.map((p, i) => p[1] == null ? null : X(i + (N - s.dati.length)) + ',' + Y(p[1])).filter(Boolean).join(' ');
    o += `<polyline fill="none" stroke="${s.col}" stroke-width="${s.sp || 2}" ${s.tratt ? 'stroke-dasharray="5 4"' : ''} points="${pt}"/>`;
  });
  if (opz.leg) serie.forEach((s, i) => { o += `<text x="${40 + i * 120}" y="11" style="fill:${s.col}">● ${esc(s.nome)}</text>`; });
  if (opz.date && serie[0].dati.length) { const a = serie[0].dati[0][0], b = serie[0].dati[serie[0].dati.length - 1][0]; o += `<text x="36" y="${h - 4}">${esc(String(a).slice(0, 7))}</text><text x="${w - 50}" y="${h - 4}">${esc(String(b).slice(0, 7))}</text>`; }
  return o + '</svg>';
}
function invMediaMobile(s, k) { return s.map((p, i) => { if (i + 1 < k) return [p[0], null]; let t = 0; for (let j = i - k + 1; j <= i; j++) t += Number(s[j][1]); return [p[0], t / k]; }); }

// ── moduli ──
function invForm(titolo, campi, valori, onOk, extra) {
  valori = valori || {};
  const d = document.createElement('div');
  d.className = 'inv-dlg';
  d.innerHTML = `<form class="inv-dlg-corpo"><h3>${esc(titolo)}</h3>${campi.map(c => `<label>${esc(c.et)}${c.nota ? ` <span class="piccolo">${esc(c.nota)}</span>` : ''}
    ${c.tipo === 'area' ? `<textarea name="${c.n}" rows="${c.righe || 3}">${esc(valori[c.n] == null ? '' : valori[c.n])}</textarea>`
      : c.tipo === 'scelta' ? `<select name="${c.n}">${c.opz.map(o => `<option ${String(valori[c.n] == null ? c.opz[0] : valori[c.n]) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input name="${c.n}" type="${c.tipo || 'text'}" ${c.tipo === 'number' ? 'step="any" inputmode="decimal"' : ''} value="${esc(valori[c.n] == null ? '' : valori[c.n])}">`}</label>`).join('')}
    <div class="inv-dlg-az"><button type="submit" class="inv-btn pr">Salva</button><button type="button" class="inv-btn" data-x="1">Annulla</button>${extra ? `<button type="button" class="inv-btn" data-e="1">${esc(extra.et)}</button>` : ''}</div></form>`;
  document.body.appendChild(d);
  const chiudi = () => d.remove();
  $('[data-x]', d).onclick = chiudi;
  if (extra) $('[data-e]', d).onclick = () => { extra.fn(); chiudi(); };
  $('form', d).onsubmit = e => { e.preventDefault(); const v = {}; campi.forEach(c => { v[c.n] = $('[name="' + c.n + '"]', d).value.trim(); }); if (onOk(v) !== false) chiudi(); };
  const primo = $('input,textarea,select', d); if (primo) primo.focus();
}
function invAggiungiOsservato(tk, nome, settore, paese) {
  const k = INVEST.chiave(tk);
  if (righe('Osservati').some(o => INVEST.chiave(o.Ticker) === k && o.Tolto !== true)) { toast(k + ' è già negli Osservati'); return; }
  const usa = String(paese || '').toLowerCase() === 'usa';
  salva('Osservati', { Ticker: tk, Nome: nome || tk, Settore: settore || '', Paese: paese || '', Valuta: usa ? 'USD' : 'EUR', USA: usa ? 'sì' : 'no', 'Aggiunto il': oggiK(), Tolto: false });
  toast(tk + ' aggiunto agli Osservati');
}

// ═════════ Mercato ═════════
function vistaInvestimenti(main) {
  if (invSenzaDati(main, 'investimenti')) return;
  const D = invDati(), cl = INVEST.clima(D), ind = INVEST.indiciInfo(D), mac = nome => INVEST.ultimoMacro(D, nome);
  const col = { v: 'verde', g: 'giallo', r: 'rosso', n: 'grigio' }[cl.c], testoClima = { v: 'Clima: sereno', g: 'Clima: attenzione', r: 'Clima: difficile', n: 'Clima: dati mancanti' }[cl.c];
  const vix = mac('VIX'), bce = mac('BCE tasso'), fed = mac('Fed tasso'), ie = mac('Inflazione euro'), iu = mac('Inflazione USA'), fx = mac('EURUSD'), pet = mac('Petrolio Brent');
  const mat = D.materie.map(m => { const r = INVEST.prezzoDi(D, m.ticker); return { nome: m.nome, r }; });
  const riga = (et, v, sub) => `<div class="inv-kv"><span>${et}${sub ? `<div class="piccolo">${sub}</div>` : ''}</span><b class="num">${v}</b></div>`;
  const dm = m => m ? 'del ' + invData(m.data) : '';
  const vixSerie = D.macro.filter(x => INVEST.norm(x.Indicatore) === 'vix').sort((a, b) => String(a.Data) < String(b.Data) ? -1 : 1).map(x => [x.Data, n(x.Valore)]);
  main.innerHTML = invTesta('', 'investimenti') + `
    <div class="carta inv-clima"><div class="inv-luce ${col}"></div><div><strong class="inv-grande">${testoClima}</strong>
      <div class="piccolo">${esc(cl.t || '')}${cl.perc != null ? ' · ' + cl.perc + ' % degli indici sopra la media a 200 giorni' : ''}</div></div></div>
    <p class="piccolo inv-nota">Regola fissa (soglie in Parametri): <b>verde</b> = tutti gli indici sopra la media a 200 gg e VIX sotto ${esc(String(par('Clima VIX verde sotto') || 20))} · <b>rosso</b> = al massimo ${esc(String(par('Clima indici rosso fino a') || 1))} indice sopra, o VIX sopra ${esc(String(par('Clima VIX rosso sopra') || 30))} · altrimenti giallo. È un clima, non un consiglio.</p>
    <div class="inv-griglia">
    <div class="carta"><h3>Indici</h3><div class="inv-scroll"><table class="inv-tab"><tr><th>Indice</th><th>Livello</th><th>Oggi</th><th>1 anno</th><th>Sopra 200 gg</th></tr>
      ${ind.map(i => `<tr><td>${esc(i.nome)}</td><td class="num">${invGrande(i.prezzo)}</td><td class="num ${invC(i.var1g)}">${invP(i.var1g)}</td><td class="num ${invC(i.r1a)}">${invP(i.r1a)}</td>
        <td>${i.sopra == null ? '—' : i.sopra ? '<span class="testo-verde">▲ sì</span>' : '<span class="testo-rosso">▼ no</span>'}</td></tr>`).join('') || '<tr><td colspan="5" class="piccolo">nessun indice in Parametri</td></tr>'}</table></div></div>
    <div class="carta"><h3>Tassi, inflazione, cambio</h3>
      ${riga('Tasso BCE (depositi)', bce ? invF(bce.valore) + ' %' : '—', bce ? dm(bce) + ' · BCE' : '')}
      ${riga('Tasso Fed (limite alto)', fed ? invF(fed.valore) + ' %' : '—', fed ? dm(fed) + ' · FRED' : '')}
      ${riga('Inflazione area euro', ie ? invF(ie.valore, 1) + ' %' : '—', ie ? 'su 12 mesi ' + dm(ie) : '')}
      ${riga('Inflazione USA', iu ? invF(iu.valore, 1) + ' %' : '—', iu ? 'su 12 mesi ' + dm(iu) : '')}
      ${riga('€/$', fx ? invF(fx.valore, 3) : '—', fx ? dm(fx) : '')}</div>
    <div class="carta"><h3>Paura e materie prime</h3>
      ${riga('VIX', vix ? invF(vix.valore, 1) : '—', vix ? dm(vix) : '')}
      ${mat.map(m => riga(esc(m.nome), m.r ? invGrande(n(m.r.Prezzo)) + ' <span class="piccolo ' + invC(n(m.r['Var %'])) + '">' + invP(n(m.r['Var %'])) + '</span>' : '—')).join('')}
      ${riga('Petrolio Brent (USD)', pet ? invF(pet.valore, 1) : '—', pet ? dm(pet) : '')}
      ${vixSerie.length > 3 ? invLinee([{ dati: vixSerie, col: '#fdd663', nome: 'VIX' }], 340, 90) : ''}</div>
    <div class="carta"><h3>% di indici sopra la media a 200 giorni</h3><div class="inv-grande num">${cl.perc == null ? '—' : cl.perc + ' %'}</div>
      <div class="inv-barra"><i style="width:${cl.perc || 0}%;background:var(--verde)"></i></div>
      <div class="piccolo">${cl.sopra} su ${cl.indici} indici seguiti</div></div></div>`;
  invCollega(main);
}

// ═════════ Settori e temi ═════════
function vistaInvSettori(main) {
  if (invSenzaDati(main, 'inv-settori')) return;
  const D = invDati(), S = INVEST.settori(D), ref = INVEST.prezzoDi(D, String(par('ETF di riferimento') || ''));
  const tab = tipo => {
    const v = S.filter(s => s.tipo === tipo).sort((a, b) => (b.r1a == null ? -1e9 : b.r1a) - (a.r1a == null ? -1e9 : a.r1a));
    const barra = x => x == null ? '' : `<div class="inv-bar"><i style="${x >= 0 ? 'left:50%;width:' + Math.min(50, x * 1.2) + '%;background:var(--verde)' : 'right:50%;width:' + Math.min(50, -x * 1.2) + '%;background:var(--rosso)'}"></i></div>`;
    return `<div class="inv-scroll"><table class="inv-tab"><tr><th>${tipo === 'tema' ? 'Tema' : 'Settore'}</th><th>1 mese</th><th>1 anno</th><th></th><th></th></tr>
      ${v.map(s => `<tr><td>${esc(s.nome)}<div class="piccolo">${esc(s.ticker)}</div></td><td class="num ${invC(s.r1m)}">${invP(s.r1m)}</td><td class="num ${invC(s.r1a)}">${invP(s.r1a)}</td><td>${barra(s.r1a)}</td>
        <td>${s.stato === 'forte' ? '<span class="inv-badge v">forte</span>' : s.stato === 'debole' ? '<span class="inv-badge r">debole</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="piccolo">nessun dato</td></tr>'}</table></div>`;
  };
  const forti = S.filter(s => s.stato === 'forte').map(s => s.nome), deboli = S.filter(s => s.stato === 'debole').map(s => s.nome);
  main.innerHTML = invTesta('', 'inv-settori') + `<div class="carta"><div class="inv-chips">${forti.length ? `<span class="inv-chip testo-verde">Forti: ${esc(forti.join(' · '))}</span>` : ''}${deboli.length ? `<span class="inv-chip testo-rosso">Deboli: ${esc(deboli.join(' · '))}</span>` : ''}
    ${!forti.length && !deboli.length ? '<span class="piccolo">Nessuno è forte o debole su entrambi gli orizzonti.</span>' : ''}</div>
    <p class="piccolo">Forte = sopra l'ETF di riferimento (${esc(String(par('ETF di riferimento') || '—'))}${ref ? '' : ', senza dati'}) sia a 1 mese sia a 1 anno · debole = sotto in entrambi.</p></div>
    <div class="inv-griglia"><div class="carta"><h3>11 settori</h3>${tab('settore')}</div><div class="carta"><h3>Temi</h3>${tab('tema')}</div></div>
    <p class="piccolo">Performance dei fondi (ETF) che rappresentano ogni settore o tema; l'elenco si cambia in Parametri › «ETF settori e temi».</p>`;
  invCollega(main);
}

// ═════════ Ricerca (screener sull'elenco ristretto: Osservati + Universo) ═════════
function invElencoRicerca(D) {
  const visti = {}, v = [];
  D.osservati.filter(o => o.Tolto !== true && o.Ticker).forEach(o => { const k = INVEST.chiave(o.Ticker); visti[k] = 1; v.push({ ticker: o.Ticker, nome: o.Nome || o.Ticker, settore: o.Settore || '', paese: o.Paese || '', oss: true }); });
  D.universo.forEach(u => { const k = INVEST.chiave(u.Ticker); if (!k || visti[k]) return; visti[k] = 1; v.push({ ticker: u.Ticker, nome: u.Nome || u.Ticker, settore: u.Settore || '', paese: u.Paese || '', oss: false }); });
  return v;
}
function vistaInvRicerca(main) {
  const D = invDati(), F = invStatoVista.filtri;
  if (!D.universo.length && !D.osservati.length) { invSenzaDati(main, 'inv-ricerca'); if (!$('#inv-aggiorna', main)) main.innerHTML = invTesta('', 'inv-ricerca'); return; }
  let el = invElencoRicerca(D).map(t => {
    const r = INVEST.prezzoDi(D, t.ticker), s = INVEST.semafori(D, t.ticker), l = INVEST.lettere(s), an = INVEST.annuali(D, t.ticker), u = an[an.length - 1];
    return Object.assign(t, { r, sem: l, prezzo: r ? n(r.Prezzo) : null, var1g: r && r['Var %'] !== '' ? n(r['Var %']) : null, pe: r && r['P/E'] !== '' ? n(r['P/E']) : null, deb: u && u.utile > 0 && u.debito != null ? u.debito / u.utile : null });
  });
  const ok = (c, ammessi) => ammessi.indexOf(c) >= 0;
  el = el.filter(t => (!F.crescita || ok(t.sem[0], F.crescita)) && (!F.debito || ok(t.sem[2], F.debito)) && (!F.andamento || ok(t.sem[4], F.andamento))
    && (!F.pe || (t.pe != null && t.pe > 0 && t.pe <= Number(F.pe))) && (!F.settore || t.settore === F.settore) && (!F.paese || (F.paese === 'Europa' ? t.paese !== 'USA' : t.paese === F.paese)));
  const val = { ticker: t => t.ticker, pe: t => t.pe, debito: t => t.deb, oggi: t => t.var1g }[invStatoVista.ord] || (t => t.ticker);
  el.sort((a, b) => { const x = val(a), y = val(b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * (invStatoVista.desc ? -1 : 1); });
  const sett = Array.from(new Set(invElencoRicerca(D).map(t => t.settore).filter(Boolean))).sort(), paesi = ['', 'USA', 'Europa'].concat(Array.from(new Set(invElencoRicerca(D).map(t => t.paese).filter(p => p && p !== 'USA'))).sort());
  const opz = (arr, cur, f) => arr.map(x => `<option value="${esc(x)}" ${cur === x ? 'selected' : ''}>${esc(f ? f(x) : x || 'tutti')}</option>`).join('');
  const frec = (cur) => opz(['', 'v', 'vg'], cur, x => ({ '': 'qualsiasi', v: 'solo verde', vg: 'verde o giallo' }[x]));
  const th = (k, t) => `<th class="ord ${invStatoVista.ord === k ? 'on' : ''}" data-o="${k}">${t}${invStatoVista.ord === k ? (invStatoVista.desc ? ' ▾' : ' ▴') : ''}</th>`;
  main.innerHTML = invTesta('', 'inv-ricerca') + `<div class="carta"><h3>Elenco: Osservati + Universo (${invElencoRicerca(D).length} titoli)</h3><div class="inv-filtri">
    <label>Crescita<select data-f="crescita">${frec(F.crescita)}</select></label><label>P/E fino a<select data-f="pe">${opz(['', '15', '20', '25', '30', '40'], F.pe, x => x ? x : 'qualsiasi')}</select></label>
    <label>Debito<select data-f="debito">${frec(F.debito)}</select></label><label>Andamento<select data-f="andamento">${frec(F.andamento)}</select></label>
    <label>Settore<select data-f="settore">${opz([''].concat(sett), F.settore)}</select></label><label>Paese<select data-f="paese">${opz(paesi, F.paese)}</select></label>
    <button type="button" class="inv-btn" id="inv-azzera">Azzera</button></div>
    <p class="piccolo">I semafori di crescita e debito si vedono solo per i titoli con bilanci nel foglio (Osservati e alcuni USA a rotazione): per gli altri sono grigi. Aggiungi un titolo agli Osservati per averli completi.</p></div>
    <div class="carta"><div class="piccolo">${el.length} risultati · tocca l'intestazione per ordinare</div><div class="inv-scroll"><table class="inv-tab"><thead><tr>${th('ticker', 'Titolo')}<th>Settore</th><th>Paese</th>${th('pe', 'P/E')}${th('debito', 'Debito/utili')}${th('oggi', 'Oggi')}<th title="Crescita · Qualità · Solidità · Valutazione · Andamento">Semafori</th><th></th></tr></thead><tbody>
    ${el.slice(0, 150).map(t => `<tr><td><a href="#/inv-titolo?t=${encodeURIComponent(t.ticker)}"><b>${esc(t.ticker)}</b></a><div class="piccolo">${esc(t.nome)}</div></td><td>${esc(t.settore)}</td><td>${esc(t.paese)}</td>
      <td class="num">${t.pe == null ? '—' : invF(t.pe, 0)}</td><td class="num">${t.deb == null ? '—' : invF(t.deb, 1)}</td><td class="num ${invC(t.var1g)}">${invP(t.var1g)}</td><td>${invSem(t.sem)}</td>
      <td>${t.oss ? '<span class="inv-badge v">Osservato</span>' : `<button type="button" class="inv-btn" data-oss="${esc(t.ticker)}">+ Osservati</button>`}</td></tr>`).join('') || '<tr><td colspan="8" class="piccolo">Nessun titolo con questi filtri.</td></tr>'}</tbody></table></div></div>`;
  invCollega(main);
  $$('[data-f]', main).forEach(s => { s.onchange = () => { invStatoVista.filtri[s.dataset.f] = s.value; vistaInvRicerca(main); }; });
  $('#inv-azzera', main).onclick = () => { invStatoVista.filtri = { crescita: '', pe: '', debito: '', andamento: '', settore: '', paese: '' }; vistaInvRicerca(main); };
  $$('th.ord', main).forEach(h => { h.onclick = () => { const k = h.dataset.o; invStatoVista.desc = invStatoVista.ord === k ? !invStatoVista.desc : false; invStatoVista.ord = k; vistaInvRicerca(main); }; });
  $$('[data-oss]', main).forEach(b => { b.onclick = () => { const t = el.find(x => x.ticker === b.dataset.oss); invAggiungiOsservato(t.ticker, t.nome, t.settore, t.paese); vistaInvRicerca(main); }; });
}

// ═════════ Scheda titolo ═════════
function vistaInvTitolo(main, query) {
  const D = invDati(), tk = (query && query.get('t')) || invStatoVista.titolo;
  if (!tk) {
    const el = invElencoRicerca(D).filter(t => t.oss).concat(D.posizioni.filter(p => p.Tolto !== true).map(p => ({ ticker: p.Ticker, nome: p.Nome })));
    main.innerHTML = invTesta('', 'inv-titolo') + `<div class="carta"><h3>Scegli un titolo</h3>${el.map(t => `<div><a href="#/inv-titolo?t=${encodeURIComponent(t.ticker)}">${esc(t.ticker)}</a> <span class="piccolo">${esc(t.nome || '')}</span></div>`).join('') || '<p class="piccolo">Nessun titolo seguito: usa Ricerca › + Osservati o Portafoglio › + Aggiungi posizione.</p>'}</div>`;
    invCollega(main); return;
  }
  invStatoVista.titolo = tk;
  const o = INVEST.osservatoDi(D, tk), r = INVEST.prezzoDi(D, tk), s = INVEST.semafori(D, tk), an = INVEST.annuali(D, tk), av = INVEST.avvisoBilanci(D, tk), tesi = INVEST.tesiDi(D, tk);
  const uni = D.universo.find(u => INVEST.chiave(u.Ticker) === INVEST.chiave(tk)) || {}, ser = INVEST.serieDi(r), cap = r ? n(r['Cap.']) : null;
  const nome = (o && o.Nome) || uni.Nome || tk, valuta = (o && o.Valuta) || '';
  const ultimo = an[an.length - 1], prima = an[0];
  const ev = D.eventi.filter(e => INVEST.norm(e.Tipo) === 'trimestrale' && INVEST.chiave(e.Ticker) === INVEST.chiave(tk) && String(e.Data).slice(0, 10) >= D.oggi).sort((a, b) => String(a.Data) < String(b.Data) ? -1 : 1)[0];
  const notiz = INVEST.notizie(D, 5, [tk]);
  const taglio = invStatoVista.arco === 1 ? 52 : invStatoVista.arco === 2 ? 156 : 260, sr = ser.slice(-taglio), m50 = invMediaMobile(ser, 10).slice(-taglio), m200 = invMediaMobile(ser, 40).slice(-taglio);
  const idx = INVEST.prezzoDi(D, String(par('Indice di confronto') || '')), volIdx = idx ? INVEST.calcoloSerie(INVEST.serieDi(idx)).vol : null;
  const cs = ser.length ? INVEST.calcoloSerie(ser) : {};
  const cagr = (a, b, k) => a && b && k > 0 && a > 0 ? (Math.pow(b / a, 1 / k) - 1) * 100 : null;
  const k = ultimo && prima ? ultimo.anno - prima.anno : 0, crR = cagr(prima && prima.ricavi, ultimo && ultimo.ricavi, k), crU = cagr(prima && prima.utile, ultimo && ultimo.utile, k);
  const peOggi = r && r['P/E'] !== '' ? n(r['P/E']) : (cap && ultimo && ultimo.utile > 0 ? cap / ultimo.utile : null);
  const fcfYield = cap && ultimo && ultimo.fcf != null ? ultimo.fcf / cap * 100 : null, ps = cap && ultimo && ultimo.ricavi ? cap / ultimo.ricavi : null;
  const conc = D.osservati.filter(x => x.Tolto !== true && INVEST.chiave(x.Ticker) !== INVEST.chiave(tk) && x.Settore && o && x.Settore === o.Settore).concat(D.universo.filter(x => INVEST.chiave(x.Ticker) !== INVEST.chiave(tk) && uni.Settore && x.Settore === uni.Settore));
  const med = (campo) => { const v = conc.map(c => { const pr = INVEST.prezzoDi(D, c.Ticker); return pr && pr[campo] !== '' ? n(pr[campo]) : null; }).filter(x => x != null && x > 0).sort((a, b) => a - b); return v.length >= 3 ? v[Math.floor(v.length / 2)] : null; };
  const peC = med('P/E');
  const nomiSem = [['Crescita', s.crescita], ['Qualità', s.qualita], ['Solidità', s.solidita], ['Valutazione', s.valutazione], ['Andamento', s.andamento]];
  const kv = (a, b, sub) => `<div class="inv-kv"><span>${a}${sub ? `<div class="piccolo">${sub}</div>` : ''}</span><b class="num">${b}</b></div>`;
  const mld = v => v == null ? '—' : Math.abs(v) >= 1000 ? invF(v / 1000, 1) + ' mld' : invF(v, 0) + ' mln';
  main.innerHTML = invTesta('', 'inv-titolo') + `
    <div class="carta"><div class="inv-testata"><div><span class="inv-grande">${esc(nome)}</span> <span class="inv-chip">${esc(tk)}</span>
      <div class="piccolo">${esc([o && o.Settore || uni.Settore, o && o.Paese || uni.Paese, valuta && 'valuta ' + valuta].filter(Boolean).join(' · ')) || 'titolo non ancora negli Osservati'}</div></div>
      <div class="inv-prezzo"><span class="inv-grande num">${r && r.Prezzo !== '' ? invF(n(r.Prezzo)) : '—'}</span> <span class="num ${invC(r && n(r['Var %']))}">${r ? invP(n(r['Var %'])) : ''}</span>
      <div class="piccolo">cap. ${cap ? mld(cap) : '—'} · ${r ? 'del ' + invData(String(r.Data).slice(0, 10)) : 'prezzo non trovato'}${invManuale(r)}</div></div></div>
      ${av.scatta ? `<div class="inv-avviso">⚠ Bilanci da aggiornare: ${esc(av.motivo)}${av.evento ? ' (trimestrale del ' + invData(av.evento) + ')' : ''}. Scrivili nella scheda Bilanci del foglio, o fatti preparare da Claude in chat.</div>` : ''}
      <div class="inv-az"><button type="button" class="inv-btn" id="inv-prezzo">${r && r.Fonte === 'manuale' ? 'Cambia' : 'Inserisci'} il prezzo a mano</button>
      ${o ? '' : `<button type="button" class="inv-btn" id="inv-osserva">+ Osservati</button>`}</div></div>
    <div class="carta"><h3>5 semafori <span class="piccolo">(regole fisse, soglie in Parametri)</span></h3><table class="inv-tab inv-sem-tab">${nomiSem.map(x => `<tr><td><b>${x[0]}</b></td><td>${invSem([x[1].c])}</td><td class="sx">${esc(x[1].t)}</td></tr>`).join('')}</table></div>
    <div class="carta"><h3>Prezzo e rischio</h3>${sr.length > 5 ? invLinee([{ dati: sr, col: '#e8eaed', nome: 'Prezzo' }, { dati: m50, col: '#8ab4f8', nome: 'Media 50 gg', tratt: 1, sp: 1.5 }, { dati: m200, col: '#fdd663', nome: 'Media 200 gg', tratt: 1, sp: 1.5 }], 640, 190, { leg: 1, date: 1 }) : '<div class="piccolo">Storico non disponibile: lo scarica l\'aggiornamento (solo per i titoli seguiti).</div>'}
      <div class="inv-chips">${['1 a', '3 a', '5 a'].map((t, i) => `<button type="button" class="inv-chip ${invStatoVista.arco === i + 1 ? 'on' : ''}" data-arco="${i + 1}">${t}</button>`).join('')}</div>
      <div class="inv-griglia" style="margin-top:8px"><div>${kv('Calo massimo (5 a)', cs.calo != null ? invP(cs.calo, 0) : '—')}${kv('Volatilità annua', cs.vol != null ? invF(cs.vol, 0) + ' %' : '—')}</div>
      <div>${kv('Volatilità dell\'indice', volIdx != null ? invF(volIdx, 0) + ' %' : '—')}${kv('Max · min 52 settimane', r && r['Max 52s'] !== '' ? invGrande(n(r['Max 52s'])) + ' · ' + invGrande(n(r['Min 52s'])) : '—')}</div></div>
      <p class="piccolo">Calcolati sui prezzi settimanali degli ultimi 5 anni.</p></div>
    <div class="inv-griglia">
      <div class="carta"><h3>Crescita ricavi e utili</h3>${an.length >= 2 ? invLinee([{ dati: an.map(a => [a.anno, a.ricavi]), col: '#8ab4f8', nome: 'Ricavi' }, { dati: an.map(a => [a.anno, a.utile]), col: '#81c995', nome: 'Utile' }], 320, 140, { leg: 1 }) : '<div class="piccolo">Bilanci mancanti.</div>'}
        ${kv('Ricavi, media annua', crR == null ? '—' : invP(crR), k + ' anni')}${kv('Utile netto, media annua', crU == null ? '—' : invP(crU), k + ' anni')}
        <div class="piccolo">${an.length ? 'Bilanci: ' + esc(INVEST.fonteBilanci(D, tk) || '—') + ' · in milioni di ' + esc(valuta || 'valuta del titolo') : ''}</div></div>
      <div class="carta"><h3>Qualità e solidità</h3>${ultimo ? kv('Margine netto', ultimo.ricavi ? invF(ultimo.utile / ultimo.ricavi * 100, 0) + ' %' : '—') + kv('ROE', ultimo.patrimonio ? invF(ultimo.utile / ultimo.patrimonio * 100, 0) + ' %' : '—')
        + kv('Flusso di cassa libero', mld(ultimo.fcf)) + kv('Debito / utili', ultimo.utile > 0 && ultimo.debito != null ? invF(ultimo.debito / ultimo.utile, 1) : '—') + kv('Liquidità', mld(ultimo.liquidita)) : '<div class="piccolo">Bilanci mancanti.</div>'}</div>
      <div class="carta"><h3>Valutazione</h3><div class="inv-scroll"><table class="inv-tab"><tr><th>Indicatore</th><th>Oggi</th><th>Concorrenti*</th></tr>
        <tr><td>P/E</td><td class="num">${peOggi == null ? '—' : invF(peOggi, 0)}</td><td class="num">${peC == null ? '—' : invF(peC, 0)}</td></tr>
        <tr><td>P/S</td><td class="num">${ps == null ? '—' : invF(ps, 1)}</td><td>—</td></tr><tr><td>Rendimento cassa libera</td><td class="num">${fcfYield == null ? '—' : invF(fcfYield, 1) + ' %'}</td><td>—</td></tr></table></div>
        <div class="piccolo">*mediana degli altri titoli dello stesso settore nell'elenco (se almeno 3). Il confronto con la propria storia sta nel semaforo di valutazione.</div></div></div>
    <div class="inv-griglia"><div class="carta"><h3>Business</h3><div id="inv-bus">${o && o.Business ? esc(o.Business).replace(/\n/g, '<br>') : '<span class="piccolo">Nessun testo. ' + (o ? 'Scrivilo qui sotto.' : 'Aggiungi il titolo agli Osservati per scriverlo.') + '</span>'}</div>
        ${o ? '<button type="button" class="inv-btn" id="inv-modbus" style="margin-top:8px">Modifica</button>' : ''}</div>
      <div class="carta"><h3>Prossima trimestrale e notizie</h3>${kv('📅 Prossima trimestrale', ev ? invData(String(ev.Data).slice(0, 10)) + '/' + String(ev.Data).slice(0, 4) : 'non indicata')}
        ${notiz.map(x => `<div class="inv-not"><a href="${esc(x.Link)}" target="_blank" rel="noopener noreferrer">${esc(x.Titolo)}</a><div class="piccolo">${esc(x.Fonte || '')} · ${invData(String(x.Data).slice(0, 10))}</div></div>`).join('') || '<div class="piccolo">nessuna notizia</div>'}
        <button type="button" class="inv-btn" id="inv-evento" style="margin-top:8px">+ Data trimestrale</button></div></div>
    <div class="carta"><h3>Proposta Claude</h3>${o && o['Proposta Claude'] ? `<div class="inv-proposta">${esc(o['Proposta Claude']).replace(/\n/g, '<br>')}</div><div class="piccolo">Scritta da Claude in chat nel foglio; l'app non genera analisi.</div>` : '<div class="piccolo">Nessuna proposta. La scrive Claude in chat, solo nella colonna «Proposta Claude» del foglio.</div>'}
      <div style="margin-top:10px"><a class="inv-btn" href="#/inv-tesi?t=${encodeURIComponent(tk)}">${tesi ? 'Tesi: ' + esc(String(tesi.Motivo || '').slice(0, 40)) + ' ›' : 'Scrivi la tesi ›'}</a></div></div>`;
  invCollega(main);
  $$('[data-arco]', main).forEach(b => { b.onclick = () => { invStatoVista.arco = Number(b.dataset.arco); vistaInvTitolo(main, query); }; });
  const b1 = $('#inv-prezzo', main); if (b1) b1.onclick = () => invForm('Prezzo a mano · ' + tk, [{ n: 'p', et: 'Prezzo', tipo: 'number' }], { p: r && r.Prezzo !== '' ? r.Prezzo : '' }, v => {
    if (v.p === '' || isNaN(Number(v.p.replace(',', '.')))) { toast('Scrivi un numero'); return false; }
    salva('Prezzi', { Ticker: tk, Prezzo: n(v.p), Data: oggiK(), Fonte: 'manuale' }, 'PRZ-' + INVEST.chiave(tk)); toast('Prezzo manuale salvato'); disegna();
  });
  const b2 = $('#inv-osserva', main); if (b2) b2.onclick = () => { invAggiungiOsservato(tk, nome, uni.Settore, uni.Paese); disegna(); };
  const b3 = $('#inv-modbus', main); if (b3) b3.onclick = () => invForm('Business · ' + tk, [{ n: 'b', et: 'In poche righe: cosa fa e come guadagna', tipo: 'area', righe: 5 }], { b: o.Business || '' }, v => { salva('Osservati', { Business: v.b }, o.ID); disegna(); });
  $('#inv-evento', main).onclick = () => invFormEvento(tk);
}
function invFormEvento(tk) {
  invForm('Evento', [{ n: 'Tipo', et: 'Tipo', tipo: 'scelta', opz: ['trimestrale', 'BCE', 'Fed', 'inflazione'] }, { n: 'Data', et: 'Data', tipo: 'date' }, { n: 'Ticker', et: 'Titolo', nota: '(solo per la trimestrale)' }, { n: 'Descrizione', et: 'Descrizione' }],
    { Tipo: 'trimestrale', Ticker: tk || '', Data: oggiK() }, v => { if (!v.Data) { toast('Scrivi la data'); return false; } salva('Eventi', { Data: v.Data, Tipo: v.Tipo, Ticker: v.Ticker, Descrizione: v.Descrizione, Fonte: 'manuale' }); toast('Evento salvato'); disegna(); });
}

// ═════════ Tesi e diario ═════════
function vistaInvTesi(main, query) {
  const D = invDati(), tk = query && query.get('t'), oggi = D.oggi;
  const tutte = D.tesi.filter(t => t.Tolto !== true && t.Ticker), senza = INVEST.portafoglio(D).righe.filter(r => !r.tesi).map(r => r.ticker);
  const campi = [{ n: 'Ticker', et: 'Titolo' }, { n: 'Motivo', et: 'Motivo', nota: '(3 righe)', tipo: 'area', righe: 3 }, { n: 'Cosa deve succedere', et: 'Cosa deve succedere (e cosa mi fa uscire)', tipo: 'area', righe: 3 },
    { n: 'Prezzo uscita', et: 'Prezzo di uscita', tipo: 'number' }, { n: 'Revisione il', et: 'Data di revisione', tipo: 'date' }, { n: 'Stato', et: 'Stato', tipo: 'scelta', opz: ['attiva', 'chiusa'] }];
  main.innerHTML = invTesta('', 'inv-tesi') + `
    ${senza.length ? `<div class="inv-avviso rosso">Posizioni senza tesi: ${senza.map(x => `<a href="#/inv-tesi?t=${encodeURIComponent(x)}">${esc(x)}</a>`).join(', ')}</div>` : ''}
    <div class="carta"><h3>Tesi per titolo <button type="button" class="inv-btn" id="inv-nt" style="float:right">+ Nuova tesi</button></h3>
      <p class="piccolo">Per ogni posizione: perché, cosa deve succedere, a che prezzo esco, quando rivedo. Evita le decisioni d'impulso.</p>
      ${tutte.map(t => { const scad = t['Revisione il'] && String(t['Revisione il']).slice(0, 10) <= oggi && INVEST.norm(t.Stato) !== 'chiusa';
        return `<div class="inv-tesi ${scad ? 'scaduta' : ''}"><div class="inv-tesi-testa"><b><a href="#/inv-titolo?t=${encodeURIComponent(t.Ticker)}">${esc(t.Ticker)}</a></b>
        ${INVEST.norm(t.Stato) === 'chiusa' ? '<span class="inv-badge">chiusa</span>' : scad ? '<span class="inv-badge g">revisione scaduta</span>' : '<span class="inv-badge v">attiva</span>'}</div>
        <div class="piccolo">Motivo</div><div>${esc(t.Motivo || '—').replace(/\n/g, '<br>')}</div><div class="piccolo" style="margin-top:6px">Cosa deve succedere</div><div>${esc(t['Cosa deve succedere'] || '—').replace(/\n/g, '<br>')}</div>
        <div class="inv-chips" style="margin-top:8px"><span class="inv-chip">Prezzo di uscita: <b>${t['Prezzo uscita'] === '' ? '—' : invF(n(t['Prezzo uscita']))}</b></span><span class="inv-chip">Revisione: <b>${t['Revisione il'] ? invData(String(t['Revisione il']).slice(0, 10)) + '/' + String(t['Revisione il']).slice(0, 4) : '—'}</b></span>
        <button type="button" class="inv-btn" data-mt="${esc(t.ID)}">Modifica</button></div></div>`; }).join('') || '<div class="inv-vuoto">Nessuna tesi.</div>'}</div>
    <div class="carta"><h3>Diario delle decisioni <button type="button" class="inv-btn" id="inv-nd" style="float:right">+ Nuova decisione</button></h3><div class="inv-scroll"><table class="inv-tab"><tr><th>Data</th><th>Titolo</th><th>Azione</th><th>Quote</th><th>Prezzo</th><th>Motivo</th><th>Esito</th></tr>
      ${D.diario.slice().sort((a, b) => String(b.Data) < String(a.Data) ? -1 : 1).map(d => `<tr><td>${invData(String(d.Data).slice(0, 10))}</td><td>${esc(d.Ticker)}</td><td>${esc(d.Azione)}</td><td class="num">${d.Quote === '' ? '—' : invF(n(d.Quote), 2)}</td><td class="num">${d.Prezzo === '' ? '—' : invF(n(d.Prezzo))}</td>
        <td class="sx">${esc(d.Motivo)}</td><td class="sx">${esc(d.Esito)}</td></tr>`).join('') || '<tr><td colspan="7" class="piccolo">Nessuna decisione scritta.</td></tr>'}</table></div></div>`;
  invCollega(main);
  const salvaTesi = id => v => { if (!v.Ticker) { toast('Scrivi il titolo'); return false; } const val = { Ticker: v.Ticker, Motivo: v.Motivo, 'Cosa deve succedere': v['Cosa deve succedere'], 'Prezzo uscita': v['Prezzo uscita'] === '' ? '' : n(v['Prezzo uscita']), 'Revisione il': v['Revisione il'], Stato: v.Stato, Tolto: false };
    salva('Tesi', val, id); toast('Tesi salvata'); disegna(); };
  $('#inv-nt', main).onclick = () => invForm('Nuova tesi', campi, { Ticker: tk || '', Stato: 'attiva', 'Revisione il': INVEST.sposta(oggi, 90) }, salvaTesi());
  $$('[data-mt]', main).forEach(b => { b.onclick = () => { const t = tutte.find(x => x.ID === b.dataset.mt); invForm('Tesi · ' + t.Ticker, campi, Object.assign({}, t, { 'Revisione il': String(t['Revisione il'] || '').slice(0, 10) }), salvaTesi(t.ID), { et: 'Togli', fn: () => { salva('Tesi', { Tolto: true }, t.ID); disegna(); } }); }; });
  $('#inv-nd', main).onclick = () => invForm('Nuova decisione', [{ n: 'Data', et: 'Data', tipo: 'date' }, { n: 'Ticker', et: 'Titolo' }, { n: 'Azione', et: 'Azione', tipo: 'scelta', opz: ['compro', 'vendo', 'aspetto', 'aumento', 'riduco'] },
    { n: 'Quote', et: 'Quote', tipo: 'number' }, { n: 'Prezzo', et: 'Prezzo', tipo: 'number' }, { n: 'Motivo', et: 'Motivo', tipo: 'area' }, { n: 'Esito', et: 'Esito', nota: '(si compila dopo)' }], { Data: oggi, Ticker: tk || '' },
    v => { if (!v.Ticker) { toast('Scrivi il titolo'); return false; } salva('Diario investimenti', { Data: v.Data, Ticker: v.Ticker, Azione: v.Azione, Quote: v.Quote === '' ? '' : n(v.Quote), Prezzo: v.Prezzo === '' ? '' : n(v.Prezzo), Motivo: v.Motivo, Esito: v.Esito }); toast('Decisione scritta'); disegna(); });
  if (tk && !tutte.some(t => INVEST.chiave(t.Ticker) === INVEST.chiave(tk)) && !query.get('x')) { query.set('x', '1'); $('#inv-nt', main).click(); }
}

// ═════════ Portafoglio e rischio ═════════
function vistaInvPortafoglio(main) {
  const D = invDati(), P = INVEST.portafoglio(D);
  const campi = [{ n: 'Ticker', et: 'Titolo', nota: '(simbolo GOOGLEFINANCE, es. AMS:ASML)' }, { n: 'Nome', et: 'Nome' }, { n: 'Tipo', et: 'Tipo', tipo: 'scelta', opz: ['azione', 'ETF'] }, { n: 'Borsa', et: 'Borsa', nota: '(facoltativa)' },
    { n: 'Valuta', et: 'Valuta', tipo: 'scelta', opz: ['EUR', 'USD', 'CHF', 'GBP'] }, { n: 'Data', et: 'Data di acquisto', tipo: 'date' }, { n: 'Quote', et: 'Quote', tipo: 'number' }, { n: 'Prezzo carico', et: 'Prezzo di carico', tipo: 'number' },
    { n: 'Commissioni', et: 'Commissioni', tipo: 'number' }, { n: 'Note', et: 'Note' }];
  const salvaPos = id => v => { if (!v.Ticker || !(n(v.Quote) > 0)) { toast('Servono titolo e quote'); return false; }
    salva('Posizioni', { Ticker: v.Ticker, Nome: v.Nome || v.Ticker, Tipo: v.Tipo, Borsa: v.Borsa, Valuta: v.Valuta, Data: v.Data, Quote: n(v.Quote), 'Prezzo carico': n(v['Prezzo carico']), Commissioni: n(v.Commissioni), Note: v.Note, Tolto: false }, id);
    toast('Posizione salvata. Ricorda la tesi.'); disegna(); };
  if (!P.righe.length) {
    main.innerHTML = invTesta('', 'inv-portafoglio') + `<div class="carta"><div class="inv-vuoto"><p>Nessuna posizione.</p><button type="button" class="inv-btn pr" id="inv-np">+ Aggiungi posizione</button>
      <p class="piccolo">Titolo, quote, prezzo di carico, commissioni, data — e subito la tesi.</p></div></div>`;
    invCollega(main); $('#inv-np', main).onclick = () => invForm('Nuova posizione', campi, { Tipo: 'azione', Valuta: 'EUR', Data: oggiK() }, salvaPos());
    return;
  }
  const risp = P.etf;
  main.innerHTML = invTesta('', 'inv-portafoglio') + `
    <div class="inv-griglia"><div class="carta"><h3>Riepilogo</h3>
      ${[['Valore oggi', euro0.format(P.valore)], ['Versato (con commissioni)', euro0.format(P.versato)], ['Guadagno', (P.guadagno >= 0 ? '+' : '') + euro0.format(P.guadagno) + (P.guadagnoPerc != null ? ' (' + invP(P.guadagnoPerc) + ')' : ''), P.guadagno],
        ['Stessi versamenti nell\'ETF di riferimento', risp ? invP(risp.perc) : '—', risp && risp.perc], ['Differenza', risp && risp.diff != null ? (risp.diff >= 0 ? '+' : '') + invF(risp.diff, 1) + ' punti' : '—', risp && risp.diff], ['Calo massimo dal picco', P.calo != null ? invP(P.calo, 0) : '—', P.calo]]
        .map(x => `<div class="inv-kv"><span>${x[0]}</span><b class="num ${x[2] != null ? invC(x[2]) : ''}">${x[1]}</b></div>`).join('')}
      <p class="piccolo">Titoli in altra valuta convertiti in € col cambio di oggi (anche per il versato: è una stima).${P.mancanti.length ? ' <span class="testo-giallo">Prezzo mancante: ' + esc(P.mancanti.join(', ')) + '</span>' : ''}</p></div>
      <div class="carta"><h3>Ultimo anno</h3>${P.serie.length > 4 ? invLinee([{ dati: P.serie, col: '#8ab4f8', nome: 'Portafoglio' }], 340, 150, { date: 1 }) : '<div class="piccolo">Servono lo storico dei prezzi e almeno qualche settimana.</div>'}</div></div>
    <div class="carta"><h3>Posizioni e peso <button type="button" class="inv-btn" id="inv-np" style="float:right">+ Aggiungi posizione</button></h3><div class="inv-scroll"><table class="inv-tab"><tr><th>Titolo</th><th>Quote</th><th>Valore</th><th>Peso</th><th>Guadagno</th><th>Tesi</th><th></th></tr>
      ${P.righe.map(r => `<tr><td><a href="#/inv-titolo?t=${encodeURIComponent(r.ticker)}"><b>${esc(r.ticker)}</b></a><div class="piccolo">${esc(r.nome)}${r.manuale ? ' · prezzo manuale' : ''}</div></td><td class="num">${invF(r.quote, 2)}</td><td class="num">${r.valore == null ? '—' : euro0.format(r.valore)}</td>
        <td><div class="inv-bar-h"><i style="width:${Math.min(100, r.peso || 0)}%"></i></div><span class="num ${r.troppo ? 'testo-giallo' : ''}">${r.peso == null ? '—' : invF(r.peso, 1) + ' %'}</span></td>
        <td class="num ${invC(r.guadagnoPerc)}">${invP(r.guadagnoPerc)}</td><td>${r.tesi ? '<span class="testo-verde">✓</span>' : '<a class="testo-rosso" href="#/inv-tesi?t=' + encodeURIComponent(r.ticker) + '">manca</a>'}</td>
        <td><button type="button" class="inv-btn" data-mp="${esc(r.ticker)}">Modifica</button></td></tr>`).join('')}</table></div>
      ${P.righe.some(r => r.troppo) ? `<p class="testo-giallo">⚠ Oltre il ${esc(String(par('Peso massimo per titolo (%)') || 10))} % del portafoglio: ${esc(P.righe.filter(r => r.troppo).map(r => r.ticker).join(', '))}</p>` : ''}</div>
    <div class="inv-griglia">${[['Per settore', P.perSettore], ['Per paese', P.perPaese], ['Per valuta', P.perValuta]].map(g => `<div class="carta"><h3>${g[0]}</h3>${g[1].map(x => `<div class="inv-kv"><span>${esc(x.nome)}</span><b class="num">${x.perc} %</b></div>`).join('') || '<div class="piccolo">—</div>'}</div>`).join('')}</div>`;
  invCollega(main);
  $('#inv-np', main).onclick = () => invForm('Nuova posizione', campi, { Tipo: 'azione', Valuta: 'EUR', Data: oggiK() }, salvaPos());
  $$('[data-mp]', main).forEach(b => { b.onclick = () => { const p = D.posizioni.find(x => x.Tolto !== true && INVEST.chiave(x.Ticker) === INVEST.chiave(b.dataset.mp)); invForm('Posizione · ' + p.Ticker, campi, Object.assign({}, p, { Data: String(p.Data || '').slice(0, 10) }), salvaPos(p.ID), { et: 'Togli', fn: () => { salva('Posizioni', { Tolto: true }, p.ID); disegna(); } }); }; });
}

// ═════════ Simulatore (offline) ═════════
function vistaInvSimulatore(main) {
  const rend = String(par('Rendimenti simulatore') || INV_DEFAULT.rendimenti).split(/[;,]/).map(x => n(x)).filter(x => x >= 0).slice(0, 3), st = LS.get('invSim', { a: 10000, m: 300, y: 20 });
  main.innerHTML = invTesta('', 'inv-simulatore') + `<div class="carta"><h3>Simulatore <span class="piccolo">calcolato qui, funziona anche senza rete</span></h3><div class="inv-filtri">
    <label>Importo iniziale €<input id="s-a" type="number" inputmode="decimal" value="${st.a}"></label><label>Versamento mensile €<input id="s-m" type="number" inputmode="decimal" value="${st.m}"></label><label>Anni<input id="s-y" type="number" inputmode="numeric" min="1" max="60" value="${st.y}"></label>
    <div class="piccolo">Rendimenti annui (Parametri): ${rend.map(r => invF(r, 0) + ' %').join(' · ')}</div></div><div id="s-g"></div><div id="s-t" class="inv-scroll"></div>
    <p class="piccolo">Rendimenti nominali annui, capitalizzazione mensile, senza tasse né inflazione. Non è una previsione.</p></div>`;
  invCollega(main);
  const cols = ['#9aa0a6', '#8ab4f8', '#81c995'];
  const calcola = () => {
    const a = n($('#s-a').value), m = n($('#s-m').value), y = Math.max(1, Math.min(60, Math.round(n($('#s-y').value) || 1)));
    LS.set('invSim', { a, m, y });
    const S = INVEST.simula(a, m, y, rend), lin = S.linee.map((l, i) => ({ dati: l.valori.map((v, j) => [j, v]), col: cols[i], nome: invF(l.rendimento, 0) + ' %' })).concat([{ dati: S.versato.map((v, j) => [j, v]), col: '#5f6368', nome: 'Versato', tratt: 1, sp: 1.3 }]);
    $('#s-g').innerHTML = invLinee(lin, 640, 200, { leg: 1 });
    const anni = [5, 10, 15, 20, 30, 40].filter(x => x < y).concat([y]);
    $('#s-t').innerHTML = `<table class="inv-tab"><tr><th>Anno</th><th>Versato</th>${S.linee.map(l => `<th>${invF(l.rendimento, 0)} %</th>`).join('')}</tr>${anni.map(x => `<tr><td>${x}</td><td class="num">${euro0.format(S.versato[x])}</td>${S.linee.map(l => `<td class="num">${euro0.format(l.valori[x])}</td>`).join('')}</tr>`).join('')}</table>`;
  };
  ['s-a', 's-m', 's-y'].forEach(id => { $('#' + id).oninput = calcola; });
  calcola();
}

// ═════════ Contesto: calendario eventi e notizie ═════════
function vistaInvContesto(main, query) {
  const D = invDati(), oggi = D.oggi, tema = (query && query.get('tema')) || invStatoVista.tema || '';
  invStatoVista.tema = tema;
  const ev = D.eventi.filter(e => String(e.Data).slice(0, 10) >= INVEST.sposta(oggi, -3)).sort((a, b) => String(a.Data) < String(b.Data) ? -1 : 1).slice(0, 25);
  const miei = INVEST.titoliSeguiti(D), temi = Array.from(new Set(D.notizie.map(x => x['Ticker o Tema']).filter(x => x && miei.indexOf(INVEST.chiave(x)) < 0))).sort();
  const lista = D.notizie.filter(x => !tema || (tema === '·miei' ? miei.indexOf(INVEST.chiave(x['Ticker o Tema'])) >= 0 : x['Ticker o Tema'] === tema))
    .sort((a, b) => String(b.Data) < String(a.Data) ? -1 : String(b.Data) > String(a.Data) ? 1 : 0).slice(0, 40);
  const chip = (t, et) => `<a class="inv-chip ${tema === t ? 'on' : ''}" href="#/inv-contesto${t ? '?tema=' + encodeURIComponent(t) : ''}">${esc(et)}</a>`;
  const st = dati.invStato;
  main.innerHTML = invTesta('', 'inv-contesto') + `<div class="inv-griglia"><div class="carta"><h3>Calendario eventi <button type="button" class="inv-btn" id="inv-ne" style="float:right">+ Evento</button></h3>
    ${ev.map(e => `<div class="inv-kv"><span><b>${invData(String(e.Data).slice(0, 10))}</b> <span class="inv-badge">${esc(e.Tipo)}</span>${e.Ticker ? ' <b>' + esc(e.Ticker) + '</b>' : ''}<div class="piccolo">${esc(e.Descrizione || '')}</div></span></div>`).join('') || '<div class="piccolo">Nessun evento. Scrivi le date di BCE, Fed, inflazione e trimestrali, o fatti aiutare da Claude in chat.</div>'}</div>
    <div class="carta"><h3>Notizie</h3><div class="inv-chips">${chip('', 'Tutte')}${chip('·miei', 'Miei titoli')}${temi.map(t => chip(t, t)).join('')}</div>
    ${lista.map(x => `<div class="inv-not"><a href="${esc(x.Link)}" target="_blank" rel="noopener noreferrer">${esc(x.Titolo)}</a><div class="piccolo">${esc(x.Fonte || '')} · ${invData(String(x.Data).slice(0, 10))} · ${esc(x['Ticker o Tema'])}</div></div>`).join('') || '<div class="piccolo">Nessuna notizia: premi ↻ Aggiorna.</div>'}
    <p class="piccolo">Titolo, fonte, data e link come arrivano dai feed, senza riassunti. ${st && st.quando ? 'Ultimo aggiornamento ' + esc(typeof dataOraBreve === 'function' ? dataOraBreve(st.quando) : st.quando) + '.' : ''}</p></div></div>`;
  invCollega(main);
  $('#inv-ne', main).onclick = () => invFormEvento('');
}

/** Home della web app: righe "Da guardare" degli investimenti (solo se c'è qualcosa). */
function invDaGuardare() {
  try {
    if (!script24() || !righe('Osservati').length && !righe('Posizioni').length) return [];
    const F = INVEST.daFare(invDati()), v = [];
    if (F.bilanci.length) v.push({ href: F.bilanci.length === 1 ? '#/inv-titolo?t=' + encodeURIComponent(F.bilanci[0].ticker) : '#/inv-ricerca', t: 'Bilanci da aggiornare', sotto: F.bilanci.map(b => b.ticker).join(', '), v: F.bilanci.length });
    if (F.tesi.length || F.senzaTesi.length) v.push({ href: '#/inv-tesi', t: 'Tesi da rivedere', sotto: F.tesi.map(x => x.ticker).concat(F.senzaTesi.map(x => x + ' (manca)')).join(', '), v: F.tesi.length + F.senzaTesi.length });
    if (F.uscite.length) v.push({ href: '#/inv-portafoglio', t: 'Prezzo di uscita toccato', sotto: F.uscite.map(x => x.ticker).join(', '), v: F.uscite.length });
    return v;
  } catch (e) { return []; }
}
