// Bilder der Fundstuecke: schwebende Pakete, Lichtmarken am Boden, die GEOEFFNETE Truhe, die Figur des Lockvogels.
// Ungeoeffnete Truhen zeichnet dieses Modul nicht (das Flimmern macht effekte, das Summen ton).
//
// Stil der neuen Grafik: Grundkoerper mit gebrochenen Kanten im Licht der Welt (Lambert wie das Lagergut, mit etwas
// Eigenlicht), Neonflaechen in Cyan, Magenta, Orange als leuchtende Flaechen. Keine Texturen, also auch kopflos baubar.
// Wenige Zeichenaufrufe: je Art ein InstancedMesh (Munition, Heilung, Lichtmarken, Truhenkoerper, Truhendeckel).

import * as THREE from 'three';
import { klemme01 } from '../kern/index.js';

// ---- Geometrie aus gefasten Quadern: Ort, Normale, Farbe und Leuchtanteil je Ecke ----
// Die Koerper stehen im Licht der Welt (Lambert, Rezept des Lagers): keine fest eingerechnete Helligkeit mehr.
// leucht = 1 heisst Neonflaeche (leuchtet in der eigenen Farbe, nimmt kein Licht an), 0 heisst beleuchtet.

const VORZEICHEN = [-1, 1];
const _matrix = new THREE.Matrix4();
const _drehung = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _ort = new THREE.Vector3();
const _eins = new THREE.Vector3(1, 1, 1);
const _farbe = new THREE.Color();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _n = new THREE.Vector3(), _k1 = new THREE.Vector3(), _k2 = new THREE.Vector3(), _mitte = new THREE.Vector3();

function neuerSammler() { return { ort: [], normale: [], farbe: [], leucht: [] }; }

/** Ein Dreieck, so gedreht, dass seine Normale vom Punkt innen wegzeigt. */
function dreieck(s, p0, p1, p2, innen, r, g, b, leucht) {
  _k1.subVectors(p1, p0); _k2.subVectors(p2, p0);
  _n.crossVectors(_k1, _k2);
  if (_n.lengthSq() < 1e-14) return;
  _n.normalize();
  _mitte.copy(p0).add(p1).add(p2).multiplyScalar(1 / 3).sub(innen);
  let q1 = p1, q2 = p2;
  if (_n.dot(_mitte) < 0) { _n.negate(); q1 = p2; q2 = p1; }
  for (const q of [p0, q1, q2]) {
    s.ort.push(q.x, q.y, q.z);
    s.normale.push(_n.x, _n.y, _n.z);
    s.farbe.push(r, g, b);
    s.leucht.push(leucht);
  }
}

/**
 * Haengt einen Quader mit gebrochenen Kanten an den Sammler.
 * @param {{ort: number[], normale: number[], farbe: number[], leucht: number[]}} s
 * @param {number[]} mitte [x, y, z]
 * @param {number[]} groesse [breite, hoehe, tiefe]
 * @param {string} farbe "#rrggbb"
 * @param {{ leuchtend?: boolean, dreh?: number[], hell?: number, fase?: number }} [o]
 *   leuchtend: Neonflaeche. dreh: Euler-Winkel [x, y, z]. hell: Faktor auf die Farbe.
 *   fase: Breite der gebrochenen Kante in Metern (Vorgabe: ein Sechstel der kleinsten Seite, hoechstens 2 cm, Neon ohne).
 */
