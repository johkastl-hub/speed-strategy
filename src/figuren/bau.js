// Baukasten fuer Figuren: kantige Koerper aus verjuengten Quadern mit Eckfarben, zu wenigen Netzen zusammengefasst.
// Ohne DOM, ohne Texturen. Laeuft auch kopflos.

import * as THREE from 'three';

const FARBE_MUSTER = /^#[0-9a-fA-F]{6}$/;

/** Liefert wert, wenn es eine Farbe der Form "#rrggbb" ist, sonst ersatz. */
export function sichereFarbe(wert, ersatz) {
  return typeof wert === 'string' && FARBE_MUSTER.test(wert) ? wert : ersatz;
}

/** Mischt zwei Farben "#rrggbb" (t = 0 ergibt a, t = 1 ergibt b). */
export function mischeFarbe(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

// Ecken eines Quaders: 0 bis 3 unten, 4 bis 7 oben.
const VORZEICHEN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
// Flaechen als Vierecke, von aussen gesehen gegen den Uhrzeigersinn.
const FLAECHEN = [[4, 7, 6, 5], [0, 1, 2, 3], [0, 4, 5, 1], [3, 2, 6, 7], [1, 5, 6, 2], [0, 3, 7, 4]];

const _farbe = new THREE.Color();
const _ecken = [];
for (let i = 0; i < 8; i++) _ecken.push(new THREE.Vector3());
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _n = new THREE.Vector3();
const _lokal = new THREE.Matrix4(), _gesamt = new THREE.Matrix4(), _euler = new THREE.Euler();

/**
 * Sammelt verjuengte Quader zu EINER Geometrie mit Eckfarben (ein Netz, ein Zeichenaufruf).
 * Die Flaechen sind kantig (eigene Normale je Flaeche), die Unterkanten etwas dunkler: das ergibt die gemalte Optik.
 */
export class Former {
  constructor() {
    this.orte = [];
    this.normalen = [];
    this.farben = [];
    this.stapel = [new THREE.Matrix4()];
    /** Helligkeit der unteren Ecken eines Quaders (gemalter Verlauf). */
    this.schatten = 0.8;
  }

  /** Alles, was fn baut, liegt im verschobenen und gedrehten Rahmen (Drehung in rad, Reihenfolge XYZ). */
  in(x, y, z, rx, ry, rz, fn) {
    _euler.set(rx, ry, rz, 'XYZ');
    const m = new THREE.Matrix4().makeRotationFromEuler(_euler).setPosition(x, y, z);
    this.stapel.push(new THREE.Matrix4().multiplyMatrices(this.stapel[this.stapel.length - 1], m));
    fn();
    this.stapel.pop();
    return this;
  }

  /**
   * Fuegt einen Quader hinzu. b, h, t = Breite (x), Hoehe (y), Tiefe (z). x, y, z = Mitte.
   * o.oben / o.unten: Verjuengung der oberen und unteren Flaeche, Zahl oder [x, z].
   * o.vx / o.vz: Versatz der oberen Flaeche (Scherung). o.rx, o.ry, o.rz: Drehung um die Mitte.
   * o.schatten: Helligkeit der unteren Ecken (Standard this.schatten).
   */
  quader(farbe, b, h, t, x, y, z, o) {
    const opt = o || {};
    const oben = opt.oben === undefined ? 1 : opt.oben, unten = opt.unten === undefined ? 1 : opt.unten;
    const ox = typeof oben === 'number' ? oben : oben[0], oz = typeof oben === 'number' ? oben : oben[1];
    const ux = typeof unten === 'number' ? unten : unten[0], uz = typeof unten === 'number' ? unten : unten[1];
    const vx = opt.vx || 0, vz = opt.vz || 0;
    for (let i = 0; i < 4; i++) {
      const sx = VORZEICHEN[i][0], sz = VORZEICHEN[i][1];
      _ecken[i].set(sx * b / 2 * ux, -h / 2, sz * t / 2 * uz);
      _ecken[i + 4].set(sx * b / 2 * ox + vx, h / 2, sz * t / 2 * oz + vz);
    }
    _euler.set(opt.rx || 0, opt.ry || 0, opt.rz || 0, 'XYZ');
    _lokal.makeRotationFromEuler(_euler).setPosition(x, y, z);
    _gesamt.multiplyMatrices(this.stapel[this.stapel.length - 1], _lokal);
    for (let i = 0; i < 8; i++) _ecken[i].applyMatrix4(_gesamt);

    _farbe.set(farbe);
    const dunkel = opt.schatten === undefined ? this.schatten : opt.schatten;
    for (const f of FLAECHEN) {
      this._dreieck(f[0], f[1], f[2], dunkel);
      this._dreieck(f[0], f[2], f[3], dunkel);
    }
    return this;
  }

  _dreieck(a, b, c, dunkel) {
    const pa = _ecken[a], pb = _ecken[b], pc = _ecken[c];
    _ab.subVectors(pb, pa); _ac.subVectors(pc, pa); _n.crossVectors(_ab, _ac);
    const l = _n.length();
    if (l < 1e-10) return;   // entartet (zur Kante verjuengt)
    _n.multiplyScalar(1 / l);
    for (const i of [a, b, c]) {
      const p = _ecken[i];
      this.orte.push(p.x, p.y, p.z);
      this.normalen.push(_n.x, _n.y, _n.z);
      const hell = i < 4 ? dunkel : 1;
      this.farben.push(_farbe.r * hell, _farbe.g * hell, _farbe.b * hell);
    }
  }

  get leer() { return this.orte.length === 0; }

  /** Baut die Geometrie (oder null, wenn nichts gesammelt wurde). */
  baue() {
    if (this.leer) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.orte, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normalen, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.farben, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------------------------------------------
// Geteilte Materialien (alle Figuren einer Art teilen sie) mit Zaehler fuer die Entsorgung.
// ------------------------------------------------------------------------------------------------

const MATERIAL_BAU = {
  /** beleuchtete Flaechen, Farbe aus den Eckfarben */
  fest: () => new THREE.MeshLambertMaterial({ vertexColors: true }),
  /** leuchtende Teile (Visier, Lichter): unbeleuchtet */
  leucht: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  /** kurzer heller Blitz bei einem Treffer */
  blitz: () => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.6 }),
};
const materialien = new Map();   // name -> { material, zahl }

/** Holt ein geteiltes Material (zaehlt die Nutzer). bau: Funktion fuer Materialien ausserhalb der Grundausstattung. */
export function nimmMaterial(name, bau) {
  let e = materialien.get(name);
  if (!e) {
    e = { material: (bau || MATERIAL_BAU[name])(), zahl: 0 };
    e.material.name = 'figur:' + name;
    materialien.set(name, e);
  }
  e.zahl++;
  return e.material;
}

/** Gibt ein geteiltes Material zurueck. Der letzte Nutzer entsorgt es. */
export function gibMaterial(name) {
  const e = materialien.get(name);
  if (!e) return;
  e.zahl--;
  if (e.zahl <= 0) { e.material.dispose(); materialien.delete(name); }
}

// ------------------------------------------------------------------------------------------------
// Geteilte Geometrien: Gegner einer Rolle sehen gleich aus und teilen sich ihre Netzdaten.
// ------------------------------------------------------------------------------------------------

const baute = new Map();   // schluessel -> { teile, zahl }

/** Holt die Bauteile zu einem Schluessel. bau() liefert beim ersten Mal { name: BufferGeometry|Wert }. */
export function nimmBauteile(schluessel, bau) {
  let e = baute.get(schluessel);
  if (!e) { e = { teile: bau(), zahl: 0 }; baute.set(schluessel, e); }
  e.zahl++;
  return e.teile;
}

/** Gibt Bauteile zurueck. Der letzte Nutzer entsorgt die Geometrien. */
export function gibBauteile(schluessel) {
  const e = baute.get(schluessel);
  if (!e) return;
  e.zahl--;
  if (e.zahl <= 0) { entsorgeTeile(e.teile); baute.delete(schluessel); }
}

/** Entsorgt alle Geometrien einer Teile-Tabelle. */
export function entsorgeTeile(teile) {
  for (const name of Object.keys(teile)) {
    const g = teile[name];
    if (g && g.isBufferGeometry) g.dispose();
  }
}

/** Zahl der gerade geteilten Materialien und Bauteile (fuer Tests: nach dem Entsorgen aller Figuren 0). */
export function geteiltesZaehlen() {
  return { materialien: materialien.size, bauteile: baute.size };
}
