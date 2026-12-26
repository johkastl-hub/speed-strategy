// Himmel und Stadtkulisse: Himmelskuppel mit Farbverlauf, Sterne, Mond, ferne Hochhaeuser mit Neonfenstern.
// Alles landet im Sammelnetz "kulisse" (leuchtend, ohne Nebel, ein Zeichenaufruf). Nur Bild, keine Kollision.
// In der schoenen Fassung kommt der Himmel als Rundbild aus dem Lager (index.js), und die Stadt am Rand besteht aus
// wenigen grossen Tuermen mit gemalter Fenstertextur, Leuchtkanten und Tafeln mit erfundenen Zeichen (baueStadt).

import * as THREE from 'three';
import { erzeugeZufall } from '../kern/index.js';
import { tafel } from './bau.js';
import { ZEICHENFELD } from './malerei.js';

const _c = new THREE.Color();
const _d = new THREE.Color();

/** Mischt zwei Farben (Zeichenketten) und liefert wieder "#rrggbb". */
function mische(a, b, t) {
  _c.set(a); _d.set(b);
  _c.lerp(_d, Math.max(0, Math.min(1, t)));
  return '#' + _c.getHexString();
}

/**
 * @param {object} B  Baumeister
 * @param {{ halbX: number, halbZ: number, mitteZ?: number, saat?: number, haeuser?: number }} a
 *   halbX, halbZ: halbe Ausdehnung der Karte samt Mauern. Die Stadt steht ausserhalb davon.
 */
