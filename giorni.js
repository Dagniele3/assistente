// v19 (SPEC v19): giorni fatti (stessa regola dello script: statoGiorni_), griglia della settimana e Home.
// Scheda "Giorni": le righe manuali hanno ID "GIO-data-cosa[-esercizio]" e vincono sempre; quelle automatiche le scrive solo
// lo script. Spegnere un giorno non tocca Log e Diario: il giorno smette di contare. Caricato prima di app.js.
/* global dati, par, righe, salva, esc, n, $, $$, normalizza, chiave, daChiave, spostaGiorni, oggiK, valoreCampo, numPar, completa, rigaDiario, routineDiOggi, sessioniOrologioWeb, FINITO_WEB, SETTIMANA, euro0, num1, LS, tablet, toast, eserciziDel, calcFinanze, calcScadenze, calcPeso, vociLista, elencoListe, LISTA_SPESA, testoGiorni, pad */

let giorniRev = 0, giorniIndice = null;
/** Da chiamare quando i dati cambiano (applicaLocale e fine sincronizzazione). */
function giorniCambiati() { giorniRev++; }
function script19() { return Number((dati && dati.versione) || 0) >= 19; }
function idGiorno(k, cosa, esercizio) { return 'GIO-' + k + '-' + normalizza(cosa) + (esercizio ? '-' + normalizza(esercizio).slice(0, 60) : ''); }

function indiceGiorni() {
  if (giorniIndice && giorniIndice.rev === giorniRev && giorniIndice.dati === dati) return giorniIndice;
  const x = { rev: giorniRev, dati, manuale: {}, auto: {}, saltati: {}, log: {}, orologio: {}, dal: String(valoreCampo(par('Fatto nuovo dal'), 'date') || '').slice(0, 10) };
  righe('Giorni').forEach(g => {
    const k = String(g.Data).slice(0, 10), c = normalizza(g.Cosa), si = g.Fatto === true || g.Fatto === 'true';
    if (c === 'saltato') { if (si) (x.saltati[k] = x.saltati[k] || {})[normalizza(g.Esercizio)] = true; return; }
    (normalizza(g.Origine) === 'automatico' ? x.auto : x.manuale)[k + '|' + c] = si;
  });
  righe('Log').forEach(l => { if (l.Data) (x.log[l.Data] = x.log[l.Data] || []).push(l); });
  sessioniOrologioWeb().forEach(s => { x.orologio[s.data] = true; });
  return (giorniIndice = x);
}

function statoEsercizio(k, nome, serie) {
  const x = indiceGiorni(), m = normalizza(nome);
  let fatte = 0, intero = false;
  (x.log[k] || []).forEach(l => {
    if (normalizza(l.Esercizio) !== m) return;
    fatte += Math.max(1, n(l.Serie));
    if (!/^serie \d/.test(String(l.Note || ''))) intero = true;
  });
  const fatto = intero || (fatte > 0 && fatte >= Math.max(1, n(serie)));
  return { serie: fatte, fatto, saltato: !fatto && !!(x.saltati[k] || {})[m] };
}

/** { fatto, origine } dell'allenamento di un giorno (stesso ordine di regole dello script). */
function statoGiorno(k) {
  const x = indiceGiorni(), m = x.manuale[k + '|allenamento'], l = x.log[k] || [];
  if (m !== undefined) return { fatto: m, origine: 'manuale' };
  if (l.some(r => normalizza(r.Esercizio) === normalizza(FINITO_WEB))) return { fatto: true, origine: 'manuale' };
  if (!script19()) return l.length || x.orologio[k] ? { fatto: true, origine: 'vecchio' } : { fatto: false, origine: '' };
  const es = eserciziDel(SETTIMANA[(daChiave(k).getDay() + 6) % 7]);
  const completo = es.length > 0 && es.every(e => { const s = statoEsercizio(k, e.Esercizio, e.Serie); return s.fatto || s.saltato; });
  const vecchio = !x.dal || k < x.dal;
  if (k === oggiK() ? completo : x.auto[k + '|allenamento'] || (!vecchio && completo)) return { fatto: true, origine: 'automatico' };
  if (x.orologio[k]) return { fatto: true, origine: 'orologio' };
  return vecchio && l.length ? { fatto: true, origine: 'vecchio' } : { fatto: false, origine: '' };
}
function giornoSpento(k) { return indiceGiorni().manuale[k + '|allenamento'] === false; }
/** Breve o Lunga completa, oppure la scelta a mano (il Riscaldamento non conta). */
function mobFatta(k) {
  const m = indiceGiorni().manuale[k + '|mobilita'];
  return m !== undefined ? m : completa(rigaDiario(k, 'Breve')) || completa(rigaDiario(k, 'Lunga'));
}
/** Righe di Log che contano: senza i giorni spenti a mano. */
function logCheConta() { return righe('Log').filter(l => l.Data && !giornoSpento(l.Data)); }