function quader(s, mitte, groesse, farbe, o = {}) {
  const dreh = o.dreh || [0, 0, 0];
  _euler.set(dreh[0], dreh[1], dreh[2]);
  _drehung.setFromEuler(_euler);
  _ort.set(mitte[0], mitte[1], mitte[2]);
  _matrix.compose(_ort, _drehung, _eins);
  const hx = groesse[0] / 2, hy = groesse[1] / 2, hz = groesse[2] / 2;
  const kleinste = Math.min(groesse[0], groesse[1], groesse[2]);
  const f = o.fase !== undefined ? o.fase : (o.leuchtend ? 0 : Math.min(0.02, kleinste / 6));
  _farbe.set(farbe);
  const hell = o.hell === undefined ? 1 : o.hell;
  const r = _farbe.r * hell, g = _farbe.g * hell, b = _farbe.b * hell;
  const leucht = o.leuchtend ? 1 : 0;
  // Je Ecke drei Punkte: einer auf jeder der drei angrenzenden Seitenflaechen.
  const P = (sx, sy, sz, achse, aus) => aus.set(
    sx * (achse === 0 ? hx : hx - f), sy * (achse === 1 ? hy : hy - f), sz * (achse === 2 ? hz : hz - f)).applyMatrix4(_matrix);
  const flaeche = (p0, p1, p2, p3) => { dreieck(s, p0, p1, p2, _ort, r, g, b, leucht); dreieck(s, p0, p2, p3, _ort, r, g, b, leucht); };
  // Sechs Seiten.
  for (const sx of VORZEICHEN) flaeche(P(sx, -1, -1, 0, _a), P(sx, 1, -1, 0, _b), P(sx, 1, 1, 0, _c), P(sx, -1, 1, 0, _d));
  for (const sy of VORZEICHEN) flaeche(P(-1, sy, -1, 1, _a), P(1, sy, -1, 1, _b), P(1, sy, 1, 1, _c), P(-1, sy, 1, 1, _d));
  for (const sz of VORZEICHEN) flaeche(P(-1, -1, sz, 2, _a), P(1, -1, sz, 2, _b), P(1, 1, sz, 2, _c), P(-1, 1, sz, 2, _d));
  if (!(f > 0)) return;
  // Zwoelf Kanten.
  for (const s1 of VORZEICHEN) for (const s2 of VORZEICHEN) {
    flaeche(P(s1, s2, -1, 0, _a), P(s1, s2, 1, 0, _b), P(s1, s2, 1, 1, _c), P(s1, s2, -1, 1, _d));     // zwischen x- und y-Seite
    flaeche(P(s1, -1, s2, 0, _a), P(s1, 1, s2, 0, _b), P(s1, 1, s2, 2, _c), P(s1, -1, s2, 2, _d));     // zwischen x- und z-Seite
    flaeche(P(-1, s1, s2, 1, _a), P(1, s1, s2, 1, _b), P(1, s1, s2, 2, _c), P(-1, s1, s2, 2, _d));     // zwischen y- und z-Seite
  }
  // Acht Ecken.
  for (const sx of VORZEICHEN) for (const sy of VORZEICHEN) for (const sz of VORZEICHEN) {
    dreieck(s, P(sx, sy, sz, 0, _a), P(sx, sy, sz, 1, _b), P(sx, sy, sz, 2, _c), _ort, r, g, b, leucht);
  }
}

function geometrie(s) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.ort, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.normale, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(s.farbe, 3));
  g.setAttribute('leucht', new THREE.Float32BufferAttribute(s.leucht, 1));
  return g;
}

/** Anteil Eigenlicht der beleuchteten Flaechen (wie beim Lagergut: nie ganz schwarz im Schatten). */
const EIGENLICHT = 0.2;

/**
 * Material der Pakete und Truhen: Lambert im Licht der Welt mit Eckfarben. Das Attribut leucht macht einzelne
 * Flaechen zu Neon (volle eigene Farbe, kein Lichteinfall), alle anderen bekommen etwas Eigenlicht in ihrer Farbe.
 * Aendert three den Anker im Shader, bleibt es ein gewoehnliches Lambert-Material (dann ohne Neon, nur dunkler).
 */
function koerperMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.name = 'fundstuecke-koerper';
  const anker = '#include <emissivemap_fragment>';
  m.onBeforeCompile = (shader) => {
    if (shader.fragmentShader.indexOf(anker) < 0 || shader.vertexShader.indexOf('#include <begin_vertex>') < 0) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float leucht;\nvarying float vLeucht;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvLeucht = leucht;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeucht;')
      .replace(anker, anker + '\n\ttotalEmissiveRadiance += diffuseColor.rgb * mix(' + EIGENLICHT.toFixed(2) + ', 1.0, vLeucht);\n\tdiffuseColor.rgb *= 1.0 - vLeucht;');
  };
  m.customProgramCacheKey = () => 'fundstuecke-leucht';
  return m;
}

/** Munitionspaket: dunkle Kiste mit orangefarbenen Baendern, gelbem Leuchtstreifen und drei Patronen obenauf. */
function baueMunition(P) {
  const s = neuerSammler();
  quader(s, [0, 0, 0], [0.62, 0.38, 0.40], P.waffeDunkel);
  quader(s, [0, 0.205, 0], [0.66, 0.05, 0.44], P.metall);
  quader(s, [0, -0.205, 0], [0.66, 0.05, 0.44], P.wandDunkel);
  quader(s, [-0.2, 0, 0], [0.08, 0.40, 0.42], P.neonOrange);
  quader(s, [0.2, 0, 0], [0.08, 0.40, 0.42], P.neonOrange);
  quader(s, [0, -0.02, 0], [0.30, 0.07, 0.415], P.neonGelb, { leuchtend: true });
  for (const x of [-0.13, 0, 0.13]) {
    quader(s, [x, 0.30, 0], [0.075, 0.15, 0.075], P.neonGelb, { leuchtend: true });
    quader(s, [x, 0.395, 0], [0.05, 0.05, 0.05], P.neonOrange, { leuchtend: true });
  }
  quader(s, [-0.345, 0.03, 0], [0.04, 0.10, 0.20], P.metall);
  quader(s, [0.345, 0.03, 0], [0.04, 0.10, 0.20], P.metall);
  return geometrie(s);
}

/** Heilpaket: heller Wuerfel mit dunklen Kanten und gruen leuchtendem Kreuz auf jeder Seite. */
function baueHeilung(P) {
  const s = neuerSammler();
  const k = 0.25;
  quader(s, [0, 0, 0], [0.5, 0.5, 0.5], P.spielerWeiss);
  for (const x of [-k, k]) for (const z of [-k, k]) quader(s, [x, 0, z], [0.07, 0.54, 0.07], P.spielerDunkel);
  quader(s, [0, k, 0], [0.54, 0.05, 0.54], P.spielerDunkel);
  quader(s, [0, -k, 0], [0.54, 0.05, 0.54], P.spielerDunkel);
  const gruen = { leuchtend: true };
  for (const z of [-0.256, 0.256]) {
    quader(s, [0, 0, z], [0.30, 0.10, 0.014], P.neonGruen, gruen);
    quader(s, [0, 0, z], [0.10, 0.30, 0.014], P.neonGruen, gruen);
  }
  for (const x of [-0.256, 0.256]) {
    quader(s, [x, 0, 0], [0.014, 0.10, 0.30], P.neonGruen, gruen);
    quader(s, [x, 0, 0], [0.014, 0.30, 0.10], P.neonGruen, gruen);
  }
  quader(s, [0, 0.282, 0], [0.30, 0.014, 0.10], P.neonGruen, gruen);
  quader(s, [0, 0.282, 0], [0.10, 0.014, 0.30], P.neonGruen, gruen);
  return geometrie(s);
}