export function baueHimmel(B, a) {
  if (!B.mitBild) return;
  if (B.schoen && B.himmelDa) { baueStadt(B, a); return; }
  const nb = B.N.kulisse, P = B.P;
  const zufall = erzeugeZufall(a.saat || 31337);
  const mz = a.mitteZ || 0;
  const R = 470;

  // ---- Kuppel: Ringe von knapp unter dem Horizont bis zum Scheitel, innen sichtbar ----
  const ringe = [
    { hoch: -0.14, farbe: P.nebel },
    { hoch: -0.01, farbe: mische(P.himmelUnten, P.neonMagenta, 0.22) },
    { hoch: 0.07, farbe: P.himmelUnten },
    { hoch: 0.2, farbe: mische(P.himmelUnten, P.himmelMitte, 0.6) },
    { hoch: 0.42, farbe: P.himmelMitte },
    { hoch: 0.75, farbe: mische(P.himmelMitte, P.himmelOben, 0.75) },
    { hoch: 1.15, farbe: P.himmelOben },
    { hoch: Math.PI / 2, farbe: mische(P.himmelOben, '#000000', 0.25) },
  ];
  const teile = 28;
  const punkt = (winkel, hoch, r) => [Math.cos(winkel) * Math.cos(hoch) * r, Math.sin(hoch) * r, Math.sin(winkel) * Math.cos(hoch) * r + mz];
  for (let i = 0; i < ringe.length - 1; i++) {
    const u = ringe[i], o = ringe[i + 1];
    for (let j = 0; j < teile; j++) {
      const w0 = j / teile * Math.PI * 2, w1 = (j + 1) / teile * Math.PI * 2;
      // Von innen gesehen gegen den Uhrzeigersinn.
      nb.viereck(punkt(w0, u.hoch, R), punkt(w1, u.hoch, R), punkt(w1, o.hoch, R), punkt(w0, o.hoch, R), [u.farbe, u.farbe, o.farbe, o.farbe]);
    }
  }

  // ---- Sterne: kleine Vierecke, zum Mittelpunkt gedreht ----
  const stern = (winkel, hoch, groesse, farbe, hell, r = R - 6) => {
    const m = punkt(winkel, hoch, r);
    const tx = -Math.sin(winkel), tz = Math.cos(winkel);                                    // seitlich
    const ux = -Math.cos(winkel) * Math.sin(hoch), uy = Math.cos(hoch), uz = -Math.sin(winkel) * Math.sin(hoch);   // nach oben
    const g = groesse;
    nb.viereck(
      [m[0] - tx * g - ux * g, m[1] - uy * g, m[2] - tz * g - uz * g], [m[0] + tx * g - ux * g, m[1] - uy * g, m[2] + tz * g - uz * g],
      [m[0] + tx * g + ux * g, m[1] + uy * g, m[2] + tz * g + uz * g], [m[0] - tx * g + ux * g, m[1] + uy * g, m[2] - tz * g + uz * g], farbe, hell);
  };
  for (let i = 0; i < 230; i++) {
    const hoch = 0.16 + Math.pow(zufall(), 0.7) * 1.3;
    const farbe = zufall() < 0.2 ? P.neonCyan : (zufall() < 0.15 ? P.bluete : '#ffffff');
    stern(zufall() * Math.PI * 2, hoch, zufall.bereich(0.5, 1.5), farbe, zufall.bereich(0.45, 1));
  }

  // ---- Mond: helle Scheibe mit Hof ----
  const mondW = -2.2, mondH = 0.62;
  const scheibe = (radius, farbe, hell, r) => {
    const m = punkt(mondW, mondH, r);
    const tx = -Math.sin(mondW), tz = Math.cos(mondW);
    const ux = -Math.cos(mondW) * Math.sin(mondH), uy = Math.cos(mondH), uz = -Math.sin(mondW) * Math.sin(mondH);
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      const e0 = [m[0] + (tx * Math.cos(a0) + ux * Math.sin(a0)) * radius, m[1] + uy * Math.sin(a0) * radius, m[2] + (tz * Math.cos(a0) + uz * Math.sin(a0)) * radius];
      const e1 = [m[0] + (tx * Math.cos(a1) + ux * Math.sin(a1)) * radius, m[1] + uy * Math.sin(a1) * radius, m[2] + (tz * Math.cos(a1) + uz * Math.sin(a1)) * radius];
      nb.dreieck(m, e1, e0, farbe, hell);
      nb.dreieck(m, e0, e1, farbe, hell);
    }
  };
  scheibe(46, mische(P.himmelMitte, P.bluete, 0.25), 1, R - 3);
  scheibe(30, mische(P.himmelMitte, '#ffffff', 0.35), 1, R - 5);
  scheibe(21, '#f3ecff', 1, R - 8);
  scheibe(5, mische('#f3ecff', P.himmelMitte, 0.4), 1, R - 10);

  // ---- Boden ausserhalb der Karte ----
  const G = 460;
  nb.viereck([-G, -0.6, G + mz], [G, -0.6, G + mz], [G, -0.6, -G + mz], [-G, -0.6, -G + mz], mische(P.nebel, '#000000', 0.35));

  // ---- Stadt: Hochhaeuser rund um die Karte ----
  const fensterFarben = [P.stadtFenster, P.stadtFenster, P.neonCyan, P.neonOrange, P.neonGelb, P.bluete];
  const anzahl = a.haeuser || 78;
  let gebaut = 0, versuche = 0;
  while (gebaut < anzahl && versuche < anzahl * 12) {
    versuche++;
    // Platz auf einem Ring um das Rechteck der Karte: nah dichter, fern hoeher.
    const tiefe = 6 + Math.pow(zufall(), 1.6) * 170;
    const b = zufall.bereich(9, 26), t = zufall.bereich(9, 26);
    const seite = zufall.ganz(0, 3);
    let x, z;
    const ax = a.halbX + tiefe + b / 2, az = a.halbZ + tiefe + t / 2;
    if (seite === 0) { x = zufall.bereich(-ax, ax); z = -az; }
    else if (seite === 1) { x = zufall.bereich(-ax, ax); z = az; }
    else if (seite === 2) { x = -ax; z = zufall.bereich(-az, az); }
    else { x = ax; z = zufall.bereich(-az, az); }
    z += mz;
    const fern = Math.min(1, tiefe / 170);
    const h = zufall.bereich(16, 34) + fern * zufall.bereich(20, 70) + (zufall() < 0.12 ? 30 : 0);
    const farbe = mische(mische(P.stadtFern, '#0d0a24', zufall.bereich(0, 0.5)), P.himmelUnten, fern * 0.55);
    nb.kasten(x - b / 2, -0.6, z - t / 2, x + b / 2, h, z + t / 2, farbe, { oben: mische(farbe, '#000000', 0.3), verlauf: 1.25 });
    // Aufsatz und Dachlicht
    if (zufall() < 0.5) {
      const ab = b * zufall.bereich(0.3, 0.6), at = t * zufall.bereich(0.3, 0.6), ah = zufall.bereich(3, 9);
      nb.kasten(x - ab / 2, h, z - at / 2, x + ab / 2, h + ah, z + at / 2, mische(farbe, '#000000', 0.2));
      if (zufall() < 0.6) nb.kasten(x - 0.25, h + ah, z - 0.25, x + 0.25, h + ah + zufall.bereich(4, 12), z + 0.25, zufall.wahl([P.neonMagenta, P.neonCyan, P.gegnerRot]));
    }
    if (zufall() < 0.45) {
      const lf = zufall.wahl([P.neonCyan, P.neonMagenta, P.neonOrange]);
      nb.kasten(x - b / 2 - 0.1, h - 0.7, z - t / 2 - 0.1, x + b / 2 + 0.1, h - 0.2, z + t / 2 + 0.1, lf, { ohne: ['+y'] });
    }
    // Fenster nur auf den Seiten, die zur Karte schauen.
    const hauptFarbe = zufall.wahl(fensterFarben);
    const dichte = zufall.bereich(0.16, 0.42) * (1 - fern * 0.45);
    const fb = 1.5, fh = 1.9, rasterB = 3.1, rasterH = 4.2;
    const zurKarteX = x > 0 ? -1 : 1, zurKarteZ = (z - mz) > 0 ? -1 : 1;
    const hell = 1 - fern * 0.45;
    const reihen = Math.min(16, Math.floor((h - 5) / rasterH));
    if (Math.abs(x) > a.halbX) {         // Seite in X-Richtung
      const fx = x + zurKarteX * (b / 2 + 0.12);
      const spalten = Math.floor((t - 2) / rasterB);
      for (let r = 0; r < reihen; r++) for (let s = 0; s < spalten; s++) {
        if (zufall() > dichte) continue;
        const fz = z - (spalten - 1) * rasterB / 2 + s * rasterB, fy = h - 4 - r * rasterH;
        const f = zufall() < 0.8 ? hauptFarbe : zufall.wahl(fensterFarben);
        const p = [[fx, fy - fh / 2, fz - fb / 2], [fx, fy - fh / 2, fz + fb / 2], [fx, fy + fh / 2, fz + fb / 2], [fx, fy + fh / 2, fz - fb / 2]];
        if (zurKarteX > 0) nb.viereck(p[1], p[0], p[3], p[2], f, hell); else nb.viereck(p[0], p[1], p[2], p[3], f, hell);
      }
    }
    if (Math.abs(z - mz) > a.halbZ) {    // Seite in Z-Richtung
      const fz = z + zurKarteZ * (t / 2 + 0.12);
      const spalten = Math.floor((b - 2) / rasterB);
      for (let r = 0; r < reihen; r++) for (let s = 0; s < spalten; s++) {
        if (zufall() > dichte) continue;
        const fx = x - (spalten - 1) * rasterB / 2 + s * rasterB, fy = h - 4 - r * rasterH;
        const f = zufall() < 0.8 ? hauptFarbe : zufall.wahl(fensterFarben);
        const p = [[fx - fb / 2, fy - fh / 2, fz], [fx + fb / 2, fy - fh / 2, fz], [fx + fb / 2, fy + fh / 2, fz], [fx - fb / 2, fy + fh / 2, fz]];
        if (zurKarteZ > 0) nb.viereck(p[0], p[1], p[2], p[3], f, hell); else nb.viereck(p[1], p[0], p[3], p[2], f, hell);
      }
    }
    // Grosse Leuchttafel an manchen nahen Haeusern.
    if (fern < 0.35 && zufall() < 0.4 && h > 24) {
      const tf = zufall.wahl([P.neonMagenta, P.neonCyan, P.neonOrange]);
      const th = zufall.bereich(6, 12), tb = zufall.bereich(3, 6), ty = h - th / 2 - zufall.bereich(2, 6);
      if (Math.abs(x) > a.halbX) {
        const fx = x + zurKarteX * (b / 2 + 0.3), cz = z + zufall.bereich(-t / 4, t / 4);
        nb.kasten(Math.min(fx, fx + zurKarteX * 0.3), ty - th / 2, cz - tb / 2, Math.max(fx, fx + zurKarteX * 0.3), ty + th / 2, cz + tb / 2, tf, { unten: true });
      } else {
        const fz = z + zurKarteZ * (t / 2 + 0.3), cx = x + zufall.bereich(-b / 4, b / 4);
        nb.kasten(cx - tb / 2, ty - th / 2, Math.min(fz, fz + zurKarteZ * 0.3), cx + tb / 2, ty + th / 2, Math.max(fz, fz + zurKarteZ * 0.3), tf, { unten: true });
      }
    }
    gebaut++;
  }
}

