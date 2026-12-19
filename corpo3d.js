// v25.1: figura 3D del corpo (Corpo › Salute). Si gira col dito o col mouse a 360°, si tocca una parte per sceglierla.
// Vista Organi: pelle trasparente e organi interni da toccare. WebGL senza librerie: si ridisegna solo quando cambia qualcosa.
// Le forme (corpo3d-dati.js) si caricano la prima volta che si apre la pagina; senza WebGL salute.js usa la figura piatta.
/* global CORPO3D */
'use strict';

var OMINO3D = (function () {
  const PARTI = ['generale', 'testa', 'occhi', 'denti', 'collo', 'spalla_dx', 'spalla_sx', 'petto', 'addome', 'bacino', 'braccio_dx', 'braccio_sx', 'coscia_dx', 'coscia_sx', 'ginocchio_dx', 'ginocchio_sx', 'gamba_dx', 'gamba_sx', 'dorso', 'lombare', 'glutei',
    'cervello', 'tiroide', 'polmoni', 'cuore', 'fegato', 'stomaco', 'milza', 'pancreas', 'reni', 'intestino', 'vescica'];   // al massimo 32 (tavolozza)
  const TINTE = { cervello: [226, 190, 186], tiroide: [214, 160, 140], polmoni: [222, 184, 180], cuore: [196, 138, 130], fegato: [172, 126, 112], stomaco: [222, 182, 150], milza: [164, 124, 136], pancreas: [224, 196, 140], reni: [178, 132, 116], intestino: [226, 192, 168], vescica: [214, 200, 156] };
  // Da un punto del corpo (metri, x > 0 = sinistra della persona, z > 0 = davanti) al numero della parte.
  // Stesso testo per la scheda grafica e per JS: così quello che si vede è quello che si tocca.
  const REGOLA = `
    float u = abs(x);
    float lato = x > 0.0 ? 1.0 : 0.0;
    if (y > 1.600 - 0.32 * z && u < 0.1) {
      if (z > 0.05 && (u - 0.030) * (u - 0.030) / 0.000144 + (y - 1.690) * (y - 1.690) / 0.000042 < 1.0) return 2.0;
      if (z > 0.06 && u * u / 0.000484 + (y - 1.624) * (y - 1.624) / 0.000018 < 1.0) return 3.0;
      return 1.0;
    }
    if (y > 1.478 + 0.25 * u - 0.25 * z && u < 0.12) return 4.0;
    if (u > 0.138 + 0.10 * (1.46 - y) && y > 1.315 - 0.35 * (u - 0.19)) return 5.0 + lato;
    if (y > 0.70 && u > 0.168 + 0.17 * (1.30 - y)) return 10.0 + lato;
    if (z > -0.006) {
      if (y > 1.215) return 7.0;
      if (y > 1.005) return 8.0;
      if (y > 0.795 + 0.62 * u) return 9.0;
    } else {
      if (y > 1.19) return 18.0;
      if (y > 1.005) return 19.0;
      if (y > 0.825) return 20.0;
    }
    if (y > 0.565) return 12.0 + lato;
    if (y > 0.445) return 14.0 + lato;
    return 16.0 + lato;`;
  const parteIn = new Function('x', 'y', 'z', 'var abs = Math.abs;' + REGOLA.replace(/float /g, 'var '));   // eslint-disable-line no-new-func
  const DIST = 5.2, PENDE = 0.07;   // distanza, sguardo un po' dall'alto
  let CENTRO = 0.89, MEZZA = 0.945;   // altezza guardata e mezza altezza visibile: cambiano nella vista Organi (più da vicino)
  let tela, gl, prog, punti, facce, tex, u = {}, giro = 0, colori = null, scelta = -1, scegli = null, inAttesa = 0, guasto = false, organi = false, nPelle = 0;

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
  /** Metà salvata + specchio, con le normali; poi gli organi. */
  function maglia() {
    const q = decodifica(CORPO3D.punti), f = decodifica(CORPO3D.facce), N = q.length / 3, nor = new Float32Array(N * 3), P = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { P[i * 3] = q[i * 3] / 20000; P[i * 3 + 1] = q[i * 3 + 1] / 20000 - .02; P[i * 3 + 2] = q[i * 3 + 2] / 20000 - .2; }
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      [a, b, c].forEach(k => { nor[k] += x; nor[k + 1] += y; nor[k + 2] += z; });
    }
    const org = CORPO3D.organi.map(o => ({ k: PARTI.indexOf(o.k), q: decodifica(o.punti), f: decodifica(o.facce) }));
    punti = new Float32Array((N * 2 + org.reduce((s, o) => s + o.q.length / 3, 0)) * 7); nPelle = f.length * 2;
    facce = new Uint16Array(nPelle + org.reduce((s, o) => s + o.f.length, 0));
    for (let i = 0; i < N; i++) {
      if (!q[i * 3]) nor[i * 3] = 0;   // sulla linea di mezzo
      const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1;
      for (let m = 0; m < 2; m++) { const o = (i + m * N) * 7, s = m ? -1 : 1; punti.set([s * P[i * 3], P[i * 3 + 1], P[i * 3 + 2], s * nor[i * 3] / l, nor[i * 3 + 1] / l, nor[i * 3 + 2] / l, 0], o); }
    }
    for (let i = 0; i < f.length; i += 3) { facce.set([f[i], f[i + 1], f[i + 2]], i); facce.set([f[i] + N, f[i + 2] + N, f[i + 1] + N], f.length + i); }
    let v0 = N * 2, f0 = nPelle;
    org.forEach(o => {
      const n = o.q.length / 3;
      for (let i = 0; i < n; i++) punti.set([o.q[i * 3] / 20000 - .2, o.q[i * 3 + 1] / 20000 - .02, o.q[i * 3 + 2] / 20000 - .2, 0, 0, 0, o.k], (v0 + i) * 7);
      for (let i = 0; i < o.f.length; i++) facce[f0 + i] = o.f[i] + v0;
      normali(f0, f0 + o.f.length, v0, n);
      v0 += n; f0 += o.f.length;
    });
  }

  function prepara() {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); gl.attachShader(prog, o); };
    prog = gl.createProgram();
    sh(gl.VERTEX_SHADER, `attribute vec3 p, n; attribute float o; uniform vec2 g, k, m; uniform float r; varying vec3 vp, vn; varying float vo;
      vec3 gira(vec3 a) { vec3 b = vec3(a.x * g.x + a.z * g.y, a.y, a.z * g.x - a.x * g.y); return vec3(b.x, b.y * k.x - b.z * k.y, b.z * k.x + b.y * k.y); }
      void main() { vp = p; vo = o; vn = gira(n); vec3 q = gira(p - vec3(0.0, m.x, 0.0)); float d = ${DIST.toFixed(1)} - q.z;
        gl_Position = vec4(q.x * ${DIST.toFixed(1)} / m.y / r, q.y * ${DIST.toFixed(1)} / m.y, (d - ${DIST.toFixed(1)}) * d, d); }`);
    sh(gl.FRAGMENT_SHADER, `precision highp float; varying vec3 vp, vn; varying float vo; uniform sampler2D t; uniform float sel, velo; uniform vec3 linea, segno;
      float parte(float x, float y, float z) {${REGOLA} }
      float diversa(float a, vec3 q, float e) { return abs(parte(q.x + e, q.y, q.z) - a) + abs(parte(q.x - e, q.y, q.z) - a) + abs(parte(q.x, q.y + e, q.z) - a) + abs(parte(q.x, q.y - e, q.z) - a) + abs(parte(q.x, q.y, q.z + e) - a) + abs(parte(q.x, q.y, q.z - e) - a); }
      void main() {
        if (velo > 0.5) { float w = 0.07 + 0.55 * pow(1.0 - max(normalize(vn).z, 0.0), 2.2); gl_FragColor = vec4(linea * w, w); return; }
        float a = vo > 0.5 ? floor(vo + 0.5) : parte(vp.x, vp.y, vp.z); vec3 c = texture2D(t, vec2((a + 0.5) / 32.0, 0.5)).rgb; vec3 n = normalize(vn);
        float luce = 0.60 + 0.34 * max(dot(n, normalize(vec3(-0.45, 0.65, 0.75))), 0.0) + 0.16 * max(dot(n, normalize(vec3(0.8, 0.1, 0.5))), 0.0);
        float bordo = pow(1.0 - max(n.z, 0.0), 3.0);
        float lucido = pow(max(dot(n, normalize(vec3(-0.25, 0.4, 1.0))), 0.0), 24.0) * 0.10;
        c = c * luce * (1.0 - 0.28 * bordo) + lucido;
        if (vo > 0.5) { if (abs(a - sel) < 0.5 && n.z < 0.42) c = segno; }
        else if (a < 1.5 || a > 3.5) { if (abs(a - sel) < 0.5) { if (diversa(a, vp, 0.0085) > 0.5) c = segno; } else if (diversa(a, vp, 0.0026) > 0.5) c = mix(c, linea, 0.45); }
        gl_FragColor = vec4(c, 1.0); }`);
    gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 'n'); gl.bindAttribLocation(prog, 2, 'o');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'programma');
    gl.useProgram(prog);
    ['g', 'k', 'm', 'velo', 'r', 't', 'sel', 'linea', 'segno'].forEach(x => { u[x] = gl.getUniformLocation(prog, x); });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, punti, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, facce, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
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
    const scuro = document.documentElement.dataset.tema === 'scuro', base = scuro ? [150, 158, 170] : [226, 214, 204], rosso = scuro ? [226, 96, 88] : [222, 74, 64], blu = scuro ? [92, 142, 226] : [98, 142, 226], px = new Uint8Array(32 * 4);
    PARTI.forEach((k, i) => {
      let c = k === 'occhi' ? misto(base, [40, 44, 52], .72) : k === 'denti' ? misto(base, [150, 60, 60], .45) : TINTE[k] || base;
      if (colori.dol[k]) c = misto(base, rosso, .85); else if (colori.giallo && colori.giallo[k]) c = scuro ? [250, 204, 84] : [244, 184, 44]; else if (colori.ha[k]) c = misto(base, blu, .8);
      else if (i === scelta) c = misto(c, rgb('--accento-omino'), .28);
      px.set([c[0], c[1], c[2], 255], i * 4);
    });
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.uniform2f(u.g, Math.cos(giro), Math.sin(giro)); gl.uniform2f(u.k, Math.cos(PENDE), Math.sin(PENDE)); gl.uniform1f(u.r, w / h); gl.uniform2f(u.m, CENTRO, MEZZA); gl.uniform1f(u.velo, 0); gl.uniform1i(u.t, 0);
    gl.uniform1f(u.sel, scelta); gl.uniform3fv(u.linea, (organi ? scuro ? [150, 165, 190] : [120, 108, 100] : misto(base, [20, 24, 30], .55)).map(x => x / 255)); gl.uniform3fv(u.segno, rgb('--testo').map(x => x / 255));
    if (!organi) { gl.drawElements(gl.TRIANGLES, nPelle, gl.UNSIGNED_SHORT, 0); return; }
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
    let meglio = Infinity, chi = 0;
    for (let i = organi ? nPelle : 0, fine = organi ? facce.length : nPelle; i < fine; i += 3) {
      const a = facce[i] * 7, b = facce[i + 1] * 7, c = facce[i + 2] * 7;
      const ex = punti[b] - punti[a], ey = punti[b + 1] - punti[a + 1], ez = punti[b + 2] - punti[a + 2], fX = punti[c] - punti[a], fY = punti[c + 1] - punti[a + 1], fZ = punti[c + 2] - punti[a + 2];
      const px = D[1] * fZ - D[2] * fY, py = D[2] * fX - D[0] * fZ, pz = D[0] * fY - D[1] * fX, det = ex * px + ey * py + ez * pz;
      if (Math.abs(det) < 1e-12) continue;
      const tx = O[0] - punti[a], ty = O[1] - punti[a + 1], tz = O[2] - punti[a + 2], U = (tx * px + ty * py + tz * pz) / det;
      if (U < 0 || U > 1) continue;
      const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, V = (D[0] * qx + D[1] * qy + D[2] * qz) / det;
      if (V < 0 || U + V > 1) continue;
      const T = (fX * qx + fY * qy + fZ * qz) / det;
      if (T > 0 && T < meglio) { meglio = T; chi = punti[a + 6]; }
    }
    if (meglio === Infinity) return '';
    if (organi) return PARTI[chi];
    const k = PARTI[parteIn(O[0] + D[0] * meglio, O[1] + D[1] * meglio, O[2] + D[2] * meglio)];
    return k === 'occhi' || k === 'denti' ? 'testa' : k;   // troppo piccoli per il dito: hanno i loro bottoni
  }
  /** Col dito si sbaglia di poco: se sotto non c'è niente si prova attorno. */
  function toccaVicino(fx, fy) {
    const dx = 9 / tela.clientWidth, dy = 9 / tela.clientHeight;
    for (const q of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = tocca(fx + q[0] * dx, fy + q[1] * dy); if (k) return k; }
    return '';
  }

  function crea() {
    maglia();
    tela = document.createElement('canvas');
    tela.className = 'omino omino3d'; tela.tabIndex = 0;
    tela.setAttribute('role', 'img'); tela.setAttribute('aria-label', 'Figura del corpo in 3D: trascina o usa le frecce per girarla, tocca una parte per sceglierla');
    gl = tela.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error('niente WebGL');
    prepara();
    tela.addEventListener('webglcontextlost', e => e.preventDefault());
    tela.addEventListener('webglcontextrestored', () => { try { prepara(); chiedi(); } catch (e) { guasto = true; } });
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
    nomi: null, parteIn: (x, y, z) => PARTI[parteIn(x, y, z)],
    /** Mette la figura nel riquadro. La tela è una sola e si riusa: i contesti WebGL sono pochi. Falso = niente 3D. */
    monta(dove, o) {
      if (guasto) return false;
      if (!window.CORPO3D) {
        const s = document.createElement('script');
        s.src = 'corpo3d-dati.js';
        s.onload = () => { if (dove.isConnected && !OMINO3D.monta(dove, o)) o.manca(); };
        s.onerror = () => { s.remove(); if (dove.isConnected) o.manca(); };
        dove.innerHTML = '<div class="omino3d sub"></div>';
        document.head.appendChild(s);
        return true;
      }
      try { if (!tela) crea(); } catch (e) { guasto = true; tela = null; gl = null; console.warn('Figura 3D non disponibile: ' + e.message); return false; }
      colori = o.colori; scelta = PARTI.indexOf(o.scelta); scegli = o.scegli; organi = !!o.organi;
      CENTRO = organi ? 1.315 : .89; MEZZA = organi ? .505 : .945;
      if (scelta === 0) scelta = -1;
      dove.replaceChildren(tela);
      disegna();
      return true;
    },
  };
})();
