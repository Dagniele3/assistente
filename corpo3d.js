// v25.1: figura 3D del corpo (Corpo › Salute). Si gira col dito o col mouse a 360°, si tocca una parte per sceglierla.
// Vista Viso (v25.3): primo piano della testa con occhi, naso, orecchie, bocca. Vista Organi: pelle trasparente e organi interni da toccare. WebGL senza librerie: si ridisegna solo quando cambia qualcosa.
// Le forme (corpo3d-dati.js) si caricano la prima volta che si apre la pagina; senza WebGL salute.js usa la figura piatta.
/* global CORPO3D */
'use strict';

var OMINO3D = (function () {
  const PARTI = ['generale', 'testa', 'occhi', 'denti', 'collo', 'spalla_dx', 'spalla_sx', 'petto', 'addome', 'bacino', 'braccio_dx', 'braccio_sx', 'coscia_dx', 'coscia_sx', 'ginocchio_dx', 'ginocchio_sx', 'gamba_dx', 'gamba_sx', 'dorso', 'lombare', 'glutei',
    'cervello', 'tiroide', 'polmoni', 'cuore', 'fegato', 'stomaco', 'milza', 'pancreas', 'reni', 'intestino', 'vescica', 'genitali', 'naso', 'orecchie', 'gengive', 'lingua',
    'avambraccio_dx', 'avambraccio_sx', 'mano_dx', 'mano_sx', 'piede_dx', 'piede_sx'];   // al massimo 64 (tavolozza)
  const TINTE = { cervello: [226, 190, 186], tiroide: [214, 160, 140], polmoni: [222, 184, 180], cuore: [196, 138, 130], fegato: [172, 126, 112], stomaco: [222, 182, 150], milza: [164, 124, 136], pancreas: [224, 196, 140], reni: [178, 132, 116], intestino: [226, 192, 168], vescica: [214, 200, 156], genitali: [214, 168, 152] };
  // Le parti sono scritte punto per punto nei dati (strumenti/crea-corpo3d.js): quello che si vede colorato è quello che si tocca.
  const ZONE_VISO = ['testa', 'occhi', 'naso', 'orecchie', 'denti', 'collo'].map(k => PARTI.indexOf(k)), NEL_VISO = { occhi: 1, denti: 1, naso: 1, orecchie: 1 };
  const DIST = 5.2, PENDE = 0.07;   // distanza, sguardo un po' dall'alto
  let CENTRO = 0.89, MEZZA = 0.945;   // altezza guardata e mezza altezza visibile: cambiano nella vista Organi (più da vicino)
  let tela, gl, prog, punti, facce, tex, u = {}, giro = 0, colori = null, scelta = -1, scegli = null, inAttesa = 0, guasto = false, organi = false, viso = false, nPelle = 0, tinte = null, nPunti = 0, M = null;
  const maglie = {};   // corpo e viso: ognuno coi suoi punti

  function decodifica(t) { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Uint16Array(b.buffer); }
  /** Normali di un organo (le somma dalle facce). */
  function normali(da, a, v0, n) {
    const P = punti;
    for (let i = da; i < a; i += 3) {
      const A = facce[i] * 7, B = facce[i + 1] * 7, C = facce[i + 2] * 7, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const k of [A, B, C]) { P[k + 3] += x; P[k + 4] += y; P[k + 5] += z; }
    }
    for (let i = v0 * 7; i < (v0 + n) * 7; i += 7) { const l = Math.hypot(P[i + 3], P[i + 4], P[i + 5]) || 1; P[i + 3] /= l; P[i + 4] /= l; P[i + 5] /= l; }
  }
  const byte = t => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  /** Punti, facce, normali e zone della pelle; poi i pezzi (organi, oppure occhi e denti). */
  function maglia(D) {
    const q = decodifica(D.punti), f = decodifica(D.facce), N = q.length / 3;
    const org = D.organi.map(o => ({ k: PARTI.indexOf(o.k), q: decodifica(o.punti), f: decodifica(o.facce), peso: o.peso }));
    const tot = N + org.reduce((s, o) => s + o.q.length / 3, 0);
    punti = new Float32Array(tot * 7); nPelle = f.length; nPunti = N;
    facce = new Uint16Array(nPelle + org.reduce((s, o) => s + o.f.length, 0)); facce.set(f);
    const ombra = new Uint8Array(tot).fill(255), peso = D.peso ? new Uint8Array(tot) : null;
    ombra.set(byte(D.ombra)); if (peso) peso.set(byte(D.peso));
    for (let i = 0; i < N; i++) punti.set([q[i * 3] / 20000 - .7, q[i * 3 + 1] / 20000 - .02, q[i * 3 + 2] / 20000 - .2, 0, 0, 0, 0], i * 7);
    normali(0, nPelle, 0, N);
    let v0 = N, f0 = nPelle;
    org.forEach(o => {
      const n = o.q.length / 3;
      for (let i = 0; i < n; i++) punti.set([o.q[i * 3] / 20000 - .2, o.q[i * 3 + 1] / 20000 - .02, o.q[i * 3 + 2] / 20000 - .2, 0, 0, 0, o.k], (v0 + i) * 7);
      for (let i = 0; i < o.f.length; i++) facce[f0 + i] = o.f[i] + v0;
      normali(f0, f0 + o.f.length, v0, n);
      if (peso && o.peso) peso.fill(255, v0, v0 + n);
      v0 += n; f0 += o.f.length;
    });
    const z = byte(D.zona);
    return { punti, facce, nPelle, nPunti, ombra, zona: D.tinta ? z.map(i => ZONE_VISO[i]) : z, tinta: D.tinta ? byte(D.tinta) : null, peso, labbra: D.labbra ? byte(D.labbra) : null, cerniera: D.cerniera, chiusa: peso ? punti.slice() : null, aperta: false, fatte: '', buf: null };
  }

  /** v25.3: scegliendo "Bocca e denti" la mandibola scende e si vedono i denti. */
  function bocca(apri) {
    if (!M.peso || M.aperta === apri) return;
    M.aperta = apri;
    const [cy, cz] = M.cerniera, n = punti.length / 7;
    punti.set(M.chiusa);
    if (apri) {
      for (let i = 0; i < n; i++) if (M.peso[i]) {
        const a = .20 * M.peso[i] / 255, y = punti[i * 7 + 1] - cy, z = punti[i * 7 + 2] - cz, c = Math.cos(a), s = Math.sin(a);
        punti[i * 7 + 1] = cy + y * c - z * s; punti[i * 7 + 2] = cz + y * s + z * c;
      }
      for (let i = 0; i < nPunti; i++) punti[i * 7 + 1] += (M.labbra[i] - 128) / 127 * .0042;
      for (let i = 0; i < n; i++) punti[i * 7 + 3] = punti[i * 7 + 4] = punti[i * 7 + 5] = 0;
      normali(0, facce.length, 0, n);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, M.buf[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, punti);
  }

  /**
   * v25.3: colore di ogni punto della pelle, sfumato fra una parte e l'altra: il colore della parte si media coi punti vicini
   * per qualche giro (circa 3 cm di passaggio). Si rifà solo quando cambiano i colori, non mentre si gira.
   */
  function coloraPelle(px) {
    const chi = px.join(), { zona, ombra, tinta } = M;
    if (chi === M.fatte) return;
    M.fatte = chi;
    const N = punti.length / 7, nP = nPunti;
    let a = new Float32Array(nP * 3); const peso = new Float32Array(nP);
    for (let i = 0; i < nP; i++) for (let w = 0; w < 3; w++) a[i * 3 + w] = px[zona[i] * 4 + w];
    for (let giri = 0; giri < 7; giri++) {
      const b = a.slice(); peso.fill(1);
      for (let i = 0; i < nPelle; i += 3) for (let e = 0; e < 3; e++) {
        const p = facce[i + e], q = facce[i + (e + 1) % 3];
        for (let w = 0; w < 3; w++) { b[p * 3 + w] += a[q * 3 + w]; b[q * 3 + w] += a[p * 3 + w]; }
        peso[p]++; peso[q]++;
      }
      for (let i = 0; i < nP; i++) for (let w = 0; w < 3; w++) b[i * 3 + w] /= peso[i];
      a = b;
    }
    const u8 = new Uint8Array(N * 4);
    for (let i = 0; i < nP; i++) for (let w = 0; w < 3; w++) u8[i * 4 + w] = tinta ? a[i * 3 + w] * tinta[i * 3 + w] / 255 : a[i * 3 + w];
    for (let i = 0; i < N; i++) u8[i * 4 + 3] = ombra[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, tinte); gl.bufferSubData(gl.ARRAY_BUFFER, 0, u8);
  }

  /** Passa alla maglia del corpo o del viso. */
  function usa(nome) {
    M = maglie[nome] || (maglie[nome] = maglia(nome === 'viso' ? window.VISO3D : CORPO3D));
    ({ punti, facce, nPelle, nPunti } = M);
    if (!M.buf) {
      M.buf = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()]; M.fatte = '';
      gl.bindBuffer(gl.ARRAY_BUFFER, M.buf[0]); gl.bufferData(gl.ARRAY_BUFFER, punti, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.buf[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, facce, gl.STATIC_DRAW);
      const u8 = new Uint8Array(punti.length / 7 * 4).fill(255);
      gl.bindBuffer(gl.ARRAY_BUFFER, M.buf[2]); gl.bufferData(gl.ARRAY_BUFFER, u8, gl.DYNAMIC_DRAW);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.buf[1]); gl.bindBuffer(gl.ARRAY_BUFFER, M.buf[0]);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
    tinte = M.buf[2]; gl.bindBuffer(gl.ARRAY_BUFFER, tinte);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 4, 0);
  }

  function prepara() {
    Object.keys(maglie).forEach(k => { maglie[k].buf = null; });
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); gl.attachShader(prog, o); };
    prog = gl.createProgram();
    sh(gl.VERTEX_SHADER, `attribute vec3 p, n; attribute vec4 c; attribute float o; varying vec4 vc; uniform vec2 g, k, m; uniform float r; varying vec3 vp, vn; varying float vo;
      vec3 gira(vec3 a) { vec3 b = vec3(a.x * g.x + a.z * g.y, a.y, a.z * g.x - a.x * g.y); return vec3(b.x, b.y * k.x - b.z * k.y, b.z * k.x + b.y * k.y); }
      void main() { vp = p; vo = o; vc = c; vn = gira(n); vec3 q = gira(p - vec3(0.0, m.x, 0.0)); float d = ${DIST.toFixed(1)} - q.z;
        gl_Position = vec4(q.x * ${DIST.toFixed(1)} / m.y / r, q.y * ${DIST.toFixed(1)} / m.y, (d - ${DIST.toFixed(1)}) * d, d); }`);
    sh(gl.FRAGMENT_SHADER, `precision highp float; varying vec3 vp, vn; varying vec4 vc; varying float vo; uniform sampler2D t; uniform float sel, velo, primo; uniform vec3 linea, segno;
      void main() {
        if (velo > 0.5) { float w = 0.07 + 0.55 * pow(1.0 - max(normalize(vn).z, 0.0), 2.2); gl_FragColor = vec4(linea * w, w); return; }
        float a = floor(vo + 0.5); vec3 c = vo > 0.5 ? texture2D(t, vec2((a + 0.5) / 64.0, 0.5)).rgb : vc.rgb;
        vec3 n = normalize(vn);
        float luce = 0.72 + 0.24 * max(dot(n, normalize(vec3(-0.45, 0.65, 0.75))), 0.0) + 0.10 * max(dot(n, normalize(vec3(0.8, 0.1, 0.5))), 0.0);
        float bordo = pow(1.0 - max(n.z, 0.0), 3.0);
        float lucido = pow(max(dot(n, normalize(vec3(-0.25, 0.4, 1.0))), 0.0), 24.0) * (vo > 0.5 ? 0.10 : 0.02);   // pelle opaca (v25.3)
        c = c * luce * (1.0 - (vo > 0.5 ? 0.28 : 0.16) * bordo) + lucido;
        if (vo < 0.5) {   // v25.3, pelle: luce grande dall'alto a sinistra, riempimento, ombre calde nelle pieghe, velo chiaro sui bordi
          float o = vc.a * vc.a, kl = max(dot(n, normalize(vec3(-0.55, 0.62, 0.62))) * 0.72 + 0.28, 0.0), fl = max(dot(n, normalize(vec3(0.85, 0.05, 0.45))), 0.0), al = n.y * 0.5 + 0.5;
          vec3 l = vec3(1.0, 0.99, 0.97) * kl * 0.56 * mix(0.55, 1.0, o) + vec3(0.90, 0.95, 1.0) * fl * 0.12 + mix(vec3(0.36, 0.36, 0.38), vec3(0.47, 0.47, 0.47), al) * mix(0.35, 1.0, o);
          vec3 h = normalize(normalize(vec3(-0.55, 0.62, 0.62)) + vec3(0.0, 0.0, 1.0));
          c = vc.rgb * l + pow(max(dot(n, h), 0.0), 18.0) * 0.05 * o + bordo * 0.05;
        }
        if (vo > 0.5 && primo > 0.5) {   // v25.3, viso: occhi, denti, gengive, lingua
          float o = vc.a * vc.a, kl = max(dot(n, normalize(vec3(-0.55, 0.62, 0.62))) * 0.6 + 0.4, 0.0);
          vec3 b = texture2D(t, vec2((a + 0.5) / 64.0, 0.5)).rgb; float lu = 0.16;
          if (a < 3.5) o = mix(o, 1.0, 0.50);
          c = b * (kl * 0.55 + 0.52) * mix(0.22, 1.0, o) + pow(max(dot(n, normalize(vec3(-0.25, 0.32, 1.0))), 0.0), 40.0) * lu * mix(0.3, 1.0, o);
        } else if (vo > 0.5) { if (abs(a - sel) < 0.5 && n.z < 0.42) c = segno; }
        gl_FragColor = vec4(c, 1.0); }`);
    gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'n'); gl.bindAttribLocation(prog, 2, 'o'); gl.bindAttribLocation(prog, 3, 'c');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'programma');
    gl.useProgram(prog);
    ['g', 'k', 'm', 'velo', 'r', 't', 'sel', 'primo', 'linea', 'segno'].forEach(x => { u[x] = gl.getUniformLocation(prog, x); });
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(x => gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]));
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  }

  // ───── colori: dal tema della pagina ─────
  const rgb = v => { const c = getComputedStyle(document.documentElement).getPropertyValue(v).trim(), m = /^#([0-9a-f]{6})$/i.exec(c), x = m ? parseInt(m[1], 16) : 0x888888; return [x >> 16 & 255, x >> 8 & 255, x & 255]; };
  const misto = (a, b, q) => a.map((x, i) => x * (1 - q) + b[i] * q);

  function disegna() {
    inAttesa = 0;
    if (!gl || gl.isContextLost() || !tela.isConnected || !colori) return;
    const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(tela.clientWidth * d), h = Math.round(tela.clientHeight * d);
    if (!w || !h) return;
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    const scuro = document.documentElement.dataset.tema === 'scuro', base = scuro ? [186, 188, 192] : [240, 240, 241], rosso = scuro ? [226, 96, 88] : [222, 74, 64], blu = scuro ? [92, 142, 226] : [98, 142, 226], px = new Uint8Array(64 * 4);
    PARTI.forEach((k, i) => {
      let c =  TINTE[k] || base;
      const q = i === scelta ? 1 : organi ? .85 : .6;   // v25.3: la parte scelta ha il colore pieno, le altre più tenue
      if (colori.dol[k]) c = misto(base, rosso, q); else if (colori.giallo && colori.giallo[k]) c = misto(base, scuro ? [250, 204, 84] : [244, 184, 44], organi ? 1 : q); else if (colori.ha[k] && !viso) c = misto(base, blu, q);   // nel viso gli esami sono solo il pallino sul bottone
      else if (i === scelta) c = misto(c, rgb('--accento-omino'), organi ? .6 : viso ? .5 : .7);
      if (!organi && !viso && NEL_VISO[k]) return;
      px.set([c[0], c[1], c[2], 255], i * 4);
    });
    if (!organi) coloraPelle(px);
    if (viso) [['denti', [250, 244, 228]], ['gengive', [216, 128, 122]], ['lingua', [214, 116, 112]]].forEach(([k, c]) => {   // i pezzi veri tengono il loro colore; i denti scelti si velano
      if (k === 'denti') c = colori.dol[k] ? misto(c, rosso, .40) : PARTI[scelta] === k ? misto(c, rgb('--accento-omino'), .10) : c;
      px.set([c[0], c[1], c[2], 255], PARTI.indexOf(k) * 4);
    });
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 64, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.uniform2f(u.g, Math.cos(giro), Math.sin(giro)); gl.uniform2f(u.k, Math.cos(PENDE), Math.sin(PENDE)); gl.uniform1f(u.r, w / h); gl.uniform2f(u.m, CENTRO, MEZZA); gl.uniform1f(u.velo, 0); gl.uniform1i(u.t, 0);
    gl.uniform1f(u.sel, scelta); gl.uniform3fv(u.linea, (organi ? scuro ? [150, 165, 190] : [120, 108, 100] : misto(base, [20, 24, 30], .55)).map(x => x / 255)); gl.uniform3fv(u.segno, misto(rgb('--accento-omino'), [0, 50, 45], .3).map(x => x / 255));
    gl.uniform1f(u.primo, viso ? 1 : 0);
    if (!organi) { gl.drawElements(gl.TRIANGLES, viso && PARTI[scelta] === 'denti' ? facce.length : nPelle, gl.UNSIGNED_SHORT, 0); return; }   // a bocca chiusa denti e lingua non si disegnano
    gl.drawElements(gl.TRIANGLES, facce.length - nPelle, gl.UNSIGNED_SHORT, nPelle * 2);
    gl.uniform1f(u.velo, 1); gl.enable(gl.BLEND);   // la pelle sopra, trasparente
    gl.drawElements(gl.TRIANGLES, nPelle, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
  }
  const chiedi = () => { if (!inAttesa) inAttesa = requestAnimationFrame(disegna); };

  /** Parte sotto il punto (frazioni 0–1 della tela): raggio contro i triangoli. */
  function tocca(fx, fy) {
    const r = tela.clientWidth / tela.clientHeight, cg = Math.cos(giro), sg = Math.sin(giro), ck = Math.cos(PENDE), sk = Math.sin(PENDE);
    const indietro = a => { const y = a[1] * ck + a[2] * sk, z = a[2] * ck - a[1] * sk; return [a[0] * cg - z * sg, y, a[0] * sg + z * cg]; };   // dallo sguardo al corpo
    const O = indietro([0, 0, DIST]), D = indietro([(fx * 2 - 1) * MEZZA * r, (1 - fy * 2) * MEZZA, -DIST]);
    O[1] += CENTRO;
    let meglio = Infinity, chi = 0, quale = 0;
    for (let i = organi ? nPelle : 0, fine = organi || viso ? facce.length : nPelle; i < fine; i += 3) {
      const a = facce[i] * 7, b = facce[i + 1] * 7, c = facce[i + 2] * 7;
      const ex = punti[b] - punti[a], ey = punti[b + 1] - punti[a + 1], ez = punti[b + 2] - punti[a + 2], fX = punti[c] - punti[a], fY = punti[c + 1] - punti[a + 1], fZ = punti[c + 2] - punti[a + 2];
      const px = D[1] * fZ - D[2] * fY, py = D[2] * fX - D[0] * fZ, pz = D[0] * fY - D[1] * fX, det = ex * px + ey * py + ez * pz;
      if (Math.abs(det) < 1e-12) continue;
      const tx = O[0] - punti[a], ty = O[1] - punti[a + 1], tz = O[2] - punti[a + 2], U = (tx * px + ty * py + tz * pz) / det;
      if (U < 0 || U > 1) continue;
      const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, V = (D[0] * qx + D[1] * qy + D[2] * qz) / det;
      if (V < 0 || U + V > 1) continue;
      const T = (fX * qx + fY * qy + fZ * qz) / det;
      if (T > 0 && T < meglio) { meglio = T; chi = punti[a + 6]; quale = facce[i]; }
    }
    if (meglio === Infinity) return '';
    if (organi) return PARTI[chi];
    const k = PARTI[chi || M.zona[quale]];
    return k === 'gengive' || k === 'lingua' ? 'denti' : k;
  }
  /** Col dito si sbaglia di poco: se sotto non c'è niente si prova attorno. */
  function toccaVicino(fx, fy) {
    const dx = 9 / tela.clientWidth, dy = 9 / tela.clientHeight;
    for (const q of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = tocca(fx + q[0] * dx, fy + q[1] * dy); if (k) return k; }
    return '';
  }

  function crea() {
    tela = document.createElement('canvas');
    tela.className = 'omino omino3d'; tela.tabIndex = 0;
    tela.setAttribute('role', 'img'); tela.setAttribute('aria-label', 'Figura del corpo in 3D: trascina o usa le frecce per girarla, tocca una parte per sceglierla');
    gl = tela.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error('niente WebGL');
    prepara();
    tela.addEventListener('webglcontextlost', e => e.preventDefault());
    tela.addEventListener('webglcontextrestored', () => { try { prepara(); usa(viso ? 'viso' : 'corpo'); chiedi(); } catch (e) { guasto = true; } });
    let g = null;
    const fraz = e => { const b = tela.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };   // non offsetX: sul telefono la pagina è a scala 0,88
    tela.onpointerdown = e => { if (e.button || g) return; g = { id: e.pointerId, x: e.clientX, giro, mosso: false }; try { tela.setPointerCapture(e.pointerId); } catch (_) { /* non serve */ } };
    tela.onpointermove = e => {
      if (!g) { if (e.pointerType === 'mouse') { const k = tocca(...fraz(e)); tela.title = k && OMINO3D.nomi ? OMINO3D.nomi[k] : ''; tela.style.cursor = k ? 'pointer' : 'grab'; } return; }
      if (e.pointerId !== g.id) return;
      const dx = e.clientX - g.x;
      if (!g.mosso && Math.abs(dx) < 7) return;
      if (!g.mosso) { g.mosso = true; g.x = e.clientX; tela.style.cursor = 'grabbing'; return; }
      giro = g.giro + dx * Math.PI / Math.max(160, tela.clientWidth);   // da un bordo all'altro = mezzo giro
      chiedi();
    };
    tela.onpointerup = e => { if (!g || e.pointerId !== g.id) return; const m = g.mosso; g = null; tela.style.cursor = ''; if (m) return; const k = toccaVicino(...fraz(e)); if (k && scegli) scegli(k); };
    tela.onpointercancel = () => { g = null; };
    tela.onkeydown = e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); giro += e.key === 'ArrowLeft' ? -.26 : .26; chiedi(); };
    new MutationObserver(chiedi).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    if (window.ResizeObserver) new ResizeObserver(chiedi).observe(tela);
  }

  return {
    nomi: null,
    /** Mette la figura nel riquadro. La tela è una sola e si riusa: i contesti WebGL sono pochi. Falso = niente 3D. */
    monta(dove, o) {
      if (guasto) return false;
      const manca = o.vista === 'viso' ? !window.VISO3D : !window.CORPO3D;
      if (manca) {
        const s = document.createElement('script');
        s.src = o.vista === 'viso' ? 'viso3d-dati.js' : 'corpo3d-dati.js';
        s.onload = () => { if (dove.isConnected && !OMINO3D.monta(dove, o)) o.manca(); };
        s.onerror = () => { s.remove(); if (dove.isConnected) o.manca(); };
        dove.innerHTML = '<div class="omino3d sub"></div>';
        document.head.appendChild(s);
        return true;
      }
      try { if (!tela) crea(); } catch (e) { guasto = true; tela = null; gl = null; console.warn('Figura 3D non disponibile: ' + e.message); return false; }
      colori = o.colori; scelta = PARTI.indexOf(o.scelta); scegli = o.scegli; organi = o.vista === 'organi';
      if (o.vista === 'viso' && !viso) giro = 0;   // il primo piano parte di fronte
      viso = o.vista === 'viso';
      CENTRO = organi ? 1.275 : viso ? 1.612 : .868; MEZZA = organi ? .535 : viso ? .158 : .925;
      if (scelta === 0) scelta = -1;
      try { usa(viso ? 'viso' : 'corpo'); } catch (e) { guasto = true; return false; }
      if (viso) bocca(PARTI[scelta] === 'denti');
      dove.replaceChildren(tela);
      disegna();
      return true;
    },
  };
})();
