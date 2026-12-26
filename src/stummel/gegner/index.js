// STUMMEL des Moduls gegner. Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "gegner") und tut sichtbar wenig:
// Gegner erscheinen, stehen still, drehen sich zum Spieler, nehmen Schaden und verschwinden. Sie schiessen nicht.
// Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import { E, SCHICHT, gierZu } from '../../kern/index.js';
import { erzeugeFigur } from '../figuren/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  const { konfig, zustand, schaden, kollision, ereignisse, szene } = ctx;
  const G = konfig.gegner;
  const liste = zustand.gegner.liste;
  const mitte = { x: 0, y: 0, z: 0 };

  function zaehle() {
    let n = 0;
    for (const w of liste) if (w.art === 'gegner' && !w.leben.tot) n++;
    zustand.gegner.lebend = n;
  }

  function spawne(rolle, pos, optionen = {}) {
    const r = G.rollen[rolle];
    if (!r) throw new Error('Unbekannte Rolle "' + rolle + '"');
    const welle = optionen.welle || 1;
    const leben = Math.round(r.leben * (1 + G.skalierung.lebenJeWelle * (welle - 1)));
    const wesen = schaden.erzeugeWesen({
      art: rolle === 'dummy' ? 'dummy' : 'gegner', rolle, team: 'gegner', pos, hoehe: r.hoehe, leben, zonenFaktor: r.zonenFaktor,
    });
    wesen.gier = optionen.gier === undefined ? 0 : optionen.gier;
    wesen.welle = welle;
    wesen.figur = erzeugeFigur({ art: rolle });
    wesen.figur.objekt.position.set(pos.x, pos.y, pos.z);
    wesen.figur.objekt.rotation.y = wesen.gier;
    szene.add(wesen.figur.objekt);
    for (const zone of Object.keys(wesen.figur.zonen)) {
      const z = wesen.figur.zonen[zone];
      schaden.fuegeTrefferkoerperHinzu(wesen,
        { mitte: { x: pos.x + z.mitte.x, y: pos.y + z.mitte.y, z: pos.z + z.mitte.z }, halb: z.halb },
        { schicht: SCHICHT.GEGNER, zone });
    }
    liste.push(wesen);
    zaehle();
    ereignisse.sende(E.GEGNER_ERSCHIENEN, { wesen, rolle, pos: wesen.pos });
    return wesen;
  }

  function entferne(wesen) {
    const i = liste.indexOf(wesen);
    if (i >= 0) liste.splice(i, 1);
    if (wesen.figur) { szene.remove(wesen.figur.objekt); wesen.figur.entsorge(); wesen.figur = null; }
    schaden.entferne(wesen);
    zaehle();
    ereignisse.sende(E.GEGNER_ENTFERNT, { wesen });
  }

  function entferneAlle() { for (const w of liste.slice()) entferne(w); }

  ereignisse.an(E.WESEN_TOT, ({ wesen }) => { if (liste.indexOf(wesen) >= 0) entferne(wesen); });
  ereignisse.an(E.SCHADEN_ERLITTEN, ({ ziel }) => { if (ziel.figur && liste.indexOf(ziel) >= 0) ziel.figur.setzeAnimation('treffer'); });

  function schritt(dt) {
    const s = zustand.spieler;
    for (const w of liste) {
      if (w.rolle !== 'dummy') w.gier = gierZu(w.pos, s.pos);
      // Trefferkoerper folgen dem Wesen (hier steht es still, das Muster bleibt dasselbe).
      const zonen = w.figur.zonen;
      for (const k of w.koerper) {
        const z = zonen[k.zone];
        mitte.x = w.pos.x + z.mitte.x; mitte.y = w.pos.y + z.mitte.y; mitte.z = w.pos.z + z.mitte.z;
        kollision.setzeMitte(k, mitte);
      }
      w.figur.objekt.position.set(w.pos.x, w.pos.y, w.pos.z);
      w.figur.objekt.rotation.y = w.gier;
      w.figur.aktualisiere(dt);
    }
  }

  return {
    name: 'gegner',
    spawne,
    entferneAlle,
    /** Zahl lebender Gegner ohne Dummys. */
    lebend() { return zustand.gegner.lebend; },
    starte() { entferneAlle(); },
    beende() { entferneAlle(); },
    schritt,
  };
}
