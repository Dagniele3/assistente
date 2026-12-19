// v25 (SPEC v25): Strumenti › Meteo. Previsioni (adesso, ora per ora, 7 giorni, montagna) e Volo (voti, windgram, emagramma).
// Dati Open-Meteo, gratuiti e senza chiave; senza rete si vede l'ultimo scaricato. I voti del volo sono quelli di sempre (calcolaVoli).
/* global $, $$, esc, LS, pad, n, toast, meteoHome, TEMPO_METEO, ROSA8, preferitiFuori, calcolaVoli, votoVolo, votoTranquillita, tranqPar, perVotoHtml, coloreVoto, nomeGiornoVolo, rinominaPreferito, dec1, termicheOra, LIVELLI_VOLO, numPar, tessera, tesseraN, percorso, vociLista, LISTA_SPESA, apRighe, apVivo */
'use strict';

const FRASE_METEO = c => c === 0 ? 'sereno' : c <= 2 ? 'poco nuvoloso' : c === 3 ? 'coperto' : c <= 48 ? 'nebbia' : c <= 57 ? 'pioviggine' : c <= 67 ? 'pioggia' : c <= 77 ? 'neve' : c <= 82 ? 'rovesci' : c <= 86 ? 'rovesci di neve' : 'temporale';
const ventoDa = g => ROSA8[Math.round(((g % 360) + 360) % 360 / 45) % 8];
const tondo = (v, u) => v == null || isNaN(v) ? '—' : (Math.round(v) || 0).toLocaleString('it-IT', { useGrouping: 'always' }) + (u || '');
const stMeteo = { luogo: '', giorno: 0, cercato: null };
const stVolo = { chi: 0, giorno: 0, ema: false, ora: 13, perche: '' };

/** Casa (Città meteo dei Parametri), preferiti del volo, luoghi salvati su questo dispositivo. */
async function luoghiMeteo() {
  const c = await meteoHome(), out = [];
  if (c && c.pos) out.push({ nome: c.citta, lat: c.pos[0], lon: c.pos[1], casa: true });
  preferitiFuori().forEach(p => out.push({ nome: p.nome, lat: p.lat, lon: p.lon, quota: p.quota }));
  LS.get('meteoLuoghi', []).forEach(p => out.push(Object.assign({ mio: true }, p)));
  return out;
}

