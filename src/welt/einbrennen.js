// Eingebranntes Neonlicht und angedeutete Nässe für die Welt (übertragen aus der Grafikprobe).
//
// Idee (aus den Entwürfen A und B übernommen): Schilder, Leuchtleisten und Laternen sollen Boden und
// Wand wirklich einfärben, ohne dass zur Laufzeit ein einziges zusätzliches Licht gerechnet wird.
// Dazu wird beim Laden für jede Ecke der festen Geometrie ausgerechnet, wie viel farbiges Licht dort
// ankommt (Abstand, Neigung zur Leuchte, Verdeckung durch Kisten und Pfeiler). Das Ergebnis steht im
// Eckenattribut aLicht und wird im Lambert-Material zum Umgebungslicht addiert. Große Flächen werden
// vorher in der Nähe der Leuchten feiner geteilt, damit der Verlauf weich wird.
//
// Die Nässe ist nur angedeutet: Im Bodenmaterial wird der Spiegelstrahl mit wenigen Leuchtrechtecken
// geschnitten (kein Reflector, keine zweite Szene). Eine Rauschmaske legt fest, wo Pfützen stehen.

import * as THREE from 'three';

// ---------- Leuchten zum Einbrennen ----------
// Punkt (von) oder Röhre (von, bis). staerke frei, reichweite in Metern,
// kern = Abstand, bei dem die Helligkeit auf die Hälfte fällt, wickel = wie weit das Licht um Kanten greift.
const _c = new THREE.Color();
export function neonlicht({ von, bis = null, farbe, staerke = 1, reichweite = 8, kern = 1.5, wickel = 0.3, schatten = true }) {
  _c.set(farbe);
  return {
    ax: von[0], ay: von[1], az: von[2],
    bx: bis ? bis[0] : von[0], by: bis ? bis[1] : von[1], bz: bis ? bis[2] : von[2],
    roehre: !!bis, r: _c.r * staerke, g: _c.g * staerke, b: _c.b * staerke,
    reich: reichweite, r2: reichweite * reichweite, k2: kern * kern, wickel, schatten,
  };
}

// Grobes Raster über die Leuchten, damit die Frage "ist hier Licht in der Nähe?" schnell geht.
export function lichtRaster(lichter, zelle = 4) {
  const karte = new Map();
  const schluessel = (i, k) => i * 4096 + k;
  lichter.forEach((L, nr) => {
    const x0 = Math.min(L.ax, L.bx) - L.reich, x1 = Math.max(L.ax, L.bx) + L.reich;
    const z0 = Math.min(L.az, L.bz) - L.reich, z1 = Math.max(L.az, L.bz) + L.reich;
    for (let i = Math.floor(x0 / zelle); i <= Math.floor(x1 / zelle); i++) for (let k = Math.floor(z0 / zelle); k <= Math.floor(z1 / zelle); k++) {
      const s = schluessel(i + 2048, k + 2048);
      let liste = karte.get(s);
      if (!liste) { liste = []; karte.set(s, liste); }
      liste.push(nr);
    }
  });
  const leer = [];
  return { bei: (x, z) => karte.get(schluessel(Math.floor(x / zelle) + 2048, Math.floor(z / zelle) + 2048)) || leer };
}

