// v20 (SPEC v20 §5.5): motore del cibo. Solo calcoli, niente pagina e niente foglio: lo stesso testo è copiato in
// apps-script/Codice.gs tra "CIBO-INIZIO" e "CIBO-FINE" (strumenti/prova-cibo-v20.js controlla che siano uguali).
// D = { alimenti, piatti, piani, calendario, giorni, storico, uscite, scheda, peso, mangiato, par }: righe come oggetti, date "aaaa-mm-gg".
// CIBO-INIZIO
var CIBO = (function () {
  var MOMENTI = ['Colazione', 'Metà mattina', 'Pranzo', 'Metà pomeriggio', 'Cena', 'Dopo cena'];
  var SETT = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
  var MACRO = [['kcal', 'Kcal'], ['p', 'Proteine (g)'], ['c', 'Carboidrati (g)'], ['g', 'Grassi (g)']];
  var MICRO = [['fibra', 'Fibra (g)', 'Fibra'], ['calcio', 'Calcio (mg)', 'Calcio'], ['ferro', 'Ferro (mg)', 'Ferro'], ['magnesio', 'Magnesio (mg)', 'Magnesio'],
    ['potassio', 'Potassio (mg)', 'Potassio'], ['zinco', 'Zinco (mg)', 'Zinco'], ['folati', 'Folati (µg)', 'Folati'], ['b12', 'B12 (µg)', 'Vit. B12'],
    ['vitc', 'Vitamina C (mg)', 'Vit. C'], ['vitd', 'Vitamina D (µg)', 'Vit. D'], ['omega3', 'Omega-3 (g)', 'Omega-3'],
    ['sodio', 'Sodio (mg)', 'Sodio'], ['zuccheri', 'Zuccheri (g)', 'Zuccheri'], ['saturi', 'Saturi (g)', 'Saturi']];
  var TETTI = ['sodio', 'zuccheri', 'saturi'];
  var GUIDA = { carboidrati: 'c', proteine: 'p', legumi: 'p', grassi: 'g', frutta: 'c', latticini: 'p', spuntini: 'c' };
  var GRUPPI = ['carboidrati', 'proteine', 'legumi', 'grassi', 'frutta', 'latticini', 'spuntini', 'verdura', 'altro'];

  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function num(v) { var x = Number(String(v == null ? '' : v).replace(',', '.')); return isNaN(x) ? 0 : x; }
  function vero(v) { return v === true || norm(v) === 'true' || norm(v) === 'vero' || norm(v) === 'si'; }
  function pieno(v) { return v !== '' && v !== null && v !== undefined; }
  function due(n) { return (n < 10 ? '0' : '') + n; }
  function utc(k) { var p = String(k).slice(0, 10).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function sposta(k, n) { var d = new Date(utc(k) + n * 864e5); return d.getUTCFullYear() + '-' + due(d.getUTCMonth() + 1) + '-' + due(d.getUTCDate()); }
  function tra(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }
  function ds(k) { return (new Date(utc(k)).getUTCDay() + 6) % 7; }   // 0 = lunedì
  function lunedi(k) { return sposta(k, -ds(k)); }
  function data(v) { return /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''; }
  function zero() { var t = { kcal: 0, p: 0, c: 0, g: 0 }; MICRO.forEach(function (m) { t[m[0]] = 0; }); return t; }
  function somma(a, b, k) { Object.keys(a).forEach(function (x) { a[x] += (b[x] || 0) * (k == null ? 1 : k); }); return a; }
  function par(D, nome, def) { var v = D.par ? D.par[nome] : ''; return pieno(v) && !isNaN(num(v)) && String(v).trim() !== '' ? num(v) : def; }
  function testo(D, nome, def) { var v = D.par ? D.par[nome] : ''; return pieno(v) ? String(v) : def; }

  /** Indici (una volta sola per D: chi cambia i dati crea un D nuovo). */
  function ind(D) {
    if (D._i) return D._i;
    var x = { al: {}, piatti: {}, cal: {}, giorni: {}, storico: {}, uscite: {}, all: {}, fascia: {}, piani: {}, peso: {}, mang: {} };
    (D.alimenti || []).forEach(function (a) { if (vero(a['Per 100 g']) && pieno(a.Nome)) x.al[norm(a.Nome)] = a; });
    (D.piatti || []).forEach(function (r) { if (pieno(r.Piatto) && pieno(r.Alimento)) (x.piatti[norm(r.Piatto)] = x.piatti[norm(r.Piatto)] || []).push(r); });
    (D.calendario || []).forEach(function (r) { var k = data(r['Lunedì']); if (k && pieno(r.Piano)) x.cal[k] = String(r.Piano).trim(); });
    (D.giorni || []).forEach(function (r) { var k = data(r.Data); if (k && !vero(r.Annullato)) (x.giorni[k] = x.giorni[k] || []).push(r); });
    Object.keys(x.giorni).forEach(function (k) {
      x.giorni[k].sort(function (a, b) { var m = String(a['Modificato il'] || ''), q = String(b['Modificato il'] || ''); return m < q ? -1 : m > q ? 1 : 0; });
    });
    (D.storico || []).forEach(function (r) { var k = data(r.Data); if (k) x.storico[k] = r; });
    (D.mangiato || []).forEach(function (r) { var k = data(r.Data); if (k && pieno(r.Voce)) (x.mang[k] = x.mang[k] || []).push(r); });
    (D.uscite || []).forEach(function (u) { var k = data(u.Data); if (k) x.uscite[k] = Math.max(x.uscite[k] || 0, num(u['Dislivello (m)'])); });
    (D.scheda || []).forEach(function (e) {
      var g = norm(e.Giorno);
      if (pieno(e.Esercizio)) x.all[g] = true;
      if (pieno(e.Fascia) && !x.fascia[g]) x.fascia[g] = norm(e.Fascia);
    });
    (D.piani || []).forEach(function (r) { if (pieno(r.Piano) && pieno(r.Voce)) (x.piani[norm(r.Piano)] = x.piani[norm(r.Piano)] || []).push(r); });
    (D.peso || []).forEach(function (r) { var k = data(r.Data); if (k && num(r['Peso (kg)']) > 0) x.peso[k] = num(r['Peso (kg)']); });
    Object.defineProperty(D, '_i', { value: x, configurable: true });
    return x;
  }

  function dal(D) { return data(testo(D, 'Cibo dal', '')); }
  function attivo(D, k) { var d = dal(D); return !!d && k >= d && (D.piani || []).length > 0; }
  /** v21: dal giorno "Diario dal" conta il mangiato (scheda Mangiato); prima vale il piano con le eccezioni, come nella v20. */
  function diarioDal(D) { return data(testo(D, 'Diario dal', '')); }
  function conDiario(D, k) { var d = diarioDal(D); return !!d && k >= d; }
  function nomiPiani(D) { var out = [], v = {}; (D.piani || []).forEach(function (r) { var n = String(r.Piano || '').trim(); if (n && !v[norm(n)]) { v[norm(n)] = 1; out.push(n); } }); return out; }
  function rotazione(D) {
    var r = testo(D, 'Rotazione piani', '').split(',').map(function (s) { return s.trim(); }).filter(String);
    return r.length ? r : nomiPiani(D).slice(0, 2);
  }
  /** Piano della settimana di k: scelto a mano, altrimenti la rotazione dal lunedì del parametro. */
  function pianoDi(D, k) {
    var l = lunedi(k), x = ind(D);
    if (x.cal[l]) return x.cal[l];
    var r = rotazione(D);
    if (!r.length) return '';
    var da = lunedi(data(testo(D, 'Rotazione dal', '')) || dal(D) || l), s = Math.round(tra(da, l) / 7);
    return r[((s % r.length) + r.length) % r.length];
  }
  function gradino(D, k) {
    var d = data(testo(D, 'Gradino dal', '')), a = par(D, 'Gradino attuale', 0);
    return d && k < d ? par(D, 'Gradino prima', a) : a;
  }
  function evento(D, k, cosa) { var v = null; (ind(D).giorni[k] || []).forEach(function (r) { if (norm(r.Cosa) === cosa) v = String(r.Voce || ''); }); return v; }

  /** { tipo, fascia, bonus, piano, gradino, obiettivo } di un giorno; forza = { tipo, fascia } per le varianti del tablet. */
  function info(D, k, forza) {
    var x = ind(D), g = norm(SETT[ds(k)]), st = x.storico[k];
    var t = (forza && forza.tipo) || evento(D, k, 'tipo') || (st && pieno(st.Tipo) ? String(st.Tipo) : x.all[g] ? 'A' : 'R');
    var f = (forza && forza.fascia) || evento(D, k, 'fascia') || (st && pieno(st.Fascia) ? String(st.Fascia) : x.fascia[g] || 'sera');
    f = norm(f);
    if (['mattina', 'pomeriggio', 'sera'].indexOf(f) < 0) f = 'sera';
    var b = evento(D, k, 'bonus'), auto = (x.uscite[k] || 0) >= par(D, 'Bonus montagna dislivello (m)', 500);
    var bonus = (b === null ? (st && pieno(st.Bonus) && !auto ? num(st.Bonus) > 0 : auto) : vero(b)) ? par(D, 'Bonus montagna (kcal)', 400) : 0;
    t = t === 'A' ? 'A' : 'R';
    var piano = st && pieno(st.Piano) ? String(st.Piano) : pianoDi(D, k), liv = st && pieno(st.Gradino) ? num(st.Gradino) : gradino(D, k);
    return { tipo: t, fascia: f, bonus: bonus, bonusAuto: auto, piano: piano, gradino: liv,
      obiettivo: par(D, t === 'A' ? 'Kcal giorno allenamento' : 'Kcal giorno riposo', t === 'A' ? 2400 : 2200) + kcalGradini(D, piano, liv) + bonus };
  }
  /** I gradini alzano anche l'obiettivo: somma delle loro kcal medie, arrotondata a 10 (altrimenti la settimana sarebbe sempre "sopra"). */
  function kcalGradini(D, piano, n) {
    if (!(n > 0) || D.senzaGradini) return 0;
    var x = ind(D), q = norm(piano) + '|' + n;
    x.kg = x.kg || {};
    if (x.kg[q] === undefined) { var s = 0; for (var j = 1; j <= Math.min(n, 20); j++) s += kcalGradino(D, piano, j); x.kg[q] = Math.round(s / 10) * 10; }
    return x.kg[q];
  }
  function promossi(tipo, fascia) { return tipo !== 'A' ? ['', ''] : fascia === 'mattina' ? ['Colazione', 'Metà mattina'] : ['Metà pomeriggio', 'Cena']; }
  function quandoVale(q, i) {
    q = norm(q);
    var sera = i.tipo === 'A' && i.fascia !== 'mattina', mat = i.tipo === 'A' && i.fascia === 'mattina';
    return !q || (q === 'a' && i.tipo === 'A') || (q === 'r' && i.tipo === 'R') || (q === 'a sera' && sera) || (q === 'a mattina' && mat) || (q === 'non a sera' && !sera);
  }
  function tipoVoce(D, r) { var n = norm(r.Voce), x = ind(D); return norm(r['Tipo voce']) === 'piatto' || (!x.al[n] && x.piatti[n]) ? 'piatto' : 'alimento'; }
  function pesoPiatto(D, nome) { return (ind(D).piatti[norm(nome)] || []).reduce(function (s, r) { return s + num(r.Grammi); }, 0); }
  function voceDa(D, momento, voce, g, rid) {
    var t = tipoVoce(D, { Voce: voce });
    return { m: momento, voce: String(voce).trim(), tipo: t, g: num(g) || (t === 'piatto' ? pesoPiatto(D, voce) : 0), rid: rid || '', aum: 0 };
  }
  /** Ingredienti [{ voce, g }] di una voce (un piatto si apre in proporzione ai grammi). */
  function ingredienti(D, v) {
    if (v.tipo !== 'piatto') return [{ voce: v.voce, g: v.g }];
    var tot = pesoPiatto(D, v.voce), extra = v.extra || {};
    var base = v.g - Object.keys(extra).reduce(function (s, n) { return s + extra[n]; }, 0);
    return (ind(D).piatti[norm(v.voce)] || []).map(function (r) {
      return { voce: String(r.Alimento).trim(), g: num(r.Grammi) * (tot > 0 ? base / tot : 1) + (extra[norm(r.Alimento)] || 0) };
    });
  }
  function trovaMomento(m) { var n = norm(m); for (var i = 0; i < MOMENTI.length; i++) if (norm(MOMENTI[i]) === n) return MOMENTI[i]; return ''; }

  /** Voci del piano per un giorno, senza eccezioni: base, aggiunta A, gradini (nell'ordine). */
  function base(D, k, i) {
    var g = norm(SETT[ds(k)]), righe = (ind(D).piani[norm(i.piano)] || []).filter(function (r) {
      return (!pieno(r.Giorno) || norm(r.Giorno) === g) && quandoVale(r.Quando, i) && num(r.Gradino) <= i.gradino;
    });
    righe = righe.map(function (r, n) { return { r: r, n: n }; }).sort(function (a, b) {
      var sa = norm(a.r.Modo) === 'sostituisci momento' ? 1 : 0, sb = norm(b.r.Modo) === 'sostituisci momento' ? 1 : 0;
      return num(a.r.Gradino) - num(b.r.Gradino) || sa - sb || a.n - b.n;
    }).map(function (x) { return x.r; });
    var out = [], svuotati = {};
    righe.forEach(function (r) {
      var modo = norm(r.Modo), m = trovaMomento(r.Momento), n = norm(r.Voce), liv = num(r.Gradino);
      if (modo === 'aumenta') {
        out.forEach(function (v) {
          if (m && v.m !== m) return;
          if (norm(v.voce) === n) { v.g += num(r.Grammi); v.aum += num(r.Grammi); }
          else if (v.tipo === 'piatto' && ingredienti(D, v).some(function (z) { return norm(z.voce) === n; })) {
            v.extra = v.extra || {}; v.extra[n] = (v.extra[n] || 0) + num(r.Grammi); v.g += num(r.Grammi); v.aum += num(r.Grammi);
          }
        });
        return;
      }
      if (!m) return;
      if (modo === 'sostituisci momento' && !svuotati[m + '|' + liv]) { svuotati[m + '|' + liv] = 1; out = out.filter(function (v) { return v.m !== m; }); }
      out.push(voceDa(D, m, r.Voce, r.Grammi, r.ID));
    });
    return out;
  }
  function ecc(r) { return ['sostituisci', 'aggiungi', 'togli', 'grammi'].indexOf(norm(r.Cosa)) >= 0; }
  function applica(D, voci, righe) {
    var out = voci.map(function (v) { return Object.assign({}, v); });
    righe.filter(ecc).forEach(function (r) {
      var c = norm(r.Cosa), m = trovaMomento(r.Momento), n = norm(r.Voce), j = -1;
      if (c === 'aggiungi') { if (m) out.push(Object.assign(voceDa(D, m, r['Voce nuova'] || r.Voce, r.Grammi, ''), { ecc: 'aggiungi', eid: r.ID })); return; }
      out.forEach(function (v, q) { if (j < 0 && v.m === m && (norm(v.voce) === n || (v.ecc && norm(v.era) === n))) j = q; });
      if (j < 0) return;
      var v = out[j];
      if (c === 'togli') { out.splice(j, 1); return; }
      var nuova = c === 'sostituisci' ? voceDa(D, m, r['Voce nuova'], r.Grammi, v.rid) : Object.assign({}, v, { g: num(r.Grammi), extra: null });
      out[j] = Object.assign(nuova, { ecc: c, eid: r.ID, era: v.era || v.voce, eraG: v.eraG || v.g, aum: c === 'grammi' ? v.aum : 0 });
    });
    out.sort(function (a, b) { return MOMENTI.indexOf(a.m) - MOMENTI.indexOf(b.m); });
    return out;
  }
  /** Nutrienti di una voce; "manca" = alimenti sconosciuti, "inc" = alimenti senza tutti i micro. */
  function nutri(D, v) {
    var t = zero(), x = ind(D), manca = [], inc = [];
    ingredienti(D, v).forEach(function (z) {
      var a = x.al[norm(z.voce)];
      if (!a) { manca.push(z.voce); return; }
      MACRO.forEach(function (m) { t[m[0]] += num(a[m[1]]) * z.g / 100; });
      var buco = false;
      MICRO.forEach(function (m) { if (!pieno(a[m[1]])) buco = true; t[m[0]] += num(a[m[1]]) * z.g / 100; });
      if (buco) inc.push(z.voce);
    });
    return { t: t, manca: manca, inc: inc };
  }
  function unici(l) { var v = {}; return l.filter(function (s) { if (v[norm(s)]) return false; return (v[norm(s)] = 1); }); }
  function json(v, def) { try { return v ? JSON.parse(v) : def; } catch (e) { return def; } }

  /** Giornata: { k, info, voci, tot, manca, inc, eccezioni, attivo, chiuso }. Un giorno chiuso parte dalle voci congelate. */
  function giornata(D, k, forza) {
    var i = info(D, k, forza), x = ind(D), st = x.storico[k], righe = x.giorni[k] || [];
    var rifai = st && (String(st.Tipo) !== i.tipo || (norm(st.Fascia) !== i.fascia && i.tipo === 'A'));
    var b = !attivo(D, k) ? [] : st && pieno(st.Voci) && !rifai ? json(st.Voci, []).map(function (z) {
      return { m: z[0], voce: z[1], g: num(z[2]), tipo: tipoVoce(D, { Voce: z[1] }), rid: '', aum: 0, extra: z[3] || null };
    }) : base(D, k, i);
    var nuovo = conDiario(D, k), voci = applica(D, b, nuovo ? [] : righe), tot = zero(), manca = [], inc = [], pr = promossi(i.tipo, i.fascia);
    voci.forEach(function (v) { var q = nutri(D, v); v.t = q.t; somma(tot, q.t); manca = manca.concat(q.manca); inc = inc.concat(q.inc); });
    // i totali di un giorno chiuso non cambiano se cambiano gli alimenti; si ricalcolano solo se è stato corretto dopo la chiusura
    var corretto = st && (rifai || righe.some(function (r) { return String(r['Modificato il'] || '') > String(st['Modificato il'] || ''); }));
    if (st && !nuovo && pieno(st.Nutrienti) && !corretto) { var s = json(st.Nutrienti, null); if (s) { tot = Object.assign(zero(), s); inc = json(st['Voci incomplete'], inc); } }
    return { k: k, info: i, voci: voci, base: b, tot: tot, mangiate: nuovo ? (st && pieno(st['Kcal piano']) && !rifai ? num(st['Kcal piano']) : tot.kcal) : tot.kcal + (attivo(D, k) ? i.bonus : 0), manca: unici(manca), inc: unici(inc), pre: pr[0], post: pr[1],
      eccezioni: nuovo ? 0 : righe.filter(ecc).length, attivo: attivo(D, k), chiuso: !!st, corretto: !!corretto };
  }

  // ── Diario del mangiato (v21) ──
  function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, '_').slice(0, 50); }
  /** Voci del piano come vanno nel diario: i grammi in più di un gradino dentro un piatto diventano una voce a parte. ID fissi. */
  function vociDaCopiare(D, k, voci) {
    var visti = {}, out = [];
    function agg(m, voce, tipo, g) {
      var q = m + '|' + slug(voce), n = visti[q] = (visti[q] || 0) + 1;
      if (g > 0) out.push({ id: 'MAN-' + k + '-' + slug(m) + '-P-' + slug(voce) + (n > 1 ? '-' + n : ''), m: m, voce: voce, tipo: tipo, g: Math.round(g * 10) / 10 });
    }
    voci.forEach(function (v) {
      var extra = v.extra || {}, e = Object.keys(extra).reduce(function (s, n) { return s + extra[n]; }, 0);
      agg(v.m, v.voce, v.tipo, v.g - e);
      Object.keys(extra).forEach(function (n) { var a = ind(D).al[n]; agg(v.m, a ? String(a.Nome) : n, 'alimento', extra[n]); });
    });
    return out;
  }
  /** Ciò che si è mangiato: { voci, tot, kcal, vuoto, nuovo, g (giornata del piano), … }. Prima di "Diario dal" = la giornata della v20. */
  function diario(D, k) {
    var g = giornata(D, k), x = ind(D), st = x.storico[k], righe = x.mang[k];
    var r = { k: k, g: g, info: g.info, attivo: g.attivo, nuovo: conDiario(D, k), piano: g.mangiate };
    if (!r.nuovo) return Object.assign(r, { voci: g.voci, tot: g.tot, kcal: g.mangiate, vuoto: !g.attivo, manca: g.manca, inc: g.inc });
    var voci = righe ? righe.filter(function (z) { return !vero(z.Tolto) && trovaMomento(z.Momento) && num(z.Grammi) > 0; }).map(function (z) {
      return { id: String(z.ID || ''), m: trovaMomento(z.Momento), voce: String(z.Voce).trim(), tipo: tipoVoce(D, { Voce: z.Voce, 'Tipo voce': z['Tipo voce'] }), g: num(z.Grammi), origine: norm(z.Origine) === 'piano' ? 'piano' : 'mio' };
    }) : st ? json(st.Mangiato, []).map(function (z) { return { id: '', m: z[0], voce: z[1], g: num(z[2]), tipo: tipoVoce(D, { Voce: z[1] }), origine: z[3] }; }) : [];
    voci = voci.map(function (v, n) { return { v: v, n: n }; }).sort(function (a, b) { return MOMENTI.indexOf(a.v.m) - MOMENTI.indexOf(b.v.m) || a.n - b.n; }).map(function (z) { return z.v; });
    var tot = zero(), manca = [], inc = [];
    voci.forEach(function (v) { var q = nutri(D, v); v.t = q.t; somma(tot, q.t); manca = manca.concat(q.manca); inc = inc.concat(q.inc); });
    // giorno chiuso: i totali congelati valgono finché le voci non cambiano
    var corretto = st && (righe || []).some(function (z) { return String(z['Modificato il'] || '') > String(st['Modificato il'] || ''); });
    if (st && pieno(st.Nutrienti) && !corretto) { var s = json(st.Nutrienti, null); if (s) { tot = Object.assign(zero(), s); inc = json(st['Voci incomplete'], inc); } }
    return Object.assign(r, { voci: voci, tot: tot, kcal: tot.kcal, vuoto: !g.attivo || !voci.length, manca: unici(manca), inc: unici(inc) });
  }
  function rigaMangiato(k, v, origine, tolto) {
    return { scheda: 'Mangiato', id: v.id, valori: { 'Data': k, 'Momento': v.m, 'Tipo voce': v.tipo, 'Voce': v.voce, 'Grammi': v.g, 'Origine': origine, 'Tolto': !!tolto } };
  }
  /** "✓ come da piano" di un momento: acceso = copia le voci del piano; spento = toglie solo quelle copiate. */
  function opsComeDaPiano(D, k, m, acceso) {
    var d = diario(D, k);
    if (!acceso) return d.voci.filter(function (v) { return v.m === m && v.origine === 'piano' && v.id; }).map(function (v) { return rigaMangiato(k, v, 'piano', true); });
    return vociDaCopiare(D, k, d.g.voci).filter(function (v) { return v.m === m; }).map(function (v) { return rigaMangiato(k, v, 'piano', false); });
  }
  /** Voci copiate dal piano e poi cambiate (prima di toglierle si chiede conferma). */
  function copiateCambiate(D, k, m) {
    var d = diario(D, k), p = {};
    vociDaCopiare(D, k, d.g.voci).forEach(function (v) { p[v.id] = v.g; });
    return d.voci.filter(function (v) { return v.m === m && v.origine === 'piano' && p[v.id] !== undefined && Math.abs(p[v.id] - v.g) > 0.05; });
  }
  /** Grammi che servono per pareggiare le voci del piano di quel momento: stesso gruppo = nutriente guida, altrimenti kcal. Al massimo 3. */
  function pareggia(D, voce, voci) {
    var x = ind(D), a = x.al[norm(voce)], gr = a ? norm(a.Gruppo) : '', cento = nutri(D, { voce: voce, tipo: tipoVoce(D, { Voce: voce }), g: 100 }).t;
    return voci.map(function (v) {
      var b = v.tipo === 'piatto' ? null : x.al[norm(v.voce)], stesso = !!(a && b && gr && norm(b.Gruppo) === gr), guida = (stesso && GUIDA[gr]) || 'kcal';
      return { voce: v.voce, qui: v.g, gr: cento[guida] > 0 ? Math.round(nutri(D, v).t[guida] / cento[guida] * 100 / 5) * 5 : 0, guida: guida, stesso: stesso };
    }).filter(function (o) { return o.gr > 0 && o.gr <= 1500; }).sort(function (p, q) { return (q.stesso ? 1 : 0) - (p.stesso ? 1 : 0); }).slice(0, 3);
  }
  /** Usati di recente: [{ voce, tipo, g }], il più recente prima. */
  function recenti(D, n) {
    var v = {};
    return (D.mangiato || []).filter(function (r) { return pieno(r.Voce) && !vero(r.Tolto); }).slice().sort(function (a, b) {
      var p = String(a['Modificato il'] || ''), q = String(b['Modificato il'] || ''); return p > q ? -1 : p < q ? 1 : 0;
    }).filter(function (r) { var q = norm(r.Voce); if (v[q] || !(ind(D).al[q] || ind(D).piatti[q])) return false; return (v[q] = 1); }).slice(0, n)
      .map(function (r) { return { voce: String(r.Voce).trim(), tipo: tipoVoce(D, r), g: num(r.Grammi) }; });
  }

  /** Alimenti dello stesso gruppo con i grammi che pareggiano il nutriente guida (arrotondati a 5). */
  function equivalenti(D, voce, g) {
    var x = ind(D), a = x.al[norm(voce)];
    if (!a) return [];
    var gr = norm(a.Gruppo), guida = GUIDA[gr], col = guida ? MACRO.filter(function (m) { return m[0] === guida; })[0][1] : '';
    var qui = guida ? num(a[col]) * g / 100 : 0;
    return Object.keys(x.al).filter(function (n) { return n !== norm(voce) && norm(x.al[n].Gruppo) === gr; }).map(function (n) {
      var b = x.al[n];
      var q = !guida ? g : num(b[col]) > 0 && qui > 0 ? Math.max(5, Math.round(qui / num(b[col]) * 100 / 5) * 5) : 0;
      var o = { voce: b.Nome, gr: q, guida: guida || '' };   // gr = grammi (g = grassi)
      MACRO.forEach(function (m) { o[m[0]] = Math.round(num(b[m[1]]) * q / 100 * 10) / 10; o['d' + m[0]] = Math.round(num(b[m[1]]) * q / 100 - num(a[m[1]]) * g / 100); });
      return o;
    }).filter(function (o) { return o.gr > 0 && o.gr <= 1500; }).sort(function (p, q) { return Math.abs(p.dkcal) - Math.abs(q.dkcal) || (p.voce < q.voce ? -1 : 1); });
  }

  function target(D, ob) {
    var pmin = par(D, 'Proteine min (g)', 0), pmax = par(D, 'Proteine max (g)', 0), gmin = par(D, 'Grassi min (g)', 0), gmax = par(D, 'Grassi max (g)', 0);
    var p = pmin && pmax ? (pmin + pmax) / 2 : par(D, 'Obiettivo proteine (g)', 140), g = gmin && gmax ? (gmin + gmax) / 2 : par(D, 'Obiettivo grassi (g)', 70);
    return { p: Math.round(p), pmin: pmin, pmax: pmax, g: Math.round(g), gmin: gmin, gmax: gmax, c: Math.max(0, Math.round((ob - p * 4 - g * 9) / 4)) };
  }
  /** Riferimenti dei micro: parametro "Riferimenti micro" ("calcio=1000; zuccheri=15%; …"; % = % delle kcal). */
  function riferimenti(D) {
    var o = {};
    testo(D, 'Riferimenti micro', '').split(';').forEach(function (s) { var p = s.split('='); if (p.length === 2 && num(String(p[1]).replace('%', '')) > 0) o[norm(p[0])] = { v: num(String(p[1]).replace('%', '').trim()), pct: p[1].indexOf('%') >= 0 }; });
    return o;
  }
  /**
   * Settimana di k: giorni, kcal contro obiettivo, macro, micro medi con lo stato. v21: kcal, tot = mangiato fino a oggi; obiettivo, obM = settimana
   * intera; scarto = giorni chiusi e non vuoti; media e micro = mangiato per passati e oggi (vuoti esclusi), piano per i futuri.
   */
  function settimana(D, k, oggi) {
    var l = lunedi(k), gg = [], t = zero(), n = 0, kc = 0, ob = 0, inc = [], manca = [], nuova = !!oggi && conDiario(D, sposta(l, 6));
    var tt = zero(), obM = { p: 0, c: 0, g: 0 }, kcC = 0, obC = 0, chiusi = 0, vuoti = 0;
    for (var j = 0; j < 7; j++) {
      var d = diario(D, sposta(l, j)), futuro = nuova && d.k > oggi, f = d.info, tg = target(D, f.obiettivo);
      var q = futuro ? d.g : d, vuoto = nuova && d.nuovo && !futuro && d.vuoto;
      gg.push({ k: d.k, tipo: f.tipo, fascia: f.fascia, kcal: futuro ? 0 : d.kcal, bonus: f.bonus, obiettivo: f.obiettivo, attivo: d.attivo, p: q.tot.p, c: q.tot.c, g: q.tot.g, piano: f.piano,
        kcalPiano: d.piano, vuoto: vuoto, futuro: futuro, nuovo: d.nuovo });
      if (!d.attivo) continue;
      ob += f.obiettivo; obM.p += tg.p; obM.c += tg.c; obM.g += tg.g;
      if (!futuro) { kc += d.kcal; somma(tt, d.tot); }
      if (vuoto) { if (d.k < oggi) vuoti++; continue; }
      if (!futuro && (!nuova || d.k < oggi)) { chiusi++; kcC += d.kcal; obC += f.obiettivo; }
      n++; somma(t, q.tot); inc = inc.concat(q.inc); manca = manca.concat(q.manca);
    }
    var m = somma(zero(), t, n ? 1 / n : 0), rif = riferimenti(D), toll = par(D, 'Tolleranza settimana (%)', 5), scarto = obC ? (kcC / obC - 1) * 100 : 0;
    var micro = MICRO.map(function (x) {
      var f = rif[x[0]], v = m[x[0]], r = f ? (f.pct ? m.kcal * f.v / 100 / (x[0] === 'saturi' || x[0] === 'omega3' ? 9 : 4) : f.v) : 0, tetto = TETTI.indexOf(x[0]) >= 0;
      return { id: x[0], nome: x[2], unita: (x[1].match(/\((.+)\)/) || [])[1], v: v, rif: r, tetto: tetto, stato: !r ? '' : tetto ? (v > r ? 'sopra' : 'ok') : v < r ? 'basso' : 'ok' };
    });
    return { lun: l, giorni: gg, n: n, kcal: kc, obiettivo: ob, scarto: scarto, stato: !chiusi ? '' : Math.abs(scarto) <= toll ? 'ok' : scarto > 0 ? 'sopra' : 'sotto',
      media: m, micro: micro, inc: unici(inc), manca: unici(manca), piano: pianoDi(D, l), gradino: gradino(D, k),
      nuova: nuova, tot: tt, obM: obM, chiusi: chiusi, vuoti: vuoti };
  }

  function mediaPeso(D, lun) { var x = ind(D), s = 0, c = 0; for (var j = 0; j < 7; j++) { var v = x.peso[sposta(lun, j)]; if (v) { s += v; c++; } } return { m: c ? s / c : 0, c: c }; }
  function gradinoMax(D, piano) { return (ind(D).piani[norm(piano)] || []).reduce(function (m, r) { return Math.max(m, num(r.Gradino)); }, 0); }
  /** Verdetto al lunedì "lun" sulle settimane chiuse prima (SPEC §5.5). previsione = la settimana prima di lun è ancora in corso. */
  function verdetto(D, lun) {
    var d0 = dal(D);
    if (!d0) return { esito: 'spento', testo: 'Piano non attivo' };
    var rif = ds(d0) === 0 ? d0 : sposta(lunedi(d0), 7), w = sposta(lun, -7), i = Math.round(tra(rif, w) / 7), min = par(D, 'Gradini: pesate minime', 3);
    var a = mediaPeso(D, w), b = mediaPeso(D, sposta(w, -7)), c = mediaPeso(D, sposta(w, -14));
    var r = { lun: lun, settimana: w, media: a.m, prima: b.m, pesate: a.c, gradino: par(D, 'Gradino attuale', 0), delta: a.c && b.c ? Math.round((a.m - b.m) * 1000) / 1000 : null };
    if (i <= 0) return Object.assign(r, { esito: 'riferimento', testo: 'Settimana di riferimento' });
    if (a.c < min || b.c < min) return Object.assign(r, { esito: 'insufficienti', testo: 'Dati insufficienti: gradino invariato' });
    var bassa = par(D, 'Gradini: soglia bassa (kg)', 0.25), alta = par(D, 'Gradini: soglia alta (kg)', 0.5), subito = par(D, 'Gradini: soglia subito (kg)', 0.8);
    r.bassa = bassa;
    if (i >= 2 && r.delta > subito) return Object.assign(r, { esito: 'fermo', testo: 'Fermo: oltre la soglia in una settimana' });
    if (i >= 2) {
      if (c.c < min) return Object.assign(r, { esito: 'insufficienti', testo: 'Dati insufficienti: gradino invariato' });
      var dp = Math.round((b.m - c.m) * 1000) / 1000;
      if (r.delta > alta && dp > alta) return Object.assign(r, { esito: 'fermo', testo: 'Fermo: oltre la soglia alta per 2 settimane' });
      if (r.delta < bassa && dp < bassa) {
        var gd = data(testo(D, 'Gradino dal', ''));
        if (gd && sposta(w, -7) < gd) return Object.assign(r, { esito: 'invariato', testo: 'Invariato: 2 settimane dall\'ultimo cambio' });
        var max = rotazione(D).reduce(function (m, p) { return Math.max(m, gradinoMax(D, p)); }, 0);
        if (r.gradino >= max) return Object.assign(r, { esito: 'finita', testo: 'Scala finita: servono gradini nuovi' });
        return Object.assign(r, { esito: 'su', testo: 'Su: gradino +' + (r.gradino + 1) });
      }
    }
    return Object.assign(r, { esito: 'invariato', testo: 'Invariato' });
  }
  /** Differenza di kcal e voci tra due gradini per un piano, sulla media della settimana (per l'avviso). */
  function righeGradino(D, piano, n) {
    var visti = {};
    return (ind(D).piani[norm(piano)] || []).filter(function (r) { return num(r.Gradino) === n; }).map(function (r) {
      return { id: r.ID, voce: String(r.Voce), g: num(r.Grammi), modo: norm(r.Modo) || 'aggiungi', momento: r.Momento || '', quando: r.Quando || '', giorno: r.Giorno || '' };
    }).filter(function (o) { var k = norm(o.voce) + '|' + o.g + '|' + o.momento + '|' + o.modo; if (visti[k]) return false; return (visti[k] = 1); });
  }
  function kcalGradino(D, piano, n) {
    function media(q) {
      var s = 0, p = Object.assign({}, D.par, { 'Gradino attuale': q, 'Gradino dal': '' });
      var E = { alimenti: D.alimenti, piatti: D.piatti, piani: D.piani, calendario: [], giorni: [], storico: [], uscite: [], scheda: D.scheda, peso: [], par: p, senzaGradini: true };
      for (var j = 0; j < 7; j++) { var k = sposta('2026-01-05', j), i = info(E, k); i.piano = piano; base(E, k, i).forEach(function (v) { s += nutri(E, v).t.kcal; }); }
      return s / 7;
    }
    return Math.round(media(n) - media(n - 1));
  }

  // ── Spesa ──
  function giorniSpesa(D) { var n = par(D, 'Giorni di spesa', 1); return n === 3 || n === 7 ? n : 1; }
  /** Ciò che serve da "da" per n giorni: { voci: [{ id, articolo, quantita, serve }], dispensa: [nomi] }. */
  function spesa(D, da, n) {
    var x = ind(D), tot = {}, nomi = {};
    for (var j = 0; j < n; j++) giornata(D, sposta(da, j)).voci.forEach(function (v) {
      ingredienti(D, v).forEach(function (z) { var q = norm(z.voce); if (z.g > 0) { tot[q] = (tot[q] || 0) + z.g; nomi[q] = nomi[q] || z.voce; } });
    });
    var voci = [], disp = [];
    Object.keys(tot).forEach(function (q) {
      var a = x.al[q], nome = a ? String(a.Nome) : nomi[q];
      if (a && vero(a.Dispensa)) { disp.push(nome); return; }
      var conf = a ? num(a['Confezione (g)']) : 0, cn = a ? String(a['Confezione (nome)'] || '').trim() : '', g = Math.round(tot[q]);
      var c = conf > 0 ? Math.max(1, Math.ceil(Math.round(tot[q] * 10) / 10 / conf)) : 0;
      voci.push({ id: 'PIA-' + da + '-' + q.replace(/[^a-z0-9]+/g, '-').slice(0, 50), articolo: nome, serve: g,
        // v22: prima i grammi che servono, la confezione solo come indicazione (prima "1 × vaschetta da 500 g" per 150 g)
        quantita: g + ' g' + (c ? ' (' + (c > 1 ? c + ' × ' : '') + (!cn || /^da /.test(cn) ? 'confezione ' + (cn || 'da ' + conf + ' g') : cn) + ')' : ''), gruppo: a ? norm(a.Gruppo) : '' });
    });
    voci.sort(function (a, b) { return GRUPPI.indexOf(b.gruppo) - GRUPPI.indexOf(a.gruppo) || (a.articolo < b.articolo ? -1 : 1); });
    return { voci: voci, dispensa: disp.sort() };
  }

  // ── Modifiche ──
  function idEcc(k, cosa, m, voce) { return 'CIB-' + k + '-' + norm(cosa) + (m ? '-' + norm(m).replace(/ /g, '_') : '') + (voce ? '-' + norm(voce).replace(/[^a-z0-9]+/g, '_').slice(0, 50) : ''); }
  /** Righe da salvare in "Cibo giorni" per una modifica solo di quel giorno: mod = { cosa, m, voce, nuova, g, ecc, era, eid }. */
  function opsGiorno(k, mod) {
    var c = norm(mod.cosa), ops = [], S = 'Cibo giorni';
    function riga(id, cosa, voce, nuova, g, ann) {
      ops.push({ scheda: S, id: id, valori: { 'Data': k, 'Cosa': cosa, 'Momento': mod.m || '', 'Voce': voce || '', 'Voce nuova': nuova || '', 'Grammi': g == null ? '' : g, 'Annullato': !!ann } });
    }
    if (c === 'aggiungi') { riga(idEcc(k, c, mod.m, mod.nuova), c, mod.nuova, mod.nuova, mod.g); return ops; }
    if (mod.ecc === 'aggiungi') {   // si tocca una voce aggiunta oggi: si cambia o si annulla quella riga
      riga(mod.eid, 'aggiungi', mod.voce, c === 'sostituisci' ? mod.nuova : mod.voce, c === 'togli' ? '' : mod.g, c === 'togli' || c === 'annulla');
      return ops;
    }
    var o = mod.era || mod.voce;
    if (c === 'annulla') { ['sostituisci', 'togli', 'grammi'].forEach(function (t) { riga(idEcc(k, t, mod.m, o), t, o, '', '', true); }); return ops; }
    if (c === 'grammi' && mod.ecc === 'sostituisci') { riga(idEcc(k, 'sostituisci', mod.m, o), 'sostituisci', o, mod.voce, mod.g); return ops; }
    ['sostituisci', 'togli', 'grammi'].forEach(function (t) { if (t !== c && mod.ecc === t) riga(idEcc(k, t, mod.m, o), t, o, '', '', true); });
    riga(idEcc(k, c, mod.m, o), c, o, c === 'sostituisci' ? mod.nuova : '', c === 'togli' ? '' : mod.g);
    return ops;
  }
  /**
   * "Da ora nel piano": righe di Piani da salvare/togliere perché quel giorno della settimana cambi da oggi in poi.
   * Una riga valida per tutti i giorni si divide: gli altri sei restano come prima. nuovoId = funzione che dà un ID nuovo.
   * Ritorna { ops, trovata }.
   */
  function opsPiano(D, k, piano, mod, nuovoId) {
    var c = norm(mod.cosa), g = SETT[ds(k)], i = info(D, k), ops = [];
    i.piano = piano;
    var righe = ind(D).piani[norm(piano)] || [];
    function nuova(r, giorno, voce, grammi) {
      return { scheda: 'Piani', id: nuovoId(), tipo: 'salva', valori: { 'Piano': piano, 'Giorno': giorno, 'Momento': mod.m, 'Tipo voce': tipoVoce(D, { Voce: voce }), 'Voce': voce, 'Grammi': grammi,
        'Quando': (r && r.Quando) || '', 'Gradino': (r && num(r.Gradino)) || 0, 'Modo': (r && r.Modo) || 'aggiungi' } };
    }
    if (c === 'aggiungi') return { ops: [nuova(null, g, mod.nuova, mod.g)], trovata: true };
    var o = norm(mod.era || mod.voce), v = null;
    base(D, k, i).forEach(function (z) { if (!v && z.m === mod.m && norm(z.voce) === o) v = z; });
    if (!v) return { ops: [], trovata: false };
    var r = righe.filter(function (z) { return z.ID === v.rid; })[0];
    if (!r) return { ops: [], trovata: false };
    var voce = c === 'sostituisci' ? mod.nuova : v.voce, gr = c === 'grammi' ? Math.max(0, num(mod.g) - v.aum) : num(mod.g);
    if (!pieno(r.Giorno)) {
      SETT.forEach(function (x) { if (x !== g) ops.push(nuova(r, x, r.Voce, r.Grammi)); else if (c !== 'togli') ops.push(nuova(r, x, voce, gr)); });
      // aggiunta che svuota il momento: se si toglie l'unica voce, il momento deve restare vuoto solo in quel giorno
      ops.push({ scheda: 'Piani', id: r.ID, tipo: 'elimina' });
    } else if (c === 'togli') ops.push({ scheda: 'Piani', id: r.ID, tipo: 'elimina' });
    else ops.push({ scheda: 'Piani', id: r.ID, tipo: 'salva', valori: { 'Voce': voce, 'Tipo voce': tipoVoce(D, { Voce: voce }), 'Grammi': gr } });
    return { ops: ops, trovata: true };
  }
  /** Copia di un piano con nome nuovo (gradini compresi). */
  function opsDuplica(D, piano, nome, nuovoId) {
    return (ind(D).piani[norm(piano)] || []).map(function (r) {
      var v = {};
      ['Giorno', 'Momento', 'Tipo voce', 'Voce', 'Grammi', 'Quando', 'Gradino', 'Modo'].forEach(function (c) { v[c] = r[c] == null ? '' : r[c]; });
      v.Piano = nome;
      return { scheda: 'Piani', id: nuovoId(), tipo: 'salva', valori: v };
    });
  }
  function idCal(l) { return 'CAL-' + l; }
  /** Copia periodo: la sequenza dei piani tra da e a ripetuta tra verso e fino → [{ lun, piano, prima, mano }]. */
  function copiaPeriodo(D, da, a, verso, fino) {
    var seq = [], out = [], l;
    for (l = lunedi(da); l <= a; l = sposta(l, 7)) seq.push(pianoDi(D, l));
    if (!seq.length) return out;
    for (l = ds(verso) === 0 ? verso : sposta(lunedi(verso), 7); l <= fino && out.length < 60; l = sposta(l, 7)) out.push({ lun: l, piano: seq[out.length % seq.length], prima: pianoDi(D, l), mano: !!ind(D).cal[l] });
    return out;
  }
  /** v21: nutrienti del mangiato, con accanto il piano di quel giorno. Giorno senza segni = kcal vuote, non zero. */
  function congelaDiario(D, k) {
    var d = diario(D, k), g = d.g, t = {}, v = d.vuoto, r0 = function (n) { return v ? '' : Math.round(n); };
    Object.keys(d.tot).forEach(function (x) { t[x] = Math.round(d.tot[x] * 100) / 100; });
    return { id: 'STC-' + k, valori: { 'Data': k, 'Piano': g.info.piano, 'Gradino': g.info.gradino, 'Tipo': g.info.tipo, 'Fascia': g.info.fascia, 'Bonus': g.info.bonus,
      'Kcal': r0(d.kcal), 'Proteine (g)': r0(t.p), 'Carboidrati (g)': r0(t.c), 'Grassi (g)': r0(t.g), 'Nutrienti': v ? '' : JSON.stringify(t),
      'Voci': JSON.stringify(g.base.map(function (z) { return z.extra ? [z.m, z.voce, z.g, z.extra] : [z.m, z.voce, z.g]; })), 'Voci incomplete': JSON.stringify(d.inc),
      'Mangiato': JSON.stringify(d.voci.map(function (z) { return [z.m, z.voce, z.g, z.origine]; })), 'Kcal piano': Math.round(d.piano), 'Fonte': v ? 'nessun segno' : 'diario' } };
  }
  /** Riga di "Storico cibo" per congelare il giorno. */
  function congela(D, k) {
    // se il giorno era già chiuso i totali si rifanno sempre (una modifica fatta senza rete può arrivare dopo la chiusura)
    var x = ind(D), st = x.storico[k];
    if (st) x.storico[k] = Object.assign({}, st, { Nutrienti: '' });
    if (conDiario(D, k)) return congelaDiario(D, k);
    var d = giornata(D, k), t = {};
    Object.keys(d.tot).forEach(function (x) { t[x] = Math.round(d.tot[x] * 100) / 100; });
    return { id: 'STC-' + k, valori: { 'Data': k, 'Piano': d.info.piano, 'Gradino': d.info.gradino, 'Tipo': d.info.tipo, 'Fascia': d.info.fascia, 'Bonus': d.info.bonus,
      'Kcal': Math.round(d.mangiate), 'Proteine (g)': Math.round(t.p), 'Carboidrati (g)': Math.round(t.c), 'Grassi (g)': Math.round(t.g),
      'Nutrienti': JSON.stringify(t), 'Voci': JSON.stringify(d.base.map(function (v) { return v.extra ? [v.m, v.voce, v.g, v.extra] : [v.m, v.voce, v.g]; })), 'Voci incomplete': JSON.stringify(d.inc) } };
  }

  return { MOMENTI: MOMENTI, SETT: SETT, MACRO: MACRO, MICRO: MICRO, GRUPPI: GRUPPI, GUIDA: GUIDA, norm: norm, num: num, vero: vero, sposta: sposta, tra: tra, ds: ds, lunedi: lunedi, data: data, par: par,
    ind: ind, dal: dal, attivo: attivo, nomiPiani: nomiPiani, rotazione: rotazione, pianoDi: pianoDi, gradino: gradino, info: info, base: base, giornata: giornata, nutri: nutri, ingredienti: ingredienti,
    pesoPiatto: pesoPiatto, voceDa: voceDa, equivalenti: equivalenti, target: target, riferimenti: riferimenti, settimana: settimana, verdetto: verdetto, gradinoMax: gradinoMax, righeGradino: righeGradino, kcalGradino: kcalGradino,
    giorniSpesa: giorniSpesa, spesa: spesa, idEcc: idEcc, opsGiorno: opsGiorno, opsPiano: opsPiano, opsDuplica: opsDuplica, diarioDal: diarioDal, conDiario: conDiario, diario: diario, vociDaCopiare: vociDaCopiare, rigaMangiato: rigaMangiato, opsComeDaPiano: opsComeDaPiano, copiateCambiate: copiateCambiate,
    pareggia: pareggia, recenti: recenti, tipoVoce: tipoVoce, idCal: idCal, copiaPeriodo: copiaPeriodo, congela: congela };
})();
// CIBO-FINE