async function previsioniLuogo(l) {
  const k = 'meteo25:' + l.lat.toFixed(3) + ',' + l.lon.toFixed(3);
  const j = LS.get(k, null);
  if (j && Date.now() - j.alle < 18e5) return j;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${l.lat}&longitude=${l.lon}${l.quota ? '&elevation=' + l.quota : ''}&forecast_days=7&timezone=Europe%2FRome&wind_speed_unit=kmh` +
      '&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl' +
      '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,relative_humidity_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,uv_index,freezing_level_height,snowfall,wind_speed_800hPa,wind_direction_800hPa,wind_speed_700hPa,wind_direction_700hPa' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset';
    const x = await (await fetch(url)).json();
    if (!x.hourly || !x.daily) throw new Error('risposta non valida');
    x.alle = Date.now();
    LS.set(k, x);
    return x;
  } catch (e) { if (j) return Object.assign({ vecchio: true }, j); throw e; }
}

/** Grafico delle 24 ore: temperatura sopra, probabilità di pioggia sotto. */
function graficoOre(h, da, ora) {
  const T = h.temperature_2m.slice(da, da + 24), P = h.precipitation_probability.slice(da, da + 24), v = T.filter(x => x != null);
  if (!v.length) return '<p class="sub">nessun dato</p>';
  const mn = Math.min(...v) - 2, mx = Math.max(...v) + 2, X = i => 20 + i * 37, Y = t => 84 - (t - mn) / (mx - mn) * 54;
  let s = '';
  T.forEach((t, i) => {
    if (i % 2 || t == null) return;
    const p = P[i] || 0;
    s += `<text x="${X(i)}" y="${Y(t) - 9}" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--testo)">${Math.round(t)}°</text><text x="${X(i)}" y="164" text-anchor="middle" font-size="11" fill="var(--testo-2)">${i}</text>
      <rect x="${X(i) - 11}" y="${146 - p * .4}" width="22" height="${p * .4}" rx="2" fill="var(--blu)" fill-opacity=".45"/>${p >= 20 ? `<text x="${X(i)}" y="${142 - p * .4}" text-anchor="middle" font-size="10" fill="var(--blu)">${p}%</text>` : ''}`;
  });
  return `<div class="grafico-x"><svg style="min-width:600px" viewBox="0 0 892 170" role="img" aria-label="Temperatura e pioggia ora per ora"><polyline points="${T.map((t, i) => t == null ? '' : X(i) + ',' + Y(t).toFixed(1)).join(' ')}" fill="none" stroke="var(--arancio)" stroke-width="2.5"/>
    ${ora != null ? `<line x1="${X(ora)}" x2="${X(ora)}" y1="8" y2="148" stroke="var(--accento)" stroke-dasharray="4 3"/>` : ''}${s}</svg></div>`;
}

async function vistaMeteo(main) {
  main.innerHTML = '<div class="riga-str"><form class="meteo-cerca" id="mt-cerca"><input type="search" placeholder="⌕ Cerca un luogo…" aria-label="Cerca un luogo" autocomplete="off"><div id="mt-trovati"></div></form><div class="chips" id="mt-luoghi" style="margin:0"></div></div><div id="mt-corpo"><p class="sub">Carico le previsioni…</p></div>';
  const corpo = $('#mt-corpo', main), luoghi = await luoghiMeteo();
  if (!corpo.isConnected) return;
  if (stMeteo.cercato) luoghi.push(stMeteo.cercato);
  const l = luoghi.find(x => x.nome === stMeteo.luogo) || luoghi[0];
  $('#mt-luoghi', main).innerHTML = luoghi.map((x, i) => `<button type="button" class="chip ${x === l ? 'attivo' : ''}" data-l="${i}">${x.casa ? '⌂' : x === stMeteo.cercato ? '⌕' : '★'} ${esc(x.nome)}</button>`).join('') +
    (l && l === stMeteo.cercato ? '<button type="button" class="chip" id="mt-tieni">☆ tieni</button>' : '') + (l && l.mio ? '<button type="button" class="chip" id="mt-togli">✕ togli</button>' : '');
  $$('[data-l]', main).forEach(b => { b.onclick = () => { stMeteo.luogo = luoghi[Number(b.dataset.l)].nome; stMeteo.giorno = 0; vistaMeteo(main); }; });
  if ($('#mt-tieni', main)) $('#mt-tieni', main).onclick = () => { LS.set('meteoLuoghi', LS.get('meteoLuoghi', []).concat([{ nome: l.nome, lat: l.lat, lon: l.lon }])); stMeteo.cercato = null; toast('Tenuto su questo dispositivo'); vistaMeteo(main); };
  if ($('#mt-togli', main)) $('#mt-togli', main).onclick = () => { LS.set('meteoLuoghi', LS.get('meteoLuoghi', []).filter(x => x.nome !== l.nome)); stMeteo.luogo = ''; vistaMeteo(main); };
  $('#mt-cerca', main).onsubmit = async e => {
    e.preventDefault();
    const q = $('input', e.target).value.trim(), box = $('#mt-trovati', main);
    if (!q) return;
    try {
      const r = (await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=it&name=' + encodeURIComponent(q))).json()).results || [];
      box.className = 'meteo-trovati';
      box.innerHTML = r.length ? r.map((x, i) => `<button type="button" data-t="${i}">${esc(x.name)} <span class="sub">${esc([x.admin2 || x.admin1, x.country_code].filter(Boolean).join(' · '))}${x.elevation ? ' · ' + Math.round(x.elevation) + ' m' : ''}</span></button>`).join('') : '<p class="sub" style="padding:0 12px">Nessun luogo trovato</p>';
      $$('[data-t]', box).forEach(b => { b.onclick = () => { const x = r[Number(b.dataset.t)]; stMeteo.cercato = { nome: x.name, lat: x.latitude, lon: x.longitude }; stMeteo.luogo = x.name; stMeteo.giorno = 0; vistaMeteo(main); }; });
    } catch (err) { toast('Ricerca non riuscita: serve la rete'); }
  };
  if (!l) { corpo.innerHTML = '<div class="t">Serve la rete per la prima previsione.</div>'; return; }
  let j;
  try { j = await previsioniLuogo(l); } catch (e) { if (corpo.isConnected) corpo.innerHTML = '<div class="t">Previsione non disponibile: serve la rete.</div>'; return; }
  if (corpo.isConnected) disegnaMeteo(corpo, l, j);
}

function disegnaMeteo(corpo, l, j) {
  const D = j.daily, h = j.hourly, c = j.current, g = Math.min(stMeteo.giorno, D.time.length - 1), da = g * 24, oggi = g === 0;
  const oraOra = new Date().getHours() + new Date().getMinutes() / 60, i = da + (oggi ? Math.floor(oraOra) : 12);
  const nomeG = k => k === 0 ? 'Oggi' : new Date(D.time[k] + 'T12:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
  const giorno = k => h[k].slice(da, da + 24).filter(x => x != null), max = k => Math.max(0, ...giorno(k));
  const pio = D.precipitation_probability_max[g], mm = D.precipitation_sum[g];
  const piuPioggia = h.precipitation_probability.slice(da, da + 24).reduce((b, x, q, a) => x > a[b] ? q : b, 0);
  const uv = max('uv_index'), oraUv = h.uv_index.slice(da, da + 24).indexOf(uv);
  const neve = giorno('snowfall').reduce((a, b) => a + b, 0), luce = Math.round((new Date(D.sunset[g]) - new Date(D.sunrise[g])) / 6e4);
  const pr = oggi ? c.pressure_msl : h.pressure_msl[i], dopo = h.pressure_msl[i + 6], delta = dopo != null && pr != null ? dopo - pr : 0;
  const mnW = Math.min(...D.temperature_2m_min), rg = Math.max(1, Math.max(...D.temperature_2m_max) - mnW);
  const vento = oggi ? [c.wind_speed_10m, c.wind_direction_10m, c.wind_gusts_10m] : [h.wind_speed_10m[i], h.wind_direction_10m[i], max('wind_gusts_10m')];
  const inQuota = lv => h['wind_speed_' + lv + 'hPa'][i] == null ? '—' : `${tondo(h['wind_speed_' + lv + 'hPa'][i])} <small>km/h da ${ventoDa(h['wind_direction_' + lv + 'hPa'][i])}</small>`;
  const frase = neve >= 1 ? 'Possibile neve.' : pio >= 60 ? `Pioggia probabile, soprattutto verso le ${piuPioggia}.` : max('wind_gusts_10m') >= 50 ? 'Vento forte: raffiche oltre 50 km/h.' : pio <= 15 ? 'Giornata asciutta.' : 'Poca pioggia possibile.';
  const agg = new Date(j.alle).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }), k = { a: 'strum', m: 1 };
  corpo.innerHTML = `<div class="g g12">
    ${tessera(esc(l.nome), `<div class="meteo-ora"><span class="ic">${TEMPO_METEO(oggi ? c.weather_code : D.weather_code[g])}</span><div><div class="gr">${tondo(oggi ? c.temperature_2m : D.temperature_2m_max[g], '°')}</div>
      <div class="sub">${oggi ? 'adesso · percepiti ' + tondo(c.apparent_temperature, '°') : nomeG(g) + ' · massima'}</div></div></div>
      <div style="margin-top:8px">${FRASE_METEO(oggi ? c.weather_code : D.weather_code[g])} · max <b>${tondo(D.temperature_2m_max[g], '°')}</b> · min <b>${tondo(D.temperature_2m_min[g], '°')}</b></div><div class="frase">${frase}</div>`, { a: 'strum', dx: (j.vecchio ? 'senza rete · ' : '') + 'delle ' + agg })}
    ${tessera('Ora per ora · ' + nomeG(g), graficoOre(h, da, oggi ? oraOra : null), { a: 'strum', dx: 'temperatura · pioggia' })}</div>
  <div class="g g12">
    ${tessera('7 giorni', D.time.map((t, q) => `<button type="button" data-g="${q}" class="gmeteo ${q === g ? 'sel' : ''}"><span>${nomeG(q)}</span><span style="font-size:18px">${TEMPO_METEO(D.weather_code[q])}</span><span class="sub" style="color:var(--blu)">${tondo(D.precipitation_probability_max[q], '%')}</span><span class="sub">${tondo(D.temperature_2m_min[q], '°')}</span>
      <span class="barretta"><i style="left:${(D.temperature_2m_min[q] - mnW) / rg * 100}%;width:${Math.max(4, (D.temperature_2m_max[q] - D.temperature_2m_min[q]) / rg * 100)}%"></i></span><b>${tondo(D.temperature_2m_max[q], '°')}</b></button>`).join(''), { a: 'strum', dx: 'tocca un giorno' })}
    <div class="col"><div class="g g6" style="margin:0">
      ${tesseraN('Vento', `${tondo(vento[0])} <small>km/h da ${ventoDa(vento[1] || 0)}</small>`, 'raffiche ' + tondo(vento[2]), k)}
      ${tesseraN('Pioggia', `${mm == null ? '—' : String(Math.round(mm * 10) / 10).replace('.', ',')} <small>mm · ${tondo(pio, '%')}</small>`, pio >= 20 ? 'più probabile verso le ' + piuPioggia : 'improbabile', k)}
      ${tesseraN('Umidità', tondo(oggi ? c.relative_humidity_2m : h.relative_humidity_2m[i], '%'), 'rugiada ' + tondo(oggi ? c.dew_point_2m : h.dew_point_2m[i], '°'), k)}
      ${tesseraN('Sole', D.sunrise[g].slice(11) + ' – ' + D.sunset[g].slice(11), Math.floor(luce / 60) + 'h ' + pad(luce % 60) + ' di luce', k)}
      ${tesseraN('Raggi UV', `${Math.round(uv)} <small>${uv < 3 ? 'bassi' : uv < 6 ? 'medi' : uv < 8 ? 'alti' : 'molto alti'}</small>`, uv >= 1 ? 'massimo verso le ' + oraUv : '', k)}
      ${tesseraN('Pressione', `${tondo(pr)} <small>hPa</small>`, delta > 1 ? '▲ in salita' : delta < -1 ? '▼ in discesa' : 'stabile', k)}</div>
    ${tessera('In montagna', `<div class="g g4" style="margin:0"><div><div class="sub">zero termico</div><div class="n m">${tondo(h.freezing_level_height[i], ' m')}</div></div><div><div class="sub">neve nuova</div><div class="n m">${tondo(neve, ' cm')}</div></div>
      <div><div class="sub">vento a 2.000 m</div><div class="n m">${inQuota(800)}</div></div><div><div class="sub">vento a 3.000 m</div><div class="n m">${inQuota(700)}</div></div></div>`,
      { a: 'strum', dx: oggi ? 'adesso' : 'ore 12', info: 'Stime del modello per il luogo scelto, non misure. Per le valanghe serve sempre il bollettino ufficiale.' })}
    <div id="mt-vola"></div></div></div>
  <p class="sub">Dati Open-Meteo</p>`;
  $$('[data-g]', corpo).forEach(b => { b.onclick = () => { stMeteo.giorno = Number(b.dataset.g); disegnaMeteo(corpo, l, j); }; });
  homeVola($('#mt-vola', corpo));
}

// ───────────────────────── Volo ─────────────────────────

/** Riquadro "Si vola?": il giorno migliore dei prossimi tre tra i decolli preferiti. Solo se ci sono preferiti. */
async function homeVola(box) {
  if (!box || !preferitiFuori().length) return;
  let voli;
  try { voli = await calcolaVoli(); } catch (e) { return; }
  if (!box.isConnected) return;
  const tp = tranqPar(), tutti = [];
  voli.forEach((v, i) => v.giorni.forEach(g => tutti.push({ v, i, g, voto: votoVolo(g.x, g.col, g.calmo, g.sv).voto, tr: votoTranquillita(g.x, g.col, g.sv, tp).voto })));
  if (!tutti.length) return;
  tutti.sort((a, b) => b.voto - a.voto || a.g.g - b.g.g);
  const m = tutti[0];
  box.innerHTML = tessera('Si vola?', m.voto ? `<div class="n m">${esc(nomeGiornoVolo(m.g.data, m.g.g))} · <span class="testo-${coloreVoto(m.voto)}">${m.voto}</span><small>/10</small></div><div class="sub">${esc(m.v.p.nome)} · Tranq. ${m.tr} · finestra ${m.g.finestra}</div>`
    : '<div class="n m">No</div><div class="sub">nei prossimi 3 giorni nessun decollo preferito è volabile</div>', { a: 'strum', vai: '#/vola', dx: 'Volo ›' });
  $('a', box).addEventListener('click', () => { stVolo.chi = m.i; stVolo.giorno = m.g.g; });
}

const coloreVento = (v, ter) => v < 12 ? (ter ? '#9fdcb0' : '#cfe9c8') : v < 20 ? '#e4ec9f' : v < 30 ? '#f5d47a' : '#f3a17f';
/** Profilo all'ora i: [quota, T, u, v, rugiada] dal suolo in su. */
function profiloOra(h, i, quota) {
  const rad = d => d * Math.PI / 180;
  const pr = [[quota, h.temperature_2m[i], h.wind_speed_10m[i] * Math.sin(rad(h.wind_direction_10m[i])), h.wind_speed_10m[i] * Math.cos(rad(h.wind_direction_10m[i])), h.dew_point_2m[i]]];
  LIVELLI_VOLO.forEach(l => {
    const z = h['geopotential_height_' + l + 'hPa'][i], v = h['wind_speed_' + l + 'hPa'][i], d = h['wind_direction_' + l + 'hPa'][i], t = h['temperature_' + l + 'hPa'][i], u = (h['relative_humidity_' + l + 'hPa'] || [])[i];
    if (!(z > quota + 30)) return;
    const a = u > 0 ? Math.log(u / 100) + 17.67 * t / (t + 243.5) : null;
    pr.push([z, t, v * Math.sin(rad(d)), v * Math.cos(rad(d)), a == null ? null : 243.5 * a / (17.67 - a)]);
  });
  return pr;
}
function interpola(pr, z, k) {
  if (z <= pr[0][0]) return pr[0][k];
  for (let j = 1; j < pr.length; j++) if (z <= pr[j][0]) return pr[j - 1][k] + (z - pr[j - 1][0]) / (pr[j][0] - pr[j - 1][0]) * (pr[j][k] - pr[j - 1][k]);
  return pr[pr.length - 1][k];
}
function oreDelGiorno(h, data) {
  const out = [];
  h.time.forEach((t, i) => { const d = new Date(t); if (d.toDateString() === data.toDateString() && d.getHours() >= 8 && d.getHours() <= 19) out.push(i); });
  return out;
}
/** Freccia = verso in cui va il vento; numero = km/h. */
function windgram(h, quota, data, s15) {
  const ore = oreDelGiorno(h, data), base = Math.ceil((quota + 50) / 500) * 500, quote = [];
  for (let z = Math.min(base + 2500, 4500); z >= base; z -= 500) quote.push(z);
  const P = ore.map(i => profiloOra(h, i, quota)), T = ore.map(i => termicheOra(h, i, quota, s15));
  const cella = (u, v, ter) => {
    const vel = Math.hypot(u, v), dir = (Math.atan2(u, v) * 180 / Math.PI + 360) % 360;
    return `<div style="background:${coloreVento(vel, ter)}" class="${ter ? 'ter' : ''}" title="${Math.round(vel)} km/h da ${ventoDa(dir)}">${'↓↙←↖↑↗→↘'[Math.round(dir / 45) % 8]}<br>${Math.round(vel)}</div>`;
  };
  let s = `<div class="grafico-x"><div class="wg" style="grid-template-columns:54px repeat(${ore.length},1fr)">`;
  quote.forEach(z => { s += `<div class="h">${z.toLocaleString('it-IT')} m</div>` + P.map((pr, q) => cella(interpola(pr, z, 2), interpola(pr, z, 3), T[q].w >= 0.3 && z <= T[q].plaf)).join(''); });
  s += '<div class="h">decollo</div>' + P.map(pr => cella(pr[0][2], pr[0][3], false)).join('');
  s += '<div class="h">W* m/s</div>' + T.map(t => `<div class="h">${t.w >= 0.3 ? dec1(t.w) : '–'}</div>`).join('');
  return s + '<div class="h"></div>' + ore.map(i => `<div class="h">${new Date(h.time[i]).getHours()}h</div>`).join('') + '</div></div>';
}
function emagramma(h, i, quota, s15) {
  const pr = profiloOra(h, i, quota), t = termicheOra(h, i, quota, s15), zM = Math.min(5000, pr[pr.length - 1][0]), su = pr.filter(p => p[0] <= zM);
  const ts = su.map(p => p[1]).concat(su.map(p => p[4]).filter(x => x != null)), mn = Math.min(...ts) - 2, mx = Math.max(...ts) + 4;
  const X = v => 56 + (v - mn) / (mx - mn) * 560, Y = z => 250 - (z - quota) / (zM - quota) * 235;
  let g = '';
  for (let z = Math.ceil(quota / 500) * 500; z <= zM; z += 500) g += `<line x1="56" x2="620" y1="${Y(z)}" y2="${Y(z)}" stroke="var(--linea)"/><text x="50" y="${Y(z) + 4}" text-anchor="end" font-size="11" fill="var(--testo-2)">${z.toLocaleString('it-IT')}</text>`;
  for (let v = Math.ceil(mn / 5) * 5; v <= mx; v += 5) g += `<text x="${X(v)}" y="268" text-anchor="middle" font-size="11" fill="var(--testo-2)">${v}°</text>`;
  const li = (k, c) => `<polyline points="${su.filter(p => p[k] != null).map(p => X(p[k]).toFixed(1) + ',' + Y(p[0]).toFixed(1)).join(' ')}" fill="none" stroke="var(--${c})" stroke-width="2.5"/>`;
  const t0 = pr[0][1] + 1 + Math.min(1, Math.max(0, h.shortwave_radiation[i] || 0) / 600), x1 = X(t0 - 9.8 * (t.plaf - quota) / 1000);
  const bolla = t.w >= 0.3 ? `<line x1="${X(t0)}" y1="250" x2="${x1}" y2="${Y(t.plaf)}" stroke="var(--verde)" stroke-width="2" stroke-dasharray="5 4"/><text x="${x1 + 8}" y="${Y(t.plaf) - 4}" font-size="12" fill="var(--verde)">plafond ${tondo(Math.round(t.plaf / 10) * 10)} m</text>` : '';
  return `<svg class="graf" viewBox="0 0 640 275" role="img" aria-label="Emagramma">${g}${li(1, 'rosso')}${li(4, 'blu')}${bolla}</svg><div class="sub"><i class="puntino" style="background:var(--rosso)"></i>temperatura &nbsp; <i class="puntino" style="background:var(--blu)"></i>rugiada &nbsp; <i class="puntino" style="background:var(--verde)"></i>bolla che sale</div>`;
}

async function vistaVolo(main) {
  if (!preferitiFuori().length) { main.innerHTML = '<div class="t">Nessun decollo preferito: si aggiungono dalla pagina FUORI del tablet (★).</div>'; return; }
  main.innerHTML = '<p class="sub">Carico le previsioni…</p>';
  const voli = await calcolaVoli();
  if (percorso().nome === 'vola') disegnaVolo(main, voli);
}

/** Perché un giorno non è volabile, in parole. */
function motiviNo(V, g, s15) {
  const ore = g.ore, out = [], sr = numPar('Volo raffiche max (km/h)', 30);
  if (!ore.length) return ['nessuna ora di luce utile'];
  const pio = Math.max(...ore.map(q => q.pio)), raf = Math.max(...ore.map(q => q.raf));
  if (pio >= numPar('Volo pioggia %', 40) || ore.some(q => q.mm >= numPar('Volo pioggia max (mm/h)', 0.2))) out.push('pioggia probabile (' + pio + '%)');
  if (Math.min(...ore.map(q => q.v)) > g.sv) out.push('vento al decollo oltre ' + g.sv + ' km/h');
  if (raf > sr) out.push('raffiche fino a ' + raf + ' km/h');
  if (Math.max(...ore.map(q => q.v15)) > s15) out.push('vento forte a 1.500 m');
  if (!out.length) out.push(V.orient ? 'vento fuori dal settore del decollo (' + esc(V.orient) + ')' : 'mai due ore entro le soglie');
  return out;
}

function disegnaVolo(main, voli) {
  const st = stVolo, s = Math.min(st.chi, voli.length - 1), V = voli[s], tp = tranqPar(), s15 = numPar('Volo vento 1500 m max (km/h)', 30);
  const voti = g => ({ v: votoVolo(g.x, g.col, g.calmo, g.sv), t: votoTranquillita(g.x, g.col, g.sv, tp) });
  let h = `<div class="riga-str"><div class="chips" style="margin:0">${voli.map((x, i) => `<button type="button" class="chip ${i === s ? 'attivo' : ''}" data-c="${i}">★ ${esc(x.p.nome)}</button>`).join('')}</div>
    ${V.p.id ? '<button type="button" class="piccolo-b" id="vl-nome" title="Cambia il nome (anche sul tablet)">✎</button>' : ''}<span class="sp"></span>
    <div class="seg">${['Oggi', 'Domani', 'Dopodomani'].map((t, k) => `<button type="button" class="${k === st.giorno ? 'attiva' : ''}" data-g="${k}">${t}</button>`).join('')}</div></div>`;
  const tabella = tessera('I tuoi decolli', `<table class="tb-voti"><tr><th>Volo · Tranq.</th><th>Oggi</th><th>Dom.</th><th>Dopod.</th></tr>${voli.map((x, i) => `<tr class="${i === s ? 'sel' : ''}"><td data-c="${i}">${esc(x.p.nome)}</td>${x.errore ? '<td colspan="3" class="sub">non disponibile</td>' : x.giorni.map(g => { const y = voti(g); return `<td data-c="${i}" data-gg="${g.g}"><b class="testo-${coloreVoto(y.v.voto)}">${y.v.voto}</b> · ${y.t.voto}</td>`; }).join('')}</tr>`).join('')}</table>`, { a: 'strum' });
  if (V.errore) h += `<div class="t" style="margin-bottom:10px">${esc(V.errore)}</div>${tabella}`;
  else {
    const g = V.giorni[st.giorno] || V.giorni[0], y = voti(g), x = g.x, H = V.j.hourly, quota = V.quota, si = g.col !== 'rosso', ore = g.ore;
    const oraRif = x ? Number(x.mig.slice(0, 2)) : 13, o = ore.find(q => q.ora === oraRif) || ore[Math.floor(ore.length / 2)] || {};
    const iG = oreDelGiorno(H, g.data), iE = iG.find(i => new Date(H.time[i]).getHours() === st.ora) || iG[0];
    const [da, a] = si ? g.finestra.split('–').map(Number) : [0, 24], util = ore.filter(q => q.ora >= da && q.ora < a);   // rischi: dentro la finestra, o tutto il giorno se non si vola
    const cape = H.cape ? Math.max(0, ...iG.filter(i => { const q = new Date(H.time[i]).getHours(); return q >= da && q < a; }).map(i => H.cape[i] || 0)) : null, pio = Math.max(0, ...util.map(q => q.pio)), raf = Math.max(0, ...util.map(q => q.raf));
    const quote = util.map(q => q.vqForte).filter(Boolean), vq = quote.length ? Math.min(...quote) : 0;
    const voto = (k, t) => `<button type="button" class="pillola-voto ${coloreVoto(y[k].voto)} ${st.perche === k ? 'aperta' : ''}" data-p="${k}">${t} ${y[k].voto}</button>`;
    h += `<div class="g g4">
      ${tessera(esc(V.p.nome) + (V.orient ? ' · ' + esc(V.orient) : ''), `<div class="n testo-${g.col}">${g.col === 'verde' ? 'Volabile' : si ? 'Al limite' : 'Non volabile'}</div><div class="chips" style="margin:6px 0">${voto('v', 'Volo')}${voto('t', 'Tranq.')}</div>
        <div class="sub">${si ? 'finestra <b>' + g.finestra + '</b> · ore migliori ' + x.mig : 'nessuna finestra'}</div>`, { a: 'strum', info: 'Volo = quanto è buona la giornata per stare in aria. Tranquillità = quanto è calma, secondo le tue soglie (⚙ Tranquillità). Tocca un voto per il perché.' })}
      ${tessera('Decollo · ore ' + (o.ora == null ? '—' : o.ora), `<div class="n m">${tondo(o.v)} km/h da ${o.sett || '—'} <small>raffiche ${tondo(o.raf)}</small></div><div class="sub">${tondo(quota, ' m')}</div><a class="chip" style="margin-top:8px;display:inline-flex;align-items:center;border:1px solid var(--bordo)" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${V.p.lat},${V.p.lon}">📍 mappa ›</a>`, { a: 'strum' })}
      ${tessera(x ? 'Termiche · ' + x.mig : 'Termiche', x ? `<div class="kv"><span>Plafond</span><b>${tondo(x.plaf, ' m')}</b><span>Sopra il decollo</span><b>+${tondo(Math.max(0, x.sopra), ' m')}</b><span>W*</span><b>${dec1(x.w)} m/s</b><span>Regolarità</span><b>${x.bs} ${x.bs >= 7 ? 'buona' : x.bs >= 5 ? 'discreta' : 'scarsa'}</b></div>` : '<div class="sub">nessuna finestra volabile</div>', { a: 'strum' })}
      ${tessera(si ? 'Rischi · ' + g.finestra : 'Rischi', `<div class="kv"><span>Pioggia</span><b class="testo-${pio >= 40 ? 'rosso' : pio >= 20 ? 'giallo' : 'verde'}">${pio}%</b><span>Temporali (CAPE)</span><b class="testo-${cape == null ? '' : cape >= 800 ? 'rosso' : cape >= 300 ? 'giallo' : 'verde'}">${tondo(cape)}</b><span>Raffiche max</span><b>${raf} km/h</b><span>Vento in quota</span><b class="testo-${vq ? 'giallo' : 'verde'}">${vq ? 'forte da ' + tondo(vq) + ' m' : 'ok'}</b></div>`, { a: 'strum' })}</div>
      ${st.perche ? `<div class="t" style="margin-bottom:10px">${perVotoHtml(st.perche === 'v' ? 'Volo buono' : 'Tranquillità', y[st.perche])}${st.perche === 't' ? '<p class="sub"><a href="#/tranquillita">✎ Regola tranquillità</a></p>' : ''}</div>` : ''}
      <div class="g gvolo">${tessera(st.ema ? 'Emagramma · ore ' + new Date(H.time[iE]).getHours() : 'Windgram', `<div class="riga-str"><div class="seg"><button type="button" data-e="" class="${st.ema ? '' : 'attiva'}">Windgram</button><button type="button" data-e="1" class="${st.ema ? 'attiva' : ''}">Emagramma</button></div>${st.ema ? `<input type="range" id="vl-ora" min="8" max="19" value="${st.ora}" aria-label="Ora" style="flex:1;min-width:120px">` : ''}</div>${st.ema ? emagramma(H, iE, quota, s15) : windgram(H, quota, g.data, s15)}`,
        { a: 'strum', info: 'Windgram: ore in orizzontale, quota in verticale; frecce e numeri = vento in km/h; bordo verde = dentro le termiche. Emagramma: temperatura e umidità salendo di quota.' })}
      <div class="col">${tessera('Lettura rapida', `<ul class="el">${(si ? [`volabile ${g.finestra}`, `termiche migliori ${x.mig}, fino a ${tondo(x.plaf)} m`, vq ? `sopra ${tondo(vq)} m vento forte` : 'vento in quota nei limiti', pio >= 20 ? `pioggia possibile (${pio}%)` : 'niente pioggia prevista'] : motiviNo(V, g, s15)).map(t => `<li>${t}</li>`).join('')}</ul>`, { a: 'strum' })}${tabella}</div></div>`;
  }
  main.innerHTML = h + '<p class="sub">Open-Meteo · è una stima: verifica sempre le stazioni e il cielo</p>';
  const di = () => disegnaVolo(main, voli);
  $$('[data-c]', main).forEach(b => { b.onclick = () => { st.chi = Number(b.dataset.c); if (b.dataset.gg) st.giorno = Number(b.dataset.gg); st.perche = ''; di(); }; });
  $$('[data-g]', main).forEach(b => { b.onclick = () => { st.giorno = Number(b.dataset.g); st.perche = ''; di(); }; });
  $$('[data-p]', main).forEach(b => { b.onclick = () => { st.perche = st.perche === b.dataset.p ? '' : b.dataset.p; di(); }; });
  $$('[data-e]', main).forEach(b => { b.onclick = () => { st.ema = !!b.dataset.e; di(); }; });
  if ($('#vl-ora', main)) $('#vl-ora', main).onchange = e => { st.ora = Number(e.target.value); di(); };
  if ($('#vl-nome', main)) $('#vl-nome', main).onclick = () => rinominaPreferito(V.p, () => vistaVolo(main));
}

// ───────────────────────── Vita: anteprime sotto le scadenze ─────────────────────────

function anteprimeVita() {
  const voci = vociLista(LISTA_SPESA).filter(x => x.Preso !== true);
  const note = apRighe().filter(apVivo).sort((a, b) => String(b['Modificato il'] || '').localeCompare(String(a['Modificato il'] || ''))).slice(0, 4);
  return `<div class="g g2" style="margin-top:14px">${tessera('Spesa · ' + voci.length + ' da prendere', `<ul class="el">${voci.slice(0, 5).map(x => `<li>${esc(x.Articolo)}</li>`).join('') || '<li class="sub">Lista vuota</li>'}${voci.length > 5 ? `<li class="sub">e altre ${voci.length - 5}</li>` : ''}</ul>`, { a: 'vita', vai: '#/spesa', dx: 'Liste ›' })}
    ${tessera('Ultimi appunti', `<ul class="el">${note.map(r => `<li>${esc(r.Titolo || 'senza titolo')}<span class="sp"></span><span class="sub">${esc(r.Sezione || '')}</span></li>`).join('') || '<li class="sub">Nessun appunto</li>'}</ul>`, { a: 'vita', vai: '#/appunti', dx: 'Appunti ›' })}</div>`;
}
