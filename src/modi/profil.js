// Erfahrungspunkte, Level, Rekorde und das Ergebnis einer Runde. Ohne DOM, ohne three.
//
// Schreiber von zustand.profil und des Speicherschluessels "profil" ist allein modi.
// profil.ep sind die Punkte im aktuellen Level. Aufstieg, sobald ep >= epFuerLevel(level).

import { E, epFuerLevel } from '../kern/index.js';

const istZahl = (w) => typeof w === 'number' && Number.isFinite(w);

/** @param {object} ctx */
export function erzeugeProfil(ctx) {
  const { zustand, konfig, ereignisse, speicher } = ctx;
  const P = zustand.profil;
  const R = zustand.runde;
  const nLevel = { level: 1 };
  const nEp = { menge: 0, ep: 0, level: 1 };

  /** Bringt ein geladenes Profil in Ordnung (kaputte oder fremde Werte aus dem Speicher). */
  function richte() {
    P.level = istZahl(P.level) && P.level >= 1 ? Math.floor(P.level) : 1;
    P.ep = istZahl(P.ep) && P.ep >= 0 ? Math.floor(P.ep) : 0;
    P.rekordWelle = istZahl(P.rekordWelle) && P.rekordWelle >= 0 ? Math.floor(P.rekordWelle) : 0;
    P.rekordPunkte = istZahl(P.rekordPunkte) && P.rekordPunkte >= 0 ? Math.floor(P.rekordPunkte) : 0;
    P.runden = istZahl(P.runden) && P.runden >= 0 ? Math.floor(P.runden) : 0;
    P.bestzeit = istZahl(P.bestzeit) && P.bestzeit > 0 ? P.bestzeit : null;
  }

  function speichere() { speicher.schreibe('profil', P); }

  /**
   * Verbucht die Runde im Profil: Erfahrungspunkte, Aufstiege, Rekorde, Rundenzaehler, Speichern.
   * @param {string} modus  'ueberleben' | 'training'
   * @param {boolean} still true = ohne Ereignisse (Abbruch ins Menue)
   * @returns {{ epErhalten: number, levelAufstieg: boolean, neuerPunkteRekord: boolean, neuerWellenRekord: boolean }}
   */
  function verbuche(modus, still) {
    const epErhalten = Math.max(0, Math.round(R.punkte * konfig.modi.ep.jePunkt));
    const levelVorher = P.level;
    P.ep += epErhalten;
    for (let schutz = 0; schutz < 1000; schutz++) {
      const bedarf = Math.max(1, epFuerLevel(P.level, konfig));
      if (P.ep < bedarf) break;
      P.ep -= bedarf;
      P.level++;
      if (!still) { nLevel.level = P.level; ereignisse.sende(E.LEVEL_AUFSTIEG, nLevel); }
    }
    if (epErhalten > 0 && !still) {
      nEp.menge = epErhalten; nEp.ep = P.ep; nEp.level = P.level;
      ereignisse.sende(E.EP_ERHALTEN, nEp);
    }
    P.runden++;
    let neuerPunkteRekord = false, neuerWellenRekord = false;
    if (modus === 'ueberleben') {
      if (R.punkte > P.rekordPunkte) { P.rekordPunkte = R.punkte; neuerPunkteRekord = true; }
      if (R.welle > P.rekordWelle) { P.rekordWelle = R.welle; neuerWellenRekord = true; }
    }
    speichere();
    return { epErhalten, levelAufstieg: P.level > levelVorher, neuerPunkteRekord, neuerWellenRekord };
  }

  /**
   * Baut das Ergebnis der Runde (ARCHITEKTUR.md, Abschnitt 7).
   * @param {string} modus
   * @param {'tod'|'ziel'|'abbruch'} grund
   * @param {object} buchung  Rueckgabe von verbuche
   * @param {{ zeit: number, neueBestzeit: boolean, strafZeit: number }|null} training  nur nach dem Ziel im Training
   */
  function ergebnis(modus, grund, buchung, training) {
    return {
      modus, grund,
      punkte: R.punkte, stilpunkte: R.stilpunkte, welle: R.welle,
      abschuesse: R.abschuesse, kopftreffer: R.kopftreffer, hoechsteKombo: R.kombo.hoechste,
      zeit: R.zeit,
      trainingZeit: training ? training.zeit : null,
      bestzeit: P.bestzeit,
      neueBestzeit: training ? !!training.neueBestzeit : false,
      epErhalten: buchung.epErhalten, level: P.level, levelAufstieg: buchung.levelAufstieg,
      // Zugaben ueber den Vertrag hinaus (duerfen ungenutzt bleiben):
      strafZeit: training ? training.strafZeit : 0,
      neuerPunkteRekord: buchung.neuerPunkteRekord, neuerWellenRekord: buchung.neuerWellenRekord,
    };
  }

  return { richte, speichere, verbuche, ergebnis };
}
