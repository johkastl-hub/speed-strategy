// Formenbauer fuer das Waffenmodell: Koerper mit Fasen, Profilplatten und Rohre, alles in EINER Geometrie.
// Ohne DOM, ohne Texturen: laeuft auch kopflos in Node.
//
// Jede Form bringt Ort, Normale, Eckfarbe und Texturkoordinate mit. Das Licht rechnet zur Laufzeit das Material
// (MeshLambertMaterial nach dem Rezept des Lagers), die Eckfarbe ist die reine Grundfarbe. Die Texturkoordinaten
// zeigen in ein kleines Sammelbild aus Graustufen (malerei.js): Flaechen bekommen dort gemalte Schattierung,
// Fugen und Rillen, die Fasen einen hellen Kantenton. Ohne Sammelbild (Node) bleibt die Form mit Farben und Fasen.
//
// Fasen: Die Kanten eines Quaders werden um die Fasenbreite abgeschraegt. Die Normalen laufen ueber die Fase von
// einer Flaeche zur naechsten, so wirkt die Kante im Licht gerundet statt wie mit dem Messer geschnitten.

import * as THREE from 'three';
import { kachelFeld } from './malerei.js';

/**
 * Erzeugt einen Bauer. Formen sammeln, dann fertig() liefert die Geometrie.
 * Farben sind Zeichenketten "#rrggbb".
 * @param {{ fase?: number }} [einstellung] fase: uebliche Fasenbreite in Metern (Vorgabe 3 mm)
 */
