// Netzbauer: sammelt viele farbige Quader und Vierecke in EINER Geometrie (ein Zeichenaufruf je Material).
// Farben liegen je Ecke (vertexColors), dazu eine leichte gemalte Schattierung je Flaeche.
// Reine Rechnung mit three, ohne DOM. Laeuft auch in Node.

import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Color();
const _c2 = new THREE.Color();

// Flaechen eines Quaders: Normale und vier Ecken (Vorzeichen), von aussen gesehen gegen den Uhrzeigersinn.
const FLAECHEN = [
  { name: '+x', n: [1, 0, 0], e: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { name: '-x', n: [-1, 0, 0], e: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  { name: '+y', n: [0, 1, 0], e: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },
  { name: '-y', n: [0, -1, 0], e: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  { name: '+z', n: [0, 0, 1], e: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { name: '-z', n: [0, 0, -1], e: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
];

/** Helligkeit je Flaeche fuer die gemalte Optik (oben hell, unten dunkel, Seiten leicht verschieden). */
const TON = { '+x': 0.84, '-x': 0.9, '+y': 1.14, '-y': 0.5, '+z': 1.0, '-z': 0.78 };

/**
 * Erzeugt einen Netzbauer.
 * @param {{ normalen?: boolean, schattierung?: boolean, tonUnten?: number, uv?: boolean, ziel?: object, ton?: Function }} [optionen]
 *   normalen: Normalen mitschreiben (fuer beleuchtete Materialien)
 *   schattierung: Flaechen verschieden hell einfaerben und Seiten nach unten abdunkeln
 *   tonUnten: Helligkeit der Unterseiten (beleuchtete Netze brauchen mehr, weil von unten kaum Licht kommt)
 *   uv: Texturkoordinaten mitschreiben. Sie liegen in METERN in der Welt (Boeden nach x und z, Waende nach Laenge
 *       und Hoehe), die Kachelgroesse stellt die Textur selbst ueber repeat ein. So wird keine Kachel gestreckt.
 *   ziel: fremder Sammler mit den Listen p, n, u, c, i (Bau aus koerper.js). Dann schreibt der Netzbauer dort hinein,
 *       und beide Werkzeuge fuellen dasselbe Netz. Mit ziel gibt es immer Normalen und Texturkoordinaten.
 *   uvMass: Faktor auf die Texturkoordinaten (1 = Meter)
 *   ton: Funktion (THREE.Color), die jede Grundfarbe vor der Schattierung umrechnet (Abstimmung auf eine Textur)
 */
export function erzeugeNetzbauer(optionen = {}) {
  const mitNormalen = optionen.normalen !== false;
  const mitSchattierung = optionen.schattierung !== false;
  const tonUnten = optionen.tonUnten === undefined ? TON['-y'] : optionen.tonUnten;
  const ziel = optionen.ziel || null;
  const mitUv = !!(optionen.uv || ziel);
  const ton = optionen.ton || null;
  const um = optionen.uvMass || 1;
  const pos = ziel ? ziel.p : [], nor = ziel ? ziel.n : [], col = ziel ? ziel.c : [], uvs = ziel ? ziel.u : [];
  const eigenerIndex = [];
  const index = () => (ziel ? ziel.i : eigenerIndex);
  const zahl = () => pos.length / 3;

  function ecke(x, y, z, nx, ny, nz, r, g, b) {
    pos.push(x, y, z);
    if (mitNormalen || ziel) nor.push(nx, ny, nz);
    if (mitUv) {
      // Weltprojektion in Metern: Boeden nach x und z, Waende nach ihrer Laenge und der Hoehe.
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ay > 0.7) uvs.push(x * um, -z * um);
      else if (ax > az) uvs.push(-z * Math.sign(nx) * um, y * um);
      else uvs.push(x * Math.sign(nz) * um, y * um);
    }
    col.push(r, g, b);
    return zahl() - 1;
  }
  /** Setzt _c (oder die uebergebene Farbe) auf die Grundfarbe, wie sie ins Netz kommt. */
  function grund(farbe, aus = _c) { aus.set(farbe); if (ton) ton(aus); return aus; }

  /**
   * Quader um mitte mit den Kantenlaengen groesse.
   * @param {number} mx @param {number} my @param {number} mz   Mitte
   * @param {number} gx @param {number} gy @param {number} gz   Kantenlaengen
   * @param {string} farbe "#rrggbb"
   * @param {{ rx?: number, ry?: number, rz?: number, oben?: string, unten?: boolean, verlauf?: number,
   *           hell?: number, ohne?: string[], flach?: boolean }} [o]
   *   rx, ry, rz: Drehung in rad. oben: eigene Farbe der Deckflaeche. unten: Bodenflaeche mitzeichnen (Standard nein).
   *   verlauf: Helligkeit der unteren Ecken der Seiten (Standard 0.74). hell: Faktor auf alle Farben.
   *   ohne: Flaechen weglassen ('+x', '-x', '+y', '-y', '+z', '-z'). flach: keine Schattierung.
   */
  function quader(mx, my, mz, gx, gy, gz, farbe, o = {}) {
    const gedreht = !!(o.rx || o.ry || o.rz);
    if (gedreht) {
      _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
      _q.setFromEuler(_e);
      _p.set(mx, my, mz);
      _m.compose(_p, _q, _s);
    }
    const hx = gx / 2, hy = gy / 2, hz = gz / 2;
    const hell = o.hell === undefined ? 1 : o.hell;
    const verlauf = o.verlauf === undefined ? 0.74 : o.verlauf;
    const schattiert = mitSchattierung && !o.flach;
    grund(farbe);
    for (let f = 0; f < 6; f++) {
      const fl = FLAECHEN[f];
      if (fl.name === '-y' && !o.unten) continue;
      if (o.ohne && o.ohne.indexOf(fl.name) >= 0) continue;
      let r = _c.r, g = _c.g, b = _c.b;
      if (fl.name === '+y' && o.oben) { grund(o.oben, _c2); r = _c2.r; g = _c2.g; b = _c2.b; }
      const ton = (schattiert ? (fl.name === '-y' ? tonUnten : TON[fl.name]) : 1) * hell;
      _n.set(fl.n[0], fl.n[1], fl.n[2]);
      if (gedreht) _n.applyQuaternion(_q);
      const erste = zahl();
      for (let i = 0; i < 4; i++) {
        const e = fl.e[i];
        _v.set(e[0] * hx, e[1] * hy, e[2] * hz);
        if (gedreht) _v.applyMatrix4(_m); else { _v.x += mx; _v.y += my; _v.z += mz; }
        const seite = fl.n[1] === 0;
        const t = ton * (schattiert && seite && e[1] < 0 ? verlauf : 1);
        ecke(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, r * t, g * t, b * t);
      }
      index().push(erste, erste + 1, erste + 2, erste, erste + 2, erste + 3);
    }
  }

  /** Quader aus zwei Ecken (min und max). */
  function kasten(x0, y0, z0, x1, y1, z1, farbe, o) {
    quader((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, farbe, o);
  }

  /**
   * Freies Viereck aus vier Punkten (gegen den Uhrzeigersinn von vorn). farben: eine Farbe oder vier.
   * @param {number[]} a @param {number[]} b @param {number[]} c @param {number[]} d   je [x, y, z]
   * @param {string|string[]} farben
   * @param {number|number[]} [hell] Faktor auf die Farbe, einer oder je Ecke
   */
  function viereck(a, b, c, d, farben, hell = 1) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    _n.crossVectors(_a, _b).normalize();
    const punkte = [a, b, c, d];
    const erste = zahl();
    for (let i = 0; i < 4; i++) {
      grund(Array.isArray(farben) ? farben[i] : farben);
      const t = Array.isArray(hell) ? hell[i] : hell;
      ecke(punkte[i][0], punkte[i][1], punkte[i][2], _n.x, _n.y, _n.z, _c.r * t, _c.g * t, _c.b * t);
    }
    index().push(erste, erste + 1, erste + 2, erste, erste + 2, erste + 3);
  }

  /** Dreieck aus drei Punkten. */
  function dreieck(a, b, c, farben, hell = 1) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _n.crossVectors(_a, _b).normalize();
    const punkte = [a, b, c];
    const erste = zahl();
    for (let i = 0; i < 3; i++) {
      grund(Array.isArray(farben) ? farben[i] : farben);
      const t = Array.isArray(hell) ? hell[i] : hell;
      ecke(punkte[i][0], punkte[i][1], punkte[i][2], _n.x, _n.y, _n.z, _c.r * t, _c.g * t, _c.b * t);
    }
    index().push(erste, erste + 1, erste + 2);
  }

  /**
   * Flacher Balken am Boden zwischen zwei Punkten in XZ (fuer Linien, Pfeile, Winkel).
   * @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
   * @param {number} y Unterkante  @param {number} breite  @param {number} hoehe
   */
  function balken(x0, z0, x1, z1, y, breite, hoehe, farbe, o = {}) {
    const dx = x1 - x0, dz = z1 - z0;
    const laenge = Math.hypot(dx, dz);
    if (laenge < 1e-6) return;
    quader((x0 + x1) / 2, y + hoehe / 2, (z0 + z1) / 2, laenge, hoehe, breite, farbe,
      Object.assign({}, o, { ry: Math.atan2(-dz, dx) }));
  }

  /** Fertige Geometrie. Leer: null. */
  function baue() {
    const ecken = zahl(), idx = index();
    if (ecken === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (mitNormalen) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (mitUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(ecken > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }

  return {
    leer: false,
    quader, kasten, viereck, dreieck, balken, baue,
    get ecken() { return zahl(); },
    get dreiecke() { return index().length / 3; },
  };
}

/** Netzbauer, der nichts tut (kopflos: keine Bilder noetig). Gleiche Funktionen wie der echte. */
export function erzeugeLeerenNetzbauer() {
  const nichts = () => {};
  return { leer: true, quader: nichts, kasten: nichts, viereck: nichts, dreieck: nichts, balken: nichts, baue: () => null, ecken: 0, dreiecke: 0 };
}
