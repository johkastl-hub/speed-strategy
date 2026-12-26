// Gemeinsame Helfer des Lagers: Materialrezept, Sparfassungen, Verschmelzen, Bodenfleck und Neon-Lichthöfe.
// Nur three, kein DOM und kein Canvas: Alles hier läuft auch in Node (die gemalten Texturen sind DataTexture).
// Benutzung in den Modulen: import { aufLambert, spare, erzeugeLichthoefe } from '../lager/index.js';

import * as THREE from 'three';

/** Kennzeichen an Geometrien, Materialien und Texturen, die dem Lager gehören. Lagergut wird NIE entsorgt (dispose). */
export function istLagergut(ding) { return !!(ding && ding.userData && ding.userData.lager); }
export function alsLagergut(ding) { if (ding) { ding.userData = ding.userData || {}; ding.userData.lager = true; } return ding; }

/**
 * Eigene Kopie von Lagergut (Material, Textur oder Geometrie), die dem Aufrufer gehört und die er selbst entsorgt.
 * Nötig, weil clone() das Lagerkennzeichen mitkopiert: Eine mit ding.clone() gezogene Kopie gälte weiter als Lagergut
 * und würde nie entsorgt. Anwendungen: eigenes Material je Figur für den Trefferblitz, Ausschnitt aus einem
 * Sammelbild (Kopie der Textur mit eigenem offset und repeat, das Bild selbst bleibt geteilt).
 * Kopien von Materialien teilen sich die Texturen weiter mit dem Lager: die Texturen NICHT entsorgen.
 * @template T
 * @param {T} ding  THREE.Material, THREE.Texture oder THREE.BufferGeometry
 * @returns {T}
 */
export function eigeneKopie(ding) {
  const kopie = ding.clone();
  kopie.userData = Object.assign({}, kopie.userData);
  delete kopie.userData.lager;
  return kopie;
}

/**
 * Gibt frei, was unter einem Objekt dem Aufrufer gehört, und lässt Lagergut unberührt: nimmt das Objekt aus seinem
 * Elternknoten, gibt die Knochentexturen aller Skelette frei (jede Kopie einer Figur hat ein eigenes Skelett, three
 * legt dafür je Kopie eine Textur im Grafikspeicher an) und entsorgt Geometrien und Materialien ohne
 * Lagerkennzeichen. Texturen bleiben, wie sie sind. Danach das Objekt nicht mehr benutzen.
 * Für jede Kopie aus lager.klone(), die endgültig verschwindet. Dasselbe tut lager.gibFrei(objekt).
 * @param {THREE.Object3D|null} objekt
 */
export function gibFrei(objekt) {
  if (!objekt) return;
  if (objekt.parent) objekt.parent.remove(objekt);
  const skelette = new Set();
  objekt.traverse((o) => {
    if (o.isSkinnedMesh && o.skeleton) skelette.add(o.skeleton);
    if (o.geometry && !istLagergut(o.geometry)) o.geometry.dispose();
    if (o.material) {
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m && !istLagergut(m)) m.dispose();
    }
  });
  for (const s of skelette) s.dispose();
}

/** Zählt die Dreiecke unter einem Objekt (Instanzen zählen mit ihrer Anzahl). */
export function zaehleDreiecke(wurzel) {
  let dreiecke = 0;
  wurzel.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, n = o.isInstancedMesh ? o.count : 1;
    dreiecke += (g.index ? g.index.count : g.attributes.position.count) / 3 * n;
  });
  return Math.round(dreiecke);
}

/**
 * Materialrezept der Grafikprobe: MeshLambertMaterial mit der Farbtextur, dazu ein Anteil Eigenlicht aus derselben
 * Textur, damit erzeugte Modelle im Neonlicht nicht absaufen. Gleiche Ausgangsmaterialien ergeben EIN neues Material.
 * Die alten Materialien werden entsorgt. Rodin legt die Farbtextur als Leuchttextur ab: dann gilt diese als Farbe.
 *
 * @param {THREE.Object3D} wurzel
 * @param {number} [eigenlicht] 0 bis 1, Anteil der Farbtextur, der von selbst leuchtet (Figur 0.22, Waffe 0.14)
 * @param {{ wirft?: boolean, empfaengt?: boolean, farbe?: number|string, anisotropie?: number, normal?: boolean }} [o]
 *   wirft, empfaengt: Schatten (Vorgabe beide false: Figuren und Waffen bekommen keinen echten Schatten)
 *   normal: true = eine vorhandene Normalenkarte behalten (Vorgabe false)
 * @returns {THREE.Material[]} die neuen Materialien
 */
