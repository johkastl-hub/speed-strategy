// Zieldummy: Zielscheibe in Koerperform auf einem Staender. Wackelt bei Treffern, kippt beim Tod um. Ohne DOM.

import * as THREE from 'three';
import { KONFIG, PALETTE, daempfe } from '../kern/index.js';
import { Former, nimmMaterial, gibMaterial, nimmBauteile, gibBauteile } from './bau.js';

const BEZUG = 1.85;
const GELENK = 0.95;   // Hoehe, um die die Scheibe wackelt
/** Unterkante der Scheibe bei Bezugshoehe (darunter ist nur der Staender, dort zaehlt kein Treffer). */
const SCHEIBE_UNTEN = 0.9;

function baueDummy() {
  const P = PALETTE;
  const fuss = new Former(), scheibe = new Former();
  fuss.quader(P.gegnerDunkel, 0.72, 0.08, 0.72, 0, 0.04, 0, { oben: 0.8 });
  fuss.quader(P.neonOrange, 0.5, 0.02, 0.5, 0, 0.085, 0);
  fuss.quader(P.metall, 0.08, 0.86, 0.08, 0, 0.52, 0);
  const S = (farbe, b, h, t, x, y, z, o) => scheibe.quader(farbe, b, h, t, x, y - GELENK, z, o);
  S(P.gegnerDunkel, 0.82, 0.07, 0.06, 0, 1.46, 0.02);                              // Schulterleiste
  S(P.waffeHell, 0.62, 0.56, 0.07, 0, 1.225, 0, { unten: [0.72, 1] });             // Koerperscheibe
  S(P.neonOrange, 0.36, 0.36, 0.02, 0, 1.24, -0.04, { schatten: 1 });
  S(P.waffeHell, 0.23, 0.23, 0.02, 0, 1.24, -0.05, { schatten: 1 });
  S(P.gegnerRot, 0.1, 0.1, 0.02, 0, 1.24, -0.06, { schatten: 1 });
  S(P.metall, 0.07, 0.07, 0.05, 0, 1.53, 0);                                       // Hals
  S(P.waffeHell, 0.3, 0.27, 0.07, 0, 1.7, 0, { oben: [0.75, 1], unten: [0.85, 1] }); // Kopfscheibe
  S(P.neonOrange, 0.15, 0.15, 0.02, 0, 1.7, -0.04, { schatten: 1 });
  S(P.gegnerRot, 0.06, 0.06, 0.02, 0, 1.7, -0.05, { schatten: 1 });
  return { fuss: fuss.baue(), scheibe: scheibe.baue() };
}

/** Baut einen Zieldummy. angaben.hoehe: Standard KONFIG.gegner.rollen.dummy.hoehe. */
export function erzeugeDummy(angaben) {
  const rolle = KONFIG.gegner.rollen.dummy;
  const hoehe = angaben.hoehe || rolle.hoehe;
  const k = hoehe / BEZUG;
  const teile = nimmBauteile('dummy', baueDummy);
  const matFest = nimmMaterial('fest'), matBlitz = nimmMaterial('blitz');

  const objekt = new THREE.Group();
  objekt.name = 'figur:dummy';
  const wurzel = new THREE.Group();
  wurzel.scale.setScalar(k);
  const fuss = new THREE.Mesh(teile.fuss, matFest);
  const scheibe = new THREE.Mesh(teile.scheibe, matFest);
  scheibe.position.y = GELENK;
  wurzel.add(fuss, scheibe);
  objekt.add(wurzel);

  const kopfH = hoehe * KONFIG.gegner.kopfAnteil;
  const unten = SCHEIBE_UNTEN * k, oben = hoehe - kopfH;
  let basis = 'stehen', vorTreffer = 'stehen', zeit = 0, blitz = 0, blitzAn = false, wackeln = 0, totMix = 0;

  return {
    art: 'dummy',
    objekt,
    hoehe,
    zonen: {
      koerper: { mitte: { x: 0, y: (unten + oben) / 2, z: 0 }, halb: { x: 0.36 * k, y: (oben - unten) / 2, z: 0.36 * k } },
      kopf: { mitte: { x: 0, y: hoehe - kopfH / 2, z: 0 }, halb: { x: 0.2 * k, y: kopfH / 2, z: 0.2 * k } },
    },
    muendung: { x: 0, y: 1.24 * k, z: -0.1 * k },
    animation: 'stehen',

    setzeAnimation(name) {
      if (name === 'treffer') {
        if (this.animation !== 'treffer') vorTreffer = this.animation;
        blitz = KONFIG.figuren.trefferBlitz; wackeln = 1; zeit = 0; this.animation = 'treffer';
        return;
      }
      // Ein Dummy steht nur oder liegt. Die Namen der anderen Animationen nimmt er an, ohne sich zu ruehren.
      basis = name === 'tot' ? 'tot' : 'stehen';
      this.animation = name === 'laufen' || name === 'schiessen' ? name : basis;
    },

    aktualisiere(dt) {
      zeit += dt;
      wackeln = daempfe(wackeln, 0, 5, dt);
      const tot = basis === 'tot';
      totMix = tot ? Math.min(1, totMix + dt / 0.45) : 0;
      scheibe.rotation.x = Math.sin(zeit * 22) * 0.3 * wackeln + 0.25 * wackeln;
      // Umkippen nach hinten um die hintere Fusskante
      const e = totMix * totMix;
      wurzel.rotation.x = e * 1.48;
      wurzel.position.y = Math.sin(e * Math.PI / 2) * 0.05 * k;
      if (blitz > 0) {
        blitz -= dt;
        if (!blitzAn) { scheibe.material = matBlitz; blitzAn = true; }
        if (blitz <= 0) { scheibe.material = matFest; blitzAn = false; if (this.animation === 'treffer') this.animation = vorTreffer; }
      }
    },

    setzeCharakter() {},

    entsorge() {
      if (objekt.parent) objekt.parent.remove(objekt);
      gibBauteile('dummy');
      gibMaterial('fest'); gibMaterial('blitz');
    },
  };
}