// ---------- Unterteilen ----------
// Teilt jede Kante, die länger als maxKante ist, in der Mitte. Entschieden wird allein nach der Länge
// und der Lage der Kante, deshalb teilen beide Nachbarn dieselbe Kante gleich und es entstehen keine
// Risse. Arbeitet auf den Listen eines Sammlers (p, n, u, c, i) und erhält den Index.
// noetig(x, y, z): entscheidet an der Kantenmitte, ob dort überhaupt geteilt werden muss.
export function unterteile(d, maxKante, noetig = null, maxRunden = 7) {
  const max2 = maxKante * maxKante;
  const p = d.p, n = d.n, u = d.u, c = d.c;
  let idx = d.i;
  for (let runde = 0; runde < maxRunden; runde++) {
    const mitten = new Map();
    const aus = [];
    let geteilt = false;
    const lang = (a, b) => {
      const x = p[a * 3] - p[b * 3], y = p[a * 3 + 1] - p[b * 3 + 1], z = p[a * 3 + 2] - p[b * 3 + 2];
      if (x * x + y * y + z * z <= max2) return false;
      return noetig ? noetig((p[a * 3] + p[b * 3]) / 2, (p[a * 3 + 1] + p[b * 3 + 1]) / 2, (p[a * 3 + 2] + p[b * 3 + 2]) / 2) : true;
    };
    const mitte = (a, b) => {
      const s = a < b ? a * 16777216 + b : b * 16777216 + a;
      let m = mitten.get(s);
      if (m !== undefined) return m;
      m = p.length / 3;
      for (let k = 0; k < 3; k++) p.push((p[a * 3 + k] + p[b * 3 + k]) / 2);
      let nx = n[a * 3] + n[b * 3], ny = n[a * 3 + 1] + n[b * 3 + 1], nz = n[a * 3 + 2] + n[b * 3 + 2];
      const l = Math.hypot(nx, ny, nz) || 1;
      n.push(nx / l, ny / l, nz / l);
      u.push((u[a * 2] + u[b * 2]) / 2, (u[a * 2 + 1] + u[b * 2 + 1]) / 2);
      for (let k = 0; k < 3; k++) c.push((c[a * 3 + k] + c[b * 3 + k]) / 2);
      mitten.set(s, m);
      return m;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const A = idx[t], B = idx[t + 1], C = idx[t + 2];
      const ab = lang(A, B), bc = lang(B, C), ca = lang(C, A);
      const zahl = (ab ? 1 : 0) + (bc ? 1 : 0) + (ca ? 1 : 0);
      if (zahl === 0) { aus.push(A, B, C); continue; }
      geteilt = true;
      if (zahl === 3) {
        const mab = mitte(A, B), mbc = mitte(B, C), mca = mitte(C, A);
        aus.push(A, mab, mca, mab, B, mbc, mca, mbc, C, mab, mbc, mca);
      } else if (zahl === 1) {
        const [a, b, cc] = ab ? [A, B, C] : bc ? [B, C, A] : [C, A, B];
        const m = mitte(a, b);
        aus.push(a, m, cc, m, b, cc);
      } else {
        const [a, b, cc] = !ab ? [A, B, C] : !bc ? [B, C, A] : [C, A, B];
        const mbc = mitte(b, cc), mca = mitte(cc, a);
        aus.push(a, b, mbc, a, mbc, mca, mca, mbc, cc);
      }
    }
    idx = aus;
    if (!geteilt) break;
  }
  d.i = idx;
  return d;
}