/**
 * Stadt am Rand fuer die schoene Fassung: Tuerme als Quader mit gemalter Fenstertextur (ein Netz, im Dunst),
 * Leuchtkanten und Antennen, an nahen Tuermen grosse Tafeln mit erfundenen Zeichen und Lichthof.
 */
function baueStadt(B, a) {
  const P = B.P, nb = B.N.kulisse;
  const zufall = erzeugeZufall(a.saat || 31337);
  const mz = a.mitteZ || 0;
  const G = 460;
  nb.viereck([-G, -0.6, G + mz], [G, -0.6, G + mz], [G, -0.6, -G + mz], [-G, -0.6, -G + mz], mische(P.nebel, '#000000', 0.35));
  const turm = B.K('turm'), leucht = B.K('leucht'), zeichen = B.K('zeichen');
  const neon = [P.neonMagenta, P.neonCyan, P.neonOrange];
  const stiche = [[0.8, 0.85, 1.15], [1.05, 0.8, 1.1], [0.8, 1.0, 1.1], [1.0, 0.9, 1.0]];
  const anzahl = Math.max(24, Math.round((a.haeuser || 78) * 0.6));
  let gebaut = 0, versuche = 0;
  while (gebaut < anzahl && versuche < anzahl * 12) {
    versuche++;
    const tiefe = 7 + Math.pow(zufall(), 1.5) * 105;
    const b = zufall.bereich(10, 24), t = zufall.bereich(10, 24);
    const seite = zufall.ganz(0, 3);
    let x, z;
    const ax = a.halbX + tiefe + b / 2, az = a.halbZ + tiefe + t / 2;
    if (seite === 0) { x = zufall.bereich(-ax, ax); z = -az; }
    else if (seite === 1) { x = zufall.bereich(-ax, ax); z = az; }
    else if (seite === 2) { x = -ax; z = zufall.bereich(-az, az); }
    else { x = ax; z = zufall.bereich(-az, az); }
    z += mz;
    const fern = Math.min(1, tiefe / 105);
    const h = zufall.bereich(22, 38) + fern * zufall.bereich(8, 50) + (zufall() < 0.12 ? 22 : 0);
    // Ausschnitt der Fenstertextur (16 Achsen, 40 Geschosse): so viele Achsen und Geschosse, wie der Turm gross ist.
    const na = Math.max(3, Math.min(16, Math.round(Math.max(b, t) / 2.6))), nf = Math.max(5, Math.min(40, Math.round(h / 3.3)));
    const u0 = zufall.ganz(0, 16 - na) / 16, v0 = zufall.ganz(0, 40 - nf) / 40;
    const k = zufall.bereich(0.7, 1.0) * (1 - fern * 0.3), stich = zufall.wahl(stiche);
    turm.quader({ g: [b, h + 0.6, t], fuss: [x, -0.6, z], farbe: [stich[0] * k, stich[1] * k, stich[2] * k], unten: 0.55, deckel: [0.03, 0.03, 0.07],
      ohne: ['unten'], uv: { feld: [u0, v0, u0 + na / 16, v0 + nf / 40] } });
    if (zufall() < 0.5) leucht.quader({ g: [b + 0.3, 0.45, t + 0.3], m: [x, h - 0.7, z], farbe: B.FL(zufall.wahl(neon), 1 - fern * 0.5), ohne: ['oben', 'unten'] });
    if (zufall() < 0.4) {
      const ah = zufall.bereich(5, 13);
      leucht.quader({ g: [0.35, ah, 0.35], fuss: [x, h, z], farbe: [0.04, 0.04, 0.09] });
      leucht.quader({ g: [0.6, 0.6, 0.6], m: [x, h + ah, z], farbe: B.FL(P.gegnerRot, 1) });
      B.hof([x, h + ah, z], 5, 5, P.gegnerRot, 0.3 * (1 - fern * 0.6));
    }
    // Grosse Tafel mit erfundenen Zeichen an nahen Tuermen, auf der Seite zur Karte.
    if (fern < 0.5 && h > 24 && zufall() < 0.55) {
      const farbe = zufall.wahl(neon), g = zufall.bereich(3, 4.6), n = zufall.ganz(2, 4);
      const th = n * g * 1.06 + 1, tb = g + 1.2, ty = h - th / 2 - zufall.bereich(2, 5);
      const inX = Math.abs(x) > a.halbX;
      const s = inX ? (x > 0 ? B.SEITE['-x'] : B.SEITE['+x']) : ((z - mz) > 0 ? B.SEITE['-z'] : B.SEITE['+z']);
      const halbTiefe = (inX ? b : t) / 2, versatz = zufall.bereich(-1, 1) * (inX ? t : b) / 4;
      const m = [x + s.n[0] * (halbTiefe + 0.3) + s.r[0] * versatz, ty, z + s.n[2] * (halbTiefe + 0.3) + s.r[2] * versatz];
      tafel(leucht, m, s.r, [0, 1, 0], tb, th, [0, 0, 1, 1], [0.02, 0.02, 0.06]);
      for (let i = 0; i < n; i++) {
        tafel(zeichen, [m[0] + s.n[0] * 0.2, ty + ((n - 1) / 2 - i) * g * 1.06, m[2] + s.n[2] * 0.2], s.r, [0, 1, 0], g, g, ZEICHENFELD(zufall.ganz(0, 11)), B.HELL(farbe, 1 - fern * 0.5));
      }
      for (const q of [-1, 1]) {
        tafel(zeichen, [m[0] + s.n[0] * 0.2 + s.r[0] * q * tb / 2, ty, m[2] + s.n[2] * 0.2 + s.r[2] * q * tb / 2], [0, 1, 0], [-s.r[0], 0, -s.r[2]], th * 1.1, 0.9, ZEICHENFELD(14), B.FL(farbe, 0.8 - fern * 0.4));
      }
      B.hof([m[0] + s.n[0], ty, m[2] + s.n[2]], tb + 7, th + 5, farbe, 0.28 * (1 - fern * 0.7), 0);
    }
    gebaut++;
  }
}

