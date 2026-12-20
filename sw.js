// Service worker: tiene in cache i file dell'app per aprirla anche offline.
// Strategia: risponde subito dalla cache e intanto scarica la versione nuova.
// v11.1: una versione nuova si attiva alla PRIMA apertura. Il service worker nuovo si installa scaricando i file
// dalla rete (non dalla cache HTTP del browser), prende subito il controllo delle pagine aperte e lo dice loro:
// la pagina (app.js) salva l'appunto aperto e si ricarica una volta da sola, quando non si sta scrivendo.
// Le pagine della versione vecchia (che non sanno ricaricarsi) si ricaricano da qui solo quando sono nascoste.
// Le chiamate ad Apps Script (altro dominio) non passano di qui.
// v12: Appunti a pagina lunga divisa in fogli (titoletti, indice, barra trascinabile).
// v12.2: l'Indice spento nasconde davvero la colonna dei titoletti (app.css .ed-indice[hidden]); tablet in verticale
// con i pannelli di Sezioni e Indice sopra la pagina; colonne e indice ridimensionabili con le maniglie.
// v15: Scadenze senza la scelta Tutte / Casa (si vedono sempre tutte).
// v15.1: Finanze con schede Panoramica · Bollette · Movimenti | impostazioni; Panoramica "Un mese | Un periodo".
// v15.2: la sezione Spesa diventa Liste (Spesa in cima, gruppi, liste da comprare e da preparare).
// v16: Allenamento › Mobilità (routine guidate, riscaldamento) e ripetizioni a intervallo / per lato nella Scheda.
// v18: Finanze con ⚙ e "Dati" (carica movimenti), Appunti con le colonne sempre aperte, telefono a scala 0,88, preferiti a righe.
// v19: Home nuova, griglia della settimana (giorni.js), Appunti con link e foto incollate.
// v20: cibo a piani (cibo.js = calcoli, cibo-vista.js = pagine), Spesa in due sezioni.
// v21: diario del mangiato, fisse e variabili per categoria.
// v25: aspetto nuovo a 5 aree (aspetto.css, aspetto.js), nota flottante (nota.js), Meteo (meteo.js), Salute (salute.js).
// v25.1: figura del corpo in 3D con gli organi (corpo3d.js, corpo3d-dati.js), Impostazioni in fondo alla barra.
// v25.2: ora del pagamento nei movimenti (serve lo script 25.2).
// v25.3: descrizioni intere, Incassato in Panoramica, figura 3D più morbida.
// v26: Documenti (documenti.js) e Lettore PDF (lettore.js; pdfjs/ non è in elenco: entra in cache la prima volta che si apre un PDF).
const CACHE = 'assistente-v26-1';
const FILE = ['./', './index.html', './app.css', './aspetto.css', './aspetto.js', './nota.js', './meteo.js', './corpo3d-dati.js', './viso3d-dati.js', './corpo3d.js', './salute.js', './documenti.js', './lettore.js', './appunti.js', './giorni.js', './cibo.js', './cibo-vista.js', './invest.js', './invest-vista.js', './alimenti-base.js', './app.js', './disegni-mob.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

// pagine che hanno risposto "gestisco" (si ricaricano da sole, in modo sicuro)
const gestite = new Set();
self.addEventListener('message', e => {
  if (e.data === 'gestisco' && e.source) gestite.add(e.source.id);
});

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(chiavi => Promise.all(chiavi.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => { avvisaPagine(); }));   // non aspettato: finché l'attivazione non finisce le richieste resterebbero in attesa
});

const pausa = ms => new Promise(ok => setTimeout(ok, ms));

/** Dice alle pagine aperte che c'è la versione nuova; per 30 s ricarica quelle vecchie appena sono nascoste. */
async function avvisaPagine() {
  const pagine = await self.clients.matchAll({ type: 'window' });
  pagine.forEach(p => p.postMessage('nuova-versione'));
  const fatte = new Set();
  for (let i = 0; i < 10; i++) {
    await pausa(3000);
    const ora = await self.clients.matchAll({ type: 'window' });
    for (const p of ora) {
      if (gestite.has(p.id) || fatte.has(p.id) || p.visibilityState !== 'hidden') continue;
      if (!pagine.some(x => x.id === p.id)) continue;   // aperta dopo l'attivazione: è già nuova
      fatte.add(p.id);
      try { await p.navigate(p.url); } catch (err) { /* pagina chiusa nel frattempo */ }
    }
  }
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const inCache = await cache.match(e.request, { ignoreSearch: true });
    const rete = fetch(e.request).then(r => {
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    }).catch(() => inCache);
    return inCache || rete;
  }));
});