export function erzeugeBauer(einstellung = {}) {
  const FASE = einstellung.fase === undefined ? 0.003 : einstellung.fase;
  /** @type {number[]} */ let orte = [];
  /** @type {number[]} */ let normalen = [];
  /** @type {number[]} */ let farben = [];
  /** @type {number[]} */ let uvs = [];
  const farbSpeicher = new Map();
  const ecke = [];
  for (let i = 0; i < 8; i++) ecke.push(new THREE.Vector3());
  const mitteV = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quat = new THREE.Quaternion();
  const rahmenStapel = [];
  let rahmen = null;
  const normalMatrix = new THREE.Matrix3();
  const KANTE = kachelFeld('kante');
  const kanteU = (KANTE[0] + KANTE[2]) / 2, kanteV = (KANTE[1] + KANTE[3]) / 2;

  function farbe(hex) {
    let c = farbSpeicher.get(hex);
    if (!c) { c = new THREE.Color(hex); farbSpeicher.set(hex, c); }
    return c;
  }

  // Arbeitsvektoren
  const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), t4 = new THREE.Vector3();

  /** Ein Dreieck mit Normale und Texturkoordinate je Ecke. Dreht den Umlauf, wenn er gegen die Normalen laeuft. */
  function dreieck(a, na, ua, va, b, nb, ub, vb, c, nc, uc, vc, f) {
    t1.subVectors(b, a); t2.subVectors(c, a); t3.crossVectors(t1, t2);
    if (t3.lengthSq() < 1e-18) return;                    // entartete Flaeche (zusammengezogene Spitze)
    t4.copy(na).add(nb).add(nc);
    if (t3.dot(t4) < 0) {
      const p = b, n = nb, u = ub, v = vb;
      b = c; nb = nc; ub = uc; vb = vc;
      c = p; nc = n; uc = u; vc = v;
    }
    orte.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    normalen.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
    farben.push(f.r, f.g, f.b, f.r, f.g, f.b, f.r, f.g, f.b);
    uvs.push(ua, va, ub, vb, uc, vc);
  }

  /** Viereck a, b, c, d (im Umlauf) mit Texturfeld [u0, v0, u1, v1]: a unten links, b unten rechts, c oben rechts, d oben links. */
  function viereck(a, na, b, nb, c, nc, d, nd, feld, f) {
    dreieck(a, na, feld[0], feld[1], b, nb, feld[2], feld[1], c, nc, feld[2], feld[3], f);
    dreieck(a, na, feld[0], feld[1], c, nc, feld[2], feld[3], d, nd, feld[0], feld[3], f);
  }

  /** Viereck ganz im Kantenton (Fasen). */
  function fasenViereck(a, na, b, nb, c, nc, d, nd, f) {
    dreieck(a, na, kanteU, kanteV, b, nb, kanteU, kanteV, c, nc, kanteU, kanteV, f);
    dreieck(a, na, kanteU, kanteV, c, nc, kanteU, kanteV, d, nd, kanteU, kanteV, f);
  }

  function bringeInRahmen(v) {
    if (rahmen) v.applyMatrix4(rahmen);
    return v;
  }
  function richtungInRahmen(v) {
    if (rahmen) { normalMatrix.getNormalMatrix(rahmen); v.applyMatrix3(normalMatrix).normalize(); }
    return v;
  }

  // Flaechen des Quaders: je vier Ecken im Umlauf, von aussen gesehen gegen den Uhrzeigersinn, und die Zuordnung
  // der Ecken zum Texturfeld (0 = unten links, 1 = unten rechts, 2 = oben rechts, 3 = oben links).
  // Seiten: u laeuft entlang z (vorn nach hinten), v nach oben. Oben und unten: u entlang z, v quer.
  const FLAECHEN = [
    { name: 'vorn', e: [1, 0, 3, 2] },
    { name: 'hinten', e: [4, 5, 6, 7] },
    { name: 'oben', e: [3, 7, 6, 2] },
    { name: 'unten', e: [1, 5, 4, 0] },
    { name: 'rechts', e: [5, 1, 2, 6] },
    { name: 'links', e: [0, 4, 7, 3] },
  ];
  const einsatz = [];                                    // einsatz[flaeche][ecke im Umlauf]
  const flNormale = [];
  for (let k = 0; k < 6; k++) { einsatz.push([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]); flNormale.push(new THREE.Vector3()); }
  const quaderMitte = new THREE.Vector3();

  /**
   * Quader mit frei verformbaren Stirnflaechen (so entstehen Keile und Schraegen) und gefasten Kanten.
   * @param {number[]} mitte   [x, y, z]
   * @param {number[]} groesse [breite x, hoehe y, laenge z]
   * @param {string} hex
   * @param {{ dreh?: number[], vorn?: {sx?:number, sy?:number, dx?:number, dy?:number},
   *           hinten?: {sx?:number, sy?:number, dx?:number, dy?:number}, leuchtend?: boolean,
   *           fase?: number, kachel?: string, seite?: string, oben?: string, stirn?: string }} [o]
   *   vorn: Stirnflaeche bei -z (Faktor auf Breite und Hoehe, Versatz in m). hinten: Stirnflaeche bei +z.
   *   dreh: [x, y, z] in rad um die Mitte des Quaders (Reihenfolge YXZ).
   *   fase: Fasenbreite in m (Vorgabe des Bauers, hoechstens ein Drittel der kleinsten Kante, 0 = scharfe Kanten).
   *   kachel: gemaltes Feld fuer alle Flaechen. seite, oben, stirn: eigenes Feld nur fuer die Seiten, die Oberseite oder die Stirnflaechen.
   */
  function quader(mitte, groesse, hex, o = {}) {
    const hx = groesse[0] / 2, hy = groesse[1] / 2, hz = groesse[2] / 2;
    const v = o.vorn || {}, h = o.hinten || {};
    const vsx = v.sx === undefined ? 1 : v.sx, vsy = v.sy === undefined ? 1 : v.sy, vdx = v.dx || 0, vdy = v.dy || 0;
    const hsx = h.sx === undefined ? 1 : h.sx, hsy = h.sy === undefined ? 1 : h.sy, hdx = h.dx || 0, hdy = h.dy || 0;
    ecke[0].set(-hx * vsx + vdx, -hy * vsy + vdy, -hz);
    ecke[1].set(hx * vsx + vdx, -hy * vsy + vdy, -hz);
    ecke[2].set(hx * vsx + vdx, hy * vsy + vdy, -hz);
    ecke[3].set(-hx * vsx + vdx, hy * vsy + vdy, -hz);
    ecke[4].set(-hx * hsx + hdx, -hy * hsy + hdy, hz);
    ecke[5].set(hx * hsx + hdx, -hy * hsy + hdy, hz);
    ecke[6].set(hx * hsx + hdx, hy * hsy + hdy, hz);
    ecke[7].set(-hx * hsx + hdx, hy * hsy + hdy, hz);
    mitteV.set(mitte[0], mitte[1], mitte[2]);
    if (o.dreh) { euler.set(o.dreh[0], o.dreh[1], o.dreh[2], 'YXZ'); quat.setFromEuler(euler); }
    quaderMitte.set(0, 0, 0);
    for (let i = 0; i < 8; i++) {
      if (o.dreh) ecke[i].applyQuaternion(quat);
      ecke[i].add(mitteV);
      bringeInRahmen(ecke[i]);
      quaderMitte.addScaledVector(ecke[i], 0.125);
    }
    const f = farbe(hex);
    const kleinste = Math.min(groesse[0] * Math.min(vsx, hsx), groesse[1] * Math.min(vsy, hsy), groesse[2]);
    let fase = o.fase === undefined ? FASE : o.fase;
    if (o.leuchtend && o.fase === undefined) fase = 0;
    fase = Math.max(0, Math.min(fase, kleinste * 0.33));

    for (let k = 0; k < 6; k++) {
      const e = FLAECHEN[k].e, n = flNormale[k];
      t1.subVectors(ecke[e[2]], ecke[e[0]]); t2.subVectors(ecke[e[3]], ecke[e[1]]);
      n.crossVectors(t1, t2);
      // Die Normale zeigt von der Quadermitte weg.
      t3.copy(ecke[e[0]]).add(ecke[e[1]]).add(ecke[e[2]]).add(ecke[e[3]]).multiplyScalar(0.25).sub(quaderMitte);
      if (n.dot(t3) < 0) n.negate();
      if (n.lengthSq() < 1e-20) n.copy(t3);
      n.normalize();
      for (let j = 0; j < 4; j++) {
        const p = ecke[e[j]], weiter = ecke[e[(j + 1) % 4]], zurueck = ecke[e[(j + 3) % 4]];
        const aus = einsatz[k][j].copy(p);
        if (fase > 0) {
          t1.subVectors(weiter, p); const l1 = t1.length();
          t2.subVectors(zurueck, p); const l2 = t2.length();
          if (l1 > 1e-9) aus.addScaledVector(t1, Math.min(fase, l1 * 0.45) / l1);
          if (l2 > 1e-9) aus.addScaledVector(t2, Math.min(fase, l2 * 0.45) / l2);
        }
      }
    }
    // Flaechen
    for (let k = 0; k < 6; k++) {
      const name = FLAECHEN[k].name;
      let kachel = o.kachel || 'glatt';
      if ((name === 'rechts' || name === 'links') && o.seite) kachel = o.seite;
      if (name === 'oben' && o.oben) kachel = o.oben;
      if ((name === 'vorn' || name === 'hinten') && o.stirn) kachel = o.stirn;
      const q = einsatz[k], n = flNormale[k];
      viereck(q[0], n, q[1], n, q[2], n, q[3], n, kachelFeld(kachel), f);
    }
    if (!(fase > 0)) return;
    // Fasen an den zwoelf Kanten: je Kante die Einsatzpunkte der beiden angrenzenden Flaechen
    for (let k = 0; k < 6; k++) {
      const ek = FLAECHEN[k].e;
      for (let j = 0; j < 4; j++) {
        const u = ek[j], w = ek[(j + 1) % 4];
        for (let m = k + 1; m < 6; m++) {
          const em = FLAECHEN[m].e, iu = em.indexOf(u), iw = em.indexOf(w);
          if (iu >= 0 && iw >= 0) {
            fasenViereck(einsatz[k][j], flNormale[k], einsatz[k][(j + 1) % 4], flNormale[k], einsatz[m][iw], flNormale[m], einsatz[m][iu], flNormale[m], f);
          }
        }
      }
    }
    // Ecken: je Ecke ein Dreieck aus den Einsatzpunkten der drei angrenzenden Flaechen
    for (let c = 0; c < 8; c++) {
      let n = 0;
      const pk = [0, 0, 0], pj = [0, 0, 0];
      for (let k = 0; k < 6 && n < 3; k++) {
        const j = FLAECHEN[k].e.indexOf(c);
        if (j >= 0) { pk[n] = k; pj[n] = j; n++; }
      }
      if (n === 3) {
        dreieck(einsatz[pk[0]][pj[0]], flNormale[pk[0]], kanteU, kanteV, einsatz[pk[1]][pj[1]], flNormale[pk[1]], kanteU, kanteV,
          einsatz[pk[2]][pj[2]], flNormale[pk[2]], kanteU, kanteV, f);
      }
    }
  }

  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), pd = new THREE.Vector3();
  const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3(), nd = new THREE.Vector3();
  const pm = new THREE.Vector3(), nm = new THREE.Vector3();

  /**
   * Rundes Rohr entlang z mit weichen Normalen (Lauf, Zielfernrohr, Schalldaempfer, Unterarm).
   * @param {number[]} achse [x, y] der Rohrachse
   * @param {number} zVorn   vorderes Ende (kleineres z)
   * @param {number} zHinten hinteres Ende
   * @param {number} radius  Radius (hinten)
   * @param {number} seiten  Zahl der Seiten
   * @param {string} hex
   * @param {{ radiusVorn?: number, leuchtend?: boolean, fase?: number, sx?: number, sy?: number, kachel?: string,
   *           kantig?: boolean, deckel?: string }} [o]
   *   sx, sy: Faktor auf den Radius quer und hoch (ovales Rohr). fase: Fase an beiden Enden.
   *   kantig: Normalen je Seite (Sechskant statt rund). deckel: eigene Farbe der Stirnflaechen.
   */
  function rohr(achse, zVorn, zHinten, radius, seiten, hex, o = {}) {
    const rv = o.radiusVorn === undefined ? radius : o.radiusVorn, rh = radius;
    const f = farbe(hex), fd = o.deckel ? farbe(o.deckel) : f;
    const sx = o.sx === undefined ? 1 : o.sx, sy = o.sy === undefined ? 1 : o.sy;
    const lang = zHinten - zVorn;
    let fase = o.fase === undefined ? (o.leuchtend ? 0 : FASE) : o.fase;
    fase = Math.max(0, Math.min(fase, Math.abs(lang) * 0.33, Math.min(rv, rh) * 0.5));
    const steig = (rh - rv) / (Math.abs(lang) > 1e-9 ? lang : 1);
    const feld = kachelFeld(o.kachel || 'rohr');
    const versatz = Math.PI / seiten;
    // Ringe: Stirn vorn (verkleinert um die Fase), Mantel vorn, Mantel hinten, Stirn hinten
    const ring = (aus, nAus, w, z, r, nz, radial) => {
      const c = Math.cos(w), s = Math.sin(w);
      aus.set(achse[0] + c * r * sx, achse[1] + s * r * sy, z);
      nAus.set(c * radial / sx, s * radial / sy, nz);
      if (nAus.lengthSq() < 1e-12) nAus.set(0, 0, nz < 0 ? -1 : 1);
      nAus.normalize();
      bringeInRahmen(aus); richtungInRahmen(nAus);
    };
    for (let i = 0; i < seiten; i++) {
      const w0 = versatz + i * 2 * Math.PI / seiten, w1 = versatz + (i + 1) * 2 * Math.PI / seiten;
      const wm = (w0 + w1) / 2;
      const u0 = feld[0] + (feld[2] - feld[0]) * (i / seiten), u1 = feld[0] + (feld[2] - feld[0]) * ((i + 1) / seiten);
      const teil = [u0, feld[1], u1, feld[3]];
      // Mantel
      ring(pa, na, w0, zVorn + fase, rv, -steig, 1); ring(pb, nb, w1, zVorn + fase, rv, -steig, 1);
      ring(pc, nc, w1, zHinten - fase, rh, -steig, 1); ring(pd, nd, w0, zHinten - fase, rh, -steig, 1);
      if (o.kantig) {
        ring(pm, nm, wm, zVorn, rv, -steig, 1);
        na.copy(nm); nb.copy(nm); nc.copy(nm); nd.copy(nm);
      }
      // Texturfeld: u um das Rohr, v entlang der Laenge
      dreieck(pa, na, teil[0], teil[1], pb, nb, teil[2], teil[1], pc, nc, teil[2], teil[3], f);
      dreieck(pa, na, teil[0], teil[1], pc, nc, teil[2], teil[3], pd, nd, teil[0], teil[3], f);
      // Fasen und Deckel
      for (const vorn of [true, false]) {
        const z = vorn ? zVorn : zHinten, r = vorn ? rv : rh, nz = vorn ? -1 : 1;
        const zi = vorn ? zVorn + fase : zHinten - fase;
        if (fase > 0) {
          ring(pa, na, w0, zi, r, -steig, 1); ring(pb, nb, w1, zi, r, -steig, 1);
          ring(pc, nc, w1, z, r - fase, nz, 0); ring(pd, nd, w0, z, r - fase, nz, 0);
          fasenViereck(pa, na, pb, nb, pc, nc, pd, nd, f);
        }
        ring(pa, na, w0, z, r - fase, nz, 0); ring(pb, nb, w1, z, r - fase, nz, 0);
        pm.set(achse[0], achse[1], z); bringeInRahmen(pm);
        dreieck(pm, na, kanteU, kanteV, pa, na, kanteU, kanteV, pb, nb, kanteU, kanteV, fd);
      }
    }
  }

  /**
   * Platte mit freiem Umriss: ein Vieleck in der Seitenansicht (z nach hinten, y nach oben), quer von x0 bis x1
   * ausgezogen, mit gefastem Rand. Damit entstehen Silhouetten, die kein Quader hergibt (Schlitten, Schaft, Griff).
   * @param {number[][]} punkte Umriss als [[z, y], ...], ohne Wiederholung des ersten Punkts, Umlauf beliebig
   * @param {number} x0 linke Seite
   * @param {number} x1 rechte Seite
   * @param {string} hex
   * @param {{ fase?: number, kachel?: string, rand?: string, leuchtend?: boolean, weich?: number }} [o]
   *   kachel: gemaltes Feld der beiden Seitenflaechen. rand: Feld der umlaufenden Randflaechen.
   *   weich: bis zu diesem Winkel (rad) zwischen zwei Randstuecken laufen die Normalen weich (Vorgabe 0,6).
   */
  function profil(punkte, x0, x1, hex, o = {}) {
    const n = punkte.length;
    if (n < 3) return;
    if (x1 < x0) { const t = x0; x0 = x1; x1 = t; }
    const f = farbe(hex);
    let flaeche = 0, zMin = Infinity, zMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < n; i++) {
      const a = punkte[i], b = punkte[(i + 1) % n];
      flaeche += a[0] * b[1] - b[0] * a[1];
      zMin = Math.min(zMin, a[0]); zMax = Math.max(zMax, a[0]); yMin = Math.min(yMin, a[1]); yMax = Math.max(yMax, a[1]);
    }
    const sinn = flaeche >= 0 ? 1 : -1;                    // +1: gegen den Uhrzeigersinn in (z, y)
    let fase = o.fase === undefined ? (o.leuchtend ? 0 : FASE) : o.fase;
    fase = Math.max(0, Math.min(fase, (x1 - x0) * 0.33, Math.min(zMax - zMin, yMax - yMin) * 0.25));
    // Aeussere Normale jedes Randstuecks und eingerueckter Umriss
    const rn = [], innen = [];
    for (let i = 0; i < n; i++) {
      const a = punkte[i], b = punkte[(i + 1) % n];
      const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1;
      rn.push([dy / l * sinn, -dz / l * sinn]);            // [nz, ny], zeigt nach aussen
    }
    for (let i = 0; i < n; i++) {
      const v = rn[(i + n - 1) % n], w = rn[i];
      const k = 1 + v[0] * w[0] + v[1] * w[1];
      const m = fase / Math.max(0.35, k);
      innen.push([punkte[i][0] - (v[0] + w[0]) * m, punkte[i][1] - (v[1] + w[1]) * m]);
    }
    const grenze = Math.cos(o.weich === undefined ? 0.6 : o.weich);
    const eckNormale = (i, stueck, aus) => {                // Normale am Punkt i fuer das Randstueck stueck
      const a = rn[stueck], b = rn[i === stueck ? (stueck + n - 1) % n : (stueck + 1) % n];
      if (a[0] * b[0] + a[1] * b[1] > grenze) aus.set(0, a[1] + b[1], a[0] + b[0]).normalize();
      else aus.set(0, a[1], a[0]);
      return richtungInRahmen(aus);
    };
    const feldSeite = kachelFeld(o.kachel || 'glatt'), feldRand = kachelFeld(o.rand || 'rand');
    const uvSeite = (p, aus) => {
      aus[0] = feldSeite[0] + (feldSeite[2] - feldSeite[0]) * ((p[0] - zMin) / Math.max(1e-9, zMax - zMin));
      aus[1] = feldSeite[1] + (feldSeite[3] - feldSeite[1]) * ((p[1] - yMin) / Math.max(1e-9, yMax - yMin));
    };
    // Seitenflaechen (Deckel bei x0 und x1) aus dem eingerueckten Umriss
    const umriss = innen.map((p) => new THREE.Vector2(p[0], p[1]));
    const dreiecksListe = THREE.ShapeUtils.triangulateShape(umriss, []);
    const ua = [0, 0], ub = [0, 0], uc = [0, 0];
    for (const seite of [x0, x1]) {
      nm.set(seite === x0 ? -1 : 1, 0, 0); richtungInRahmen(nm);
      for (const d of dreiecksListe) {
        const A = innen[d[0]], B = innen[d[1]], C = innen[d[2]];
        pa.set(seite, A[1], A[0]); pb.set(seite, B[1], B[0]); pc.set(seite, C[1], C[0]);
        bringeInRahmen(pa); bringeInRahmen(pb); bringeInRahmen(pc);
        uvSeite(A, ua); uvSeite(B, ub); uvSeite(C, uc);
        dreieck(pa, nm, ua[0], ua[1], pb, nm, ub[0], ub[1], pc, nm, uc[0], uc[1], f);
      }
    }
    // Rand und Fasen
    const nx0 = new THREE.Vector3(), nx1 = new THREE.Vector3(), q = new THREE.Vector3();
    nx0.set(-1, 0, 0); richtungInRahmen(nx0); nx1.set(1, 0, 0); richtungInRahmen(nx1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = punkte[i], B = punkte[j];
      eckNormale(i, i, na); eckNormale(j, i, nb);
      pa.set(x0 + fase, A[1], A[0]); pb.set(x0 + fase, B[1], B[0]); pc.set(x1 - fase, B[1], B[0]); pd.set(x1 - fase, A[1], A[0]);
      bringeInRahmen(pa); bringeInRahmen(pb); bringeInRahmen(pc); bringeInRahmen(pd);
      viereck(pa, na, pb, nb, pc, nb, pd, na, feldRand, f);
      if (fase > 0) {
        const IA = innen[i], IB = innen[j];
        // rechts (x1)
        t1.set(x1, IA[1], IA[0]); t2.set(x1, IB[1], IB[0]); bringeInRahmen(t1); bringeInRahmen(t2);
        pm.copy(t1); q.copy(t2);
        fasenViereck(pd, na, pc, nb, q, nx1, pm, nx1, f);
        // links (x0)
        t1.set(x0, IA[1], IA[0]); t2.set(x0, IB[1], IB[0]); bringeInRahmen(t1); bringeInRahmen(t2);
        pm.copy(t1); q.copy(t2);
        fasenViereck(pa, na, pb, nb, q, nx0, pm, nx0, f);
      }
    }
  }

  /**
   * Baut alles, was fn anlegt, in einem verschobenen und gedrehten Rahmen (fuer Baugruppen wie den Arm).
   * @param {number[]} ort [x, y, z]
   * @param {number[]} dreh [x, y, z] in rad, Reihenfolge YXZ
   * @param {() => void} fn
   * @param {number[]} [mass] Massstab [x, y, z]
   */
  function imRahmen(ort, dreh, fn, mass) {
    const m = new THREE.Matrix4();
    const e = new THREE.Euler(dreh[0], dreh[1], dreh[2], 'YXZ');
    const s = mass || [1, 1, 1];
    m.compose(new THREE.Vector3(ort[0], ort[1], ort[2]), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(s[0], s[1], s[2]));
    rahmenStapel.push(rahmen);
    rahmen = rahmen ? rahmen.clone().multiply(m) : m;
    try { fn(); } finally { rahmen = rahmenStapel.pop(); }
  }

  /** Zahl der bisher gesammelten Dreiecke. */
  function dreiecke() { return orte.length / 9; }

  /** Liefert die Geometrie und leert den Bauer. */
  function fertig() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(orte, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normalen, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (orte.length > 0) g.computeBoundingSphere();
    orte = []; normalen = []; farben = []; uvs = [];
    return g;
  }

  return { quader, rohr, profil, imRahmen, dreiecke, fertig };
}