export function aufLambert(wurzel, eigenlicht = 0, o = {}) {
  const neu = new Map();
  wurzel.traverse((netz) => {
    if (!netz.isMesh) return;
    const tausche = (alt) => {
      if (neu.has(alt)) return neu.get(alt);
      const bild = alt.map || alt.emissiveMap || null;
      const m = new THREE.MeshLambertMaterial({ map: bild, color: o.farbe === undefined ? 0xffffff : o.farbe, side: alt.side === undefined ? THREE.FrontSide : alt.side });
      m.name = alt.name || '';
      if (bild && eigenlicht > 0) { m.emissiveMap = bild; m.emissive = new THREE.Color(eigenlicht, eigenlicht, eigenlicht); }
      if (bild) { bild.anisotropy = o.anisotropie || 4; bild.colorSpace = THREE.SRGBColorSpace; }
      if (o.normal && alt.normalMap) m.normalMap = alt.normalMap;
      if (alt.alphaTest > 0) m.alphaTest = alt.alphaTest;
      if (alt.transparent) { m.transparent = true; m.opacity = alt.opacity; m.depthWrite = alt.depthWrite; }
      neu.set(alt, m);
      if (typeof alt.dispose === 'function') alt.dispose();
      return m;
    };
    netz.material = Array.isArray(netz.material) ? netz.material.map(tausche) : tausche(netz.material);
    netz.castShadow = !!o.wirft; netz.receiveShadow = !!o.empfaengt;
  });
  return [...neu.values()];
}

// ---- Sparfassungen (Vereinfacher aus three/addons, wird nur im Browser vom Lager eingesetzt) ----
let sparer = null;
/** Nur für das Lager: reicht den geladenen MeshoptSimplifier herein. */
export function setzeSparer(werk) { sparer = werk; }
/** true, sobald spare() wirklich vereinfacht (im Browser nach dem Laden des Lagers). */
export function kannSparen() { return !!sparer; }

/**
 * Sparfassung einer Geometrie: gleiche Punkte, weniger Dreiecke. Nur die Indexliste wird neu gebildet, Textur
 * und Skelettgewichte bleiben also gültig, und die Sparfassung teilt sich alle Attribute mit dem Original.
 * Gibt die Geometrie unverändert zurück, wenn es nichts zu sparen gibt oder der Vereinfacher fehlt (Node).
 *
 * @param {THREE.BufferGeometry} geometrie
 * @param {number} zielDreiecke
 * @param {number} [fehler] erlaubte Abweichung, 0.05 = schonend. Über 0.2 wird grob vereinfacht (nur für die Ferne).
 * @returns {THREE.BufferGeometry}
 */
export function spare(geometrie, zielDreiecke, fehler = 0.05) {
  if (!sparer || !geometrie || !geometrie.attributes.position) return geometrie;
  const ort = geometrie.attributes.position;
  let index = geometrie.index ? geometrie.index.array : null;
  if (!index) { index = new Uint32Array(ort.count); for (let i = 0; i < index.length; i++) index[i] = i; }
  if (index.length / 3 <= zielDreiecke) return geometrie;
  // Netze mit mehreren Materialien (Gruppen über der Indexliste) bleiben, wie sie sind: Die neue Liste hätte andere Grenzen.
  if (geometrie.groups && geometrie.groups.length > 1) return geometrie;
  const orte = new Float32Array(ort.count * 3);
  for (let i = 0; i < ort.count; i++) { orte[i * 3] = ort.getX(i); orte[i * 3 + 1] = ort.getY(i); orte[i * 3 + 2] = ort.getZ(i); }
  const [neu] = sparer.simplify(new Uint32Array(index), orte, 3, zielDreiecke * 3, fehler, fehler > 0.2 ? ['Prune', 'Permissive'] : []);
  // Neue Geometrie mit DENSELBEN Attributen (kein clone(): das würde alle Punkte im Speicher verdoppeln) und eigener Indexliste.
  const g = new THREE.BufferGeometry();
  g.name = geometrie.name;
  for (const name of Object.keys(geometrie.attributes)) g.setAttribute(name, geometrie.attributes[name]);
  for (const name of Object.keys(geometrie.morphAttributes || {})) g.morphAttributes[name] = geometrie.morphAttributes[name];
  g.morphTargetsRelative = geometrie.morphTargetsRelative;
  if (geometrie.boundingBox) g.boundingBox = geometrie.boundingBox.clone();
  if (geometrie.boundingSphere) g.boundingSphere = geometrie.boundingSphere.clone();
  g.setIndex(new THREE.BufferAttribute(neu, 1));
  return g;
}

