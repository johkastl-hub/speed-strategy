// Endgegner "Koloss": massiger Kampfkoloss in Rot und Grau mit Schild, Armkanone und leuchtendem Reaktor am Ruecken.
// Der Reaktor ist die Schwachstelle: eine Klappe faehrt hoch und gibt den Kern frei. Ohne DOM.
// Netze: Rumpf (mit Armen, Schild, Kanone), zwei Beine, Leuchtteile, Klappe, Kern. Dazu kurz der Stossring beim Stampfen.

import * as THREE from 'three';
import { KONFIG, PALETTE, daempfe } from '../kern/index.js';
import { Former, nimmMaterial, gibMaterial, nimmBauteile, gibBauteile } from './bau.js';

const BEZUG = 3.8;       // Bezugshoehe des Bauplans in Metern
const HUEFTE = 1.5;      // Hoehe der Hueftgelenke
const HUEFT_X = 0.55;
const KERN = { y: 2.6 };

function baueKoloss() {
  const P = PALETTE;
  const rot = P.gegnerRot, dunkelrot = P.gegnerDunkelrot, grau = P.gegnerGrau, dunkel = P.gegnerDunkel, licht = P.gegnerLicht;
  const rumpf = new Former(), leucht = new Former(), klappe = new Former();
  leucht.schatten = 1;
  const R = (farbe, b, h, t, x, y, z, o) => rumpf.quader(farbe, b, h, t, x, y - HUEFTE, z, o);
  const L = (farbe, b, h, t, x, y, z, o) => leucht.quader(farbe, b, h, t, x, y - HUEFTE, z, o);

  // Becken, Taille, Brust
  R(dunkel, 1.35, 0.5, 0.95, 0, 1.6, 0, { unten: [0.75, 0.85] });
  R(grau, 0.85, 0.42, 0.7, 0, 2.0, 0);
  R(rot, 2.05, 1.05, 1.35, 0, 2.72, 0, { unten: [0.6, 0.75], oben: [0.95, 0.9] });
  R(dunkelrot, 1.2, 0.7, 0.12, 0, 2.78, -0.62, { unten: [0.55, 1] });
  L(licht, 0.3, 0.07, 0.03, -0.3, 2.62, -0.69);
  L(licht, 0.3, 0.07, 0.03, 0.3, 2.62, -0.69);
  L(licht, 0.12, 0.12, 0.03, 0, 2.95, -0.69);
  R(grau, 1.1, 0.2, 0.9, 0, 3.3, 0);
  // Kopf
  R(rot, 0.52, 0.42, 0.56, 0, 3.52, -0.08, { oben: [0.75, 0.8] });
  R(dunkel, 0.42, 0.2, 0.06, 0, 3.5, -0.36);
  L(licht, 0.36, 0.07, 0.03, 0, 3.52, -0.395);
  R(dunkelrot, 0.1, 0.12, 0.5, 0, 3.76, -0.02, { oben: [1, 0.6] });
  // Schultern
  for (const s of [-1, 1]) {
    R(rot, 0.8, 0.72, 0.95, s * 1.25, 3.0, 0, { rz: -s * 0.12, oben: [0.7, 0.8] });
    R(grau, 0.84, 0.1, 1.0, s * 1.27, 2.66, 0, { rz: -s * 0.12 });
    R(grau, 0.42, 0.75, 0.5, s * 1.3, 2.3, -0.05, { unten: 0.9 });
    R(grau, 0.2, 0.5, 0.2, s * 0.75, 3.4, 0.45);                       // Abgasrohre
  }
  // Armkanone rechts
  R(dunkel, 0.55, 0.55, 1.35, 1.3, 1.92, -0.6);
  R(rot, 0.6, 0.12, 0.9, 1.3, 2.24, -0.6, { oben: [0.8, 0.9] });
  R(grau, 0.16, 0.16, 0.36, 1.18, 1.99, -1.42);
  R(grau, 0.16, 0.16, 0.36, 1.42, 1.99, -1.42);
  R(grau, 0.2, 0.2, 0.3, 1.3, 1.8, -1.4);
  L(licht, 0.03, 0.1, 0.7, 1.585, 1.95, -0.6);
  L(licht, 0.3, 0.05, 0.03, 1.3, 2.12, -1.285);
  // Schildarm links
  R(dunkel, 0.4, 0.4, 0.75, -1.3, 1.95, -0.38);
  rumpf.in(-1.25, 2.1 - HUEFTE, -0.9, 0, 0.3, 0, () => {
    rumpf.quader(rot, 1.4, 2.3, 0.16, 0, 0, 0, { oben: [0.7, 1], unten: [0.5, 1] });
    rumpf.quader(dunkelrot, 0.95, 1.6, 0.18, 0, 0, -0.02, { oben: 0.7, unten: 0.55 });
    rumpf.quader(grau, 1.1, 0.12, 0.2, 0, 1.1, 0);
    rumpf.quader(grau, 0.8, 0.12, 0.2, 0, -1.1, 0);
  });
  leucht.in(-1.25, 2.1 - HUEFTE, -0.9, 0, 0.3, 0, () => {
    leucht.quader(licht, 0.1, 1.15, 0.03, 0.36, 0, -0.115);
    leucht.quader(licht, 0.1, 0.5, 0.03, -0.36, 0.2, -0.115);
  });
  // Reaktor am Ruecken (Gehaeuse; Klappe und Kern sind eigene Netze)
  R(dunkel, 1.1, 1.05, 0.85, 0, KERN.y, 1.02);
  R(rot, 0.16, 1.2, 0.95, -0.62, KERN.y, 1.0, { oben: [1, 0.8] });
  R(rot, 0.16, 1.2, 0.95, 0.62, KERN.y, 1.0, { oben: [1, 0.8] });
  R(grau, 1.2, 0.14, 0.9, 0, KERN.y + 0.6, 1.0);
  L(licht, 0.9, 0.05, 0.03, 0, KERN.y - 0.56, 1.46);

  // Klappe (Ursprung an ihrer Mitte)
  klappe.quader(rot, 0.98, 0.98, 0.1, 0, 0, 0, { oben: 0.9, unten: 0.9 });
  klappe.quader(grau, 0.24, 0.24, 0.13, 0, 0, 0.01);
  klappe.quader(dunkelrot, 0.98, 0.1, 0.12, 0, -0.3, 0.005);

  // Beine (Ursprung im Hueftgelenk)
  const bein = () => {
    const B = new Former();
    B.quader(grau, 0.5, 0.7, 0.6, 0, -0.3, 0, { unten: 0.85 });
    B.quader(rot, 0.56, 0.3, 0.3, 0, -0.68, -0.28, { oben: [0.8, 1] });
    B.quader(dunkel, 0.46, 0.65, 0.55, 0, -0.98, 0.02, { unten: [1.2, 1.15] });
    B.quader(rot, 0.52, 0.5, 0.12, 0, -0.98, -0.31);
    B.quader(grau, 0.72, 0.22, 1.05, 0, -1.39, -0.12, { oben: [0.85, 0.8] });
    B.quader(rot, 0.74, 0.14, 0.3, 0, -1.43, -0.56);
    return B.baue();
  };

  return {
    rumpf: rumpf.baue(), leucht: leucht.baue(), klappe: klappe.baue(), beinL: bein(), beinR: bein(),
    kern: new THREE.BoxGeometry(0.62, 0.62, 0.2),
    ring: new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2),
  };
}