function segnaGiorno(k, cosa, fatto, esercizio) {
  if (!script19()) { toast('Serve lo script del foglio versione 19: non salvato'); return; }
  if (k > oggiK()) { toast('Un giorno futuro non si può segnare'); return; }
  salva('Giorni', { 'Data': k, 'Cosa': cosa, 'Esercizio': esercizio || '', 'Fatto': fatto, 'Origine': 'manuale' }, idGiorno(k, cosa, esercizio));
  if (tablet) try { tablet.aggiornaWidget(); } catch (e) { /* app vecchia */ }
}

// ───────────────────────── Griglia della settimana (come CORPO del tablet) ─────────────────────────

const statoSett = { indietro: 0, giorno: '', aperta: '', tocco: 0 };
function siglaAll(nome) { return String(nome).trim().split(/[\s+/]+/).filter(Boolean).slice(0, 3).map(p => p[0].toUpperCase()).join(''); }

/** Giorno scelto: a mezzanotte o dopo 10 minuti senza tocchi torna a oggi (come il tablet). */
function giornoScelto() {
  const k = oggiK();
  if (statoSett.aperta !== k || !statoSett.giorno || Date.now() - statoSett.tocco > 6e5) {
    statoSett.tocco = Date.now(); statoSett.aperta = k; statoSett.giorno = k; statoSett.indietro = 0; }
  return statoSett.giorno;
}

function grigliaSettimana() {
  const k = oggiK(), sel = giornoScelto();
  const lun = spostaGiorni(k, -((daChiave(k).getDay() + 6) % 7) - 7 * statoSett.indietro);
  const inizio = valoreCampo(par('Inizio scheda'), 'date'), m = numPar('Settimane scheda', 0);
  const sn = inizio && m && lun >= spostaGiorni(inizio, -6) ? (Math.floor((daChiave(lun) - daChiave(spostaGiorni(inizio, -((daChiave(inizio).getDay() + 6) % 7)))) / 6048e5) % m) + 1 : 0;
  const titolo = statoSett.indietro ? daChiave(lun).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ' – ' + daChiave(spostaGiorni(lun, 6)).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : 'Questa settimana';
  let fatti = 0, mob = 0;
  const celle = SETTIMANA.map((g, i) => {
    const d = spostaGiorni(lun, i), es = eserciziDel(g), s = statoGiorno(d), mf = mobFatta(d), r = routineDiOggi(daChiave(d));
    if (s.fatto) fatti++;
    if (mf) mob++;
    const sig = es.length ? siglaAll(es[0].Allenamento || 'Allenamento') : s.origine === 'orologio' ? '⌚' : 'riposo';
    return `<div class="sett-g ${d === sel ? 'scelto' : ''} ${d === k ? 'oggi' : ''} ${d > k ? 'futuro' : ''}" data-g="${d}">
      <span class="sett-nome">${'LMMGVSD'[i]} ${daChiave(d).getDate()}</span>
      <button type="button" class="sett-a ${s.fatto ? 'fatto' : ''} ${es.length ? '' : 'riposo'}" data-cosa="allenamento" aria-pressed="${s.fatto}" aria-label="${esc(g)}: ${esc(es.length ? es[0].Allenamento || 'allenamento' : 'riposo')}, ${s.fatto ? 'fatto' : 'non fatto'}">${esc(sig)}${s.fatto ? '<i>✓</i>' : ''}</button>
      <button type="button" class="sett-m ${mf ? 'fatto' : ''}" data-cosa="mobilità" aria-pressed="${mf}" aria-label="Mobilità ${esc(r)}, ${mf ? 'fatta' : 'non fatta'}">${mf ? '✓ ' : ''}${r[0]}</button></div>`;
  }).join('');
  return `<div class="carta sett"><div class="sett-testa"><button type="button" class="piccolo-b" data-sett="1" ${statoSett.indietro >= 4 ? 'disabled' : ''} aria-label="Settimana prima">‹</button>
    <div><strong>${titolo}</strong>${sn ? ' <span class="piccolo">· ' + sn + ' su ' + m + '</span>' : ''}
      <div class="piccolo">allenamenti ${fatti} di ${numPar('Allenamenti a settimana (obiettivo)', 0) || SETTIMANA.filter(g => eserciziDel(g).length).length} · mobilità ${mob} di ${numPar('Mobilità a settimana (obiettivo)', 6)}</div></div>
    <button type="button" class="piccolo-b" data-sett="-1" ${statoSett.indietro ? '' : 'disabled'} aria-label="Settimana dopo">›</button></div>
    <div class="sett-griglia">${celle}</div></div>`;
}