/**
 * Sparfassung eines ganzen Modells. Verändert das Modell nicht, sondern liefert die Geometrien in der Reihenfolge
 * von traverse(): [{ netz, geometrie }]. Das Ziel wird nach Dreiecksanteil auf die Netze verteilt.
 */
export function spareModell(wurzel, zielDreiecke, fehler = 0.05) {
  const netze = [];
  wurzel.traverse((o) => { if (o.isMesh) netze.push(o); });
  const gesamt = Math.max(1, zaehleDreiecke(wurzel));
  return netze.map((netz) => {
    const eigen = (netz.geometry.index ? netz.geometry.index.count : netz.geometry.attributes.position.count) / 3;
    return { netz, geometrie: spare(netz.geometry, Math.max(200, Math.round(zielDreiecke * eigen / gesamt)), fehler) };
  });
}

// ---- Teile zerlegen, umfärben, verschmelzen (für Bausatzteile und Requisiten) ----

/**
 * Liste der Netze eines Teils samt Matrix relativ zum Teil, gedacht für InstancedMesh:
 *   for (const { geometrie, material, matrix } of netzeVon(teil)) new THREE.InstancedMesh(geometrie, material, n)
 */
export function netzeVon(teil) {
  const liste = [];
  teil.updateWorldMatrix(true, true);
  const umkehr = new THREE.Matrix4().copy(teil.matrixWorld).invert();
  teil.traverse((o) => {
    if (o.isMesh) liste.push({ geometrie: o.geometry, material: o.material, matrix: new THREE.Matrix4().multiplyMatrices(umkehr, o.matrixWorld) });
  });
  return liste;
}

/**
 * Tauscht in EINER Kopie alle Netze mit dem genannten Materialnamen gegen ein eigenes Material.
 * Beispiel: ersetzeMaterial(haus, 'MI_FakeInterior_1', fensterMaterial). Liefert die Zahl der getauschten Netze.
 */
export function ersetzeMaterial(teil, materialName, neu) {
  let n = 0;
  teil.traverse((o) => { if (o.isMesh && o.material && o.material.name === materialName) { o.material = neu; n++; } });
  return n;
}

/**
 * Fasst alle Netze unter einer Gruppe zu je EINEM Netz je Material zusammen (ein Zeichenaufruf je Material statt
 * je Teil). Die Teile müssen vorher fertig platziert sein. Übrig bleiben Ort, Normale und erste UV, auf Wunsch
 * auch Eckfarben. Netze mit Skelett und Netze mit mehreren Materialien werden übersprungen.
 * Die neuen Geometrien gehören dem Aufrufer (er entsorgt sie), die Materialien bleiben die alten.
 *
 * @param {THREE.Object3D} wurzel
 * @param {{ farben?: boolean, wirft?: boolean, empfaengt?: boolean }} [o]
 * @returns {THREE.Group} Gruppe mit einem Netz je Material, an derselben Stelle wie wurzel
 */