// ================================================================================================
// Licht, Himmelslicht und Nebel (Abmachung mit der Zeichenschicht, ARCHITEKTUR.md Abschnitt 4.2)
// ================================================================================================

const _basis = new THREE.Matrix4();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _e = new THREE.Vector3();

/**
 * Stellt das Licht der Karte auf: Himmelslicht, Mondlicht (das EINE Schattenlicht) und ein farbiges Gegenlicht,
 * dazu den Dunst. Die Schattenkamera des Mondlichts umschliesst genau die Grenzen der Karte. Alle Netze mit
 * Lambert-Material werfen und empfangen Schatten. Das Mondlicht wird bei ctx.zeichner angemeldet: Der Kern legt
 * die Groesse der Schattenkarte fest, schaltet sie nach der Qualitaetsstufe und rechnet sie nur auf Zuruf neu.
 *
 * @param {object} ctx
 * @param {THREE.Group} gruppe  Gruppe der Karte, die Lichter kommen hinein
 * @param {{ min: {x:number,y:number,z:number}, max: {x:number,y:number,z:number} }} grenzen  daten.grenzen der Karte
 * @param {number[]} [von]  Ort des Mondlichts relativ zur Kartenmitte [x, y, z], es scheint zur Mitte hin
 * @returns {{ himmel: THREE.HemisphereLight, mond: THREE.DirectionalLight, gegen: THREE.DirectionalLight, nebel: THREE.FogExp2 }}
 */