/** Truhenkoerper, offen: Wanne mit orangefarbenem Rand, leuchtendem Inneren und Schlossplatte. Ursprung am Fusspunkt. */
function baueTruhe(P) {
  const s = neuerSammler();
  quader(s, [0, 0.04, 0], [0.96, 0.08, 0.62], P.wandDunkel);
  for (const z of [-0.28, 0.28]) {
    quader(s, [0, 0.25, z], [0.96, 0.36, 0.06], P.kiste);
    quader(s, [0, 0.445, z], [0.98, 0.04, 0.08], P.kisteRand);
  }
  for (const x of [-0.45, 0.45]) {
    quader(s, [x, 0.25, 0], [0.06, 0.36, 0.50], P.kiste);
    quader(s, [x, 0.445, 0], [0.08, 0.04, 0.50], P.kisteRand);
    for (const z of [-0.29, 0.29]) quader(s, [x + Math.sign(x) * 0.01, 0.23, z], [0.09, 0.46, 0.09], P.metall);
  }
  quader(s, [0, 0.30, 0], [0.82, 0.02, 0.48], P.neonCyan, { leuchtend: true });
  quader(s, [0, 0.315, 0], [0.50, 0.02, 0.20], P.spielerWeiss, { leuchtend: true });
  quader(s, [0, 0.24, 0.315], [0.18, 0.16, 0.02], P.neonMagenta, { leuchtend: true });
  quader(s, [0, 0.12, 0.312], [0.70, 0.03, 0.012], P.neonOrange, { leuchtend: true });
  return geometrie(s);
}

/** Truhendeckel. Ursprung am Scharnier (hintere Oberkante), der Deckel liegt nach +z. */
function baueDeckel(P) {
  const s = neuerSammler();
  quader(s, [0, 0.05, 0.31], [0.98, 0.10, 0.64], P.kisteDeckel);
  quader(s, [0, 0.05, 0.635], [1.0, 0.12, 0.04], P.kisteRand);
  quader(s, [-0.49, 0.05, 0.31], [0.04, 0.12, 0.64], P.kisteRand);
  quader(s, [0.49, 0.05, 0.31], [0.04, 0.12, 0.64], P.kisteRand);
  quader(s, [0, 0.115, 0.31], [0.52, 0.04, 0.42], P.kiste);
  quader(s, [0, 0.14, 0.31], [0.10, 0.012, 0.42], P.neonCyan, { leuchtend: true });
  quader(s, [0, -0.004, 0.31], [0.80, 0.01, 0.46], P.neonCyan, { leuchtend: true, hell: 0.55 });
  return geometrie(s);
}

/**
 * Lichtmarke: sechseckiger Ring am Boden und eine Lichtsaeule, die nach oben ausklingt. Wird addierend gezeichnet,
 * die Farbe je Ecke ist die Helligkeit (schwarz = unsichtbar), die Farbe je Instanz der Farbton.
 */