export function verschmelze(wurzel, o = {}) {
  wurzel.updateWorldMatrix(true, true);
  const umkehr = new THREE.Matrix4().copy(wurzel.matrixWorld).invert();
  const jeMaterial = new Map();
  let uebersprungen = 0;
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  wurzel.traverse((netz) => {
    if (!netz.isMesh) return;
    const q = netz.geometry;
    if (netz.isSkinnedMesh || netz.isInstancedMesh || Array.isArray(netz.material) || !q.attributes.position || !q.attributes.normal) { uebersprungen++; return; }
    let e = jeMaterial.get(netz.material);
    if (!e) { e = { ort: [], normale: [], uv: [], farbe: [], index: [], ecken: 0 }; jeMaterial.set(netz.material, e); }
    m4.multiplyMatrices(umkehr, netz.matrixWorld); n3.getNormalMatrix(m4);
    const gespiegelt = m4.determinant() < 0;
    const P = q.attributes.position, N = q.attributes.normal, U = q.attributes.uv, C = q.attributes.color, start = e.ecken;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m4); e.ort.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); e.normale.push(v.x, v.y, v.z);
      if (U) e.uv.push(U.getX(i), U.getY(i)); else e.uv.push(0, 0);
      if (o.farben) { if (C) e.farbe.push(C.getX(i), C.getY(i), C.getZ(i)); else e.farbe.push(1, 1, 1); }
    }
    const n = q.index ? q.index.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const a = q.index ? q.index.getX(i) : i, b = q.index ? q.index.getX(i + 1) : i + 1, c = q.index ? q.index.getX(i + 2) : i + 2;
      if (gespiegelt) e.index.push(start + a, start + c, start + b); else e.index.push(start + a, start + b, start + c);
    }
    e.ecken += P.count;
  });
  const ergebnis = new THREE.Group();
  ergebnis.name = (wurzel.name || 'gruppe') + '_verschmolzen';
  ergebnis.userData.uebersprungen = uebersprungen;
  for (const [material, e] of jeMaterial) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(e.ort), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(e.normale), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(e.uv), 2));
    if (o.farben) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(e.farbe), 3));
    g.setIndex(new THREE.BufferAttribute(e.ecken > 65535 ? new Uint32Array(e.index) : new Uint16Array(e.index), 1));
    const netz = new THREE.Mesh(g, material);
    netz.name = material.name || 'verschmolzen';
    netz.castShadow = !!o.wirft; netz.receiveShadow = !!o.empfaengt;
    ergebnis.add(netz);
  }
  ergebnis.position.copy(wurzel.position); ergebnis.quaternion.copy(wurzel.quaternion); ergebnis.scale.copy(wurzel.scale);
  return ergebnis;
}

// ---- Gemalte Texturen (ohne Canvas, damit sie auch in Node entstehen) ----

function datenTextur(daten, groesse, srgb) {
  const t = new THREE.DataTexture(daten, groesse, groesse, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return alsLagergut(t);
}

let fleck = null, fleckMat = null;
/** Weicher dunkler Fleck für den Boden unter Figuren (128 Pixel, Alpha). Eine Textur für alle, gehört dem Lager. */
export function fleckTextur() {
  if (fleck) return fleck;
  const G = 128, d = new Uint8Array(G * G * 4);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const r = Math.hypot(x + 0.5 - G / 2, y + 0.5 - G / 2);
    // wie in der Probe: 0,75 in der Mitte (bis 4 Pixel), 0,35 bei 55 Prozent, 0 am Rand (62 Pixel)
    const t = Math.max(0, Math.min(1, (r - 4) / 58));
    const a = t < 0.55 ? 0.75 + (0.35 - 0.75) * (t / 0.55) : 0.35 * (1 - (t - 0.55) / 0.45);
    const k = (y * G + x) * 4;
    d[k] = 8; d[k + 1] = 4; d[k + 2] = 24; d[k + 3] = Math.round(Math.max(0, a) * 255);
  }
  fleck = datenTextur(d, G, true);
  fleck.name = 'lager-fleck';
  return fleck;
}
/**
 * Material für Bodenflecken (ein Material für alle Figuren, gehört dem Lager). Gedacht für EIN InstancedMesh aus
 * liegenden Vierecken (rund 1,5 m Kante, 3 cm über dem Boden, renderOrder 2).
 */
export function fleckMaterial() {
  if (!fleckMat) {
    fleckMat = alsLagergut(new THREE.MeshBasicMaterial({ map: fleckTextur(), transparent: true, depthWrite: false, fog: true }));
    fleckMat.name = 'lager-fleck';
  }
  return fleckMat;
}

