// Geometrie-Baukasten für die Welt (übertragen aus der Grafikprobe) (Grundlage: Entwurf C, "Nah am Stilblatt").
// Alle eigenen Teile (Mauern, Kisten, Tor, Laternen, Hochhäuser) werden hier als Flächen in einen
// Sammler geschrieben. Ein Sammler ergibt am Ende EIN Netz, also einen Zeichenaufruf je Material.
// Jede Ecke trägt Position, Normale, Texturkoordinate und eine Eckfarbe. Über die Eckfarbe laufen
// gemalte Verläufe (dunkler Sockel, helle Kanten), die das Bild flächig und trotzdem plastisch machen.

import * as THREE from 'three';
import { unterteile, backe } from './einbrennen.js';

// Fester Zufall, damit jedes Laden dasselbe Bild ergibt.
export function zufall(saat) {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _farbe = new THREE.Color();
// Farbe aus sRGB-Hexwert als lineare Dreiergruppe (so erwartet three die Eckfarben).
export function F(hex, faktor = 1) {
  _farbe.setHex(hex);
  return [_farbe.r * faktor, _farbe.g * faktor, _farbe.b * faktor];
}
export const WEISS = [1, 1, 1];
const mal = (f, k) => [f[0] * k, f[1] * k, f[2] * k];
const misch = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export { mal, misch };

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _eul = new THREE.Euler();

export class Bau {
  constructor(name = 'bau') {
    this.name = name;
    this.p = []; this.n = []; this.u = []; this.c = []; this.i = [];
    this.matrix = new THREE.Matrix4();
    this.stapel = [];
  }

  get ecken() { return this.p.length / 3; }
  get dreiecke() { return this.i.length / 3; }

  // Legt den Ort für alles Folgende fest (Verschiebung und Drehung um die Hochachse).
  ort(x = 0, y = 0, z = 0, drehY = 0) {
    this.matrix.makeRotationY(drehY).setPosition(x, y, z);
    return this;
  }
  merke() { this.stapel.push(this.matrix.clone()); return this; }
  zurueck() { this.matrix.copy(this.stapel.pop()); return this; }

  _ecke(p, n, uv, farbe, M, NM) {
    _v.set(p[0], p[1], p[2]).applyMatrix4(M);
    this.p.push(_v.x, _v.y, _v.z);
    _n.set(n[0], n[1], n[2]).applyMatrix3(NM).normalize();
    this.n.push(_n.x, _n.y, _n.z);
    this.u.push(uv[0], uv[1]);
    this.c.push(farbe[0], farbe[1], farbe[2]);
    return this.p.length / 3 - 1;
  }

  // Viereck aus vier Punkten (reihum). aussen: Richtung, in die die Fläche schauen soll.
  // uv: vier Paare oder null (dann Weltprojektion mit o.massstab). farbe: eine Farbe oder vier.
  viereck(a, b, c, d, o = {}) {
    let pk = [a, b, c, d];
    let uv = o.uv || null;
    let fa = o.farbe || WEISS;
    let farben = Array.isArray(fa[0]) ? fa : [fa, fa, fa, fa];
    _e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _e2.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    _n.crossVectors(_e1, _e2);
    if (_n.lengthSq() < 1e-12) { // a, b, d auf einer Linie: zweite Diagonale nehmen
      _e1.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
      _e2.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      _n.crossVectors(_e1, _e2);
    }
    _n.normalize();
    if (o.aussen && (_n.x * o.aussen[0] + _n.y * o.aussen[1] + _n.z * o.aussen[2]) < 0) {
      pk = [a, d, c, b];
      if (uv) uv = [uv[0], uv[3], uv[2], uv[1]];
      farben = [farben[0], farben[3], farben[2], farben[1]];
      _n.negate();
    }
    const nl = o.normal || [_n.x, _n.y, _n.z];
    _m.copy(this.matrix);
    _nm.getNormalMatrix(_m);
    const M = _m.clone(), NM = _nm.clone();
    const idx = [];
    for (let k = 0; k < 4; k++) {
      let t = uv ? uv[k] : null;
      if (!t) t = this._weltUv(pk[k], nl, M, NM, o.massstab || 1, o.versatz);
      idx.push(this._ecke(pk[k], Array.isArray(nl[0]) ? nl[k] : nl, t, farben[k], M, NM));
    }
    this.i.push(idx[0], idx[1], idx[2], idx[0], idx[2], idx[3]);
    return this;
  }

  dreieck(a, b, c, o = {}) {
    let pk = [a, b, c];
    const fa = o.farbe || WEISS;
    _e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _n.crossVectors(_e1, _e2).normalize();
    if (o.aussen && (_n.x * o.aussen[0] + _n.y * o.aussen[1] + _n.z * o.aussen[2]) < 0) { pk = [a, c, b]; _n.negate(); }
    const nl = [_n.x, _n.y, _n.z];
    const M = this.matrix.clone(), NM = new THREE.Matrix3().getNormalMatrix(M);
    const idx = pk.map((p, k) => this._ecke(p, nl, o.uv ? o.uv[k] : this._weltUv(p, nl, M, NM, o.massstab || 1), fa, M, NM));
    this.i.push(idx[0], idx[1], idx[2]);
    return this;
  }

  // Texturkoordinate aus der Lage in der Welt: Böden nach x und z, Wände nach Länge und Höhe.
  _weltUv(p, nl, M, NM, massstab, versatz) {
    _v.set(p[0], p[1], p[2]).applyMatrix4(M);
    _e1.set(nl[0], nl[1], nl[2]).applyMatrix3(NM).normalize();
    const ax = Math.abs(_e1.x), ay = Math.abs(_e1.y), az = Math.abs(_e1.z);
    let u, v;
    if (ay > 0.7) { u = _v.x; v = -_v.z; }
    else if (ax > az) { u = -_v.z * Math.sign(_e1.x); v = _v.y; }
    else { u = _v.x * Math.sign(_e1.z); v = _v.y; }
    const vs = versatz || [0, 0];
    return [u * massstab + vs[0], v * massstab + vs[1]];
  }

  // Quader mit abgeschrägten Kanten.
  //  g: [Breite x, Höhe y, Tiefe z], m: Mitte oder fuss: Mitte der Unterseite, dreh: Drehung um die Hochachse,
  //  kippX, kippZ: Neigung, fase: Breite der Schräge, farbe: Grundfarbe, unten: Faktor der Farbe am Fuß (Verlauf),
  //  faseHell: Faktor der Farbe auf den Schrägen (helle Kanten), deckel: Farbe der Oberseite,
  //  uv: { feld: [u0, v0, u1, v1] } oder { feld: { seite, oben } } oder { massstab } für Weltprojektion,
  //  ohne: Liste aus 'unten', 'oben', 'xp', 'xn', 'zp', 'zn' (Flächen, die entfallen).
  quader(o) {
    const [w, h, d] = o.g;
    const H = [w / 2, h / 2, d / 2];
    const f = Math.min(o.fase || 0, H[0] * 0.98, H[1] * 0.98, H[2] * 0.98);
    const mitte = o.m || [o.fuss[0], o.fuss[1] + H[1], o.fuss[2]];
    _eul.set(o.kippX || 0, o.dreh || 0, o.kippZ || 0, 'YXZ');
    _l.makeRotationFromEuler(_eul).setPosition(mitte[0], mitte[1], mitte[2]);
    this.merke();
    this.matrix.multiply(_l);
    const grund = o.farbe || WEISS;
    const unten = o.unten === undefined ? 1 : o.unten;
    const faseHell = o.faseHell === undefined ? 1.25 : o.faseHell;
    const ohne = o.ohne || [];
    const uvo = o.uv || {};
    const feld = uvo.feld || null;
    const namen = [['xn', 'xp'], ['unten', 'oben'], ['zn', 'zp']];
    const farbeBei = (p, faktor, achse, vz) => {
      const t = (p[1] + H[1]) / (2 * H[1]);
      let fb = mal(grund, (unten + (1 - unten) * t) * faktor);
      if (achse === 1 && vz > 0 && o.deckel) fb = mal(o.deckel, faktor);
      if (achse === 1 && vz < 0) fb = mal(fb, 0.6);
      return fb;
    };
    const uvBei = (p, achse, vz) => {
      if (!feld) return null;
      let r = feld;
      if (!Array.isArray(feld)) r = achse === 1 ? (feld.oben || feld.seite) : feld.seite;
      let s, t;
      if (achse === 0) { s = (-vz * p[2] / H[2] + 1) / 2; t = (p[1] / H[1] + 1) / 2; }
      else if (achse === 2) { s = (vz * p[0] / H[0] + 1) / 2; t = (p[1] / H[1] + 1) / 2; }
      else { s = (p[0] / H[0] + 1) / 2; t = (-p[2] / H[2] + 1) / 2; }
      return [r[0] + (r[2] - r[0]) * s, r[1] + (r[3] - r[1]) * t];
    };
    const flaeche = (pk, aussen, faktor, achse, vz) => {
      const uv = feld ? pk.map((p) => uvBei(p, achse, vz)) : null;
      const farbe = pk.map((p) => farbeBei(p, faktor, achse, vz));
      if (pk.length === 4) this.viereck(pk[0], pk[1], pk[2], pk[3], { aussen, uv, farbe, massstab: uvo.massstab || 1, versatz: uvo.versatz });
      else this.dreieck(pk[0], pk[1], pk[2], { aussen, uv, farbe: farbe[0], massstab: uvo.massstab || 1 });
    };
    // sechs Hauptflächen
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      for (const s of [-1, 1]) {
        if (ohne.includes(namen[a][s < 0 ? 0 : 1])) continue;
        const pk = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sb, sc]) => {
          const p = [0, 0, 0]; p[a] = s * H[a]; p[b] = sb * (H[b] - f); p[c] = sc * (H[c] - f); return p;
        });
        const aussen = [0, 0, 0]; aussen[a] = s;
        flaeche(pk, aussen, 1, a, s);
      }
    }
    if (f > 0) {
      // zwölf Schrägen entlang der Kanten
      for (let c = 0; c < 3; c++) {
        const a = (c + 1) % 3, b = (c + 2) % 3;
        for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
          if (ohne.includes(namen[a][sa < 0 ? 0 : 1]) || ohne.includes(namen[b][sb < 0 ? 0 : 1])) continue;
          const mk = (aa, bb, cc) => { const p = [0, 0, 0]; p[a] = aa; p[b] = bb; p[c] = cc; return p; };
          const pk = [
            mk(sa * H[a], sb * (H[b] - f), -(H[c] - f)), mk(sa * H[a], sb * (H[b] - f), H[c] - f),
            mk(sa * (H[a] - f), sb * H[b], H[c] - f), mk(sa * (H[a] - f), sb * H[b], -(H[c] - f)),
          ];
          const aussen = [0, 0, 0]; aussen[a] = sa; aussen[b] = sb;
          // Texturlage von einer senkrechten Nachbarfläche nehmen
          const achse = a !== 1 ? a : b, vz = a !== 1 ? sa : sb;
          const unterkante = (a === 1 && sa < 0) || (b === 1 && sb < 0);
          flaeche(pk, aussen, unterkante ? 0.8 : faseHell, achse, vz);
        }
      }
      // acht Ecken
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        if (ohne.includes(namen[0][sx < 0 ? 0 : 1]) || ohne.includes(namen[1][sy < 0 ? 0 : 1]) || ohne.includes(namen[2][sz < 0 ? 0 : 1])) continue;
        const pk = [
          [sx * H[0], sy * (H[1] - f), sz * (H[2] - f)],
          [sx * (H[0] - f), sy * H[1], sz * (H[2] - f)],
          [sx * (H[0] - f), sy * (H[1] - f), sz * H[2]],
        ];
        flaeche(pk, [sx, sy, sz], sy < 0 ? 0.8 : faseHell, 0, sx);
      }
    }
    this.zurueck();
    return this;
  }

  // Übernimmt eine fertige three-Geometrie (Zylinder, Extrusion, Kugel). o.matrix: Lage,
  // o.farbe: Farbe oder Funktion (Punkt vor der Lage, Normale) -> Farbe, o.feld: Texturfeld, in das die
  // vorhandenen Koordinaten gelegt werden, o.massstab: Weltprojektion statt eigener Koordinaten.
  geometrie(geo, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    const M = this.matrix.clone();
    if (o.matrix) M.multiply(o.matrix);
    const NM = new THREE.Matrix3().getNormalMatrix(M);
    const start = this.p.length / 3;
    const farbe = o.farbe || WEISS;
    const feld = o.feld || [0, 0, 1, 1];
    for (let k = 0; k < pos.count; k++) {
      const p = [pos.getX(k), pos.getY(k), pos.getZ(k)];
      const n = nor ? [nor.getX(k), nor.getY(k), nor.getZ(k)] : [0, 1, 0];
      let t;
      if (o.uvVon) t = o.uvVon(p, n, k);
      else if (o.massstab) t = this._weltUv(p, n, M, NM, o.massstab);
      else if (uv) t = [feld[0] + (feld[2] - feld[0]) * uv.getX(k), feld[1] + (feld[3] - feld[1]) * uv.getY(k)];
      else t = [feld[0], feld[1]];
      const fb = typeof farbe === 'function' ? farbe(p, n) : farbe;
      this._ecke(p, n, t, fb, M, NM);
    }
    for (let k = 0; k < pos.count; k++) this.i.push(start + k);
    if (g !== geo) g.dispose();
    return this;
  }

  // Rohr entlang einer Punktfolge mit veränderlichem Radius (Stamm, Äste, Kabel, Leitungen).
  //  punkte: Liste von [x, y, z], radius: Zahl oder Funktion (t von 0 bis 1) -> Radius,
  //  teile: Abschnitte entlang, seiten: Ecken im Querschnitt, farbe: Farbe oder Funktion (t, Winkel) -> Farbe
  rohr(punkte, o = {}) {
    const kurve = new THREE.CatmullRomCurve3(punkte.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
    const teile = o.teile || 12, seiten = o.seiten || 6;
    const rahmen = kurve.computeFrenetFrames(teile, false);
    const M = this.matrix.clone(), NM = new THREE.Matrix3().getNormalMatrix(M);
    const start = this.p.length / 3;
    const laenge = kurve.getLength();
    for (let s = 0; s <= teile; s++) {
      const t = s / teile;
      const r = typeof o.radius === 'function' ? o.radius(t) : (o.radius || 0.05);
      const ort = kurve.getPointAt(t);
      const N = rahmen.normals[s], B = rahmen.binormals[s];
      for (let k = 0; k <= seiten; k++) {
        const w = (k / seiten) * Math.PI * 2;
        const cx = Math.cos(w), cy = Math.sin(w);
        const n = [N.x * cx + B.x * cy, N.y * cx + B.y * cy, N.z * cx + B.z * cy];
        const p = [ort.x + n[0] * r, ort.y + n[1] * r, ort.z + n[2] * r];
        const fb = typeof o.farbe === 'function' ? o.farbe(t, w) : (o.farbe || WEISS);
        this._ecke(p, n, [(k / seiten) * (o.uvRund || 1), t * laenge * (o.massstab || 1)], fb, M, NM);
      }
    }
    const reihe = seiten + 1;
    for (let s = 0; s < teile; s++) for (let k = 0; k < seiten; k++) {
      const a = start + s * reihe + k, b = a + 1, c = a + reihe, d = c + 1;
      this.i.push(a, b, c, b, d, c);
    }
    return this;
  }

  // Fertiges Netz. Der Sammler kann danach verworfen werden.
  // o.licht: { lichter, verdecker, raster, kante, nah } brennt das Neonlicht in das Eckenattribut aLicht ein.
  // Vorher werden lange Kanten in der Nähe der Leuchten geteilt (kante in Metern, 0 = nicht teilen).
  netz(material, o = {}) {
    const g = new THREE.BufferGeometry();
    let licht = null;
    if (o.licht) {
      if (o.licht.kante > 0) unterteile(this, o.licht.kante, o.licht.nah || null);
      licht = backe(this.p, this.n, o.licht.lichter, o.licht.verdecker || [], o.licht.raster || null);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (licht) g.setAttribute('aLicht', new THREE.BufferAttribute(licht, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const netz = new THREE.Mesh(g, material);
    netz.name = this.name;
    netz.castShadow = o.schatten !== false;
    netz.receiveShadow = o.empfang !== false;
    netz.matrixAutoUpdate = false;
    return netz;
  }
}

// Matrix aus Ort, Drehung (Euler YXZ) und Maßstab, für Bau.geometrie.
export function lage(x, y, z, dreh = [0, 0, 0], massstab = [1, 1, 1]) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(dreh[0], dreh[1], dreh[2], 'YXZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(massstab[0], massstab[1], massstab[2]));
  return m;
}