function baueMarke() {
  const ort = [], farbe = [];
  const ecke = (x, y, z, h) => { ort.push(x, y, z); farbe.push(h, h, h); };
  const n = 6, innen = 0.60, aussen = 0.78;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    ecke(c0 * innen, 0, s0 * innen, 1); ecke(c1 * aussen, 0, s1 * aussen, 1); ecke(c0 * aussen, 0, s0 * aussen, 1);
    ecke(c0 * innen, 0, s0 * innen, 1); ecke(c1 * innen, 0, s1 * innen, 1); ecke(c1 * aussen, 0, s1 * aussen, 1);
    // schwacher Schein nach innen
    ecke(0, 0, 0, 0.22); ecke(c1 * innen, 0, s1 * innen, 0.05); ecke(c0 * innen, 0, s0 * innen, 0.05);
  }
  const b = 0.2, h = 2.4, unten = 0.42;
  for (const [x, z] of [[b, 0], [0, b]]) {
    ecke(-x, 0, -z, unten); ecke(x, 0, z, unten); ecke(x, h, z, 0);
    ecke(-x, 0, -z, unten); ecke(x, h, z, 0); ecke(-x, h, -z, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  return g;
}

/** Ersatzfigur fuer den Lockvogel, falls die Figurenbibliothek keine liefert: kantige Gestalt im Hologrammton. */
function baueErsatzfigur(P, hoehe) {
  const s = neuerSammler();
  const m = hoehe / 1.8;
  quader(s, [-0.13 * m, 0.42 * m, 0], [0.18 * m, 0.84 * m, 0.22 * m], P.hologramm, { leuchtend: true, hell: 0.8 });
  quader(s, [0.13 * m, 0.42 * m, 0], [0.18 * m, 0.84 * m, 0.22 * m], P.hologramm, { leuchtend: true, hell: 0.8 });
  quader(s, [0, 1.16 * m, 0], [0.52 * m, 0.64 * m, 0.28 * m], P.hologramm, { leuchtend: true });
  quader(s, [-0.34 * m, 1.14 * m, 0], [0.14 * m, 0.62 * m, 0.18 * m], P.hologramm, { leuchtend: true, hell: 0.7 });
  quader(s, [0.34 * m, 1.14 * m, 0], [0.14 * m, 0.62 * m, 0.18 * m], P.hologramm, { leuchtend: true, hell: 0.7 });
  quader(s, [0, 1.64 * m, 0], [0.28 * m, 0.30 * m, 0.28 * m], P.hologramm, { leuchtend: true });
  const geo = geometrie(s);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false });
  const objekt = new THREE.Group();
  objekt.name = 'figur:hologramm-ersatz';
  objekt.add(new THREE.Mesh(geo, material));
  return {
    art: 'hologramm', objekt, hoehe, animation: 'stehen', ersatz: true,
    setzeAnimation(name) { this.animation = name; },
    aktualisiere() {},
    setzeCharakter() {},
    entsorge() { geo.dispose(); material.dispose(); },
  };
}