let licht = null;
/**
 * Lichttextur der Grafikprobe (Weg A, Neon ohne Nachbearbeitung): 512 Pixel, vier Felder zu je 256 Pixeln,
 * Helligkeit in allen drei Farbkanälen, gedacht für additives Mischen mit Eckfarben.
 *   Feld 0: runder Hof mit hellem Kern (Lampen, Schilder)
 *   Feld 1: Lichtfall an einer Wand, oben schmal, nach unten breiter (unter Wandleuchten)
 *   Feld 2: länglicher Hof (Leuchtleisten, Schriftzüge), bleibt beim Ausrichten aufrecht
 *   Feld 3: weicher runder Fleck (Lichtpfütze am Boden)
 * Eine Textur für alle, gehört dem Lager.
 */
export function lichtTextur() {
  if (licht) return licht;
  const G = 512, Z = 256, d = new Uint8Array(G * G * 4);
  const weich = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
  for (let py = 0; py < G; py++) for (let px = 0; px < G; px++) {
    const feld = (px >= Z ? 1 : 0) + (py >= Z ? 2 : 0);
    const u = ((px % Z) + 0.5) / Z * 2 - 1, v = ((py % Z) + 0.5) / Z * 2 - 1;   // -1 bis 1, v nach unten
    const rand = weich((1 - Math.max(Math.abs(u), Math.abs(v))) * 6);
    const r = Math.sqrt(u * u + v * v);
    let w = 0;
    if (feld === 0) w = Math.pow(Math.max(0, 1 - r), 2.4) * 1.0 + Math.exp(-r * r * 38) * 0.6;
    else if (feld === 1) {
      const t = (v + 1) / 2, breite = 0.16 + t * 0.62;
      w = Math.exp(-(u * u) / (breite * breite) * 2.2) * Math.pow(1 - t, 1.7) * weich(t * 9) * 1.15;
    } else if (feld === 2) {
      const dx = Math.max(0, Math.abs(u) - 0.5) / 0.5;
      w = Math.exp(-(v * v) * 9) * Math.pow(Math.max(0, 1 - dx), 2) * 0.9 + Math.exp(-(v * v) * 90) * (Math.abs(u) < 0.62 ? 0.5 : 0);
    } else w = Math.pow(Math.max(0, 1 - r), 1.5) * 0.9;
    const t = Math.round(Math.max(0, Math.min(1, w * rand)) * 255);
    // Zeile 0 der Datentextur liegt unten: gespiegelt ablegen, damit LICHTFELD wie bei einem Bild von oben zählt
    const k = ((G - 1 - py) * G + px) * 4;
    d[k] = d[k + 1] = d[k + 2] = t; d[k + 3] = 255;
  }
  licht = datenTextur(d, G, true);
  licht.anisotropy = 2;
  licht.name = 'lager-licht';
  return licht;
}

/** UV-Rechteck eines Feldes der Lichttextur: [u0, v0, u1, v1] mit v0 unten. */
export function LICHTFELD(nr) {
  const i = nr % 2, j = Math.floor(nr / 2);
  return [i / 2 + 0.004, 1 - (j + 1) / 2 + 0.004, (i + 1) / 2 - 0.004, 1 - j / 2 - 0.004];
}

/**
 * Material für alles, was als Licht aufaddiert wird (Höfe, gemalte Lichtkegel an Wand und Boden): Lichttextur mal
 * Eckfarbe, additiv, ohne Tiefenschreiben, ohne Nebel und ohne Tonwertkurve. Jeder Aufruf liefert ein EIGENES
 * Material (der Aufrufer entsorgt es), die Textur ist geteilt.
 */