/** Baut den Endgegner. angaben.hoehe: Standard KONFIG.gegner.rollen.endgegner.hoehe. */
export function erzeugeKoloss(angaben) {
  const rolle = KONFIG.gegner.rollen.endgegner;
  const hoehe = angaben.hoehe || rolle.hoehe;
  const k = hoehe / BEZUG;
  const teile = nimmBauteile('koloss', baueKoloss);
  const matFest = nimmMaterial('fest'), matLeucht = nimmMaterial('leucht'), matBlitz = nimmMaterial('blitz');
  const matKern = new THREE.MeshBasicMaterial({ color: PALETTE.gegnerDunkelrot });
  const matRing = new THREE.MeshBasicMaterial({ color: PALETTE.gegnerLicht, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });

  const objekt = new THREE.Group();
  objekt.name = 'figur:endgegner';
  const wurzel = new THREE.Group();
  wurzel.scale.setScalar(k);
  const haltung = new THREE.Group();
  const rumpf = new THREE.Mesh(teile.rumpf, matFest);
  rumpf.position.set(0, HUEFTE, 0);
  const leucht = new THREE.Mesh(teile.leucht, matLeucht);
  const klappe = new THREE.Mesh(teile.klappe, matFest);
  klappe.position.set(0, KERN.y - HUEFTE, 1.47);
  const kern = new THREE.Mesh(teile.kern, matKern);
  kern.position.set(0, KERN.y - HUEFTE, 1.4);
  rumpf.add(leucht, klappe, kern);
  const beinL = new THREE.Mesh(teile.beinL, matFest), beinR = new THREE.Mesh(teile.beinR, matFest);
  beinL.position.set(-HUEFT_X, HUEFTE, 0);
  beinR.position.set(HUEFT_X, HUEFTE, 0);
  haltung.add(rumpf, beinL, beinR);
  wurzel.add(haltung);
  const ring = new THREE.Mesh(teile.ring, matRing);
  ring.position.y = 0.08;
  ring.visible = false;
  objekt.add(wurzel, ring);

  const kopfH = hoehe * KONFIG.gegner.kopfAnteil;
  const farbeZu = new THREE.Color(PALETTE.gegnerDunkelrot), farbeOffen = new THREE.Color(PALETTE.schwachstelle), farbeWeiss = new THREE.Color('#ffffff');

  let basis = 'stehen', zeit = 0, phase = 0, lauf = 0, kick = 0, blitz = 0, blitzAn = false, totMix = 0;
  let offen = false, offenMix = 0;
  let stampfDauer = 0, stampfZeit = -1, stampfRadius = 7;

  function setzeMaterial(m) { rumpf.material = m; beinL.material = m; beinR.material = m; klappe.material = m; }

  const figur = {
    art: 'endgegner',
    objekt,
    hoehe,
    zonen: {
      koerper: { mitte: { x: 0, y: (hoehe - kopfH) / 2, z: 0 }, halb: { x: 1.1 * k, y: (hoehe - kopfH) / 2, z: 1.1 * k } },
      kopf: { mitte: { x: 0, y: hoehe - kopfH / 2, z: 0 }, halb: { x: 0.36 * k, y: kopfH / 2, z: 0.36 * k } },
      // am Ruecken (+z), ragt in jeder Drehung aus dem Koerperquader heraus
      schwachstelle: { mitte: { x: 0, y: KERN.y * k, z: 1.6 * k }, halb: { x: 0.45 * k, y: 0.5 * k, z: 0.45 * k } },
    },
    muendung: { x: 1.3 * k, y: 1.95 * k, z: -1.62 * k },
    animation: 'stehen',
    /** Ist die Schwachstelle gerade offen (nur Darstellung). */
    get schwachstelleOffen() { return offen; },

    /**
     * 'stehen' | 'laufen' | 'schiessen' | 'treffer' | 'tot', dazu 'stampfen' mit { dauer, radius }:
     * der Koloss holt dauer Sekunden lang aus, ein Ring am Boden zeigt den Umkreis, danach schlaegt er auf.
     */
    setzeAnimation(name, optionen) {
      if (name === 'treffer') { blitz = KONFIG.figuren.trefferBlitz; this.animation = 'treffer'; return; }
      if (name === 'stampfen') {
        stampfDauer = Math.max(0.05, (optionen && optionen.dauer) || 0.8);
        stampfRadius = (optionen && optionen.radius) || rolle.stampfen.radius;
        stampfZeit = 0;
        basis = 'stampfen';
      } else if (name === 'tot') { basis = 'tot'; }
      else if (name === 'schiessen') { basis = 'schiessen'; if (!optionen || optionen.rueckstoss !== false) kick = 1; }
      else if (name === 'laufen') basis = 'laufen';
      else { basis = 'stehen'; name = 'stehen'; }
      if (basis === 'tot' && stampfZeit >= 0) { stampfZeit = -1; ring.visible = false; matRing.opacity = 0; }
      this.animation = name;
    },

    /** Oeffnet oder schliesst die Klappe ueber dem Reaktor (nur Darstellung). */
    setzeSchwachstelle(an) { offen = !!an; },

    aktualisiere(dt, optionen) {
      zeit += dt;
      const tot = basis === 'tot';
      let tempo = optionen && optionen.tempo !== undefined ? optionen.tempo : (basis === 'laufen' ? 3 : 0);
      if (basis === 'stehen' || basis === 'stampfen' || tot) tempo = 0;
      lauf = daempfe(lauf, tempo > 0.3 ? 1 : 0, 6, dt);
      phase += dt * (1.6 + tempo * 0.9);
      kick = daempfe(kick, 0, 12, dt);
      totMix = tot ? Math.min(1, totMix + dt / 1.4) : 0;
      const sn = Math.sin(phase), cs = Math.cos(phase);

      beinL.rotation.x = sn * 0.42 * lauf;
      beinR.rotation.x = -sn * 0.42 * lauf;
      let hoch = Math.abs(cs) * 0.09 * lauf;
      let neigung = -0.05 * lauf + kick * 0.04;
      rumpf.rotation.z = sn * 0.05 * lauf + Math.sin(zeit * 1.1) * 0.01;
      rumpf.rotation.y = sn * 0.07 * lauf - kick * 0.05;

      // Stampfen: ausholen, aufschlagen, Ring am Boden
      if (stampfZeit >= 0) {
        stampfZeit += dt;
        const p = Math.min(1, stampfZeit / stampfDauer);
        if (stampfZeit < stampfDauer) {
          const a = p * p;
          hoch += 0.25 * a;
          neigung += 0.18 * a;
          beinR.rotation.x = 0.9 * a;
          ring.visible = true;
          ring.scale.setScalar(Math.max(0.05, stampfRadius * (0.25 + 0.75 * p)));
          matRing.opacity = 0.2 + 0.4 * p;
        } else {
          const nach = (stampfZeit - stampfDauer) / 0.4;
          if (nach >= 1) { stampfZeit = -1; ring.visible = false; matRing.opacity = 0; }
          else {
            hoch -= 0.3 * (1 - nach);
            neigung -= 0.2 * (1 - nach);
            ring.scale.setScalar(stampfRadius * (1 + 0.15 * nach));
            matRing.opacity = 0.95 * (1 - nach);
          }
        }
      }

      // Tod: in die Knie, dann nach vorn
      if (tot) {
        const e = 1 - (1 - totMix) * (1 - totMix);
        hoch -= 0.3 * e;
        neigung -= 0.8 * e;
        beinL.rotation.x = 0.3 * e;
        beinR.rotation.x = 0.2 * e;
        rumpf.rotation.z = 0.12 * e;
        leucht.visible = totMix < 0.6 || Math.sin(zeit * 40) > 0.3;
        if (totMix >= 1) leucht.visible = false;
      } else leucht.visible = true;

      haltung.position.y = hoch;
      rumpf.rotation.x = neigung;

      // Klappe und Kern
      offenMix = daempfe(offenMix, offen && !tot ? 1 : 0, 7, dt);
      klappe.position.y = KERN.y - HUEFTE + 0.98 * offenMix;
      const puls = 0.5 + 0.5 * Math.sin(zeit * 9);
      matKern.color.copy(farbeZu).lerp(farbeOffen, offenMix).lerp(farbeWeiss, offenMix * puls * 0.35);
      if (tot) matKern.color.multiplyScalar(1 - 0.9 * totMix);
      kern.rotation.z += dt * (0.6 + 3 * offenMix);
      kern.scale.setScalar(1 + 0.12 * offenMix * puls);

      if (blitz > 0) {
        blitz -= dt;
        if (!blitzAn) { setzeMaterial(matBlitz); blitzAn = true; }
        if (blitz <= 0) { setzeMaterial(matFest); blitzAn = false; if (this.animation === 'treffer') this.animation = basis; }
      }
    },

    setzeCharakter() {},

    entsorge() {
      if (objekt.parent) objekt.parent.remove(objekt);
      gibBauteile('koloss');
      gibMaterial('fest'); gibMaterial('leucht'); gibMaterial('blitz');
      matKern.dispose(); matRing.dispose();
    },
  };
  return figur;
}