/** Federndes Aufploppen: 0 bei t = 0, kurz ueber 1, dann 1. */
function plopp(t) {
  t = klemme01(t);
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

/**
 * @param {object} ctx
 */
export function erzeugeBilder(ctx) {
  const { konfig, zustand, szene } = ctx;
  const f = zustand.fundstuecke;
  const P = konfig.palette;

  let gruppe = null;
  let muniNetz = null, heilNetz = null, markeNetz = null, truheNetz = null, deckelNetz = null;
  let entsorgbar = [];
  /** Vorrat an Lockvogel-Figuren: { figur, halter, frei } */
  let figuren = [];
  /** Geoeffnete Truhen, die bei der Neuverteilung verschwinden (schrumpfen kurz). */
  const reste = [];
  let resteAnzahl = 0;

  const helfer = new THREE.Object3D();
  const figurLage = { tempo: 0, abstand: 0 };
  const deckelMatrix = new THREE.Matrix4();
  const scharnier = new THREE.Matrix4();
  const farbe = new THREE.Color();
  const farbeMuni = new THREE.Color(P.neonGelb);
  const farbeHeil = new THREE.Color(P.neonGruen);
  const farbeHolo = new THREE.Color(P.hologramm);

  function instanzen(geo, material, anzahl, name) {
    const netz = new THREE.InstancedMesh(geo, material, Math.max(1, anzahl));
    netz.name = name;
    netz.count = 0;
    netz.frustumCulled = false;
    netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    netz.castShadow = false;                     // Bewegtes wirft nie (ARCHITEKTUR 4.2)
    netz.receiveShadow = material.isMeshLambertMaterial === true;
    gruppe.add(netz);
    entsorgbar.push(geo);
    return netz;
  }

  function neueFigur() {
    const L = konfig.fundstuecke.lockvogel;
    let figur = null;
    try {
      const bibliothek = ctx.module.figuren;
      if (bibliothek && typeof bibliothek.erzeugeFigur === 'function') {
        figur = bibliothek.erzeugeFigur({ art: 'hologramm', charakter: zustand.charakter, hoehe: L.hoehe });
      }
    } catch (fehler) {
      ctx.melde(fehler, 'fundstuecke.lockvogelFigur');
      figur = null;
    }
    if (!figur || !figur.objekt) figur = baueErsatzfigur(P, L.hoehe);
    const halter = new THREE.Group();
    halter.name = 'fundstuecke:lockvogel';
    halter.visible = false;
    halter.add(figur.objekt);
    gruppe.add(halter);
    return { figur, halter, frei: true };
  }

  /** Legt die Gruppe der Runde an. Aufruf in starte, nach dem Verteilen. */
  function baue() {
    zerlege();
    const F = konfig.fundstuecke;
    const daten = ctx.module.welt && ctx.module.welt.daten;
    const fundPlaetze = daten && Array.isArray(daten.fundPlaetze) ? daten.fundPlaetze.length : 0;
    const maxPakete = Math.max(1, fundPlaetze, F.paket.anzahlMunition + F.paket.anzahlHeilung);
    const maxLockvoegel = Math.max(1, F.lockvogel.gleichzeitig | 0);
    const maxTruhen = Math.max(1, F.truhe.anzahl | 0) * 2 + 2;

    gruppe = new THREE.Group();
    gruppe.name = 'fundstuecke';
    szene.add(gruppe);

    const flach = koerperMaterial();
    const schein = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    });
    entsorgbar.push(flach, schein);

    muniNetz = instanzen(baueMunition(P), flach, maxPakete, 'fundstuecke:munition');
    heilNetz = instanzen(baueHeilung(P), flach, maxPakete, 'fundstuecke:heilung');
    truheNetz = instanzen(baueTruhe(P), flach, maxTruhen, 'fundstuecke:truhe');
    deckelNetz = instanzen(baueDeckel(P), flach, maxTruhen, 'fundstuecke:deckel');
    markeNetz = instanzen(baueMarke(), schein, maxPakete + maxLockvoegel, 'fundstuecke:marken');
    markeNetz.renderOrder = 2;
    for (let i = 0; i < markeNetz.instanceMatrix.count; i++) markeNetz.setColorAt(i, farbeMuni);
    markeNetz.instanceColor.setUsage(THREE.DynamicDrawUsage);

    figuren = [];
    for (let i = 0; i < maxLockvoegel; i++) figuren.push(neueFigur());
    resteAnzahl = 0;
  }

  /** Entfernt alles aus der Szene und gibt Geometrien und Materialien frei. */
  function zerlege() {
    for (const e of figuren) {
      try { e.figur.entsorge(); } catch (fehler) { ctx.melde(fehler, 'fundstuecke.lockvogelFigur'); }
    }
    figuren = [];
    for (const e of entsorgbar) e.dispose();
    entsorgbar = [];
    for (const netz of [muniNetz, heilNetz, markeNetz, truheNetz, deckelNetz]) if (netz) netz.dispose();
    muniNetz = heilNetz = markeNetz = truheNetz = deckelNetz = null;
    if (gruppe) { szene.remove(gruppe); gruppe = null; }
    resteAnzahl = 0;
  }

  /** Holt eine freie Figur fuer einen Lockvogel (oder null). */
  function nimmFigur() {
    for (const e of figuren) {
      if (!e.frei) continue;
      e.frei = false;
      e.halter.visible = false;
      try { e.figur.setzeAnimation('laufen'); } catch (fehler) { ctx.melde(fehler, 'fundstuecke.lockvogelFigur'); }
      return e;
    }
    return null;
  }

  function gibFigur(e) {
    if (!e) return;
    e.frei = true;
    e.halter.visible = false;
  }

  /** Charakter geaendert: die Hologramme tragen dieselben Farben und Teile. */
  function setzeCharakter(charakter) {
    for (const e of figuren) {
      if (typeof e.figur.setzeCharakter === 'function') e.figur.setzeCharakter(charakter);
    }
  }

  /** Eine geoeffnete Truhe verschwindet bei der Neuverteilung: kurz schrumpfen lassen. */
  function merkeRest(truhe) {
    if (!gruppe) return;
    let r = reste[resteAnzahl];
    if (!r) { r = { x: 0, y: 0, z: 0, gier: 0, ab: 0 }; reste[resteAnzahl] = r; }
    if (resteAnzahl < truheNetz.instanceMatrix.count) resteAnzahl++;
    r.x = truhe.pos.x; r.y = truhe.pos.y; r.z = truhe.pos.z; r.gier = truhe.gier || 0; r.ab = zustand.zeit;
  }

  function setzeTruhe(i, x, y, z, gier, groesse, winkel) {
    helfer.position.set(x, y, z);
    helfer.rotation.set(0, gier, 0);
    helfer.scale.setScalar(groesse);
    helfer.updateMatrix();
    truheNetz.setMatrixAt(i, helfer.matrix);
    scharnier.makeRotationX(-winkel);
    scharnier.setPosition(0, 0.47, -0.31);
    deckelMatrix.multiplyMatrices(helfer.matrix, scharnier);
    deckelNetz.setMatrixAt(i, deckelMatrix);
  }

  function setzeMarke(i, x, y, z, drehung, breite, hoehe, ton, hell) {
    helfer.position.set(x, y, z);
    helfer.rotation.set(0, drehung, 0);
    helfer.scale.set(breite, hoehe, breite);
    helfer.updateMatrix();
    markeNetz.setMatrixAt(i, helfer.matrix);
    markeNetz.setColorAt(i, farbe.copy(ton).multiplyScalar(hell));
  }

  /**
   * Einmal je Bild: Pakete, Marken, offene Truhen und Lockvogel-Figuren aus dem Zustand setzen.
   * @param {number} dtEcht
   * @param {number} alpha  Anteil des angefangenen Schritts
   * @param {object[]} lockvoegel  eigene Eintraege des Lockvogel-Teils ({ wesen, eintrag, figur, vorPos, start })
   */
  function bild(dtEcht, alpha, lockvoegel) {
    if (!gruppe) return;
    const F = konfig.fundstuecke;
    const zeit = zustand.zeit;
    let nMuni = 0, nHeil = 0, nMarke = 0;
    const maxMarken = markeNetz.instanceMatrix.count;

    // ---- Pakete und ihre Lichtmarken ----
    for (let i = 0; i < f.pakete.length; i++) {
      const p = f.pakete[i];
      const heil = p.typ === 'heilung';
      const ton = heil ? farbeHeil : farbeMuni;
      let hell, breite, hoehe;
      if (p.aktiv) {
        const netz = heil ? heilNetz : muniNetz;
        const platz = heil ? nHeil : nMuni;
        if (platz < netz.instanceMatrix.count) {
          const wippen = Math.sin(zeit * 2.4 + p.id * 1.7) * 0.07;
          helfer.position.set(p.pos.x, p.pos.y + F.paket.schwebeHoehe + wippen, p.pos.z);
          helfer.rotation.set(0.10, zeit * 1.5 + p.id, heil ? 0.16 : 0.08);
          helfer.scale.setScalar(Math.max(0.001, plopp((zeit - p.seit) / 0.4)) * F.paket.groesse);
          helfer.updateMatrix();
          netz.setMatrixAt(platz, helfer.matrix);
          if (heil) nHeil++; else nMuni++;
        }
        hell = 0.72 + 0.22 * Math.sin(zeit * 3.1 + p.id);
        breite = 1; hoehe = 1;
      } else {
        // Aufgenommen: die Marke bleibt schwach stehen und pulsiert kurz vor der Wiederkehr.
        const rest = p.wiederAb - zeit;
        hell = rest < 3 ? 0.16 + 0.4 * (1 - klemme01(rest / 3)) * (0.5 + 0.5 * Math.sin(zeit * 11)) : 0.12;
        breite = 0.62; hoehe = 0.2;
      }
      if (nMarke < maxMarken) setzeMarke(nMarke++, p.pos.x, p.pos.y + 0.04, p.pos.z, zeit * 0.5 + p.id, breite, hoehe, ton, hell);
    }

    // ---- Offene Truhen ----
    let nTruhe = 0;
    const maxTruhen = truheNetz.instanceMatrix.count;
    for (let i = 0; i < f.truhen.length && nTruhe < maxTruhen; i++) {
      const t = f.truhen[i];
      if (!t.offen) continue;
      const seit = zeit - t.offenSeit;
      const auf = plopp((seit - 0.06) / 0.5) * 1.9;
      setzeTruhe(nTruhe++, t.pos.x, t.pos.y, t.pos.z, t.gier, Math.max(0.001, plopp(seit / 0.28)), Math.max(0, auf));
    }
    for (let i = resteAnzahl - 1; i >= 0; i--) {
      const r = reste[i];
      const k = 1 - klemme01((zeit - r.ab) / 0.35);
      if (k <= 0) {
        reste[i] = reste[resteAnzahl - 1];
        reste[resteAnzahl - 1] = r;
        resteAnzahl--;
        continue;
      }
      if (nTruhe < maxTruhen) setzeTruhe(nTruhe++, r.x, r.y, r.z, r.gier, k, 1.9);
    }

    // ---- Lockvoegel ----
    const dtSpiel = zustand.phase === 'spiel' ? dtEcht * zustand.zeitskala : 0;
    const auge = zustand.spieler.auge;
    for (let i = 0; i < lockvoegel.length; i++) {
      const l = lockvoegel[i];
      if (!l.wesen) continue;
      const a = klemme01(alpha);
      const x = l.vorPos.x + (l.wesen.pos.x - l.vorPos.x) * a;
      const y = l.vorPos.y + (l.wesen.pos.y - l.vorPos.y) * a;
      const z = l.vorPos.z + (l.wesen.pos.z - l.vorPos.z) * a;
      const rest = l.eintrag.bis - zeit;
      if (nMarke < maxMarken) {
        setzeMarke(nMarke++, x, y + 0.05, z, -zeit * 2.2, 0.62, 0.5, farbeHolo, rest < 1.2 ? 0.25 + 0.5 * Math.abs(Math.sin(zeit * 16)) : 0.8);
      }
      const e = l.figur;
      if (!e) continue;
      // Aufbau von unten nach oben, kurz vor dem Ende flackert das Bild.
      const wuchs = klemme01((zeit - l.start) / 0.22);
      e.halter.position.set(x, y, z);
      e.halter.rotation.y = l.wesen.gier;
      e.halter.scale.set(0.6 + 0.4 * wuchs, Math.max(0.02, wuchs), 0.6 + 0.4 * wuchs);
      e.halter.visible = !l.tot && (rest > 1.2 || Math.sin(zeit * 38) > -0.35);
      // Der Abstand zur Kamera schaltet bei der Skelettfigur die Sparfassung (wie bei den Gegnern).
      figurLage.tempo = konfig.fundstuecke.lockvogel.tempo;
      figurLage.abstand = Math.hypot(x - auge.x, y + 1 - auge.y, z - auge.z);
      e.figur.aktualisiere(dtSpiel, figurLage);
    }

    muniNetz.count = nMuni;
    heilNetz.count = nHeil;
    markeNetz.count = nMarke;
    truheNetz.count = nTruhe;
    deckelNetz.count = nTruhe;
    muniNetz.instanceMatrix.needsUpdate = true;
    heilNetz.instanceMatrix.needsUpdate = true;
    markeNetz.instanceMatrix.needsUpdate = true;
    markeNetz.instanceColor.needsUpdate = true;
    truheNetz.instanceMatrix.needsUpdate = true;
    deckelNetz.instanceMatrix.needsUpdate = true;
  }

  return {
    baue, zerlege, bild, nimmFigur, gibFigur, setzeCharakter, merkeRest,
    /** Gruppe der Runde (null ausserhalb einer Runde). Fuer Tests. */
    get gruppe() { return gruppe; },
  };
}