export function lichtMaterial() {
  return new THREE.MeshBasicMaterial({
    vertexColors: true, map: lichtTextur(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    toneMapped: false, fog: false, side: THREE.DoubleSide,
  });
}

/**
 * Neon-Lichthöfe nach Weg A der Grafikprobe: weiche Vierecke, die sich zur Kamera drehen. Alle Höfe liegen in EINEM
 * Netz (ein Zeichenaufruf). Ablauf: fuege(...) für jeden Hof, einmal baue(), dann in jedem Bild richte(kamera).
 *
 *   const hoefe = erzeugeLichthoefe();
 *   hoefe.fuege([x, y, z], 2.4, 1.2, '#ff3df0', 0.4);          // runder Hof, 2,4 m breit, 1,2 m hoch
 *   hoefe.fuege([x, y, z], 3.0, 0.9, 0x28e6ff, 0.35, 2);        // länglicher Hof an einer Leiste
 *   gruppe.add(hoefe.baue());
 *   // in bild(): hoefe.richte(ctx.kamera);    in entlade(): hoefe.entsorge();
 *
 * farbe: alles, was THREE.Color versteht. staerke: Helligkeit 0 bis 1 (0.2 dezent, 0.5 kräftig).
 * feld: 0 rund, 2 länglich und aufrecht, 3 weich (siehe lichtTextur). Nach baue() lassen sich Höfe über
 * liste[i].p verschieben und über setzeStaerke(i, wert) dimmen (für Flackern), neue kommen nicht mehr hinzu.
 */
export function erzeugeLichthoefe({ name = 'lichthoefe', renderOrder = 7 } = {}) {
  const liste = [];
  const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Color();
  let netz = null;
  return {
    liste,
    get netz() { return netz; },
    get anzahl() { return liste.length; },
    fuege(p, breite, hoehe, farbe, staerke = 0.4, feld = 0) {
      if (netz) return -1;
      _f.set(farbe);
      liste.push({ p: [p[0], p[1], p[2]], b: breite, h: hoehe, farbe: [_f.r, _f.g, _f.b], staerke, feld });
      return liste.length - 1;
    },
    baue() {
      if (netz) return netz;
      const n = liste.length;
      const g = new THREE.BufferGeometry();
      const pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = [];
      liste.forEach((h, i) => {
        const f = LICHTFELD(h.feld);
        uv.set([f[0], f[3], f[2], f[3], f[2], f[1], f[0], f[1]], i * 8);
        for (let k = 0; k < 4; k++) col.set([h.farbe[0] * h.staerke, h.farbe[1] * h.staerke, h.farbe[2] * h.staerke], i * 12 + k * 3);
        idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
      });
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      netz = new THREE.Mesh(g, lichtMaterial());
      netz.frustumCulled = false; netz.renderOrder = renderOrder; netz.matrixAutoUpdate = false; netz.name = name;
      return netz;
    },
    /** Dreht alle Höfe zur Kamera. Einmal je Bild rufen, legt nichts neu an. */
    richte(kamera) {
      if (!netz || !liste.length) return;
      const pos = netz.geometry.attributes.position;
      _r.setFromMatrixColumn(kamera.matrixWorld, 0); _u.setFromMatrixColumn(kamera.matrixWorld, 1);
      for (let i = 0; i < liste.length; i++) {
        const h = liste[i];
        const bx = _r.x * h.b / 2, by = _r.y * h.b / 2, bz = _r.z * h.b / 2;
        // längliche Höfe (Leisten) bleiben aufrecht, runde drehen sich ganz zur Kamera
        const ux = h.feld === 2 ? 0 : _u.x, uy = h.feld === 2 ? 1 : _u.y, uz = h.feld === 2 ? 0 : _u.z;
        const hx = ux * h.h / 2, hy = uy * h.h / 2, hz = uz * h.h / 2;
        pos.setXYZ(i * 4, h.p[0] - bx + hx, h.p[1] - by + hy, h.p[2] - bz + hz);
        pos.setXYZ(i * 4 + 1, h.p[0] + bx + hx, h.p[1] + by + hy, h.p[2] + bz + hz);
        pos.setXYZ(i * 4 + 2, h.p[0] + bx - hx, h.p[1] + by - hy, h.p[2] + bz - hz);
        pos.setXYZ(i * 4 + 3, h.p[0] - bx - hx, h.p[1] - by - hy, h.p[2] - bz - hz);
      }
      pos.needsUpdate = true;
    },
    /** Helligkeit eines Hofs neu setzen (0 blendet ihn aus). */
    setzeStaerke(i, staerke) {
      const h = liste[i];
      if (!h || !netz) return;
      h.staerke = staerke;
      const col = netz.geometry.attributes.color;
      for (let k = 0; k < 4; k++) col.setXYZ(i * 4 + k, h.farbe[0] * staerke, h.farbe[1] * staerke, h.farbe[2] * staerke);
      col.needsUpdate = true;
    },
    entsorge() {
      if (!netz) return;
      if (netz.parent) netz.parent.remove(netz);
      netz.geometry.dispose(); netz.material.dispose();
      netz = null; liste.length = 0;
    },
  };
}