/** Primo tocco = sceglie il giorno; tocco sul giorno già scelto = accende o spegne (allenamento sopra, mobilità sotto). */
function collegaGriglia(main, ridisegna) {
  $$('[data-sett]', main).forEach(b => {
    b.onclick = () => {
      statoSett.tocco = Date.now();
      const p = Number(b.dataset.sett);
      statoSett.indietro = Math.max(0, Math.min(4, statoSett.indietro + p));
      statoSett.giorno = statoSett.indietro === 0 && p < 0 ? oggiK() : spostaGiorni(giornoScelto(), -7 * p);
      ridisegna();
    };
  });
  $$('.sett-g', main).forEach(c => {
    c.onclick = ev => {
      const k = c.dataset.g, b = ev.target.closest('[data-cosa]');
      const scelto = giornoScelto();
      statoSett.tocco = Date.now();
      if (k !== scelto) { statoSett.giorno = k; ridisegna(); return; }
      if (!b) return;
      const cosa = b.dataset.cosa;
      segnaGiorno(k, cosa, !(cosa === 'allenamento' ? statoGiorno(k).fatto : mobFatta(k)));
      ridisegna();
    };
  });
}

// ───────────────────────── Home (mockup 122) ─────────────────────────

const TEMPO_METEO = c => c === 0 ? '☀' : c <= 2 ? '⛅' : c <= 48 ? '☁' : c <= 67 || (c >= 80 && c <= 82) ? '🌧' : c <= 77 || c === 85 || c === 86 ? '❄' : '⛈';

/** Meteo di Open-Meteo per la città dei Parametri, tenuto 30 minuti; senza rete resta l'ultimo. */
async function meteoHome() {
  const citta = String(par('Città meteo') || 'Torino').trim();
  let m = LS.get('meteoHome', null);
  if (m && m.citta === citta && Date.now() - m.alle < 18e5) return m;
  try {
    let pos = m && m.citta === citta ? m.pos : null;
    if (!pos) {
      const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=it&name=' + encodeURIComponent(citta))).json();
      pos = [g.results[0].latitude, g.results[0].longitude];
    }
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pos[0]}&longitude=${pos[1]}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=Europe%2FRome`)).json();
    m = { citta, pos, alle: Date.now(), temp: Math.round(j.current.temperature_2m), codice: j.current.weather_code, max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]), pioggia: j.daily.precipitation_probability_max[0] };
    LS.set('meteoHome', m);
  } catch (e) { if (!m || m.citta !== citta) return null; }
  return m;
}

/** Linea piccola di 7 valori; un buco (null) interrompe la linea. */
function lineaSette(v, colore) {
  const val = v.filter(x => x != null);
  if (!val.length) return '<span class="piccolo home-vuoto">nessun dato</span>';
  const W = 220, H = 40, a = Math.min(...val), b = Math.max(...val);
  const p = v.map((x, i) => x == null ? null : [8 + i * (W - 16) / 6, b === a ? H / 2 : H - 8 - (x - a) / (b - a) * (H - 16)]);
  const tratti = [];
  p.forEach((q, i) => { if (!q) return; if (i && p[i - 1]) tratti[tratti.length - 1].push(q); else tratti.push([q]); });
  const u = p.filter(Boolean).pop();
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${tratti.map(t => `<polyline points="${t.map(q => q.map(x => x.toFixed(1)).join()).join(' ')}" fill="none" stroke="${colore}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}<circle cx="${u[0]}" cy="${u[1]}" r="5" fill="${colore}"/></svg>`;
}
function oreMinuti(x) { const t = Math.round(x); return Math.floor(t / 60) + 'h' + pad(t % 60); }