// ---------- Einbrennen ----------
// pos, nor: flache Listen in Weltmaßen. verdecker: Quader [x0, x1, y0, y1, z0, z1], die Licht aufhalten.
// Liefert Float32Array mit drei Werten je Ecke.
export function backe(pos, nor, lichter, verdecker = [], raster = null) {
  const zahl = pos.length / 3;
  const aus = new Float32Array(zahl * 3);
  const alle = lichter.map((_, k) => k);
  const nv = verdecker.length;
  for (let i = 0; i < zahl; i++) {
    const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
    let nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // Startpunkt für die Verdeckungsprüfung ein Stück vor der Fläche
    const sx = px + nx * 0.04, sy = py + ny * 0.04, sz = pz + nz * 0.04;
    let r = 0, g = 0, b = 0;
    const liste = raster ? raster.bei(px, pz) : alle;
    for (let q = 0; q < liste.length; q++) {
      const L = lichter[liste[q]];
      let lx = L.ax, ly = L.ay, lz = L.az;
      if (L.roehre) {
        const ex = L.bx - L.ax, ey = L.by - L.ay, ez = L.bz - L.az;
        let t = ((px - L.ax) * ex + (py - L.ay) * ey + (pz - L.az) * ez) / (ex * ex + ey * ey + ez * ez);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        lx += ex * t; ly += ey * t; lz += ez * t;
      }
      const dx = lx - px, dy = ly - py, dz = lz - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= L.r2) continue;
      const d = Math.sqrt(d2) + 1e-4;
      const w = ((nx * dx + ny * dy + nz * dz) / d + L.wickel) / (1 + L.wickel);
      if (w <= 0) continue;
      const x = 1 - d2 / L.r2;
      let s = w * x * x / (1 + d2 / L.k2);
      if (s < 0.004) continue;
      if (L.schatten && nv) {
        // Strecke von der Ecke zur Leuchte gegen die Quader prüfen
        const rx = lx - sx, ry = ly - sy, rz = lz - sz;
        for (let v = 0; v < nv; v++) {
          const V = verdecker[v];
          // Leuchte im oder am Quader (Leuchtleiste auf einer Kiste): dieser Quader zählt nicht
          if (lx > V[0] - 0.12 && lx < V[1] + 0.12 && ly > V[2] - 0.12 && ly < V[3] + 0.12 && lz > V[4] - 0.12 && lz < V[5] + 0.12) continue;
          let t0 = 0, t1 = 1;
          if (Math.abs(rx) < 1e-7) { if (sx < V[0] || sx > V[1]) continue; } else { let a = (V[0] - sx) / rx, c2 = (V[1] - sx) / rx; if (a > c2) { const h = a; a = c2; c2 = h; } if (a > t0) t0 = a; if (c2 < t1) t1 = c2; if (t0 > t1) continue; }
          if (Math.abs(ry) < 1e-7) { if (sy < V[2] || sy > V[3]) continue; } else { let a = (V[2] - sy) / ry, c2 = (V[3] - sy) / ry; if (a > c2) { const h = a; a = c2; c2 = h; } if (a > t0) t0 = a; if (c2 < t1) t1 = c2; if (t0 > t1) continue; }
          if (Math.abs(rz) < 1e-7) { if (sz < V[4] || sz > V[5]) continue; } else { let a = (V[4] - sz) / rz, c2 = (V[5] - sz) / rz; if (a > c2) { const h = a; a = c2; c2 = h; } if (a > t0) t0 = a; if (c2 < t1) t1 = c2; if (t0 > t1) continue; }
          s *= 0.12; // ganz schwarz wäre zu hart: etwas Streulicht bleibt
          break;
        }
      }
      r += L.r * s; g += L.g * s; b += L.b * s;
    }
    aus[i * 3] = r; aus[i * 3 + 1] = g; aus[i * 3 + 2] = b;
  }
  return aus;
}