export function baueLicht(ctx, gruppe, grenzen, von = [-30, 60, -42]) {
  const P = ctx.konfig.palette, W = ctx.konfig.welt, L = W.licht;
  // Himmelslicht: oben kuehles Violett, von unten der warme Schein der Stadt.
  const himmel = new THREE.HemisphereLight('#b9b4ff', '#8f68bd', L.himmel);
  himmel.name = 'welt-himmelslicht';
  gruppe.add(himmel);

  const mx = (grenzen.min.x + grenzen.max.x) / 2, mz = (grenzen.min.z + grenzen.max.z) / 2;
  const mond = new THREE.DirectionalLight('#dfe6ff', L.mond);
  mond.name = 'welt-mondlicht';
  mond.position.set(mx + von[0], von[1], mz + von[2]);
  mond.target.position.set(mx, 0, mz);
  gruppe.add(mond); gruppe.add(mond.target);

  // Schattenkamera: die acht Ecken der Kartengrenzen in den Raum des Lichts legen und eng umschliessen.
  _basis.lookAt(mond.position, mond.target.position, mond.up);
  _basis.extractBasis(_x, _y, _z);
  let links = Infinity, rechts = -Infinity, unten = Infinity, oben = -Infinity, nah = Infinity, fern = -Infinity;
  for (let i = 0; i < 8; i++) {
    _e.set(i & 1 ? grenzen.max.x : grenzen.min.x, i & 2 ? grenzen.max.y : grenzen.min.y, i & 4 ? grenzen.max.z : grenzen.min.z).sub(mond.position);
    const ex = _e.dot(_x), ey = _e.dot(_y), ez = -_e.dot(_z);
    links = Math.min(links, ex); rechts = Math.max(rechts, ex);
    unten = Math.min(unten, ey); oben = Math.max(oben, ey);
    nah = Math.min(nah, ez); fern = Math.max(fern, ez);
  }
  const k = mond.shadow.camera;
  k.left = links - 1; k.right = rechts + 1; k.bottom = unten - 1; k.top = oben + 1;
  k.near = Math.max(0.5, nah - 2); k.far = fern + 2;
  k.updateProjectionMatrix();
  // Grosse Karte, grobe Schattenpunkte: der Abstand gegen Streifen waechst mit der Punktgroesse.
  const punkt = Math.max(k.right - k.left, k.top - k.bottom) / ctx.konfig.render.schattenKarte;
  ctx.zeichner.meldeSchattenlicht(mond, { normalBias: Math.max(ctx.konfig.render.schattenNormalBias, punkt * 1.5) });
  gruppe.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshLambertMaterial && !o.userData.ohneSchatten) { o.castShadow = true; o.receiveShadow = true; }
  });

  const gegen = new THREE.DirectionalLight(P.neonMagenta, L.gegen);
  gegen.name = 'welt-gegenlicht';
  gegen.position.set(mx + 40, 22, mz + 50);
  gegen.target.position.set(mx, 0, mz);
  gruppe.add(gegen); gruppe.add(gegen.target);

  // Dunst wie in der Grafikprobe: violett, waechst mit der Entfernung. Die Kulisse (Himmel, ferne Stadt) nimmt keinen.
  const nebel = new THREE.FogExp2(W.nebel.farbe, W.nebel.dichte);
  return { himmel, mond, gegen, nebel };
}
