// STUMMEL des Ordners figuren (gehoert zum Modul gegner). Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "figuren")
// und tut sichtbar wenig: jede Figur ist ein Quader mit Kopf. Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).
// Reine Bibliothek: kein erzeuge(ctx), kein DOM. Laeuft auch kopflos.

import * as THREE from 'three';
import { KONFIG, PALETTE } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

/** Alle Figurenarten. */
export const FIGUR_ARTEN = Object.freeze(['spieler', 'stuermer', 'scharfschuetze', 'flankierer', 'endgegner', 'dummy', 'hologramm']);

const FARBE = {
  spieler: PALETTE.spielerBlau, stuermer: PALETTE.gegnerRot, scharfschuetze: PALETTE.gegnerDunkelrot,
  flankierer: PALETTE.gegnerGrau, endgegner: PALETTE.gegnerRot, dummy: PALETTE.metall, hologramm: PALETTE.hologramm,
};

/**
 * Baut eine Figur. Ursprung am Fusspunkt, Blick nach -Z, Hoehe in Metern.
 * @param {{ art: string, charakter?: object, hoehe?: number }} angaben
 */
export function erzeugeFigur(angaben) {
  const art = angaben.art;
  if (FIGUR_ARTEN.indexOf(art) < 0) throw new Error('Unbekannte Figurenart "' + art + '"');
  const rolle = KONFIG.gegner.rollen[art];
  const hoehe = angaben.hoehe || (rolle ? rolle.hoehe : KONFIG.figuren.grundHoehe);
  const breite = rolle ? rolle.halbBreite * 2 : 0.7;
  const kopfH = hoehe * KONFIG.gegner.kopfAnteil;
  const objekt = new THREE.Group();
  objekt.name = 'figur:' + art;
  const durchsichtig = art === 'hologramm';
  const mat = new THREE.MeshLambertMaterial({
    color: art === 'spieler' && angaben.charakter ? angaben.charakter.farben.haupt : FARBE[art],
    transparent: durchsichtig, opacity: durchsichtig ? 0.5 : 1,
  });
  const rumpf = new THREE.Mesh(new THREE.BoxGeometry(breite, hoehe - kopfH, breite * 0.6), mat);
  rumpf.position.y = (hoehe - kopfH) / 2;
  const kopf = new THREE.Mesh(new THREE.BoxGeometry(breite * 0.5, kopfH, breite * 0.5), mat);
  kopf.position.y = hoehe - kopfH / 2;
  objekt.add(rumpf, kopf);
  let blitz = 0;

  return {
    art,
    objekt,
    hoehe,
    /** Trefferzonen relativ zum Fusspunkt (unverdreht), passend zum Bild. */
    zonen: {
      koerper: { mitte: { x: 0, y: (hoehe - kopfH) / 2, z: 0 }, halb: { x: breite / 2, y: (hoehe - kopfH) / 2, z: breite / 2 } },
      kopf: { mitte: { x: 0, y: hoehe - kopfH / 2, z: 0 }, halb: { x: breite / 4, y: kopfH / 2, z: breite / 4 } },
    },
    /** Muendung relativ zum Fusspunkt (unverdreht, Blick nach -Z). */
    muendung: { x: breite * 0.4, y: hoehe * 0.72, z: -breite * 0.6 },
    animation: 'stehen',
    setzeAnimation(name) { this.animation = name; if (name === 'treffer') blitz = KONFIG.figuren.trefferBlitz; },
    aktualisiere(dt) {
      if (blitz > 0) { blitz -= dt; mat.emissive.set(blitz > 0 ? '#ffffff' : '#000000'); }
    },
    setzeCharakter(charakter) { if (art === 'spieler') mat.color.set(charakter.farben.haupt); },
    entsorge() { rumpf.geometry.dispose(); kopf.geometry.dispose(); mat.dispose(); },
  };
}