function vistaHome(main) {
  const k = oggiK(), f = dati.fisico || {}, p = f.prontezza || {}, sette = f.sette || {}, peso = calcPeso(), fin = calcFinanze(), sc = calcScadenze();
  const giorni = [6, 5, 4, 3, 2, 1, 0].map(i => spostaGiorni(k, -i)), diScript = {};
  (sette.giorni || []).forEach(g => { diScript[g.data] = g; });
  const val = c => giorni.map(g => (diScript[g] && diScript[g][c] != null ? diScript[g][c] : null));
  const pesoDi = {};
  peso.misure.forEach(x => { pesoDi[x.data] = x.kg; });
  const prima7 = peso.ultimo ? peso.misure.filter(x => x.data <= spostaGiorni(peso.ultimo.data, -7)).pop() : null;
  const es = eserciziDel(SETTIMANA[(daChiave(k).getDay() + 6) % 7]), st = statoGiorno(k);
  const diff = p.ok && p.sonno && p.sonnoMedia ? Math.round(p.sonno - p.sonnoMedia) : null;
  const prev = giorni.filter(g => eserciziDel(SETTIMANA[(daChiave(g).getDay() + 6) % 7]).length), fatti = prev.filter(g => statoGiorno(g).fatto).length;
  const lista = LS.get('listaAperta', LISTA_SPESA), nomeLista = elencoListe().some(l => l.nome === lista) ? lista : LISTA_SPESA;
  const voci = vociLista(nomeLista).filter(x => x.Preso !== true).length;
  const riga = (et, graf, v) => `<div class="home-riga"><span>${et}</span>${graf}<strong class="num">${v}</strong></div>`;
  const vuoto = '<span class="piccolo">' + esc(p.motivo || f.motivo || 'nessun dato') + '</span>';
  const guarda = (href, t, sotto, v, cls) => `<a class="home-voce" href="${href}"><span><strong>${t}</strong>${sotto ? `<span class="piccolo">${sotto}</span>` : ''}</span><span class="${cls || ''}">${v} ›</span></a>`;
  main.innerHTML = `
    <div class="home-testa"><div><div class="home-data">${esc(new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</div><div class="piccolo"><span id="home-ora"></span></div></div>
      <a id="home-meteo" href="#/meteo" class="a-strum"></a></div>
    <div class="home-kpi a-corpo">
      <a class="carta" href="#/sonno"><div class="piccolo">Sonno</div><div class="grande num">${p.ok && p.sonno ? oreMinuti(p.sonno) : '—'}</div>
        <div class="piccolo">${diff == null ? vuoto : `<span class="${diff < 0 ? 'testo-giallo' : 'testo-verde'}">${diff < 0 ? '▼' : '▲'} ${Math.abs(diff)}′</span> sulla media`}</div></a>
      <a class="carta" href="#/allenamento"><div class="piccolo">Prontezza</div><div class="grande num ${p.ok ? 'testo-' + esc(p.colore) : ''}">${p.ok ? p.punteggio : '—'}</div>
        <div class="piccolo">${p.ok ? esc(p.consiglio) : vuoto}</div></a>
      <a class="carta" href="#/peso"><div class="piccolo">Peso</div><div class="grande num">${peso.ultimo ? num1.format(peso.ultimo.kg) + ' <small>kg</small>' : '—'}</div>
        <div class="piccolo">${prima7 ? (peso.ultimo.kg - prima7.kg <= 0 ? '−' : '+') + num1.format(Math.abs(peso.ultimo.kg - prima7.kg)) + ' kg in 7 giorni' : '—'}</div></a>
      <a class="carta" href="#/allenamento"><div class="piccolo">Allenamento</div><div class="grande">${es.length ? esc(es[0].Allenamento || 'Allenamento') : 'Riposo'}</div>
        <div class="piccolo">${st.fatto ? '<span class="testo-verde">✓ fatto</span>' : es.length ? '<span class="testo-giallo">○ da fare</span>' : 'riposo'} · mobilità ${mobFatta(k) ? '<span class="testo-verde">✓</span>' : '–'}</div></a></div>
    <div class="home-due"><div><h2>Forma fisica · ultimi 7 giorni</h2>
    <div class="carta">
      ${riga('Sonno', lineaSette(val('sonno'), 'var(--viola)'), p.ok && p.sonno ? oreMinuti(p.sonno) : '—')}
      ${riga('Prontezza', lineaSette(val('prontezza'), 'var(--verde)'), p.ok ? p.punteggio : '—')}
      ${riga('Peso', lineaSette(giorni.map(g => pesoDi[g] || null), 'var(--accento)'), peso.ultimo ? num1.format(peso.ultimo.kg) : '—')}
      ${riga('Allenam.', '<span class="home-q">' + giorni.map(g => `<span><i class="${statoGiorno(g).fatto ? 'fatto' : ''} ${g === k ? 'oggi' : ''}">${statoGiorno(g).fatto ? '✓' : ''}</i>${'DLMMGVS'[daChiave(g).getDay()]}</span>`).join('') + '</span>', fatti + ' di ' + prev.length)}
      <div class="home-frase">${esc(sette.frase || 'La frase arriva con lo script del foglio versione 19.')}</div></div></div><div>
    <h2>Da guardare</h2>
    <div class="carta home-guarda">
      ${guarda('https://mail.google.com/mail/', 'Posta', '', dati.postaNuove == null ? '—' : dati.postaNuove + (dati.postaNuove === 1 ? ' nuova' : ' nuove'))}
      ${guarda('#/spesa', esc(nomeLista), 'lista attiva', voci + (voci === 1 ? ' voce' : ' voci'))}
      ${guarda('#/scadenze', sc.prossima ? esc(sc.prossima.Titolo) : 'Nessuna scadenza', 'prossima scadenza', sc.prossima ? testoGiorni(sc.prossima.giorni) : '—')}
      ${invDaGuardare().map(x => guarda(x.href, esc(x.t), esc(x.sotto), x.v, 'testo-giallo')).join('')}
      ${guarda('#/finanze', euro0.format(fin.speso) + (fin.budget ? ' su ' + euro0.format(fin.budget) : ''), 'budget del mese', fin.avviso ? 'occhio' : 'ok', fin.avviso ? 'testo-giallo' : 'testo-verde')}</div></div></div>
    <div id="home-vola"></div>`;
  const ora = () => { const e = $('#home-ora'); if (!e) return false; const d = new Date(); e.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()); return true; };
  ora();
  clearInterval(vistaHome._t);
  vistaHome._t = setInterval(() => { if (!ora()) clearInterval(vistaHome._t); }, 15000);
  const scrivi = m => { const e = $('#home-meteo'); if (e && m) e.innerHTML = `<strong>${TEMPO_METEO(m.codice)} ${m.temp}°</strong><div class="piccolo">${m.max}° / ${m.min}° · pioggia ${m.pioggia == null ? '—' : m.pioggia + '%'}</div>`; };
  scrivi(LS.get('meteoHome', null));
  meteoHome().then(scrivi);
  homeVola($('#home-vola', main));   // v25
}