// ---------- Rauschtextur für Pfützen (kachelbar) ----------
export function rauschTextur(groesse = 256, saat = 7) {
  let a = saat >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const kanal = (gitter) => {
    const w = new Float32Array(gitter * gitter);
    for (let i = 0; i < w.length; i++) w[i] = rnd();
    const aus = new Float32Array(groesse * groesse);
    const weich = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < groesse; y++) for (let x = 0; x < groesse; x++) {
      const fx = x / groesse * gitter, fy = y / groesse * gitter;
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = weich(fx - ix), ty = weich(fy - iy);
      const g = (i, k) => w[((k + gitter) % gitter) * gitter + ((i + gitter) % gitter)];
      aus[y * groesse + x] = (g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty;
    }
    return aus;
  };
  const schichten = (gitter) => { const g1 = kanal(gitter), g2 = kanal(gitter * 2), g3 = kanal(gitter * 4); return g1.map((v, i) => v * 0.55 + g2[i] * 0.3 + g3[i] * 0.15); };
  const R = schichten(4), G = schichten(6), B = schichten(16);
  const daten = new Uint8Array(groesse * groesse * 4);
  for (let i = 0; i < groesse * groesse; i++) { daten[i * 4] = R[i] * 255; daten[i * 4 + 1] = G[i] * 255; daten[i * 4 + 2] = B[i] * 255; daten[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(daten, groesse, groesse, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// ---------- Gemeinsame Uniforms aller ergänzten Materialien ----------
// So viele Leuchtflächen rechnet der Bodenshader je Bild höchstens. Angemeldet sein dürfen mehr:
// waehleSpiegel sucht je Bild die wichtigsten vor der Kamera aus.
export const MAX_SPIEGEL = 8;
export const gemeinsam = {
  uBackLicht: { value: 1 },
  uNass: { value: 1 },
  uPfuetze: { value: null },
  uHorizont: { value: new THREE.Color(0x6a3a96) },
  uSpN: { value: 0 },
  uSpC: { value: Array.from({ length: MAX_SPIEGEL }, () => new THREE.Vector3()) },
  uSpU: { value: Array.from({ length: MAX_SPIEGEL }, () => new THREE.Vector3(1, 0, 0)) },
  uSpV: { value: Array.from({ length: MAX_SPIEGEL }, () => new THREE.Vector3(0, 1, 0)) },
  uSpF: { value: Array.from({ length: MAX_SPIEGEL }, () => new THREE.Color(0, 0, 0)) },
};

// Meldet eine leuchtende Rechteckfläche an, die sich im nassen Boden spiegeln soll.
// mitte: [x, y, z], halbU und halbV: halbe Kanten als Vektoren (halbV zeigt nach oben).
const alleSpiegel = [];
export function spiegelFlaeche(mitte, halbU, halbV, farbe, staerke = 1) {
  const u = new THREE.Vector3(halbU[0], halbU[1], halbU[2]), v = new THREE.Vector3(halbV[0], halbV[1], halbV[2]);
  const f = new THREE.Color(farbe).multiplyScalar(staerke);
  alleSpiegel.push({ c: new THREE.Vector3(mitte[0], mitte[1], mitte[2]), u, v, f, r: Math.max(u.length(), v.length()), kraft: Math.max(f.r, f.g, f.b) * Math.sqrt(u.length() * v.length()) });
  return true;
}
export function leereSpiegel() { alleSpiegel.length = 0; gemeinsam.uSpN.value = 0; for (const e of _wahl) e.s = null; _wahlZahl = 0; }

// Wählt je Bild die wichtigsten Leuchtflächen: nur was vor der Kamera im Sichtkeil liegt, kann sich
// im Boden spiegeln. Nahe und helle Flächen zuerst.
const _blick = new THREE.Vector3(), _hin = new THREE.Vector3(), _ort = new THREE.Vector3();
/** Arbeitsliste fuer die Auswahl: Eintraege { wert, s } werden wiederverwendet, damit je Bild nichts neu entsteht. */
const _wahl = [];
let _wahlZahl = 0;
const nachWert = (a, b) => b.wert - a.wert;
export function waehleSpiegel(kamera) {
  kamera.getWorldDirection(_blick);
  _ort.setFromMatrixPosition(kamera.matrixWorld);   // die Kamera haengt an einem Traeger: Ort in der Welt nehmen
  const hl = Math.hypot(_blick.x, _blick.z) || 1, hx = _blick.x / hl, hz = _blick.z / hl;
  _wahlZahl = 0;
  for (let k = 0; k < alleSpiegel.length; k++) {
    const s = alleSpiegel[k];
    _hin.subVectors(s.c, _ort);
    const weit = Math.hypot(_hin.x, _hin.z);
    if (weit > 75) continue;
    const laengs = _hin.x * hx + _hin.z * hz, seit = Math.abs(_hin.x * hz - _hin.z * hx);
    if (laengs < -s.r) continue;
    if (seit - s.r > Math.max(0, laengs) * 1.3 + 1.5) continue;
    if (_wahlZahl === _wahl.length) _wahl.push({ wert: 0, s: null });
    const e = _wahl[_wahlZahl++];
    e.wert = s.kraft / (1 + weit * 0.07); e.s = s;
  }
  // Unbenutzte Eintraege ans Ende (Wert unter jedem echten), dann sortiert die ganze Liste an Ort und Stelle.
  for (let k = _wahlZahl; k < _wahl.length; k++) { _wahl[k].wert = -1; _wahl[k].s = null; }
  _wahl.sort(nachWert);
  const n = Math.min(MAX_SPIEGEL, _wahlZahl);
  for (let i = 0; i < n; i++) {
    const s = _wahl[i].s;
    gemeinsam.uSpC.value[i].copy(s.c); gemeinsam.uSpU.value[i].copy(s.u); gemeinsam.uSpV.value[i].copy(s.v); gemeinsam.uSpF.value[i].copy(s.f);
  }
  gemeinsam.uSpN.value = n;
  return n;
}

const NASS_GLSL = /* glsl */`
uniform float uNass;
uniform sampler2D uPfuetze;
uniform vec3 uHorizont;
uniform int uSpN;
uniform vec3 uSpC[${MAX_SPIEGEL}];
uniform vec3 uSpU[${MAX_SPIEGEL}];
uniform vec3 uSpV[${MAX_SPIEGEL}];
uniform vec3 uSpF[${MAX_SPIEGEL}];
// Angedeutete Nässe: Pfützenmaske aus Rauschen, darin gespiegelte Leuchtflächen (Schnitt des
// Spiegelstrahls mit wenigen Rechtecken, mit der Entfernung weicher) und ein Schimmer des Horizonts.
vec3 nassSpiegel(vec3 P, float trocken, out float pf) {
  vec2 q = P.xz;
  float n = texture2D(uPfuetze, q * 0.071).r * 0.62 + texture2D(uPfuetze, q * 0.023 + 0.37).g * 0.38;
  pf = smoothstep(0.47, 0.6, n);
  vec3 V = normalize(P - cameraPosition);
  vec2 w = (texture2D(uPfuetze, q * 0.53).bg - 0.5) * mix(0.2, 0.035, pf);
  vec3 Nn = normalize(vec3(w.x, 1.0, w.y));
  vec3 R = reflect(V, Nn);
  float streif = max(dot(-V, Nn), 0.0);
  float fres = pow(1.0 - streif, 3.0);
  float glanz = mix(trocken, 1.0, pf) * (0.16 + 0.84 * fres);
  vec3 summe = vec3(0.0);
  for (int i = 0; i < ${MAX_SPIEGEL}; i++) {
    if (i >= uSpN) break;
    vec3 nrm = normalize(cross(uSpU[i], uSpV[i]));
    float dn = dot(R, nrm);
    if (abs(dn) < 0.001) continue;
    float t = dot(uSpC[i] - P, nrm) / dn;
    if (t <= 0.0) continue;
    vec3 H = P + R * t - uSpC[i];
    float lu = length(uSpU[i]), lv = length(uSpV[i]);
    float a = abs(dot(H, uSpU[i])) / (lu * lu);
    float b = dot(H, uSpV[i]) / (lv * lv);
    // weiche Ränder, mit dem Weg des Strahls breiter: so steht kein scharfes Rechteck im Boden
    float weich = 0.22 + t * mix(0.085, 0.05, pf);
    float wa = weich / lu, wb = weich * 2.6 / lv;
    float ma = 1.0 - smoothstep(1.0 - wa, 1.0 + wa * 1.6, a);
    // nach unten (zum Betrachter hin) läuft die Spiegelung als Streifen länger aus
    float mb = (1.0 - smoothstep(1.0 - wb, 1.0 + wb, b)) * (1.0 - smoothstep(1.0 - wb, 1.0 + wb * 3.0, -b));
    summe += uSpF[i] * ma * mb / (1.0 + t * 0.045);
  }
  return (summe * glanz + uHorizont * fres * (0.10 + 0.9 * pf) * 0.34) * uNass;
}
`;

// Ergänzt ein Lambert-Material um das eingebrannte Licht (Attribut aLicht) und, mit nass > 0, um die
// angedeutete Nässe. nass = Stärke der Spiegelung auf trockenen Stellen (0 bis 1).
// Nass sind nur Flaechen, die nach oben schauen (vOben): Die Stoffnetze enthalten auch Seiten und Unterseiten
// (Dachuntersichten, Bruecke von unten), dort haette eine Spiegelung nichts zu suchen.
export function flicke(material, { nass = 0, pfuetzenDunkel = 0.55 } = {}) {
  if (material.userData.geflickt) return material;
  material.userData.geflickt = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, gemeinsam);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLicht;\nvarying vec3 vLicht;\nvarying vec3 vWelt;\nvarying float vOben;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLicht = aLicht;\nvWelt = (modelMatrix * vec4(position, 1.0)).xyz;\nvOben = smoothstep(0.6, 0.9, normal.y);');
    let f = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLicht;\nvarying vec3 vWelt;\nvarying float vOben;\nuniform float uBackLicht;\n' + (nass > 0 ? NASS_GLSL : ''))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse += vLicht * diffuseColor.rgb * uBackLicht;');
    if (nass > 0) {
      f = f
        .replace('#include <color_fragment>', `#include <color_fragment>\nfloat pfuetze;\nvec3 spiegelung = nassSpiegel(vWelt, ${nass.toFixed(3)}, pfuetze) * vOben;\npfuetze *= vOben;\ndiffuseColor.rgb *= mix(1.0, ${pfuetzenDunkel.toFixed(3)}, pfuetze * uNass);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += spiegelung;');
    }
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => 'welt-licht2|' + nass + '|' + pfuetzenDunkel;
  material.needsUpdate = true;
  return material;
}
