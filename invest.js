// v24 (SPEC v24 §5.14): motore degli investimenti. Solo calcoli, niente pagina e niente foglio: lo stesso testo è copiato in
// apps-script/Codice.gs tra "INVEST-INIZIO" e "INVEST-FINE" (strumenti/prova-investimenti-v24.js controlla che siano uguali).
// D = { posizioni, osservati, universo, prezzi, bilanci, tesi, diario, macro, eventi, notizie, par, indici, settori, oggi }:
//   righe come oggetti {intestazione: valore}, date "aaaa-mm-gg"; prezzi = righe della scheda Prezzi (col. Serie = JSON [[data, prezzo], …] settimanale).
// Tutto è "strumento di metodo": nessun consiglio di acquisto o vendita.
// INVEST-INIZIO
var INVEST = (function () {
  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function num(v) { if (v === '' || v === null || v === undefined) return null; var x = Number(String(v).replace(/\s/g, '').replace(',', '.')); return isNaN(x) ? null : x; }
  function pieno(v) { return v !== '' && v !== null && v !== undefined; }
  function vero(v) { return v === true || norm(v) === 'true' || norm(v) === 'vero' || norm(v) === 'si'; }
  function due(n) { return (n < 10 ? '0' : '') + n; }
  function utc(k) { var p = String(k).slice(0, 10).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function sposta(k, n) { var d = new Date(utc(k) + n * 864e5); return d.getUTCFullYear() + '-' + due(d.getUTCMonth() + 1) + '-' + due(d.getUTCDate()); }
  function tra(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }
  function data(v) { return /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''; }
  function arr(x, n) { var v = Math.pow(10, n == null ? 2 : n); return Math.round(x * v) / v; }
  function par(D, nome, def) { var v = D.par ? num(D.par[nome]) : null; return v === null ? def : v; }
  function chiave(t) { return String(t || '').trim().toUpperCase(); }

  // ── prezzi ──
  function prezzoDi(D, tk) {
    var k = chiave(tk), r = null;
    (D.prezzi || []).forEach(function (x) { if (chiave(x['Ticker']) === k) r = x; });
    return r;
  }
  function serieDi(riga) {
    if (!riga || !pieno(riga['Serie'])) return [];
    if (Array.isArray(riga['Serie'])) return riga['Serie'];
    try { var s = JSON.parse(riga['Serie']); return Array.isArray(s) ? s : []; } catch (e) { return []; }
  }
  /** Ultimo prezzo della serie con data <= k (null se la serie non arriva a quella data). */
  function prezzoAl(serie, k) {
    var p = null;
    for (var i = 0; i < serie.length; i++) { if (serie[i][0] <= k) p = num(serie[i][1]); else break; }
    return p;
  }
  /** Rendimento % tra k giorni fa e l'ultimo punto della serie (null se la serie è troppo corta). */
  function rendimento(serie, giorni) {
    if (serie.length < 2) return null;
    var ult = serie[serie.length - 1], da = sposta(ult[0], -giorni);
    if (serie[0][0] > sposta(da, 10)) return null;
    var a = prezzoAl(serie, da), b = num(ult[1]);
    return a && b ? arr((b / a - 1) * 100, 1) : null;
  }
  function media(serie, n) {
    if (serie.length < n) return null;
    var s = 0; for (var i = serie.length - n; i < serie.length; i++) s += num(serie[i][1]); return s / n;
  }
  function calcoloSerie(serie) {   // serie settimanale: 50 gg ≈ 10 settimane, 200 gg ≈ 40
    var v = serie.map(function (x) { return num(x[1]); }), picco = 0, calo = 0, r = [];
    v.forEach(function (x, i) { if (x > picco) picco = x; if (picco) calo = Math.min(calo, x / picco - 1); if (i) r.push(Math.log(x / v[i - 1])); });
    var m = r.length ? r.reduce(function (a, b) { return a + b; }, 0) / r.length : 0;
    var vol = r.length > 4 ? Math.sqrt(r.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / (r.length - 1)) * Math.sqrt(52) : null;
    return { media50: media(serie, 10), media200: media(serie, 40), calo: serie.length > 4 ? arr(calo * 100, 1) : null, vol: vol === null ? null : arr(vol * 100, 1),
      r1m: rendimento(serie, 30), r1a: rendimento(serie, 365) };
  }
  function cambio(D, valuta) {
    var v = String(valuta || 'EUR').trim().toUpperCase();
    if (!v || v === 'EUR') return 1;
    var r = prezzoDi(D, v + 'EUR'), p = r ? num(r['Prezzo']) : null;
    return p || null;
  }

  // ── bilanci ──
  function annuali(D, tk) {
    var k = chiave(tk), per = {};
    (D.bilanci || []).forEach(function (b) {
      if (chiave(b['Ticker']) !== k) return;
      var p = String(b['Periodo'] || ''), m = p.match(/(\d{4})/);
      if (!m || /q/i.test(p)) return;
      var a = m[1];
      if (!per[a] || String(b['Inserito il'] || '') >= String(per[a]['Inserito il'] || '')) per[a] = b;
    });
    return Object.keys(per).sort().slice(-6).map(function (a) {
      var b = per[a];
      return { anno: +a, ricavi: num(b['Ricavi']), utile: num(b['Utile netto']), fcf: num(b['Flusso cassa libero']), debito: num(b['Debito']), liquidita: num(b['Liquidità']), patrimonio: num(b['Patrimonio']) };
    });
  }
  function fonteBilanci(D, tk) {
    var k = chiave(tk), f = '';
    (D.bilanci || []).forEach(function (b) { if (chiave(b['Ticker']) === k && String(b['Inserito il'] || '') >= f) f = String(b['Fonte'] || ''); });
    return f;
  }

  // ── semafori (SPEC 5.14, G2) ──
  var G = function (c, t) { return { c: c, t: t }; };
  var ND = function (t) { return G('n', t || 'dati mancanti'); };
  function pe(D, tk, an) {
    var r = prezzoDi(D, tk), p = r ? num(r['P/E']) : null;
    if (p !== null && p > 0) return p;
    var cap = r ? num(r['Cap.']) : null, u = an.length ? an[an.length - 1].utile : null;
    return cap && u && u > 0 ? arr(cap / u, 1) : null;
  }
  function peStorico(D, tk, an) {   // stima: prezzo di allora × azioni di oggi (cap ÷ prezzo) ÷ utile dell'anno
    var r = prezzoDi(D, tk), cap = r ? num(r['Cap.']) : null, pr = r ? num(r['Prezzo']) : null, s = serieDi(r);
    if (!cap || !pr || !s.length) return null;
    var azioni = cap / pr, v = [];
    an.forEach(function (a) {
      if (!a.utile || a.utile <= 0) return;
      var p = prezzoAl(s, a.anno + '-12-31');
      if (p) v.push(p * azioni / a.utile);
    });
    return v.length >= 2 ? v.reduce(function (x, y) { return x + y; }, 0) / v.length : null;
  }
  function semCrescita(D, an) {
    var v = par(D, 'Semaforo crescita verde (%)', 10), g = par(D, 'Semaforo crescita giallo (%)', 5);
    var c = an.filter(function (a) { return a.ricavi; });
    if (c.length < 3) return ND('servono 3 anni di bilanci');
    var a = c[0], b = c[c.length - 1], n = b.anno - a.anno;
    if (n < 2 || a.ricavi <= 0) return ND();
    var cagr = (Math.pow(b.ricavi / a.ricavi, 1 / n) - 1) * 100, txt = 'ricavi ' + (cagr >= 0 ? '+' : '') + arr(cagr, 1) + ' %/anno';
    if (b.utile !== null && b.utile <= 0) return G('r', txt + ', utili negativi');
    return G(cagr >= v ? 'v' : cagr >= g ? 'g' : 'r', txt);
  }
  function semQualita(D, an) {
    var u = an[an.length - 1];
    if (!u || !u.ricavi || u.utile === null) return ND();
    var m = u.utile / u.ricavi * 100, roe = u.patrimonio ? u.utile / u.patrimonio * 100 : null;
    var txt = 'margine ' + arr(m, 0) + ' %' + (roe !== null ? ', ROE ' + arr(roe, 0) + ' %' : '') + (u.fcf !== null ? (u.fcf > 0 ? ', cassa libera positiva' : ', cassa libera negativa') : '');
    var mv = par(D, 'Semaforo qualità margine verde (%)', 15), rv = par(D, 'Semaforo qualità ROE verde (%)', 15), mr = par(D, 'Semaforo qualità margine rosso (%)', 5);
    if (m < mr || (u.fcf !== null && u.fcf < 0)) return G('r', txt);
    if (m >= mv && roe !== null && roe >= rv && u.fcf !== null && u.fcf > 0) return G('v', txt);
    return G('g', txt);
  }
  function semSolidita(D, an) {
    var u = an[an.length - 1];
    if (!u || u.debito === null || u.utile === null) return ND();
    if (u.utile <= 0) return G('r', 'utile non positivo');
    var d = u.debito / u.utile, txt = 'debito/utili ' + arr(d, 1);
    return G(d < par(D, 'Semaforo solidità verde', 2) ? 'v' : d < par(D, 'Semaforo solidità giallo', 4) ? 'g' : 'r', txt);
  }
  function semValutazione(D, tk, an) {
    var p = pe(D, tk, an);
    if (p === null) return ND('P/E non disponibile');
    var h = peStorico(D, tk, an), k = par(D, 'Semaforo valutazione oltre storia', 1.2), alto = par(D, 'Semaforo valutazione P/E alto', 30), basso = par(D, 'Semaforo valutazione P/E basso', 15);
    var txt = 'P/E ' + arr(p, 0) + (h ? ' (storia ' + arr(h, 0) + ')' : ' (senza storia)');
    if (h) return G(p <= h || p < basso ? 'v' : p > k * h && p > alto ? 'r' : 'g', txt);
    return G(p < basso ? 'v' : p > alto ? 'r' : 'g', txt);
  }
  function semAndamento(D, tk) {
    var r = prezzoDi(D, tk), p = r ? num(r['Prezzo']) : null, m = r ? num(r['Media 200']) : null, a = r ? num(r['Rend 1a']) : null;
    if (p === null || m === null || a === null) return ND();
    var ind = prezzoDi(D, String(D.par && D.par['Indice di confronto'] || '')), ai = ind ? num(ind['Rend 1a']) : null;
    var sopra = p > m, txt = (sopra ? 'sopra' : 'sotto') + ' media 200 gg, 1 a ' + (a >= 0 ? '+' : '') + arr(a, 0) + ' %' + (ai !== null ? ' vs indice ' + (ai >= 0 ? '+' : '') + arr(ai, 0) + ' %' : '');
    if (ai === null) return G(sopra ? 'v' : 'r', txt);
    return G(sopra && a >= ai ? 'v' : !sopra && a < ai ? 'r' : 'g', txt);
  }
  /** I 5 semafori di un titolo: {crescita, qualita, solidita, valutazione, andamento}, ognuno {c: v|g|r|n, t}. */
  function semafori(D, tk) {
    var an = annuali(D, tk);
    return { crescita: semCrescita(D, an), qualita: semQualita(D, an), solidita: semSolidita(D, an), valutazione: semValutazione(D, tk, an), andamento: semAndamento(D, tk) };
  }
  function lettere(s) { return [s.crescita.c, s.qualita.c, s.solidita.c, s.valutazione.c, s.andamento.c]; }

  // ── clima (G3) ──
  function ultimoMacro(D, ind) {
    var k = norm(ind), r = null;
    (D.macro || []).forEach(function (x) { if (norm(x['Indicatore']) === k && (!r || String(data(x['Data'])) >= String(data(r['Data'])))) r = x; });
    return r ? { valore: num(r['Valore']), data: data(r['Data']), fonte: r['Fonte'] || '' } : null;
  }
  function indiciInfo(D) {
    return (D.indici || []).map(function (i) {
      var r = prezzoDi(D, i.ticker), p = r ? num(r['Prezzo']) : null, m = r ? num(r['Media 200']) : null;
      return { nome: i.nome, ticker: i.ticker, prezzo: p, var1g: r ? num(r['Var %']) : null, r1a: r ? num(r['Rend 1a']) : null, sopra: p !== null && m !== null ? p > m : null, data: r ? data(r['Data']) : '' };
    });
  }
  function clima(D) {
    var ind = indiciInfo(D), noti = ind.filter(function (i) { return i.sopra !== null; }), sopra = noti.filter(function (i) { return i.sopra; }).length;
    var vixR = ultimoMacro(D, 'VIX'), vix = vixR ? vixR.valore : null, vv = par(D, 'Clima VIX verde sotto', 20), vr = par(D, 'Clima VIX rosso sopra', 30), ir = par(D, 'Clima indici rosso fino a', 1);
    var out = { sopra: sopra, indici: ind.length, vix: vix, perc: noti.length ? Math.round(sopra / noti.length * 100) : null };
    if (noti.length < ind.length || !ind.length || vix === null) { out.c = 'n'; out.t = 'dati mancanti'; return out; }
    out.c = sopra === ind.length && vix < vv ? 'v' : sopra <= ir || vix > vr ? 'r' : 'g';
    out.t = sopra + ' indici su ' + ind.length + ' sopra la media a 200 gg · VIX ' + String(arr(vix, 1)).replace('.', ',');
    return out;
  }

  // ── settori e temi ──
  function settori(D) {
    var ref = prezzoDi(D, String(D.par && D.par['ETF di riferimento'] || '')), b1 = ref ? num(ref['Rend 1m']) : null, ba = ref ? num(ref['Rend 1a']) : null;
    return (D.settori || []).map(function (s) {
      var r = prezzoDi(D, s.ticker), a = r ? num(r['Rend 1m']) : null, c = r ? num(r['Rend 1a']) : null;
      var forte = a !== null && c !== null && b1 !== null && ba !== null && a > b1 && c > ba, debole = a !== null && c !== null && b1 !== null && ba !== null && a < b1 && c < ba;
      return { nome: s.nome, ticker: s.ticker, tipo: s.tipo, r1m: a, r1a: c, stato: forte ? 'forte' : debole ? 'debole' : '' };
    });
  }

  // ── tesi, bilanci, da fare ──
  function inPosizione(D, tk) { return (D.posizioni || []).some(function (p) { return !vero(p['Tolto']) && chiave(p['Ticker']) === chiave(tk) && (num(p['Quote']) || 0) > 0; }); }
  function tesiDi(D, tk) {
    var r = null;
    (D.tesi || []).forEach(function (t) { if (!vero(t['Tolto']) && chiave(t['Ticker']) === chiave(tk) && norm(t['Stato']) !== 'chiusa') r = t; });
    return r;
  }
  function osservatoDi(D, tk) { var r = null; (D.osservati || []).forEach(function (o) { if (!vero(o['Tolto']) && chiave(o['Ticker']) === chiave(tk)) r = o; }); return r; }
  /** Avviso bilanci europei (G6): {scatta, motivo} per un titolo non USA. */
  function avvisoBilanci(D, tk) {
    var o = osservatoDi(D, tk), pos = (D.posizioni || []).filter(function (p) { return !vero(p['Tolto']) && chiave(p['Ticker']) === chiave(tk); })[0];
    if (!o && !inPosizione(D, tk)) return { scatta: false };
    if (pos && norm(pos['Tipo']) === 'etf') return { scatta: false };   // gli ETF non hanno bilanci propri
    var usa = o && pieno(o['USA']) ? vero(o['USA']) : (pos ? String(pos['Valuta'] || '').toUpperCase() === 'USD' : false);
    if (usa) return { scatta: false };
    var oggi = D.oggi, N = par(D, 'Giorni avviso bilanci', 100), ult = '';
    (D.bilanci || []).forEach(function (b) { if (chiave(b['Ticker']) === chiave(tk) && data(b['Inserito il']) > ult) ult = data(b['Inserito il']); });
    var ev = '';
    (D.eventi || []).forEach(function (e) {
      if (norm(e['Tipo']) === 'trimestrale' && chiave(e['Ticker']) === chiave(tk) && data(e['Data']) && data(e['Data']) <= oggi && data(e['Data']) > ev) ev = data(e['Data']);
    });
    if (ev && (!ult || ult < ev)) return { scatta: true, motivo: 'trimestrale nuova', evento: ev };
    if (!ult) return { scatta: true, motivo: 'nessun bilancio inserito', evento: ev };
    if (tra(ult, oggi) > N) return { scatta: true, motivo: 'oltre ' + N + ' giorni', evento: ev };
    return { scatta: false };
  }
  function titoliSeguiti(D) {
    var v = [], visto = {};
    (D.osservati || []).forEach(function (o) { if (!vero(o['Tolto']) && pieno(o['Ticker'])) { var k = chiave(o['Ticker']); if (!visto[k]) { visto[k] = 1; v.push(k); } } });
    (D.posizioni || []).forEach(function (p) { if (!vero(p['Tolto']) && pieno(p['Ticker'])) { var k = chiave(p['Ticker']); if (!visto[k]) { visto[k] = 1; v.push(k); } } });
    return v;
  }

  // ── portafoglio ──
  function portafoglio(D) {
    var righe = (D.posizioni || []).filter(function (p) { return !vero(p['Tolto']) && pieno(p['Ticker']); }), out = { righe: [], valore: 0, versato: 0, mancanti: [] };
    righe.forEach(function (p) {
      var tk = chiave(p['Ticker']), q = num(p['Quote']) || 0, carico = num(p['Prezzo carico']) || 0, comm = num(p['Commissioni']) || 0;
      var r = prezzoDi(D, tk), pr = r ? num(r['Prezzo']) : null, cb = cambio(D, p['Valuta']);
      if (pr === null || cb === null) { out.mancanti.push(tk); }
      var valore = pr !== null && cb !== null ? q * pr * cb : null, costo = cb !== null ? (q * carico + comm) * cb : null;
      var o = osservatoDi(D, tk), etf = norm(p['Tipo']) === 'etf';
      out.righe.push({ ticker: tk, nome: p['Nome'] || tk, tipo: etf ? 'ETF' : 'azione', quote: q, prezzo: pr, valuta: String(p['Valuta'] || 'EUR').toUpperCase(), valore: valore, costo: costo,
        guadagnoPerc: valore !== null && costo ? arr((valore / costo - 1) * 100, 1) : null, settore: etf ? 'ETF diversificato' : (o && o['Settore']) || 'non indicato',
        paese: etf ? 'Mondo (ETF)' : (o && o['Paese']) || 'non indicato', data: data(p['Data']), tesi: !!tesiDi(D, tk), manuale: r ? norm(r['Fonte']) === 'manuale' : false });
      if (valore !== null) out.valore += valore;
      if (costo !== null) out.versato += costo;
    });
    out.valore = arr(out.valore, 0); out.versato = arr(out.versato, 0);
    out.guadagno = arr(out.valore - out.versato, 0);
    out.guadagnoPerc = out.versato ? arr((out.valore / out.versato - 1) * 100, 1) : null;
    var tot = out.valore || 1, soglia = par(D, 'Peso massimo per titolo (%)', 10);
    out.righe.forEach(function (r) { r.peso = r.valore !== null ? arr(r.valore / tot * 100, 1) : null; r.troppo = r.peso !== null && r.peso > soglia; });
    function gruppo(campo) {
      var m = {}; out.righe.forEach(function (r) { if (r.valore !== null) m[r[campo]] = (m[r[campo]] || 0) + r.valore; });
      return Object.keys(m).map(function (k) { return { nome: k, perc: arr(m[k] / tot * 100, 0) }; }).sort(function (a, b) { return b.perc - a.perc; });
    }
    out.perSettore = gruppo('settore'); out.perPaese = gruppo('paese'); out.perValuta = gruppo('valuta');
    // confronto con l'ETF di riferimento: stessi versamenti, stesse date
    var ref = prezzoDi(D, String(D.par && D.par['ETF di riferimento'] || '')), sr = serieDi(ref), pr1 = ref ? num(ref['Prezzo']) : null;
    if (sr.length && pr1 && out.righe.length) {
      var quoteEtf = 0, investito = 0, ok = true;
      out.righe.forEach(function (r) {
        var pa = r.data ? prezzoAl(sr, r.data) : null;
        if (!pa || r.costo === null) { ok = false; return; }
        quoteEtf += r.costo / pa; investito += r.costo;
      });
      if (ok && investito) { var ve = quoteEtf * pr1; out.etf = { ticker: String(D.par['ETF di riferimento']), valore: arr(ve, 0), perc: arr((ve / investito - 1) * 100, 1), diff: out.guadagnoPerc === null ? null : arr(out.guadagnoPerc - (ve / investito - 1) * 100, 1) }; }
    }
    // serie settimanale e calo massimo (quote di oggi × prezzi di allora, dal primo acquisto; cambio di oggi)
    var date = {}, serie = {};
    out.righe.forEach(function (r) { serie[r.ticker] = serieDi(prezzoDi(D, r.ticker)); serie[r.ticker].forEach(function (x) { date[x[0]] = 1; }); });
    var primo = out.righe.reduce(function (m, r) { return r.data && (!m || r.data < m) ? r.data : m; }, '');
    var ds = Object.keys(date).sort().filter(function (d) { return !primo || d >= primo; }), vals = [], picco = 0, calo = 0;
    ds.forEach(function (d) {
      var s = 0, ok2 = true;
      out.righe.forEach(function (r) {
        if (r.data && r.data > d) return;
        var p = prezzoAl(serie[r.ticker], d), cb = cambio(D, r.valuta);
        if (p === null || cb === null) { ok2 = false; return; }
        s += r.quote * p * cb;
      });
      if (ok2 && s > 0) { vals.push([d, arr(s, 0)]); if (s > picco) picco = s; calo = Math.min(calo, s / picco - 1); }
    });
    out.serie = vals.slice(-53); out.calo = vals.length > 4 ? arr(calo * 100, 1) : null;
    return out;
  }

  // ── da fare (tablet e Home web) ──
  function daFare(D) {
    var oggi = D.oggi, fra7 = sposta(oggi, 7), out = { trimestrali: [], tesi: [], uscite: [], bilanci: [], senzaTesi: [] };
    (D.eventi || []).forEach(function (e) {
      var k = data(e['Data']);
      if (norm(e['Tipo']) === 'trimestrale' && k >= oggi && k <= fra7) out.trimestrali.push({ ticker: chiave(e['Ticker']), data: k, descrizione: e['Descrizione'] || '' });
    });
    (D.tesi || []).forEach(function (t) {
      if (vero(t['Tolto']) || norm(t['Stato']) === 'chiusa') return;
      var k = data(t['Revisione il']);
      if (k && k <= oggi) out.tesi.push({ ticker: chiave(t['Ticker']), data: k, scaduta: tra(k, oggi) });
    });
    portafoglio(D).righe.forEach(function (r) {
      var t = tesiDi(D, r.ticker), u = t ? num(t['Prezzo uscita']) : null;
      if (!t) { out.senzaTesi.push(r.ticker); return; }
      if (u === null || r.prezzo === null) return;
      var p = (D.posizioni || []).filter(function (x) { return chiave(x['Ticker']) === r.ticker && !vero(x['Tolto']); })[0], carico = p ? num(p['Prezzo carico']) : null;
      var stop = carico === null || u <= carico, toccato = stop ? r.prezzo <= u : r.prezzo >= u;
      if (toccato) out.uscite.push({ ticker: r.ticker, uscita: u, prezzo: r.prezzo, tipo: stop ? 'sotto' : 'sopra' });
    });
    titoliSeguiti(D).forEach(function (tk) { var a = avvisoBilanci(D, tk); if (a.scatta) out.bilanci.push({ ticker: tk, motivo: a.motivo }); });
    out.totale = out.trimestrali.length + out.tesi.length + out.uscite.length + out.bilanci.length + out.senzaTesi.length;
    return out;
  }
  /** Osservati con prezzo e 5 semafori (per la dashboard del tablet e per Ricerca). */
  function osservati(D) {
    return (D.osservati || []).filter(function (o) { return !vero(o['Tolto']) && pieno(o['Ticker']); }).map(function (o) {
      var tk = chiave(o['Ticker']), r = prezzoDi(D, tk), s = semafori(D, tk);
      return { ticker: tk, nome: o['Nome'] || tk, prezzo: r ? num(r['Prezzo']) : null, var1g: r ? num(r['Var %']) : null, valuta: o['Valuta'] || '', sem: lettere(s), data: r ? data(r['Data']) : '', manuale: r ? norm(r['Fonte']) === 'manuale' : false,
        bilanci: avvisoBilanci(D, tk).scatta };
    });
  }
  function notizie(D, n, tickers) {
    var k = (tickers || []).map(chiave);
    return (D.notizie || []).filter(function (x) { return !k.length || k.indexOf(chiave(x['Ticker o Tema'])) >= 0; })
      .sort(function (a, b) { return data(b['Data']) < data(a['Data']) ? -1 : data(b['Data']) > data(a['Data']) ? 1 : 0; }).slice(0, n || 5);
  }

  // ── simulatore (offline, nell'app) ──
  function simula(importo, mensile, anni, rendimenti) {
    var n = Math.max(1, Math.min(60, Math.round(anni || 1))), a = num(importo) || 0, m = num(mensile) || 0;
    var versato = []; for (var y = 0; y <= n; y++) versato.push(a + m * 12 * y);
    return { anni: n, versato: versato, linee: rendimenti.map(function (r) {
      var x = a, o = [x], i = (num(r) || 0) / 100 / 12;
      for (var y = 1; y <= n; y++) { for (var k = 0; k < 12; k++) x = x * (1 + i) + m; o.push(x); }
      return { rendimento: num(r) || 0, valori: o.map(function (v) { return Math.round(v); }) };
    }) };
  }

  /** Tutto insieme, già pronto per il tablet (dashboard) e per la Home della web app. */
  function riepilogo(D) {
    var p = portafoglio(D), dd = daFare(D);
    return { clima: clima(D), indici: indiciInfo(D), portafoglio: { valore: p.valore, versato: p.versato, guadagno: p.guadagno, guadagnoPerc: p.guadagnoPerc, etf: p.etf || null, serie: p.serie, calo: p.calo, troppi: p.righe.filter(function (r) { return r.troppo; }).map(function (r) { return r.ticker; }), vuoto: !p.righe.length },
      daFare: dd, osservati: osservati(D), notizie: notizie(D, 5, titoliSeguiti(D)), macro: { bce: ultimoMacro(D, 'BCE tasso'), fed: ultimoMacro(D, 'Fed tasso'), eurusd: ultimoMacro(D, 'EURUSD'), vix: ultimoMacro(D, 'VIX') } };
  }

  return { norm: norm, num: num, pieno: pieno, vero: vero, sposta: sposta, tra: tra, data: data, arr: arr, chiave: chiave, prezzoDi: prezzoDi, serieDi: serieDi, prezzoAl: prezzoAl, rendimento: rendimento,
    calcoloSerie: calcoloSerie, cambio: cambio, annuali: annuali, fonteBilanci: fonteBilanci, semafori: semafori, lettere: lettere, clima: clima, indiciInfo: indiciInfo, ultimoMacro: ultimoMacro,
    settori: settori, tesiDi: tesiDi, osservatoDi: osservatoDi, inPosizione: inPosizione, avvisoBilanci: avvisoBilanci, titoliSeguiti: titoliSeguiti, portafoglio: portafoglio, daFare: daFare,
    osservati: osservati, notizie: notizie, simula: simula, riepilogo: riepilogo };
})();
// INVEST-FINE
